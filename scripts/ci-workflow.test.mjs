import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  readWorkflow,
  pathMatches,
  syncTriggered,
  validateFoundation,
  foundationScenario,
} from "./helpers/ci-workflow-contract.mjs";

const foundation = readWorkflow("foundation"),
  stress = readWorkflow("https-stress"),
  sync = readWorkflow("sync-targeted");
const quality = readFileSync(
    new URL("./quality-docker.sh", import.meta.url),
    "utf8",
  ),
  pkg = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8"),
  );
const valid = (f = foundation, e = stress, q = quality) =>
  validateFoundation(f, e, q, pkg);
test("actual parsed Foundation retains ordinary/sequential execution obligations", () =>
  valid());
for (const laneName of ["release-operations", "sequential-foundation"]) {
  for (const id of ["workspace-web-build", "workspace-session"]) {
    for (const mutation of [
      "removed",
      "skipped",
      "masked",
      "failure swallowed",
      "reordered",
    ]) {
      test(`Foundation rejects ${laneName} ${id} ${mutation}`, () => {
        const copy = globalThis.structuredClone(foundation);
        const steps = copy.jobs[laneName].steps;
        const index = steps.findIndex((step) => step.id === id);
        assert.notEqual(index, -1);
        const step = steps[index];
        if (mutation === "removed") steps.splice(index, 1);
        if (mutation === "skipped") step.if = false;
        if (mutation === "masked") step["continue-on-error"] = true;
        if (mutation === "failure swallowed") step.run += " || true";
        if (mutation === "reordered") {
          const prerequisite = steps.findIndex(
            (candidate) =>
              candidate.id ===
              (id === "workspace-session"
                ? "workspace-web-build"
                : "browser-shared"),
          );
          steps.splice(index, 1);
          steps.splice(prerequisite, 0, step);
        }
        assert.throws(() => valid(copy));
      });
    }
  }
}
for (const path of [
  ".github/actions/ci-host-setup/action.yml",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "package.json",
  ".npmrc",
  "apps/api/package.json",
  "apps/web/package.json",
  "packages/database/package.json",
  "packages/shared/package.json",
  "tsconfig.base.json",
  "apps/api/tsconfig.json",
  "packages/database/tsconfig.json",
  "packages/shared/tsconfig.json",
  "apps/api/src/common/validation/x.ts",
  "apps/api/src/sync/example.ts",
  "apps/api/test/uniship-runtime-config.test.cjs",
  "packages/database/prisma/migrations/x/migration.sql",
  "packages/database/prisma.config.ts",
  "packages/database/src/index.ts",
  "packages/shared/src/validation/uuid.ts",
  "packages/sdk/src/index.ts",
  "apps/api/integration/fixtures/provider-length-contract.cjs",
  "apps/api/integration/fixtures/shipment-child-batch.cjs",
])
  test(`actual Sync trigger dependency: ${path}`, () =>
    assert.equal(syncTriggered(sync, path), true));
for (const path of [
  "apps/web/styles/example.css",
  "docs/operations/testing.md",
  "packages/ui/src/example.tsx",
  ".nvmrc",
  "turbo.json",
])
  test(`unrelated Sync input stays excluded: ${path}`, () =>
    assert.equal(syncTriggered(sync, path), false));
test("limited matcher supports actual *, ** and literal-dot semantics, rejects unsupported syntax", () => {
  for (const [pattern, path, expected] of [
    ["apps/*/package.json", "apps/api/package.json", true],
    ["apps/*/package.json", "apps/api/nested/package.json", false],
    ["x/**", "x", false],
    ["x/**/y", "x/y", true],
    ["x/**/y", "x/a/b/y", true],
    [".npmrc", "xnpmrc", false],
    ["test-*.cjs", "test-x.cjs", true],
  ])
    assert.equal(pathMatches(pattern, path), expected);
  for (const invalid of [
    "!apps/**",
    "{apps,packages}/**",
    "x/a**b",
    "../x",
    "/absolute",
  ])
    assert.throws(() => pathMatches(invalid, "x"));
});
for (const [name, mutate] of [
  [
    "missing quality",
    (f) => {
      f.jobs["development-quality"].steps = f.jobs[
        "development-quality"
      ].steps.filter((s) => s.id !== "quality");
    },
  ],
  [
    "disabled HMR",
    (f) => {
      f.jobs["development-quality"].steps.find(
        (s) => s.id === "development",
      ).if = false;
    },
  ],
  [
    "masked runtime",
    (f) => {
      f.jobs["release-operations"].steps.find((s) => s.id === "runtime")[
        "continue-on-error"
      ] = true;
    },
  ],
  [
    "missing gate dependency",
    (f) => {
      f.jobs["docker-foundation"].needs.pop();
    },
  ],
  [
    "always-success gate",
    (f) => {
      f.jobs["docker-foundation"].steps.find((s) =>
        s.run?.includes("ci-verification.mjs gate"),
      ).run = "echo success";
    },
  ],
  [
    "sequential missing the host Shared build",
    (f) => {
      const lane = f.jobs["sequential-foundation"];
      lane.steps = lane.steps.filter((s) => s.id !== "browser-shared");
    },
  ],
  [
    "missing sequential CustomerPicker suite",
    (f) => {
      const lane = f.jobs["sequential-foundation"];
      lane.steps = lane.steps.filter((s) => s.id !== "customer-picker");
    },
  ],
  [
    "masked release assignment suite",
    (f) => {
      f.jobs["release-operations"].steps.find(
        (s) => s.id === "assignment-controller",
      )["continue-on-error"] = true;
    },
  ],
  [
    "duplicated assignment modal suite",
    (f) => {
      const lane = f.jobs["release-operations"];
      lane.steps.push({
        ...lane.steps.find((s) => s.id === "assignment-modal"),
      });
    },
  ],
  [
    "reordered sequential",
    (f) => {
      const s = f.jobs["sequential-foundation"].steps;
      const a = s.findIndex(
          (x) =>
            x.run ===
            "node scripts/ci-run.mjs runtime sh scripts/runtime-smoke.sh",
        ),
        b = s.findIndex((x) => x.run === "sh scripts/data-smoke.sh");
      [s[a], s[b]] = [s[b], s[a]];
    },
  ],
  [
    "advisory skip",
    (f) => {
      f.jobs["development-quality"].if =
        "needs.plan.outputs.selectedSuites == 'backend'";
    },
  ],
  [
    "masked quality shell",
    (f) => {
      f.jobs["development-quality"].steps.find((s) => s.id === "quality").run +=
        " || true";
    },
  ],
])
  test(`semantic mutation rejected: ${name}`, () => {
    const fixture = globalThis.structuredClone(foundation);
    mutate(fixture);
    assert.throws(() => valid(fixture));
  });
test("lost E3 suffix and removed composite trigger are detected", () => {
  const changed = globalThis.structuredClone(stress);
  delete changed.jobs["foundation-e3"].with.artifact_suffix;
  assert.throws(() => valid(foundation, changed));
  const trigger = globalThis.structuredClone(sync);
  trigger.on.pull_request.paths = trigger.on.pull_request.paths.filter(
    (p) => !p.startsWith(".github/actions/ci-host-setup"),
  );
  assert.equal(
    syncTriggered(trigger, ".github/actions/ci-host-setup/action.yml"),
    false,
  );
});
test("every ordinary step has unique stable ID, summary receives native status/provenance and is explicitly a snapshot", () => {
  for (const name of [
    "fast-static",
    "development-quality",
    "release-operations",
  ]) {
    const steps = foundation.jobs[name].steps,
      ids = steps.map((s) => s.id);
    assert.ok(ids.every((id) => typeof id === "string" && id.length));
    assert.equal(new Set(ids).size, ids.length);
    const summary = steps.find(
      (s) => s.run === "node scripts/ci-run.mjs summary",
    );
    assert.equal(summary.env.CI_JOB_STATUS, "${{ job.status }}");
  }
});
test("approved expression contract finite event matrix isolates ordinary PR, main and trials", () => {
  const pr = foundationScenario(foundation, {
    event: "pull_request",
    run: "1",
  });
  assert.deepEqual(pr.selected, [
    "fast-static",
    "development-quality",
    "release-operations",
  ]);
  assert.equal(pr.cancel, true);
  assert.equal(
    pr.group,
    foundationScenario(foundation, { event: "pull_request", run: "2" }).group,
  );
  assert.notEqual(
    pr.group,
    foundationScenario(foundation, { event: "pull_request", pr: "71" }).group,
  );
  assert.notEqual(
    foundationScenario(foundation, { event: "push", pr: "", run: "1" }).group,
    foundationScenario(foundation, { event: "push", pr: "", run: "2" }).group,
  );
  for (const event of ["pull_request", "workflow_dispatch"]) {
    const a = foundationScenario(foundation, {
        event,
        sequential: true,
        suffix: "-e3-1",
        run: "10",
      }),
      b = foundationScenario(foundation, {
        event,
        sequential: true,
        suffix: "-e3-2",
        run: "10",
      }),
      c = foundationScenario(foundation, {
        event,
        sequential: true,
        suffix: "-e3-1",
        run: "11",
      });
    assert.equal(a.cancel, false);
    assert.deepEqual(a.selected, ["sequential-foundation"]);
    assert.notEqual(a.group, b.group);
    assert.notEqual(a.group, c.group);
    assert.notEqual(a.group, pr.group);
  }
  for (const workflow of [readWorkflow("preflight"), sync])
    assert.notEqual(workflow.concurrency.group, foundation.concurrency.group);
});
