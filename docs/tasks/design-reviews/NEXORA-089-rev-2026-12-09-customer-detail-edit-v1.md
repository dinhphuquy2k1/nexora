# NEXORA-089 · Customer Detail and Edit Drawer visual migration

Task ID: NEXORA-089
Classification: SIGNIFICANT
Plan revision: rev-2026-12-09-customer-detail-edit-v1
Reviewed baseline: 6d69e15f59a668783cbb023b0a0e1137297a082d
Documentation Impact: REQUIRED

## 1. Identity and reference

The clean latest main includes merged PR #88 with tree
`d385e4b3948e45cba051af74490074ad08f9f44c`. Checked active/completed/design
records and GitHub PR titles before allocating NEXORA-089. Work on
`feat/customer-detail-edit-visual-migration` in one PR into main.
The supplied basename omits the expected `(1)` suffix. Archive bytes match
`fb45d0e82df7a5c474c474fe2b3184c9a49137e1b610d24afc4316f277547c9d`.
Inspected the supplied Detail and Edit views, DrawerShell, AddressDrawer,
AddressForm, AddressLabelField, demo customer model and both supplied images.

## 2. Source-to-target mapping and scope

| Surface         | Current main                                                                         | Reference target and selected contract                                                                                                                                |
| --------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Customer hero   | Bare toolbar, identity/status above redundant contact caption                        | White bordered card, real initials and name, code/status row, back link with shared button styling, one prominent edit action and existing compact reload             |
| Profile panel   | Seven fields with code/name/status repeated, extra edit button                       | Existing Panel with four authoritative fields and note box; title THÔNG TIN LIÊN HỆ & HỒ SƠ                                                                           |
| Address panel   | Existing 5:7 columns, card default tint, vertical recipient lines and icon-only edit | Same layout/ordering and breakpoint, accent default card, compact recipient line, named edit action and metadata from DTO                                             |
| Edit profile    | Shared 580px shell, native Select, existing disclosure and saved-address summaries   | Keep shell and form controllers. Native two-option draft status field with indicator; email/note disclosure badge when populated; concise address independence notice |
| Other workflows | Create, address, default/delete, list, reread and recovery                           | Preserve all owners and operations. Customer list appearance, AppShell, backend/DTO/SDK/schema, Toast and shared control defaults are outside scope                   |

### Reference support and deviations

| Reference feature                          | Canonical evidence                                                                | Decision                                                                                  |
| ------------------------------------------ | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Share tabs and count                       | No Customer share endpoint, projection or integration                             | INTENTIONAL DEVIATION — UNSUPPORTED REFERENCE FEATURE                                     |
| Shipment/package count                     | Customer Detail DTO does not expose an authorized shipment count                  | INTENTIONAL DEVIATION — UNSUPPORTED REFERENCE FEATURE                                     |
| Copy code/phone/email/recipient            | Detail lacks these clipboard actions                                              | INTENTIONAL DEVIATION — UNSUPPORTED REFERENCE FEATURE                                     |
| Other menu and immediate status change     | Status already lives in profile PATCH; no eligible separate menu action           | INTENTIONAL DEVIATION — UNSUPPORTED REFERENCE FEATURE                                     |
| Address overflow delete                    | Real direct button and DeleteAddressModal with explicit replacement already exist | Keep discoverable direct action. Existing last-address and default replacement guards     |
| Customer/Address creation date and country | DTO includes createdAt for both and countryCode for Address                       | Use existing date formatter and stored country code only. No inferred dates or identities |

## 3. Documentation and review route

Read AGENTS, the five ordered AI entry documents, both repo review skills,
ADR-009 and its template, the design system, frontend/reuse registry,
Customers domain and Testing Operations sections. Cross-checked NEXORA-031,
the outstanding NEXORA-081 visual/independent record, and immutable NEXORA-088
v1–v3. Close NEXORA-087/088 first with their PR and main Foundation receipts.
NEXORA-086 still has a documented external protection gate. Retain the
historical NEXORA-081 acceptance gap without transferring later PASS claims.

## 4. Inspection and ownership

Read CustomerDetailPage, CustomerDrawers, CustomerProfileFields, AddressForm,
CustomerBadge, CustomerFieldFeedback, customers.module.css, useCustomerRead,
useCustomerMutation, mutation-policy, payload, API client and types. Found the
route keys CustomerDetailPage by ID, the read slot fences pending/denied
results, and Cards send the API's persisted address IDs. Inspected generated
SDK CustomerDetailDto/CustomerAddressDto. Search for `SelectButton`, Panel,
status, profile/address headings, tests and geometry selectors in Web/UI and
scripts. Existing shell owns native overlay, fieldsets, focus, and settlement.

## 5. Mandatory Reuse & Design Audit

| Field                    | Detail presentation                                                                                        | Edit status and disclosure                                                                                                                                  | Runtime evidence                                                                                          |
| ------------------------ | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Component                | Customer identity, contact and address cards                                                               | Status field and helper                                                                                                                                     | Customer regression                                                                                       |
| Existing implementations | CustomerDetailPage.tsx, customers.module.css, shared Panel/Button, CustomerBadge.tsx                       | CustomerDrawers.tsx, CustomerProfileFields.tsx, native Overlay, shared status constants; shared SelectButton uses toggle-button semantics                   | customer-detail-status and customer-create-drawer SSR, customer-browser-checks, workspace-geometry-checks |
| Domain owner             | Tier B Customer composition; Tier A controls                                                               | Tier B profile field; Tier A input/text/buttons and native dialog                                                                                           | Existing ordinary tests and authenticated Foundation                                                      |
| Reuse alternatives       | Existing panels and slots, or clone demo page                                                              | Native Select, SelectButton toggle group, or native radio group                                                                                             | Extend existing suites or separate launcher                                                               |
| Selected approach        | Recompose current detail and reuse panels, badge, real navigation, named buttons                           | Native radios named status styled within Customer CSS with canonical labels, checked marker and field error linkage. Existing Select remains in other forms | Extend canonical oracles; scratch synthetic preview only for before/after                                 |
| Rationale                | Keep existing read/mutation owner and one profile entry                                                    | Two visible options with native keyboard behavior and disability inheritance; no new shared primitive                                                       | Real runtime assertions with existing credential/volume isolation                                         |
| Risks                    | Wrong duplicate-label target, overflow, losing read recovery or keyboard focus                             | Unintended submit or status write, benefit of accessible focus, hidden optional values                                                                      | Renamed labels require preserving all coverage in the existing harness                                    |
| Verification             | SSR exact real facts, counts and per-row accessible names; Chromium long data, responsive, address actions | SSR field and card, native Arrow/Space, active/inactive draft only, exact PATCH and held read/missing-response protection                                   | Frozen install, quality, independent code review, exact-head Preflight and Foundation                     |

## 6. Alternatives and visual tokens

Use the current 5:7 grid and 1000px collapse breakpoint. Keep top alignment,
space-3 gap and existing Panel border/radius; scope 20px desktop Panel padding
and 16px mobile. Use the standard control size, semantic border/surface/shadow
and focus tokens. Section/contact dates and note use real response field values.
Address edit visible label is Sửa and its native accessible name includes the
record's display label and position, with the real ID retained as the handler
target. Keep direct delete and reload because they are existing, discoverable
recovery operations. The profile status reference uses two visible choices;
native radio semantics give browser-supported checked state, focus, arrows
and disabled behavior without duplicating shared Button/Select infrastructure.
Give the entire styled label the hit area and a visible focus ring. The radio
indicator prevents color-only selection. Retain shared select for address/delete
flows and the normal save label from current main. Use the drawer's existing
textarea and focus/invalid treatment. Show Có thông tin only when the draft
email or note is nonblank. Keep a short note outside the fieldset in Edit.

## 7. Data and domain invariants

No new aggregate, endpoint, query, operation, entity, VO or persistence port.
Customers own the profile/address identities, default selection, canonical
statuses, uniqueness, recipient independence and date fields. DTOs remain
authoritative. PATCH stays on the same profile payload allowlist. Native
selection is draft-only. Address actions retain ID/permission/disabled/default
ordering and their existing callbacks. Legacy zero/no-default data renders as
returned. Read loading and denial retain the actual scope. Existing unknown
write and focus/reconciliation logic remain in the same components.

## 8. Security, concurrency and performance

Reuse the verified user, keyed current read and owner-scoped backend paths.
No local update, cache, prefetch expansion, new request or derived business
count. No change to lock ordering, transactions, unknown-write retries or
saving suppression. Use computed name/detail/body geometry only on test
receipts. Generated images and logs stay outside Git.

## 9. Compatibility and rollback

Production change is limited to CustomerDetailPage, CustomerDrawers,
CustomerProfileFields and its feature CSS. Keep native controls and original
field names, type and maximum length. Revert the scoped frontend/test/docs
commits if needed. Customer state and API contracts do not require migration.

## 10. Verification

Adapt existing SSR before production changes. Test canonical label once,
real identity/contact/date, no fabricated features, named persisted address
actions including duplicate labels, empty/last/defaultless ordering, radio
checked semantics, helper and presence badge. Update existing meaningful
browser geometry and interaction oracles for the new visible contract, without
dropping existing CRUD, denial, unknown write or address proof.
Capture baseline and candidate in real Chromium, with nine viewports listed
by the owner and a matching image viewport where practical. Cover populated,
empty, legacy, long, loading/error, Edit status/disclosure/error and short
viewport. Read actual computed sizes, overflow, colors and focus. Record
manual comparison separately from assertions and from authentic Foundation.
Use the existing Browser CDP and exact source/build provenance. Record any
retained limitation and review findings before claiming readiness.

## 11. Plan readiness

Revision v1 recorded before source/test edits. Documentation Impact REQUIRED
for canonical Frontend, Reusable Components if its recorded consumer details
change, and Testing Operations. The Design System supplies existing tokens.
Use `pnpm docs:check` and `pnpm preflight:check`; obtain independent review
on exact candidate source.

## 12. Unresolved PLAN ISSUES

None. Keeping the four unsupported demo capabilities out follows the owner
contract. Navigation and reconciliation behavior remain canonical.
