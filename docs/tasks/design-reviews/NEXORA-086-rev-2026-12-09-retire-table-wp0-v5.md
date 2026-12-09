# NEXORA-086 · Active Evidence integrity and merge gates v5

Task ID: NEXORA-086
Classification: SIGNIFICANT
Plan revision: rev-2026-12-09-retire-table-wp0-v5
Reviewed baseline: 257dacec087ceab315ac620b79e61b41a9d84006
Reviewed PR head: 78316456b8efc9862a8e13f6a62fb9b84455b318
Documentation Impact: REQUIRED

## 1. Identity and scope

Continue PR #86 on `chore/nexora-086-retire-table-wp0-fixture`. On 2026-12-09
main and the PR base match the reviewed baseline. The PR is open, ready and
mergeable. Its binding matches the raw [v4 snapshot](NEXORA-086-rev-2026-12-09-retire-table-wp0-v4.md).
Preserve the existing retirement scope and all earlier snapshots and outcomes.

## 2. Requirement and confirmed defect

Preserve the historical Evidence cells and duplicate counts in regular active
Markdown records that already exist at the comparison base. At the reviewed PR
head, an owned temporary Git fixture committed FAIL and PASS, then removed only
the FAIL in a second commit. With valid PR binding and push identity,
`runPreflightCheck()` returned success and no failures in both modes. The change
was an in-place Git modification of the active record. The validator checked
in-place completed records, then skipped other non-snapshot modifications.
Evidence schema checks alone accept the remaining valid PASS row.

## 3. Canonical ownership

[Task Workflow](../../ai/TASK_WORKFLOW.md) owns evidence and lifecycle,
[Project Rules](../../ai/PROJECT_RULES.md) owns repository policy, and
[ADR-009](../../decisions/mandatory-pre-code-design-review.md) owns versioned
plans. The active task and PR #86 hold execution receipts. GitHub repository
settings are owned by an administrator. The application and its domains are
outside this change.

## 4. Read-only inventory

Read the AI entry sequence, ADR-009, review template and both repo skills,
Testing Operations, Documentation Index, Reusable Components, active task,
and NEXORA-086 snapshots v1–v4. Searched `scripts` for
`visibleEvidenceRows`, `preservesEvidence`, `validateChangedEvidence`,
`validateGovernedEvidenceRemovals`, `runPreflightCheck`, `validateEvidence`,
task binding, event history, and temporary Git fixtures. Read both CI workflow
entry points and compared their job names with GitHub check runs.

## 5. Mandatory Reuse & Design Audit

| Field                        | Active Evidence                                                                                                                      | Event and merge gates                                                                                                                |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| **Component**                | Git-backed Evidence preservation                                                                                                     | PR and main push checks                                                                                                              |
| **Existing implementations** | `scripts/preflight-policy-check.mjs` visible row multiset and completed/closure guard, `scripts/docs-check-lib.mjs` canonical schema | `runPreflightCheck` in the same checker, real Git fixtures in `scripts/preflight-policy-check.test.mjs`, Preflight and Foundation CI |
| **Domain owner**             | Repository governance tooling and Task Workflow                                                                                      | Repository governance, CI and repository administrator                                                                               |
| **Reuse alternatives**       | Freeze task bytes, add a second checker, or reuse the current guard                                                                  | New workflow or reuse both event paths and existing GitHub controls                                                                  |
| **Selected approach**        | Share the regular-file, visible Markdown and row comparison path for active and completed edits                                      | Verify both events using existing real Git fixtures and preserve all current CI events and contexts                                  |
| **Rationale**                | One schema and one retention check while allowing progress, scope and plan revisions                                                 | Identical Git policy across events with no new credentials, workflows or dependencies                                                |
| **Risks**                    | Previously table-less or historical records, hidden/detached rows, preserved duplicate counts and malformed new entries              | Unavailable Git objects, stale approval or branch rule, optional or path-filtered context                                            |
| **Verification**             | RED/GREEN matrix, successful active updates and all completed/closure/retirement regressions                                         | Both real Git event fixtures, exact hosted checkout, native outcomes and owner ruleset revalidation                                  |

## 6. Alternatives and trade-offs

Freezing active records would prohibit legitimate revisions and evidence
entries. A second parser or checker would duplicate canonical table and Git
semantics. Reusing the current path preserves the exact normalized cell strings
and counts while allowing formatting and row ordering. Existing validation,
rather than the historical-row check, owns task lifecycle and plan validity.

## 7. Design and invariants

For Git `M` of a Markdown task in active or completed, verify both entries
are regular Git files, load committed base and HEAD bytes, and invoke the same
visible-row and schema validation already used during completed edits and
closure. Reject removed or rewritten Claim, Evidence, Date or Result, hidden
or detached historical rows, duplicate count losses, and malformed visible
tables. Allow valid PASS or FAIL additions, prose and scope edits, and a
correctly bound new plan revision in an active task. Completed status and design
identity constraints stay completed-only. Closure, immutable snapshot M/D/T
and retirement remain under the existing logic. Tactical DDD, storage,
aggregates and use-case contracts are outside this tooling change.

## 8. Security, concurrency and cost

PR mode compares the event base to the actual test checkout. Push mode verifies
the main ref and the event before/after checkout, then uses the same guard.
Missing objects still fail closed. The guarantee covers the event base tree;
an earlier unmerged PR HEAD is not a separate input. The comparison reads only
changed task files and consumes an in-memory multiset. There are no runtime
transactions, external calls or additional workflow credentials. Push CI detects
after the ref update. GitHub pre-update controls and an eligible human reviewer
are separate owner decisions. The detailed protection API is inaccessible to
this integration. Settings and review state are verified read-only.

## 9. Compatibility and rollback

An active record with no prior Evidence can stay table-less while unverified or
add a valid first table. The shared schema controls when a PASS is required.
Existing legacy completed formats keep their established handling. Preserve all
versions of earlier snapshots, the v4 closure and link behavior, the four-column
retirement receipt, and the exact WP0 retirement paths. No migration or
transport contract changes. If the guard needs rollback, use an ordinary Git
revert of the checker and its matching workflow-policy documentation. Preserve
the recorded v5 plan bytes, executed Evidence, and Git history.

## 10. Tests and verification order

Commit the plan and task binding before editing tests. Add automated real Git
RED cases for loss or changes to historical rows, individual cell mutations,
comment/fence and detached rows, duplicates, missing tables, and malformed
tables. Invoke PR and main push event entry points. Verify positives for
unchanged Evidence, appended PASS and FAIL, prose/scope updates, valid v2 plan
binding, and a task with no prior table. Keep all closure, snapshot, historical
compatibility and retirement cases. Apply the minimal guard and rerun the
focused and full tests, pinned frozen install, format, docs, preflight, contracts,
boundaries, Web typecheck and quality. Verify exact-head hosted Preflight and
Foundation and obtain independent code review. Record the final receipt in the
existing PR to preserve the already tested source identity.

## 11. Plan readiness and exact files

- NEW this v5 design snapshot.
- EDIT `scripts/preflight-policy-check.mjs` and its existing test file.
- EDIT `docs/ai/TASK_WORKFLOW.md` for the clarified lifecycle-wide contract.
- EDIT `docs/tasks/active/NEXORA-086-retire-table-wp0-fixture.md` and PR #86 metadata/evidence.
- DELETE no files. Prior plans, docs parser/tests, workflows and production source stay intact.

The active task and PR bind the raw UTF-8 digest. Plan recording precedes
implementation and does not require a submitted GitHub approval.

## 12. Open owner gate

No unresolved implementation design issue. Recheck effective main rules,
required context identities and who can submit an eligible approval. Keep the
external blocker open while protection is absent. Owner action includes
activating and validating the ruleset, resolving approval eligibility and
making the merge decision.

## SPIKE retirement scope

- `docs/tasks/completed/NEXORA-084-table-platform-wp0.md`
- `docs/tasks/design-reviews/NEXORA-084-rev-2026-12-08-table-platform-wp0-v1.md`
- `docs/tasks/design-reviews/NEXORA-084-rev-2026-12-08-table-platform-wp0-v2.md`
