# NEXORA-084 · Table platform feasibility

Task ID: NEXORA-084
Classification: SPIKE
Plan revision: rev-2026-12-08-table-platform-wp0-v1
Reviewed baseline: d4166d04cd1231493f0811f3fd62c7108876ece1

## Question and scope

WP0 evaluates whether TanStack v9 is a better starting point than v8 for a
controlled, server-paginated Retail-shaped Web table. The experiment compares
v8.21.3 and v9.3.1 using the same native renderer and an engine-free visual and
bundle baseline. The production Next stack and production feature points of
entry remain separate. The only persistent changes are governance, decision and
testing documents plus a test-only runnable fixture. Dependencies and build
outputs are installed under ignored `artifacts/table-spike/`. No API, SDK,
Workspace, application route, product CSS, real data, CI workflow or production
dependency change is part of WP0.

## Read-only inventory and inputs

The master was read from the supplied Markdown, SHA-256
`f0406d4cc81b9fce7d5410b410d21d3aa6f252b1579c178eed621313c7d83768`.
The supplied ZIP matches
`66d374cbf1914f11dd970d6cd28602e73dd5279aa0d2b3a159f51b585efbcf5f`.
The two conversation images show a wide Retail table with pinned identity and
a seven-column Nexora Customer view. Image fingerprints listed in the master
are supplied provenance. The original WebP bytes were unavailable to hash in
this workspace.

Read root/Web AGENTS, applied Next App Router server/client guidance, routed
AI docs README, PROJECT_CONTEXT, PROJECT_RULES, TASK_WORKFLOW,
IMPLEMENTATION_WORKFLOW, DOCUMENT_ROUTER, ADR-009/012, the pre-implementation
template and both repository review skills. Read the relevant owner sections in
frontend, design-system, reusable-components, api-contract, customers,
shipments and testing. Inspected the NEXORA-083 closure and HEAD diff, current
Web/UI toolchain manifests, production controller and presentation symbols
listed below, existing test fixtures and CDP orchestration.

- `apps/web/features/customers/` ownership inspected via `CustomerListPage.tsx`,
  `CustomerTable.tsx`, `columns.ts`, `CustomerFilters.tsx`, `CustomerStatsBar.tsx`,
  `CustomerPagination.tsx`, `query.ts`, `useCustomerRead.ts`, `read-state.ts`,
  `list-statistics.ts`, `useCustomerMutation.ts`, `mutation-policy.ts`,
  `power-flight.ts`, `response.ts`, `api.ts` and `pagination.ts`. The table's
  measured selection/identity offsets, seven-track skeleton and native detail
  link remain owned by the feature. URL/read, scope/epoch and writes are outside
  the spike. Customer adapter sorts by createdAt and id descending.
- `apps/web/features/retail-packages/` inspected `RetailPackageListPage.tsx`,
  `RetailPackageTable.tsx`, `RetailColumnPicker.tsx`, `columns.ts`, `query.ts`,
  `useRetailQuery.ts`, `useShipmentRead.ts`, `useShipmentCustomerAssignment.ts`
  and `shipment-assignment-policy.ts`. `RETAIL_PACKAGE_COLUMNS` has 20 data
  columns and utility index. Required tracking and all/basic/default are
  feature policy. Cards belong to Retail. Shipment read keys include epoch.
- `packages/ui/src/Controls.tsx` and `index.tsx` expose the native checkbox,
  including native input ref/events. `apps/web/components/list/` owns common
  deck, toolbar, footer, refresh/skeleton and table presentation.
  `scripts/build-retail-fixture.mjs`, `retail-browser-checks.mjs`,
  `retail-table-checks.mjs`, `workspace-geometry-checks.mjs`,
  `browser-startup-diagnostics.mjs` and `browser-teardown.mjs` inform browser
  assertions, startup and cleanup. No nightly/test-route work is proposed.
- ZIP `CustomerListView.tsx` and `RetailPackagesView.tsx` use client arrays,
  slices and selection sets. `common/CustomCheckbox.tsx` writes the DOM
  indeterminate property. `utils/tableFormatters.ts` `analyzeSelectionScope`
  assumes the full selection universe. `BulkCustomerAssignmentModal.tsx`,
  `BulkShipmentShareDialog.tsx` and `SharingContext.tsx` use local prototype
  state/results. They provide reference interactions only.

## Reuse audit and ownership

| Component               | Existing implementations                                                                             | Domain owner                                               | Reuse alternatives                                           | Selected approach                                                                                                                          | Rationale                                                            | Risks                                                     | Verification                                                                            |
| ----------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Native mixed selection  | `packages/ui/src/Controls.tsx` Checkbox                                                              | UI primitive; feature owns eligible IDs                    | Native input ref / copy ZIP / Base UI                        | Copy exact primitive and token bytes into ignored Next build; set DOM indeterminate with composed ref                                      | Shared native semantics and testable hydration                       | Mixed must clear after all/none and remount               | Tab/Space, native properties, eligible state and real click                             |
| Registry and presets    | `apps/web/features/retail-packages/columns.ts`                                                       | Retail policy                                              | Reuse registry / clone ZIP                                   | Extract exact literal registry at fixture setup and keep its preset metadata; add fixture selection track                                  | Uses actual 20 data columns and design widths                        | Required track and pinned order can diverge               | Assert exact order/width on colgroup, header, data, skeleton; assert presets            |
| Accepted page/selection | `CustomerListPage.tsx`, `useCustomerRead.ts`, Retail `useShipmentRead.ts`                            | Feature query, actor and accepted DTO remain authoritative | Use production read / ZIP array / controlled fixture         | Synthetic two pages and known total; one controller owns page, filter, acceptance and selection, engine maps layout and page row mechanics | No production sessions needed or inference of filter membership      | Selection could use row index or be cleared by stale data | Oracles for cross-page/filter/epoch, empty/denied/read retention, false entries         |
| Layout and cards        | `RetailPackageTable.tsx`, shared `ListTable.module.css`                                              | Retail renderer and design system                          | Engine-free / v8 / v9 with same fixture                      | One fixture-only renderer for native table and mobile cards. Test start/end pin projection, CSS offsets, visibility, ordering and resize   | Access same semantics for all candidates                             | RTL vocabulary differs and hidden pinned widths can leak  | Real scrolling and keyboard/pointer resize, desktop and mobile captures                 |
| Browser runner          | `scripts/browser-startup-diagnostics.mjs`, `scripts/browser-teardown.mjs`, Retail/WP0 geometry goals | Testing Operations                                         | New dependency / isolated CDP using existing startup/cleanup | Plain Node/CDP runner imports existing startup and cleanup                                                                                 | Pin execution to installed real Chromium and avoid stack duplication | False PASS with missing cells or silent async failure     | Require nonempty cardinality, numeric assertions, SSR precheck, network/console capture |

## PLAN ISSUEs and assumptions

1. Main advanced from `0376f93` through PR #83. Customer already has seven
   tracks and disabled unavailable capabilities. WP2 plan must account for that
   baseline. WP0 keeps existing production code.
2. Registry has 21 entries including index. The fixture adds selection to
   those 21 tracks and uses 20 data columns.
3. Prototype fully materializes data. Nexora server pages only support
   selected IDs and presence on the accepted page. The spike reports the
   remainder as other/not displayed. Server sorting, grouping, writes, bulk
   success and allMatching remain future contracts.
4. Latest public npm tag is v9.3.1; highest stable v8 is 8.21.3. Both MIT.
   v9 React peer >=18, v8 React/React DOM >=16.8. Verify installed types and lock
   metadata before conclusions. V9 table state opt-in and start/end differ
   from v8 left/right. No feature-driven data fetch is part of either adapter.

## Reproducible verification design

Test source owner `scripts/fixtures/table-platform-wp0/` includes one isolated
Next fixture, three adapter source variants, one preparation/runner script,
one CDP suite, and package manifest and fixture lock. Setup copies source to
ignored output under the checkout or to one explicitly isolated scratch path,
pins React/DOM 19.3.0, Next 16.3.8 and TS 5.9.3, and runs
`pnpm install --frozen-lockfile` there. The source package uses exact aliases
for v8/v9 and is outside pnpm workspace globs. The runner builds each variant
independently with Next webpack in production mode. Document exact command
and receipt, per-variant route JS transfer/file sizes, improvement/cost, and
cold browser and measured interaction observations with measurement limitations.
Use explicit React StrictMode in the fixture and also exercise the dev build
once per engine for actual effect replay if supported.

Test-first browser suite should reject a mutation such as position-based row
identity or wrong mixed condition, then pass with both adapters. Test real
native checkbox states, Shift-click without range, page selection scope and
stable ID, false entries, mixed→all→none, no eligible rows, unmount/remount,
denied and owner/epoch resets, delay/stale/error masking, loaded vs off-page
count, huge server totals and no duplicate pagination. Require rows and real
positive scroll before measuring sticky. Compare related tracks through
preset/hide/order/resize/loading using native table geometry, pointer and
keyboard. Desktop 1440×900 and mobile 390×844, DPR 1 with same synthetic data,
renderers and viewport for both engines and baseline. Scripted SSR check reads
HTTP HTML before Chromium; hydrated interaction must pass without errors,
warnings or unexpected non-static requests. Record actual timings and both
captured and opened images. No product route/authorization is certified by the
isolated test.

V8 is a fallback only if verified. GO for v9 requires correct type/build/SSR,
controlled state/geometry, and a measured incremental cost judged acceptable
against v8 and the native baseline. Any material scope/method shift gets a
successor immutable plan and recorded digest before corresponding code.

## Compatibility, rollback and documentation

Production contracts, persistence, dependency graph, state owners and UI APIs
are outside this spike. The evidence can be reproduced by running the fixture
again; isolated generated files can be cleaned by the task owner. A future WP1
would require its own SIGNIFICANT plan, exact dependency pin, production
consumer evidence and rollback by removing that integration. Update the new
decision record, frontend architecture and Testing Operations to reflect
verified results and limits. Use existing canonical checks for repository
health and a PR-bound Foundation on the review branch. The fixture receives
its own actual browser run because the canonical pipeline covers production
entry points and has no WP0 harness step.
