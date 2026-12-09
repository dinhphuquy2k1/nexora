# NEXORA-085 - Production Table Platform WP1

Status: IN PROGRESS
Capability: PLANNED
Verification: NOT VERIFIED

## Scope

Integrate pinned TanStack Table 9.3.1 into the Web workspace with Customer seven-column table as the first production consumer. Zero user-visible changes and zero backend changes. Retail, bulk actions, sorting and grouping remain separate work.

## Design Review & Reuse Decision

Task ID: NEXORA-085
Classification: SIGNIFICANT
Plan revision: rev-2026-12-09-table-platform-wp1-v1
Reviewed baseline: df2001847b057ff4582cdfdde75d19e6027b2bb5
Design Snapshot: docs/tasks/design-reviews/NEXORA-085-rev-2026-12-09-table-platform-wp1-v1.md
Design SHA-256: c91ecabd053b2457883ca73e6c11113d20ab5173b88522ad3ef0ed3ec0c31a46

The versioned snapshot includes the mandatory eight-field reuse/design audit, exact file owners, state boundaries, alternatives, risk/security/compatibility, rollback and test-first plan. WP0 decision: `docs/decisions/table-platform-feasibility.md`, PR #84 merged at `df2001847b057ff4582cdfdde75d19e6027b2bb5`. No new domain contracts.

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

| Claim | Evidence | Date | Result |
| --- | --- | --- | --- |
| Read-only baseline and design plan | Main `df2001847b057ff4582cdfdde75d19e6027b2bb5`, PR #84 merged; source and repo docs inspected; snapshot SHA-256 `c91ecabd053b2457883ca73e6c11113d20ab5173b88522ad3ef0ed3ec0c31a46` recorded before code | 2026-12-09 | PASS |

## Implementation

- Added exact TanStack v9 dependency plus reviewed WP0 integrity/peer lock entries (frozen install still NOT RUN).
- Introduced Web feature registry and Customer-only typed column/UUID projection; retained native markup and disabled selection.
- Added server-order characterization test.

## Pending verification

Frozen install, Web typecheck, Customer SSR/browser geometry, quality, production-route bundle, independent review and CI are NOT RUN until implementation executes. Do not report completion without results.
