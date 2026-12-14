# NEXORA-096 · Batched Shipment Sharing reads

Status: PLANNED
Capability: PLANNED
Verification: NOT VERIFIED

## Scope and ownership

[NEXORA-095](NEXORA-095-multi-customer-shipment-sharing.md) measured `2C`
GETs for Customer preparation and `S + 2C` for Retail. Here `C` is the
number of distinct linked Customers and `S` is the number of distinct
selected Shipments. The Retail 100-distinct-Customer case timed out after
20 seconds with 250 ms added per GET. Shipment and Customer maintainers
own their read projections and authorization. The Workspace and SDK
maintainers review integration, and Product approves limits and rollout.

## Proposed design

- Extend the owning read models to project only the fields needed for
  preparation. Compare bounded Shipment and Customer bulk readers against
  a single purpose-built preparation read. Prefer one consistent
  owner-scoped snapshot if separate reads cannot preserve identity, linkage
  and count consistency. Define response bounds and status semantics in the
  implementation design before approving an endpoint or changing a contract.
- Resolve exact Shipment UUIDs, derive their same-owner Customer UUIDs, and
  read Customer identity plus eligible Shipment counts set-wise. For Customer
  entry, resolve only the explicitly selected Customers. Maintain separate
  states for authorized zero, unavailable identities and unknown or
  conflicting counts. Foreign and hidden records must use the same
  unavailable semantics as missing records.
- Preserve exact fixed UUIDs and generation fencing. Keep preview pagination
  lazy and owner-scoped. Compare indexed literal search and count plans on
  large and skewed datasets before changing search or indexes.
- Profile the current exclusive user-row lock with real overlap. Evaluate
  shorter transactions and compatible lock modes only with evidence for
  actor revocation, owner consistency, pagination and assignment ordering.
  Reuse the existing SDK, Workspace session handling and Share admission.
- Treat link issuance and durable Assignment idempotency as distinct
  product and transaction decisions.

## Acceptance criteria

- Document hard request and response bounds, chunking and retry, and
  authorize any additive OpenAPI and SDK contract before implementation.
- Verify owner isolation, authenticated revocation, nested child scope,
  hidden and missing Shipments, filtered page/count consistency, literal
  search, zero/unknown distinctions, fixed selection and stale-session
  rejection using PostgreSQL and the authenticated browser.
- Measure 1, 10, 50 and 100 distinct selections and same-Customer selections
  on representative data under normal and 250 ms-per-request conditions.
  Record browser click-to-Configure p50/p95, request count, SQL statements,
  rows examined, query duration and lock wait. Include four simultaneous
  same-owner and mixed-owner large-customer searches. Demonstrate
  request counts that grow with chunks instead of selected IDs, then agree
  release thresholds against the 20-second deadline.
- Document compatibility during rollout and remove temporary fallback paths
  once the approved migration completes.

## Documentation Impact

Documentation Impact: NONE

### Reason

This proposed task records deferred work. The implementation plan will
identify canonical documentation when the contract and rollout are approved.

## Evidence

| Claim                   | Evidence                                                                                                                                           | Date       | Result |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Existing workload audit | PR #92 verified 150 GETs for 50 distinct Retail Customers and a deadline at 100. This evidence establishes the baseline workload for the proposal. | 2026-12-14 | PASS   |
