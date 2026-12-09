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
Plan revision: rev-2026-12-09-retire-table-wp0-v3
Reviewed baseline: 257dacec087ceab315ac620b79e61b41a9d84006
Design Snapshot: docs/tasks/design-reviews/NEXORA-086-rev-2026-12-09-retire-table-wp0-v3.md
Design SHA-256: 248bfab5b8ca80e75d28832fbb863fc9756c82f577a6800e35b24e7b67630f06

The [staff review v3](../design-reviews/NEXORA-086-rev-2026-12-09-retire-table-wp0-v3.md) records the post-WP1 integration decisions, eight-field audit and exact file scope.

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

## Implementation

- Deleted the entire 16-file standalone Web table-engine comparison fixture.
- Replaced historical WP0 run instructions and comparative architecture prose
  in three canonical documents with the selected v9 design and real-consumer
  verification guidelines.
- The PR preflight checks governed removals against the event's base and fails
  closed on an unsupported retirement. Docs-check retains its normal link and
  generated evidence gates.
- Root dependencies and production code remain outside the diff. The standalone
  preflight checkout fetches the two levels it needs for the Git base.

## Verification pending

Current-branch verification is separate from post-#85 verification. The PR
records exact-head check results. Main still contains the NEXORA-084 active
record in `VERIFICATION PENDING`, so the following remain present:

- `docs/tasks/active/NEXORA-084-table-platform-wp0.md`
- `docs/tasks/design-reviews/NEXORA-084-rev-2026-12-08-table-platform-wp0-v1.md`
- `docs/tasks/design-reviews/NEXORA-084-rev-2026-12-08-table-platform-wp0-v2.md`

After #85 lands, fetch the merged main and reconcile overlapping Frontend,
Testing and Table Platform ADR edits while retaining its production registry
and code. Then confirm the completed SPIKE, current GitHub bindings, protected
scope and retained Markdown links before completing the retirement receipt.
Use the [original merged PR](https://github.com/dinhphuquy2k1/nexora/pull/84)
for provenance. Final post-#85 CI is NOT RUN while that dependency remains open.

## CI verification history

- Initial cleanup commit `a160476cfee3def5dc6e9fb355bbda2861e05dd6`: GitHub Preflight PASS, fast-static formatting FAIL for the two new task/design Markdown tables. No production regression was reported by that step.
- Formatting-only commit `42ef36b956c5de6a9328ea8cfaa5f25c1e6dcdb5`: table alignment corrected, task and PR SHA-256 synchronized. Preflight on the older synchronize event observed stale PR metadata; a fresh exact-HEAD run is required. Do not treat that run as a code-policy regression.
- V1 source `13e0896` passed its hosted Preflight and Foundation. V2 evidence binds its own check results. PR #86 stays Draft while PR #85 is open.
