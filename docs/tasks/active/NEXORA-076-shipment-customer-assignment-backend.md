# NEXORA-076 — Shipment Customer Assignment Backend

Status: VERIFICATION PENDING
Capability: IMPLEMENTED
Verification: PARTIALLY VERIFIED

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

| Claim                               | Evidence                                                                                                        | Date       | Result |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Shipment parser, policy and OpenAPI | node --test apps/api/test/shipment/customer-assignment.test.cjs apps/api/test/shipment/contracts.test.cjs (8/8) | 2026-12-02 | PASS   |

## Acceptance

Strict batch validation, consistent outcomes, atomic locking, fresh Customer
projection, correct filtered pagination, least privilege and exact-source CI.
