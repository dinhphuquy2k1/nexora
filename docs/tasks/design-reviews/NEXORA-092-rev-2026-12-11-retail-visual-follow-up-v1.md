# NEXORA-092 · Retail visual fidelity follow-up

Task ID: NEXORA-092
Classification: SIGNIFICANT
Plan revision: rev-2026-12-11-retail-visual-follow-up-v1
Reviewed baseline: ff547f0b8f4d4360ca4c6e8f3fd5fe7bc7b38546
Documentation Impact: REQUIRED

## Reference and visual comparison

The two PO captures show the default table at both horizontal scroll limits.
The supplied ZIP SHA-256 is
`8e20087b5856a1019fa5a10ca9af1858c05b0e2aecdaefc5f1981adb89f6e9b5`.
The relevant source is `RetailPackagesView.tsx`, `CustomCheckbox.tsx`,
`packages/CustomerCell.tsx` and `retailPackagesData.ts`. Baseline Chromium
shows a white native header indicator, dark check on orange, carrier-only
metadata, unlinked text without a dot, Create in the deck, and a flat selection
total in the footer. The two PO captures show dark and light checkbox contexts,
warning dot, disabled Share and Bulk Customer Update, and an idle footer.
The ZIP supplies the selected, mixed and off-page presentations.

## Reuse and design audit

| Component          | Existing implementation                                                                                           | Owner                             | Alternatives                              | Decision                                                                                                                                      | Rationale                                                                                                                                                       | Risk                                                 | Verification                                                                |
| ------------------ | ----------------------------------------------------------------------------------------------------------------- | --------------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------- |
| UI-01 Checkbox     | `packages/ui/src/Controls.tsx`, Retail table and feature CSS                                                      | Shared control and Retail skin    | Feature CSS or additive shared variant    | Style the existing native input in Retail with a CSS check and minus. Use native appearance in forced colors.                                 | Keep the native checked, mixed, disabled, focus and label contracts. Use a brand orange shade with white-mark contrast.                                         | Cascade, keyboard, mobile and sticky geometry        | Computed CSS, AX, interaction and screenshots                               |
| UI-02 Tracking     | Retail `row.ts`, `shipment-read.port.ts`, `shipment.adapter.ts`, `shipment.dto.ts`, generated SDK and Carrier DTO | Shipment read and Carrier account | Authoritative projection or provider-only | Keep the existing provider line with a truncation title. Defer account labels.                                                                | Shipment storage has a nullable connection ID. The scoped list response has neither the ID nor an account label. Carrier names alone cannot establish identity. | Fabricated or unauthorized account metadata          | Data fixture, Copy and sticky width                                         |
| UI-03 Customer dot | Retail `CustomerCell.tsx` and its CSS module                                                                      | Retail presentation               | Status component or local decoration      | Add a hidden-from-AX dot in the consistent unlinked branch.                                                                                   | Preserve proven linkage and assignment.                                                                                                                         | Stale or inconsistent projection could be mislabeled | SSR three states and desktop/mobile Chromium                                |
| UI-04 Header       | Retail page, `ListCommandDeck.tsx` and shared Button                                                              | Retail composition                | Existing slot or a new toolbar            | Use the existing deck and normal 36px shared Buttons. Replace the Create placeholder with the two native disabled actions in reference order. | Read the canonical selection total. Leave the existing Excel placeholder disabled.                                                                              | Clipping and accidental side effects                 | DOM disability and descriptions, no network, wrapping and cross-page labels |
| UI-05 Footer       | Retail `RetailPagination.tsx`, shared Pager/footer, page read check and RowSelectionState                         | Retail composition                | Parallel state or computed counts         | Count selected IDs once and derive current-page membership only from an accepted read.                                                        | Ignore retained rows during pending or failed reads. Keep one announcement and restore focus to the adjacent page-size selector after Clear.                    | Misleading off-page count or lost focus              | Accepted/pending/retry checks, scale, Clear and narrow viewport             |

## Boundaries and compatibility

The work owns Retail presentation only. Shipment UUID, query/reset and
authorization scope, TanStack state, and assignment/reconciliation stay in
their preexisting owners. Persistence, DTO/SDK, Carrier and bulk services need
no changes. The screenshot includes demo-only capabilities and account labels.
The approved scope uses the existing disabled Excel capability, native
disabled bulk buttons at every count, current filters and provider-only data.

## Scoped plan and evidence

1. Record this revision, the baseline and data boundary in the active task.
2. Record test-first RED for the status dot, accessible header actions and
   accepted-page footer. Use existing Retail Node and CDP owners.
3. Apply separate small presentation changes for checkbox, dot, tracking,
   header and footer. Reuse design-system tokens and local CSS modules.
4. Run focused and broader Retail assertions and the existing Chromium
   viewport sweep. Inspect representative images individually, including
   both scroll limits and mobile. Record actual captures and inspection.
5. Run quality and hosted CI on the new PR. Record independent review or
   its availability, plus the exact source and tested merge checkout.

Canonical owners are `docs/architecture/frontend.md`,
`docs/architecture/design-system.md` and `docs/operations/testing.md`.
The account projection is a separate product decision. A future contract
needs a nullable authoritative label, same-owner linkage proof and API/SDK
tests before Retail consumes it.
