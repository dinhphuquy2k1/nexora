# NEXORA-092 · Retail visual fidelity follow-up

Status: VERIFICATION PENDING
Capability: IMPLEMENTED
Verification: PARTIALLY VERIFIED

## Scope

Align the Retail selection controls, Customer unlinked hint, header actions
and footer with the supplied PO references. The Shipment list continues to
show provider-only tracking metadata.

## Design Review & Reuse Decision

Task ID: NEXORA-092
Classification: SIGNIFICANT
Plan revision: rev-2026-12-11-retail-visual-follow-up-v1
Reviewed baseline: ff547f0b8f4d4360ca4c6e8f3fd5fe7bc7b38546
Design Snapshot: docs/tasks/design-reviews/NEXORA-092-rev-2026-12-11-retail-visual-follow-up-v1.md
Design SHA-256: 21d84d77d9b5352f38f9c228877a7d1359722667ea6faad2a092ed030dde3799

| Component        | Existing implementations                                | Domain owner             | Reuse alternatives                        | Selected approach                          | Rationale                                  | Risks                   | Verification                   |
| ---------------- | ------------------------------------------------------- | ------------------------ | ----------------------------------------- | ------------------------------------------ | ------------------------------------------ | ----------------------- | ------------------------------ |
| Checkbox and dot | Shared Checkbox and Retail CustomerCell CSS             | Shared UI and Retail     | Add shared variant or style locally       | Native checkbox and feature decorations    | One native input and valid unlinked branch | Focus and mobile        | SSR and CDP                    |
| Tracking         | Retail row projection and Shipment summary DTO          | Shipment read and Retail | Read label from contract or show provider | Provider only                              | Scoped response lacks connection metadata  | Misattributed accounts  | DTO and rendered tracking      |
| Deck and footer  | ListCommandDeck, Button, Pager and controlled selection | Retail                   | Add toolbar/state or reuse existing       | Reuse deck slots, pager, and accepted read | One scope and count source                 | Wrap or stale breakdown | CDP by viewport and read state |

The [visual comparison and reuse audit](../design-reviews/NEXORA-092-rev-2026-12-11-retail-visual-follow-up-v1.md)
records scope, invariants, risks and the verification plan.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

Retail gives the native Checkbox separate dark and light appearances. The
command deck shows two count-aware disabled bulk placeholders. The footer
uses only an accepted page for the off-page breakdown, and the unlinked
customer label has a presentation-only dot.

### Canonical owners

- docs/architecture/frontend.md
- docs/architecture/design-system.md
- docs/operations/testing.md

### Documentation verification

- pnpm docs:check
- pnpm preflight:check

## UI-02B — DEFERRED: AUTHORITATIVE ACCOUNT METADATA NOT AVAILABLE

The DTO, SDK and owner-scoped Shipment read contain the provider label source
but no account display name or connection key. Tracking keeps the provider
line with truncation and a title. A separate data-contract follow-up would
need an authoritative nullable label and same-owner association, including
missing-link and same-provider multiple-account verification.

## Evidence

| Claim                | Evidence                                                                                                  | Date       | Result |
| -------------------- | --------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Reference provenance | Verified the supplied ZIP SHA-256 and compared the two PO images to rendered baseline desktop and mobile. | 2026-12-11 | PASS   |
| Baseline Retail Node | Five existing Retail suites passed 91/91 on a source tree identical to ff547f0.                           | 2026-12-11 | PASS   |

| Follow-up RED | Four new rendered/SSR expectations failed against ff547f0 for tracking metadata title, unlinked dot, deck actions and accepted-page summary. | 2026-12-11 | FAIL |
| Follow-up GREEN | Focused Retail presentation suites passed 15/15 after implementation. Retail Node passed 188/188 and Shared UI passed 54/54. | 2026-12-11 | PASS |
| CSS token policy RED | Hosted Foundation 48744596433 rejected local checkbox aliases and incorrect semantic token roles in the Web suite. | 2026-12-11 | FAIL |
| CSS token policy GREEN | Replaced the aliases with existing surface, border and foreground tokens. The unmodified form-control contract suite passed 12/12. | 2026-12-11 | PASS |
