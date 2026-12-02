# Shipment Customer Assignment Backend

Task ID: NEXORA-076
Classification: SIGNIFICANT
Plan revision: rev-2026-12-02-shipment-customer-assignment-v1
Reviewed baseline: 215413ce223d911b076a69238075f97e60207eb8
Documentation Impact: REQUIRED

Shipment owns the command and existing customer FK. The aggregate consistency
boundary is each visible Shipment root. The batch applies the same pure
transition policy to locked roots and commits atomically. Customer contributes
minimal locked eligibility facts. Customer addresses, Shipment children and
provider payloads do not participate in the write. UUIDs and strict records
reuse existing validation. Expected Customer compares current linkage, with
the documented limitation that it cannot detect ABA.

| Component   | Existing implementations                               | Domain owner    | Reuse alternatives               | Selected approach                          | Rationale                                | Risks                      | Verification                        |
| ----------- | ------------------------------------------------------ | --------------- | -------------------------------- | ------------------------------------------ | ---------------------------------------- | -------------------------- | ----------------------------------- |
| Read        | shipment.adapter.ts root and grouped child projections | Shipment        | Separate lookup or JOIN          | Owner-scoped LEFT JOIN                     | Bounded read queries                     | Legacy foreign links       | Fail closed, list/detail assertions |
| Search      | shipment.input.ts and PhoneNumber                      | Shipment/common | New search service or scoped SQL | Existing parser and EXISTS                 | Preserve literal matching and row counts | Stats scope drift          | Parser and read scenarios           |
| Command     | shipmentRecord, shipmentId, ShipmentError              | Shipment        | New validator or reuse           | Shared strict parser and pure policy       | Same single/bulk contract                | Snapshots and confirmation | Unit and HTTP tests                 |
| Persistence | ShipmentAdapter transaction, existing FK               | Shipment        | Pool per port or one adapter     | useExisting alias and set-based UPDATE     | Reuse owner authorization and atomicity  | Concurrency and visibility | SQL and real HTTP tests             |
| Permissions | provision-runtime.mjs ACL reset                        | Database        | Table grant or narrow columns    | Three API UPDATE columns                   | Preserve provider custody                | Stale column grants        | Signed shipment-sql tests           |
| Transport   | ShipmentController, OriginGuard and OpenAPI generator  | API             | Separate routes or one batch     | POST customer-assignment and generated SDK | Consistent envelope                      | Compatibility fixtures     | Contract generation and quality     |

Owner lock precedes Customer lock, then visible Shipment locks sorted by ID.
Missing, foreign and hidden resources return uniform 404. Inactive target,
stale snapshot and unconfirmed reassignment return 409. Integrity failure rolls
back. Reads reject corrupt foreign links through the safe internal error.
A scoped EXISTS query avoids duplicate roots. Stage and link filters select list
and pagination while stage stats remain scoped to owner, visibility and search.
No UI, unlink, stats expansion, migration, provider or Worker changes.

Verification starts with parser and policy tests, then HTTP integration,
restricted-role SQL and canonical quality. Existing signed suite validates
database grants. Update Shipment, Customer, API and database documentation.
