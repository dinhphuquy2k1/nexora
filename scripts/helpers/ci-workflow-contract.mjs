// Test-only, intentionally bounded to Nexora's current workflow grammar/contracts.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import yaml from "js-yaml";

export const readWorkflow = (name) =>
  yaml.load(
    readFileSync(
      new URL(`../../.github/workflows/${name}.yml`, import.meta.url),
      "utf8",
    ),
    { schema: yaml.CORE_SCHEMA },
  );
const expression = (value) =>
  typeof value === "string" ? value.replace(/\s+/g, "") : value;
const equalExpression = (actual, expected) =>
  assert.equal(expression(actual), expression(expected));
export const ordinaryCondition =
  "${{ !(inputs.sequential || inputs.artifact_suffix != '') }}";
export const sequentialCondition =
  "${{ inputs.sequential || inputs.artifact_suffix != '' }}";
const foundationGroup =
  "foundation-${{ github.event_name }}-${{ github.event.pull_request.number || github.ref }}-${{ inputs.artifact_suffix || 'ordinary' }}-${{ (github.event_name != 'pull_request' || inputs.sequential || inputs.artifact_suffix != '') && github.run_id || 'ci' }}";
const foundationCancel =
  "${{ github.event_name == 'pull_request' && inputs.artifact_suffix == '' && !inputs.sequential }}";

export function pathMatches(pattern, path) {
  // Only literal path segments, * within a segment, and a complete ** segment.
  assert.match(pattern, /^[A-Za-z0-9_./*-]+$/);
  assert.ok(!pattern.split("/").includes("..") && !pattern.startsWith("/"));
  assert.ok(!pattern.replace(/(^|\/)\*\*(?=\/|$)/g, "").includes("**"));
  if (
    typeof path !== "string" ||
    !path ||
    path.startsWith("/") ||
    path.split("/").some((p) => !p || p === "..")
  )
    return false;
  const glob = pattern.split("/"),
    parts = path.split("/");
  function match(i, j) {
    if (i === glob.length) return j === parts.length;
    if (glob[i] === "**") {
      if (i === glob.length - 1) return j < parts.length;
      return match(i + 1, j) || (j < parts.length && match(i, j + 1));
    }
    const regex = new RegExp(
      `^${glob[i].replace(/[.+?^${}()|[\]\\]/g, "\\$&").replaceAll("*", "[^/]*")}$`,
    );
    return j < parts.length && regex.test(parts[j]) && match(i + 1, j + 1);
  }
  return match(0, 0);
}
export function syncTriggered(workflow, path) {
  const paths = workflow.on?.pull_request?.paths;
  assert.ok(Array.isArray(paths) && paths.length);
  return paths.some((pattern) => pathMatches(pattern, path));
}
const plainMandatory = (step) => {
  assert.ok(step);
  assert.equal(
    step.if,
    undefined,
    "mandatory step must not be conditionally skipped",
  );
  assert.ok(
    step["continue-on-error"] === undefined ||
      step["continue-on-error"] === false,
  );
};
function command(job, expected) {
  const found = job.steps.filter((step) => step.run?.trim() === expected);
  assert.equal(found.length, 1, expected);
  plainMandatory(found[0]);
  return job.steps.indexOf(found[0]);
}
export function validateFoundation(
  workflow,
  stress,
  qualityScript,
  packageJson,
) {
  assert.ok(Object.hasOwn(workflow.on, "pull_request"));
  assert.equal(
    workflow.on.pull_request,
    null,
    "full Foundation is not path filtered",
  );
  assert.equal(workflow.on.workflow_call.inputs.sequential.type, "boolean");
  assert.equal(workflow.on.workflow_call.inputs.artifact_suffix.type, "string");
  for (const name of [
    "fast-static",
    "development-quality",
    "release-operations",
  ]) {
    const job = workflow.jobs[name];
    assert.ok(job);
    equalExpression(job.if, ordinaryCondition);
    assert.equal(job.needs, undefined, "ordinary lanes are independent");
    assert.ok(
      job["continue-on-error"] === undefined ||
        job["continue-on-error"] === false,
    );
  }
  command(
    workflow.jobs["development-quality"],
    "node scripts/ci-run.mjs quality sh scripts/quality-docker.sh",
  );
  command(
    workflow.jobs["development-quality"],
    "node scripts/ci-run.mjs pager node scripts/pager-filter-browser-checks.mjs artifacts artifacts/pager-filter --acceptance",
  );
  command(
    workflow.jobs["development-quality"],
    "node scripts/ci-run.mjs combobox node scripts/searchable-combobox-browser-checks.mjs artifacts/searchable-combobox-fixture artifacts/searchable-combobox",
  );
  command(
    workflow.jobs["development-quality"],
    "node scripts/ci-run.mjs development sh scripts/dev-smoke.sh",
  );
  for (const [phase, script] of [
    ["runtime", "runtime-smoke"],
    ["https", "public-https-smoke"],
    ["persistence", "data-smoke"],
  ])
    command(
      workflow.jobs["release-operations"],
      `node scripts/ci-run.mjs ${phase} sh scripts/${script}.sh`,
    );
  const seq = workflow.jobs["sequential-foundation"];
  equalExpression(seq.if, sequentialCondition);
  assert.ok(
    seq["continue-on-error"] === undefined ||
      seq["continue-on-error"] === false,
  );
  const shared = command(
    seq,
    "node scripts/ci-run.mjs browser-shared pnpm --filter @nexora/shared build",
  );
  assert.equal(seq.steps[shared].id, "browser-shared");
  for (const [id, script] of [
    ["assignment-modal", "run-customer-assignment-modal-checks"],
    ["customer-picker", "customer-picker-browser-checks"],
    ["assignment-controller", "shipment-customer-assignment-browser-checks"],
  ]) {
    const run = `node scripts/ci-run.mjs ${id} node scripts/${script}.mjs`;
    for (const lane of [workflow.jobs["release-operations"], seq]) {
      const index = command(lane, run);
      assert.equal(lane.steps[index].id, id);
      if (lane === seq) assert.ok(shared < index);
    }
    assert.ok(
      !workflow.jobs["development-quality"].steps.some((step) =>
        step.run?.includes(script),
      ),
    );
  }
  for (const lane of [workflow.jobs["release-operations"], seq]) {
    const workspaceShared = command(
      lane,
      "node scripts/ci-run.mjs browser-shared pnpm --filter @nexora/shared build",
    );
    const workspaceBuild = command(
      lane,
      "node scripts/ci-run.mjs workspace-web-build node scripts/workspace-session-browser-build.mjs",
    );
    const workspaceProbe = command(
      lane,
      "node scripts/ci-run.mjs workspace-session node scripts/workspace-session-browser-checks.mjs --head-only",
    );
    const install = lane.steps.findIndex(
      (step) => step.uses === "./.github/actions/ci-host-setup",
    );
    plainMandatory(lane.steps[install]);
    assert.ok(
      install < workspaceShared &&
        workspaceShared < workspaceBuild &&
        workspaceBuild < workspaceProbe,
    );
    for (const [index, id] of [
      [workspaceShared, "browser-shared"],
      [workspaceBuild, "workspace-web-build"],
      [workspaceProbe, "workspace-session"],
    ]) {
      assert.equal(lane.steps[index].id, id);
      if (index !== workspaceShared)
        assert.equal(
          lane.steps[index].env?.API_INTERNAL_URL,
          "http://127.0.0.1:4012",
        );
    }
    const upload = lane.steps.findIndex(
      (step) => step.id === "upload-workspace-session",
    );
    assert.ok(upload > workspaceProbe);
    assert.equal(lane.steps[upload].if, "always()");
    assert.equal(lane.steps[upload].with.path, "artifacts/workspace-session");
    assert.equal(lane.steps[upload].with["retention-days"], 14);
  }
  const ordered = [
    "sh scripts/quality-docker.sh",
    "node scripts/pager-filter-browser-checks.mjs artifacts artifacts/pager-filter --acceptance",
    "node scripts/searchable-combobox-browser-checks.mjs artifacts/searchable-combobox-fixture artifacts/searchable-combobox",
    "docker compose -f compose.yml -f compose.dev.yml down",
    "node scripts/ci-run.mjs runtime sh scripts/runtime-smoke.sh",
    "sh scripts/public-https-smoke.sh",
    "sh scripts/data-smoke.sh",
    "sh scripts/dev-smoke.sh",
  ].map((run) => command(seq, run));
  assert.deepEqual(
    ordered,
    [...ordered].sort((a, b) => a - b),
  );
  const gate = workflow.jobs["docker-foundation"];
  assert.deepEqual(
    [...gate.needs].sort(),
    [
      "fast-static",
      "development-quality",
      "release-operations",
      "sequential-foundation",
    ].sort(),
  );
  equalExpression(gate.if, "always()");
  assert.ok(
    gate["continue-on-error"] === undefined ||
      gate["continue-on-error"] === false,
  );
  command(gate, "node scripts/ci-verification.mjs gate");
  const guard = gate.steps.find(
    (step) => step.run === "node scripts/ci-verification.mjs gate",
  );
  equalExpression(guard.env.CI_NEEDS, "${{ toJSON(needs) }}");
  equalExpression(guard.env.CI_SEQUENTIAL, sequentialCondition);
  const e3 = stress.jobs["foundation-e3"];
  assert.equal(e3.uses, "./.github/workflows/foundation.yml");
  assert.equal(e3.with.sequential, true);
  assert.equal(e3.with.artifact_suffix, "-e3-${{ matrix.trial }}");
  assert.equal(e3.strategy["fail-fast"], false);
  assert.deepEqual(
    e3.strategy.matrix.trial,
    Array.from({ length: 15 }, (_, i) => i + 1),
  );
  equalExpression(workflow.concurrency.group, foundationGroup);
  equalExpression(workflow.concurrency["cancel-in-progress"], foundationCancel);
  // Validate the supported literal shell chain, not a general shell interpreter.
  const lines = qualityScript
    .split("\n")
    .filter((line) =>
      line.startsWith("compose run --rm --no-deps -T quality sh -c '"),
    );
  assert.equal(lines.length, 1);
  const chain = lines[0]
    .slice("compose run --rm --no-deps -T quality sh -c '".length, -1)
    .split(" && ");
  assert.deepEqual(chain, [
    "NODE_ENV=production API_INTERNAL_URL=http://api:4000 node scripts/ci-quality.mjs",
    "NODE_ENV=test node scripts/ci-run.mjs integration pnpm test:integration",
    "node scripts/ci-run.mjs migrations pnpm --filter @nexora/database test:migrations",
    "node scripts/ci-run.mjs retail-fixture node scripts/build-retail-fixture.mjs",
    "node scripts/ci-run.mjs carrier-fixture node scripts/build-retail-fixture.mjs artifacts/carrier-fixture apps/web/test/fixtures/carrier-entry.tsx",
    "node scripts/ci-run.mjs pager-fixture node scripts/build-retail-fixture.mjs artifacts/pager-filter-fixture apps/web/test/fixtures/pager-filter-entry.tsx",
    "node scripts/ci-run.mjs combobox-fixture node scripts/build-retail-fixture.mjs artifacts/searchable-combobox-fixture apps/web/test/fixtures/searchable-combobox-entry.tsx apps/web/test/fixtures/searchable-combobox-ssr-entry.tsx",
  ]);
  assert.deepEqual(packageJson.scripts.quality.split(" && "), [
    "pnpm format:check",
    "pnpm lint",
    "pnpm preflight:check",
    "pnpm docs:check",
    "pnpm typecheck",
    "pnpm test",
    "pnpm contracts:check",
    "pnpm build",
  ]);
}
export function foundationScenario(
  workflow,
  {
    event,
    pr = "70",
    ref = "main",
    run = "1",
    sequential = false,
    suffix = "",
  },
) {
  // Finite interpretation ONLY after exact approved-expression validation.
  equalExpression(workflow.concurrency.group, foundationGroup);
  equalExpression(workflow.concurrency["cancel-in-progress"], foundationCancel);
  for (const name of [
    "fast-static",
    "development-quality",
    "release-operations",
  ])
    equalExpression(workflow.jobs[name].if, ordinaryCondition);
  equalExpression(
    workflow.jobs["sequential-foundation"].if,
    sequentialCondition,
  );
  const seq = sequential || suffix !== "";
  return {
    selected: seq
      ? ["sequential-foundation"]
      : ["fast-static", "development-quality", "release-operations"],
    group: `foundation-${event}-${pr || ref}-${suffix || "ordinary"}-${event !== "pull_request" || seq ? run : "ci"}`,
    cancel: event === "pull_request" && !seq,
  };
}
