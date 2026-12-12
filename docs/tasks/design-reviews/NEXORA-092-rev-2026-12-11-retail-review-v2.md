# NEXORA-092 · Retail strict review remediation

Task ID: NEXORA-092
Classification: SIGNIFICANT
Plan revision: rev-2026-12-11-retail-review-v2
Reviewed baseline: a90c65f1a4b1376eeb9025f39db0c622f9e35bfb
Documentation Impact: REQUIRED

## Source, decision and scope

PR #91 was reviewed against base ff547f0b8f4d4360ca4c6e8f3fd5fe7bc7b38546.
The supplied PO brief requires visible disabled Share and Bulk Customer Update
at zero and nonzero selection and permits replacing the disabled Create
placeholder. Visible labels explain the affordances and reflect selection.
The ZIP and both captures support the action order and idle appearance.
GitHub had no separate design attestation or submitted review at inspection.

The review addresses unique selection membership, narrow reflow, and the
unchecked checkbox boundary. The native controls and read-admission rules
stay in their current owners. Shipment API/SDK/schema, bulk behavior and
global CSS remain outside the implementation. A planned follow-up records
the owner-scoped Carrier Account projection decision.

## Review and reuse audit

| Component           | Existing implementations                                                                 | Domain owner                              | Reuse alternatives                                | Selected approach                                                                           | Rationale                                                                        | Risks                                                 | Verification                                                 |
| ------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------ |
| Selection reporting | RetailPackageListPage, RetailPagination, TanStack RowSelectionState and readShipmentPage | Retail                                    | Dedupe response, clamp count or derive membership | Count selected true IDs and unique current-page IDs inside the existing accepted-read gate  | Same canonical state and invariant for duplicate/replayed rows and false records | Incorrect off-page count or stale scope               | Actual page harness plus existing Chromium scope cases       |
| Checkbox boundary   | Shared native Checkbox, Retail CSS module and existing semantic tokens                   | Shared UI and Retail                      | Global palette or scoped border                   | Strengthen the unchecked body border with existing tokens and preserve native forced-colors | Enabled control is perceivable alongside white/surface backgrounds               | Palette drift, weak focus or unintended shared change | Computed contrast, token policy, native controls and focus   |
| Bulk wrap           | ListCommandDeck and shared Button, Retail disabled styles                                | Retail                                    | Shared deck layout or feature CSS                 | Allow the Retail bulk label to wrap and retain the minimum target                           | Body reflows without changing the shared Button default                          | Reflow with large counts or zoom                      | Desktop/tablet/mobile, low-height and 320 CSS px             |
| Carrier tracking    | Shipment summary and Carrier Connection DTO, Retail tracking and Detail                  | Shipment read with Carrier owner boundary | Client association or dedicated read contract     | Track the separate projection with scoped criteria                                          | One authoritative relationship and no additional requests in this PR             | Cross-owner mapping or invented data                  | Inspect DTO/SDK, full DOM label and title for a long fixture |

## Verification plan

1. Preserve existing lifecycle and read-admission tests. First reproduce
   duplicate UUIDs and explicit false entries in the actual page harness.
2. Assert the checkbox boundary and narrow reflow in the existing Chromium
   suite. Keep interaction tests centered on state. Verify geometry against
   design tokens or functional bounds when a decorative pixel value can vary.
3. Check pending, ordinary error, denial, search/status, workspace/API changes,
   stale IDs and off-page accumulation without new requests. Record browser
   zoom or the CSS viewport used and distinguish AX from manual AT.
4. Run the canonical quality/build and hosted checks. Record provenance,
   representative visual review, GitHub governance, and any independent review
   limitations. Keep the PR open for owner merge review.
