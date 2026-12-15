# NEXORA-097 · Advanced Shipment Search

Status: COMPLETED
Capability: IMPLEMENTED
Verification: VERIFIED

## Design Review & Reuse Decision

Task ID: NEXORA-097
Task Reference: docs/tasks/active/NEXORA-097-advanced-shipment-search.md
Classification: SIGNIFICANT
Plan revision: rev-2026-12-15-provider-corruption
Reviewed baseline: 1700127eb71339c9b80f02d86563288bacc5ee84
Design Snapshot: docs/tasks/design-reviews/NEXORA-097-rev-2026-12-15-provider-corruption.md
Design SHA-256: 0866c16e09a836e695516c33ade43cf556e9d5b862805a136d244e5b8e078dc5

The [versioned design](../design-reviews/NEXORA-097-rev-2026-12-14-advanced-search-v2.md)
records the observed GET implementation, reuse audit, canonical Search contract,
rollout gate and verification work. PR1 covers WP0–WP2. Authenticated Chromium passed the Retail and Customers Sharing paths through POST Search. The collection GET facade has been retired and the generated contracts updated. Web and API deploy from the same revision.

### Reuse & Design Audit Matrix

| Component      | Existing implementations                                             | Domain owner           | Reuse alternatives                      | Selected approach                                     | Rationale                       | Risks                                           | Verification                                    |
| -------------- | -------------------------------------------------------------------- | ---------------------- | --------------------------------------- | ----------------------------------------------------- | ------------------------------- | ----------------------------------------------- | ----------------------------------------------- |
| Search request | Shipment input, Shared pagination and decimal, Common UUID and phone | Shipment and Shared    | duplicate parsing or reuse primitives   | one field-aware normalizer                            | strict wire and exact values    | coercion, overflow                              | field/operator and boundary suites              |
| Scoped read    | ShipmentAdapter, Shipment Search queries, Workspace transport        | Shipment and Workspace | independent engine or shared predicates | extend existing owner transaction and read projection | shared counts, bounded batching | lock wait, stale responses and cross-owner data | PostgreSQL, authenticated browser and benchmark |

Tactical DDD uses the Shipment read projection without aggregate hydration.
Owner authorization, owner locking and visible population are read invariants.
The application owns policy and the infrastructure adapter owns SQL.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

POST Search is the collection read contract. It defines filters, dynamic
stats, a bounded owner-locked transaction and the existing Sharing scope.
Retail and Sharing deploy the POST transport with the API on the same revision.

### Canonical owners

- docs/domains/shipments.md
- docs/architecture/api-contract.md
- docs/architecture/frontend.md
- docs/operations/testing.md

### Documentation verification

- pnpm docs:check
- pnpm preflight:check
- pnpm contracts:check

## Evidence

| Claim                           | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Date       | Result |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Baseline and contract inventory | Read-only inspection at main 2b1183f43bdc26e1cb6e2cbf2029e07978f9431a, SPEC, PR1 brief, merged PR #92, NEXORA-096, and consumer matrix in the bound design.                                                                                                                                                                                                                                                                                                                                                         | 2026-12-14 | PASS   |
| Merge and technical closure     | Owner merged [PR #93](https://github.com/dinhphuquy2k1/nexora/pull/93) on 2026-12-15 at `e39f149fea4d6774aa18166040b38086f0485187`. [Main Preflight](https://github.com/dinhphuquy2k1/nexora/actions/runs/49446485384), job 152208868557, and [Main Foundation](https://github.com/dinhphuquy2k1/nexora/actions/runs/49446485367), jobs 152208868501, 152208868893, 152208869033 and 152216888965 passed on that checkout. Foundation covered Docker quality, migrated integration, browser, HTTPS and persistence. | 2026-12-15 | PASS   |

## Closure follow-up

Repository enforcement remains tracked by [NEXORA-099](../active/NEXORA-099-main-branch-enforcement.md). Production rollout and operator communications remain owner-controlled under [Deployment](../../operations/deployment.md#advanced-shipment-search-cutover--nexora-097).

## PR #93 focused remediation plan — 2026-12-15

Classification remains SIGNIFICANT. The PR head and initial checkout are
`1700127eb71339c9b80f02d86563288bacc5ee84`, with unchanged base
`2b1183f43bdc26e1cb6e2cbf2029e07978f9431a`. The checkout was clean and the
reviewed delta passed `git diff --check`. The owner supplied `SPEC.md` as a
separate attachment. Its measured SHA-256 is
`d5c8060720b0bfd1cc78a8cbdf1ba0529305dd73fc2ad93c8fbc1ff75aad302e`.
Use SPEC §§3–5 and §8 for correctness and WP2 retirement. The 2026-12-15 provider corruption amendment is bound above. The historical v1 and v2 bytes are protected.

### Finding audit and sequence

| Finding | Actual path or symbol                                                         | Current behavior                                                                                | Reproduction or evidence to collect                                                   | Selected remediation and test plan                                                                                                           | Initial disposition |
| ------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| R01     | `shipmentSearchAttributes`, `compile`, `ShipmentAdapter.search`, `attributes` | Unusable provider values are SQL NULL. Page projection parses the full envelope.                | Synthetic SQL NULL, legacy, valid, and corrupt fixtures across counts/page positions. | Reproduce before production edits. Record product choice if the fix requires excluding corrupt rows or broadening failure beyond projection. | VERIFICATION GAP    |
| R02     | `advanced-search.test.cjs`, `shipment-integration.test.cjs`                   | Unit coverage loops over the implementation registry. Existing DB tests exercise subsets.       | Compare independently with SPEC §3.2 and run exact UUID sets via authenticated HTTP.  | Add test-only matrix and extend fixtures. Keep compiler if it passes.                                                                        | VERIFICATION GAP    |
| R03     | `shipmentSearchAttributes`, `parseShipmentProviderAttributes`                 | SQL guards both projections; current parity fixture uses parser-derived acceptance.             | Independently specified schema, scalar, UTF-16 and 1024-byte fixtures.                | Compare both predicates and parser, fixing only a reproduced SQL mismatch.                                                                   | VERIFICATION GAP    |
| R04     | `ShipmentAdapter.search`                                                      | One base population with active stage applied separately to page.                               | Combine advanced stage, weight, linkage, q, hidden and foreign rows.                  | Assert counts, exact IDs and ties using existing query.                                                                                      | VERIFICATION GAP    |
| R05     | `priceSchema`, `valueSchema`, `filterSchemas`, `shipmentSearchInput`          | Swagger describes general decimal strings and raw array size; runtime applies finer limits.     | Inspect emitted schema, runtime decimal parser and SDK generator.                     | Clarify documented constraints without narrowing accepted wire input. Preserve generator convention.                                         | VERIFICATION GAP    |
| R06     | `shipmentSearchBodyError`, `ErrorFilter`                                      | Exact Search route handles malformed and oversized body; timeout uses existing error mapping.   | Real HTTP validation, identity, timeout and subsequent recovery assertions.           | Extend integration and reuse error mapping.                                                                                                  | VERIFICATION GAP    |
| R07     | `shipmentSearchInput`, `normalizeShipmentSearchText`, `ShipmentSearchQuery`   | Date presets resolve in executable queries; text duplicates can require PostgreSQL.             | Audit call boundary and DB-dependent validation.                                      | Document PR2 handoff for validated wire configuration and preserved preset codes.                                                            | VERIFICATION GAP    |
| R08     | `ShipmentAdapter.search`, benchmark fixture                                   | Non-provider requests skip lateral attributes; unstructured queries skip operand normalization. | Compare warm p95 against recorded v2 thresholds and count/time SQL components.        | Keep production query unless a measured defect identifies a scoped correction.                                                               | VERIFICATION GAP    |
| R09     | `shipment-advanced-search-benchmark.cjs`                                      | Skewed owner workloads differ in size and request type.                                         | Compare one request, four same-owner and four mixed-owner on equivalent 10k data.     | Extend the existing runner with high-cost filters, exact fixture expectations and lock evidence.                                             | VERIFICATION GAP    |
| R10     | Retail SDK transport, Sharing source reads, `retail-browser-checks.mjs`       | POST is canonical. Retired GET is unavailable to a cached old client.                           | Inventory current calls and test same-revision browser and old-to-new recovery.       | Record coordinated rollout and refresh in deployment guidance.                                                                               | VERIFICATION GAP    |
| R11     | This task, v1/v2, API contract, testing and deployment docs                   | Initial evidence is recorded; remediation receipts remain pending.                              | SPEC/digest, exact command provenance, final hosted checkout.                         | Append evidence and update the canonical owners.                                                                                             | VERIFICATION GAP    |
| R12     | Implementation review skill and GitHub Actions                                | Earlier reviews and runs bind the original PR head.                                             | Independent review of the remediation and new checkout.                               | Verify final head, synthetic merge parents/tree and exact workflow jobs.                                                                     | VERIFICATION GAP    |
| R13     | GitHub main branch and rules APIs                                             | `protected: false`, effective rules `[]`, branch protection detail HTTP 403.                    | Verify with owner administration access.                                              | External merge blocker.                                                                                                                      | EXTERNAL BLOCKER    |

### Remediation reuse audit

| Component                 | Existing implementations                                                                                            | Domain owner                | Reuse alternatives                         | Selected approach                                    | Rationale                                       | Risks                                                 | Verification                                       |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------- | ------------------------------------------ | ---------------------------------------------------- | ----------------------------------------------- | ----------------------------------------------------- | -------------------------------------------------- |
| Provider attribute parity | `queries/shipment-search-attributes.queries.ts` and `domain/shipment.ts`                                            | Shipment                    | Guarded SQL, typed persisted projection    | Use existing lateral and strict parser               | Validate before comparisons without writes      | Invalid and missing overlap, JS/SQL boundary drift    | Exact parity and real page/count observations      |
| Search requests           | `application/shipment-search-input.ts`, `presentation/shipment-search.dto.ts`, Shared Shipment leaf, `DecimalValue` | Shipment and Shared         | Describe rules, duplicate validation logic | Reuse existing scalar policy and generated SDK       | One runtime contract and operator registry      | Misleading ranges, raw vs distinct size               | Contract tests and deterministic regeneration      |
| Scoped read               | `shipment.adapter.ts`, `queries/shipment-search.queries.ts` and `ShipmentReadPort`                                  | Shipment                    | One base predicate, separate count engine  | Keep one base and existing owner lock                | Exact totals and bound child reads              | Inadvertent authorization, count or concurrency drift | Exact PostgreSQL fixtures and query count          |
| Integration HTTP          | `shipment-integration.test.cjs`, `http.ts`, `OriginGuard`, existing disposable PostgreSQL setup                     | Testing and HTTP            | Existing fixture, parallel test server     | Reuse authenticated Nest and restricted runtime role | Real route behavior and canonical errors        | Timeouts, fixture leakage                             | Verify headers, stable error envelope and recovery |
| Benchmark and rollout     | `shipment-advanced-search-benchmark.cjs`, `retail-browser-checks.mjs`, Workspace browser runners                    | Testing, Web and Operations | Extend helpers, separate runner            | Extend existing fixtures where required              | Comparable workloads and true consumer behavior | Overstated cache/skew evidence                        | Warm samples, plans and browser compatibility      |

No new write aggregate, database interface, schema, dependency, permission or
Web UI is selected. Preserve the existing actor lock and read-only path.
Risk gates are malformed stored data and rollout skew. For R01, option A
would make corruption ineligible even for missing predicates and would change
the documented interpretation of unusable values. Option B would maintain
strict failure with a consistent affected-query scope, at the cost of a wider
failure radius, extra checks and possible latency. Neither requires a schema
migration; any new failure/exclusion policy needs a documented product
resolution. Record measured outcomes and continue the independent work.

Documentation Impact remains REQUIRED. API contract owns wire constraints,
Testing owns reproducibility, Deployment owns same-revision rollout and this
task owns findings, handoff, evidence and scope. R07 records reuse for a future
consumer. PR2 remains outside this PR. Run restricted PostgreSQL first, then
contract/HTTP, performance and rollout, full gates and independent review.

### PR2 handoff

Persist validated wire configuration (`filters`, `quickFilter`, `q`) and
retain dynamic preset codes. `ShipmentSearchQuery` is an executable request
with resolved date boundaries and is unsuitable for persistence. Reuse
Shipment application validation and the database-backed canonical text
normalization needed for duplicate detection and distinct set limits.
Validate saved configuration without executing a Shipment search. Defer any
extraction until a saved-filter consumer calls for it.

### Remediation evidence

| Claim                                                | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                              | Date       | Result |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Current PR and SPEC provenance                       | `gh api repos/dinhphuquy2k1/nexora/pulls/93`, `sha256sum` on owner attachment and v1/v2, and `git diff --check 2b1183f4 1700127e`. Exact IDs and digests are recorded above.                                                                                                                                                                                                                                                          | 2026-12-15 | PASS   |
| Corrupt-provider page/count consistency              | RED on 1700127 with the restricted PostgreSQL fixture. `freightUnitPrice.isMissing` observed 200, 500, 200 for pages 1, 2 and 99. Both missing predicates count six, including three corrupt envelopes, while positive and negative comparisons continue to exclude corruption. Moving a corrupt row to the first page moves the failure. Responses reveal no raw provider attributes.                                                | 2026-12-15 | FAIL   |
| Provider parser parity and exact Search population   | `node --test integration/shipment-integration.test.cjs` from `apps/api` with PostgreSQL 17.11 and `nexora_app`. 33/33 passed after the parity and exact-result fixtures, including 1024/1025 normalized UTF-8 bytes and all date field mappings and presets.                                                                                                                                                                          | 2026-12-15 | PASS   |
| Independent operator registry and generated contract | `pnpm contracts:generate`; `node --test apps/api/test/shipment/advanced-search.test.cjs apps/api/test/shipment/contracts.test.cjs apps/api/test/http.test.cjs` passed 35/35. Swagger 11.4.7 class-level `ApiSchema` supports name/description only. Body strictness remains runtime-enforced. openapi-typescript 7.13.0 defaults `defaultNonNullable` to true and generates required SDK keys for optional wire fields with defaults. | 2026-12-15 | PASS   |
| Main branch enforcement                              | `gh api repos/dinhphuquy2k1/nexora/branches/main` returned `protected: false`, the effective branch rules endpoint returned an empty array, and the detailed protection endpoint returned 403. External merge blocker requires owner action.                                                                                                                                                                                          | 2026-12-15 | FAIL   |

| Exact regression and matched benchmark | `NEXORA_097_SEARCH_BENCHMARK=1 NEXORA_097_SEARCH_BASELINE_API=<isolated base apps/api> node --test integration/shipment-integration.test.cjs` from `apps/api` using PostgreSQL 17.11 and `nexora_app`. 35/35 passed. Includes exact operator/count/pagination, HTTP 400/413/403/401, safe lock timeout and recovery, Search with Sync/Assignment overlap, paired GET/POST, and four 10k-owner workloads. This suite characterizes the unresolved corrupt-provider defect. | 2026-12-15 | PASS |
| Request budget boundaries | `node --test apps/api/test/shipment/advanced-search.test.cjs apps/api/test/shipment/contracts.test.cjs apps/api/test/http.test.cjs` passed 36/36 after adding raw operands, UTF-16 and condition count boundary assertions. | 2026-12-15 | PASS |

### Matched benchmark characterization before the R01 change

Cloud host, Node 24.19.0, PostgreSQL 17.11, Intel Xeon Platinum 8573C with a
4-CPU quota and about 18,008 MiB reported memory. Four owners with 10,000
synthetic roots each. Warm p50/p95 in milliseconds, 20 paired GET/POST
samples per equivalent case on one PostgreSQL database. The baseline API
was built from `2b1183f43bdc26e1cb6e2cbf2029e07978f9431a`. Each pair asserted
exact ordered UUIDs, page metadata and stats.

| Common read           | GET baseline p50/p95 |    POST p50/p95 |
| --------------------- | -------------------: | --------------: |
| Default               |        23.29 / 35.89 |   23.71 / 29.17 |
| Tracking quick search |      216.36 / 364.80 | 102.39 / 150.22 |
| Active stage          |        38.13 / 57.03 |   29.39 / 55.89 |
| Customer scope        |        18.31 / 37.90 |   19.71 / 38.02 |
| Deep page             |        47.73 / 54.33 |   53.73 / 70.42 |

| POST workload                                                   | Samples |         p50/p95 |
| --------------------------------------------------------------- | ------: | --------------: |
| Matched single request                                          |      20 |  99.66 / 107.56 |
| Matched four same-owner requests                                |      80 | 264.65 / 462.55 |
| Matched four distinct owners                                    |      80 | 169.22 / 206.13 |
| 24 conditions with broad search and negative product predicates |      20 | 490.24 / 568.90 |
| Typed provider date and freight                                 |      20 |  93.57 / 111.88 |
| Complex zero result                                             |      20 | 509.19 / 580.98 |

The common p95 regression and absolute budgets in v2 passed. The first wave
was excluded from warm samples. The fixture did not control cold caches.
The phase profiles measured 8 adapter statements for default and Customer
scope, 9 with normalization and a nonempty page, and 5 for empty structured
text. Default/Customer p95 actor lock was 1.51/1.41 ms, page 2.05/2.02 ms,
grouped counts 8.60/1.45 ms and child reads 5.52/7.16 ms. Operand
normalization was absent in both. The matched mixed load measured 1.22 ms
p95 operand normalization. Grouped-count `EXPLAIN ANALYZE BUFFERS` hit
1,074/31 buffers for default/Customer, and 119,333/116,421 for the
near-limit/zero product workloads, with zero shared reads in warm plans.
A held actor lock produced a visible PostgreSQL waiter after 100 ms,
132 ms completed latency after release, expected timeout at 3,013 ms and
successful retry in 25 ms. Zero unexpected benchmark errors were recorded.
The test database evidence leaves production SLA and further read/lock
architecture outside this PR.

### Option A correctness

| Claim                                | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Date       | Result |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Owner decision and immutable binding | Owner selected option A on 2026-12-15. The amendment was committed and published at `2c915148dfcba28c05cbd7fd42acc6957365ce4a`, and local PR-to-task binding passed before SQL edits.                                                                                                                                                                                                                                                                                              | 2026-12-15 | PASS   |
| R01 GREEN and retained strict reads  | Signed disposable `node --test integration/shipment-integration.test.cjs` from `apps/api`, PostgreSQL 17.11 with `nexora_app` and `nexora_sync`, passed 34/34. For `freightUnitPrice.isMissing`, pages contain C,D then E. For `providerCreatedAt.isMissing`, they contain B,C then E. Page 99 is empty with the same total of three and the same canonical stage counts. Moving a corrupt row first leaves provider results stable. Detail and unfiltered Search return safe 500. | 2026-12-15 | PASS   |
| Option A parser parity               | The same signed run checked 29 independently specified provider-envelope vectors and retained the original HTTP parity cases. Independent review separately checked 155 synthetic CTE vectors against the same PostgreSQL version. The real stored-data CHECK excludes a numeric version that only rounds to 1 in JavaScript.                                                                                                                                                      | 2026-12-15 | PASS   |

### Remediation scope inventory

| File                                                                                 | Finding           | Reason and design reference                                                                | Verification                                      |
| ------------------------------------------------------------------------------------ | ----------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| `apps/api/src/shipment/infrastructure/queries/shipment-search-attributes.queries.ts` | R01               | Apply owner-approved invalid envelope exclusion via the shared provider-only lateral join. | RED/GREEN with restricted PostgreSQL              |
| `docs/tasks/design-reviews/NEXORA-097-rev-2026-12-15-provider-corruption.md`         | R01, R11          | Immutable amendment records the selected scope and alternatives.                           | Raw SHA-256 and task/PR binding                   |
| `apps/api/src/shipment/presentation/shipment-search.dto.ts`                          | R05               | Describe existing SPEC §4/v2 scalar and limit rules.                                       | Contract generation and tests                     |
| `apps/api/openapi/openapi.json`                                                      | R05               | Generated OpenAPI from Search DTO.                                                         | `pnpm contracts:check`                            |
| `packages/sdk/src/generated/api.ts`                                                  | R05               | Regenerated SDK metadata.                                                                  | `pnpm contracts:check`                            |
| `apps/api/test/shipment/advanced-search.test.cjs`                                    | R02, R05          | Independent SPEC §3.2 operator and v2 request budget tests.                                | Native targeted tests                             |
| `apps/api/test/shipment/contracts.test.cjs`                                          | R05               | Assert emitted Search limits and defaults.                                                 | Native targeted tests                             |
| `apps/api/integration/shipment-integration.test.cjs`                                 | R01–R04, R06, R09 | SPEC §§3–5/8 exact results, parity, failure/recovery and existing benchmark invocation.    | Restricted PostgreSQL                             |
| `apps/api/integration/fixtures/shipment-advanced-search-benchmark.cjs`               | R08–R09           | SPEC §8.2 same-database baseline and equivalent 10k-owner measurements.                    | Opt-in PostgreSQL benchmark                       |
| `docs/architecture/api-contract.md`                                                  | R05               | Canonical existing wire rules.                                                             | `pnpm docs:check`                                 |
| `docs/operations/testing.md`                                                         | R08–R09           | Canonical benchmark invocation and provenance.                                             | `pnpm docs:check` and actual benchmark            |
| `docs/operations/deployment.md`                                                      | R10               | SPEC §8.3 coordinated rollout and old-tab recovery.                                        | Authenticated rollout smoke and `pnpm docs:check` |
| `docs/tasks/active/NEXORA-097-advanced-shipment-search.md`                           | R01–R13           | Governance, evidence, scope and PR2 handoff.                                               | `pnpm preflight:check` and PR binding             |

The owner resolved the R01 PLAN ISSUE by selecting option A on 2026-12-15. The amendment records the precise provider-filter eligibility change. The RED receipt remains historical evidence. Final HEAD and checkout receipts belong to PR #93. Main enforcement remains an external owner gate.

### Option A performance recheck

The same signed PostgreSQL command with `NEXORA_097_SEARCH_BENCHMARK=1`
and the isolated baseline API repeated the 20-sample paired comparisons.
GET → POST warm p95 in ms was 30.42 → 28.18 (default), 235.17 → 157.39
(tracking), 30.69 → 28.45 (active stage), 26.33 → 39.79 (Customer scope),
and 60.74 → 51.32 (deep page). Matched single/same-owner/mixed-owner p95
was 118.41/440.58/197.14 ms. Near-limit product, provider date+price, and
complex zero p95 was 587.30/123.86/530.23 ms. All measured budgets passed.
The typed provider workload's p95 moved from 111.88 to 123.86 ms across runs.
These two runs characterize the final guarded projection without isolating
that difference as a causal cost. Grouped-count warm plans recorded zero
shared reads. Adapter statement counts stayed at 8 for default/Customer,
9 for structured text with a nonempty page and 5 for the complex zero case.
The suite passed 35/35 with no unexpected benchmark errors. PostgreSQL
recorded a blocked request at 100 ms, 135 ms elapsed after release, a
3,024 ms expected lock timeout and recovery in 27 ms.
