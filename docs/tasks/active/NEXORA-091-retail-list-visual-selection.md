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
Plan revision: rev-2026-12-10-retail-list-v1
Reviewed baseline: d50044687ed01ef65f0849185c6db33f4064ef84
Design Snapshot: docs/tasks/design-reviews/NEXORA-091-rev-2026-12-10-retail-list-v1.md
Design SHA-256: 6c8302446976033f63e05cc9d9728ede580ea2edd17714eb887f482d214038f3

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
