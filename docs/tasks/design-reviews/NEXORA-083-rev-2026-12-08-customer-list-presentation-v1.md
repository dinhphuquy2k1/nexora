# NEXORA-083 · Customer List reference presentation

## 1. Task metadata

Task ID: NEXORA-083
Classification: SIGNIFICANT
Plan revision: rev-2026-12-08-customer-list-presentation-v1
Reviewed baseline: 0376f93b3c4e65bd0c799044f24469d12b6a01ca
Documentation Impact: REQUIRED.

## 2. Scope and design delta

Migrate the production `/customers` list from nine individual columns to the seven-column grouping in the owner's target image and `src/components/customers/CustomerListView.tsx` in the supplied reference ZIP (SHA-256 `66d374cbf1914f11dd970d6cd28602e73dd5279aa0d2b3a159f51b585efbcf5f`). The supplied target image owns the photographed state. The ZIP illustrates additional states. Retain the AppShell and its standard wide gutters, native scrolling table, existing Customer admission, data and writes, Create/Edit/Detail, and Foundation orchestration.

## 3. Canonical owners

Frontend Architecture owns the list structure and capability mapping. Design System owns shared presentation and the Customer geometry exception. Testing Operations owns the runtime fixtures and checks. API Contract and Customer domain docs own the list fields and semantics.

## 4. Read-only inspection

Verified remote main and the clean baseline after PR #82 merged. Read AGENTS/AI workflow, Customer and protocol owners, current shared list and UI primitives, and the installed Next 16.3.8 Link guide. Compared both images and ZIP `CustomerListView.tsx`, `src/index.css`, `index.html`, `App.tsx`, customer fixture data, table formatting, checkbox, select and SharingContext. Searches in `apps/web/features/customers`, `apps/web/components/list`, `packages/ui/src`, `apps/web/test`, `scripts` and `docs` included `customerColumns`, `colSpan`, `cells.length`, `data-column=detail`, `data-column=code`, `customerTableMinWidth`, `CustomerSummary`, `CustomerStatsBar`, `CustomerFilters` and `verifyCustomerListPresentation`. Current list DTO contains neither count. The prototype has local selection, preferences, timers, sharing and current-array filtering. Production controller already owns URL commit/draft, statistics, reads, write settlement and admission.

## 5. Reuse audit

| Component                              | Existing implementations                                                                                                                                                     | Domain owner                                     | Reuse alternatives                                      | Selected approach                                                                                                                                                                                      | Rationale                                                                  | Risks                                                                             | Verification                                                                                                               |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Command deck, tabs, toolbar            | `CustomerListPage.tsx`, `CustomerFilters.tsx`, `CustomerStatsBar.tsx` and shared `ListCommandDeck`, `ListToolbar`, `RefreshButton`, `SearchInput`, `TabBar`, `TabCountBadge` | Customer presentation and shared list primitives | Retain existing composition or import reference cards   | Reuse shared composition, add disabled actions with descriptions, align labels and use reference-family Customer tab icons                                                                             | Compatible system sizes, clear access to valid actions                     | Narrow wrap, disabled explanations, inaccurate search text                        | SSR, actual keyboard/width and existing refresh/statistics tests                                                           |
| Table and cells                        | `CustomerTable.tsx`, `columns.ts`, `customers.module.css`, shared `ListTable.module.css`, `Checkbox`, `Button`, `StatusBadge`, Next Link                                     | Customer owns content and column layout          | Reference auto layout, feature registry or generic grid | One seven-column native fixed-layout registry, stable keys, fixed select/count/status/actions with two flexible identity/contact tracks and 944px minimum                                              | Approximate photographed proportions at 1400px and contain narrow overflow | Scroll, long text, displaced actions, stale placeholders and false PASS           | Loaded and skeleton registry/geometry, real horizontal/vertical scroll, opaque hover surfaces, nonempty fixture assertions |
| Row interactions and truthful unknowns | Customer reducers/read/mutation owners, `CustomerBadge`, shared Checkbox and Button                                                                                          | Customer feature and backend                     | Mock prototype or compose current real actions          | Native name/code Link, preserve existing optional ambient row selection and Edit/Power guards, mark control cells inert for row navigation, show disabled sharing/select and accessible unknown counts | Avoid mock capabilities and preserve keyboard/new-tab/ownership            | Duplicate writes, clickable disabled row, false counts, inaccessible descriptions | SSR and genuine Browser flow, synthetic GET-only negative reads, regression suites and guard review                        |
| Pagination and async states            | `CustomerPagination.tsx`, `pagination.ts`, `ListPaginationFooter`, shared `Pager`, `Select`, `EmptyState`, `useCustomerRead.ts`, `read-state.ts`                             | Customer runtime and UI primitives               | Preserve or reproduce prototype slice                   | Preserve current components and keep footer outside scroll region, apply same columns to skeleton and empty span                                                                                       | Server statistics, URL history and reconciliation remain authoritative     | Real data vs loading geometry, stale denial controls                              | Browser tooltip-free states, pagination semantics and large totals, SSR/model tests                                        |

## 6. Reference and capability mapping

| Reference region                   | Implementation                                                                                                                                          | Intentional difference                                                                                                                                     |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Navy icon, title, share/export/add | Shared Command Deck and Buttons with controls in that order                                                                                             | Existing title typography and gutters. Share and export are disabled with descriptive text. Add uses the existing drawer and guards.                       |
| Three status tabs                  | Shared line TabBar with server counts and canonical status labels                                                                                       | All-tab label becomes “Tất cả khách hàng”. Design System type and keyboard behavior apply.                                                                 |
| Search, Hiển thị, Refresh          | Shared SearchInput, disabled “Hiển thị” with line-tabs description and existing RefreshButton                                                           | q supports code, name and phone. Email is outside current search. Existing filter feedback remains, with no display preference.                            |
| Select, identity, contact          | Disabled shared Checkbox, native name/code Link, phone/email grouped                                                                                    | No bulk operation. Contact is copyable and missing email is an em dash. Long lines truncate visually while keeping full text.                              |
| Packages and addresses             | Neutral icon and dash with screen-reader descriptions                                                                                                   | Neither count is provided on this route. No detail fan-out or shipment aggregate.                                                                          |
| Status and row actions             | Existing API label and status tone, disabled Share, real Edit and Power                                                                                 | Shared 36px control targets, existing mutation and reconciliation locks.                                                                                   |
| Table geometry                     | Fixed narrow columns, balanced flexible content tracks, 10px vertical and shared horizontal row gutters, sticky checkbox/customer using measured offset | Widths are measured at equivalent viewport/fixture, not copied from prototype auto layout. Detail date remains in the domain and is absent from this list. |
| Footer                             | Existing shared footer, Select and bounded Pager                                                                                                        | Page size defaults to 20 with 5/10/20/50/100 choices. Matched capture uses page size 10.                                                                   |

## 7. Domain and contracts

This presentation keeps established Customer ownership, aggregate boundaries, commands, ports and persistence. Verified workspace identity continues at the server boundary. Generated SDK and Workspace cancellation/session expiry, Customer query and statistics scope, mutation guards, and GET-only reconciliation remain in place. No additional capability, preference, role, contract or dependency.

## 8. Security and concurrency

Stale and denied transitions continue using existing lifecycle. Controls absent from the API remain disabled. Native links carry encoded stable customer IDs. No mutation request, token issuance or database operation is introduced. Synthetic fixtures run only in test orchestration.

## 9. Geometry and accessibility

Use current font, shared sizing, semantic borders and focus indicators. The table viewport owns horizontal and vertical movement, with pagination outside it. Grouped lines and skeletons have matching height pressure. Both sticky columns share the opaque row surface and use measured first-column width. Horizontal sticky checks require measured displacement. Disabled actions use native disabled and programmatic descriptions in the document.

## 10. Verification

1. Capture baseline and reference from disposable fixtures with matched CSS viewport/DPR, page size and matched identity rows. Record source and ZIP digest. Compare candidate by region; the supplied screenshot has a different shell and is authoritative for the photographed state.
2. Adapt SSR and visual assertions before implementation. Require real fixture rows before checking structure and width.
3. Run locked focused Node checks and production Next browser checks, preserving real runtime flows and GET-only presentation phases. Verify disabled controls, link, unknowns, sticky with actual movement, filter/history, loading/error/denial and mutation regression.
4. Capture settled desktop/narrow and representative loading, empty/error and long rows. Use existing Customer browser orchestration and screenshots where available.
5. Run local quality/docs/preflight, canonical Docker verification where available and exact hosted checks on the new PR. Record independent review and honest limitations.

## 11. Readiness and issues

Design review date 2026-12-08. Plan-first applies and this snapshot binds the implementation scope. PLAN ISSUE: none identified at inspection.
