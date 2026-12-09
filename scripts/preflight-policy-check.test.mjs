import { test } from "node:test";
import assert from "node:assert/strict";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

import {
  checkDuplicateValidationGuards,
  parseStructuredDesignRecord,
  validateTaskDesignGovernance,
  parsePrPreflightBlock,
  validatePrTaskBinding,
  validateCopilotInstructions,
  validateAgentSkills,
  validateSkillEffectivenessFixtures,
  scanDuplicateGuards,
  EXPECTED_SKILL_SCENARIOS,
  runPreflightCheck,
  validateGovernedEvidenceRemovals,
} from "./preflight-policy-check.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const TEST_SNAPSHOT =
  "docs/tasks/design-reviews/NEXORA-027-rev-2026-10-21-reuse-v2.md";
const TEST_DIGEST = createHash("sha256")
  .update(readFileSync(resolve(root, TEST_SNAPSHOT)))
  .digest("hex");

// ============================================================================
// Duplicate Validation Guards
// ============================================================================

test("duplicate guards: pass on valid canonical module declarations and ignore test files", () => {
  const canonicalUuid = `
    const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    export function isUuid(value: unknown): value is string { return true; }
  `;
  const failuresUuid = checkDuplicateValidationGuards(
    "apps/api/src/common/validation/uuid.ts",
    canonicalUuid,
  );
  assert.equal(failuresUuid.length, 0);

  const testFile = `const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;`;
  const failuresTest = checkDuplicateValidationGuards(
    "apps/api/test/sample.test.ts",
    testFile,
  );
  assert.equal(failuresTest.length, 0);
});

test("duplicate guards: negative tests prove reintroduction of duplicate logic fails", () => {
  const duplicateUuid = `const myUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;`;
  const failuresUuid = checkDuplicateValidationGuards(
    "apps/api/src/carrier/application/carrier.service.ts",
    duplicateUuid,
  );
  assert.equal(failuresUuid.length, 1);
  assert.match(failuresUuid[0], /Duplicate UUID regex pattern detected/);

  const duplicateHex = `const tokenRegex = /^[a-f0-9]{64}$/;`;
  const failuresHex = checkDuplicateValidationGuards(
    "apps/api/src/identity/presentation/auth.controller.ts",
    duplicateHex,
  );
  assert.equal(failuresHex.length, 1);
  assert.match(
    failuresHex[0],
    /Duplicate lowercase hex64 regex pattern detected/,
  );

  const duplicatePhone = `import { parsePhoneNumber } from "libphonenumber-js";`;
  const failuresPhone = checkDuplicateValidationGuards(
    "apps/api/src/customer/domain/customer.value-objects.ts",
    duplicatePhone,
  );
  assert.equal(failuresPhone.length, 1);
  assert.match(failuresPhone[0], /Direct libphonenumber-js import detected/);

  const duplicateCountry = `import { isValid } from "i18n-iso-countries";`;
  const failuresCountry = checkDuplicateValidationGuards(
    "apps/api/src/customer/domain/customer.value-objects.ts",
    duplicateCountry,
  );
  assert.equal(failuresCountry.length, 1);
  assert.match(failuresCountry[0], /Direct i18n-iso-countries import detected/);
});

test("duplicate guards: entire active apps/api/src tree is clean of unauthorized duplicates", async () => {
  const failures = await scanDuplicateGuards(root);
  assert.deepEqual(
    failures,
    [],
    `Expected 0 duplicate validation guard violations in current repository, got:\n${failures.join("\n")}`,
  );
});

// ============================================================================
// Structured Design Record Parser
// ============================================================================

test("structured design record parser: accurately extracts fields and rejects malformed records", () => {
  const validSection = `
## Design Review & Reuse Decision

- **Task ID**: NEXORA-027
- **Classification**: SIGNIFICANT
- **Plan revision**: rev-2026-10-21-v1
- **Design Snapshot**: ${TEST_SNAPSHOT}
- **Design SHA-256**: ${TEST_DIGEST}
- **Reviewed baseline**: 42833752f76948aae7f1fad378291eedd288557b
- **Approval authority**: repository-owner
- **Approval status**: APPROVED
- **Approval evidence**: Owner architectural specification directive for PR #23
  `;
  const parsed = parseStructuredDesignRecord(validSection);
  assert.equal(parsed.exists, true);
  assert.equal(parsed.failures.length, 0);
  assert.equal(parsed.fields.taskId, "NEXORA-027");
  assert.equal(parsed.fields.approvalStatus, "APPROVED");

  const missingSection = parseStructuredDesignRecord("# Some other task");
  assert.equal(missingSection.exists, false);

  const duplicateStatus = `
## Design Review & Reuse Decision
- **Task ID**: NEXORA-027
- **Classification**: SIGNIFICANT
- **Plan revision**: rev-1
- **Design Snapshot**: ${TEST_SNAPSHOT}
- **Design SHA-256**: ${TEST_DIGEST}
- **Reviewed baseline**: 42833752f76948aae7f1fad378291eedd288557b
- **Approval authority**: repository-owner
- **Approval status**: PENDING_REVIEW
- **Approval status**: APPROVED
- **Approval evidence**: Direct review directive
  `;
  const parsedDup = parseStructuredDesignRecord(duplicateStatus);
  assert.ok(
    parsedDup.failures.some((f) => f.includes("Duplicate Approval status")),
  );

  const placeholder = `
## Design Review & Reuse Decision
- **Task ID**: NEXORA-027
- **Classification**: SIGNIFICANT
- **Plan revision**: TODO
- **Design Snapshot**: ${TEST_SNAPSHOT}
- **Design SHA-256**: ${TEST_DIGEST}
- **Reviewed baseline**: <sha>
- **Approval authority**: TBD
- **Approval status**: APPROVED
- **Approval evidence**: ...
  `;
  const parsedPlaceholder = parseStructuredDesignRecord(placeholder);
  assert.ok(
    parsedPlaceholder.failures.some((f) => f.includes("placeholder value")),
  );
});

test("historical approval states never gate a valid recorded plan", () => {
  for (const status of ["REVOKED", "DECLINED", "LEGACY_STATUS"]) {
    const task = [
      "# Task",
      "Documentation Impact: REQUIRED",
      "## Design Review & Reuse Decision",
      "Task ID: NEXORA-027",
      "Classification: BOUNDED",
      "Plan revision: rev-1",
      `Design Snapshot: ${TEST_SNAPSHOT}`,
      `Design SHA-256: ${TEST_DIGEST}`,
      "Reviewed baseline: 42833752f76948aae7f1fad378291eedd288557b",
      `Approval status: ${status}`,
      "| Component | Existing implementations | Domain owner | Reuse alternatives | Selected approach | Rationale | Risks | Verification |",
      "| --- | --- | --- | --- | --- | --- | --- | --- |",
      "| isUuid | common | Common | Reuse | Reuse | Single source | None | Unit tests |",
    ].join("\n");
    const parsed = parseStructuredDesignRecord(task);
    assert.equal(parsed.fields.approvalStatus, status);
    assert.deepEqual(parsed.failures, []);
    assert.deepEqual(
      validateTaskDesignGovernance(task, "docs/tasks/active/NEXORA-027.md", {
        mode: "implementation",
      }),
      [],
    );
    const invalid = task.replace("Plan revision: rev-1", "Plan revision: TODO");
    assert.ok(
      validateTaskDesignGovernance(invalid, "docs/tasks/active/NEXORA-027.md", {
        mode: "implementation",
      }).length > 0,
    );
  }
});

// ============================================================================
// Task Design Governance: Structural vs Implementation Modes
// ============================================================================

test("task governance: validates the implementation plan without requiring owner approval", () => {
  const validReuseMatrix = `
| Component | Existing implementations | Domain owner | Reuse alternatives | Selected approach | Rationale | Risks | Verification |
| isUuid | customer.input.ts | Common | Extract | Extract | Simplicity | None | Unit tests |
  `;

  const pendingTask = `
# Task
Documentation Impact: REQUIRED
## Design Review & Reuse Decision
- **Task ID**: NEXORA-027
- **Classification**: BOUNDED
- **Plan revision**: rev-1
- **Design Snapshot**: ${TEST_SNAPSHOT}
- **Design SHA-256**: ${TEST_DIGEST}
- **Reviewed baseline**: 42833752f76948aae7f1fad378291eedd288557b
- **Approval authority**: repository-owner
- **Approval status**: PENDING_REVIEW
- **Approval evidence**: Direct directive
${validReuseMatrix}
  `;

  // 1. Structural mode: PENDING_REVIEW passes if structurally sound
  const structuralPending = validateTaskDesignGovernance(
    pendingTask,
    "docs/tasks/active/NEXORA-027-test.md",
    { mode: "structural" },
  );
  assert.equal(
    structuralPending.length,
    0,
    `Expected PENDING_REVIEW to pass structural validation, got: ${structuralPending.join(", ")}`,
  );

  // 2. Structural mode: REVISION_REQUIRED passes if structurally sound
  const revisionTask = pendingTask.replace(
    "PENDING_REVIEW",
    "REVISION_REQUIRED",
  );
  const structuralRevision = validateTaskDesignGovernance(
    revisionTask,
    "docs/tasks/active/NEXORA-027-test.md",
    { mode: "structural" },
  );
  assert.equal(
    structuralRevision.length,
    0,
    `Expected REVISION_REQUIRED to pass structural validation, got: ${structuralRevision.join(", ")}`,
  );

  // 3. Structural mode: APPROVED passes
  const approvedTask = pendingTask.replace("PENDING_REVIEW", "APPROVED");
  const structuralApproved = validateTaskDesignGovernance(
    approvedTask,
    "docs/tasks/active/NEXORA-027-test.md",
    { mode: "structural" },
  );
  assert.equal(structuralApproved.length, 0);

  // 4. Implementation mode: historical PENDING_REVIEW does not block the plan
  const implPending = validateTaskDesignGovernance(
    pendingTask,
    "docs/tasks/active/NEXORA-027-test.md",
    { mode: "implementation" },
  );
  assert.deepEqual(implPending, []);

  // 5. A recorded historical REVISION_REQUIRED does not block a new planned revision
  const implRevision = validateTaskDesignGovernance(
    revisionTask,
    "docs/tasks/active/NEXORA-027-test.md",
    { mode: "implementation" },
  );
  assert.deepEqual(implRevision, []);

  // 6. Implementation mode: APPROVED passes task governance
  const implApproved = validateTaskDesignGovernance(
    approvedTask,
    "docs/tasks/active/NEXORA-027-test.md",
    { mode: "implementation" },
  );
  assert.equal(implApproved.length, 0);

  // 7. Structural failure (e.g. missing matrix) fails in both modes
  const missingMatrixTask = `
# Task
Documentation Impact: REQUIRED
## Design Review & Reuse Decision
- **Task ID**: NEXORA-027
- **Classification**: BOUNDED
- **Plan revision**: rev-1
- **Design Snapshot**: ${TEST_SNAPSHOT}
- **Design SHA-256**: ${TEST_DIGEST}
- **Reviewed baseline**: 42833752f76948aae7f1fad378291eedd288557b
- **Approval authority**: repository-owner
- **Approval status**: APPROVED
- **Approval evidence**: Direct directive
Reuse alternatives were considered.
  `;
  const structMatrixFail = validateTaskDesignGovernance(
    missingMatrixTask,
    "docs/tasks/active/NEXORA-027-test.md",
    { mode: "structural" },
  );
  assert.ok(
    structMatrixFail.some((f) =>
      f.includes("Incomplete Reuse & Design Audit Matrix"),
    ),
  );
  const implMatrixFail = validateTaskDesignGovernance(
    missingMatrixTask,
    "docs/tasks/active/NEXORA-027-test.md",
    { mode: "implementation" },
  );
  assert.ok(
    implMatrixFail.some((f) =>
      f.includes("Incomplete Reuse & Design Audit Matrix"),
    ),
  );
});

test("task governance grandfathering: completed tasks exempt, all active task IDs require a valid plan", () => {
  // 1. Completed historical task is exempt
  const completedFailures = validateTaskDesignGovernance(
    "# Old Completed Task\nNo section here",
    "docs/tasks/completed/NEXORA-001-foundation.md",
  );
  assert.equal(completedFailures.length, 0);

  // 2. Old active task without design section in unrelated static scan is untouched
  const untouchedOldTaskFailures = validateTaskDesignGovernance(
    "# Old Active Task\nDocumentation Impact: NONE\nNo design section",
    "docs/tasks/active/NEXORA-003-engineering-workflow.md",
    { mode: "structural" },
  );
  assert.equal(untouchedOldTaskFailures.length, 0);

  // 3. Old active task referenced by a PR without design section FAILS (no < 27 bypass!)
  const prBoundOldTaskFailures = validateTaskDesignGovernance(
    "# Old Active Task\nDocumentation Impact: NONE\nNo design section",
    "docs/tasks/active/NEXORA-003-engineering-workflow.md",
    { mode: "implementation" },
  );
  assert.ok(
    prBoundOldTaskFailures.some((f) =>
      f.includes(
        "Missing required '## Design Review & Reuse Decision' section",
      ),
    ),
  );

  // 4. Historical pending approval does not block a structurally valid new plan
  const validReuseMatrix = `
| Component | Existing implementations | Domain owner | Reuse alternatives | Selected approach | Rationale | Risks | Verification |
| isUuid | customer.input.ts | Common | Extract | Extract | Simplicity | None | Unit tests |
  `;
  const unapprovedOldAmendment = `
# Task NEXORA-012
Documentation Impact: REQUIRED
## Design Review & Reuse Decision
- **Task ID**: NEXORA-012
- **Classification**: BOUNDED
- **Plan revision**: rev-new
- **Design Snapshot**: ${TEST_SNAPSHOT}
- **Design SHA-256**: ${TEST_DIGEST}
- **Reviewed baseline**: abc
- **Approval authority**: repository-owner
- **Approval status**: PENDING_REVIEW
- **Approval evidence**: Direct directive
${validReuseMatrix}
  `;
  const unapprovedFailures = validateTaskDesignGovernance(
    unapprovedOldAmendment,
    "docs/tasks/active/NEXORA-012-admin-staff-management.md",
    { mode: "implementation" },
  );
  assert.deepEqual(unapprovedFailures, []);

  // 5. Old active task with properly approved revision PASSES
  const approvedOldAmendment = unapprovedOldAmendment.replace(
    "PENDING_REVIEW",
    "APPROVED",
  );
  const approvedFailures = validateTaskDesignGovernance(
    approvedOldAmendment,
    "docs/tasks/active/NEXORA-012-admin-staff-management.md",
    { mode: "implementation" },
  );
  assert.equal(approvedFailures.length, 0);
});

// ============================================================================
// Machine-readable Approval Decision Block Parser
// ============================================================================

test("parsePrPreflightBlock: parses canonical PR plan fields", () => {
  const prBody = `
## Pull Request Preflight

- **Task ID**: NEXORA-027
- **Task Reference**: [NEXORA-027](docs/tasks/active/NEXORA-027-customer-management-backend.md)
- **Plan revision**: rev-2026-10-21-reuse-v2
- **Design Snapshot**: ${TEST_SNAPSHOT}
- **Design SHA-256**: ${TEST_DIGEST}
  `;
  const parsed = parsePrPreflightBlock(prBody);
  assert.equal(parsed.exists, true);
  assert.equal(parsed.fields.taskId, "NEXORA-027");
  assert.equal(
    parsed.fields.taskReference,
    "docs/tasks/active/NEXORA-027-customer-management-backend.md",
  );
  assert.equal(parsed.fields.planRevision, "rev-2026-10-21-reuse-v2");
});

// ============================================================================
// PR-to-Task & Plan Revision Binding
// ============================================================================

function liveTaskFixture(t) {
  const dir = mkdtempSync(resolve(tmpdir(), "nexora-live-task-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const taskRel = "docs/tasks/active/NEXORA-027-customer-management-backend.md";
  mkdirSync(resolve(dir, "docs/tasks/active"), { recursive: true });
  mkdirSync(resolve(dir, "docs/tasks/design-reviews"), { recursive: true });
  copyFileSync(
    resolve(
      root,
      "docs/tasks/completed/NEXORA-027-customer-management-backend.md",
    ),
    resolve(dir, taskRel),
  );
  copyFileSync(resolve(root, TEST_SNAPSHOT), resolve(dir, TEST_SNAPSHOT));
  return dir;
}

function liveRepoFixture(t) {
  const dir = mkdtempSync(resolve(tmpdir(), "nexora-live-repo-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const isWindows = process.platform === "win32";
  const link = (from, to) => {
    if (statSync(from).isDirectory()) {
      symlinkSync(from, to, isWindows ? "junction" : "dir");
    } else {
      copyFileSync(from, to);
    }
  };
  for (const name of readdirSync(root)) {
    if (name === "docs" || name === ".git") continue;
    link(resolve(root, name), resolve(dir, name));
  }
  mkdirSync(resolve(dir, "docs/tasks/active"), { recursive: true });
  mkdirSync(resolve(dir, "docs/tasks/design-reviews"), { recursive: true });
  for (const name of readdirSync(resolve(root, "docs"))) {
    if (name !== "tasks")
      link(resolve(root, "docs", name), resolve(dir, "docs", name));
  }
  for (const name of readdirSync(resolve(root, "docs/tasks"))) {
    if (name !== "active" && name !== "design-reviews")
      link(resolve(root, "docs/tasks", name), resolve(dir, "docs/tasks", name));
  }
  copyFileSync(
    resolve(
      root,
      "docs/tasks/completed/NEXORA-027-customer-management-backend.md",
    ),
    resolve(dir, "docs/tasks/active/NEXORA-027-customer-management-backend.md"),
  );
  copyFileSync(resolve(root, TEST_SNAPSHOT), resolve(dir, TEST_SNAPSHOT));
  return dir;
}

function fixtureGit(dir, ...args) {
  return execFileSync(
    "git",
    [
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.test",
      "-c",
      "commit.gpgsign=false",
      ...args,
    ],
    { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  ).trim();
}

function commitTaskTree(dir, message) {
  fixtureGit(dir, "add", "-A", "--", "docs/tasks");
  fixtureGit(dir, "commit", "-qm", message);
  return fixtureGit(dir, "rev-parse", "HEAD");
}

test("PR-to-task binding: validates canonical metadata block, allows ellipses in PR body, and restricts traversal checks to taskReference", (t) => {
  const fixtureRoot = liveTaskFixture(t);
  const validPrBody = `
## Pull Request Preflight

- **Task ID**: NEXORA-027
- **Task Reference**: docs/tasks/active/NEXORA-027-customer-management-backend.md
- **Plan revision**: rev-2026-10-21-reuse-v2
- **Design Snapshot**: ${TEST_SNAPSHOT}
- **Design SHA-256**: ${TEST_DIGEST}

### Description
This PR addresses several key improvements...
More details follow below.
Referencing previous changes at ../../docs/other.md for context.
  `;
  const validBinding = validatePrTaskBinding(validPrBody, fixtureRoot);
  assert.equal(
    validBinding.valid,
    true,
    `Expected valid PR binding even with ellipses or unrelated ../ in prose, got: ${validBinding.failures.join(", ")}`,
  );
  assert.equal(validBinding.tasks.length, 1);
  assert.equal(
    validBinding.tasks[0].relPath,
    "docs/tasks/active/NEXORA-027-customer-management-backend.md",
  );
  assert.equal(validBinding.tasks[0].taskId, "NEXORA-027");
  assert.equal(validBinding.tasks[0].planRevision, "rev-2026-10-21-reuse-v2");

  // Empty PR body
  const emptyBinding = validatePrTaskBinding("", fixtureRoot);
  assert.equal(emptyBinding.valid, false);
  assert.ok(emptyBinding.failures.some((f) => f.includes("empty or missing")));

  // Missing Task ID
  const noTaskIdPr = `
- **Task Reference**: docs/tasks/active/NEXORA-027-customer-management-backend.md
- **Plan revision**: rev-2026-10-21-reuse-v2
- **Design Snapshot**: ${TEST_SNAPSHOT}
- **Design SHA-256**: ${TEST_DIGEST}
  `;
  const noTaskIdBinding = validatePrTaskBinding(noTaskIdPr, fixtureRoot);
  assert.equal(noTaskIdBinding.valid, false);
  assert.ok(
    noTaskIdBinding.failures.some((f) =>
      f.includes("missing required 'Task ID'"),
    ),
  );

  // Missing Plan revision
  const noPlanRevPr = `
- **Task ID**: NEXORA-027
- **Task Reference**: docs/tasks/active/NEXORA-027-customer-management-backend.md
  `;
  const noPlanRevBinding = validatePrTaskBinding(noPlanRevPr, fixtureRoot);
  assert.equal(noPlanRevBinding.valid, false);
  assert.ok(
    noPlanRevBinding.failures.some((f) =>
      f.includes("missing required 'Plan revision'"),
    ),
  );

  // Filename Task ID mismatch
  const filenameMismatchPr = `
- **Task ID**: NEXORA-099
- **Task Reference**: docs/tasks/active/NEXORA-027-customer-management-backend.md
- **Plan revision**: rev-2026-10-21-reuse-v2
- **Design Snapshot**: ${TEST_SNAPSHOT}
- **Design SHA-256**: ${TEST_DIGEST}
  `;
  const filenameMismatchBinding = validatePrTaskBinding(
    filenameMismatchPr,
    fixtureRoot,
  );
  assert.equal(filenameMismatchBinding.valid, false);
  assert.ok(
    filenameMismatchBinding.failures.some((f) =>
      f.includes("PR Task ID mismatch"),
    ),
  );

  // Plan revision mismatch against task record
  const planMismatchPr = `
- **Task ID**: NEXORA-027
- **Task Reference**: docs/tasks/active/NEXORA-027-customer-management-backend.md
- **Plan revision**: rev-nonexistent-revision
- **Design Snapshot**: ${TEST_SNAPSHOT}
- **Design SHA-256**: ${TEST_DIGEST}
  `;
  const planMismatchBinding = validatePrTaskBinding(
    planMismatchPr,
    fixtureRoot,
  );
  assert.equal(planMismatchBinding.valid, false);
  assert.ok(
    planMismatchBinding.failures.some((f) =>
      f.includes("Plan revision mismatch"),
    ),
  );

  // Task reference containing path traversal rejected
  const traversalBinding = validatePrTaskBinding(
    `
- **Task ID**: NEXORA-027
- **Task Reference**: docs/tasks/active/../../etc/passwd.md
- **Plan revision**: rev-2026-10-21-reuse-v2
- **Design Snapshot**: ${TEST_SNAPSHOT}
- **Design SHA-256**: ${TEST_DIGEST}
    `,
    fixtureRoot,
  );
  assert.equal(traversalBinding.valid, false);
  assert.ok(
    traversalBinding.failures.some((f) => f.includes("path traversal")),
  );

  // Absolute path in task reference rejected
  const absoluteBinding = validatePrTaskBinding(
    `
- **Task ID**: NEXORA-027
- **Task Reference**: /docs/tasks/active/NEXORA-027-customer-management-backend.md
- **Plan revision**: rev-2026-10-21-reuse-v2
- **Design Snapshot**: ${TEST_SNAPSHOT}
- **Design SHA-256**: ${TEST_DIGEST}
    `,
    fixtureRoot,
  );
  assert.equal(absoluteBinding.valid, false);
  assert.ok(absoluteBinding.failures.some((f) => f.includes("path traversal")));

  // External URL in task reference rejected
  const urlBinding = validatePrTaskBinding(
    `
- **Task ID**: NEXORA-027
- **Task Reference**: https://example.com/fake-task.md
- **Plan revision**: rev-2026-10-21-reuse-v2
- **Design Snapshot**: ${TEST_SNAPSHOT}
- **Design SHA-256**: ${TEST_DIGEST}
    `,
    fixtureRoot,
  );
  assert.equal(urlBinding.valid, false);
  assert.ok(
    urlBinding.failures.some((f) =>
      f.includes("must be in 'docs/tasks/active/'"),
    ),
  );

  // Pointing to completed directory rejected
  const completedBinding = validatePrTaskBinding(
    `
- **Task ID**: NEXORA-001
- **Task Reference**: docs/tasks/completed/NEXORA-001-foundation.md
- **Plan revision**: rev-1
- **Design Snapshot**: ${TEST_SNAPSHOT}
- **Design SHA-256**: ${TEST_DIGEST}
    `,
    fixtureRoot,
  );
  assert.equal(completedBinding.valid, false);
  assert.ok(
    completedBinding.failures.some((f) =>
      f.includes("must be in 'docs/tasks/active/'"),
    ),
  );

  // Non-existent task file rejected
  const nonExistentBinding = validatePrTaskBinding(
    `
- **Task ID**: NEXORA-999
- **Task Reference**: docs/tasks/active/NEXORA-999-ghost.md
- **Plan revision**: rev-1
- **Design Snapshot**: ${TEST_SNAPSHOT}
- **Design SHA-256**: ${TEST_DIGEST}
    `,
    fixtureRoot,
  );
  assert.equal(nonExistentBinding.valid, false);
  assert.ok(
    nonExistentBinding.failures.some((f) => f.includes("does not exist")),
  );

  // Conflicting multiple task references rejected
  const conflictingBinding = validatePrTaskBinding(
    `
- **Task ID**: NEXORA-027
- **Task Reference**: docs/tasks/active/NEXORA-027-customer-management-backend.md
- **Plan revision**: rev-2026-10-21-reuse-v2
- **Design Snapshot**: ${TEST_SNAPSHOT}
- **Design SHA-256**: ${TEST_DIGEST}
- **Task Reference**: docs/tasks/active/NEXORA-003-engineering-workflow.md
    `,
    fixtureRoot,
  );
  assert.equal(conflictingBinding.valid, false);
  assert.ok(
    conflictingBinding.failures.some((f) =>
      f.includes("Conflicting Task Reference declarations"),
    ),
  );

  // Valid Markdown link pointing to canonical task passes
  const markdownLinkBinding = validatePrTaskBinding(
    `
- **Task ID**: NEXORA-027
- **Task Reference**: [NEXORA-027](docs/tasks/active/NEXORA-027-customer-management-backend.md)
- **Plan revision**: rev-2026-10-21-reuse-v2
- **Design Snapshot**: ${TEST_SNAPSHOT}
- **Design SHA-256**: ${TEST_DIGEST}
    `,
    fixtureRoot,
  );
  assert.equal(markdownLinkBinding.valid, true);
  assert.equal(markdownLinkBinding.tasks.length, 1);
  assert.equal(
    markdownLinkBinding.tasks[0].relPath,
    "docs/tasks/active/NEXORA-027-customer-management-backend.md",
  );
});

// ============================================================================
// Execution Context & CI Event Isolation (runPreflightCheck)
// ============================================================================

test("runPreflightCheck: PR CI mode fails closed on missing body, missing payload, or wrong repo; push verifies Git identity and local mode remains structural", async (t) => {
  const fixtureRoot = liveRepoFixture(t);
  fixtureGit(fixtureRoot, "init", "-q");
  const base = { sha: commitTaskTree(fixtureRoot, "baseline") };
  // 1. Missing PR body in pull_request CI mode fails
  const missingBodyResult = await runPreflightCheck(fixtureRoot, {
    isCi: true,
    eventName: "pull_request",
    eventPayload: {
      pull_request: { number: 23, body: "" },
      repository: { full_name: "dinhphuquy2k1/nexora" },
    },
  });
  assert.equal(missingBodyResult.success, false);
  assert.ok(
    missingBodyResult.failures.some((f) =>
      f.includes("PR description/body is empty or missing"),
    ),
  );

  // 2. Missing event payload fails
  const missingPayloadResult = await runPreflightCheck(fixtureRoot, {
    isCi: true,
    eventName: "pull_request",
    eventPayload: null,
  });
  assert.equal(missingPayloadResult.success, false);
  assert.ok(
    missingPayloadResult.failures.some((f) =>
      f.includes("Missing GitHub event payload"),
    ),
  );

  // 3. Repository mismatch fails
  const repoMismatchResult = await runPreflightCheck(fixtureRoot, {
    isCi: true,
    eventName: "pull_request",
    eventPayload: {
      pull_request: {
        number: 23,
        body: "- **Task ID**: NEXORA-027\n- **Task Reference**: docs/tasks/active/NEXORA-027-customer-management-backend.md\n- **Plan revision**: rev-2026-10-21-reuse-v2",
      },
      repository: { full_name: "attacker/malicious-repo" },
    },
  });
  assert.equal(repoMismatchResult.success, false);
  assert.ok(
    repoMismatchResult.failures.some((f) =>
      f.includes("Event repository mismatch"),
    ),
  );

  // 4. Missing PR number fails
  const noPrNumberResult = await runPreflightCheck(fixtureRoot, {
    isCi: true,
    eventName: "pull_request",
    eventPayload: {
      pull_request: {
        body: "- **Task ID**: NEXORA-027\n- **Task Reference**: docs/tasks/active/NEXORA-027-customer-management-backend.md\n- **Plan revision**: rev-2026-10-21-reuse-v2",
      },
      repository: { full_name: "dinhphuquy2k1/nexora" },
    },
  });
  assert.equal(noPrNumberResult.success, false);
  assert.ok(
    noPrNumberResult.failures.some((f) =>
      f.includes("Missing or invalid PR number"),
    ),
  );

  // 5. Valid PR CI plan binding succeeds without owner approval
  const validCiResult = await runPreflightCheck(fixtureRoot, {
    isCi: true,
    eventName: "pull_request",
    eventPayload: {
      pull_request: {
        number: 23,
        base,
        body: `
## Pull Request Preflight
- **Task ID**: NEXORA-027
- **Task Reference**: docs/tasks/active/NEXORA-027-customer-management-backend.md
- **Plan revision**: rev-2026-10-21-reuse-v2
- **Design Snapshot**: ${TEST_SNAPSHOT}
- **Design SHA-256**: ${TEST_DIGEST}
        `,
      },
      repository: { full_name: "dinhphuquy2k1/nexora" },
    },
    // Authentication is deliberately unavailable; plan integrity alone is enforced.
    githubToken: undefined,
    fetchFn: () => {
      throw Error("Approval API must not be called");
    },
  });
  assert.equal(validCiResult.success, true);
  assert.deepEqual(validCiResult.failures, []);

  // Owner approval is not needed even for tasks that retain historical pending metadata.
  const unapprovedCiResult = await runPreflightCheck(fixtureRoot, {
    isCi: true,
    eventName: "pull_request",
    eventPayload: {
      pull_request: {
        number: 23,
        base,
        body: [
          "Task ID: NEXORA-027",
          "Task Reference: docs/tasks/active/NEXORA-027-customer-management-backend.md",
          "Plan revision: rev-2026-10-21-reuse-v2",
          `Design Snapshot: ${TEST_SNAPSHOT}`,
          `Design SHA-256: ${TEST_DIGEST}`,
        ].join("\n"),
      },
      repository: { full_name: "dinhphuquy2k1/nexora" },
    },
    githubToken: "",
    fetchFn: () => {
      throw Error("Approval fetch is not permitted");
    },
  });
  assert.equal(
    unapprovedCiResult.success,
    true,
    unapprovedCiResult.failures.join("\n"),
  );

  // 6. Push to main checks the actual event range without a PR body
  const pushMainResult = await runPreflightCheck(fixtureRoot, {
    isCi: true,
    eventName: "push",
    eventPayload: {
      repository: { full_name: "dinhphuquy2k1/nexora" },
      ref: "refs/heads/main",
      before: base.sha,
      after: base.sha,
    },
  });
  assert.equal(pushMainResult.success, true);
  assert.deepEqual(pushMainResult.failures, []);

  // 7. Local mode succeeds without claiming GitHub approval
  const localResult = await runPreflightCheck(fixtureRoot, {
    isCi: false,
  });
  assert.equal(localResult.success, true);
  assert.deepEqual(localResult.failures, []);
});

// ============================================================================
// Copilot Instructions, Agent Skills & Scenarios
// ============================================================================

test("copilot instructions: backend.instructions.md has valid applyTo matching API ts files", async () => {
  const failures = await validateCopilotInstructions(root);
  assert.deepEqual(failures, []);
});

test("agent skills: portable relative links and metadata valid in .github/skills/", async () => {
  const failures = await validateAgentSkills(root);
  assert.deepEqual(failures, []);
});

test("recorded-plan skill guidance is consistent with ADR-009", () => {
  const skillText = readFileSync(
    resolve(root, ".github/skills/pre-implementation-review/SKILL.md"),
    "utf8",
  );
  const adrText = readFileSync(
    resolve(root, "docs/decisions/mandatory-pre-code-design-review.md"),
    "utf8",
  );
  assert.ok(skillText.includes("Plan Readiness Check"));
  assert.ok(skillText.includes("Do not request or wait for owner approval"));
  assert.equal(skillText.includes("Approval Check — Mandatory Stop"), false);
  assert.ok(adrText.includes("superseded; non-normative"));
  assert.equal(
    adrText.includes("stops before code editing if approval is missing"),
    false,
  );
  assert.ok(
    EXPECTED_SKILL_SCENARIOS.some(
      (item) => item.id === "recorded-design-handed",
    ),
  );
});

test("skill scenario fixtures validate expected decisions", () => {
  const fixtureResult = validateSkillEffectivenessFixtures();
  assert.deepEqual(fixtureResult.failures, []);
  assert.equal(fixtureResult.agentBehavioralEvaluation, "NOT RUN");

  assert.equal(EXPECTED_SKILL_SCENARIOS.length, 10);
  const ids = EXPECTED_SKILL_SCENARIOS.map((s) => s.id);
  assert.equal(new Set(ids).size, 10);
});

// Digest/path regressions use only their own disposable filesystem roots.
import * as preflight from "./preflight-policy-check.mjs";
import { createHash } from "node:crypto";
import {
  appendFileSync,
  copyFileSync,
  statSync,
  readdirSync,
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  rmSync,
  symlinkSync,
  unlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
const digestOf = (bytes) => createHash("sha256").update(bytes).digest("hex");
function integrityFixture(t) {
  const dir = mkdtempSync(resolve(tmpdir(), "nexora-design-integrity-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const taskPath = "docs/tasks/active/NEXORA-027-fixture.md";
  const snapshotPath = "docs/tasks/design-reviews/NEXORA-027-rev-1.md";
  mkdirSync(resolve(dir, "docs/tasks/active"), { recursive: true });
  mkdirSync(resolve(dir, "docs/tasks/design-reviews"), { recursive: true });
  const snapshot =
    "# Design snapshot\nTask ID: NEXORA-027\nPlan revision: rev-1\n\nSelected immutable decisions.\n";
  const digest = digestOf(Buffer.from(snapshot));
  writeFileSync(resolve(dir, snapshotPath), snapshot);
  const task = `# Task\nDocumentation Impact: REQUIRED\n## Design Review & Reuse Decision\nTask ID: NEXORA-027\nClassification: BOUNDED\nPlan revision: rev-1\nReviewed baseline: 4f93a74cfadbb89f71fa0b0feca8f83994f5bd86\nDesign Snapshot: ${snapshotPath}\nDesign SHA-256: ${digest}\nApproval authority: repository-owner\nApproval status: APPROVED\nApproval evidence: Existing owner directive; GitHub digest approval pending\n\ncomponent existing implementations domain owner reuse alternatives selected approach rationale risks verification\n`;
  writeFileSync(resolve(dir, taskPath), task);
  const pr = `Task ID: NEXORA-027\nTask Reference: ${taskPath}\nPlan revision: rev-1\nDesign Snapshot: ${snapshotPath}\nDesign SHA-256: ${digest}\n`;
  return { dir, taskPath, snapshotPath, snapshot, digest, task, pr };
}
test("integrity: hashes raw bytes and binds immutable content, not mutable execution evidence", (t) => {
  const f = integrityFixture(t);
  assert.equal(validatePrTaskBinding(f.pr, f.dir).valid, true);
  writeFileSync(
    resolve(f.dir, f.taskPath),
    f.task + "\n## Evidence\nUnrelated new execution report\n",
  );
  assert.equal(validatePrTaskBinding(f.pr, f.dir).valid, true);
  writeFileSync(
    resolve(f.dir, f.snapshotPath),
    f.snapshot + "material changed decision",
  );
  assert.equal(validatePrTaskBinding(f.pr, f.dir).valid, false);
  assert.equal(
    preflight.computeDesignDigest(Buffer.from(f.snapshot)),
    f.digest,
  );
  assert.notEqual(
    preflight.computeDesignDigest(
      Buffer.from(f.snapshot.replaceAll("\n", "\r\n")),
    ),
    f.digest,
  );
});

test("integrity: missing/malformed/mismatched digest, identity, revision and snapshot fail closed", (t) => {
  const f = integrityFixture(t);
  for (const pr of [
    f.pr.replace(`Design SHA-256: ${f.digest}\n`, ""),
    f.pr.replace(f.digest, "A".repeat(64)),
    f.pr.replace(f.digest, "g".repeat(64)),
    f.pr.replace(f.digest, "a".repeat(63)),
    f.pr.replace(f.digest, "b".repeat(64)),
    f.pr.replace(f.snapshotPath, "docs/tasks/design-reviews/missing.md"),
    f.pr + "Design Snapshot: docs/tasks/design-reviews/other.md\n",
    f.pr + "Design SHA-256: " + "b".repeat(64),
  ])
    assert.equal(validatePrTaskBinding(pr, f.dir).valid, false, pr);
  writeFileSync(
    resolve(f.dir, f.taskPath),
    f.task.replace(f.digest, "b".repeat(64)),
  );
  assert.equal(validatePrTaskBinding(f.pr, f.dir).valid, false);
  writeFileSync(resolve(f.dir, f.taskPath), f.task);
  for (const bad of [
    f.snapshot.replace("NEXORA-027", "NEXORA-999"),
    f.snapshot.replace("rev-1", "rev-other"),
  ]) {
    writeFileSync(resolve(f.dir, f.snapshotPath), bad);
    const changedDigest = digestOf(bad);
    writeFileSync(
      resolve(f.dir, f.taskPath),
      f.task.replaceAll(f.digest, changedDigest),
    );
    assert.equal(
      validatePrTaskBinding(f.pr.replaceAll(f.digest, changedDigest), f.dir)
        .valid,
      false,
    );
  }
});

test("provenance: task/snapshot paths require regular canonical files without symlink components", (t) => {
  const f = integrityFixture(t);
  assert.equal(
    validatePrTaskBinding(f.pr + "\nUnrelated prose ... ../example.md", f.dir)
      .valid,
    true,
  );
  for (const path of [
    "../outside.md",
    "/docs/tasks/active/NEXORA-027-fixture.md",
    "https://example.test/task.md",
    "docs/tasks/active/not-a-task.md",
    "docs/tasks/active/NEXORA-027-sub/NEXORA-027-fixture.md",
  ])
    assert.equal(
      validatePrTaskBinding(f.pr.replace(f.taskPath, path), f.dir).valid,
      false,
    );
  const outside = resolve(f.dir, "outside.md");
  writeFileSync(outside, f.task);
  unlinkSync(resolve(f.dir, f.taskPath));
  symlinkSync(outside, resolve(f.dir, f.taskPath));
  assert.equal(validatePrTaskBinding(f.pr, f.dir).valid, false);
  unlinkSync(resolve(f.dir, f.taskPath));
  mkdirSync(resolve(f.dir, f.taskPath));
  assert.equal(validatePrTaskBinding(f.pr, f.dir).valid, false);
  rmSync(resolve(f.dir, f.taskPath), { recursive: true });
  writeFileSync(resolve(f.dir, f.taskPath), f.task);
  unlinkSync(resolve(f.dir, f.snapshotPath));
  writeFileSync(outside, f.snapshot);
  symlinkSync(outside, resolve(f.dir, f.snapshotPath));
  assert.equal(validatePrTaskBinding(f.pr, f.dir).valid, false);
  unlinkSync(resolve(f.dir, f.snapshotPath));
  writeFileSync(resolve(f.dir, f.snapshotPath), f.snapshot);
  const realActive = resolve(f.dir, "active-physical");
  fixtureRenameSync(resolve(f.dir, "docs/tasks/active"), realActive);
  symlinkSync(realActive, resolve(f.dir, "docs/tasks/active"));
  assert.equal(validatePrTaskBinding(f.pr, f.dir).valid, false);
});
import { renameSync as fixtureRenameSync } from "node:fs";

test("provenance: task links to another regular active file and intermediate snapshot symlinks are rejected", (t) => {
  const f = integrityFixture(t);
  const sibling = resolve(f.dir, "docs/tasks/active/NEXORA-027-other.md");
  writeFileSync(sibling, f.task);
  unlinkSync(resolve(f.dir, f.taskPath));
  symlinkSync(sibling, resolve(f.dir, f.taskPath));
  assert.equal(validatePrTaskBinding(f.pr, f.dir).valid, false);
  unlinkSync(resolve(f.dir, f.taskPath));
  writeFileSync(resolve(f.dir, f.taskPath), f.task);
  fixtureRenameSync(
    resolve(f.dir, "docs/tasks/design-reviews"),
    resolve(f.dir, "snapshot-physical"),
  );
  symlinkSync(
    resolve(f.dir, "snapshot-physical"),
    resolve(f.dir, "docs/tasks/design-reviews"),
  );
  assert.equal(validatePrTaskBinding(f.pr, f.dir).valid, false);
});

test("integrity: new plan revision requires matching snapshot/digest, not another approval", (t) => {
  const f = integrityFixture(t);
  const nextSnapshot = f.snapshot.replace("rev-1", "rev-2");
  const nextDigest = digestOf(nextSnapshot);
  const nextPath = f.snapshotPath.replace("rev-1", "rev-2");
  writeFileSync(resolve(f.dir, nextPath), nextSnapshot);
  const nextTask = f.task
    .replaceAll("rev-1", "rev-2")
    .replaceAll(f.digest, nextDigest);
  writeFileSync(resolve(f.dir, f.taskPath), nextTask);
  const nextPr = f.pr
    .replaceAll("rev-1", "rev-2")
    .replaceAll(f.digest, nextDigest);
  assert.equal(validatePrTaskBinding(nextPr, f.dir).valid, true);
  assert.equal(validatePrTaskBinding(f.pr, f.dir).valid, false);
  assert.deepEqual(
    validateTaskDesignGovernance(nextTask, f.taskPath, {
      mode: "implementation",
    }),
    [],
  );
  writeFileSync(
    resolve(f.dir, f.taskPath),
    f.task + `\nDesign SHA-256: ${f.digest}\n`,
  );
  assert.equal(validatePrTaskBinding(f.pr, f.dir).valid, false);
});

test("integrity: missing snapshot/digest at task level and snapshot traversal remain invalid", (t) => {
  const f = integrityFixture(t);
  for (const key of ["Design Snapshot", "Design SHA-256"]) {
    writeFileSync(
      resolve(f.dir, f.taskPath),
      f.task.replace(new RegExp(`^${key}:.*\\n`, "m"), ""),
    );
    assert.equal(validatePrTaskBinding(f.pr, f.dir).valid, false);
  }
  writeFileSync(resolve(f.dir, f.taskPath), f.task);
  for (const path of [
    "docs/tasks/active/NEXORA-027-rev-1.md",
    "docs/tasks/design-reviews/../NEXORA-027-rev-1.md",
    "/tmp/NEXORA-027-rev-1.md",
    "file:outside.md",
  ]) {
    writeFileSync(
      resolve(f.dir, f.taskPath),
      f.task.replace(f.snapshotPath, path),
    );
    assert.equal(
      validatePrTaskBinding(f.pr.replace(f.snapshotPath, path), f.dir).valid,
      false,
    );
  }
});

test("plan-first: fresh task without approval metadata passes implementation governance and binding", (t) => {
  const f = integrityFixture(t);
  const cleanPlan = f.task
    .split("\n")
    .filter((line) => !/^Approval (?:authority|status|evidence):/.test(line))
    .join("\n");
  writeFileSync(resolve(f.dir, f.taskPath), cleanPlan);
  assert.deepEqual(
    validateTaskDesignGovernance(cleanPlan, f.taskPath, {
      mode: "implementation",
    }),
    [],
  );
  assert.equal(validatePrTaskBinding(f.pr, f.dir).valid, true);
  const noMatrix = cleanPlan.replace(
    "component existing implementations domain owner reuse alternatives selected approach rationale risks verification",
    "",
  );
  assert.ok(
    validateTaskDesignGovernance(noMatrix, f.taskPath, {
      mode: "implementation",
    }).length > 0,
  );
});

test("plan-first: a pending historical record may omit snapshot structurally but implementation requires plan snapshot", (t) => {
  const f = integrityFixture(t);
  const pending = f.task
    .replace(/^Design (?:Snapshot|SHA-256):.*\n/gm, "")
    .replace("Approval status: APPROVED", "Approval status: PENDING_REVIEW");
  assert.deepEqual(
    validateTaskDesignGovernance(pending, f.taskPath, { mode: "structural" }),
    [],
  );
  assert.ok(
    validateTaskDesignGovernance(pending, f.taskPath, {
      mode: "implementation",
    }).length > 0,
  );
});

test("integrity: empty duplicate metadata cannot be hidden before a valid task field", (t) => {
  const f = integrityFixture(t);
  writeFileSync(
    resolve(f.dir, f.taskPath),
    f.task.replace("Task ID: NEXORA-027", "Task ID: \nTask ID: NEXORA-027"),
  );
  assert.equal(validatePrTaskBinding(f.pr, f.dir).valid, false);
});

test("runPreflightCheck: explicit event inputs override isolated environment fallback", async (t) => {
  const fixtureRoot = liveRepoFixture(t);
  fixtureGit(fixtureRoot, "init", "-q");
  const base = { sha: commitTaskTree(fixtureRoot, "baseline") };
  const dir = mkdtempSync(resolve(tmpdir(), "nexora-event-input-"));
  const hadPath = Object.hasOwn(process.env, "GITHUB_EVENT_PATH");
  const originalPath = process.env.GITHUB_EVENT_PATH;
  const eventPath = resolve(dir, "event.json");
  const event = {
    repository: { full_name: "dinhphuquy2k1/nexora" },
    pull_request: {
      number: 23,
      base,
      body: `- **Task ID**: NEXORA-027\n- **Task Reference**: docs/tasks/active/NEXORA-027-customer-management-backend.md\n- **Plan revision**: rev-2026-10-21-reuse-v2\n- **Design Snapshot**: ${TEST_SNAPSHOT}\n- **Design SHA-256**: ${TEST_DIGEST}`,
    },
  };
  const options = {
    isCi: true,
    eventName: "pull_request",
    githubToken: "mock-token",
    fetchFn: () => {
      throw Error("Owner approval API must not be called");
    },
  };
  try {
    writeFileSync(eventPath, JSON.stringify(event));
    process.env.GITHUB_EVENT_PATH = eventPath;
    for (const eventPayload of [null, undefined]) {
      const result = await runPreflightCheck(fixtureRoot, {
        ...options,
        eventPayload,
      });
      assert.equal(result.success, false);
      assert.ok(
        result.failures.some((f) => f.includes("Missing GitHub event payload")),
      );
    }
    const fallback = await runPreflightCheck(fixtureRoot, options);
    assert.equal(fallback.success, true, fallback.failures.join("\n"));
    const explicit = await runPreflightCheck(fixtureRoot, {
      ...options,
      eventPayload: {
        ...event,
        repository: { full_name: "attacker/wrong-repo" },
      },
    });
    assert.equal(explicit.success, false);
    assert.ok(
      explicit.failures.some((f) => f.includes("Event repository mismatch")),
    );
    for (const invalidPath of [
      resolve(dir, "missing.json"),
      eventPath,
      undefined,
    ]) {
      if (invalidPath === eventPath) writeFileSync(eventPath, "{corrupt");
      if (invalidPath === undefined) delete process.env.GITHUB_EVENT_PATH;
      else process.env.GITHUB_EVENT_PATH = invalidPath;
      const result = await runPreflightCheck(fixtureRoot, options);
      assert.equal(result.success, false);
      assert.ok(
        result.failures.some((f) => f.includes("Missing GitHub event payload")),
      );
      if (invalidPath !== undefined) {
        assert.ok(
          result.failures.some((f) =>
            f.includes("Missing or invalid GITHUB_EVENT_PATH payload"),
          ),
        );
      }
    }
  } finally {
    if (hadPath) process.env.GITHUB_EVENT_PATH = originalPath;
    else delete process.env.GITHUB_EVENT_PATH;
    rmSync(dir, { recursive: true, force: true });
  }
});

test("PR retention guard validates historical removals against a real Git base", async (t) => {
  const completed = "docs/tasks/completed/NEXORA-900-fixture.md";
  const active = "docs/tasks/active/NEXORA-900-fixture.md";
  const snapshot = "docs/tasks/design-reviews/NEXORA-900-fixture-v1.md";
  const receipt = (
    scope = "ORDINARY SPIKE",
    bindings = "NONE",
    link = "https://github.com/dinhphuquy2k1/nexora/pull/900",
  ) => `
## SPIKE retirement audit

| Completed record | Retention scope | Open PR bindings | Historical permalink |
| --- | --- | --- | --- |
| \`${completed}\` | ${scope} | ${bindings} | ${link} |
`;
  const cases = [
    {
      name: "completed SPIKE may retire with a complete audit",
      audit: receipt(),
    },
    {
      name: "active task cannot be removed before closure",
      active: true,
      audit: receipt(),
      error: /active task/i,
    },
    { name: "ordinary closure remains valid", active: true, closure: true },
    { name: "an unchanged snapshot is accepted", keep: true },
    {
      name: "an added design revision is accepted",
      keep: true,
      newRevision: true,
    },
    {
      name: "an existing snapshot with changed bytes fails",
      keep: true,
      modify: true,
      error: /immutable design snapshot/i,
    },
    {
      name: "adding a new revision cannot authorize modifying the old snapshot",
      keep: true,
      modify: true,
      newRevision: true,
      error: /immutable design snapshot/i,
    },
    {
      name: "changing the bound active snapshot fails",
      keep: true,
      active: true,
      modify: true,
      error: /immutable design snapshot/i,
    },

    {
      name: "previously existing completed file does not prove closure",
      active: true,
      existing: true,
      error: /new completed record/i,
    },
    {
      name: "status-only tombstone does not prove closure",
      active: true,
      closure: true,
      tombstone: true,
      error: /plan and evidence intact/i,
    },
    {
      name: "historical FAIL cannot be moved into an HTML comment",
      active: true,
      closure: true,
      hiddenEvidence: true,
      error: /historical Evidence rows/i,
    },
    {
      name: "historical FAIL cannot be detached from its Evidence table",
      active: true,
      closure: true,
      detachedEvidence: true,
      error: /historical Evidence rows/i,
    },
    {
      name: "regular evidence cannot be replaced by a symlink",
      symlink: true,
      audit: receipt(),
      error: /Git file type/i,
    },
    {
      name: "open PR dependency blocks retirement",
      audit: receipt("ORDINARY SPIKE", "PR #85"),
      error: /Open PR bindings/i,
    },
    {
      name: "protected scope cannot use the SPIKE rule",
      audit: receipt("PROTECTED SECURITY"),
      error: /Retention scope/i,
    },
    {
      name: "feature classification cannot use the SPIKE rule",
      classification: "SIGNIFICANT",
      audit: receipt(),
      error: /completed SPIKE/i,
    },
    {
      name: "an indented code block cannot supply the retirement receipt",
      audit: receipt().replace(/^\|.*$/gm, (line) => "    " + line),
      error: /retirement audit/i,
    },
    {
      name: "a literal HTML block cannot supply the retirement receipt",
      audit: "<pre>\n" + receipt() + "</pre>\n",
      error: /retirement audit/i,
    },
    {
      name: "an opaque HTML block cannot supply the retirement receipt",
      audit: "\n<div>\n" + receipt().trimStart() + "</div>\n",
      error: /retirement audit/i,
    },
    { name: "missing scope audit fails closed", error: /retirement audit/i },
    {
      name: "a detached retirement row is not part of the receipt table",
      audit: receipt().replace(
        "| `" + completed,
        "\nUnrelated prose\n\n| `" + completed,
      ),
      error: /retirement audit/i,
    },

    {
      name: "missing historical permalink fails closed",
      audit: receipt("ORDINARY SPIKE", "NONE", "unknown"),
      error: /historical permalink/i,
    },
    {
      name: "another active task binding blocks a snapshot removal",
      audit: receipt(),
      binding: true,
      error: /active task references/i,
    },
    {
      name: "missing base fails closed",
      audit: receipt(),
      baseOverride: "",
      error: /retention base/i,
    },
    {
      name: "missing snapshot Git object fails closed",
      audit: receipt(),
      missingBlob: true,
      error: /retention base/i,
    },
    {
      name: "unavailable base commit fails closed",
      audit: receipt(),
      baseOverride: "f".repeat(40),
      error: /retention base/i,
    },
  ];
  for (const scenario of cases) {
    await t.test(scenario.name, (child) => {
      if (scenario.symlink && process.platform === "win32") {
        child.skip("Git symlink fixture requires symlink privileges");
        return;
      }
      const dir = mkdtempSync(resolve(tmpdir(), "nexora-governed-removal-"));
      child.after(() => rmSync(dir, { recursive: true, force: true }));
      for (const folder of ["active", "completed", "design-reviews"])
        mkdirSync(resolve(dir, "docs/tasks", folder), { recursive: true });
      const source = `Status: ${scenario.active ? "VERIFICATION PENDING" : "COMPLETED"}\n\n## Design Review & Reuse Decision\n\nTask ID: NEXORA-900\nClassification: ${scenario.classification ?? "SPIKE"}\nPlan revision: fixture-v1\nReviewed baseline: base\n\n## Evidence\n\n| Claim | Evidence | Date | Result |\n| --- | --- | --- | --- |\n| Historical result | Executed test | 2026-12-09 | FAIL |\n`;
      const original = resolve(dir, scenario.active ? active : completed);
      writeFileSync(original, source);
      if (scenario.existing)
        writeFileSync(
          resolve(dir, completed),
          source.replace("VERIFICATION PENDING", "COMPLETED"),
        );
      writeFileSync(resolve(dir, snapshot), "# Original design\n");
      fixtureGit(dir, "init", "-q");
      const base = commitTaskTree(dir, "baseline");
      if (!scenario.keep) rmSync(original);
      if (scenario.modify)
        writeFileSync(resolve(dir, snapshot), "# Changed design\n");
      if (scenario.newRevision)
        writeFileSync(
          resolve(dir, snapshot.replace("-v1", "-v2")),
          "# New revision\n",
        );
      if (scenario.closure) {
        let closed = scenario.tombstone
          ? "Status: COMPLETED\n"
          : source.replace("VERIFICATION PENDING", "COMPLETED");
        const failed =
          "| Historical result | Executed test | 2026-12-09 | FAIL |";
        const passed = "| Later result | Executed test | 2026-12-09 | PASS |";
        if (scenario.hiddenEvidence)
          closed = closed.replace(failed, `${passed}\n\n<!--\n${failed}\n-->`);
        if (scenario.detachedEvidence)
          closed = closed.replace(failed, `${passed}\n\n${failed}`);
        writeFileSync(resolve(dir, completed), closed);
      } else if (!scenario.keep) rmSync(resolve(dir, snapshot));
      if (scenario.symlink)
        symlinkSync("unavailable-target.md", resolve(dir, snapshot));
      if (scenario.binding)
        writeFileSync(
          resolve(dir, "docs/tasks/active/NEXORA-901-dependent.md"),
          `## Design Review & Reuse Decision\n\nDesign Snapshot: ${snapshot}\n`,
        );
      const owner = writeRetirementTask(
        dir,
        "NEXORA-902",
        [completed, snapshot],
        scenario.audit ?? "",
      );
      commitTaskTree(dir, "candidate");
      if (scenario.missingBlob) {
        const object = fixtureGit(dir, "rev-parse", base + ":" + snapshot);
        rmSync(
          resolve(dir, ".git/objects", object.slice(0, 2), object.slice(2)),
        );
      }
      const failures = validateGovernedEvidenceRemovals(
        dir,
        scenario.baseOverride ?? base,
        owner.task,
      );
      if (scenario.error) assert.match(failures.join("\n"), scenario.error);
      else assert.deepEqual(failures, []);
    });
  }
});

test("push preflight uses the complete main event range and accepts a merged audited retirement", async (t) => {
  const dir = liveRepoFixture(t);
  const completed = "docs/tasks/completed/NEXORA-908-spike.md";
  const snapshot = "docs/tasks/design-reviews/NEXORA-908-spike-v1.md";
  rmSync(resolve(dir, "docs/tasks/completed"));
  mkdirSync(resolve(dir, "docs/tasks/completed"));
  writeFileSync(
    resolve(dir, completed),
    "Status: COMPLETED\n\n## Design Review & Reuse Decision\n\nTask ID: NEXORA-908\nClassification: SPIKE\nPlan revision: fixture-v1\nReviewed baseline: base\n",
  );
  writeFileSync(resolve(dir, snapshot), "# Base design\n");
  fixtureGit(dir, "init", "-q", "-b", "main");
  const base = commitTaskTree(dir, "base");
  const runPush = (after, extra = {}) =>
    runPreflightCheck(dir, {
      isCi: true,
      eventName: "push",
      eventPayload: {
        repository: { full_name: "dinhphuquy2k1/nexora" },
        ref: "refs/heads/main",
        before: base,
        after,
        ...extra,
      },
    });

  await t.test(
    "rejects a missing event, invalid ref, unavailable base, and mismatched after",
    async () => {
      const missing = await runPreflightCheck(dir, {
        isCi: true,
        eventName: "push",
        eventPayload: null,
      });
      assert.equal(missing.success, false);
      assert.match(
        (await runPush(base, { ref: "refs/heads/feature" })).failures.join(
          "\n",
        ),
        /main push event/i,
      );
      assert.match(
        (await runPush(base, { before: "f".repeat(40) })).failures.join("\n"),
        /retention base/i,
      );
      assert.match(
        (await runPush("a".repeat(40))).failures.join("\n"),
        /push checkout/i,
      );
    },
  );
  await t.test(
    "detects a modification in the first commit of a multi-commit push",
    async () => {
      fixtureGit(dir, "checkout", "-qb", "modified", base);
      writeFileSync(resolve(dir, snapshot), "# Modified design\n");
      commitTaskTree(dir, "modify existing design");
      writeFileSync(
        resolve(dir, "docs/tasks/design-reviews/NEXORA-909-new-v1.md"),
        "# New design\n",
      );
      const head = commitTaskTree(dir, "second commit");
      const result = await runPush(head);
      assert.match(result.failures.join("\n"), /immutable design snapshot/i);
    },
  );
  await t.test(
    "detects a direct retirement without a receipt and accepts a normal merge with a new receipt",
    async () => {
      fixtureGit(dir, "checkout", "-qb", "cleanup", base);
      rmSync(resolve(dir, completed));
      rmSync(resolve(dir, snapshot));
      const head = commitTaskTree(dir, "retire without receipt");
      assert.match(
        (await runPush(head)).failures.join("\n"),
        /retirement audit/i,
      );
      writeRetirementTask(
        dir,
        "NEXORA-911",
        [completed, snapshot],
        `
## SPIKE retirement audit

| Completed record | Retention scope | Open PR bindings | Historical permalink |
| --- | --- | --- | --- |
| \`${completed}\` | ORDINARY SPIKE | NONE | https://github.com/dinhphuquy2k1/nexora/pull/908 |
`,
      );
      commitTaskTree(dir, "record audit in active task");
      fixtureGit(dir, "checkout", "-q", "main");
      fixtureGit(dir, "merge", "--no-ff", "--no-edit", "cleanup");
      const merged = fixtureGit(dir, "rev-parse", "HEAD");
      const result = await runPush(merged);
      assert.equal(result.success, true, result.failures.join("\n"));
    },
  );
  await t.test(
    "moving a cleanup task cannot make its stale receipt new",
    async () => {
      fixtureGit(dir, "checkout", "-qb", "close-old-audit", base);
      const historicalPr = "https://github.com/dinhphuquy2k1/nexora/pull/908";
      const owner = writeRetirementTask(
        dir,
        "NEXORA-910",
        [completed, snapshot],
        `
## Evidence

| Claim | Evidence | Date | Result |
| --- | --- | --- | --- |
| Audit | Frozen result | 2026-12-09 | PASS |

## SPIKE retirement audit

| Completed record | Retention scope | Open PR bindings | Historical permalink |
| --- | --- | --- | --- |
| \`${completed}\` | ORDINARY SPIKE | NONE | ${historicalPr} |
`,
      );
      const activeCleanup = resolve(dir, owner.task);
      const closedCleanup = resolve(
        dir,
        owner.task.replace("/active/", "/completed/"),
      );
      const audited = owner.source;
      const auditedBase = commitTaskTree(dir, "previous audit already on main");
      writeFileSync(
        closedCleanup,
        audited.replace(/^Status: .*$/m, "Status: COMPLETED"),
      );
      rmSync(activeCleanup);
      rmSync(resolve(dir, completed));
      rmSync(resolve(dir, snapshot));
      const retired = commitTaskTree(
        dir,
        "close cleanup and remove evidence after stale audit",
      );
      assert.match(
        (await runPush(retired, { before: auditedBase })).failures.join("\n"),
        /retirement audit/i,
      );

      const renewed = readFileSync(closedCleanup, "utf8").replace(
        historicalPr,
        "https://github.com/dinhphuquy2k1/nexora/commit/" + "a".repeat(40),
      );
      writeFileSync(closedCleanup, renewed);
      const verified = commitTaskTree(dir, "record the new audit");
      const result = await runPush(verified, { before: auditedBase });
      assert.equal(result.success, true, result.failures.join("\n"));
    },
  );
});

test("completed task edits preserve every historical Evidence cell and duplicate", async (t) => {
  const file = "docs/tasks/completed/NEXORA-919-evidence.md";
  const historicalPass =
    "| Original success | CI receipt | 2026-12-08 | PASS |";
  const historicalFail =
    "| Original failure | CI receipt | 2026-12-08 | FAIL |";
  const evidence = `## Evidence

| Claim | Evidence | Date | Result |
| --- | --- | --- | --- |
${historicalPass}
${historicalFail}
${historicalFail}
`;
  const source = `Status: COMPLETED

## Design Review & Reuse Decision

Task ID: NEXORA-919
Classification: BOUNDED
Plan revision: fixture-v1
Reviewed baseline: base

${evidence}`;
  const cases = [
    ["unchanged", source],
    [
      "append a valid row",
      source + "| New result | New receipt | 2026-12-09 | PASS |\n",
    ],
    ["append provenance", source + "\n## Provenance\n\nNew context.\n"],
    [
      "drop historical failure",
      source.replaceAll(historicalFail + "\n", ""),
      /historical evidence/i,
    ],
    [
      "drop historical success",
      source.replace(historicalPass + "\n", ""),
      /historical evidence/i,
    ],
    [
      "rewrite FAIL to PASS",
      source.replace(historicalFail, historicalFail.replace("FAIL", "PASS")),
      /historical evidence/i,
    ],
    [
      "rewrite Claim",
      source.replace("Original failure", "Changed claim"),
      /historical evidence/i,
    ],
    [
      "rewrite Evidence",
      source.replace("CI receipt", "Replacement receipt"),
      /historical evidence/i,
    ],
    [
      "rewrite Date",
      source.replace("2026-12-08", "2026-12-09"),
      /historical evidence/i,
    ],
    [
      "hide a row",
      source.replace(historicalFail, "<!--\n" + historicalFail + "\n-->"),
      /historical evidence/i,
    ],
    [
      "detach a row",
      source.replace(
        "\n" + historicalFail + "\n",
        "\n\n" + historicalFail + "\n",
      ),
      /historical evidence/i,
    ],
    [
      "drop one duplicate",
      source.replace(historicalFail + "\n", ""),
      /historical evidence/i,
    ],
    [
      "corrupt an appended row",
      source + "| New | Reference | 2026-99-99 | FAIL |\n",
      /invalid Evidence date/i,
    ],
    [
      "corrupt table schema",
      source.replace(
        "| Claim | Evidence | Date | Result |",
        "| Name | Evidence | Date | Result |",
      ),
      /Evidence table headers/i,
    ],
    [
      "alter a completed plan",
      source.replace("fixture-v1", "fixture-v2"),
      /completed task.*identity/i,
    ],
    [
      "indent the Evidence table as code",
      source.replace(/^\|.*$/gm, (line) => "    " + line),
      /historical Evidence rows/i,
    ],
    [
      "place the Evidence table inside literal HTML",
      source.replace("| Claim", "<pre>\n| Claim") + "</pre>\n",
      /historical Evidence rows/i,
    ],
    [
      "alter the completed provenance baseline",
      source.replace("Reviewed baseline: base", "Reviewed baseline: changed"),
      /completed task.*identity/i,
    ],
    [
      "place an Evidence table inside opaque HTML",
      source.replace("| Claim", "<div>\n| Claim") + "</div>\n",
      /historical Evidence rows/i,
    ],
    [
      "attach the Evidence pipes to a paragraph rather than a table",
      source.replace("| Claim", "Paragraph before the table.\n| Claim"),
      /historical Evidence rows/i,
    ],
  ];
  for (const [name, next, error] of cases) {
    await t.test(name, (child) => {
      const dir = mkdtempSync(resolve(tmpdir(), "nexora-completed-evidence-"));
      child.after(() => rmSync(dir, { recursive: true, force: true }));
      mkdirSync(resolve(dir, "docs/tasks/completed"), { recursive: true });
      writeFileSync(resolve(dir, file), source);
      fixtureGit(dir, "init", "-q");
      const base = commitTaskTree(dir, "evidence on main");
      writeFileSync(resolve(dir, file), next);
      if (source === next)
        fixtureGit(dir, "commit", "--allow-empty", "-qm", "unrelated change");
      else commitTaskTree(dir, "candidate");
      const failures = validateGovernedEvidenceRemovals(dir, base);
      if (error) assert.match(failures.join("\n"), error);
      else assert.deepEqual(failures, []);
    });
  }
});

test("completed task edits retain documented legacy status compatibility", (t) => {
  const dir = mkdtempSync(resolve(tmpdir(), "nexora-legacy-evidence-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const completed = resolve(dir, "docs/tasks/completed");
  mkdirSync(completed, { recursive: true });
  const proseOnly = resolve(completed, "NEXORA-001-historical.md");
  const legacyStatus = resolve(completed, "NEXORA-027-historical.md");
  writeFileSync(proseOnly, "# Historical prose\n");
  writeFileSync(legacyStatus, "Task: COMPLETED\n");
  fixtureGit(dir, "init", "-q");
  const base = commitTaskTree(dir, "legacy records");
  appendFileSync(proseOnly, "\nAdditional provenance.\n");
  appendFileSync(legacyStatus, "\nAdditional provenance.\n");
  commitTaskTree(dir, "retained status and prose");
  assert.deepEqual(validateGovernedEvidenceRemovals(dir, base), []);
});

function writeRetirementTask(
  dir,
  id,
  scope,
  audit,
  wrapScope = (text) => text,
) {
  const rev = "rev-retirement-v1";
  const snapshot = `docs/tasks/design-reviews/${id}-${rev}.md`;
  const task = `docs/tasks/active/${id}-task.md`;
  const immutable =
    `# Plan\n\nTask ID: ${id}\nPlan revision: ${rev}\n` +
    (scope.length
      ? wrapScope(
          "\n## SPIKE retirement scope\n\n" +
            scope.map((file) => "- `" + file + "`").join("\n") +
            "\n",
        )
      : "");
  const fields = `Task ID: ${id}\nPlan revision: ${rev}\nDesign Snapshot: ${snapshot}\nDesign SHA-256: ${digestOf(Buffer.from(immutable))}\n`;
  const source = `# Task\n\nStatus: VERIFICATION PENDING\nDocumentation Impact: REQUIRED\n\n## Design Review & Reuse Decision\n\n${fields}Classification: BOUNDED\nReviewed baseline: fixture\n\ncomponent existing implementations domain owner reuse alternatives selected approach rationale risks verification\n${audit}`;
  writeFileSync(resolve(dir, snapshot), immutable);
  writeFileSync(resolve(dir, task), source);
  return { task, source, body: `Task Reference: ${task}\n${fields}` };
}

test("a retirement receipt requires the bound cleanup plan to own the deleted paths in PR and push", async (t) => {
  const dir = liveRepoFixture(t);
  const completed = "docs/tasks/completed/NEXORA-920-spike.md";
  const snapshot = "docs/tasks/design-reviews/NEXORA-920-spike-v1.md";
  rmSync(resolve(dir, "docs/tasks/completed"));
  mkdirSync(resolve(dir, "docs/tasks/completed"));
  writeFileSync(
    resolve(dir, completed),
    "Status: COMPLETED\n\n## Design Review & Reuse Decision\n\nTask ID: NEXORA-920\nClassification: SPIKE\nPlan revision: fixture-v1\nReviewed baseline: base\n\n## Evidence\n\n| Claim | Evidence | Date | Result |\n| --- | --- | --- | --- |\n| Historical | CI | 2026-12-08 | FAIL |\n",
  );
  writeFileSync(resolve(dir, snapshot), "# Old snapshot\n");
  const owner = writeRetirementTask(
    dir,
    "NEXORA-922",
    [completed, snapshot],
    "",
  );
  const unrelated = writeRetirementTask(dir, "NEXORA-921", [], "");
  const partial = writeRetirementTask(dir, "NEXORA-923", [completed], "");
  const hidden = writeRetirementTask(
    dir,
    "NEXORA-924",
    [completed, snapshot],
    "",
    (text) => "\n<pre>\n" + text + "</pre>\n",
  );

  const wrapped = writeRetirementTask(
    dir,
    "NEXORA-925",
    [completed, snapshot],
    "",
    (text) => "\n<div>\n" + text.trimStart() + "</div>\n",
  );
  fixtureGit(dir, "init", "-q");
  const base = commitTaskTree(dir, "base");
  const repository = { full_name: "dinhphuquy2k1/nexora" };
  const audit = `
## SPIKE retirement audit

| Completed record | Retention scope | Open PR bindings | Historical permalink |
| --- | --- | --- | --- |
| \`${completed}\` | ORDINARY SPIKE | NONE | https://github.com/dinhphuquy2k1/nexora/pull/920 |
`;
  const cases = [
    ["unrelated", unrelated, /retirement scope/i],
    ["partial", partial, /retirement scope/i],
    ["hidden-scope", hidden, /retirement scope/i],
    ["wrapped-scope", wrapped, /retirement scope/i],
    ["owner", owner, undefined],
    ["modify-evidence", owner, /historical Evidence rows/i],
  ];
  for (const [name, record, error] of cases) {
    const accepted = !error;
    await t.test(name, async () => {
      fixtureGit(dir, "checkout", "-qb", name, base);
      if (name === "modify-evidence") {
        const evidence = readFileSync(resolve(dir, completed), "utf8");
        writeFileSync(
          resolve(dir, completed),
          evidence.replace("| FAIL |", "| PASS |"),
        );
      } else {
        rmSync(resolve(dir, completed));
        rmSync(resolve(dir, snapshot));
        writeFileSync(resolve(dir, record.task), record.source + audit);
      }
      const after = commitTaskTree(dir, "retire SPIKE");
      const outcomes = [];
      for (const [eventName, eventPayload] of [
        [
          "pull_request",
          {
            repository,
            pull_request: {
              number: 1,
              base: { sha: base },
              body: record.body,
            },
          },
        ],
        ["push", { repository, ref: "refs/heads/main", before: base, after }],
      ]) {
        const result = await runPreflightCheck(dir, {
          isCi: true,
          eventName,
          eventPayload,
        });
        outcomes.push([eventName, result.success, result.failures.join("\n")]);
      }
      assert.deepEqual(
        outcomes.map(([event, success]) => [event, success]),
        [
          ["pull_request", accepted],
          ["push", accepted],
        ],
        JSON.stringify(outcomes),
      );
      if (!accepted)
        for (const [, , failures] of outcomes) assert.match(failures, error);
    });
  }
});

test("a newly recorded Evidence table requires a contiguous first data row", (t) => {
  const dir = mkdtempSync(resolve(tmpdir(), "nexora-first-evidence-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const completed = resolve(dir, "docs/tasks/completed");
  mkdirSync(completed, { recursive: true });
  const file = resolve(completed, "NEXORA-929-fixture.md");
  writeFileSync(file, "Status: COMPLETED\n\nOriginal historical prose.\n");
  fixtureGit(dir, "init", "-q");
  const base = commitTaskTree(dir, "base with no Evidence table");
  const table = `Status: COMPLETED

Verification: VERIFIED

## Evidence

| Claim | Evidence | Date | Result |
| --- | --- | --- | --- |
`;
  const row = "| Claim | Reference | 2026-12-09 | PASS |\n";
  writeFileSync(file, table + "\n" + row);
  commitTaskTree(dir, "detached first row");
  assert.match(
    validateGovernedEvidenceRemovals(dir, base).join("\n"),
    /must contain at least one data row/i,
  );
  writeFileSync(file, table + row);
  commitTaskTree(dir, "actual first row");
  assert.deepEqual(validateGovernedEvidenceRemovals(dir, base), []);
});

test("active task edits preserve historical Evidence in PR and main push events", async (t) => {
  const dir = liveRepoFixture(t);
  const historicalFail =
    "| Initial regression | Test A | 2026-12-08 | FAIL |\n";
  const historicalPass =
    "| Verified correction | Test B | 2026-12-09 | PASS |\n";
  const header = "| Claim | Evidence | Date | Result |";
  const evidence = `
## Evidence

${header}
| --- | --- | --- | --- |
${historicalPass}${historicalFail}${historicalFail}`;
  const record = writeRetirementTask(dir, "NEXORA-930", [], evidence);
  const unverified = writeRetirementTask(dir, "NEXORA-931", [], "");
  fixtureGit(dir, "init", "-qb", "main");
  const base = commitTaskTree(dir, "active Evidence already on main");
  const repository = { full_name: "dinhphuquy2k1/nexora" };
  const changedEvidence = /historical Evidence rows must remain visible/i;
  const cases = [
    [
      "remove historical FAIL while keeping PASS",
      record.source.replaceAll(historicalFail, ""),
      changedEvidence,
    ],
    [
      "remove historical PASS",
      record.source.replace(historicalPass, ""),
      changedEvidence,
    ],
    [
      "turn FAIL into PASS",
      record.source.replace(
        historicalFail,
        historicalFail.replace("FAIL", "PASS"),
      ),
      changedEvidence,
    ],
    [
      "rewrite Evidence",
      record.source.replace("Test A", "New receipt"),
      changedEvidence,
    ],
    [
      "rewrite Claim",
      record.source.replace("Initial regression", "Another claim"),
      changedEvidence,
    ],
    [
      "rewrite Date",
      record.source.replace("2026-12-08", "2026-12-07"),
      changedEvidence,
    ],
    [
      "hide a historical row in an HTML comment",
      record.source.replace(
        historicalFail,
        "<!--\n" + historicalFail + "-->\n",
      ),
      changedEvidence,
    ],
    [
      "hide a historical row in a fenced code block",
      record.source.replace(
        historicalFail,
        "\x60\x60\x60\n" + historicalFail + "\x60\x60\x60\n",
      ),
      changedEvidence,
    ],
    [
      "detach a historical row from the canonical table",
      record.source.replace(historicalFail, "\n" + historicalFail),
      changedEvidence,
    ],
    [
      "remove one of two identical rows",
      record.source.replace(historicalFail, ""),
      changedEvidence,
    ],
    [
      "remove the entire historical table",
      record.source.replace(evidence, ""),
      changedEvidence,
    ],
    [
      "replace the historical table with malformed content",
      record.source.replace(header, "| Invalid evidence |"),
      /Evidence table headers/i,
    ],
    [
      "append a malformed row to retained history",
      record.source + "| New | Test C | 2026-12-32 | FAIL |\n",
      /invalid Evidence date/i,
    ],
    ["retain unchanged historical Evidence", record.source],
    [
      "append a new PASS",
      record.source + "| New success | Test C | 2026-12-09 | PASS |\n",
    ],
    [
      "append a new FAIL",
      record.source + "| New failure | Test C | 2026-12-09 | FAIL |\n",
    ],
    [
      "edit task scope and progress while retaining Evidence",
      record.source
        .replace("# Task", "# Updated task\n\n## Scope\n\nRefined scope.")
        .replace("Status: VERIFICATION PENDING", "Status: IN PROGRESS"),
    ],
    ["bind a new plan revision while retaining Evidence", record.source],
    [
      "update a task without historical Evidence",
      unverified.source + "\nProgress.\n",
      undefined,
      unverified,
    ],
    [
      "add the first Evidence table",
      unverified.source + evidence,
      undefined,
      unverified,
    ],
    [
      "reject a malformed first Evidence table",
      unverified.source + evidence.replace(header, "| Invalid evidence |"),
      /Evidence table headers/i,
      unverified,
    ],
  ];

  for (const [name, next, error, task = record] of cases) {
    await t.test(name, async () => {
      fixtureGit(dir, "checkout", "--detach", "-q", base);
      let source = next;
      let body = task.body;
      if (name === "bind a new plan revision while retaining Evidence") {
        const revision = "rev-active-evidence-v2";
        const immutable = `# Updated plan\n\nTask ID: NEXORA-930\nPlan revision: ${revision}\n`;
        const oldSnapshot =
          "docs/tasks/design-reviews/NEXORA-930-rev-retirement-v1.md";
        const newSnapshot = `docs/tasks/design-reviews/NEXORA-930-${revision}.md`;
        const oldDigest = digestOf(readFileSync(resolve(dir, oldSnapshot)));
        const updateBinding = (text) =>
          text
            .replace(oldSnapshot, newSnapshot)
            .replace(
              "Plan revision: rev-retirement-v1",
              `Plan revision: ${revision}`,
            )
            .replace(oldDigest, digestOf(Buffer.from(immutable)));
        writeFileSync(resolve(dir, newSnapshot), immutable);
        source = updateBinding(source);
        body = updateBinding(body);
      }
      writeFileSync(resolve(dir, task.task), source);
      if (source === task.source)
        fixtureGit(dir, "commit", "--allow-empty", "-qm", "unrelated change");
      else commitTaskTree(dir, name);
      const after = fixtureGit(dir, "rev-parse", "HEAD");
      const outcomes = [];
      for (const [eventName, eventPayload] of [
        [
          "pull_request",
          {
            repository,
            pull_request: { number: 1, base: { sha: base }, body },
          },
        ],
        ["push", { repository, ref: "refs/heads/main", before: base, after }],
      ]) {
        const result = await runPreflightCheck(dir, {
          isCi: true,
          eventName,
          eventPayload,
        });
        outcomes.push([eventName, result.success, result.failures.join("\n")]);
      }
      assert.deepEqual(
        outcomes.map(([eventName, success]) => [eventName, success]),
        [
          ["pull_request", !error],
          ["push", !error],
        ],
        JSON.stringify({ base, after, outcomes }),
      );
      if (error)
        for (const [, , failures] of outcomes) assert.match(failures, error);
    });
  }
});
