# NEXORA-089 · Pre-merge review fixes

Task ID: NEXORA-089
Classification: SIGNIFICANT
Plan revision: rev-2026-12-10-pre-merge-review-v3
Reviewed baseline: b54e511984793e316752fab4da5a3f13ad71f6c5
Documentation Impact: REQUIRED

## Scope and provenance

PR #89 is open. Local and remote source match the reviewed commit, based on
main `6d69e15f59a668783cbb023b0a0e1137297a082d`. The [original design](NEXORA-089-rev-2026-12-09-customer-detail-edit-v1.md)
remains immutable. This authorized delta addresses A/B and audits C. Keep the
same PR, DOM structure, visible address actions, selection controls, transport,
backend, recovery and unsupported-feature decisions.

## Read-only and mandatory reuse audit

Reviewed AGENTS, the ordered AI workflow, ADR-009, the existing plan, Design
System, Frontend, Reuse, Customer domain, API contract and Testing Operations.
Inspected CustomerDetailPage, CustomerDrawers, radio and notice CSS, the SDK
projection, Customer fixtures and production Chromium script, and searched
Customer, shared frontend, deployment and documentation for date policy.

| Component       | Existing implementations                                                                        | Owner                  | Alternatives                                                      | Selected approach                                                                                                                 | Rationale                                                             | Risk                                                                    | Verification                                                                 |
| --------------- | ----------------------------------------------------------------------------------------------- | ---------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Address actions | CustomerDetailPage cards with persisted-ID handlers and shared Buttons                          | Customer Web           | New component, ordinal on all, contextual names                   | Same buttons, shared descriptor from display labels and existing position for duplicates and unnamed records                      | Preserve label-in-name, focus and actual targets                      | Fallback name collision, wrong target, stale locators                   | Actual SSR names, Chromium focus and real edit/default/delete asserts        |
| Deactivation UX | CustomerDrawer already owns current Customer, draft, footer and existing muted notice style     | Customer Web           | Native alert, generic policy component or inline hint             | Compare API/customer status and controlled draft via shared codes. Keep a polite live region, muted note and explicit submit copy | No new mechanism or write path                                        | Stale hint after revert/read, mobile clipping, stale recovery selectors | RED and GREEN, keyboard/pointer, blocked/error and real write counts         |
| Date formatting | CustomerDetailPage formats date-time DTOs. Retail has explicitly scoped Vietnam-time formatting | Customer Web and owner | Preserve current viewer date, explicit UTC, explicit Vietnam time | Defer display-policy decision to NEXORA-090                                                                                       | Customer API defines ISO instants, with no Customer date display zone | Devices disagree around midnight and year rollover                      | Scope audit, concrete boundary reproduction and planned follow-up            |
| CDP evidence    | Existing authenticated Customer harness and Chromium geometry code                              | Web verification       | Add runner or extend current checks                               | Extend current script and existing fixtures                                                                                       | Runtime authority and capture provenance                              | Mis-targeted locator or incomplete screenshot                           | Capture six required viewports, exact-head Foundation and independent review |

## Invariants and implementation

The Customer aggregate owns existing transitions. INACTIVE preserves profile,
addresses and current shipment links. Assignment eligibility stays server-owned,
and no PATCH occurs on radio changes. The submitted copy reads “Lưu và ngừng
hoạt động” only while the authoritative Customer is ACTIVE and draft is INACTIVE.
Use the existing optional status values and useCustomerMutation unchanged.
Address actions use the original persisted IDs and existing guards. Default
action names begin with their visible “Đặt làm mặc định” label. No shared styles,
API/SDK, persistence, dependencies, feature expansion or status writes on radio.

## Transient mutation presentation refinement

Exact Chromium on `8688cc0` held the post-PATCH GET and observed both the
confirmed save toast and the unsaved deactivation advisory. Hide only the
advisory while the existing mutation is writing or resolving an outcome.
After a proven rejection returns to idle, the retained draft shows it again.
The idle notice and submit copy still depend on the authoritative-versus-draft
comparison. The existing writing label, recovery feedback and guards remain.

## Date finding

Customer and Address createdAt are ISO8601 date-time instants under the
Customer API, not date-only values. The Customer display contract does not
select a time zone. Retail/Shipment Vietnam-time policy is feature-specific.
Current viewer-local dates can vary, UTC is stable with UTC day boundaries, and
Asia/Ho_Chi_Minh is stable with Vietnam day boundaries. Do not choose a new
Customer policy inside PR #89. See [NEXORA-090](../active/NEXORA-090-customer-date-display-contract.md).

## Test and documentation gates

Test-first for both findings in existing Detail and Drawer tests. Preserve
existing mutation/recovery assertions, and migrate stable selectors where
accessible names or draft-dependent labels change. Browser probes must cover
duplicate/fallback address labels, target IDs and guard states, status change
and revert with no write, explicit PATCH, pending/rejected/unresolved behavior,
focus and six visual viewports. Verify exact-head quality, independent review
and hosted gates. Canonical documentation owners are Frontend and Testing
Operations. Keep generated evidence outside Git. Owner controls merge.
