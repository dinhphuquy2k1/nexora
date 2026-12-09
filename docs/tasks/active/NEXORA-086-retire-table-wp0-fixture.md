# NEXORA-086 - Retire table-platform WP0 fixture

Status: IN PROGRESS
Capability: PLANNED
Verification: NOT VERIFIED

## Scope

Remove one-time table engine POC, including all 16 scripts/CSS/package files, leaving a single TanStack v9.3.1 Web direction in canonical documents. No production code or lockfile changes. Must merge after PR #85.

## Design Review & Reuse Decision

Task ID: NEXORA-086
Classification: SIGNIFICANT
Plan revision: rev-2026-12-09-retire-table-wp0-v2
Reviewed baseline: df2001847b057ff4582cdfdde75d19e6027b2bb5
Design Snapshot: docs/tasks/design-reviews/NEXORA-086-rev-2026-12-09-retire-table-wp0-v2.md
Design SHA-256: 768f809a10fc5d532a23d9badb486857b3f6d2ca27772d25f5f85d84ed272445

### Reuse & Design Audit

| Component             | Existing implementations                                      | Domain owner | Reuse alternatives        | Selected approach                   | Rationale                                 | Risks                        | Verification              |
| --------------------- | ------------------------------------------------------------- | ------------ | ------------------------- | ----------------------------------- | ----------------------------------------- | ---------------------------- | ------------------------- |
| WP0 comparison        | `scripts/fixtures/table-platform-wp0/**`                      | Tooling      | Keep, archive, delete     | Delete 16 files                     | Final approach only                       | Stale script references      | Search and CI             |
| Selected architecture | `docs/decisions/table-platform-feasibility.md`                | Architecture | Keep study or condense    | Condense, retain path               | Stable canonical contract                 | WP1 pending merge            | Docs check                |
| Consumer docs         | `docs/architecture/frontend.md`, `docs/operations/testing.md` | Web/Testing  | Keep WP0 guide or replace | Production tests only               | Lower agent context                       | Missing tests                | CI                        |
| Governance evidence   | NEXORA-084 task/snapshots                                     | Governance   | Remove or preserve        | Check eligibility before retirement | Preserve raw evidence and active bindings | Upstream closure outstanding | Active PR and diff review |

The [v2 plan](../design-reviews/NEXORA-086-rev-2026-12-09-retire-table-wp0-v2.md)
records the owner-directed retention change before implementation. Its
governance invariants and eight-field reuse audit cover the diff guard,
receipt, active PR protection and protected records. The original
[v1 plan](../design-reviews/NEXORA-086-rev-2026-12-09-retire-table-wp0-v1.md)
retains its original bytes. The policy applies to documented evidence and
does not change Tactical DDD, authorization or persistence.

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

## CI verification history

- Initial cleanup commit `a160476cfee3def5dc6e9fb355bbda2861e05dd6`: GitHub Preflight PASS, fast-static formatting FAIL for the two new task/design Markdown tables. No production regression was reported by that step.
- Formatting-only commit `42ef36b956c5de6a9328ea8cfaa5f25c1e6dcdb5`: table alignment corrected, task and PR SHA-256 synchronized. Preflight on the older synchronize event observed stale PR metadata; a fresh exact-HEAD run is required. Do not treat that run as a code-policy regression.
- Current-head static/quality and docs verification remain pending; the PR stays draft until independently verified.
