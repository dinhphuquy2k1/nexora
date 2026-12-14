# NEXORA-097 · Advanced Shipment Search design v2

Task ID: NEXORA-097
Plan revision: rev-2026-12-14-advanced-search-v2
Reviewed baseline: 2b1183f43bdc26e1cb6e2cbf2029e07978f9431a
Classification: SIGNIFICANT
Documentation Impact: REQUIRED

## 1. Task and authority

The 2026-12-14 SPEC supplies semantics. The implementation brief limits this
PR to WP0–WP2. The owner assigned NEXORA-097. The baseline already includes
merged PR #92 and its final NEXORA-095 review. NEXORA-096 is planned separately.
This plan is a pre-code record under ADR-009. Verification is pending.

### Revision 2

The independent review reproduced case mappings that differ between Node
and PostgreSQL for the same Unicode characters. A JavaScript fingerprint
could collapse two tracking codes before the database evaluated the set.
The first snapshot remains the historical record.

The Search parser validates bounded wire operands and accepts their literal
values. When structured tracking or product conditions are present, one
parameterized read inside the existing transaction applies the same
PostgreSQL normalization used for stored codes and names. The normalization
result feeds condition fingerprints, deduplicated set values and the 100
distinct-value limit. Page and count statements use those same values.
Equivalent conditions still return the existing validation error. This
adds at most one statement to structured text and tracking set workloads.
Other queries keep their existing statement count. The change adds no
storage, extension, lock, API shape or dependency.

Verify Unicode cases for which JavaScript and the database disagree,
canonical duplicate product conditions, and set limits after SQL folding.
Repeat the genuine PostgreSQL suite and text benchmarks after this change.

## 2. Requirements and scope

Implement all SPEC §3 fields and operators, validate request shape, add POST
Search, migrate existing Retail and Sharing readers, verify, then retire GET
list at the compatibility gate. The scope includes docs and generated
contracts. Existing selection, UI and mutation workflows are protected. Saved
preferences, filter UI, cross-filter selection, warehouse, additional domains,
separate search infrastructure and locking redesign are future work.

## 3. Canonical owners

Shipment domain owns semantics, SQL-free input normalization belongs to the
Shipment application, and Infrastructure owns query planning/SQL. The shared
Shipment leaf owns wire vocabulary and technical limits used by API and Web.
API docs own HTTP. Frontend architecture owns SDK read transport and gating.
Testing owns reproducible PostgreSQL, authenticated browser and performance checks.

## 4. Inspection

Audited origin/main with git grep for /api/shipments, shipmentApi.list,
ShipmentQueryDto, ShipmentQuery, shipmentQ, pagination, provider attributes
and locks across API, Web, SDK, integration/browser fixtures, scripts and docs.
Inspected Shipment/Customer rules, runtime grants/schema, Workspace timeout,
Next rewrites, ADR-008/009 and the NEXORA-095/096 records. Historic receipts
reference GET and remain evidence.

## 5. Reuse matrix

| Component      | Existing path/symbol                                                                 | Owner                  | Alternatives                               | Decision                                                                   | Rationale                                  | Risk                            | Proof                           |
| -------------- | ------------------------------------------------------------------------------------ | ---------------------- | ------------------------------------------ | -------------------------------------------------------------------------- | ------------------------------------------ | ------------------------------- | ------------------------------- |
| Input          | shipment/application/shipment.input.ts, shipmentId, shipmentRecord                   | Shipment               | parallel validation or common scalars      | Reuse scopes/shape/UUID; keep new filter policy local                      | strict normalization with stable IDs       | malformed input                 | matrix and unknown keys         |
| Pagination     | shared/validation/pagination.ts parsePagination                                      | Shared                 | fork or strict JSON adapter                | Validate integer wire then pass canonical decimal string                   | preserves limit/offset                     | out-of-range                    | integer/offset/empty tests      |
| Decimals       | shared/numeric/exact-decimal.ts, Shipment DecimalValue                               | Shared/Shipment        | float or exact strings                     | exact scaled strings and bigint ordering for ranges                        | preserves zero and precision               | scale/currency                  | raw and stored boundary tests   |
| Quick search   | shipment.input.ts PhoneNumber and queries/shipment-search.queries.ts                 | Shipment               | duplicate broad/scoped engine or reuse     | bind same predicate primitives with a scoped variant                       | preserves phone and narrow Sharing         | case/accent, wildcard           | exact sets                      |
| Owner and HTTP | shipment-owner.ts, shipment-error.ts, OriginGuard, ErrorFilter                       | Shipment/Identity/HTTP | new auth/mapper or reuse                   | reuse session, active lock, origin guard, safe envelope                    | existing boundaries                        | cross-owner                     | authenticated tests             |
| Provider data  | parseShipmentProviderAttributes, ShipmentAdapter attributes, Sync persistence        | Shipment               | direct guarded extraction or typed storage | guarded SQL extraction with parser equivalence gate                        | no write/schema change for initial attempt | corrupt/legacy fields           | adversarial parser parity tests |
| List           | ShipmentAdapter.list and batch child queries                                         | Shipment               | separate query path or extend list         | one parameterized base, grouped counts, existing page projection           | no N+1                                     | count/row mismatch              | exact sets under lock           |
| Browser        | retail-packages/api.ts, Workspace client and SDK, Sharing read-customer-share-source | Web                    | separate client or canonical SDK           | use generated POST and classify only its exact same-origin route as a read | valid 401 and bounded body reads           | cancel and mutation differences | HTTP and browser                |
| Evidence       | shipment-integration.test.cjs, retail-browser-checks.mjs, quality scripts            | Testing                | new runner or extension                    | extend existing fixtures, SQL evidence from disposable synthetic rows      | known infra and roles                      | unproven timeout/deploy         | real role/owner concurrency     |

## 6. Alternatives

Normalized columns or unaccent/GIN could improve broad name scans after
measurement. Start with PostgreSQL normalization and bound Unicode-mark
removal, with no extension or new indexes. If guarded provider extraction
cannot match the parser, stop that slice and record a new plan for typed
projection, migration, privilege and Sync write parity. Neither raw JSON
casts nor application-side filtering of Shipment lists meet the contract.

## 7. Selected design and wire

One read projection, no new aggregate, and no writes. Canonical body keys
are page, pageSize, q, stage, quickFilter, filters, customerId, shipmentQ and
the legacy claim unavailable marker. Both text scopes are mutually exclusive.
Structured Customer UUID syntax errors are 400 per existing UUID policy,
with missing and foreign UUIDs decoded only by predicate semantics. An exact
customerId scope accepts only linked same-owner visible shipments. shipmentQ
retains existing case-insensitive, accent-sensitive tracking/item matching
for Sharing. Broad q and productName filters apply Vietnamese name folding
using lowercase, NFD marks removal and đ folding, while codes retain literal
characters and phone matching retains E.164 normalization.

Field/operator sets are exactly SPEC §3.2. Conditions are {field, operator,
value}; missing/present omit value. Multi-select values use order-independent
canonical dedup and duplicate conditions are rejected. Date inputs are
calendar days and use half-open Asia/Ho_Chi_Minh intervals. A request uses one
clock instant for all presets. Numbers are strings, with amount/currency/kg
for freight and min/max/currency/unit for its between operator. Presence
requires a comparable typed freight price. Unknown keys, non-JSON-number
pagination, null coercion and NUL are rejected. Filters AND together, with
ANY/NONE for item names and actual non-null values for negative predicates.
Confirm exact values using the genuine PostgreSQL suite.

## 8. Security, locking and performance

Use parameter binding and trusted field dispatch. Preserve the active actor
users-row FOR UPDATE and Sync ordering. B includes visible owner, text,
exact scope, quick linkage and advanced filters. Counts group B by stage
and include zero entries/UNKNOWN. R adds the active stage only. Stable page
order and child batching stay within the same owner transaction. Legacy GET
continues its current stats until retirement; do not run separate SQL engines.

Count up to 24 raw conditions, 300 raw operands including duplicates, and
100 distinct values per set. Range has two operands; freight currency and
unit count as two additional operands. Filter text max 200 UTF-16 units,
legacy q and shipmentQ 256. Evaluate the current Nest JSON parser body cap
(default candidate 100 KiB) and canonical 413, without raising proxy limits.
Reuse Workspace's 30-second read policy for the exact POST route. Candidate
DB lock wait 3s, statement timeout 4s and transaction deadline 8s for POST,
subject to scope-local evidence and safe error mapping. Cancellation of a
client request is not a claim about server SQL cancellation.

Measure old GET and POST with synthetic 10,000 roots per owner, including
skew, hidden, linked and unlinked rows, multivalued items, typed/legacy
provider data and all milestones. Candidate warm p95 targets are 500 ms on
common reads and 1,500 ms on large filters with equivalent old/new common
query regression bounded by max(25%, 50 ms). These are engineering candidates.
Record end-to-end and SQL latency, statement count, plan buffers, overlap,
waits and errors. No lock/index change is authorized by the targets alone.

## 9. Compatibility

Roll out API and Web on the same revision. Keep additive GET facade until
all runtime consumers migrate and authenticated compatibility passes. Then
remove only GET list, its obsolete request DTO and parser branch, update
active tests and regenerate. Preserve detail/history, Assignment and
Shipment Sharing admission. A fallback requires documented justification and
explicit exit criteria. No user data, production rollout or PR2 is authorized.

## 10. Test-first plan

RED then GREEN for strict input, 13 field/operator combination, set
fingerprints, date/tz and decimals, PostgreSQL relational identity and
provider structure parity. Verify exact IDs and population/stage counts,
extra hidden/foreign fixtures, expired actors, body cap, SQL statement
failures and subsequent transaction recovery. Exercise same/mixed-owner
overlap with Sync and Assignment. Migrate Retail and Sharing through the
existing authenticated Chromium runners. Verify build/contracts/quality,
Docker runtime and scope, then independent review against exact HEAD.

## 11. Binding and impact

Bind snapshot path and raw SHA-256 to active task and PR. Update Shipment
domain, API contract, Workspace transport/ownership and testing docs for
changed facts. Database docs change only if there is a revised schema design.
Proposed touched paths are Shipment API/shared search contract, its SDK
generated files, Retail transport/Workspace read classification, relevant
unit/integration/browser fixtures, and the canonical docs. No UI files are
planned. Stage or undo only task-owned files.

## 12. Plan issues and checkpoints

The compatibility gate and PostgreSQL parity are unresolved verification,
not owner approval prerequisites. Check parser equivalence and practical
latency before retirement. If extension, schema, timeout or scope changes
are necessary, bind an amended snapshot before that change.
