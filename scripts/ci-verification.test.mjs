import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  verificationPlan,
  gateAccepted,
  parseChanges,
} from "./ci-verification.mjs";

const sha = "a".repeat(40);
const graph = {
  api: ["shared", "database"],
  web: ["sdk", "shared", "ui"],
  shared: [],
  database: [],
  sdk: [],
  ui: [],
};
const input = (changes) => ({
  event: "pull_request",
  base: sha,
  head: sha,
  checkout: sha,
  complete: true,
  graph,
  changes,
});
for (const [path, scope] of [
  ["docs/example.md", "documentation"],
  ["apps/web/features/table.tsx", "frontend"],
  ["apps/api/src/shipment/service.ts", "backend"],
  ["packages/shared/src/x.ts", "full"],
  ["packages/database/prisma/migrations/x/migration.sql", "database"],
  ["apps/api/src/identity/x.ts", "security"],
  ["turbo.json", "full"],
  ["compose.yml", "full"],
  [".github/workflows/foundation.yml", "full"],
  ["pnpm-lock.yaml", "full"],
  ["unclassified-file", "full"],
])
  test(`advisory classification: ${path}`, () => {
    const plan = verificationPlan(input([{ status: "M", path }]));
    assert.ok(plan.scopes.includes(scope));
    assert.equal(plan.mandatoryFull, true);
    assert.equal(plan.mode, "advisory");
  });
test("mixed changes, deletion, rename and shared downstream graph are preserved", () => {
  const plan = verificationPlan(
    input([
      { status: "D", path: "apps/web/deleted.ts" },
      { status: "R100", oldPath: "apps/api/old.ts", path: "docs/new.md" },
    ]),
  );
  assert.ok(
    plan.scopes.includes("frontend") && plan.scopes.includes("backend"),
  );
  const shared = verificationPlan(
    input([{ status: "M", path: "packages/shared/src/x.ts" }]),
  );
  assert.ok(
    shared.affectedPackages.includes("api") &&
      shared.affectedPackages.includes("web"),
  );
});
for (const invalid of [
  { base: undefined },
  { complete: false },
  { graph: { api: ["absent"] } },
  { changes: [{ status: "M", path: "../secret" }] },
]) {
  test(`uncertain change input fails conservatively: ${JSON.stringify(invalid)}`, () => {
    const plan = verificationPlan({ ...input([]), ...invalid });
    assert.ok(plan.scopes.includes("full"));
    assert.ok(plan.fallbackReasons.length);
  });
}
test("NUL git diff parser retains both rename paths and rejects truncated records", () => {
  assert.deepEqual(parseChanges("R100\0old\0new\0D\0gone\0"), [
    { status: "R100", oldPath: "old", path: "new" },
    { status: "D", path: "gone" },
  ]);
  assert.throws(() => parseChanges("R100\0old\0"));
});
test("gate accepts only native successful mandatory results bound to current checkout", () => {
  const lane = { result: "success", outputs: { checkout: sha } };
  assert.equal(gateAccepted({ a: lane, b: lane }, ["a", "b"], sha), true);
  for (const result of [
    "failure",
    "cancelled",
    "skipped",
    "",
    "unknown",
    undefined,
  ])
    assert.equal(
      gateAccepted({ a: lane, b: { ...lane, result } }, ["a", "b"], sha),
      false,
    );
  assert.equal(gateAccepted({ a: lane }, ["a", "b"], sha), false);
  assert.equal(
    gateAccepted({ a: lane, optional: { result: "skipped" } }, ["a"], sha),
    true,
  );
  assert.equal(gateAccepted({ a: lane }, ["a"], "b".repeat(40)), false);
});
test("actual concurrency templates isolate ordinary PRs from independent E3 runs", () => {
  const workflow = readFileSync(
    new URL("../.github/workflows/foundation.yml", import.meta.url),
    "utf8",
  );
  const group = workflow.match(/ {2}group: (.+)/)[1];
  for (const marker of [
    "foundation-",
    "github.event_name",
    "github.event.pull_request.number || github.ref",
    "inputs.artifact_suffix",
    "github.run_id",
  ])
    assert.ok(group.includes(marker), marker);
  assert.ok(
    workflow.includes("inputs.artifact_suffix == '' && !inputs.sequential"),
  );
  for (const name of ["preflight", "sync-targeted"]) {
    const raw = readFileSync(
      new URL(`../.github/workflows/${name}.yml`, import.meta.url),
      "utf8",
    );
    assert.ok(raw.includes(`group: ${name}-`));
    assert.ok(raw.includes("github.event_name == 'pull_request'"));
  }
});
test("workflow retains full ordinary lanes, sequential E3 and native fail-closed gate", () => {
  const foundation = readFileSync(
    new URL("../.github/workflows/foundation.yml", import.meta.url),
    "utf8",
  );
  for (const marker of [
    "development-quality:",
    "release-operations:",
    "fast-static:",
    "sequential-foundation:",
    "docker-foundation:",
    "ci-verification.mjs gate",
    "toJSON(needs)",
    "artifact_suffix",
    "sequential",
  ])
    assert.ok(foundation.includes(marker), marker);
  assert.ok(!foundation.includes("continue-on-error"));
  const stress = readFileSync(
    new URL("../.github/workflows/https-stress.yml", import.meta.url),
    "utf8",
  );
  assert.ok(stress.includes("sequential: true"));
});

test("all baseline obligations retain execution owners; E3 retains original same-runner order", () => {
  const source = readFileSync(
    new URL("../.github/workflows/foundation.yml", import.meta.url),
    "utf8",
  );
  const development = source.slice(
    source.indexOf("  development-quality:"),
    source.indexOf("  release-operations:"),
  );
  const release = source.slice(
    source.indexOf("  release-operations:"),
    source.indexOf("  sequential-foundation:"),
  );
  const sequential = source.slice(
    source.indexOf("  sequential-foundation:"),
    source.indexOf("  docker-foundation:"),
  );
  for (const command of [
    "quality-docker.sh",
    "pager-filter-browser-checks.mjs",
    "dev-smoke.sh",
  ])
    assert.ok(development.includes(command));
  for (const command of [
    "runtime-smoke.sh",
    "public-https-smoke.sh",
    "data-smoke.sh",
    "build-retail-fixture.mjs",
  ])
    assert.ok(release.includes(command));
  let previous = -1;
  for (const command of [
    "quality-docker.sh",
    "pager-filter-browser-checks.mjs",
    "Stop development before runtime smoke",
    "runtime-smoke.sh",
    "public-https-smoke.sh",
    "data-smoke.sh",
    "dev-smoke.sh",
  ]) {
    const index = sequential.indexOf(command);
    assert.ok(index > previous, command);
    previous = index;
  }
  for (const artifact of [
    "m1-browser-evidence",
    "customer-ui-evidence",
    "retail-m3-browser-evidence",
    "account-menu-evidence",
    "carrier-ui-browser-evidence",
    "public-https-diagnostics",
  ])
    assert.ok(release.includes(artifact) && sequential.includes(artifact));
  assert.ok(development.includes("pager-filter-browser-evidence"));
  assert.ok(!development.includes("m1-browser-evidence"));
  const quality = readFileSync(
    new URL("../scripts/quality-docker.sh", import.meta.url),
    "utf8",
  );
  for (const marker of [
    "ci-quality.mjs",
    "test:integration",
    "test:migrations",
    "provision-cluster-smoke.mjs",
    "dev-cleanup-smoke.mjs",
  ])
    assert.ok(quality.includes(marker));
  const turbo = JSON.parse(
    readFileSync(new URL("../turbo.json", import.meta.url), "utf8"),
  );
  assert.equal(turbo.tasks.test.cache, false);
  assert.equal(turbo.tasks["@nexora/database#build"].cache, false);
});
