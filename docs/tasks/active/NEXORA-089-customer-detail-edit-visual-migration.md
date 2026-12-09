# NEXORA-089 · Customer Detail and Edit Drawer visual migration

Status: PLANNED
Capability: PLANNED
Verification: NOT VERIFIED

## Scope

Migrate Customer Detail and Edit presentation to the two December reference
images while preserving Create, address, read and reconciliation contracts.

## Design Review & Reuse Decision

Task ID: NEXORA-089
Classification: SIGNIFICANT
Plan revision: rev-2026-12-09-customer-detail-edit-v1
Reviewed baseline: 6d69e15f59a668783cbb023b0a0e1137297a082d
Design Snapshot: docs/tasks/design-reviews/NEXORA-089-rev-2026-12-09-customer-detail-edit-v1.md
Design SHA-256: b0007814cd4c0f75699a719229c069d09424df5b26333b0ce25f20ea014178f9

| Component | Existing implementations                                            | Domain owner     | Reuse alternatives                             | Selected approach                                | Rationale                                | Risks                                   | Verification                     |
| --------- | ------------------------------------------------------------------- | ---------------- | ---------------------------------------------- | ------------------------------------------------ | ---------------------------------------- | --------------------------------------- | -------------------------------- |
| Detail    | CustomerDetailPage, CustomerBadge, shared Panel and Button          | Customer Web     | Recompose or copy demo                         | Existing owners and two-panel grid               | Same authoritative read and identity     | Duplicate labels, viewport clipping     | SSR and authenticated Chromium   |
| Edit      | CustomerDrawer, native Overlay, profile fields and status constants | Customer Web/UI  | Existing select, shared buttons, native radios | Same draft and overlay with native status radios | Keyboard, true checked state, draft only | Unintended writes, error focus          | Native inputs and real PATCH     |
| Harness   | Customer SSR/geometry/browser checks                                | Web verification | Extend or add runner                           | Existing suites                                  | Preserve integration and credentials     | Renamed selectors or reduced assertions | Focused tests and hosted release |

The [versioned plan](../design-reviews/NEXORA-089-rev-2026-12-09-customer-detail-edit-v1.md) contains the data, visual
and unsupported-feature matrices, reuse audit and verification strategy.

## Domain invariants and Tactical DDD boundaries

The Customer aggregate, child address IDs and scoped API remain authoritative.
Presentation uses the existing accepted read, canonical codes and controlled
profile draft. Domain validation, profile/address separation, authorization,
transaction boundaries and unknown-write reconciliation remain in their owners.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

- One Customer Detail profile edit action and contact/address layout.
- Edit status field, supplemental presence badge and address independence note.

### Canonical owners

- docs/architecture/frontend.md
- docs/operations/testing.md

### Documentation verification

- pnpm docs:check
- pnpm preflight:check

## Evidence

| Claim                  | Evidence                                                                                                                                                                                | Date       | Result |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Reference and baseline | ZIP matches SHA-256 fb45d0e82df7a5c474c474fe2b3184c9a49137e1b610d24afc4316f277547c9d. Latest main and GitHub merge for PR #88 both resolve to 6d69e15f59a668783cbb023b0a0e1137297a082d. | 2026-12-09 | PASS   |
