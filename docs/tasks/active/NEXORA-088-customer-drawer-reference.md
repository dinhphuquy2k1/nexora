# NEXORA-088 · Customer Create and Edit reference migration

Status: PLANNED
Capability: PLANNED
Verification: NOT VERIFIED

## Scope

Migrate Create and Edit presentation using the supplied reference and native
Nexora components. Preserve Customer payload, validation and recovery authority.

## Design Review & Reuse Decision

Task ID: NEXORA-088
Classification: SIGNIFICANT
Plan revision: rev-2026-12-09-customer-drawer-reference-v1
Reviewed baseline: 8d16e2b842d3277703098dcabefebf49c7a3895d
Design Snapshot: docs/tasks/design-reviews/NEXORA-088-rev-2026-12-09-customer-drawer-reference-v1.md
Design SHA-256: 49e51d10b9388aee537f27278edb5c7b85139aaf46e80c0605686ab55f5dc321

### Mandatory Reuse & Design Audit

| Component | Existing implementations                              | Domain owner        | Reuse alternatives                | Selected approach         | Rationale                            | Risks                                      | Verification                    |
| --------- | ----------------------------------------------------- | ------------------- | --------------------------------- | ------------------------- | ------------------------------------ | ------------------------------------------ | ------------------------------- |
| Drawer    | Customer DrawerFrame, shared Overlay and field owners | Customer Web and UI | Reference modal or current native | Profile-only presentation | Preserve one native form and overlay | Hidden error focus and address leakage     | SSR and Chromium                |
| Success   | Customer mutation, Toast and Next Link                | Customer Web and UI | Banner or optional Toast slot     | One reconciled notice     | Preserve explicit profile navigation | Premature action or duplicate notification | Held read and exact POST checks |

The [versioned design](../design-reviews/NEXORA-088-rev-2026-12-09-customer-drawer-reference-v1.md)
records the field contract, token mapping and detailed verification.

## Domain invariants and Tactical DDD boundaries

The established Customer server and domain remain authoritative for uniqueness,
recipient fallback, status and address guarantees. Presentation and opt-in
notification changes introduce no domain or data write path.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

- Create and Edit share the 580px profile shell and supplemental disclosure.
- After reconciliation Create presents an explicit profile link.

### Canonical owners

- docs/architecture/frontend.md
- docs/architecture/reusable-components.md
- docs/operations/testing.md

### Documentation verification

- pnpm docs:check
- pnpm preflight:check

## Evidence

| Claim                  | Evidence                                                                             | Date       | Result |
| ---------------------- | ------------------------------------------------------------------------------------ | ---------- | ------ |
| Reference and baseline | Exact ZIP SHA-256 matched and merged PR #87 was verified in GitHub and Git ancestry. | 2026-12-09 | PASS   |
