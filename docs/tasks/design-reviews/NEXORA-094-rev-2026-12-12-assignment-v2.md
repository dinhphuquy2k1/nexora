# NEXORA-094 · Settle an original observation after a returned API error

Task ID: NEXORA-094
Classification: SIGNIFICANT
Task Reference: docs/tasks/active/NEXORA-094-retail-customer-assignment.md
Plan revision: rev-2026-12-12-assignment-v2
Design Snapshot: docs/tasks/design-reviews/NEXORA-094-rev-2026-12-12-assignment-v2.md
Reviewed baseline: fdc3a4bf9d6418ef6f0657f9366271cc55e886f7
Documentation Impact: REQUIRED

This amendment incorporates [v1](./NEXORA-094-rev-2026-12-12-assignment-v1.md).
The confirmed 42501 reproduction established that Nexora's centralized filter
returns a completed HTTP 500 after the assignment handler's awaited transaction
has rejected. The trusted same-origin response carries the generated UUID in the
JSON envelope and the matching x-request-id header. Once the existing detail GET
observes the original linkage following that response, a new deliberate command
can use the fresh snapshot. The HTTP 500 still says nothing about whether a
shipment transition committed before the application response failed.

## Design Review & Reuse Decision

| Component                   | Existing implementations                                                                                      | Domain owner              | Reuse alternatives                                                     | Selected approach                                                                                                              | Rationale                                                                             | Risks                                                                                                                          | Verification                                                                                                      |
| --------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| Completed response evidence | apps/api/src/http.ts request ID and envelope, apps/web/features/retail-packages/api.ts generated SDK Response | HTTP transport and Retail | Trust any 5xx, inspect only error text, or verify a matched request ID | Use exact HTTP 500, INTERNAL_ERROR, and matching generated UUID in the header and body                                         | The canonical assignment handler awaits its transaction before emitting that envelope | Generic proxy responses, body-only errors and transport interruption provide no completion evidence                            | Loopback HTTP RED and GREEN with matching and mismatched headers                                                  |
| Original linkage            | apps/web/features/retail-packages/useShipmentCustomerAssignment.ts and its receipt                            | Retail                    | Block all original reads or settle when the response completed         | Reuse the authoritative read and receipt to reopen editing when the original linkage is observed after the correlated response | A fresh, user-initiated command can recover the real database failure without replay  | Concurrent changes still require the existing expected snapshot and confirmation. Epoch and read identity remain authoritative | Chromium verifies one POST and one GET, unavailable-read retention, no success notification, and deliberate retry |

The POST outcome remains unknown. A malformed success, proxy error, timeout,
dropped response, or 500 with unavailable/mismatched request ID retains the
original-linkage guard. A failed read continues to require local GET retry.
The already-observed target and changed-linkage cases retain v1 settlement.
Fresh reassignment clears prior confirmation and needs a new explicit
confirmation. Keep the public API/SDK schema, database, role grants, and request
serialization. Retain the PR's original NEXORA-092 metadata and prior evidence.

Before code, extend the loopback and browser fixtures for a completed 500
followed by original linkage. Observe RED, implement the smaller metadata and
controller change, then run the browser, authenticated PostgreSQL and exact-head
quality gates.
