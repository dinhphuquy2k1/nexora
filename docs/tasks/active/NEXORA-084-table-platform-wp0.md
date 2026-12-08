# NEXORA-084 · Table platform feasibility

Status: IN PROGRESS
Capability: PLANNED
Verification: NOT VERIFIED

## Scope

WP0 compares TanStack v8 and v9 in an isolated production-built Next fixture.
The Customer and Retail production controllers, presentation and dependencies
are outside WP0.

## Design Review & Reuse Decision

Task ID: NEXORA-084
Classification: SPIKE
Plan revision: rev-2026-12-08-table-platform-wp0-v2
Reviewed baseline: d4166d04cd1231493f0811f3fd62c7108876ece1
Design Snapshot: docs/tasks/design-reviews/NEXORA-084-rev-2026-12-08-table-platform-wp0-v2.md
Design SHA-256: 42ab4aa855443cf06801bcafa44c114026ffd895f758485cf024a26b97620183

The [immutable plan](../design-reviews/NEXORA-084-rev-2026-12-08-table-platform-wp0-v1.md)
contains the read-only inventory, eight-field reuse audit, PLAN ISSUEs, precise
fixtures, command design, risks and verification matrix. [Revision v2](../design-reviews/NEXORA-084-rev-2026-12-08-table-platform-wp0-v2.md) records the observed classic-scrollbar transition and common fixture fix.

| Component               | Existing implementations                                                                             | Domain owner                                               | Reuse alternatives                                           | Selected approach                                                                                                                          | Rationale                                                            | Risks                                                     | Verification                                                                            |
| ----------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Native mixed selection  | `packages/ui/src/Controls.tsx` Checkbox                                                              | UI primitive; feature owns eligible IDs                    | Native input ref / copy ZIP / Base UI                        | Copy exact primitive and token bytes into ignored Next build; set DOM indeterminate with composed ref                                      | Shared native semantics and testable hydration                       | Mixed must clear after all/none and remount               | Tab/Space, native properties, eligible state and real click                             |
| Registry and presets    | `apps/web/features/retail-packages/columns.ts`                                                       | Retail policy                                              | Reuse registry / clone ZIP                                   | Extract exact literal registry at fixture setup and keep its preset metadata; add fixture selection track                                  | Uses actual 20 data columns and design widths                        | Required track and pinned order can diverge               | Assert exact order/width on colgroup, header, data, skeleton; assert presets            |
| Accepted page/selection | `CustomerListPage.tsx`, `useCustomerRead.ts`, Retail `useShipmentRead.ts`                            | Feature query, actor and accepted DTO remain authoritative | Use production read / ZIP array / controlled fixture         | Synthetic two pages and known total; one controller owns page, filter, acceptance and selection, engine maps layout and page row mechanics | No production sessions needed or inference of filter membership      | Selection could use row index or be cleared by stale data | Oracles for cross-page/filter/epoch, empty/denied/read retention, false entries         |
| Layout and cards        | `RetailPackageTable.tsx`, shared `ListTable.module.css`                                              | Retail renderer and design system                          | Engine-free / v8 / v9 with same fixture                      | One fixture-only renderer for native table and mobile cards. Test start/end pin projection, CSS offsets, visibility, ordering and resize   | Access same semantics for all candidates                             | RTL vocabulary differs and hidden pinned widths can leak  | Real scrolling and keyboard/pointer resize, desktop and mobile captures                 |
| Browser runner          | `scripts/browser-startup-diagnostics.mjs`, `scripts/browser-teardown.mjs`, Retail/WP0 geometry goals | Testing Operations                                         | New dependency / isolated CDP using existing startup/cleanup | Plain Node/CDP runner imports existing startup and cleanup                                                                                 | Pin execution to installed real Chromium and avoid stack duplication | False PASS with missing cells or silent async failure     | Require nonempty cardinality, numeric assertions, SSR precheck, network/console capture |

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

- Tested compatibility and measured recommendation for a Web table engine.
- Test-only reproduction and evidence boundaries.

### Canonical owners

- docs/architecture/frontend.md
- docs/operations/testing.md
- docs/decisions/table-platform-feasibility.md

### Documentation verification

- pnpm docs:check
- pnpm preflight:check

## Evidence

| Claim                                      | Evidence                                                                                             | Date       | Result |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Actual baseline and supplied ZIP confirmed | Remote main and merged PR #83 resolve to d4166d0. The local SHA-256 of the ZIP matches the contract. | 2026-12-08 | PASS   |
