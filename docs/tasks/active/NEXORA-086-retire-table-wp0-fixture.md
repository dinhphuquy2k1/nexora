# NEXORA-086 - Retire table-platform WP0 fixture

Status: VERIFICATION PENDING
Capability: IMPLEMENTED
Verification: PARTIALLY VERIFIED

## Scope

Retire the 16-file table engine experiment and define audited retention for
ordinary completed SPIKE evidence. Preserve the exact v9.3.1 decision and feature
ownership in canonical documentation. Retire NEXORA-084 records on this branch
only after its closure exists on main through PR #85.

## Design Review & Reuse Decision

Task ID: NEXORA-086
Classification: SIGNIFICANT
Plan revision: rev-2026-12-09-retire-table-wp0-v5
Reviewed baseline: 257dacec087ceab315ac620b79e61b41a9d84006
Design Snapshot: docs/tasks/design-reviews/NEXORA-086-rev-2026-12-09-retire-table-wp0-v5.md
Design SHA-256: 47c18d1f96123489ee9b9bcfddef175e03634862740b8984c480163939591fe9

The [staff review v3](../design-reviews/NEXORA-086-rev-2026-12-09-retire-table-wp0-v3.md) records the post-WP1 integration decisions, eight-field audit and exact file scope.

The [hardening plan v4](../design-reviews/NEXORA-086-rev-2026-12-09-retire-table-wp0-v4.md) records the six findings, reuse audit, and exact evidence scope.

[Plan v5](../design-reviews/NEXORA-086-rev-2026-12-09-retire-table-wp0-v5.md) records the reproduced active Evidence defect, exact scope and reuse audit.

### Reuse & Design Audit

| Component             | Existing implementations                                      | Domain owner | Reuse alternatives        | Selected approach                   | Rationale                                 | Risks                        | Verification              |
| --------------------- | ------------------------------------------------------------- | ------------ | ------------------------- | ----------------------------------- | ----------------------------------------- | ---------------------------- | ------------------------- |
| WP0 comparison        | `scripts/fixtures/table-platform-wp0/**`                      | Tooling      | Keep, archive, delete     | Delete 16 files                     | Final approach only                       | Stale script references      | Search and CI             |
| Selected architecture | `docs/decisions/table-platform-feasibility.md`                | Architecture | Keep study or condense    | Condense, retain path               | Stable canonical contract                 | WP1 pending merge            | Docs check                |
| Consumer docs         | `docs/architecture/frontend.md`, `docs/operations/testing.md` | Web/Testing  | Keep WP0 guide or replace | Production tests only               | Lower agent context                       | Missing tests                | CI                        |
| Governance evidence   | NEXORA-084 task/snapshots                                     | Governance   | Remove or preserve        | Check eligibility before retirement | Preserve raw evidence and active bindings | Upstream closure outstanding | Active PR and diff review |

The [v2 plan](../design-reviews/NEXORA-086-rev-2026-12-09-retire-table-wp0-v2.md)
records the owner-directed retention change before implementation. Its
governance invariants and eight-field reuse audit cover the diff guard,
receipt, active PR protection and protected records. The original
[v1 plan](../design-reviews/NEXORA-086-rev-2026-12-09-retire-table-wp0-v1.md)
retains its original bytes. The policy applies to documented evidence and
does not change Tactical DDD, authorization or persistence.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

- Retired synthetic engine comparison and its duplicate Next dependencies/style source.
- Standard Web documentation names the selected engine and real-consumer verification.
- Completed SPIKE retirement is gated by baseline closure, evidence protection, audit and preserved Git provenance.
- Active and completed task edits preserve historical Evidence cells and duplicate counts at the comparison base.

### Canonical owners

- docs/architecture/frontend.md
- docs/operations/testing.md
- docs/decisions/table-platform-feasibility.md
- docs/ai/TASK_WORKFLOW.md
- docs/ai/PROJECT_RULES.md
- docs/decisions/mandatory-pre-code-design-review.md

### Documentation verification

- pnpm docs:check
- pnpm preflight:check
- pnpm format:check
- node --test scripts/preflight-policy-check.test.mjs scripts/docs-check.test.mjs

## Evidence

| Claim                                  | Evidence                                                                                                                                                                                                                                                                                                     | Date       | Result |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- | ------ |
| Recorded plan                          | Baseline `df2001847b057ff4582cdfdde75d19e6027b2bb5` inspected, 16 fixture files and canonical links accounted for; snapshot recorded before editing code                                                                                                                                                     | 2026-12-09 | PASS   |
| Draft and PR dependency                | Main `df2001847b057ff4582cdfdde75d19e6027b2bb5`, earlier #86 `13e0896`, and open Draft #85 `13d51a6` were verified. The open PR list contained only #85/#86, neither binding a WP0 snapshot.                                                                                                                 | 2026-12-09 | PASS   |
| Fixture and scope                      | All 16 fixture files are absent from the candidate. Source, workflows and canonical testing have no dependency on the runner. Web, API, packages and root dependency manifests/lock are unchanged. The original v1 snapshot hash is `c82672a30d6aedb8059a273d0ac6734a8a94fab9dbfc0f8695f69d018c5e28a5`.      | 2026-12-09 | PASS   |
| Regression exposed hidden FAIL outcome | At `271b6c6`, moving the original FAIL to an HTML comment or detaching it from the canonical table passed the closure guard, failing both new assertions.                                                                                                                                                    | 2026-12-09 | FAIL   |
| Governance and docs regression         | Focused Node suites passed 52/52 after the fix at `cb3902e`. Coverage includes immutable PR metadata, type changes, invalid closure, hidden evidence, open binding, unavailable audit/base, protected scope and broken relative links. The real #85 source-tree closure is separately accepted by the guard. | 2026-12-09 | PASS   |
| Relevant application tests             | Customer/Retail focused native test run reported 64/64 on `271b6c6`. Frozen install, Web typecheck and application boundaries passed with the pinned Node 24.19.0/pnpm 10.34.6 tools. No production sources changed after these runs.                                                                        | 2026-12-09 | PASS   |
| Staff review regression                | Focused RED on the integrated branch reproduced accepted snapshot modifications, unchecked push ranges and the immutable link after task closure.                                                                                                                                                            | 2026-12-09 | FAIL   |
| Staff review governance                | Focused Node suites passed 62/62 with real Git snapshots and pushes, successful closure, retired paths, and an exact same-task link check.                                                                                                                                                                   | 2026-12-09 | PASS   |
| Independent edge-case regression       | Real Git reproduced a stale receipt becoming new after closure and an audit row parsed outside its table. Both new oracles failed before the correction.                                                                                                                                                     | 2026-12-09 | FAIL   |
| Reviewed governance regression         | Focused Node suites passed 65/65 with both edge cases rejected, a fresh receipt through closure accepted, and a removed Git blob rejected.                                                                                                                                                                   | 2026-12-09 | PASS   |
| V4 RED on baseline                     | Git fixtures at `0044b95` accepted historical completed Evidence edits and the same unrelated retirement receipt in both PR and push mode. Separate docs fixtures accepted an invalid snapshot revision or a symlink to unrelated Markdown.                                                                  | 2026-12-09 | FAIL   |
| V4 hardening and review corrections    | Focused governance/docs passed 94/94. Covers row cells and duplicate counts, literal Markdown/HTML and detached tables, exact scope in both events, wrong bindings and missing objects, closure, legacy completed identities and canonical lifecycle links.                                                  | 2026-12-09 | PASS   |
| Standalone Markdown table RED          | Git fixtures on the first hardening candidate accepted old rows in a raw HTML block or pipe lines attached to ordinary prose. A Markdown parser confirmed those examples did not render a table.                                                                                                             | 2026-12-09 | FAIL   |
| Final table boundary regression        | Focused governance/docs passed 98/98 after canonical header and raw block handling. Existing historical tables and both valid event modes still pass.                                                                                                                                                        | 2026-12-09 | PASS   |
| First Evidence row regression          | With no historical table, a first PASS row detached by a blank line was accepted by the shared schema. The real Git test failed before the fix and passed with a contiguous row after the fix.                                                                                                               | 2026-12-09 | FAIL   |
| Contiguous Evidence schema             | Focused governance/docs passed 99/99. Schema and preservation scan both stop at the first non-row.                                                                                                                                                                                                           | 2026-12-09 | PASS   |
| V5 active Evidence RED                 | On `ab71799`, both real Git event modes accepted deletion or rewriting of committed rows, including a removed FAIL with PASS still present. All 14 negative cases exposed the gap.                                                                                                                           | 2026-12-09 | FAIL   |
| V5 active Evidence GREEN               | The focused governance/docs run passed 121/121 with the guard. It exercised both Git events, active plan revisions, first tables, and unchanged closure and retirement behavior.                                                                                                                             | 2026-12-09 | PASS   |

## Integration, closure and governance

Main contains [merged PR #85](https://github.com/dinhphuquy2k1/nexora/pull/85)
at `257dacec087ceab315ac620b79e61b41a9d84006` (2026-12-09 07:25:57 UTC).
The branch merged it without rewriting the published #86 history. The three
overlapping canonical docs retain the production WP1 contracts. No application
source, #85 test, Web dependency, root lock, or Retail behavior differs from main.

[The NEXORA-085 closure](../completed/NEXORA-085-table-platform-wp1.md)
is the first implementation commit following integration. #86 already had
published commits when #85 merged. The completion record preserves its original
v4 binding and every historical PASS/FAIL row, and adds the actual merge and CI
receipts. Optional manual coverage remains NOT RUN.

Preflight compares existing Markdown Git objects and rejects a modified immutable
snapshot or changed governed file type. The existing closure, receipt and active
binding rules still govern deletions. The main push workflow verifies GitHub
event identity and the complete before/after range, including a retirement
receipt added or changed in that range. Moving a receipt into a completed task
does not renew it. It fails when Git objects are unavailable.
The GitHub branch response reported `protected:false` and empty effective rules
and rulesets. The detailed protection API denied this integration (403).
Push-mode verification works after GitHub updates the ref. Pre-update prevention
requires administrator-configured branch protection because an authorized ref
writer can also change the checker. No branch settings were changed.

The current docs link to the completed task. The historical WP1 v3 relative link
has a same-task lifecycle resolution in docs validation. Its immutable bytes
and recorded digest stay intact. Use the [original revision](https://github.com/dinhphuquy2k1/nexora/blob/28c0b05/docs/tasks/design-reviews/NEXORA-085-rev-2026-12-09-table-platform-wp1-v3.md)
to follow the original active path in GitHub.

## SPIKE retirement audit

| Completed record                                        | Retention scope | Open PR bindings | Historical permalink                            |
| ------------------------------------------------------- | --------------- | ---------------- | ----------------------------------------------- |
| `docs/tasks/completed/NEXORA-084-table-platform-wp0.md` | ORDINARY SPIKE  | NONE             | https://github.com/dinhphuquy2k1/nexora/pull/84 |

At 2026-12-09 07:43:44 UTC, the paginated GitHub open-PR response contained only
#86 with its NEXORA-086 v3 binding. All active records were checked for surviving
NEXORA-084 bindings. #84 merged as `df2001847b057ff4582cdfdde75d19e6027b2bb5`
on 2026-12-09 00:13:49 UTC, and its record on the #85-merged base was already
COMPLETED and classified SPIKE. It is a synthetic, isolated table comparison.
Production authorization, domain integrity, migrations, compliance, sensitive
data and protected retention obligations were outside its scope. No source, CI,
runtime or dependency consumer remains. Current engine, ownership and production
verification live in the canonical docs. The 16 WP0 sources and exact three
historical records retire in Git with original bytes and findings still
reachable through the original PR and commits.

CI validates the Git delta, receipt shape, retained bindings, closure and links.
Reviewer verification covers the live PR list, actual scope, protected subjects,
runtime dependencies, canonical facts and historical permalink.

## V4 hardening and owner gate

**EXTERNAL MERGE BLOCKER — OWNER ACTION REQUIRED.** GitHub reports
`protected:false`, no effective rules on main, and an empty repository
ruleset listing. The detailed protection API returned 403. Repository
settings permit merge, squash and rebase as methods. Direct-writer and
bypass actor lists and organization policy were unavailable. An Actions PASS
alone cannot prove required checks or a protected ref.

In GitHub **Settings → Rules → Rulesets**, create an **Active** branch
ruleset targeting `main` only. Require a pull request before merging and at
least one approving review. Require status checks from GitHub Actions using
the exact emitted names `Preflight Governance & Duplication Check`,
`fast-static`, `development-quality`, `release-operations`, and
`docker-foundation`. Require the branch to be up to date when testing with the
current merge-checkout strategy. Block force pushes and restrict deletions.
Keep the bypass list empty unless the owner approves an explicit exception.
Keep event-dependent Sync and optional lanes outside this required list.
After saving, recheck effective rules and required contexts for `main`, bypass
actors, and the PR's final green checks. No settings changed during this task.
Push-mode preflight runs after the ref update and is an additional detection
control.

V4 protects completed historical Evidence by preserving each visible canonical
table row's original cells and count. The same check covers closure. Both event
modes use the receipt's four existing columns and its supplier's exact path
scope in a Git-verified versioned plan. An unrelated task's copied row cannot
make unplanned paths eligible. Actual scope, live PR dependencies, protected
subjects and owner approval still need human verification. The restricted
same-task lifecycle link check verifies plan identity, completed status and the
canonical physical file. The immutable old GitHub href still needs its original
revision. Testing Operations owns the current rollback clarification.

Independent implementation review and a submitted GitHub review are distinct.
The PR description will record the exact new engineering and CI receipts
separately from GitHub approval and the external owner gate.

## V5 active Evidence and owner gate

The existing row and schema checks now cover in-place active records at the
Git comparison base. Valid progress, scope, plan revisions and PASS or FAIL
additions remain possible. Completed-only status and identity rules, closure,
snapshot protections and the exact retirement scope remain in effect. A
previous unmerged PR head is outside GitHub event comparison inputs.

**EXTERNAL MERGE BLOCKER — OWNER ACTION REQUIRED.** Main still reports
`protected:false` and no visible effective rules or repository rulesets.
The five check contexts listed in the v4 handoff are emitted by GitHub Actions
on ordinary pull requests. This PR has no submitted GitHub review or pending
reviewer. The collaborator listing visible to this integration returned only
the PR author. If an approving review is required, the owner must first confirm
a different eligible reviewer. Independent code review does not supply a
GitHub approval. Branch settings and the final merge decision stay with the
owner.

## Verification and delivery

The hosted final source, checkout and job outcomes are recorded in PR #86 after
CI. The task records interim runs below as history. Its final owner decision
and post-merge closure remain separate from engineering verification.

## CI verification history

- Initial cleanup commit `a160476cfee3def5dc6e9fb355bbda2861e05dd6`: GitHub Preflight PASS, fast-static formatting FAIL for the two new task/design Markdown tables. No production regression was reported by that step.
- Formatting-only commit `42ef36b956c5de6a9328ea8cfaa5f25c1e6dcdb5`: table alignment corrected, task and PR SHA-256 synchronized. Preflight on the older synchronize event observed stale PR metadata; a fresh exact-HEAD run is required. Do not treat that run as a code-policy regression.
- V1 source `13e0896` passed its hosted Preflight and Foundation. V2 evidence binds its own check results. Both PRs were open at the time of that interim verification; see the current integration above.
