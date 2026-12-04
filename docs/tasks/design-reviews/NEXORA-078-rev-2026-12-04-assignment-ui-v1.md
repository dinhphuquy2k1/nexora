# NEXORA-078 — Shipment Customer Assignment UI review

## 1. Task metadata

Task ID: NEXORA-078
Classification: SIGNIFICANT
Plan revision: rev-2026-12-04-assignment-ui-v1
Reviewed baseline: 8606a520cf443f9f68107924a239ea467cb25b3d
Documentation Impact: REQUIRED

## 2. Requirements and boundary

Retail supports one or more Shipment UUIDs, an active Customer UUID, a
reviewable plan, explicit reassignment confirmation and a single atomic
command. Link filtering is authoritative. Provider, sharing and unlink remain
outside the assignment feature.

## 3. Canonical owners

Frontend architecture owns UI coordination. API Contract and Shipment own
transport and domain invariants. The reusable registry owns picker composition.
Existing Design System primitives define the interaction and layout floor.

## 4. Existing code references

Inspected Retail api, response, query, useShipmentRead, list-state, table,
CustomerCell and list page. Customer api and useCustomerRead already implement
search and keyed request fencing. The SDK already publishes POST assignment
and GET hasCustomer. Overlay, Checkbox, SearchInput, Button and Toast are
available at Tier A.

## 5. Reuse audit

| Component       | Existing implementation                          | Domain owner         | Alternatives                            | Selection                                  | Rationale                                        | Risk                      | Verification              |
| --------------- | ------------------------------------------------ | -------------------- | --------------------------------------- | ------------------------------------------ | ------------------------------------------------ | ------------------------- | ------------------------- |
| Transport       | Retail api.ts, response.ts, workspace-client.ts  | Shipment Web and SDK | New fetch or existing SDK               | Extend existing                            | Session and same-origin policy                   | Malformed HTTP success    | Strict decoder tests      |
| Customer Picker | Customer api.ts, useCustomerRead.ts, SearchInput | Customer Web         | Per-dialog requests or shared picker    | Reuse keyed hook in one picker             | Stable UUID selection and cancellation           | Stale search              | Picker and browser cases  |
| Single and bulk | Overlay and Retail page                          | Retail Web           | Separate orchestration or common dialog | One feature dialog and mutation owner      | Shared confirmation and recovery                 | Duplicate requests        | Policy and keyboard tests |
| Selection       | Retail authoritative list, Checkbox              | Retail Web           | Global store or scoped page state       | Scope-owned UUID snapshots                 | Page retention without persistence               | Stale scopes, batch limit | Pure selection tests      |
| Revalidation    | useShipmentRead and Retail list refresh          | Retail Web           | New cache or current owner              | Existing refresh with bounded detail reads | Backend truth remains authoritative              | Unknown outcome           | Read-only reconciliation  |
| Link filter     | Retail URL and SDK list query                    | Retail Web           | Client row filtering or server query    | Strict hasCustomer param                   | Correct filtered pagination and unfiltered stats | False omitted             | URL and API tests         |

## 6. Trade-offs

A common dialog shares selection and confirmation logic while single mode
allows the one intended replacement. DOM listbox inside the native Overlay
keeps focus and layering local. Bounded sequential reads limit concurrency
after uncertain POST outcomes.

## 7. Design and Tactical DDD

Shipment owns its one optional Customer link and expected-current-ID
concurrency. Customer owns active target eligibility. UI snapshots and pure
intent classifications are view state, not a second aggregate or authorization
policy. Send the SDK DTO once and interpret only validated server results.

## 8. Safety and performance

Use an immediate in-flight ref lock, session epoch fence and unmount cleanup.
Use target, mode and exact submitted snapshot for confirmation identity.
Reconcile by Shipment UUID reads, classify observed state, and require explicit
review before a new command. Existing client owns 401 handling. The current
expected-ID contract has the documented ABA limitation. Scope changes discard
selection, and the 100 limit is all or nothing.

## 9. Compatibility

Keep backend schema, transport and ownership, shared control props, Customer
links, native mobile tracking and existing pagination/sticky behavior. Reuse
the approved production route and fixture sources for regression evidence.

## 10. Test plan

RED then GREEN for pure plan/selection, query and response validation. Verify
real SDK transport, lost response, conflict, read failures, browser keyboard,
desktop/mobile selection and the existing migrated integration suite.

## 11. Governance

Close predecessors in the first commit. Bind this snapshot by raw SHA-256 to
the active task and PR metadata. Synchronize canonical docs, run complete
quality and verify final hosted checkout. Independent review remains separate.

## 12. Open plan issues

Approved visual prototype ZIP is unavailable. Compare with the verified
Retail baseline and keep source fidelity pending. Owner visual acceptance is
tracked separately in NEXORA-079.
