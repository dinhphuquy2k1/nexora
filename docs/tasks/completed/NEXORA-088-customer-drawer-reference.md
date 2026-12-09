# NEXORA-088 · Customer Create and Edit reference migration

Status: COMPLETED
Capability: IMPLEMENTED
Verification: VERIFIED

## Scope

Migrate Create and Edit presentation using the supplied reference and native
Nexora components. Preserve Customer payload, validation and recovery authority.

## Design Review & Reuse Decision

Task ID: NEXORA-088
Classification: SIGNIFICANT
Plan revision: rev-2026-12-09-customer-drawer-reference-v3
Reviewed baseline: 8d16e2b842d3277703098dcabefebf49c7a3895d
Design Snapshot: docs/tasks/design-reviews/NEXORA-088-rev-2026-12-09-customer-drawer-reference-v3.md
Design SHA-256: 2b5a6d65a5ec5bd2dabaddc84d555be8e083f5ff9334d644326755a473e1da0c

### Mandatory Reuse & Design Audit

| Component | Existing implementations                              | Domain owner        | Reuse alternatives                | Selected approach         | Rationale                            | Risks                                      | Verification                    |
| --------- | ----------------------------------------------------- | ------------------- | --------------------------------- | ------------------------- | ------------------------------------ | ------------------------------------------ | ------------------------------- |
| Drawer    | Customer DrawerFrame, shared Overlay and field owners | Customer Web and UI | Reference modal or current native | Profile-only presentation | Preserve one native form and overlay | Hidden error focus and address leakage     | SSR and Chromium                |
| Success   | Customer mutation, Toast and Next Link                | Customer Web and UI | Banner or optional Toast slot     | One reconciled notice     | Preserve explicit profile navigation | Premature action or duplicate notification | Held read and exact POST checks |

The [versioned design](../design-reviews/NEXORA-088-rev-2026-12-09-customer-drawer-reference-v3.md)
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

| Claim                  | Evidence                                                                                                                                                                                                                       | Date       | Result |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- | ------ |
| Reference and baseline | Exact ZIP SHA-256 matched and merged PR #87 was verified in GitHub and Git ancestry.                                                                                                                                           | 2026-12-09 | PASS   |
| Targeted tests         | Create SSR, mutation reconciliation and Customer CDP helpers passed 29 tests. Three new assertions failed on the baseline before implementation.                                                                               | 2026-12-09 | PASS   |
| Local Chromium         | Production Next Web build with a synthetic loopback upstream. Eight viewport assertions, native hidden email, server field feedback, held read, one confirmed Create and Edit PATCH, and Add Address Escape/focus restoration. | 2026-12-09 | PASS   |
| Visual comparison      | Captured before/after PNGs and computed JSON. Manually reviewed Create, expanded and scrolled Create, Edit, mobile server error and standalone Add Address. The comparison below records the measured differences.             | 2026-12-09 | PASS   |

| Merge and hosted checks | [PR #88](https://github.com/dinhphuquy2k1/nexora/pull/88) merged at `6d69e15f59a668783cbb023b0a0e1137297a082d`. Exact final PR source `f06ceeea4f15ca9e1d123cd06d2795801c062817` passed independent review, Preflight and Foundation with real ADMIN/OPERATOR Customer browser evidence. Main [Foundation 48336151172](https://github.com/dinhphuquy2k1/nexora/actions/runs/48336151172) passed release job `148417643444` with runtime and browser smoke, development job `148417644256` and final Docker aggregate. | 2026-12-09 | PASS |

The exact-source receipts and visual comparison are recorded in the PR. Manual screen-reader and physical phone sessions were outside that acceptance run.

### Visual comparison

| Element                | Reference/approved intent                                  | Actual Chromium measurement or observation                                                                                                                                                         | Result    |
| ---------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| Drawer                 | 580 px desktop, flush right                                | Create and Edit both 580 px at 1366 × 768; 390/375 px at full-width phone sizes                                                                                                                    | MATCH     |
| Header                 | Navy, orange icon, two lines                               | Native token colors `rgb(23, 43, 77)` and `rgb(245, 138, 36)`; 75 px high with the header held at y=0 during scrolling                                                                             | MATCH     |
| Controls               | 36 px, 14 px, 8 px radius                                  | Exact dimensions in all eight viewports. Shared input background and placeholder use the Nexora palette, and the shared address textarea is 78 px high versus roughly 86 px in the reference image | DEVIATION |
| Additional information | Light card, preserve draft, expand to see optional fields  | Light neutral card with 66 px summary and 16 px body inset; measured preset chip approximately 91 × 36 px. Card starts closed as specified in the brief                                            | MATCH     |
| Footer                 | Anchored with Cancel and one submit                        | 61 px high at 1366 × 768; remains visible as the body scrolls, including at 390 × 420                                                                                                              | MATCH     |
| Mobile                 | No clipping or horizontal overflow                         | 20 px padding at 601 px, 16 px at 600 px and below. No horizontal overflow at any tested width                                                                                                     | MATCH     |
| Edit                   | Shared shell with native status and saved-address guidance | 580 px width, 75 px header, 61 px footer and native status select                                                                                                                                  | MATCH     |
