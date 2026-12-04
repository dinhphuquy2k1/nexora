# NEXORA-076 — Shipment Customer Assignment Backend

Status: COMPLETED
Capability: IMPLEMENTED
Verification: VERIFIED

## Scope

Ship single/bulk assignment, Customer read projection, search and linked filter.
Preserve provider ownership, Customer CRUD, stats and existing schema.

## Design Review & Reuse Decision

Task ID: NEXORA-076
Classification: SIGNIFICANT
Plan revision: rev-2026-12-02-shipment-customer-assignment-v1
Reviewed baseline: 215413ce223d911b076a69238075f97e60207eb8
Design Snapshot: docs/tasks/design-reviews/NEXORA-076-rev-2026-12-02-shipment-customer-assignment-v1.md
Design SHA-256: 1ccf5cfbf8a8ce7b898719599d89a8d5612758af7af3b4a02ed455661901ef65

| Component   | Existing implementations                               | Domain owner    | Reuse alternatives               | Selected approach                          | Rationale                                | Risks                      | Verification                        |
| ----------- | ------------------------------------------------------ | --------------- | -------------------------------- | ------------------------------------------ | ---------------------------------------- | -------------------------- | ----------------------------------- |
| Read        | shipment.adapter.ts root and grouped child projections | Shipment        | Separate lookup or JOIN          | Owner-scoped LEFT JOIN                     | Bounded read queries                     | Legacy foreign links       | Fail closed, list/detail assertions |
| Search      | shipment.input.ts and PhoneNumber                      | Shipment/common | New search service or scoped SQL | Existing parser and EXISTS                 | Preserve literal matching and row counts | Stats scope drift          | Parser and read scenarios           |
| Command     | shipmentRecord, shipmentId, ShipmentError              | Shipment        | New validator or reuse           | Shared strict parser and pure policy       | Same single/bulk contract                | Snapshots and confirmation | Unit and HTTP tests                 |
| Persistence | ShipmentAdapter transaction, existing FK               | Shipment        | Pool per port or one adapter     | useExisting alias and set-based UPDATE     | Reuse owner authorization and atomicity  | Concurrency and visibility | SQL and real HTTP tests             |
| Permissions | provision-runtime.mjs ACL reset                        | Database        | Table grant or narrow columns    | Three API UPDATE columns                   | Preserve provider custody                | Stale column grants        | Signed shipment-sql tests           |
| Transport   | ShipmentController, OriginGuard and OpenAPI generator  | API             | Separate routes or one batch     | POST customer-assignment and generated SDK | Consistent envelope                      | Compatibility fixtures     | Contract generation and quality     |

## Domain Invariants and Tactical DDD boundaries

Shipment is the write owner. Each visible Shipment root has at most one
Customer link. The batch checks locked Customer eligibility and all expected
linkage facts before updating. Customer addresses and Shipment children stay
outside the aggregate mutation. Core Shipment policy uses pure facts and
shared vocabulary. Infrastructure owns the owner-first transaction and
provider persistence continues to own its existing columns.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

Shipment assignment, nullable Customer projection, literal search and link
filter, owner-first concurrency, and the three-column API UPDATE grant.

### Canonical owners

Shipment and Customer domain documents own lifecycle rules. API contract owns
HTTP and generated SDK semantics. Database architecture owns runtime ACLs.

### Documentation verification

Run docs and Preflight checks, generate and check OpenAPI/SDK, and retain
exact-source CI receipts in the PR description.

## Evidence

| Claim                                                   | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Date       | Result |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- | ------ |
| Shipment parser, policy and OpenAPI                     | node --test apps/api/test/shipment/customer-assignment.test.cjs apps/api/test/shipment/contracts.test.cjs (8/8)                                                                                                                                                                                                                                                                                                                                                                      | 2026-12-02 | PASS   |
| Reviewed source local quality                           | `pnpm quality` on `cda0dc8cf1e278b7ad3c5f71e9c6df06e1510818`; format, lint, typecheck, tests, contracts and build                                                                                                                                                                                                                                                                                                                                                                    | 2026-12-02 | PASS   |
| Reviewed source native Shipment HTTP                    | PostgreSQL 17.11 disposable instance, `node --test integration/shipment-integration.test.cjs` from apps/api; 24/24 on `cda0dc8`                                                                                                                                                                                                                                                                                                                                                      | 2026-12-02 | PASS   |
| Reviewed source hosted governance                       | [Preflight 46802995981](https://github.com/dinhphuquy2k1/nexora/actions/runs/46802995981) job 143193908385, source `cda0dc8`, checkout `67f307e`                                                                                                                                                                                                                                                                                                                                     | 2026-12-02 | PASS   |
| Reviewed source hosted Sync                             | [Sync Targeted 46802996183](https://github.com/dinhphuquy2k1/nexora/actions/runs/46802996183) job 143193997893, source `cda0dc8`, checkout `67f307e`                                                                                                                                                                                                                                                                                                                                 | 2026-12-02 | PASS   |
| Reviewed source hosted Foundation and signed privileges | [Foundation 46802995989](https://github.com/dinhphuquy2k1/nexora/actions/runs/46802995989) Development 143194453543 and gate 143202034449; actual checkout `67f307e05ca3ead28c3880ed6fa4103c65b3f956`. Signed privilege subtest passed at 03:44:15 UTC, aggregate at 03:49:50 UTC                                                                                                                                                                                                    | 2026-12-02 | PASS   |
| Review remediation local focused tests                  | Candidate worktree against `cda0dc8`; `node --test apps/api/test/shipment/{customer-assignment,read,services-read,contracts}.test.cjs` 17/17; `pnpm contracts:generate` and `pnpm contracts:check` leave both generated files byte-identical                                                                                                                                                                                                                                         | 2026-12-02 | PASS   |
| Review remediation local genuine HTTP                   | Candidate worktree against `cda0dc8`; PostgreSQL 17.11 disposable fixture, `node --test integration/shipment-integration.test.cjs` from apps/api, 27/27; 100/101, injected AFTER UPDATE rollback, matrix and AppModule alias/client identity                                                                                                                                                                                                                                         | 2026-12-02 | PASS   |
| PR #76 merged and closed under Rule A                   | PR #76 (`https://github.com/dinhphuquy2k1/nexora/pull/76`, head `97294b55172c9e5f0a7b80c8a4951f5540b7a0e2`) merged into `main` at `0d797bed57d081519601a3f2848c96fefb5b5417` (`2026-12-02T06:17:22Z`). Post-merge `main` Foundation `46823484355` (`fast-static` `143262696721`, `development-quality` `143262696711`, `release-operations` `143262696290`, `docker-foundation` `143269356651`) and `Preflight` `46823484454` passed. Closed under TASK_WORKFLOW §1.7 in NEXORA-079. | 2026-12-04 | PASS   |

## Acceptance

Strict batch validation, consistent outcomes, atomic locking, fresh Customer
projection, correct filtered pagination, least privilege and exact-source CI.

## Review remediation against cda0dc8

Keep design v1. The public contract, authorization model and owner-first
transaction remain within the recorded design. Reuse the existing parser,
write port, AppModule alias, and authenticated disposable Shipment harness.

1. Exercise batch boundaries in the parser and through genuine HTTP.
2. Inject a fixture-scoped PostgreSQL AFTER UPDATE failure and verify rollback.
3. Verify the search/stage/link matrix, pagination, literal tokens and stable stats.
4. Share the assignment batch limit between validation and Swagger.
5. Carry trusted actor identity separately from owner scope for attribution.
6. Verify production provider/client identity and Nest alias teardown.
7. Clarify historical/current contract sections and reconcile verification evidence.

Documentation Impact is REQUIRED. Verify focused tests, PostgreSQL 17.11
integration, contracts, full local quality and final-source Foundation.

Local canonical Docker remains unavailable within the rootless VFS disk budget.
Final-source hosted evidence and independent review are recorded in PR #76 as
they become available. Earlier native receipts identify their own checkout.
