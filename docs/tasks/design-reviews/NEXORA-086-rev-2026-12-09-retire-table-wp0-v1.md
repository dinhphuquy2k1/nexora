# NEXORA-086 - Remove retired table-engine comparison fixture

Task ID: NEXORA-086
Classification: BOUNDED
Plan revision: rev-2026-12-09-retire-table-wp0-v1
Reviewed baseline: df2001847b057ff4582cdfdde75d19e6027b2bb5
Documentation Impact: REQUIRED

## Goal and boundaries

Delete one-off WP0 synthetic three-engine comparison source and its instructions from active canonical docs. Keep only the selected TanStack Table 9.3.1 direction for future Web consumers. Do not change Customers, Retail, API, SDK, UI controls, package dependencies, lockfiles, CI or any other fixture. PR #85 is an unmerged v9 production adoption; cleanup merges AFTER it.

## Read-only inventory

The complete directory `scripts/fixtures/table-platform-wp0/` contains 16 tracked files: `README.md`, `browser.mjs`, `next.config.mjs`, `package.json`, `pnpm-lock.yaml`, `prepare.mjs`, `run.mjs`, `tsconfig.json`, `app/{Fixture.tsx,fixture.css,layout.tsx,model.ts,page.tsx}`, `engines/{native.ts,v8.ts,v9.ts}`. The runner copies to ignored `artifacts/table-spike/build/`. No production imports or required CI invocations of this subtree were found.

Current actively routed references: `docs/architecture/frontend.md` WP0 section, `docs/operations/testing.md` WP0 comparison instructions and `docs/decisions/table-platform-feasibility.md` comparison. Keep this ADR path stable because existing readers and PR #85 reference it.

Immutable NEXORA-084 evidence, task records and versioned design snapshots are not executable source. Per `docs/ai/TASK_WORKFLOW.md` and ADR-009 they are immutable provenance, MUST stay unchanged; the default `docs/ai/README.md` route does not ask new agents to read them.

## Reuse & Design Audit

| Component                      | Existing implementations                                                   | Domain owner   | Reuse alternatives                 | Selected approach                              | Rationale                         | Risks                       | Verification             |
| ------------------------------ | -------------------------------------------------------------------------- | -------------- | ---------------------------------- | ---------------------------------------------- | --------------------------------- | --------------------------- | ------------------------ |
| WP0 fixture                    | `scripts/fixtures/table-platform-wp0/**`                                   | Test tooling   | Keep, archive, delete              | Delete all 16 source files                     | No duplicate app or dependencies  | External runner references  | Repo references, quality |
| Architecture decision          | `docs/decisions/table-platform-feasibility.md`                             | Architecture   | Keep comparison or condense        | Stable path, concise selected v9 policy        | Clear single production direction | WP1 not yet merged          | Docs and link checks     |
| Frontend/testing documentation | `docs/architecture/frontend.md`, `docs/operations/testing.md`              | Web/operations | Retain WP0 explanation or simplify | Current v9 ownership and production-test rules | Less agent context                | Missing testing guidance    | Doc check and search     |
| Historical WP0 records         | `docs/tasks/active/NEXORA-084-*`, `docs/tasks/design-reviews/NEXORA-084-*` | Governance     | Delete or preserve                 | Preserve unchanged                             | Evidence must remain immutable    | Still searchable as history | Path/diff review         |

## Exact changes

1. DELETE exactly 16 tracked files under `scripts/fixtures/table-platform-wp0/`.
2. EDIT `docs/architecture/frontend.md`: replace feasibility paragraph with current selected v9 architecture and feature/backend ownership.
3. EDIT `docs/operations/testing.md`: replace discontinued comparison run command with production consumer test requirements.
4. EDIT `docs/decisions/table-platform-feasibility.md`: keep path, replace POC-comparison presentation with concise TanStack 9.3.1 decision and explicit non-goals. Do not claim WP1 code already merged.
5. ADD this immutable design snapshot and active task. No other changes allowed. WP1 task closure of NEXORA-084 remains owned by PR #85.

## Verification and delivery

First commit this plan and task. Then apply deletions/docs in a second commit. Verify no non-historical source or canonical doc references `scripts/fixtures/table-platform-wp0`, its runner aliases or `artifacts/table-spike`. Run documentation, format, preflight and relevant CI checks; report NOT RUN where execution is unavailable. Open a separate DRAFT PR against main, with explicit merge-after-#85 dependency and no direct merge/deploy. Rollback is reverting this cleanup commit; no data/persistent storage affected.
