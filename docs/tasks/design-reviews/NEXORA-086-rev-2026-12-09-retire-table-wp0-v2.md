# NEXORA-086 · Retire the table spike and define evidence retention

Task ID: NEXORA-086
Classification: SIGNIFICANT
Plan revision: rev-2026-12-09-retire-table-wp0-v2
Reviewed baseline: df2001847b057ff4582cdfdde75d19e6027b2bb5
Audited PR HEAD: 13e089621b6af27e0d5bc4b4aaffb59a20158a2f
Documentation Impact: REQUIRED

## 1. Owner decision and scope

Current architecture describes the selected exact v9.3.1 Web engine and
the real feature owners. Git history preserves the experiment at its
original bytes. Retain the full active-task binding and protected evidence.
The scope is governance, documentation and the existing WP0 source cleanup.
This has no Tactical DDD, data, transport, dependency or production UI change.

## 2. Baseline and preconditions

Main and PR #86 base resolve to `df20018`. PR #86 is open and Draft, with
source `13e0896` and test merge ref `3457979`. Its previously completed
Foundation and Preflight belong to v1. PR #85 was open and Draft at
`13d51a6`. Main still contains NEXORA-084 in `VERIFICATION PENDING` under
`docs/tasks/active/`. PR #85 moves it to completed. Preserve both branches'
legitimate work. Keep #86 Draft while the dependency is open. Its final
post-#85 checkout requires a fresh audit, link check and full CI.

## 3. Inspection and source owners

Read the AI entry route, Governance, ADR-009, ADR-012, Table Platform decision,
Frontend, Reusable Components, Testing and the two repository review skills.
Inspect PRs #85/#86, the two WP0 snapshots and both WP1 snapshots, preflight
binding, docs-check task/link validation, and their existing tests. The author
must audit current open PR bindings through authenticated repository metadata.
The local check does not verify another PR's live binding or the substantive
security and domain content of a task.

## 4. Source and evidence inventory

The existing #86 diff deletes all 16 files in
`scripts/fixtures/table-platform-wp0/`: `README.md`, `browser.mjs`,
`next.config.mjs`, `package.json`, `pnpm-lock.yaml`, `prepare.mjs`,
`run.mjs`, `tsconfig.json`, `app/{Fixture.tsx,fixture.css,layout.tsx,model.ts,page.tsx}`
and `engines/{native.ts,v8.ts,v9.ts}`. No production or workflow invocation
uses this fixture. Historical source is available in [WP0 PR #84](https://github.com/dinhphuquy2k1/nexora/pull/84).
Generated ignored output and existing CI artifacts are outside this change.

The three conditional retirement targets are
`docs/tasks/completed/NEXORA-084-table-platform-wp0.md` and
`docs/tasks/design-reviews/NEXORA-084-rev-2026-12-08-table-platform-wp0-v{1,2}.md`.
They have internal historical links. The retained WP1 v1 references the
fixture and task as code paths, not relative Markdown links. The open PR
body audit initially found #85 and #86 only. Neither binds a WP0 snapshot.
Check the complete open-PR list again and resolve remaining live links
against main after #85 merges. Keep the active WP0 record and both
snapshots while closure is absent.

## 5. Mandatory reuse and design audit

| Component                   | Existing implementations                                                                            | Domain owner     | Reuse alternatives                                              | Selected approach                                                                                    | Rationale                                             | Risks                                                     | Verification                                                         |
| --------------------------- | --------------------------------------------------------------------------------------------------- | ---------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | --------------------------------------------------------- | -------------------------------------------------------------------- |
| PR design binding           | `scripts/preflight-policy-check.mjs` validates safe paths, exact IDs/revisions, raw snapshot digest | Governance       | Duplicate parser or retain                                      | Retain and exercise existing binding for active and missing snapshots                                | No change to active binding semantics                 | Missing retired or reassigned snapshot passes by accident | Existing and new red cases                                           |
| Historical removal          | PR task binding plus Git ancestry and task-directory owners                                         | Governance       | Manual-only checklist, broad archival system, scoped diff guard | Use existing PR preflight and explicit task receipt for governed Markdown deletions                  | Current-tree scanners cannot detect a vanished record | Incorrect base, security scope, unavailable open-PR audit | Compare anchored Git base, fail on absent receipt, test real history |
| Markdown links and evidence | `docs-check-lib.mjs` scans current links/status and Git index                                       | Governance       | Ignore old links or reuse current checker                       | Keep checks and add retire-with/without-reference regression                                         | No weakening or second link parser                    | Orphan relative link or generated output                  | Existing docs CLI tests                                              |
| Production architecture     | Stable table ADR, Frontend and Reusable Components                                                  | Web architecture | Maintain old experiment or current owners                       | Describe one engine and current feature boundaries; condition adoption on #85 until main contains it | Default reader can understand the platform            | Premature adoption claim or overlap with #85              | Inspect both PRs and later main                                      |
| Test ownership              | Existing Customers/Retail tests and Foundation                                                      | Testing          | Preserve comparison app or rely on production acceptance        | Keep production tests, remove POC-only guidance                                                      | Real runtime remains the acceptance owner             | Duplicate or nonexistent commands                         | Focused suites and exact-head Foundation                             |

## 6. Design and retention model

An immutable snapshot is unchanged while retained. Retirement removes the
file in a later ordinary commit. Active task and open PR evidence, other
completed features and protected topics keep their existing governance.
Eligible evidence retirement requires a baseline completed SPIKE and the
nine audited conditions in Task Workflow. No database or operational
backup is involved.

Use a narrow PR preflight guard for removals under active/completed tasks
and design reviews. Compare the event's exact base commit to the checked-out
PR merge tree using Git, excluding rename detection so an active removal can
be validated as an ordinary same-name move to a completed record. The
dedicated preflight checkout fetches the two commit levels needed for the base.
An actual SPIKE retirement must resolve to one completed base record and
provide exactly one matching row in the bound active task's
`## SPIKE retirement audit` table. Its four columns are
`Completed record | Retention scope | Open PR bindings | Historical permalink`.
Only `ORDINARY SPIKE` and `NONE` declarations support removal. Require a
repository permalink to the original merged PR or immutable commit. Scope,
dependency and protected-content declarations are reviewer-owned facts;
they are not derived automatically from text or live GitHub lookups. Fail
closed on missing or ambiguous context. Match existing active-record plan
bindings when a snapshot is removed. Keep docs-check's existing link and
artifact gates unchanged. Local/static mode continues to scan the current
tree; simulate the hosted PR event to exercise its deletion guard locally.

## 7. Exact paths

- NEW this versioned snapshot before code or test edits.
- EDIT `docs/tasks/active/NEXORA-086-retire-table-wp0-fixture.md`,
  `docs/ai/{TASK_WORKFLOW,PROJECT_RULES}.md` and
  `docs/decisions/mandatory-pre-code-design-review.md`.
- EDIT `scripts/preflight-policy-check.mjs`,
  `scripts/preflight-policy-check.test.mjs`, `scripts/docs-check.test.mjs` and
  `.github/workflows/preflight.yml` for the shallow checkout depth only.
- EDIT `docs/architecture/frontend.md`,
  `docs/decisions/table-platform-feasibility.md` and
  `docs/operations/testing.md`. Carry forward the existing #85
  Reusable Components section from main when it lands. Default doc routing
  already points at current architecture and active tasks.
- KEEP the original 16 deletions. DELETE the three NEXORA-084 evidence
  targets only after the post-#85 eligibility audit. No changes to NEXORA-085
  snapshots, lock or production code.

## 8. Compatibility and safeguards

Preserve raw binding, formats, existing lifecycle and historical PASS/FAIL.
Ordinary closure remains valid when the active record is moved to completed.
CI needs only local Git objects and no new credentials or packages. Unknown
or protected retention eligibility never grants a deletion. A failed link
check cannot be waived by the retirement receipt. Keep the pre-existing
four-column execution evidence schema.

## 9. Test first and verify

Verify targeted accepted and rejected deletions with real temporary Git
trees and reuse the binding suite for exact metadata, traversal and symlinks.
Exercise retiring an unreferenced SPIKE and then rejecting a remaining relative
link. Run frozen install, format, docs, preflight, the two targeted Node
suites, contracts, boundaries, Web typecheck, relevant Customers/Retail
regressions and quality. Compare tracked paths against the scope and retain
run IDs, actual checkout and outcomes. Run independent review and hosted
CI on the exact current head. After #85 merges repeat these checks and
recheck external bindings before retirement.

## 10. Rollback and completion boundary

Revert the retirement commit to restore exact historical bytes, and revert
the cleanup and policy commits if the selected behavior must roll back.
Git history and production remain intact. Until PR #85 merges and the
post-merge audit runs, blocked evidence files stay in HEAD. Do not merge,
deploy or duplicate the current PR.
