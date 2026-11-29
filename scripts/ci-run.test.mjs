import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync, execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeFileSync } from "node:fs";

for (const [native, steps, status, failure] of [
  [
    "success",
    { check: { outcome: "success" }, optional: { outcome: "skipped" } },
    "SUCCESS",
    "none observed",
  ],
  [
    "failure",
    { "verify-images": { outcome: "failure" } },
    "FAILURE",
    "verify-images",
  ],
  ["failure", {}, "FAILURE", "unidentified"],
  ["failure", { automatic: { outcome: "success" } }, "FAILURE", "unidentified"],
  ["cancelled", {}, "CANCELLED", "none observed"],
  [undefined, {}, "STATUS UNAVAILABLE", "none observed"],
  ["private-invalid-status", {}, "STATUS UNAVAILABLE", "none observed"],
  [
    "success",
    {
      check: {
        outcome: "failure",
        outputs: { cookie: "private-secret-marker" },
      },
    },
    "SUCCESS",
    "check",
  ],
])
  test(`native summary snapshot: ${native}/${failure}`, () => {
    const dir = mkdtempSync(join(tmpdir(), "ci-native-summary-"));
    try {
      const summary = join(dir, "summary.md");
      const env = {
        ...process.env,
        GITHUB_STEP_SUMMARY: summary,
        CI_TIMING_FILE: join(dir, "absent"),
        CI_STEPS: JSON.stringify(steps),
      };
      delete env.CI_JOB_STATUS;
      if (native !== undefined) env.CI_JOB_STATUS = native;
      const r = spawnSync(process.execPath, ["scripts/ci-run.mjs", "summary"], {
        env,
      });
      assert.equal(r.status, 0);
      const text = readFileSync(summary, "utf8");
      assert.ok(
        text.includes(`Native job status at summary generation: ${status}`),
      );
      assert.ok(text.includes(`Failing steps: ${failure}`));
      assert.ok(text.includes("GitHub determines the final job conclusion"));
      if (native === "success" && failure === "check")
        assert.match(text, /Inconsistency/);
      assert.ok(
        !text.includes("private-secret-marker") &&
          !text.includes("private-invalid-status"),
      );
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
test("summary uses verified checkout, reports unavailable after checkout failure, handles malformed timing", () => {
  const dir = mkdtempSync(join(tmpdir(), "ci-source-summary-"));
  try {
    const summary = join(dir, "summary.md"),
      timing = join(dir, "timing");
    writeFileSync(timing, "private-malformed-timing");
    for (const outcome of ["failure", "success"]) {
      writeFileSync(summary, "");
      const steps = {
        checkout: { outcome },
        provenance: {
          outcome: "success",
          outputs: { checkout: "c".repeat(40) },
        },
      };
      const r = spawnSync(process.execPath, ["scripts/ci-run.mjs", "summary"], {
        env: {
          ...process.env,
          GITHUB_STEP_SUMMARY: summary,
          CI_TIMING_FILE: timing,
          CI_JOB_STATUS: outcome,
          CI_STEPS: JSON.stringify(steps),
          GITHUB_SHA: "b".repeat(40),
        },
      });
      assert.equal(r.status, 0);
      const text = readFileSync(summary, "utf8");
      assert.ok(
        text.includes(
          `Actual checkout: ${outcome === "success" ? "c".repeat(40) : "UNAVAILABLE"}`,
        ),
      );
      assert.ok(!text.includes("private-malformed-timing"));
    }
  } finally {
    rmSync(dir, { recursive: true });
  }
});
test("successful checkout falls back to reading Git, never expected GITHUB_SHA", () => {
  const dir = mkdtempSync(join(tmpdir(), "ci-summary-git-"));
  try {
    const output = join(dir, "summary.md"),
      head = execFileSync("git", ["rev-parse", "HEAD"], {
        encoding: "utf8",
      }).trim();
    const result = spawnSync(
      process.execPath,
      ["scripts/ci-run.mjs", "summary"],
      {
        env: {
          ...process.env,
          GITHUB_STEP_SUMMARY: output,
          CI_JOB_STATUS: "success",
          GITHUB_SHA: "b".repeat(40),
          CI_TIMING_FILE: join(dir, "missing"),
          CI_STEPS: JSON.stringify({ checkout: { outcome: "success" } }),
        },
      },
    );
    assert.equal(result.status, 0);
    assert.ok(
      readFileSync(output, "utf8").includes(`Actual checkout: ${head}`),
    );
  } finally {
    rmSync(dir, { recursive: true });
  }
});
test("malformed timing records and malformed steps stay unavailable without leaking payload", () => {
  const dir = mkdtempSync(join(tmpdir(), "ci-summary-malformed-"));
  try {
    const output = join(dir, "summary.md"),
      timing = join(dir, "timing");
    for (const value of [
      null,
      { label: "private-marker" },
      { label: "phase", result: "PASS", elapsedMs: "private-marker" },
    ]) {
      writeFileSync(output, "");
      writeFileSync(timing, JSON.stringify(value));
      const result = spawnSync(
        process.execPath,
        ["scripts/ci-run.mjs", "summary"],
        {
          env: {
            ...process.env,
            GITHUB_STEP_SUMMARY: output,
            CI_JOB_STATUS: "failure",
            CI_TIMING_FILE: timing,
            CI_STEPS: "private-malformed-steps",
          },
        },
      );
      assert.equal(result.status, 0);
      const text = readFileSync(output, "utf8");
      assert.ok(
        text.includes("Timing data: UNAVAILABLE") &&
          text.includes("Failing steps: unidentified"),
      );
      assert.ok(
        !text.includes("private-marker") &&
          !text.includes("private-malformed-steps"),
      );
    }
  } finally {
    rmSync(dir, { recursive: true });
  }
});
test("timing preserves failure and records only safe label/duration/outcome, never command arguments", () => {
  const dir = mkdtempSync(join(tmpdir(), "ci-timing-test-"));
  try {
    const result = spawnSync(
      process.execPath,
      [
        "scripts/ci-run.mjs",
        "unit",
        process.execPath,
        "-e",
        "process.exit(7)",
        "private-cookie-marker",
      ],
      { env: { ...process.env, CI_TIMING_FILE: join(dir, "times.jsonl") } },
    );
    assert.equal(result.status, 7);
    const raw = readFileSync(join(dir, "times.jsonl"), "utf8"),
      row = JSON.parse(raw);
    assert.equal(row.label, "unit");
    assert.equal(row.exitCode, 7);
    assert.equal(row.result, "FAIL");
    assert.ok(row.elapsedMs >= 0);
    assert.ok(!raw.includes("cookie") && !raw.includes("process.exit"));
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("summary reports native outcomes and source without output/header/cookie values", () => {
  const dir = mkdtempSync(join(tmpdir(), "ci-summary-test-"));
  try {
    const summary = join(dir, "summary.md");
    const result = spawnSync(
      process.execPath,
      ["scripts/ci-run.mjs", "summary"],
      {
        env: {
          ...process.env,
          GITHUB_STEP_SUMMARY: summary,
          CI_TIMING_FILE: join(dir, "absent"),
          CI_SOURCE_HEAD: "a".repeat(40),
          GITHUB_SHA: "b".repeat(40),
          CI_STEPS: JSON.stringify({
            runtime: {
              outcome: "failure",
              outputs: { cookie: "private-secret" },
            },
            optional: { outcome: "skipped" },
          }),
        },
      },
    );
    assert.equal(result.status, 0);
    const raw = readFileSync(summary, "utf8");
    assert.ok(
      raw.includes("failure") &&
        raw.includes("skipped") &&
        raw.includes("a".repeat(40)),
    );
    assert.ok(!raw.includes("private-secret") && !raw.includes("cookie"));
  } finally {
    rmSync(dir, { recursive: true });
  }
});
