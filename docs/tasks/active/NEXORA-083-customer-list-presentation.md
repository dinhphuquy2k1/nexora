# NEXORA-083 · Customer List reference presentation

Status: IN PROGRESS
Capability: IMPLEMENTED
Verification: PARTIALLY VERIFIED

## Scope

Modernize the protected Customer List with the supplied seven-column presentation. Product workflows and the server-authoritative list contract continue under their existing owners.

## Design Review & Reuse Decision

Task ID: NEXORA-083
Classification: SIGNIFICANT
Plan revision: rev-2026-12-08-customer-list-presentation-v1
Reviewed baseline: 0376f93b3c4e65bd0c799044f24469d12b6a01ca
Design Snapshot: docs/tasks/design-reviews/NEXORA-083-rev-2026-12-08-customer-list-presentation-v1.md
Design SHA-256: 088c6fff21695a6e2c5aea145fcd2d80905ee3ee7e8af9d9e3b87a1e9a2f5638

The [design snapshot](../design-reviews/NEXORA-083-rev-2026-12-08-customer-list-presentation-v1.md) records the read-only inspection, reuse audit, regional reference and capability mapping, risks and executable verification plan.

| Component               | Existing implementations                               | Domain owner                      | Reuse alternatives                                | Selected approach                                                   | Rationale                                       | Risks                               | Verification                          |
| ----------------------- | ------------------------------------------------------ | --------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------- | ----------------------------------- | ------------------------------------- |
| Commands and tabs       | ListCommandDeck, SearchInput, RefreshButton and TabBar | Shared list and Customer          | Existing composition or reference markup          | Add the disabled controls in the shared deck                        | Preserves keyboard controls and statistics      | Narrow wrapping and descriptions    | SSR and Chromium                      |
| Table and loading       | CustomerTable, customerColumns and ListTable styles    | Customer                          | Native registry or prototype automatic layout     | Seven native tracks with a persistent header and colgroup           | Keeps row, skeleton and empty layout aligned    | Pinning and long text               | Real scrolling and per-cell geometry  |
| Actions and counts      | Shared Button, Checkbox, Next Link and CustomerBadge   | Customer presentation and backend | Link and existing callbacks or prototype behavior | Group name/code, use guarded real actions and render unknown counts | Shows the capabilities supplied by the list API | Disabled semantics and stale writes | Native keyboard and mutation coverage |
| Pagination and feedback | CustomerPagination, Pager and Customer read state      | Customer and shared UI            | Retain or recreate pagination                     | Retain the existing model outside row scrolling                     | Preserves authoritative scope, totals and URL   | Manual loading or false empty       | Browser history and SSR/model checks  |

### Tactical DDD boundaries

Workspace owns verified admission and transport. The Customer backend owns row
identity, status, scope, statistics and write commands. The existing frontend
controller owns query and read/write settlement. The seven-column presentation
uses those inputs and invokes the established guarded actions.

## Acceptance Criteria

- Production Customers renders the three-tier deck, seven-column native table, sticky selector and identity cells, and real pagination.
- Stable identity, fields and current list read/write owners are preserved. Unavailable counts and disabled actions have accessible descriptions.
- Loaded, loading, empty, error, retained and denied behavior is verified with responsive, keyboard and scrolling checks. Production runtime and visual evidence record tested source and limitations.
- Independent review checks the reference mapping, assertion quality and impact on shared consumers.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

Customer column order and grouped cell presentation, availability of list controls, sticky geometry and browser verification.

### Canonical owners

- docs/architecture/frontend.md
- docs/architecture/design-system.md
- docs/operations/testing.md

### Documentation verification

- pnpm docs:check
- pnpm preflight:check

## Evidence

| Claim                                                        | Evidence                                                                                                                                    | Date       | Result |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Focused Customer presentation, retention and mutation checks | Focused Node suite on the implementation worktree with Node 24.19.0: 57 passed. The pre-change run failed on the old list DOM and registry. | 2026-12-08 | PASS   |

## Limitations

The browser comparison, independent review and canonical hosted gates are pending.
