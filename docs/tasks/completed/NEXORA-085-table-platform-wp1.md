# NEXORA-085 - Production Table Platform WP1

Status: COMPLETED
Capability: IMPLEMENTED
Verification: PARTIALLY VERIFIED

## Scope

Integrate pinned TanStack Table 9.3.1 into the Web workspace with Customer seven-column table as the first production consumer. Zero user-visible changes and zero backend changes. Retail, bulk actions, sorting and grouping remain separate work.

## Design Review & Reuse Decision

Task ID: NEXORA-085
Classification: SIGNIFICANT
Plan revision: rev-2026-12-09-table-platform-wp1-v4
Reviewed baseline: df2001847b057ff4582cdfdde75d19e6027b2bb5
Design Snapshot: docs/tasks/design-reviews/NEXORA-085-rev-2026-12-09-table-platform-wp1-v4.md
Design SHA-256: a4b088fd51d2a49f2a0f5bc33980ce969fb86fc29a6a15be2766f786337ebcb7

The versioned snapshot includes the mandatory eight-field reuse/design audit, exact file owners, state boundaries, alternatives, risk/security/compatibility, rollback and test-first plan. WP0 decision: `docs/decisions/table-platform-feasibility.md`, PR #84 merged at `df2001847b057ff4582cdfdde75d19e6027b2bb5`. No new domain contracts.

The [recovery plan v2](../design-reviews/NEXORA-085-rev-2026-12-09-table-platform-wp1-v2.md) records the independent draft audit, lock regeneration and added test ownership before the recovery code. During the read-only audit the remote advanced to `5b30c68`, which changed whitespace in the v1 snapshot and recorded digest. The recovery restores the [original v1 snapshot](../design-reviews/NEXORA-085-rev-2026-12-09-table-platform-wp1-v1.md) bytes from `7240c85` under the path-specific format exception in v2. Its original digest is `c91ecabd053b2457883ca73e6c11113d20ab5173b88522ad3ef0ed3ec0c31a46`.

The [staff review plan v3](../design-reviews/NEXORA-085-rev-2026-12-09-table-platform-wp1-v3.md) records the six-finding assessment, eight-field reuse audit and conditional production bundle comparison before modifying the adapter. It reviews source `13d51a6d5a750a1708dd8f3e3ee462ff1a572e97` and preserves the v1/v2 snapshots.

The [route-boundary amendment v4](../design-reviews/NEXORA-085-rev-2026-12-09-table-platform-wp1-v4.md) records the verified Customer Detail import edge and the exact presentation files authorized for the fix.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

- Selected Web table engine production dependency and exact version; first Web consumer; unchanged feature-authority boundaries; observed real-consumer verification.

### Canonical owners

- docs/architecture/frontend.md
- docs/architecture/reusable-components.md
- docs/operations/testing.md
- docs/decisions/table-platform-feasibility.md

### Documentation verification

- pnpm docs:check
- pnpm preflight:check

## Mandatory Reuse & Design Audit Matrix

| Component                  | Existing implementations                                        | Domain owner          | Reuse alternatives             | Selected approach                                      | Rationale                                     | Risks                                 | Verification                          |
| -------------------------- | --------------------------------------------------------------- | --------------------- | ------------------------------ | ------------------------------------------------------ | --------------------------------------------- | ------------------------------------- | ------------------------------------- |
| Table engine               | WP0 v9 fixture; no production TanStack engine                   | Web Tier B            | Native-only, v8, v9            | Exact v9 feature registry                              | Growing shared table mechanics                | SSR, bundle, dependency API           | Frozen install, Web build, browser    |
| Customer columns and table | Customer `columns.ts`, `CustomerTable.tsx`, seven native tracks | Customer presentation | Reuse native or replace markup | Keep native renderer; map real columns/UUID to v9      | Preserve tested visual geometry and semantics | Sticky, skeleton, stable IDs          | Existing Customer table and CDP       |
| Query and auth             | `CustomerListPage.tsx`, `useCustomerRead.ts`, mutation policies | Customer feature      | Move logic or preserve         | Preserve current owner; engine sees accepted rows only | Avoid data/security regressions               | Stale or denied reads, unknown writes | Customer state and integration suites |
| Shared controls            | `@nexora/ui` native Checkbox and shared CSS                     | UI package            | Base UI migration or retain    | Retain native disabled checkbox                        | ADR-012, backwards compatibility              | Accidental activation                 | UI control and customer browser tests |

## Domain invariants and Tactical DDD boundaries

WP1 is UI mechanics, not a new business domain or command. Customer aggregate invariants, authenticated actor/owner scoping, URL query and server-provided page order, safe error envelope, persisted status, address constraints and the existing mutation/reconciliation policy remain unchanged. Neither TanStack nor the Web feature registry may import Customer Domain, API infrastructure, Prisma or `@nexora/database`. The feature never infers permissions, owner, page totals or current-read freshness from table selection/state. Backend/domain DDD modelling and persistence migrations are explicitly outside WP1.

## Evidence

The original draft `7240c85` failed hosted fast-static on checkout `c023d814`
with nine formatting violations. The pinned local run reproduced the failure.
The old Customer ResizeObserver VM test failed before its geometry assertion
with `MODULE_NOT_FOUND`. The strengthened v9 model test fails when `getRowId`
is removed and reports index IDs 0–24. The scratch browser also caught a
premature scroll measurement on `30c86ed`. The v2-controlled recovery waits
for a held request and a real overflow before comparing boundaries.

| Claim                              | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                  | Date       | Result |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Read-only baseline and design plan | Main `df2001847b057ff4582cdfdde75d19e6027b2bb5`, PR #84 merged; source and repo docs inspected; original snapshot SHA-256 `c91ecabd053b2457883ca73e6c11113d20ab5173b88522ad3ef0ed3ec0c31a46` recorded before code                                                                                                                                                                                                                         | 2026-12-09 | PASS   |
| Draft hosted format                | [Foundation fast-static](https://github.com/dinhphuquy2k1/nexora/actions/runs/48195416037/job/147933904868) failed on checkout `c023d814c0b9d2be184a2054c6955886b44d99b4`, source `7240c85`.                                                                                                                                                                                                                                              | 2026-12-09 | FAIL   |
| Draft ResizeObserver test          | `node --test apps/web/test/customer-table.test.mjs apps/web/test/list-ui.test.mjs` on `7240c85`: 13 PASS, one MODULE_NOT_FOUND in the isolated VM.                                                                                                                                                                                                                                                                                        | 2026-12-09 | FAIL   |
| Index fallback negative control    | Removing `getRowId` after adding the real-hook regression produced IDs 0–24 and failed the assertion. The mutation was discarded.                                                                                                                                                                                                                                                                                                         | 2026-12-09 | FAIL   |
| Early scroll oracle                | The first scratch candidate run on `30c86ed` measured zero scroll before CSS overflow was ready. The follow-up waits for held GET and at least 160px overflow without relaxing the positive scroll assertions.                                                                                                                                                                                                                            | 2026-12-09 | FAIL   |
| Pinned install and dependency tree | `pnpm install --frozen-lockfile` exited 0 for the original and regenerated locks using Node 24.19.0 and pnpm 10.34.6. Independently regenerated lock matches final bytes. Table 9.3.1 → core 9.3.1 and React Store 0.11.4 → Store 0.11.3.                                                                                                                                                                                                 | 2026-12-09 | PASS   |
| Local compiler and test gates      | Web typecheck and focused suites passed (15/15). `pnpm quality` exited 0 on recovery production source, reported Turbo cache for eligible package tasks. Separate Web test ran 473/473, and `pnpm contracts:check`, `pnpm docs:check` and `pnpm preflight:check` exited 0.                                                                                                                                                                | 2026-12-09 | PASS   |
| Production Customer and dev replay | Next 16.3.8, React 19.3.0, Chromium 156.0.8078.79 at base `df2001847b057ff4582cdfdde75d19e6027b2bb5` and recovery `9f79aabe11ffdf4b86d8c89e79d270ceb986e1ce`. Cold protected route HTML, hydration, matched captures, accepted pages 2→1→2, disabled selection/label, held/stale/denied/retry, 160px horizontal transition and 100px vertical scroll passed. Dev observed two sticky effects, one cleanup and one list GET in each build. | 2026-12-09 | PASS   |
| Independent review                 | Separate review reproduced the original failures, validated restore/lock hashes, ran focused tests (15/15) and reviewed the final CDP test correction on `9f79aab`. No remaining actionable P0–P3.                                                                                                                                                                                                                                        | 2026-12-09 | PASS   |
| PR #85 merged                      | [PR #85](https://github.com/dinhphuquy2k1/nexora/pull/85) merged as `257dacec087ceab315ac620b79e61b41a9d84006`. [Foundation attempt 2](https://github.com/dinhphuquy2k1/nexora/actions/runs/48215946661/attempts/2) and [Preflight](https://github.com/dinhphuquy2k1/nexora/actions/runs/48215946472) passed on the production source.                                                                                                    | 2026-12-09 | PASS   |

GitHub recorded the merge at 07:25:57 UTC. Final source
`ae96bdf35f6da660a3846290afdfd747af03d38e` and tested checkout
`8838d0a5574dd711fc34da973ca7872f4d89e26b` share tree
`09a583d6b1852388d67907bd959abdd3dcb8fc11`.

## Production route measurement

The base and candidate used the actual built `/customers` route with the same
loopback fixture replies, new browser profile, disabled HTTP cache, 1440×900
at DPR 1, and same-origin Next static JS Resource Timing from first ready
table. Both runs used Next production webpack with normal compression.
Transfer includes response overhead. These are one-machine measurements,
including shared runtime JS. Canonical Docker authentication is verified
separately in Foundation.

| Source   | Scripts |   Decoded | Encoded body | Transferred |
| -------- | ------: | --------: | -----------: | ----------: |
| Main     |      13 | 735,615 B |    233,444 B |   237,344 B |
| WP1      |      14 | 792,687 B |    248,899 B |   253,099 B |
| Increase |       1 |  57,072 B |     15,455 B |    15,755 B |

Build IDs: `BSudPW5xn6BrSRR3biKAy` (base) and `pRdWjE_Jru8M5rInqA67R`
(candidate). The production sources are identical between the candidate build
commit `2f68711b6a1743fb867fa795fe267723003443e4` and the browser test source
`9f79aab`; subsequent commits change the test script or documentation.
Browser captures on 2026-12-09 at 00:38:18 UTC (candidate) and 00:38:40 UTC
(base). Receipt SHA-256:
`43d2004279d3a730a0ac1c916baa81d1cf1866e1ded5b0a1da5acb13984489b4`
(candidate) and `605892629b7dff71f2d80039c7469c698255589e20f7bc879e0d2426e989c897`
(base). All eight paired geometry records match. Five states match pixel
for pixel. Remaining pixel differences are in the transient loading and feedback
states. The measured geometry is identical in all eight states. Desktop, scrolled loading and retained-error
pairs were opened during review. Original logs and assets remain ignored.

## Staff review remediation

Decision: **REDUCE FEATURE SET**. The selected source retains v9.3.1. The
registry-only change saves 4,475 B of transferred JS on the actual list with
the full accepted page, UUID identities and native layout still covered.
Customer Detail's preexisting import of the list component caused a separate
bundle leak after the engine was introduced. It now shares the same status
badge through a feature-local leaf. The only date formatter consumer keeps
the same formatting in the Detail component.

| Registered feature in A   | Actual consumer                                                                | Current usage in A                                                                                         | Required in WP1                                           | Decision                                                  |
| ------------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | --------------------------------------------------------- |
| `columnVisibilityFeature` | Customer adapter                                                               | Visible-leaf filtering used by three pinning region methods                                                | Yes, one visible projection                               | Keep and call `getVisibleLeafColumns()` directly          |
| `columnOrderingFeature`   | Table core through optional ordering hook                                      | Default registry order with no controlled order                                                            | No                                                        | Remove; core preserves definitions in order               |
| `columnPinningFeature`    | `useCustomerTable`                                                             | Provides start/center/end visible-leaf methods, with no configured pins; those helpers also use visibility | No, the renderer uses one flat list and native sticky CSS | Remove                                                    |
| `columnSizingFeature`     | Customer column definitions supply sizes; renderer reads `columns.ts` directly | No engine width reads                                                                                      | No                                                        | Remove duplicate engine inputs                            |
| `columnResizingFeature`   | None                                                                           | No resize handlers or state consumers                                                                      | No                                                        | Remove                                                    |
| `rowPaginationFeature`    | Adapter set `manualPagination: true`                                           | Bypassed client pagination, with no page index, size or total provided                                     | No                                                        | Remove; directly use `getCoreRowModel()` on accepted rows |
| `rowSelectionFeature`     | Customer adapter and real hook test                                            | `getCanSelect()` and `getCanSelectSubRows()` are false; native controls are disabled                       | Yes, preserve engine-level eligibility                    | Keep and retain all three explicit false options          |

A single neutral static registry has one real consumer. It supplies v9 row
identity, visible leaf projection and the engine eligibility boundary without
taking over native markup or Customer data/query ownership. A generic
`DataTable` would have no additional consumer or responsibility in WP1.
[Frontend Architecture](../../architecture/frontend.md#nexora-085-table-platform-production-pilot)
records physical geometry, pagination and authorization authority.

### Cold production comparison

One sample per build on the actual `/customers` route with Next.js 16.3.8
production webpack, React 19.3.0, Node 24.19.0, pnpm 10.34.6 and Chromium
156.0.8078.79. Same loopback fixture replies, direct visits, new profiles,
disabled HTTP cache, 1440×900 at DPR 1 and first-ready same-origin
`/_next/static/*.js` Resource Timing. Encoded bytes are compressed body size;
transferred bytes include HTTP response overhead. These totals include
Next/runtime and shared code. The main row reuses the prior executed receipt.

| Build                                       | Sample (UTC, 2026-12-09) | Scripts | Decoded B | Encoded body B | Transferred B |
| ------------------------------------------- | ------------------------ | ------: | --------: | -------------: | ------------: |
| Main                                        | 00:38:40                 |      13 |   735,615 |        233,444 |       237,344 |
| A, seven registered features                | 02:39:22                 |      14 |   792,687 |        248,899 |       253,099 |
| B, registry only                            | 02:44:40                 |      14 |   772,523 |        244,424 |       248,624 |
| B, final code with Detail import correction | 02:45:57                 |      14 |   772,604 |        244,355 |       248,555 |
| Final minus A                               |                          |       0 |   −20,083 |         −4,544 |        −4,544 |
| Final minus Main                            |                          |      +1 |   +36,989 |        +10,911 |       +11,211 |

- Main `df2001847b057ff4582cdfdde75d19e6027b2bb5`, build `BSudPW5xn6BrSRR3biKAy`.
- A `13d51a6d5a750a1708dd8f3e3ee462ff1a572e97`, build `rymLYT-IMKUNZSnwew1FR`, receipt SHA-256 `c6a51cd4ee01d8468c490ee6ca364d94567105e8034637dbf5601d6d404c69ee`.
- B registry only `c77c0df9df931fd734e9a5552302581b5f0407f5`, build `nzD2H9jjpAN22URQRBP62`, receipt SHA-256 `eeb13807ab0bd4f6814892e7c41d250e3970e1d6dafc2b0079fe8a2bc5ac02d2`.
- B final code `96b402beb0105bb9c5ad1472a905221e66181abc`, build `tHSHxyHqLy3QlIfjRu_Cp`, receipt SHA-256 `18149954917df83060f7e181d052bbd6a5dece12be1d05b6f6b06043260030d9`. Canonical browser test passed on B. Eight paired geometry captures matched A, with six pixel-identical screenshots. Two transient loading/feedback images differed.

Webpack emitted A's React adapter/core/feature markers in chunk
`25-1829214d18cc4f7d.js` (58,174 decoded B on disk) and the app-side
registration/projection in `214-e6092615dda1e417.js` (43,941 B). B with the
registry change alone emitted corresponding chunks `836-81b81080de7f1829.js`
(38,318 B) and `214-1cf11ee0df315cd3.js` (43,632 B). In the final partition
they are `956-7f405142222c1977.js` (39,206 B) and the Customer list page
chunk `page-356bdc7070c7538a.js` (28,771 B). These are emitted chunk sizes
containing multiple modules, with v9 core and React Store paths exercised
by the Customer client's `useTable` import. The five removed feature names
disappear from these chunks. A `manualPagination` identifier remains in
v9's own generic core helper, independent of the application binding removed
in B. Whole-route Resource Timing is the cost comparison.

Route client-module records and cold Chromium resource lists confirmed both
A chunks on Customer Detail. The A non-consumer probe ran at the plan-only
checkout `28c0b05` against the identical A build from `13d51a6`. These chunks
were absent from the final Detail module
record and initial requests. Direct Customer Detail measured 249,918 →
231,604 transferred B and rendered the same Customer heading on both builds.
Direct Retail, Workspace home and Login had no sampled engine requests on
either build, with identical route JS totals in A and B. This observation
covers these routes and the initial direct visits. Client-reference manifests
can contain other references for a page. Browser navigation/prefetch at later
points was outside this isolated comparison.

### Retail and immutable evidence triage

**UNDETERMINED, NOT REPRODUCED ON FINAL ATTEMPT** for the prior
`RETAIL_OVERLAY_DIRECT` timeout. On source `13d51a6d5a750a1708dd8f3e3ee462ff1a572e97`,
both attempts used checkout `5578a2123068899126a09897790d1a9669bb1931` and
matching tree `f09e3cbb21a92f81ff772ecd9c1fb64db8160154`. Attempt 2 passed the
presentation checks earlier in the job and later timed out in
`openAssignment` with a ready list and a present but closed dialog at
01:09:40 UTC. Attempt 3 passed the authenticated overlay (01:21:47 UTC) and
real assignment scenarios (01:22:57 UTC). The diff includes no Retail edits
and the sampled cold Retail route downloaded no engine chunk in A or B.
These facts leave the cause open. [Failed release-operations](https://github.com/dinhphuquy2k1/nexora/actions/runs/48198150594/job/147952328920) · [Successful release-operations](https://github.com/dinhphuquy2k1/nexora/actions/runs/48198150594/job/147958355940).

The format exemption names only v1. Raw SHA-256 remains
`c91ecabd053b2457883ca73e6c11113d20ab5173b88522ad3ef0ed3ec0c31a46` (v1)
and `72c474253bdbc770a5feda872bf0ef42a3d73dbfbf58fec1a7808375a076ee01` (v2).
PR #86 owns reassessing the historical snapshots and v1 formatter exception
after #85 merges and retention policy applies. Review and exact final
verification receipts are recorded on [PR #85](https://github.com/dinhphuquy2k1/nexora/pull/85).

## Closure and rollback

PR #86 already existed when #85 merged. This closure is the first
implementation commit in #86 after integrating the merged base. The prior
task identity, v4 binding and recorded outcomes are preserved.

All mandatory WP1 engineering checks passed. RTL, physical touch, external
screen reader and production owner acceptance were outside mandatory
engineering checks and remain NOT RUN. Merging the PR does not attest to a
manual production acceptance. The executed Chromium evidence covers keyboard
interaction, native semantics and disabled-control labels. Verification stays
PARTIALLY VERIFIED to expose the deferred coverage. Local preflight did not
run agent behavioral evaluation.

Rollback by restoring the native Customer projection and removing the Web
dependency/lock entries and the two adapter modules. Retain the current
seven-column design, owner-scoped read and write controllers and WP0 evidence.
