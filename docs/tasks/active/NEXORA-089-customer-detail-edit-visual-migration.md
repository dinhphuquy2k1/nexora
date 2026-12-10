# NEXORA-089 · Customer Detail and Edit Drawer visual migration

Status: VERIFICATION PENDING
Capability: IMPLEMENTED
Verification: PARTIALLY VERIFIED

## Scope

Migrate Customer Detail and Edit presentation to the two December reference
images while preserving Create, address, read and reconciliation contracts.

## Design Review & Reuse Decision

Task ID: NEXORA-089
Classification: SIGNIFICANT
Plan revision: rev-2026-12-10-pre-merge-review-v3
Reviewed baseline: b54e511984793e316752fab4da5a3f13ad71f6c5
Design Snapshot: docs/tasks/design-reviews/NEXORA-089-rev-2026-12-10-pre-merge-review-v3.md
Design SHA-256: 71bc9ba23b51b26795f8d3ff04cb3fadde92e4b057ad5f944a81325b52753d0d

| Component | Existing implementations                                            | Domain owner     | Reuse alternatives                             | Selected approach                                | Rationale                                | Risks                                   | Verification                     |
| --------- | ------------------------------------------------------------------- | ---------------- | ---------------------------------------------- | ------------------------------------------------ | ---------------------------------------- | --------------------------------------- | -------------------------------- |
| Detail    | CustomerDetailPage, CustomerBadge, shared Panel and Button          | Customer Web     | Recompose or copy demo                         | Existing owners and two-panel grid               | Same authoritative read and identity     | Duplicate labels, viewport clipping     | SSR and authenticated Chromium   |
| Edit      | CustomerDrawer, native Overlay, profile fields and status constants | Customer Web/UI  | Existing select, shared buttons, native radios | Same draft and overlay with native status radios | Keyboard, true checked state, draft only | Unintended writes, error focus          | Native inputs and real PATCH     |
| Harness   | Customer SSR/geometry/browser checks                                | Web verification | Extend or add runner                           | Existing suites                                  | Preserve integration and credentials     | Renamed selectors or reduced assertions | Focused tests and hosted release |

The [versioned plan](../design-reviews/NEXORA-089-rev-2026-12-09-customer-detail-edit-v1.md) contains the data, visual
and unsupported-feature matrices, reuse audit and verification strategy.

The [pre-merge revision](../design-reviews/NEXORA-089-rev-2026-12-10-pre-merge-review-v3.md)
covers contextual address names and the draft-only deactivation notice.
Finding C is deferred to [NEXORA-090](NEXORA-090-customer-date-display-contract.md).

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
- Contextual address action names and draft-only Edit deactivation advisory.
- Customer date display policy deferred to NEXORA-090.

### Canonical owners

- docs/architecture/frontend.md
- docs/operations/testing.md

### Documentation verification

- pnpm docs:check
- pnpm preflight:check

## Evidence

| Claim                      | Evidence                                                                                                                                                                                                                                                                                                  | Date       | Result |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Reference and baseline     | ZIP matches SHA-256 fb45d0e82df7a5c474c474fe2b3184c9a49137e1b610d24afc4316f277547c9d. Latest main and GitHub merge for PR #88 both resolve to 6d69e15f59a668783cbb023b0a0e1137297a082d.                                                                                                                   | 2026-12-09 | PASS   |
| Baseline Chromium          | Chromium 156 captured Detail and Edit at 1378×779 from the clean PR #88 source build `f06ceeea4f15ca9e1d123cd06d2795801c062817`. Its build receipt and the merged baseline share tree `d385e4b3948e45cba051af74490074ad08f9f44c`. Synthetic loopback fixture only.                                        | 2026-12-09 | PASS   |
| Test-first baseline        | Existing Customer Detail/Edit render suites with updated oracles failed six assertions on the unchanged baseline. Existing Create and legacy address protections still passed.                                                                                                                            | 2026-12-09 | FAIL   |
| Focused implementation     | 53 tests passed across Customer Detail/Drawer SSR, mutation reconciliation, Web payload/model/API and Customer CDP/geometric oracle tests.                                                                                                                                                                | 2026-12-09 | PASS   |
| Initial host quality       | The `b362063` run reached build and tests, then failed with ENOSPC. The subsequent `9776519` run moved only generated Next cache to temporary RAM, passed compilation and exposed one pre-existing option-tag assertion which needed the new status-radio contract.                                       | 2026-12-10 | FAIL   |
| Inactive radio geometry    | On source `da4e6d7`, hosted release job [148787670295](https://github.com/dinhphuquy2k1/nexora/actions/runs/48439496784/job/148787670295) observed a 48px selected choice where the control is 36px. Exact Chromium reproduced it at 375×667: a 164px choice had a 116.625px label and the check wrapped. | 2026-12-10 | FAIL   |
| Pre-merge baseline RED     | Customer SSR reproduced missing contextual actions and live region. Chromium on the reviewed source changed the native radio to INACTIVE while submit stayed “Lưu khách hàng” and the notice was absent.                                                                                                  | 2026-12-10 | FAIL   |
| Customer dates             | The audit reproduced a different displayed day under UTC and Asia/Ho_Chi_Minh, including year rollover. The documented Retail/Shipment rule does not establish a Customer contract. Display behavior is deferred to NEXORA-090.                                                                           | 2026-12-10 | PASS   |
| Address name whitespace    | Independent review found names with different persisted whitespace can have the same Chromium accessible name. The fixture reproduced this before the descriptor was normalized.                                                                                                                          | 2026-12-10 | FAIL   |
| Pre-merge focused checks   | Sixteen scoped Web SSR and CDP helper tests passed, including the duplicate/unnamed/whitespace fixtures and initial Edit state.                                                                                                                                                                           | 2026-12-10 | PASS   |
| Advisory on confirmed save | Chromium held the authoritative refresh after a successful PATCH. The existing save toast and the unsaved advisory appeared together. Revision v3 records the presentation correction before code.                                                                                                        | 2026-12-10 | FAIL   |

At the existing mobile breakpoint, use the smaller spacing token for the
choice's inline padding so the canonical Vietnamese inactive label, dot and
checked indicator fit side by side. Keep the control height oracle and verify
both active and inactive at the requested narrow dimensions.

Exact candidate Chromium, independent review and hosted Foundation evidence are
tracked in the pull request. Generated screenshots and logs are retained as
local or hosted artifacts.
