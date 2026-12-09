# NEXORA-085 - Production Table Platform WP1 (design v1)

Task ID: NEXORA-085
Classification: SIGNIFICANT
Plan revision: rev-2026-12-09-table-platform-wp1-v1
Reviewed baseline: df2001847b057ff4582cdfdde75d19e6027b2bb5
Documentation Impact: REQUIRED
Target branch: feat/nexora-085-table-platform-wp1

## 1. Goal, exact boundary, and proven baseline

Adopt the WP0 recommended exact `@tanstack/react-table@9.3.1` in the Web workspace, establish one thin, domain-neutral table-mechanics feature configuration under `apps/web/components/list/table/`, and pilot it in the already migrated seven-column Customer table without changing user-visible behavior. NEXORA-083 introduced the seven-column Customer table on main; it is NOT a nine-column migration. PR #84 merged WP0 at df2001847b057ff4582cdfdde75d19e6027b2bb5; its isolated v9 adapter is proven only on synthetic fixture data. The new Web consumer must be verified independently.

In scope: exact dependency and frozen lock, column/row identity projection, tested feature registration, semantic table rendering, visual/geometry contract regression, documentation and verified rollback. Customer selection stays disabled. Do not touch API, SDK, database, Retail, provider integration, customer write/recovery, shipping assignment, or release/deploy.

Not in scope: activating selection, allMatching, grouping, server sorting, column customization interactions, persistence, new backend endpoints, new bulk actions, new global UI themes, React Query, TanStack Virtual, DnD, MUI/PrimeReact/Mantine, or adopting v8 without a new documented issue.

## 2. Repository and documentation audit

Read `AGENTS.md`, `apps/web/AGENTS.md`, `docs/ai/README.md` in its mandatory sequence, `docs/ai/{PROJECT_CONTEXT,PROJECT_RULES,TASK_WORKFLOW,IMPLEMENTATION_WORKFLOW,DOCUMENT_ROUTER}.md`, `docs/decisions/{mandatory-pre-code-design-review,shared-ui-base-ui-foundation,table-platform-feasibility}.md`, `docs/architecture/{frontend,design-system,reusable-components,api-contract}.md`, `docs/domains/{customers,shipments}.md`, `docs/operations/testing.md`, and both repository review skills. Read current customer/retail source and existing contract tests. Read Next guidance from the installed version before editing Web code in a real checkout. Consult actual `scripts/fixtures/table-platform-wp0/engines/v9.ts` and fixture evidence; do not copy fixtures as production.

Baseline inventory: Customer `columns.ts` has seven keys selection/customer/contact/packages/addresses/status/actions, exact width registry and flexible customer/contact tracks. `CustomerTable.tsx` renders native semantic table, 5 skeleton rows, disabled checkbox and share actions, sticky selection+customer, and measured `--_customer-selection-width` via ResizeObserver. `CustomerListPage.tsx` owns URL parsing, accepted reads, owner/scope/stale/denied handling and Power recovery. Retail has 20 data columns, presets, sticky index/tracking and cards, but is intentionally out of WP1.

## 3. Eight-field reuse and ownership audit

| Component                | Existing implementations                                                                                                        | Domain owner                      | Reuse alternatives                          | Selected approach                                                        | Rationale                                                                           | Risks                                         | Verification                                 |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- | --------------------------------------------- | -------------------------------------------- |
| Table engine             | WP0 `scripts/fixtures/table-platform-wp0/engines/v9.ts`; no production engine                                                   | Web Tier B mechanics              | Reuse v9 API / new engine / native-only     | Exact v9 dependency, small feature configuration                         | Roadmap includes selection/ordering/sizing/pinning/grouping; no second UI ecosystem | Hook/TS API, bundle, SSR                      | Real Consumer typecheck/build/SSR/CDP/bundle |
| Customer column registry | `apps/web/features/customers/columns.ts`                                                                                        | Customer presentation             | Rewrite renderer / retain existing registry | Retain keys/labels/width/flexible and generate typed `ColumnDef` from it | No visual / accessibility changes                                                   | Header/skeleton mismatch                      | Existing 7-track tests + geometry            |
| Customer rendering       | `apps/web/features/customers/CustomerTable.tsx`                                                                                 | Customer feature                  | Generic DataTable / retain native           | Render TanStack logical leaf order and rows in same markup               | Minimal reversible integration                                                      | CSS sticky, ref, SSR, row action              | Customer SSR/native table/browser suite      |
| Read/query/controller    | `CustomerListPage.tsx`, `useCustomerRead.ts`, `query.ts`                                                                        | Customer feature                  | Move to table / preserve                    | Preserve unchanged                                                       | Avoid duplicate state, stale mutations, authorization changes                       | Render non-accepted rows                      | Existing read/race/Power tests               |
| Shared UI and CSS        | `@nexora/ui/Checkbox`; `ListTable.module.css`; Customer CSS                                                                     | UI primitive and feature geometry | Base UI migration / new UI kit / keep       | Keep native UI and sizing untouched                                      | ADR-012 and visual fidelity                                                         | Non-interactive checkbox accidentally enabled | UI/shared control checks                     |
| Web test harness         | `apps/web/test/customer-table.test.mjs`, `scripts/customer-browser-checks.mjs`, `scripts/customer-list-presentation-checks.mjs` | Web testing                       | New framework / extend current              | Extend current suites; add focused adapter contract test                 | Existing CI/CDP/evidence is authority                                               | False PASS if counts zero                     | Nonempty assertions, real page and JS bytes  |

## 4. Production integration contract

A. Shared technical file: `apps/web/components/list/table/table-features.ts`. Export the exact v9 `tableFeatures` bundle for visibility/ordering/logical pinning/sizing/resizing/row-selection/pagination. This file imports TanStack only and NO customer, shipment, API or UI visual code. Provide no custom generic DataTable or second selection store. New features are registered only when concrete consumers and tests require them; optional features may be trimmed during review if they cause dead-code or bundle cost.

B. Customer feature file: `apps/web/features/customers/customer-table-model.ts` (new) owns typed `ColumnDef` mapping for the seven existing keys. Expose a stable column definition from `customerColumns`, explicit `getRowId = customer.id`, and a stable visible leaf projection (pinned start, center, pinned end) without inventing customer DTO transformations. Keep `selection`/customer pinned on start if needed for the current DOM order; no client-side sorting/grouping. Keep the existing column metadata authoritative, especially flexible tracks.

C. `CustomerTable.tsx` uses v9 `useTable` with accepted `rows` prop, `manualPagination: true`, `enableRowSelection: false`, `enableSubRowSelection: false`, `enableRowRangeSelection: false`. Do not invent server totals; if a correct `rowCount` is unavailable in this component, omit it and do not implement pager mechanics in WP1. The existing feature controller remains the sole pager/query source. Render `table.getRowModel().rows` using `row.original`, stable row.id and leaf columns for colgroup/header/body/skeleton without changing human-visible content. Keep native `<table>` and existing CSS. Since selection remains disabled, no controlled selection UI or bulk state is added. Do not add an independently owned `useState` for page/filter/sort/selection.

D. Preserve: disabled checkbox with explanatory label, 7-track order and widths, customer name/code single native link, contact text, placeholder dashes for unsupported counts, StatusBadge, all actions and click exclusion; five skeleton rows, empty colspan 7, ResizeObserver sticky offset, aria/keyboard, scroll region, stale/error/denied/Power reconciliation and no fake success. Do not introduce a second scrollbar fix from fixture.

E. Dependency: edit `apps/web/package.json` and root `pnpm-lock.yaml` via a real pnpm install in a canonical runtime where available. Exact `9.3.1`, no workspace dependency changes elsewhere. If exact lock cannot be generated/verified, treat as blocker, do not claim frozen install PASS.

## 5. File ownership and test-first sequence

Allowed NEW: `apps/web/components/list/table/table-features.ts`, `apps/web/features/customers/customer-table-model.ts`, targeted `apps/web/test/*table*.test.mjs` if necessary, `docs/tasks/active/NEXORA-085-table-platform-wp1.md`, this immutable design snapshot.

Allowed EDIT: `apps/web/package.json`, `pnpm-lock.yaml`, `apps/web/features/customers/CustomerTable.tsx`, `apps/web/features/customers/columns.ts` only if unavoidable, existing Customer table tests, `docs/architecture/{frontend,reusable-components}.md`, `docs/operations/testing.md`, `docs/decisions/table-platform-feasibility.md`, task evidence. `docs/tasks/active/NEXORA-084-table-platform-wp0.md` closes to `docs/tasks/completed/` in this next task PR as required by task workflow. Any other path is a PLAN ISSUE and requires review/plan revision BEFORE edit.

First run characterization tests and inspect screenshots in existing baseline. Then write a focused RED test for the customer v9 column projection and a regression preventing any checkbox activation, implement smallest change, run targeted tests, typecheck, quality, and authenticated production Customer CDP. No test passes merely because source regex matches; require actual runtime/browser evidence for geometry and behavior.

## 6. Invariants and risks

- Web cannot import API, database, Prisma or business Domain. No new HTTP routes, auth bypass, provider coupling or mutable server writes.
- The table receives accepted read rows; it does not fetch, cache, filter, paginate or compute server totals.
- Normal Customer page navigation, search/filters, owner epoch, auth denied handling, stale read and unknown mutation recovery stay in feature controllers.
- TanStack integration must preserve first render/SSR and React StrictMode behavior, keyboard links/actions, scroll/sticky geometry, row identity, and exact markup contract. No true data should be replaced by ZIP mocks.
- No new global CSS, font changes or semantic-token overrides. Avoid a generic wrapper with many props and duplicate state.
- Browser acceptance across existing Customer viewports; test scrollbar gutter loaded/skeleton, wide and narrow viewport, hover/focus, overflow and sticky absolute boundaries.
- Measure actual Customer production route JS transfer/decoded size against existing baseline using same environment; state limitations of fixture comparison.

## 7. Verification and rollback

Required: `pnpm install --frozen-lockfile`, `pnpm --filter @nexora/web typecheck`, `node --test apps/web/test/customer-table.test.mjs`, relevant shared/Customer Web suite, `pnpm quality`, `pnpm docs:check`, `pnpm preflight:check`, `pnpm contracts:check`, existing authenticated Customer browser acceptance and real screenshot review. Confirm dependency lock/store; CI Foundation evidence must bind exact HEAD/test checkout and distinguish PASS/FAIL/NOT RUN. Run independent review per repo skill; do not report it if absent. For this UI-only task API/schema/SDK impacts NONE but documentation impact REQUIRED.

Rollback: remove Web v9 dependency and lock entries, delete two engine integration modules, restore pre-WP1 `CustomerTable.tsx`, retain the feature controller and seven-column reference. Never reset any data volumes. No merge or deploy without owner direction.

## 8. PLAN ISSUE and go/no-go

GO to implementation only when pre-code audit is recorded and actual baseline verified. If exact v9 TypeScript API, table geometry, SSR or frozen lock fails, keep work unmerged, record the concrete failure and update the plan. No silent fallback to v8 or re-scope to Customer selection/bulk. A material change updates the plan snapshot/digest first.
