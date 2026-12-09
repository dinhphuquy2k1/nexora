# NEXORA-087 · Script lifecycle and test ownership

Task ID: NEXORA-087
Classification: SIGNIFICANT
Plan revision: rev-2026-12-09-scripts-lifecycle-v1
Reviewed baseline: 5a1cc7dd02b52fdce3951aeb656f17cfda34937c
Documentation Impact: REQUIRED

## 1. Baseline and boundary

Both prerequisites are merged into this exact `origin/main`. PR #85 merged at
`257dacec087ceab315ac620b79e61b41a9d84006`. PR #86 merged at
`5a1cc7dd02b52fdce3951aeb656f17cfda34937c`. Both pass Git ancestry. The new
branch uses a clean worktree named `chore/nexora-scripts-lifecycle-cleanup`.
Use one separate PR. This is test maintenance and contributor governance.

## 2. Goals and acceptance

Document reuse and lifecycle at the existing decision point. Audit tracked
tooling, ownership, discovery and executed contracts. Consolidate duplicate
Customer SSR assertions and Retail two-frame waits while retaining the
authenticated/browser/integration lanes, test suite membership and behavioral
checks. Keep the accepted v9 engine, product domains, manifests, CI and Compose
outside the diff. Use evidence to justify every retained or removed candidate.

## 3. Owners and reads

Follow the mandatory AI entry route, ADR-009, both review skills and the
pre-code template. Testing Operations owns executable verification and
discovery. Implementation Workflow owns the pre-code reuse decision. Frontend
Architecture owns the Customer and Retail UI contracts. Reviewed architecture
overview/runtime/frontend/reusable components, Testing Operations,
Documentation Index, Table Platform ADR, completed #85 and active #86, the
foundation/preflight/optional HTTPS/Sync workflows and local host action, the
relevant package scripts, Compose and Docker wiring, and the installed Next
test guidance. Task review uses the executed repository tooling and existing
discovery roots.

## 4. Inventory and execution paths

`git ls-files scripts` returned 141 tracked files including 37 ordinary test
files. A local literal basename search across tracked code, workflow, Docker,
Compose and canonical documentation surfaced 33 files without a technical
literal caller. Of those, 31 are suffix-discovered ordinary tests. The other
two are the documented manual host preflight and M1 P2 browser probe. Reviewed
manual and dynamic entrypoints after the literal scan. No permanent inventory
generator or runtime metadata is needed.

| Category               | Representative execution paths                                                                                                                                                                                                               | Decision                                                                    |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Runtime and operations | Compose/Dockerfiles → init, migration, API and worker entrypoints. Deployment guide → `public-host-preflight.sh`. CLI aliases → user and MFA wrappers.                                                                                       | KEEP. These are service or operator commands, including manual paths.       |
| Verification and CI    | Foundation → quality/Docker and runtime shell launchers → browser login smoke → Customer/Retail/Workspace modules. Preflight and quality → policy, docs and boundaries. Optional HTTPS planner and path-dependent Sync have their own lanes. | KEEP. Native setup, gating and failure diagnostics have distinct consumers. |
| Helpers and fixtures   | Browser modules use real CDP helpers, Retail loaders and synthetic fixture DTOs. Prisma migration/cluster fixtures support upgrade and integration. Explicit shell/Node subprocess calls and packaging references matter.                    | KEEP. These are transitive dependencies.                                    |
| Ordinary tests         | Root `scripts/**/*.test.mjs`, package-local `test/**/*.test.*`, and separate API `integration/**/*.test.cjs` via existing discovery.                                                                                                         | KEEP existing suite membership.                                             |
| Temporary and manual   | WP0 paths, runner aliases and v8-only lock entries are absent from the baseline. M1 P2 has no automatic caller. Its manual 1101px first-paint and layout-shift probes lack demonstrated equivalents.                                         | WP0 previously retired. INVESTIGATE M1 P2 before any future retirement.     |

## 5. Mandatory Reuse & Design Audit

| Field                    | Customer SSR                                                                                                                                         | Retail settling and governance                                                                                                                                            |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Component                | Rendering assertions and fixture setup                                                                                                               | Browser settle step and script lifecycle decision                                                                                                                         |
| Existing implementations | `apps/web/test/customer-table.test.mjs` and `apps/web/test/list-ui.test.mjs`, using the same render helper and Customer component                    | `listFrames` in `scripts/list-presentation-checks.mjs`, local waits in `retail-table-checks.mjs` and `retail-loading-checks.mjs`, and Implementation Workflow reuse audit |
| Domain owner             | Web Customer rendering, shared list primitives and native geometry have separate owners                                                              | Browser test infrastructure and repository governance                                                                                                                     |
| Reuse alternatives       | Keep two equivalent renders, transfer the unique assertions, or build a shared test fixture framework                                                | Retain duplicate waits, extend an existing helper, or create a new helper/approval gate                                                                                   |
| Selected approach        | Move only static sticky/default-width wiring into the existing Customer loaded/skeleton render test. Keep the ResizeObserver and shared list suites. | Reuse `listFrames` at exact two-frame wait sites. Add short lifecycle criteria to the existing reuse step.                                                                |
| Rationale                | A single rendering owner covers action/link, table order and sticky classes, and existing browser checks measure actual geometry                     | Shared timer/pacing semantics with the same CDP session and no new runner or policy apparatus                                                                             |
| Risks                    | Dropping marker/width checks, overbroad CSS assertions, or conflating JSX hooks with computed layout                                                 | Treating font or transition waits as ordinary frame waits, changing timeout/failure behavior or test isolation                                                            |
| Verification             | Baseline and candidate focused SSR, a controlled marker-mutation comparison, discovery and full quality                                              | Exact-hosted Retail loading, sticky/numeric and runtime checks, unchanged workflow provenance and independent review                                                      |

## 6. A–G decisions and coverage

- **A** KEEP current runtime, operations, fixtures and runner entrypoints. Record
  dispositions here and add lifecycle questions to the existing reuse audit.
- **B** KEEP indirect consumers. Shared Customer/Retail settle calls use the
  already imported or adjacent shared list browser helper.
- **C** CONSOLIDATE one duplicate SSR scenario. Its one-link cardinality and edit
  and power labels already have stricter assertions in Customer SSR. Its
  default selection CSS width and two sticky classes are kept in the Customer
  test, including explicit loaded body cells and all five skeleton rows.
- **D** KEEP the current engine decision and history. No active WP0 dependency,
  fixture or runner has survived the completed retirement.
- **E** KEEP both ordinary files and their distinct shared geometry/effect
  contracts. Leave Customer/Retail CDP under runtime smoke and native
  integration under their existing owners.
- **F** Update the existing reuse audit with consumer, execution, lifetime
  and verification. Use Testing Operations to clarify command ownership.
- **G** Remove redundant SSR setup, repeated link/action checks and the local
  Retail frame waiter. Keep feature-specific geometry, viewport thresholds,
  accessibility, errors, races and lifecycle assertions.

Priority browser ownership audit: Customer browser orchestration owns auth,
real CRUD, keyboard and races; its presentation module owns rendered list
loading, scrolling, responsive and hover behavior; control checks own actual
computed states and override restoration; workspace geometry owns shell,
focus and Detail measurements. The shared list module owns neutral list
presentation. Retail orchestration owns customer assignment and real
navigation, the table module owns numeric/sticky geometry, and the column
picker module owns presets/pinning constraints and pointer handling. A similar
screen, feature name or selector is insufficient evidence to retire coverage.

## 7. Design and tactical DDD boundary

Repository test tooling owns the changed seams. There are no aggregates,
commands, ports, schema, migrations or hydration changes. Feature-local UI
and shared UI tests stay in their existing roots.

## 8. Security, concurrency and performance

Retain native focus/pointer paths, existing authentication, disposable fixtures,
artifact redaction and cleanup. Await the same two native animation frames
before each affected measurement; the frame callback's resolved value was
unused. Keep CSS animation waits, pointer/keyboard events and viewport resets
at their current call sites. Fewer duplicate SSR renders and wait
implementations reduce maintenance, with no performance benchmark claim.

## 9. Compatibility and rollback

Existing command names, suite locations, API, Web and Docker runtime behavior
retain their contracts. If needed, revert the test-only consolidation and
policy/ownership documentation by commit. No operational data action is
involved.

## 10. Verification

Capture baseline focused SSR/discovery and run the same tests on the candidate.
Use disposable source mutations to verify detection of missing sticky wiring,
row-action semantics and link cardinality before and after, restoring bytes
immediately. Exercise the same genuine Retail browser lanes on exact hosted
Foundation. Run frozen install, formatting, lint, docs, preflight, contracts,
typecheck, root and workspace tests and full quality. Verify CI consistency and
source/checkout/tree/attempt from actual jobs. Request independent review.

## 11. Exact changes

- NEW this design and the active NEXORA-087 task.
- EDIT `docs/ai/IMPLEMENTATION_WORKFLOW.md`, `docs/operations/testing.md`,
  `apps/web/test/customer-table.test.mjs`, `apps/web/test/list-ui.test.mjs`,
  `scripts/retail-table-checks.mjs` and `scripts/retail-loading-checks.mjs`.
- DELETE no tracked files. Update only the new PR metadata and evidence.

## 12. Open facts

NEXORA-085 is already closed. NEXORA-086 is merged but its recorded external
main-protection gate remains unverified. GitHub reports no effective rules and
no submitted reviews. Its first main Foundation attempt could not start
Chromium in Workspace browser verification. Its historical outcomes and
verification-pending record remain intact. The owner-controlled branch
protection decision is outside this cleanup. The manual M1 P2 probe remains
an INVESTIGATE candidate until genuine equivalent first-paint coverage is shown.
