# NEXORA-091 · Retail list visual migration and selection

Status: IN PROGRESS
Capability: IN PROGRESS
Verification: NOT VERIFIED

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

| Claim             | Evidence                                                                                                           | Date       | Result |
| ----------------- | ------------------------------------------------------------------------------------------------------------------ | ---------- | ------ |
| Source provenance | Fetched main d50044687ed01ef65f0849185c6db33f4064ef84 and verified the supplied ZIP checksum against the contract. | 2026-12-10 | PASS   |
