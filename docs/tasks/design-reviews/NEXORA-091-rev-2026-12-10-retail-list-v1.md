# NEXORA-091 · Retail list visual migration and selection

Task ID: NEXORA-091
Classification: SIGNIFICANT
Plan revision: rev-2026-12-10-retail-list-v1
Reviewed baseline: d50044687ed01ef65f0849185c6db33f4064ef84
Documentation Impact: REQUIRED

## Scope and references

Branch `feat/retail-list-visual-selection`, one PR into main. PRs #84–#86
provide table-platform feasibility, implementation and cleanup provenance.
The ZIP SHA-256 is
`f56516f4c493fd4b17c81ca6527581b9a4fb216dc625739eeeb9270286411952`.
The two supplied images show the same table at opposite horizontal offsets.
Migrate Retail visual presentation and manual cross-page selection, excluding
bulk, filtered-set selection, share execution, backend/API, Customer surfaces,
detail and assignment overlays, and shared control defaults.

## Canonical reading and inspection

Read AGENTS, AI entry point and routed governance, ADR-008/009/012,
table-platform decision, Frontend, Design System, Reuse, Shipment domain,
Testing and the NEXORA-084/085 provenance. Inspected Retail's page, table, column
catalogue, picker, row/status projection, pagination, query, API, list read and
assignment admission, UI Checkbox/Button styles and tokens. Searched
`rowSelection`, `getRowId`, `state`, `getIsAllPageRowsSelected`,
`index`, `stickyIndex` and existing Retail CDP/SSR owners. The installed
9.3.1 page toggle mutates the supplied row model and preserves off-page keys,
unless an explicit deselect-all option is passed. Head calculations use the
core page because no pagination row-model factory is registered.

The ZIP's RetailPackagesView, CustomCheckbox, ShipmentQuickSharePopover and
demo data/status mapping inform layout only. Its assignment eligibility, share
actions and local all-results pagination are unsuitable for the production
contract.

## Mandatory reuse and design audit

| Component               | Existing implementation                                       | Owner        | Alternatives                                         | Selection                                                                     | Rationale                                 | Risk                                         | Verification                                    |
| ----------------------- | ------------------------------------------------------------- | ------------ | ---------------------------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------- | -------------------------------------------- | ----------------------------------------------- |
| Row model               | Web list table-features registry, Customer table model        | Web/retail   | Direct map, generic renderer, local hook             | Retail adapter over TanStack v9.3.1                                           | Stable IDs and engine-native page actions | Dual projection                              | Same core rows drive table and cards            |
| Selection and admission | List query and RetailPackageListPage accepted-read guard      | Retail page  | Local Set, whole-query reset                         | Single controlled RowSelectionState with scope identity                       | Preserve manual cross-page IDs            | Cross-scope or stale read                    | CDP query, pagination, failures and session     |
| Checkbox                | @nexora/ui Checkbox and native input ref                      | UI/Retail    | Custom shell, global styles                          | Reuse with feature-scoped accent and native mixed property                    | Semantics, refs and standard target       | Accidental mobile detail click               | AX, keyboard, pointer/touch tests               |
| Geometry and picker     | RetailPackageTable/CSS, column config and picker              | Retail       | TanStack visibility/pinning, duplicate system column | Retail catalogue still owns 21 configurable columns; system track is separate | Preserve presets, exact sticky layout     | Track stretch/overlap                        | Genuine DOM at left/right and hidden Actions    |
| Footer                  | RetailPagination and shared Pager                             | Retail/Web   | New toolbar, change Pager API                        | Compose a local summary in current footer                                     | Keep server totals and breakpoints        | Wrapping, wrong total                        | 9 viewport checks and cross-page actions        |
| Tracking and actions    | Existing CopyButton, shared compact Button, CustomerCell      | Retail/UI    | New handlers, copy ZIP                               | Keep handlers, add disabled Share and visible metadata from DTO               | Real actions and no invented data         | Unusable labels or touch                     | Copy success/failure, detail and Customer smoke |
| Browser regression      | retail-browser-checks, retail-table-checks, retail-entry, SSR | Verification | New runner, dedicated live service                   | Extend existing owner and use existing fixture APIs                           | Canonical CDP and hosted runtime          | Synthetic results mistaken for backend proof | Separate measured screenshots and hosted roles  |

## Current → target and deliberate deviations

| Surface        | Current                                           | Target                                                                                                                             |
| -------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Table order    | Index/Eye, tracking, customer, rest               | Fixed 40 px system checkbox, 184 px tracking, configurable Actions with Eye and disabled Share, Customer, existing remainder       |
| Geometry       | Optional index sticky and offset                  | Always pinned selection and tracking; Actions scrolls; all colspans include system track                                           |
| Tracking       | Dotted monospace tracking with Copy and carrier   | Same detail/copy handlers with aligned Copy and real carrier. Account name unavailable in list projection                          |
| Status         | Muted variants and misleading UNKNOWN fallback    | Distinct canonical variants including neutral UNKNOWN                                                                              |
| Rows and cards | Existing table and independent mobile markup      | One projected row source and same selection, muted orange selected surface                                                         |
| Footer         | Server totals and pagination                      | Add whole-scope selected count and clear-all when selected                                                                         |
| Toolbar        | Existing authorized presentation and placeholders | Reuse command deck and supported actions. Reference bulk/share, unlinked filter and filtered-select CTA have no supported contract |

`index` is only an in-memory presentation/preset key. No URL, SDK or
persistent preference consumes it. Rename it to `actions` within the existing
21-column catalogue and update test selectors. Preserve the existing actions
default/basic membership and column count. Keep the mobile card detail and
Customer entry points and stop native checkbox/label events from bubbling into
the card. Desktop-only Share uses an accessible disabled explanation.

## Ownership and data lifecycle

| Data or behavior                       | Authority                                                                                                                  |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Live dataset                           | Existing Shipment API and accepted Retail read                                                                             |
| Scope                                  | Workspace epoch, API object and effective committed stage/search; legacy filters are displayed but absent from API request |
| Row selection                          | Retail list page owns one controlled TanStack ID record                                                                    |
| Rows and current-page selection        | TanStack core row model of the one projected server page; persisted Shipment UUIDs                                         |
| Visibility, widths and sticky behavior | Retail catalogue, picker and CSS                                                                                           |
| Page, size and count                   | Existing URL/server pagination; no engine pagination feature                                                               |
| Existing mutations                     | Existing controllers, permissions and reconciliation                                                                       |

Page/pageSize, viewport and scrolling preserve IDs. Hide pending-search
selection immediately and disable toggles while the draft differs or the
current read is unresolved. A reverted uncommitted draft restores selection.
Committed effective queries, invalid query or authorization, API/epoch changes,
manual refresh and explicit clear discard the whole selection. Ordinary
loading/error does not discard same-scope IDs, while interaction stays locked
until an authorized matching read and ready revision. Background assignment
refresh preserves selection because it is distinct from manual refresh.
Check live epoch and read generation at event admission. No additional
fetch, persistence, copied records, inferred access, or operation on a
selected shipment is introduced.

## Alternatives, contracts and tactical DDD

An independent Set would duplicate engine ownership. Moving visibility, CSS
geometry or API into TanStack would duplicate existing authoritative owners.
Shipment is the existing bounded context and aggregate identity. A read-only
UI selection is ephemeral presentation, requiring no aggregate, value object,
command, port, lock or transaction. Preserve current ownership and authorization,
read generations and mutation reconciliation. No OpenAPI, SDK, schema,
package version or production data migration is required. Off-page IDs never
confer permissions.

## Risks and test-first verification

| Risk                                        | Verification                                                                                                                     |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Scope leaks or off-page loss                | RED/GREEN SSR/engine and CDP cross-page sequence, pageSize, search draft, commits, reload, errors, session, denial and held page |
| Wrong identity                              | Same tracking code paired with different UUIDs; engine key follows UUID independently of position                                |
| Geometry imbalance                          | Colgroup/head/body/skeleton and empty colspan checks plus nine responsive viewports and horizontal offsets                       |
| Selection triggers detail                   | Real keyboard/pointer/touch with native label, card, Existing Eye and Customer behavior                                          |
| Unavailable functionality mistaken for live | Disabled Share, no request or popover, actual badge text, intentional visual deviation report                                    |
| Quality and source provenance               | Frozen install, focused tests, local quality, exact hosted Preflight and Foundation, and independent source review               |

Open actual before/after captures and record geometry, shadows, selected
backgrounds and footer layout at 1440×900, 1366×768, 1280×800, 1024×768,
768×1024, 600×650, 390×844, 375×667 and 390×420. Keep generated media outside
Git. Canonical documentation owners are Frontend/Table Platform, Testing
Operations and the relevant design-system visual contract.

## Plan readiness

Review date 2026-12-10. Task record and PR bind this immutable snapshot.
Scope and verification are ready. Unresolved PLAN ISSUES: NONE.
