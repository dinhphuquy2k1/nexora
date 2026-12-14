# NEXORA-097 · Advanced Shipment Search

Status: VERIFICATION PENDING
Capability: IMPLEMENTED
Verification: PARTIALLY VERIFIED

## Design Review & Reuse Decision

Task ID: NEXORA-097
Task Reference: docs/tasks/active/NEXORA-097-advanced-shipment-search.md
Classification: SIGNIFICANT
Plan revision: rev-2026-12-14-advanced-search-v1
Reviewed baseline: 2b1183f43bdc26e1cb6e2cbf2029e07978f9431a
Design Snapshot: docs/tasks/design-reviews/NEXORA-097-rev-2026-12-14-advanced-search-v1.md
Design SHA-256: 8fbe6c99af411cad2929609ae412538d9cffef4b29ce875410e983612a329c06

The [versioned design](../design-reviews/NEXORA-097-rev-2026-12-14-advanced-search-v1.md)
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

Shipment domain, API contract, Workspace read transport and testing guidance
own the changes. Run canonical documentation and contract checks.

## Evidence

| Claim                           | Evidence                                                                                                                                                    | Date       | Result |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Baseline and contract inventory | Read-only inspection at main 2b1183f43bdc26e1cb6e2cbf2029e07978f9431a, SPEC, PR1 brief, merged PR #92, NEXORA-096, and consumer matrix in the bound design. | 2026-12-14 | PASS   |
