# NEXORA-098 · Backend Saved Filter Preferences

Status: VERIFICATION PENDING
Capability: IMPLEMENTED
Verification: PARTIALLY VERIFIED

## Design Review & Reuse Decision

Task ID: NEXORA-098
Task Reference: docs/tasks/active/NEXORA-098-saved-filter-preferences.md
Classification: SIGNIFICANT
Plan revision: rev-2026-12-15-preferences-v3
Reviewed baseline: 76e55043eb7e72e2d6826e0b9b52d3a04f738f7d
Design Snapshot: docs/tasks/design-reviews/NEXORA-098-rev-2026-12-15-preferences-v3.md
Design SHA-256: 236c592c287aba201b2b4227b43789c7f5abd29eabb36bd17900e9c5d17a8c32

The [replay budget amendment](../design-reviews/NEXORA-098-rev-2026-12-15-preferences-v3.md) records the F06 defect and the shared byte limit. The [v2 design](../design-reviews/NEXORA-098-rev-2026-12-15-preferences-v2.md)
corrects Workspace assurance. The [initial design](../design-reviews/NEXORA-098-rev-2026-12-15-preferences-v1.md) records the Modeling Preflight, reuse audit, public boundaries, owner lock, migration plan and acceptance matrix. The owner attachment's SPEC digest is
`d5c8060720b0bfd1cc78a8cbdf1ba0529305dd73fc2ad93c8fbc1ff75aad302e`.

### Reuse & Design Audit Matrix

| Component     | Existing implementations                                         | Domain owner                    | Reuse alternatives                                      | Selected approach                                                 | Rationale                                     | Risks                                      | Verification                          |
| ------------- | ---------------------------------------------------------------- | ------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------- | ------------------------------------------ | ------------------------------------- |
| Validation    | `shipmentSearchInput`, `normalizeShipmentSearchText`, Search DTO | Shipment                        | Rewrite, per-record validation, shared parser and batch | Strict wire boundary plus existing parser and batched SQL         | Preserves all validated input and avoids N+1  | Date persistence and duplicate Unicode     | Real round trip and read/write parity |
| Authorization | SessionGuard, AuthService, Identity and Customer adapters        | Identity and Filter Preferences | Guard alone, session row grant, existing user lock      | Carry exact session identity and serialize revoke with Preference | Rejects stale operations without broad grants | PostgreSQL overlap, expiry and disablement |
| Database      | Prisma migrations, canonical role provisioner and test suites    | Database and Filter Preferences | Generic settings storage or dedicated table             | One owned entity with scoped column-level grants                  | Business independence and repeatable deploy   | Upgrade, ACL, rollback, persistence        |

## Domain invariants and Tactical DDD boundaries

One owner-scoped preference is an independent consistency boundary with no
child entities. The feature owns metadata, revision and persistence lifecycle.
Shipment owns Search validation and Identity owns sessions. The adapter
orders actor and preference state in PostgreSQL under an exact-session
recheck. Application orchestration stays Prisma-free. Explicit mutations are
the only Preference writers.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

Retail owners can explicitly save multiple independent Search configurations with guarded revisions.

### Canonical owners

Backend owns cross-module reuse and authorization, API contract owns wire and
errors, Database owns schema/grants, and Testing owns executable checks.
NEXORA-097 closure and owner governance follow Task Workflow §1.7.

### Documentation verification

Run `pnpm docs:check` and `pnpm preflight:check`.

## Evidence

| Claim                 | Evidence                                                                                                                                                                                                                                                                        | Date       | Result |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Baseline and SPEC     | Verified merged PR #93 and latest main at e39f149fea4d6774aa18166040b38086f0485187. Verified owner attachment checksum and unused task/branch identity.                                                                                                                         | 2026-12-15 | PASS   |
| NEXORA-097 closure    | Main checkout `e39f149fea4d6774aa18166040b38086f0485187` passed Foundation and Preflight. The first commit closes the merged task and transfers the external enforcement gate to NEXORA-099.                                                                                    | 2026-12-15 | PASS   |
| WP3 RED               | Signed PostgreSQL Shipment suite on baseline API returned HTTP 404 instead of 201 for Preference POST. The expected owner-lock overlap was absent. All prior Shipment tests passed.                                                                                             | 2026-12-15 | FAIL   |
| CRUD GREEN            | Signed `node --test integration/shipment-integration.test.cjs` using PostgreSQL 17.11, `nexora_app` and `nexora_sync`. Exact owner scope, independent writes, safe stored errors, Search round trip and concurrent revision checks passed.                                      | 2026-12-15 | PASS   |
| Migration and ACL     | `pnpm test:migrations`; `node test/provision-cluster.mjs`; `node --test test/provision-runtime.test.mjs` in `packages/database` on the signed disposable cluster. Authentic forward upgrade preserved old rows, repeat/drift passed and grants revoked stale column privileges. | 2026-12-15 | PASS   |
| OpenAPI compatibility | `pnpm contracts:generate` and structural comparison against merged PR #93. All 29 previous paths and 83 previous schemas were identical. Two Preference paths and their DTO schemas were additive.                                                                              | 2026-12-15 | PASS   |

| Representative performance | Signed `NEXORA_097_SEARCH_BENCHMARK=1 NEXORA_098_PREFERENCE_BENCHMARK=1 node --test integration/shipment-integration.test.cjs`, 39/39. List 100: 40.24/45.62 ms and 6 adapter statements. Create 300 raw operands: 16.02/20.93 ms and 5 statements. Replace 300: 16.46/23.60 ms and 6 statements. 20 warm requests each, using PostgreSQL 17.11 and four 10k Search owners. | 2026-12-15 | PASS |
| Independent assurance finding | Active legacy ADMIN password-level session passed Identity authentication and was rejected by WP3 v1 recheck. Ordinary Workspace access is preserved by the v2 amendment. | 2026-12-15 | FAIL |
| Workspace assurance and final races GREEN | Signed restricted PostgreSQL suite passed 38/38 after v2. Legacy ADMIN workspace access, foreign 404, both actual logout lock orderings, expiry after admission, disablement under lock, rollback and bounded Preference validation passed. | 2026-12-15 | PASS |
| Identity unit fixture RED | First host quality run found the legacy adapter mock did not implement the transaction boundary required by the logout ordering change. The original idempotence and failure assertions remain, with explicit lock-before-delete and lock failure cases. | 2026-12-15 | FAIL |

### Shipment Search benchmark comparison

Read p95 in ms against PR #93 v3 on the representative 10k dataset, PR #93 →
WP3: default 28.18 → 26.28, tracking quick 157.39 → 111.47, active stage
28.45 → 28.15, Customer scope 39.79 → 53.76, deep page 51.32 → 72.17.
Matched single/same-owner/four-owner p95 is 106.97/472.22/169.79 ms.
Near-limit product, typed date+price and complex zero p95 was
565.87/195.50/501.71 ms. The typed provider comparison increased from
123.86 ms between runs and remains within the wide-filter budget. This
unpaired comparison cannot attribute the increase to normalization. The
corresponding query counts remained 8 for common reads, 9 for nonempty
structured text and 5 for the complex zero request. A held actor lock was
observable after 100 ms, expected timeout was 3,020 ms and recovery 24 ms,
with zero unexpected errors. No production SLA is claimed.

## Scope inventory

| Paths                                                                                                                                                                                                         | Requirement and rationale                                                          | Reuse and verification                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `apps/api/src/filter-preference/domain/filter-preference.ts`, `application/filter-preference-input.ts`, `application/filter-preference.port.ts`, `application/filter-preference.service.ts` under that module | Strict metadata and wire configuration, revision and feature ownership.            | Shipment parser, Shared pagination, common UUID and local error mapping. Native tests and PostgreSQL HTTP. |
| `apps/api/src/filter-preference/infrastructure/filter-preference.adapter.ts`                                                                                                                                  | Owner-scoped persistence, conditional writes, canonical batch read validation.     | Prisma transaction, parameterized SQL, restricted-role CRUD and lock races.                                |
| `apps/api/src/filter-preference/presentation/filter-preference.controller.ts` and `filter-preference.dto.ts`, `apps/api/src/app.module.ts`, `apps/api/src/openapi.ts`, `apps/api/src/http.ts`                 | Five operations, strict bounds, DTOs and composition.                              | Workspace guard, Origin, HTTP parser contract and canonical Swagger.                                       |
| `apps/api/src/identity/application/auth.service.ts`, `presentation/session.guard.ts`, `infrastructure/identity.adapter.ts`, `infrastructure/lock-workspace-session.ts` under Identity                         | Trusted session ID and ordering exact logout with Preference transactions.         | Existing session/actor policy, user locks, expiry, disablement and logout race tests.                      |
| `apps/api/src/shipment/infrastructure/queries/shipment-search.queries.ts`, `apps/api/src/shipment/presentation/shipment-search.dto.ts`                                                                        | One operand normalization SQL and one filter schema for Search and Preferences.    | Old Search SQL semantics and OpenAPI verified independently.                                               |
| `packages/database/prisma/schema.prisma`, `packages/database/prisma/migrations/20261215000000_saved_filter_preferences/migration.sql`, `packages/database/scripts/provision-runtime.mjs`                      | Forward table, FK, constraints/index and restricted grants.                        | Prisma migration history, existing runtime role provisioner and cluster tests.                             |
| `packages/database/test/migration.mjs`, `packages/database/test/provision-cluster.mjs`, `packages/database/test/runtime-privilege-assertions.mjs`, `scripts/runtime-smoke.sh`, `scripts/data-smoke.sh`        | Prior data, drift, ACL cleanup, restart preservation and new migration count.      | Existing disposable suites and canonical Docker verification.                                              |
| `apps/api/integration/shipment-integration.test.cjs`, `apps/api/integration/fixtures/filter-preference.cjs`, `apps/api/test/filter-preference/filter-preference.test.cjs`                                     | RED/GREEN, canonical field reuse, genuine HTTP and scoped concurrency/performance. | Existing Shipment real database launcher and Node test runner.                                             |
| `apps/api/openapi/openapi.json`, `packages/sdk/src/generated/api.ts`                                                                                                                                          | Add Preference operations and DTOs.                                                | Generated reproducibly.                                                                                    |
| `docs/architecture/api-contract.md`, `docs/architecture/backend.md`, `docs/architecture/database.md`, `docs/operations/testing.md`                                                                            | Canonical facts for the implemented resource.                                      | Docs check and executed suites.                                                                            |
| Active task, dated design snapshot, completed NEXORA-097 record and active NEXORA-099 record                                                                                                                  | Scope, ADR-008/009, governance, closure and independent review.                    | Immutable snapshot hash, task binding and hosted Preflight.                                                |

## PR94 focused remediation plan

Classification remains SIGNIFICANT. The read-only audit confirmed reviewed and
initial HEAD `76e55043eb7e72e2d6826e0b9b52d3a04f738f7d`, base
`e39f149fea4d6774aa18166040b38086f0485187`, a clean tree and an open non-draft
PR #94. The owner SPEC digest matches the design record. Keep v2 for
verification-only work. If a concrete defect requires a material change,
record the delta and bind a new immutable snapshot before production edits.

| Finding | Classification   | Actual path or function                                                            | Observed behavior and existing evidence                                                                                                                                          | Missing evidence, action and verification                                                                                                                                                                             |
| ------- | ---------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F01     | REGRESSION RISK  | Identity `deleteSessionByTokenHash`, `authenticateSession`, AccountMenu            | Exact logout orders through the user row. Both logout/preference lock orderings already pass. AccountMenu redirects only on successful HTTP logout and otherwise restores retry. | Reuse the genuine lock fixture to hold through timeout. Verify safe error, cookie, two sessions, explicit retry and expired cleanup under contention.                                                                 |
| F02     | VERIFICATION GAP | Preference `list`, `checkedRows` and Shipment `normalizeShipmentSearchTextBatch`   | One batch, six adapter statements for representative list. Maximum valid aggregate payload unmeasured.                                                                           | Extend the existing flagged benchmark to typical, maximum-operand, 24-condition, mixed, Unicode and concurrent pages. Assert exact wire values and batch isolation. Measure response, SQL, lock, memory and recovery. |
| F03     | VERIFICATION GAP | Preference `transaction`, Shipment `search` and Assignment, Identity logout        | Search succeeds with a passive preference-table lock. All use an owner lock where required.                                                                                      | Observe PostgreSQL holder/blocked PIDs for downstream contention and compare same/different owners. Verify timeout, rollback, exact-session ordering and recovery.                                                    |
| F04     | DESIGN TRADE-OFF | Preference `list`, shared pagination and owner/order index                         | Page size ≤100. No owner-approved record cap.                                                                                                                                    | Measure real scoped count, first/deep/empty pages, order, plans and storage for 100/1,000/10,000. Keep cap decision with owner.                                                                                       |
| F05     | VERIFICATION GAP | Preference `checkedRows`, `replace`, `delete`                                      | Design v1 fails closed on corrupt requested rows. Earlier tests cover unknown version and duplicate PostgreSQL-normalized text.                                                  | Extend real corrupted-storage and explicit recovery matrix, including good pages, invalid metadata, stale and foreign mutations and untouched records.                                                                |
| F06     | REGRESSION RISK  | `filterPreferenceConfiguration`, Preference `checkedRows`, HTTP Search body parser | Existing accepted writes have a 100 KiB HTTP bound. Privileged JSONB may violate the transport budget while satisfying operand limits.                                           | Measure UTF-8 wire bytes and run HTTP replay, List and Detail. Record RED before any material read-policy amendment.                                                                                                  |
| F07     | VERIFICATION GAP | Preference input, adapter, DTO and Shipment/Identity imports                       | Shipment owns parser/DTO/SQL, Identity owns session recheck, Preference owns CRUD.                                                                                               | Audit import direction, boundaries and OpenAPI shape.                                                                                                                                                                 |
| F08     | DESIGN TRADE-OFF | Preference port `configuration: unknown` and adapter                               | Persisted JSON stays untrusted through the adapter and runs the canonical runtime validator before returning from reads.                                                         | Check DTO/SDK against checked wire shape. Prefer the existing trust boundary absent a canonical wire type with a stronger guarantee.                                                                                  |
| F09     | CONFIRMED DEFECT | PR body and active task                                                            | PR is non-draft while the description requests keeping draft.                                                                                                                    | Synchronize wording, preserve history and record timestamped SHA-bound evidence. Leave PR state in owner custody.                                                                                                     |
| F10     | EXTERNAL BLOCKER | NEXORA-099 and GitHub branch/rules APIs                                            | Earlier check found no effective rules.                                                                                                                                          | Recheck actual protections, document any inaccessible fields and keep owner-controlled merge gate.                                                                                                                    |

### Remediation reuse audit

| Component                     | Existing source                                                                                                                        | Owner                                  | Alternatives                                         | Selection and rationale                                                                           | Risks                                                            | Verification                                                              |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------- |
| HTTP and concurrency evidence | `apps/api/integration/fixtures/filter-preference.cjs`, `shipment-integration.test.cjs`, `shipment-customer-assignment.cjs`, MFA helper | Testing, Identity and Shipment         | mocks, a parallel runner, or signed fixture          | Reuse existing Nest listener, restricted role, PostgreSQL orchestration and exact-session helpers | False overlap, leaked transactions or accidental owner data      | Actual blocker edges, bounded synthetic cleanup and post-failure requests |
| Resource evidence             | Existing flagged Preference benchmark and shared Search normalization SQL                                                              | Testing and Shipment                   | run only small pages, cap, chunk or summary contract | Extend existing test; measure separately before considering policy changes                        | Same-owner latency and aggregate memory/bytes                    | Valid bounded page matrix, separately seeded cardinality and safe queries |
| Stored-data evidence          | Existing wire serializer/parser, Search body parser and adapter recovery                                                               | Preference, Shipment and API transport | duplicate validator, silent omission or fail closed  | Reuse the versioned policy and measure exact serialized bytes                                     | Synthetic corruption versus legitimate writes and stale recovery | RED/GREEN for any demonstrated defect, built API and DB snapshots         |
| Governance evidence           | Existing task/PR binding and Foundation/Preflight                                                                                      | Task Workflow and owner                | historical CI versus exact candidate                 | Preserve v1/v2 and record fresh named checks. Owner retains PR state and repository rules         | Stale evidence or unauthorized configuration updates             | Verify final source, actual checkout tree and scopes independently        |

The existing aggregate/invariants, API routes, data model and technical design
remain the reference for this plan. Testing owns executable verification. API
Contract owns any clarified wire/recovery guarantees and Backend owns Identity
and Shipment reuse boundaries. Scope decisions about future WP4 recovery or a
per-owner quota remain with the product owner.

The F06 signed PostgreSQL RED at 2026-12-15 07:19 UTC returned POST 201 and PUT 200 for over-cap replay wire admitted through UTF-16LE. Detail and List returned 200 while Search UTF-8 replay returned 413. Design v3 preserves v2 authorization and adds the byte validation before any production edits.
