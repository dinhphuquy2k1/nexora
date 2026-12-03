# NEXORA-077 — Customer Column & Customer Actions Menu Migration

Task ID: NEXORA-077
Classification: SIGNIFICANT

Plan revision: rev-2026-12-03-retail-customer-column-v1

Reviewed baseline: 0d797bed57d081519601a3f2848c96fefb5b5417

Prototype ZIP (4) SHA-256: 4a24d731bad3cf38a8f072904ba91bdec32b517158fe16bf3c255762a5943d97

## Scope and reuse decision

| Source or capability                              | Existing owner                                                        | Selected design and verification                                                                                                                                          |
| ------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RetailPackagesView column/preset and CustomerCell | Retail columns, picker, table and card renderers                      | Add the optional 210px column immediately after tracking. Use the existing preset, two-line skeleton and mobile card slot without rearranging cards.                      |
| Shipment Customer projection                      | Generated SDK, retail response guard, shared UUID and Customer status | Validate the required nullable pair and matching identity in List and Detail before row projection. Exercise positive and malformed payloads.                             |
| Cell name, Link2, Pencil, MoreHorizontal          | Shared Button and Next Link                                           | Keep both text lines and each icon. Use the 36px shared ghost buttons instead of introducing a 24px control variant. Verify row geometry and ellipsis in Chromium.        |
| CustomerActionsMenu                               | Workspace disclosure policy and useDismissable                        | Page owns one anchor keyed to row/customer/query. Use a labelled body portal with tab order, measured placement, Escape/outside dismissal and scroll/resize invalidation. |
| Header phone and customer navigation              | Customer Detail API, workspace session and Customer route             | Fetch once per open anchor with abort and epoch fencing. No per-row reads or shared persistent cache. Use UUID links and verify same-name IDs.                            |
| Exact filter, assignment and sharing              | Current API scope                                                     | Retain visible disabled actions and reasons. Use the Copy item's secondary line for availability. Expiry requires a future actual share contract.                         |

Keep prototype grouping and frequency of controls. Whole-view replacement would transfer mock state and regress existing list behavior. The disclosure pattern preserves native focus without supplying incomplete ARIA menu semantics. Table and card event propagation stays local to the controls. Strict response validation uses the existing malformed response path. There are no transport, schema, permission, dependency or global Design System changes.

Test-first exercise List and Detail projection, mapper and column configuration. Extend the existing Chromium fixture for source structure, geometry, visibility, focus, and phone request lifecycle. Run focused tests, repository quality, browser acceptance and hosted checks. Document verification and independent review status in the task and PR.

## PLAN ISSUEs

- Prototype icon buttons are 24px. Use canonical 36px ghost controls and verify width, row sizing and focus.
- Mobile uses Retail cards. Add the same scoped presentation under product with a matching skeleton because the table is hidden in that layout.
- Assignment, exact filtering and sharing stay inactive. Phone source is the existing Customer Detail API.
- The dependency is present in main with verified signed/ordinary read evidence in PR #76. Formal NEXORA-076 closure remains pending its independent review.
