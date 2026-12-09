# NEXORA-085 - Production Table Platform WP1

Status: IN PROGRESS
Capability: PLANNED
Verification: NOT VERIFIED

## Scope

Integrate pinned TanStack Table 9.3.1 into the Web workspace with Customer seven-column table as the first production consumer. Zero user-visible changes and zero backend changes. Retail, bulk actions, sorting and grouping remain separate work.

## Design Review & Reuse Decision

Task ID: NEXORA-085
Classification: SIGNIFICANT
Plan revision: rev-2026-12-09-table-platform-wp1-v2
Reviewed baseline: df2001847b057ff4582cdfdde75d19e6027b2bb5
Design Snapshot: docs/tasks/design-reviews/NEXORA-085-rev-2026-12-09-table-platform-wp1-v2.md
Design SHA-256: 72c474253bdbc770a5feda872bf0ef42a3d73dbfbf58fec1a7808375a076ee01

The versioned snapshot includes the mandatory eight-field reuse/design audit, exact file owners, state boundaries, alternatives, risk/security/compatibility, rollback and test-first plan. WP0 decision: `docs/decisions/table-platform-feasibility.md`, PR #84 merged at `df2001847b057ff4582cdfdde75d19e6027b2bb5`. No new domain contracts.

The [recovery plan v2](../design-reviews/NEXORA-085-rev-2026-12-09-table-platform-wp1-v2.md) records the independent draft audit, lock regeneration and added test ownership before the recovery code. During the read-only audit the remote advanced to `5b30c68`, which changed whitespace in the v1 snapshot and recorded digest. The recovery restores the [original v1 snapshot](../design-reviews/NEXORA-085-rev-2026-12-09-table-platform-wp1-v1.md) bytes from `7240c85` under the path-specific format exception in v2. Its original digest is `c91ecabd053b2457883ca73e6c11113d20ab5173b88522ad3ef0ed3ec0c31a46`.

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

## Evidence

| Claim                              | Evidence                                                                                                                                                                                                          | Date       | Result |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Read-only baseline and design plan | Main `df2001847b057ff4582cdfdde75d19e6027b2bb5`, PR #84 merged; source and repo docs inspected; original snapshot SHA-256 `c91ecabd053b2457883ca73e6c11113d20ab5173b88522ad3ef0ed3ec0c31a46` recorded before code | 2026-12-09 | PASS   |

## Mandatory Reuse & Design Audit Matrix

| Component                  | Existing implementations                                        | Domain owner          | Reuse alternatives             | Selected approach                                      | Rationale                                     | Risks                                 | Verification                          |
| -------------------------- | --------------------------------------------------------------- | --------------------- | ------------------------------ | ------------------------------------------------------ | --------------------------------------------- | ------------------------------------- | ------------------------------------- |
| Table engine               | WP0 v9 fixture; no production TanStack engine                   | Web Tier B            | Native-only, v8, v9            | Exact v9 feature registry                              | Growing shared table mechanics                | SSR, bundle, dependency API           | Frozen install, Web build, browser    |
| Customer columns and table | Customer `columns.ts`, `CustomerTable.tsx`, seven native tracks | Customer presentation | Reuse native or replace markup | Keep native renderer; map real columns/UUID to v9      | Preserve tested visual geometry and semantics | Sticky, skeleton, stable IDs          | Existing Customer table and CDP       |
| Query and auth             | `CustomerListPage.tsx`, `useCustomerRead.ts`, mutation policies | Customer feature      | Move logic or preserve         | Preserve current owner; engine sees accepted rows only | Avoid data/security regressions               | Stale or denied reads, unknown writes | Customer state and integration suites |
| Shared controls            | `@nexora/ui` native Checkbox and shared CSS                     | UI package            | Base UI migration or retain    | Retain native disabled checkbox                        | ADR-012, backwards compatibility              | Accidental activation                 | UI control and customer browser tests |

## Domain invariants and Tactical DDD boundaries

WP1 is UI mechanics, not a new business domain or command. Customer aggregate invariants, authenticated actor/owner scoping, URL query and server-provided page order, safe error envelope, persisted status, address constraints and the existing mutation/reconciliation policy remain unchanged. Neither TanStack nor the Web feature registry may import Customer Domain, API infrastructure, Prisma or `@nexora/database`. The feature never infers permissions, owner, page totals or current-read freshness from table selection/state. Backend/domain DDD modelling and persistence migrations are explicitly outside WP1.

### Verified CI observations before current HEAD

- Commit `7240c8507c264f79a1c5e126f8bd10dc50579b32`: Preflight PASS and frozen install PASS on GitHub Actions. This does not certify the newer source.
- Commit `e9e298703014d9417e40a14e7177f819c76a4c53`: static format check identified trailing newline/spacing in snapshot and WP0 closure; preflight read outdated PR metadata due to order of PR update and push. Both defects corrected on the current branch and need fresh CI.
- Complete production bundle/CDP, quality, and independent review evidence remains pending.

## Implementation

- Added exact TanStack v9 dependency plus reviewed WP0 integrity/peer lock entries (frozen install still NOT RUN).
- Introduced Web feature registry and Customer-only typed column/UUID projection; retained native markup and disabled selection.
- Added server-order characterization test.

## Pending verification

Frozen install, Web typecheck, Customer SSR/browser geometry, quality, production-route bundle, independent review and CI are NOT RUN until implementation executes. Do not report completion without results.
