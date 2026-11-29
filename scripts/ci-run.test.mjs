import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
