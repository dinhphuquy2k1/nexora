# NEXORA-085 · WP1 adoption recovery

Task ID: NEXORA-085
Classification: SIGNIFICANT
Plan revision: rev-2026-12-09-table-platform-wp1-v2
Reviewed baseline: df2001847b057ff4582cdfdde75d19e6027b2bb5
Documentation Impact: REQUIRED
PR: #85
Audited draft: 7240c8507c264f79a1c5e126f8bd10dc50579b32

## 1. Requirements and source identity

The owner delegated recovery of an unapproved draft. Keep the existing PR and
the exact Web-only v9.3.1 pin. Independently checked the branch, ancestry,
draft state, source tree and raw SHA-256 of the [immutable v1 plan](NEXORA-085-rev-2026-12-09-table-platform-wp1-v1.md).
V1 remains the source for the full eight-field reuse audit and initial scope.

## 2. Decisions and domain ownership

Keep native Customer table, accessible descriptions, existing controls and
physical geometry. The business feature remains the sole owner of accepted
reads, owner scope, query, counts, page, authorization and writes. The Web
mechanics registry stays neutral. One production consumer remains in scope.
Preserve unavailability of selection, share/bulk, resize/reorder, sorting and
grouping. The API, Retail, shared UI, global CSS and data are outside scope.

## 3. Relevant documents

Use ADR-009 and ADR-012, the installed Next boundary guide, repository
implementation and review skills, the WP0 ADR and evidence, and the frontend,
reusable-components and testing owners named in v1. No new business domain.

## 4. Read-only draft review

Reviewed the complete 13-path PR diff against main, current Customer registry,
renderer, read/query/writes and tests, Retail shared-layout users, canonical
CDP fixture and foundation jobs, WP0 v9 fixture and separate dependency lock.
Frozen workspace installs of main and draft passed under Node 24.19.0 and
pnpm 10.34.6. Web typecheck and the draft Customer SSR suite passed. The
pinned lock was also regenerated in an isolated copy of main plus the proposed
Web manifest. The dependency graph and integrities agree with the draft. Its
manual importer syntax and ordering differ from generated output.

## 5. Findings and reuse audit additions

| Finding                                                       | Severity | File and initial line                                                                                                       | Reproduction or evidence                                                                                    | Owner                    | Fix in WP1 | Verification                                                                                |
| ------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------ | ---------- | ------------------------------------------------------------------------------------------- |
| Canonical quality is blocked by formatting                    | P1       | `apps/web/features/customers/CustomerTable.tsx:26`, `apps/web/test/customer-table.test.mjs:253`, draft docs and snapshot v1 | Hosted fast-static 147933904868 stopped on nine files at checkout c023d814; reproduced with pinned Prettier | Task, Web and Governance | Yes        | Full format and exact hosted Foundation                                                     |
| Existing sticky measurement test fails before its oracle      | P1       | `apps/web/test/list-ui.test.mjs:214`                                                                                        | Focused run was 13/14, module not found in isolated VM harness. A real React hook needs a React dispatcher. | Web test                 | Yes        | Continue all real measurement assertions and separately run the real hook                   |
| UUID test cannot detect an index fallback                     | P2       | `apps/web/test/customer-table.test.mjs:253`                                                                                 | Assertion reads DTO data-customer-id; index IDs in the model do not change that attribute                   | Customer test            | Yes        | Assert real model row IDs, original identities and full server order, with a mutation check |
| Root lock has hand-generated importer and key order           | P2       | `pnpm-lock.yaml:85`                                                                                                         | Frozen install passes; clean pinned regeneration produces canonical syntax and order with same graph        | Workspace dependency     | Yes        | Compare generated lock, frozen install and resolved tree                                    |
| Visible column projection allocates new lists on every render | P3       | `apps/web/features/customers/customer-table-model.ts:34`                                                                    | Unconditional spread/map under stable v9 region references                                                  | Customer presentation    | Yes        | Retain a memoized projection when inputs are stable                                         |

| Component                              | Existing implementations                                        | Domain owner         | Reuse alternatives                                                | Selected approach                                                                                      | Rationale                                                      | Risks                                 | Verification                                 |
| -------------------------------------- | --------------------------------------------------------------- | -------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- | ------------------------------------- | -------------------------------------------- |
| Raw plan formatting                    | `.prettierignore` has a path-specific precedent for NEXORA-041  | Governance           | Rewrite the snapshot or preserve original bytes                   | One exact exclusion for immutable WP1 v1                                                               | Retain exact reviewed bytes and full format checking elsewhere | Scope creep in formatter exceptions   | Raw SHA, docs and preflight                  |
| Sticky geometry harness                | `list-ui.test.mjs` ResizeObserver VM and canonical Customer CDP | Web testing          | Transplant the hook into the fake dispatcher or isolate its input | Stub model projection only inside the isolated effect test, test the real hook under React             | Preserve the original observer oracle                          | Test falsely covering v9 through mock | Actual SSR hook, browser and mutation oracle |
| Authenticated layout and page ordering | `scripts/customer-list-presentation-checks.mjs`                 | Web testing          | Reuse current CDP, use another browser framework                  | Extend the current gate for matched absolute boundaries, mandatory scroll and accepted-page UUID order | Captures actual Customer component                             | Generic fixture false PASS            | Same browser/same-data A/B plus Foundation   |
| Workspace lock                         | pnpm 10.34.6 workspace, independently regenerated graph         | Workspace dependency | Keep hand-composed lock or use generated lock                     | Apply generated lock and rerun frozen install                                                          | Pins all transitive versions and peers reproducibly            | Unrelated resolver drift              | Compare against main by semantic graph       |

## 6. PLAN ISSUE and exact owner deltas

V1 is unformatted and already bound to its raw digest. Use one explicit
`.prettierignore` entry following the existing precedent. Allow
`apps/web/test/list-ui.test.mjs` for the existing Customer-specific effect
harness and `scripts/customer-list-presentation-checks.mjs` for missed
acceptance assertions. Continue formatting other task files and preserve
historical evidence claims. Use ignored/scratch output for the paired
production build, CDP measurements and any exploratory checks.

## 7. Alternatives and selected mechanics

Retain v9 and the v1 opt-in visibility, ordering, pinning, sizing, resizing,
row-selection and pagination bundle, as verified by WP0. Only mechanics used
for Customer projection are exercised in WP1; interactive options are gated.
Keep the shared authoritative column registry. Use the installed v9 memoized
start/center/end inputs for a stable Customer metadata projection, with table
row IDs from Customer UUIDs. Keep v8 as the documented fallback if a future
decision changes the dependency. No additional UI or domain store.

## 8. Security, concurrency and performance

Continue to render only the accepted read. Same-key pending reads may retain
accepted rows. Denied or incompatible results mask them through the existing
controller. No new network source. Measure a cold actual Customer route on
baseline and candidate with the same production compiler, browser, mock
response shape, viewport and encoding. Keep fixture-backed A/B and the
real authenticated Docker run clearly identified.

## 9. Compatibility

Preserve order across leaf tracks, flexible widths, single identity link,
disabled named controls, table/caption/region, SSR, and exact state markup.
Existing data, API, generated SDK and persistence require no migration.
Keep left sticky geometry, including positive measured selection width.

## 10. Verification before delivery

Preserve the existing focused RED and hosted format failure. Exercise
the real hook with all seven columns, accepted row reference, stable UUID,
row order beyond a default page size, and disabled row selection. Verify
loaded, loading, empty, stale, error and denied browser states, page switches,
keyboard, no incremental unexpected network, and nonzero horizontal/vertical
scroll before absolute geometry comparisons. Compare cold first-route bytes
and opened images between base and candidate. Run all handoff and hosted gates.

## 11. Plan and evidence binding

Format this new file before recording its raw SHA-256 in the task and PR.
Retain v1 and its digest. Verify the plan/task binding before source edits.
Keep the PR Draft subject to review and all required evidence.

## 12. Rollback and remaining gates

Keep WP0 and merged seven-track design. Roll back by removing the Web-only
engine, lock entries and adapter modules and restoring the native projection.
Keep Customer controllers and persisted data. Follow the independent review
skill after implementation. Any meaningful difference beyond this plan
requires a new revision before code.
