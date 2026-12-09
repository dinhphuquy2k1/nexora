# NEXORA-085 - Production Table Platform WP1

Status: VERIFICATION PENDING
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

## Remaining verification and rollback

The PR carries the exact final hosted receipt after CI for the evidence
commit. The task remains active until post-merge closure per task workflow.
RTL, physical touch, screen reader sessions and external owner acceptance
are NOT RUN. The executed Chromium evidence covers keyboard interaction,
native semantics and disabled-control labels. Local preflight did not run
agent behavioral evaluation.

Rollback by restoring the native Customer projection and removing the Web
dependency/lock entries and the two adapter modules. Retain the current
seven-column design, owner-scoped read and write controllers and WP0 evidence.
