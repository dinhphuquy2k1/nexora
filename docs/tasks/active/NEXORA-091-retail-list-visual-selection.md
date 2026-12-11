# NEXORA-091 · Retail list visual migration and selection

Status: VERIFICATION PENDING
Capability: IMPLEMENTED
Verification: PARTIALLY VERIFIED

## Scope

Migrate Retail List presentation and support manual cross-page Shipment
selection on one server-paginated Retail list.

## Design Review & Reuse Decision

Task ID: NEXORA-091
Classification: SIGNIFICANT
Plan revision: rev-2026-12-10-retail-list-v2
Reviewed baseline: bf6d8210ecddf2335bfa6b3ba4104fbe77132524
Design Snapshot: docs/tasks/design-reviews/NEXORA-091-rev-2026-12-10-retail-list-v2.md
Design SHA-256: 027c3f534dcf29fce42f1891156a6236f1f516358741272c614b1fb20761c1af

| Component | Existing implementations                | Domain owner     | Reuse alternatives           | Selected approach             | Rationale                  | Risks                        | Verification                     |
| --------- | --------------------------------------- | ---------------- | ---------------------------- | ----------------------------- | -------------------------- | ---------------------------- | -------------------------------- |
| Table     | Web feature registry, Customer adapter  | Retail/Web       | Direct mapping or generic    | Retail adapter                | One core projection        | Divergent rows               | Engine and browser               |
| Controls  | Checkbox, Button, Pager, Retail picker  | Shared UI/Retail | New controls or reuse        | Existing controls             | Preserve native semantics  | Scope or focus               | SSR and Chromium                 |
| Reads     | Retail page, useShipmentRead, URL query | Retail           | Duplicate read gate or reuse | Existing accepted-read checks | Preserve server boundaries | Unauthorized/stale selection | Pagination, authorization, races |

The complete [versioned review](../design-reviews/NEXORA-091-rev-2026-12-10-retail-list-v1.md)
records inspection, ownership, data safety, deviations and acceptance.

## Domain invariants and Tactical DDD boundaries

Shipment keeps its existing aggregate, persisted UUID, owners, read scopes and
assignment/recovery policies. The in-memory selection is presentation only.
It introduces no business operation, new authorization or transaction.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

Retail's table engine, selection scope and reset rules, visual/disabled actions
and geometry, plus browser coverage.

### Canonical owners

- docs/architecture/frontend.md
- docs/architecture/design-system.md
- docs/decisions/table-platform-feasibility.md
- docs/operations/testing.md

### Documentation verification

- pnpm docs:check
- pnpm preflight:check

## Evidence

| Claim                           | Evidence                                                                                                                                                                                               | Date       | Result |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- | ------ |
| Source provenance               | Fetched main d50044687ed01ef65f0849185c6db33f4064ef84 and verified the supplied ZIP checksum against the contract.                                                                                     | 2026-12-10 | PASS   |
| Test-first baseline             | Three targeted SSR assertions failed on the original product code. Chromium fixture baseline rendered the original index/Eye track and no row checkboxes.                                              | 2026-12-10 | FAIL   |
| Focused Retail tests            | The 183 Retail Node tests passed after the implementation and migration of physical column-count assertions.                                                                                           | 2026-12-10 | PASS   |
| Selection browser scenarios     | Real Chromium with the isolated Retail fixture passed cross-page accumulation and page-local toggles, held-read gating, native mixed state, UUID identity, search, session/API and mobile interaction. | 2026-12-10 | PASS   |
| Independent review reproduction | The narrow SSR assertions first reproduced identical checkbox names for equal codes and the native disabled Share control, then passed with distinct accessible names and the described control.       | 2026-12-10 | PASS   |

Exact-source build provenance, screenshots, independent review and hosted
checks are recorded in the pull request. Generated artifacts stay outside Git.

## Review iteration v2

The baseline failed the native Share button SSR assertion and the direct
page-handler regression for a same-value search event, leaving an enabled
row unable to update selection. The focused Node suites passed after the fixes
(19/19). The [v2 review](../design-reviews/NEXORA-091-rev-2026-12-10-retail-list-v2.md)
binds the review findings to the baseline.

Final browser and CI evidence is recorded on PR #90. Independent review on
the new HEAD and main branch protection remain separate owner checkpoints.

## Final admission remediation

F09 uses the existing v2 accepted-read contract. The search handler previously
cleared the assignment token on every input. A same-value event or a batched
change and revert could leave the rendered action enabled with an empty token
and no layout transition to restore it. Assignment now checks the current
draft synchronously at the action boundary. Existing URL, epoch, revision,
trigger, projection and overlay checks remain in force.

| Claim                     | Evidence                                                                                                                      | Date       | Result |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| F09 baseline reproduction | The actual page handler failed to open the accepted assignment in both direct same-value and batched revert tests on 23175b6. | 2026-12-11 | FAIL   |

Final source identity, executed checks, and independent-review disposition
are recorded on [PR #90](https://github.com/dinhphuquy2k1/nexora/pull/90).

## Post-merge verification

PR #90 merged on 2026-12-11 as `ff547f0b8f4d4360ca4c6e8f3fd5fe7bc7b38546`.
The main-branch [Preflight](https://github.com/dinhphuquy2k1/nexora/actions/runs/48715069676)
and [Foundation](https://github.com/dinhphuquy2k1/nexora/actions/runs/48715069724)
runs passed at that revision, including release job 149747465795. The
independent review on the final PR head has no recorded result. The task
remains active with that limitation. The new visual scope is tracked in
[NEXORA-092](NEXORA-092-retail-visual-fidelity-follow-up.md).

| Claim                         | Evidence                                                                                                                                                         | Date       | Result |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Merge and hosted verification | PR #90 merged as ff547f0b8f4d4360ca4c6e8f3fd5fe7bc7b38546. Preflight 48715069676, Foundation 48715069724 and release job 149747465795 passed on the merged code. | 2026-12-11 | PASS   |
