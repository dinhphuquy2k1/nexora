# NEXORA-077 — Customer Column & Customer Actions Menu Migration

Status: VERIFICATION PENDING
Capability: IMPLEMENTED
Verification: PARTIALLY VERIFIED

## Design Review & Reuse Decision

Task ID: NEXORA-077
Classification: SIGNIFICANT
Plan revision: rev-2026-12-03-retail-customer-column-v1
Design Snapshot: docs/tasks/design-reviews/NEXORA-077-rev-2026-12-03-retail-customer-column-v1.md
Design SHA-256: e28bc3bf943e01bed549265aebb50e710b497324845ffeb070977833920df4da
Reviewed baseline: 0d797bed57d081519601a3f2848c96fefb5b5417

| Component       | Existing implementations                   | Domain owner  | Reuse alternatives                     | Selected approach                           | Rationale                                    | Risks                           | Verification                     |
| --------------- | ------------------------------------------ | ------------- | -------------------------------------- | ------------------------------------------- | -------------------------------------------- | ------------------------------- | -------------------------------- |
| Projection      | retail response.ts, SDK, shared validation | Shipment read | Reuse or add transport model           | Shared UUID and status in List/Detail guard | One wire contract                            | Missing and mismatched data     | Malformed response tests         |
| Column and cell | Retail picker/table, Button and Next Link  | Retail Web    | Reuse or replace table                 | Extend registry and render feature cell     | Maintain column geometry and route semantics | Dense layout                    | Desktop/mobile Chromium          |
| Disclosure      | Account disclosure and useDismissable      | Retail Web    | Reuse hook or duplicate event handlers | Single measured body portal                 | Preserve focus and escape clipping           | Stale anchor and viewport       | Lifecycle and positioning checks |
| Phone           | customerApi.get and workspace client       | Customer read | Eager reads or on demand               | Abortable menu-only request                 | Avoid per-row fetch and stale data           | Rapid switch and session expiry | Same-name and request checks     |

See the versioned snapshot for source fidelity, scope and PLAN ISSUEs.

## Domain Invariants and Tactical DDD boundaries

Shipment owns its nullable Customer link and projection. The Web receives the
complete pair and rejects malformed responses. Customer owns Detail and the
phone. The workspace server and APIs retain current authentication and owner
scope. Web presentation has no assignment command or sharing state.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

Retail presents the validated Customer projection and menu. The menu reads
Customer Detail only while it is open and preserves unavailable actions.

### Canonical owners

[Frontend architecture](../../architecture/frontend.md#retail-shipment-customer-column--nexora-077)
owns the UI composition. [API contract](../../architecture/api-contract.md)
continues to own the Shipment projection and Customer Detail contract.

### Documentation verification

Compare frontend ownership text with the production component and run
`pnpm docs:check` and `pnpm preflight:check`.

## Evidence

| Claim                          | Evidence                                                                                                                                                                                                                                                        | Date       | Result |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Prototype identity             | `sha256sum` on the supplied ZIP, digest `4a24d731bad3cf38a8f072904ba91bdec32b517158fe16bf3c255762a5943d97`; inspected original CustomerCell, menu and parent view                                                                                               | 2026-12-03 | PASS   |
| Customer column and disclosure | Local Chromium fixture, implementation commit `b8b4223d32f79881a43ddf4088862d5e0e7ea6d6`, receipt `RETAIL_CUSTOMER_COLUMN_AND_MENU` around 09:48 UTC. Measured 210px Customer, 150px tracking, 68px linked row (baseline 68px), 36px icon controls, 268px menu. | 2026-12-03 | PASS   |

Hosted receipts and independent review are tracked in the PR. The recorded
geometry does not substitute for whole-workspace visual acceptance.
