# NEXORA-084 · Table platform feasibility

Status: COMPLETED
Capability: IMPLEMENTED
Verification: VERIFIED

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


| Claim                                      | Evidence                                                                                                                                                                                                                                                                                                                                                            | Date       | Result |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| WP0 merge closure                          | PR #84 merged at df2001847b057ff4582cdfdde75d19e6027b2bb5; tested head 2e9d11a, same source tree                                                                                                                                                                                                                                                                    | 2026-12-09 | PASS   |
| Actual baseline and supplied ZIP confirmed | Remote main and merged PR #83 resolve to d4166d0. The local SHA-256 of the ZIP matches the contract.                                                                                                                                                                                                                                                                | 2026-12-08 | PASS   |
| Pre-code plan recorded                     | Local preflight passed for initial and v2 immutable plans. Commits 8d35357 and 022b697 precede their fixture edits.                                                                                                                                                                                                                                                 | 2026-12-08 | PASS   |
| Expected SSR RED                           | The fixture browser entry on the placeholder route failed its native server-rendered table assertion.                                                                                                                                                                                                                                                               | 2026-12-08 | FAIL   |
| Initial v9 type compilation                | TypeScript rejected a Record<string, boolean> as v9 RowSelectionState. The fixture now normalizes to true entries and accepts v8 updater input at its boundary.                                                                                                                                                                                                     | 2026-12-08 | FAIL   |
| Initial runtime oracles                    | The first sticky test measured the moving header tr rather than actual th cells. A separate mobile assertion compared document width including classic scrollbar space. The corrected assertions use sticky th positions and the document's usable width.                                                                                                           | 2026-12-08 | FAIL   |
| Initial loaded-to-skeleton geometry        | Independent screenshot review measured a 15px right-edge drift in all three variants when the vertical scrollbar disappeared. Revision v2 recorded the common fixture correction before editing CSS.                                                                                                                                                                | 2026-12-08 | FAIL   |
| Fixture compiler and Chromium matrix       | `node scripts/fixtures/table-platform-wp0/run.mjs` on clean `fabe9053c8fe238da77eceb6d7c4bc3b6b49d127` passed frozen fixture install, all three typechecks, Next webpack builds, SSR and production Chromium. Dev StrictMode replay passed on v8 and v9.                                                                                                            | 2026-12-08 | PASS   |
| Exact geometry and controlled state        | Current-page selection preserves UUIDs from other pages; shallow server scope, eligibility, mixed/Shift input, stale/error/denial and owner reset passed. SSR/colgroup/native table timing and the same horizontal boundaries through a real loading transition passed. Actual scroll was 420px horizontal and 125px vertical. Cards fit inside the 390px viewport. | 2026-12-08 | PASS   |
| Matched visual and JS evidence             | Desktop 1440×900 and mobile 390×844, DPR 1, synthetic two-page fixture. Opened native, v8 and v9 loaded images and v9 pinned, loading and mobile states. Four PNGs per variant and typed manifests were retained in ignored output. Comparison JSON SHA-256 `f3fe1251c4831a50777b71fc081f9f0e10a17349e250335fae5df90479e82a1c`.                                     | 2026-12-08 | PASS   |
| Local repository gates                     | `pnpm install --frozen-lockfile`, Shared build, UI/Web typecheck and `pnpm quality` passed. The quality run executed its root script suite and used Turbo cache for eligible package tasks. Production entry points remain separately covered by Foundation.                                                                                                        | 2026-12-08 | PASS   |

### Measured results

| Variant | Decoded route JS | Transfer bytes | webpack build |
| ------- | ---------------: | -------------: | ------------: |
| native  |        458,493 B |      137,904 B |        36.2 s |
| v8      |        508,099 B |      150,734 B |        33.8 s |
| v9      |        516,950 B |      153,849 B |        36.0 s |

The tested source tree is `ece10a22a88110b6fe756726617fd0701143f8f3`.
Production build IDs are `u5yU6vzKu_wiGqGwlyU2a` (native),
`U2rLUhowrX7RDZupvT93t` (v8) and `SaJ4_PSUdT8h3fS2yC6eo` (v9).
Build and interaction figures are individual observations. Browser
resource bytes include the common Next/React runtime. Page rendering and
columns are identical for the selected synthetic comparison, including
pinned end after the v2 fixed-scroll-track change.

### Decision and review

GO recommendation for a separately reviewed WP1 using v9.3.1. The measured
increment over v8 is +3,115 transferred bytes and +8,851 decoded bytes. Native controls and feature-owned
server state remain authoritative. The next plan must evaluate production
bundle budget, native browser and accessibility behavior, and stable layout
policy in the first consumer. v8.21.3 is the executable fallback.

Independent review found no remaining P1/P2 in the adapter comparison.
The classical scrollbar observation led to revision v2. The follow-up
compares identical horizontal boundaries across loaded and loading states.
The runner now clears stale combined evidence before a new run and records
source identity in its final manifests.

### Remaining verification

The task PR records the exact hosted checkout, Foundation outcome and
artifact links. WP0 uses synthetic accepted pages. Production integration
and future allMatching, bulk, sorting and grouping remain separate work.
