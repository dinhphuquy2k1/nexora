# NEXORA-098 · Backend Saved Filter Preferences

Task ID: NEXORA-098
Plan revision: rev-2026-12-15-preferences-v1
Reviewed baseline: e39f149fea4d6774aa18166040b38086f0485187
Classification: SIGNIFICANT
Documentation Impact: REQUIRED

## Authority and scope

The owner supplied SPEC.md, SHA-256
`d5c8060720b0bfd1cc78a8cbdf1ba0529305dd73fc2ad93c8fbc1ff75aad302e`.
SPEC §6 and §8.4 and the WP3 brief govern. PR #93 merged at the reviewed
baseline and its PR2 handoff defines the established Search boundary. Repository
and GitHub searches found no task or branch for NEXORA-098. Scope is backend
Retail preferences. WP4, WP5, NEXORA-096, UI, autosave, sharing presets, Search
business changes, broader Identity changes and production rollout are excluded.

## Modeling and design decisions

Filter Preferences owns a user-scoped Saved Filter entity and explicit create,
list, detail, replace and delete use cases. Identity owns the actor and session.
Shipment owns criteria validation and execution. Each Saved Filter is an
independent consistency boundary. It has no children, inventory lifecycle or
mutable relationships. A small policy owns name, version and revision
invariants. The feature needs no aggregate hydration framework. One
application-owned persistence port makes the transaction and scoped outcomes
explicit. The adapter implements the port and translates integrity failures
without exposing input or database diagnostics. Presentation owns DTOs,
authenticated route wiring and the canonical error envelope.

## Reuse and alternatives

| Component                | Exact existing implementation                                                                      | Owner                           | Alternatives and existing behavior                                                                                     | Selection and rationale                                                                                                                                                                    | Risk                                                  | Verification                                                         |
| ------------------------ | -------------------------------------------------------------------------------------------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- | -------------------------------------------------------------------- |
| Criteria                 | `shipment/application/shipment-search-input.ts` `shipmentSearchInput`                              | Shipment                        | Reuse current parser or extract a criteria engine. Parser checks all raw limits and derives executable fields.         | Strict three-key input boundary, pass raw wire to the existing parser, keep evaluated query separate from stored wire.                                                                     | Lost presets, duplicate raw validation, Search drift  | Unit parity, all fields, round trip                                  |
| PostgreSQL normalization | `shipment/infrastructure/queries/shipment-search.queries.ts` `normalizeShipmentSearchText`         | Shipment                        | Per-record normalization would add list N+1. Rewriting case/accent rules would risk Unicode drift.                     | Share one bounded flat SQL normalization batch and keep duplicate identities scoped to each config. Existing single-Search wrapper uses the same expression and input positions.           | Accent/case drift, cross-record dedup or excess reads | Genuine PostgreSQL, statement counts, benchmark                      |
| API schema               | `shipment/presentation/shipment-search.dto.ts` `filterSchemas`, `ShipmentSearchLimits`             | Shipment                        | Duplicate registry or expose full Search DTO                                                                           | Reuse just the filter schema and current wire rules. Generate further SDK artifacts canonically.                                                                                           | Search-only fields leak                               | OpenAPI diff, contracts check                                        |
| Actor and session        | `identity/presentation/session.guard.ts`, `identity/application/auth.service.ts`, Identity adapter | Identity                        | Guard-only authorization leaves a post-guard revoke race. Locking session rows requires new session UPDATE privileges. | Retain the guard check and carry a trusted session ID. Reuse the user row as the ordering point for Preference and exact-cookie logout. Recheck session ID and expiry after the user lock. | Lock order, stale authorization, secret leakage       | Actual concurrent blocked requests, disable, logout and expiry tests |
| Persistence              | `customer/infrastructure/customer.adapter.ts`, `packages/database/scripts/provision-runtime.mjs`   | Filter Preferences and Database | Generic CRUD, table-wide write grants, existing explicit policy                                                        | Dedicated scoped row operations and canonical provisioning, with column-level mutation grants.                                                                                             | Cross-owner conflicts and grant drift                 | Restricted roles, lock tests, repeat ACL verification                |
| HTTP and limits          | `http.ts`, `OriginGuard`, Shared `parsePagination`, Common UUID                                    | HTTP, Identity, Shared          | Parallel parser or raise global cap                                                                                    | Reuse strict JSON parser policy for exact preference create/replace, Origin guard on mutations and no-store.                                                                               | Leak input or affect unrelated routes                 | Real HTTP including malformed/oversized and known neighboring routes |

## Public contract and data policy

Expose POST and GET `/api/filter-preferences`, and GET, PUT and DELETE by ID.
Create takes `{ feature, name, configuration }`, list requires `feature=retail`
with Shared pagination defaults and cap of 100 per page. PUT full replacement
requires `{ expectedRevision, name, configuration }`. DELETE requires positive
`expectedRevision` in the query and returns 204. Create and detail/replace
return `{ preference }`; list `{ preferences, pagination }`. DTO fields are
id, feature, name, schemaVersion, configuration, revision and ISO timestamps.
No owner field. Reject unknown keys and malformed UUID. Retain 100 KiB JSON
body and canonical criteria bounds. Name is trimmed and limited to 100 Unicode
code points. Reject NUL and ill-formed Unicode at the persistence boundary.
Duplicate names and repeated creates are allowed. No record cap is selected.
List index and pagination bound response work. Empty configuration is `{}` and
optional wire fields remain omitted when omitted. Preserve supplied values and
preset codes; validate raw input before DB normalization. No derived criteria,
readback rewrite, auto-restore, reset, or implicit retry. Current stored schema
version is 1. Unsupported version, corrupt metadata or invalid criteria fail
closed with a safe 500 for the requested record or page.

Use canonical 400 validation, 401 missing/ineligible session, 403 Origin,
404 indistinguishable foreign/missing, 409 revision conflict/exhaustion and
413 oversized body. Unexpected failures use the global 500 envelope. Valid
same-value replacements still increment revision and update timestamp. Maximum
revision is the PostgreSQL signed integer max. Stale or exhausted record never
changes. DELETE can remove a record at max revision using the exact match.

## PostgreSQL and authorization

Forward-only migration adds `user_filter_preferences` with DB UUID defaults,
users FK cascade, closed retail code, nonblank name, object JSONB, positive
version/revision and owner/feature/updated_at/id ordering index. Application
role has SELECT and DELETE, INSERT only owner/feature/name/configuration, and
UPDATE only name/configuration/revision/updated_at. Worker and PUBLIC have no
rights. Keep all previous migrations, grants and data. Extend existing
migration, provisioning, runtime and persistence tests.

Acquire user lock before session recheck and before any Preference row. Exact
session expiry uses PostgreSQL time, and ADMIN requires MFA with no owner
bypass. Exact-cookie logout uses the same user lock before the existing session
delete. User disable and MFA enrollment already use that order. Expiry cleanup
removes only already-expired sessions. Preserve the existing guard response and
keep raw token out of the Preference feature. A transaction that wins the
user lock and successfully rechecks may commit before a waiting logout. A
logout or disablement that wins prevents the queued operation. Scope every
query to the actor. Serialize owner mutations under their lock; still include
owner and revision in UPDATE/DELETE predicates. Read list count and page in the
same owner transaction. Verify empty, zero, rollback, lock wait and expiry with
real PostgreSQL. Use the existing short Search-style query and lock timeouts.

## Verification and evidence owners

Record RED for absent endpoint, regression acceptance and protected role paths.
Execute authenticated CRUD, duplicates, Unicode, Search exact parity and
read-only isolation. Test independently admitted actors, real blocked backend
PIDs, replace/delete races, revoke/disable and malformed persisted cases.
Inspect statement counts for max configurations and populated lists. Use
isolated synthetic DB, forward migration/drift, grants and restart smoke. Run
pinned quality, restricted suites, Docker and exact checkout hosted workflows.
Review independently before requesting owner review. API Contract owns public
wire, Backend owns boundaries, Database owns grants/physical design, Testing
owns reproducible suites. Governance enforcement belongs to the repository
owner. NEXORA-097 closure is the first PR commit and preserves all evidence.
