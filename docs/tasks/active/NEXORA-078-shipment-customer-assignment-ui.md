# NEXORA-078 — Shipment Customer Assignment UI

Status: VERIFICATION PENDING
Capability: IMPLEMENTED
Verification: PARTIALLY VERIFIED

## Design Review & Reuse Decision

Task ID: NEXORA-078
Classification: SIGNIFICANT
Plan revision: rev-2026-12-04-assignment-ui-v1
Design Snapshot: docs/tasks/design-reviews/NEXORA-078-rev-2026-12-04-assignment-ui-v1.md
Design SHA-256: f50830ceadbc341bf9215ba7437cd7a80ffadc7cf98a74ba6ca41247dd14bc60
Reviewed baseline: 8606a520cf443f9f68107924a239ea467cb25b3d

The versioned snapshot records interfaces, alternatives and the test plan.

| Component            | Existing implementations                            | Domain owner | Reuse alternatives                 | Selected approach               | Rationale                            | Risks                         | Verification                 |
| -------------------- | --------------------------------------------------- | ------------ | ---------------------------------- | ------------------------------- | ------------------------------------ | ----------------------------- | ---------------------------- |
| Transport            | Retail api.ts and response.ts, generated SDK        | Shipment Web | New transport or existing SDK      | Existing workspace client       | Preserve session and Origin handling | Malformed success             | Decoder, HTTP integration    |
| Picker               | Customer api.ts, useCustomerRead.ts and SearchInput | Customer Web | Per-dialog search or shared picker | Shared Customer picker          | Consistent abort and row identity    | Stale query or epoch          | Chromium keyboard and search |
| Dialog and selection | Overlay, Checkbox, Retail list page                 | Shipment Web | Independent flows or shared owner  | One dialog and scoped selection | Single atomic command                | Focus and optimistic conflict | Chromium and plan policy     |
| Revalidation         | useShipmentRead and list refresh                    | Shipment Web | New cache or existing owner        | Refresh plus UUID detail reads  | Server truth and bounded concurrency | Lost response                 | Read-only recovery test      |

## Domain invariants and Tactical DDD boundaries

Shipment owns each nullable Customer link. The frontend snapshots validated
Shipment UUIDs and identifies the active target by Customer UUID. Backend
authorization, active eligibility, concurrency and atomic persistence remain
authoritative. Retail owns transient selection and confirmation. The Customer
picker owns only search and selection.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

Retail adds validated single and bulk assignment, scoped selection and
authoritative linked/unlinked filtering through the existing Shipment API.

### Canonical owners

[Frontend](../../architecture/frontend.md),
[Reusable Components](../../architecture/reusable-components.md) and
[API Contract](../../architecture/api-contract.md).

### Documentation verification

Run `pnpm docs:check` and `pnpm preflight:check`.

## Evidence

| Claim                                      | Evidence                                                                                                                                                                                                                                                                                                 | Date       | Result |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Reviewed prerequisites                     | Main at 8606a52 includes merged PRs #76 and #77.                                                                                                                                                                                                                                                         | 2026-12-04 | PASS   |
| Pure policy and SDK contract               | `node --test apps/web/test/shipment-assignment-ui.test.mjs`, 6/6 with URL strictness, 4/5/1 plan, limit, confirmation, malformed response and error transport.                                                                                                                                           | 2026-12-04 | PASS   |
| Native Web adapter and assignment contract | Disposable PostgreSQL and authenticated HTTP with `apps/api/integration/shipment-integration.test.cjs`, 28/28. The Web SDK adapter exercised picker search, single attach and reassignment, atomic bulk, stale and inactive conflicts, scope, Origin, session, linked filtering and authoritative reads. | 2026-12-04 | PASS   |
| Browser assignment workflow                | Existing isolated Retail Chromium fixture exercised native touch, keyboard picker, single and bulk update, selection retention after partial submission, lost-response recovery and authoritative filtered pagination with synthetic transport.                                                          | 2026-12-04 | PASS   |

## Remaining acceptance

The approved assignment prototype is unavailable. Visual fidelity to that
source is blocked. The Retail fixture and authenticated HTTP evidence cover
different layers. The final hosted receipt and independent review are
recorded on the PR.
