# NEXORA-095 · Multi-Customer Shipment Sharing Reference Migration

Task ID: NEXORA-095

Classification: SIGNIFICANT

Plan revision: rev-2026-12-12-sharing-v1

Reviewed baseline: 1daea7d00d3a5b9d144b638cefaad0c0adb369fe

Documentation Impact: REQUIRED

## Scope and provenance

The owner's screenshots and read-only export
`remix-nexora-logistics-management (4).zip` (SHA-256
`fb45d0e82df7a5c474c474fe2b3184c9a49137e1b610d24afc4316f277547c9d`)
describe the workflow. The baseline contains PR #91. Audit covered the ZIP's
RetailPackagesView, UnifiedShareDialog, BulkShipmentShareDialog,
CompactCustomerGroupList, ResolveUnassignedView, ShareScopeSelector,
ShareSettingsSection, BulkShareResultView, SharingContext,
multiCustomerShareMath and shipmentSharesData. Executable handlers and owner
requirements determine behavior. The reference export contains local mock
data, link tokens, simulated issuance, inter-module destinations and other UI
outside this scope. The archive stays outside Git.

Build a feature-local multi-customer dialog with an independently mounted
browser fixture. Keep the production Share button disabled until authorized
server contracts exist. Preserve the selected single-customer route for future
scope. Reuse real Assignment commands for the unassigned step. Preserve Retail
List and existing single Assignment behavior.

## Reference interaction matrix

| Screen/action             | ZIP file and symbol                                                    | Initial state                                                      | Interaction and outcome                                                                                                                                                                                                             | Nexora owner                               | Verification                                 |
| ------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | -------------------------------------------- |
| Retail admission          | RetailPackagesView, UnifiedShareDialog, resolveShareLayoutMode         | Disabled without selected shipments                                | Capture distinct cross-page UUIDs. All linked to one Customer routes to single. Multiple customers or any unlinked routes to multi.                                                                                                 | Retail selection and fixture admission     | Pure routing and browser fixture             |
| Configure shell           | BulkShipmentShareDialog                                                | Default fixed, five groups selected, 6 of 10 shipments, 4 unlinked | Scroll the body, close using the shared overlay. Keep action and summary visible. Handle unavailable, loading and all-unlinked state.                                                                                               | Retail dialog                              | Chromium desktop, short and narrow viewports |
| Global/per-customer scope | ShareScopeSelector; handleSelectGlobalScope and handleChangeGroupScope | Fixed                                                              | All produces 63 with 57 outside. One all produces 29 with 23 outside. Confirm mixed overwrite or return of removed items. Keep excluded group overrides and the edited fixed set.                                                   | Draft policy                               | Pure and browser                             |
| Groups and preview        | CompactCustomerGroupList                                               | Collapsed, all included, pages of 10                               | Search without changing selection. Toggle all matching groups even across pages. Keep independent expanded previews and their search/page. Remove and undo fixed IDs. Mark additional and restored IDs.                             | Feature view and bounded preview           | Pure and browser                             |
| Unassigned                | ResolveUnassignedView; handleSaveUnassignedAndContinue                 | Empty draft                                                        | Choose or bulk apply ACTIVE customers. Keep existing drafts by default and explicitly allow replacement. Guard back/close. Save through the existing SDK and return with configuration preserved. Show partial and unknown results. | CustomerPicker and Shipment Assignment SDK | Batch tests and browser                      |
| Create/reuse              | shipmentSharesData.evaluateCustomerReuseContext                        | AUTO                                                               | Recommend compatible active links. Keep exact scope, set, visibility, customer and owner. Allow explicit shorter reuse with original expiry. Creation leaves existing links active.                                                 | Feature prediction                         | Pure and browser                             |
| Settings                  | ShareSettingsSection                                                   | Collapsed, five optional fields, 30 days, prefer reuse             | Keep tracking/status mandatory. Toggle options. Select 7/30/90 days or Vietnam end-of-day date. Recompute suggestions.                                                                                                              | Feature settings                           | Pure and browser                             |
| Result                    | BulkShareResultView; handleConfirmGenerate; handleRetryAllFailed       | Submit unavailable in production                                   | Fixture tests per-customer created/reused, failed and uncertain outcomes with copy and retry only for confirmed eligible results. Preserve copied state on retry/filter and respect clipboard failure.                              | Feature presentation and isolated fixture  | Browser                                      |

## Reuse audit

| Component          | Existing implementations                                                                                                                      | Domain owner         | Reuse alternatives                                               | Selected approach                                                                                                 | Rationale                                                            | Risks                               | Verification                               |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------ |
| Overlay            | apps/web/features/retail-packages/RetailPackageDialog.tsx, packages/ui/src/Overlay.tsx and Overlay.module.css                                 | Retail and Shared UI | Extend existing size or introduce a modal                        | Add one Retail size and reuse native Overlay                                                                      | Same modal, focus and dismissal semantics                            | Mobile sizing and focus             | Browser                                    |
| Controls           | packages/ui/src/Controls, SearchInput.tsx, Pager.tsx, StatusBadge and Toast                                                                   | Shared UI            | Shared controls or prototype primitives                          | Shared Button, Checkbox, SearchInput, TextInput and Pager with scoped layout                                      | Canonical tokens and keyboard support                                | Different control dimensions        | Browser and token policy                   |
| Customer search    | apps/web/features/customers/CustomerPicker.tsx and useCustomerPickerRead.ts                                                                   | Customer frontend    | Real bounded picker or preload customers                         | Mount the existing picker per active row or bulk editor                                                           | Existing ACTIVE filter, cancellation, workspace session and debounce | Dialog portal/focus                 | Browser                                    |
| Assignment         | apps/web/features/retail-packages/api.ts, errors.ts, shipment-assignment-policy.ts; apps/api/src/shipment/presentation/shipment.controller.ts | Shipment             | Reuse SDK or duplicate single editor/controller                  | Sequential batches of up to 100 through shipmentApi, classify response and reconcile only ambiguous/conflict rows | Strict expected-null snapshot, no automatic reassignment or retry    | Partial commits and late outcomes   | Batch tests and PostgreSQL authority suite |
| Layout and fixture | apps/web/styles/tokens.css, apps/web/test/fixtures/retail-entry.tsx, scripts/retail-browser-checks.mjs                                        | Retail               | Copy Tailwind and global context or use feature-only CSS/modules | Semantic CSS Modules, one feature draft and isolated browser harness                                              | Avoid shared policy and production mocks                             | Reference parity and test discovery | Browser and build                          |
| Shipping preview   | apps/api/src/shipment/application/shipment-read.port.ts and generated SDK                                                                     | Shipment             | Read all pages or await a scoped projection                      | Use resolved selected IDs and source-provided eligible counts in fixture, bounded previews on demand              | Exact identities and counts stay authoritative                       | Stale reads and filtered totals     | Pure and browser                           |

## Domain boundaries and integration gaps

Shipment remains the aggregate root for linkage. Customer owns ACTIVE
eligibility. Resolve unassigned sends the existing command with a target
Customer UUID, up to 100 distinct Shipment UUIDs, expected linkage null and
confirmation false. Existing owner/Customer/Shipment locks protect each batch.
Batches are separate transactions. Responses are validated by the existing SDK
adapter. Reconcile an ambiguous or stale response with bounded owner-scoped GETs.
Observed target, confirmed commit, rejection and unknown write outcome remain
distinct. Unknown IDs remain guarded for the session. Stop further batches
on access loss and fence reads and settlements by session. The sharing draft
is ephemeral presentation state, with no server aggregate or new persistence.

| Required capability                | Existing contract                                   | Reuse or gap                            | Minimal required owner                | Disposition                                                                                                                         |
| ---------------------------------- | --------------------------------------------------- | --------------------------------------- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Resolve selected IDs               | Exact Shipment GET per UUID and paginated list      | Batch selection authority absent        | Shipment read side                    | PLAN ISSUE. Fixture resolution only, production action disabled                                                                     |
| Owner grouping and eligible counts | No authoritative Customer share grouping projection | Gap                                     | Shipment read side                    | Fixture counts. No walking list pages or free-text identity query                                                                   |
| Bounded preview                    | Shipment list text query and Shipment detail        | Exact Customer and scope preview absent | Shipment read side                    | On-demand fixture provider                                                                                                          |
| Match active links                 | No share inventory                                  | Gap                                     | Future Shipment Sharing server        | Fixture metadata and prediction only                                                                                                |
| Issue/reuse and custody            | No server sharing service                           | Gap                                     | Future Shipment Sharing server        | No production issue, link tokens or delivery                                                                                        |
| Public tracking and management     | No sharing route/authorized projection              | Gap                                     | Future Shipment Sharing server and UI | Keep unavailable. Future server enforces owner, live Customer linkage, fixed/dynamic scope, field projection, expiry and revocation |

Future issuance must revalidate matches, generate server-held random tokens
and provide a safe retrieval policy for reused URLs. Hash-only storage cannot
recover plaintext. Enabling public access or changing schema requires separate
authorized design. Reuse no fake persistence, timers or destinations from ZIP.

## Test-first plan and alternatives

1. Run RED for draft math/routing, reuse/date, and partial/ambiguous Assignment.
2. Implement feature logic and modal using shared controls. Keep all reference
   transitions within the same native dialog. Mount only authorized test data
   in the browser fixture. No fake endpoint in production.
3. Verify state changes, scope math, same-name identity, search/paging,
   reference screenshots, keyboard, reflow and zoom using Chromium. Use the
   existing Docker and restricted-role PostgreSQL verification for Assignment.
4. Run frozen install, lint policy, docs, preflight, contracts and quality.
   Record provenance, scope and independent review disposition in the task/PR.

Copying the prototype would introduce duplicate primitives and client-issued
links. Adding a public-share backend now would expand the agreed feature
boundary and requires a separate ownership and token custody design.
