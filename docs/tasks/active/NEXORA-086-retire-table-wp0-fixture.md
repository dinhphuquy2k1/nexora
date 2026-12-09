# NEXORA-086 - Retire table-platform WP0 fixture

Status: IN PROGRESS
Capability: PLANNED
Verification: NOT VERIFIED

## Scope

Remove one-time table engine POC, including all 16 scripts/CSS/package files, leaving a single TanStack v9.3.1 Web direction in canonical documents. No production code or lockfile changes. Must merge after PR #85.

## Design Review & Reuse Decision

Task ID: NEXORA-086
Classification: BOUNDED
Plan revision: rev-2026-12-09-retire-table-wp0-v1
Reviewed baseline: df2001847b057ff4582cdfdde75d19e6027b2bb5
Design Snapshot: docs/tasks/design-reviews/NEXORA-086-rev-2026-12-09-retire-table-wp0-v1.md
Design SHA-256: c82672a30d6aedb8059a273d0ac6734a8a94fab9dbfc0f8695f69d018c5e28a5

### Reuse & Design Audit

| Component             | Existing implementations                                      | Domain owner | Reuse alternatives        | Selected approach     | Rationale                 | Risks                   | Verification  |
| --------------------- | ------------------------------------------------------------- | ------------ | ------------------------- | --------------------- | ------------------------- | ----------------------- | ------------- |
| WP0 comparison        | `scripts/fixtures/table-platform-wp0/**`                      | Tooling      | Keep, archive, delete     | Delete 16 files       | Final approach only       | Stale script references | Search and CI |
| Selected architecture | `docs/decisions/table-platform-feasibility.md`                | Architecture | Keep study or condense    | Condense, retain path | Stable canonical contract | WP1 pending merge       | Docs check    |
| Consumer docs         | `docs/architecture/frontend.md`, `docs/operations/testing.md` | Web/Testing  | Keep WP0 guide or replace | Production tests only | Lower agent context       | Missing tests           | CI            |
| Governance evidence   | NEXORA-084 task/snapshots                                     | Governance   | Remove or preserve        | Preserve unchanged    | Immutable history         | Historic hits in search | Diff review   |

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

- Retired synthetic engine comparison and its duplicate Next dependencies/style source.
- Standard Web documentation now names the selected engine and real-consumer verification.

### Canonical owners

- docs/architecture/frontend.md
- docs/operations/testing.md
- docs/decisions/table-platform-feasibility.md

### Documentation verification

- pnpm docs:check
- pnpm preflight:check
- pnpm format:check

## Evidence

| Claim         | Evidence                                                                                                                                                 | Date       | Result |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Recorded plan | Baseline `df2001847b057ff4582cdfdde75d19e6027b2bb5` inspected, 16 fixture files and canonical links accounted for; snapshot recorded before editing code | 2026-12-09 | PASS   |

## Implementation

- Deleted the entire 16-file standalone Web table-engine comparison fixture.
- Replaced historical WP0 run instructions and comparative architecture prose
  in three canonical documents with the selected v9 design and real-consumer
  verification guidelines.
- Immutable NEXORA-084 task evidence and versioned snapshots remain intact.
- No production code, root dependency or CI configuration changed.

## Verification pending

Repo reference audit, formatting, documentation checks, CI, independent review: NOT RUN. No merge or deploy.
