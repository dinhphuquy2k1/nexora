# NEXORA-095 · Real Retail integration and reference remediation

Task ID: NEXORA-095

Classification: SIGNIFICANT

Plan revision: rev-2026-12-12-sharing-v2

Reviewed baseline: f4c71d3acc6df9725db668a3f22a354712f88e18

Documentation Impact: REQUIRED

## Owner feedback and scope

PR #92 on base 1daea7d00d3a5b9d144b638cefaad0c0adb369fe was verified in
a fixture. In the deployed Retail route, the Share button could not open
because only the fixture supplied the optional renderer. Integrate the
same dialog in the authenticated Retail client, with verified fixed
selection, configuration, preview and existing Assignment. Preserve
reference fixtures for dynamic scope and issuance outcomes. The executable
reference ZIP matches SHA-256
fb45d0e82df7a5c474c474fe2b3184c9a49137e1b610d24afc4316f277547c9d.
The immutable v1 records the earlier fixture-only design.

## Reuse audit

| Component        | Existing implementations                                                                 | Domain owner         | Reuse alternatives                                         | Selected approach                                                                                       | Rationale                                                     | Risks                                             | Verification                                          |
| ---------------- | ---------------------------------------------------------------------------------------- | -------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------- | ----------------------------------------------------- |
| Admission        | RetailPackageListPage.tsx, RetailPackageDialog.tsx, useRetailQuery.ts                    | Retail               | Server callback, wrapper client, or feature-owned mount    | Retail mounts the existing dialog with the accepted selection; optional fixture renderer stays isolated | Same authentication and overlay boundary                      | Stale read, URL and epoch                         | Authenticated release Chromium and Retail regressions |
| Source           | retail-packages/api.ts GET detail, response.ts, row.ts and shipment-assignment-policy.ts | Shipment             | All-page traversal, new API, or bounded selected GET       | Current owner-scoped detail with four concurrent reads and abort                                        | Existing projections and complete cross-page selection        | Missing, transient, denied and malformed resource | Source tests and actual Retail smoke                  |
| Assignment       | useShipmentCustomerAssignment.ts retained Recovery and save-assignments.ts               | Retail and Shipment  | Modal-local flags or extend existing ownership             | Sharing reserves existing Shipment recovery entries around each POST and updates only its reservations  | Protection survives either editor closing                     | Unknown outcome, partial commits and access loss  | Controller, batch and browser tests                   |
| Controls         | packages/ui/src/SelectButton.tsx, Controls.tsx and Retail's status badge                 | Shared UI and Retail | Local overrides, generic status badge, or canonical owners | Reuse stage presentation in a Retail leaf and add an opt-in navy segmented appearance to SelectButton   | Same variants and status vocabulary                           | Shared defaults and forced colors                 | Controls and Chromium                                 |
| Reference parity | SharePreview.tsx, ShareResults.tsx, executable ZIP                                       | Sharing presentation | New caches, result pages or focused amendments             | Source identity on previews, existing Pager and result state                                            | Match copy navigation, paging and expiry without new services | Stale read or cross-customer copy                 | Focused tests and existing fixture                    |

## Capability and domain boundaries

The protected Server Component remains the route authority. Retail owns one
client overlay session per accepted selection and captures UUIDs across
pages. Production resolves each selected Shipment through the existing
Workspace SDK. It obtains exact linkage and Customer UUIDs, never derives
dynamic totals from the selected sample and supplies no link inventory.
Four bounded workers use the same abort signal. Missing or hidden IDs
remain visible as unavailable counts. Transient errors expose retry and
session or authorization loss prevents stale disclosure.

Known fixed counts coexist with unavailable dynamic counts and link
inventory. Dynamic scope and issuing independently gate their controls.
A selection for one linked Customer uses the existing shell expressly
as a configuration preview. One or more unlinked Shipments, including
all-unlinked selection, open the multi workflow.

Shipment owns linkage and Customer owns active eligibility. The same
expected-null DTO, write port, transaction, lock order and restricted
role apply. One batch of up to 100 is one transaction. The Retail Assignment
controller holds borrowed recovery entries for sharing batches before
dispatch and retains any uncertain result under the same workspace epoch.
A definitive rejection or confirmed receipt releases its reservation.
An observation distinguishes target, different and original linkage.
Genuinely ambiguous original observations retain protection. Access loss
uses existing workspace authentication and write-denial distinctions.
No backend API, SDK, database, Health or provider contract changes.

## Reference and verification plan

Verify RED then GREEN for fixed scope with unavailable totals/inventory,
bounded stale and access reads, cross-workflow Shipment protection,
expiry display (hour ceiling and near-whole-day threshold), preview page
consistency, and copied/uncopied outcomes. Keep the real 7-day business
threshold and 15-minute requested-expiry tolerance. Verify the full draft
fixture independently from actual authenticated /shipments/retail.
Extend the existing disposable release acceptance with actual selection,
fixed preview, settings and real expected-null assignment. Save actual
and fixture screenshots under separate artifact names. Run frozen
install, lint, governance, generated contract identity, quality and
applicable hosted gates. Record independent review availability separately.

## Finding scope

F01–F03 production admission, source and capability gates. F04–F06
page-owned retention, actionable retry and authorization. F07–F10
status, shared controls, expiry and preview. F11–F13 result copy
interaction, single/multi preview and leaf dependency. F14 bounded
read boundary. F15 authenticated Retail acceptance. Issuance, public
tracking, revocation and link management remain outside this revision.
