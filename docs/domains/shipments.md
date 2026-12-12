# Shipment domain

## Status and first scope

**Core implemented by NEXORA-050; provider activation remains deferred**, under [ADR-011](../decisions/shipment-domain-data-ownership.md).
The schema, fenced Domain binding and three read APIs are implemented; there is no authorized production Shipment adapter or registration.
Nexora owns the domain; the approved first scope is
`shipment_kind = RETAIL_PARCEL` (kiện TMĐT/kiện lẻ) from Uniship. Bulk shipments,
import/export entrustment (Ủy thác XNK), a second carrier, manual entry and Excel
imports are later extensions. No provider data or API contract is invented here.
The current planned Uniship scope is SHIPMENT-only. Uniship Customer Sync is not
required or included; official Shipment API authorization still gates the adapter.

## Ubiquitous language and aggregate

| Term            | Meaning                                                                           |
| --------------- | --------------------------------------------------------------------------------- |
| Shipment        | Nexora's parcel record, independent of provider DTOs                              |
| Source          | Stable scoped provider identity, linked through source_identity_id                |
| Provider status | Original carrier status code, retained verbatim                                   |
| Logistics stage | Nexora's mapped physical stage, separate from claim state                         |
| Claim           | Carrier-reported claim status, distinct from future internal claim cases          |
| Charge          | A monetary line reported by the carrier with currency and optional original label |
| Stage history   | Append-only observation of a stage transition and its source version              |

**Shipment is the aggregate root; charges are children within its consistency
boundary.** Stage history is append-only, not a mutable aggregate child. Lists,
search and tab counts are read-model projections and do not hydrate aggregates.
Domain owns transitions/value invariants and immutable copies; Application
orchestrates strict use cases/ports; Infrastructure owns locked hydration and
scoped persistence under [ADR-008](../decisions/tactical-ddd.md). No generic full
aggregate save, shared-domain framework or cross-domain repository writer.

## Owner and column authority

The owner is the account that connected and synchronized the carrier, resolved
for **every query and command through resolveShipmentOwner**. Use the Customer
resolver pattern; do not spread `owner = actor` assignments. ADMIN has no implicit
cross-owner bypass. A dedicated company connector account is recommended.
[ADR-011](../decisions/shipment-domain-data-ownership.md) records the approved later
single-instance `users.is_data_owner` direction and ADMIN/OPERATOR permission
matrix; neither is implemented now. Workspace is excluded.

Provider-owned fields can only be updated by Sync. Nexora-owned customer
assignment, internal notes, labels/assignment and later business operations are
never overwritten by Sync. The binding allowlists carrier fields, not the full
payload/record. All customer/assignee references must obey the resolved ownership
and authorization boundary; an FK alone is not permission. Nexora write commands
are a later task, separate from ingestion.

## Shipment–Customer association belongs to Nexora

`shipments.id` is internal identity, `source_identity_id` identifies the external
Shipment, and `customer_id` is the independent Nexora-owned Customer association.
A Shipment can start with customer_id NULL. Valid ingestion requires neither
Customer creation nor matching, and does not assume a Uniship Customer ID/API.
Multiple Shipments from different provider sources can reference one internal
Customer. Only an authorized future Nexora command can link an existing eligible
owner-scoped Customer; preserve current authorization, isolation and Customer
lifecycle constraints. Unlink/relink is a separate business command.

Shipment Sync only updates provider-owned fields. It never overwrites or silently
infers customer_id, even if a provider payload changes or contains a Customer-like
identifier. The linking API/commands remain outside this PR. External Customer
source mapping for a future CUSTOMER-capable provider is a different relationship,
owned by Customer Domain and persisted through the existing Sync source fields.

## Three independent status layers

1. `provider_status`: original provider code, not a UI label or inferred enum.
2. `logistics_stage`: closed vocabulary `TO_ORIGIN_WAREHOUSE`,
   `AT_ORIGIN_WAREHOUSE`, `TO_DEST_WAREHOUSE`, `AT_DEST_WAREHOUSE`, `DELIVERED`,
   `UNKNOWN`.
3. `provider_claim_status`: original provider claim state, separate from physical
   movement. Internal claim dossiers belong in a later separate table.

Unknown original codes are retained, mapped to UNKNOWN and accompanied by a
warning for mapping work. Do not use NEEDS_REVIEW merely for an unknown code;
that outcome requires a human business decision. No invented status, cancellation
or return mapping, money, exchange rate or provider timestamp fallback.

### Uniship mapping — confirmed customer-portal contract

The [confirmed portal status table](../integrations/uniship-portal-api.md#confirmed-uniship-status-mapping)
supersedes the earlier UI-label-only PROVISIONAL dictionary for codes1–5 and13.
Evidence is the owner's status-filter observations captured/reported2026-11-15;
retained real JSON has Status1, while additional status fixtures are explicitly
derived. Status0 remains UNKNOWN with unverified meaning; other codes map UNKNOWN
with a fixed safe warning. This is a documented future mapping, not a production
adapter/registration or live activation.

Uniship uses Status13 in place of a physical stage to express a claim. Set
provider_claim_status="13"; use mapped OldStatus when it is1..5, otherwise retain
the previously stored Nexora logistics_stage, otherwise UNKNOWN for a new shipment.
Under this selected future policy, Status other than13 clears provider_claim_status
to null; that is not evidence of how Uniship actually completes a claim. Known
OldStatus takes precedence even over a conflicting stored stage. OldStatus meaning,
chronology and claim completion remain unverified. Before production reliance,
require real redacted opening/update/return-to-normal captures and corresponding
adapter tests, including clearly derived null/unknown/conflicting-stage cases;
see [claim verification prerequisites](../integrations/uniship-portal-api.md#claim-policy-examples-and-verification-prerequisites).
Existing claim=open/count availability
and Retail disabled disputed tab remain unchanged by this documentation task.

Uniship service flags IsGuarantee, IsCheck, IsFragileGoods and IsFoam are independent
of fees. Nexora stores provider-neutral service facts in shipment_services. The
fixture-backed adapter maps owner-confirmed numeric1/0; null has no entry/unknown.
Owner confirmed IsFragileGoods = Đóng gỗ and IsFoam = Bọt khí directly on
Uniship on 2026-11-15. The service/charge/UI correspondence is:

| Uniship        | Mã dịch vụ    | Mã phí       | Cột UI   |
| -------------- | ------------- | ------------ | -------- |
| IsGuarantee    | INSURANCE     | INSURANCE    | Bảo hiểm |
| IsCheck        | COUNTING      | COUNTING     | Kiểm đếm |
| IsFragileGoods | FRAGILE_GOODS | WOOD_PACKING | Đóng gỗ  |
| IsFoam         | FOAM          | BUBBLE_WRAP  | Bọt khí  |

Service codes keep the provider names; charge codes keep the earlier Nexora names. Both refer to the same service; no rename is planned.

Fee currencies and null/false wire semantics remain separate verification gates.

### Retail tabs are presentation state

The existing Retail fixture types have six statuses plus `all`; these are not
persisted Shipment status codes. Plan a distinct `RetailTabKey` with an exhaustive
typed mapping function using stage **and claim** inputs. The following maps the
current UI keys without changing them in this task:

| UI key               | Filter meaning                                      |
| -------------------- | --------------------------------------------------- |
| to_origin            | TO_ORIGIN_WAREHOUSE                                 |
| at_origin            | AT_ORIGIN_WAREHOUSE                                 |
| in_transit           | TO_DEST_WAREHOUSE                                   |
| at_dest              | AT_DEST_WAREHOUSE                                   |
| delivered            | DELIVERED                                           |
| disputed (Khiếu nại) | Open claim, regardless of logistics stage           |
| all (Tất cả)         | All records; UNKNOWN is visible here with a warning |

The five stage tabs follow logistics_stage. The claim tab overlaps physical stages
and is not a sixth logistics stage. UNKNOWN appears only in Tất cả with a warning.
A provider-specific definition of an open claim must be verified, not invented.
Counts come from the server's scoped filters, not sums of a page or sums of
possibly overlapping tabs. Missing/unavailable data is not fabricated as zero.

## Core schema

[Database conventions](../architecture/database.md#naming-conventions-for-new-tables)
apply prospectively: singular PascalCase models, mapped plural snake_case tables,
camelCase mapped fields, scalar VARCHAR plus CHECK and Timestamptz(3). Money is
NUMERIC, never a floating-point recalculation; API JSON money is a decimal
string per the API contract. The forward migration 20261113000000_shipment_core creates the three tables; runtime provisioning applies scoped grants.

### shipments

| Group / authority          | Columns and constraints                                                                                                                                                                                                                              |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity/ownership         | id; owner_user_id; code UNIQUE, database-generated using shipment_code_seq/next_shipment_code(), SHP plus at least six digits; source_identity_id UUID UNIQUE NULL FK RESTRICT; carrier_connection_id NULL FK SET NULL; provider NULL; shipment_kind |
| Provider-owned parcel data | tracking_code (not UNIQUE); origin_warehouse; service_level; weight_kg NUMERIC(10,3); package_count; item_count                                                                                                                                      |
| Provider-owned money       | declared_value + declared_currency; total_amount + total_currency; exchange_rate NUMERIC(18,6) + exchange_rate_at                                                                                                                                    |
| Provider-owned lifecycle   | provider_status; logistics_stage; provider_claim_status; provider_updated_at; last_synced_at                                                                                                                                                         |
| Nexora-owned business data | customer_id NULL FK RESTRICT; assignee_user_id NULL; internal_note; updated_by_user_id                                                                                                                                                               |
| Database metadata          | created_at; updated_at                                                                                                                                                                                                                               |

`provider` uses Carrier's provider contract, including its current length source;
Shipment vocabulary lives in the new domain shared leaf, not repeated literals.
A source is scoped by owner/provider/account/type/versioned key scheme.
`carrier_connection_id` can become NULL after a hard connection deletion without
losing source identity or Shipment. A tracking code is not a stable unique key.
Retain amounts, currency, rate and rate time as reported; do not derive missing
values, recompute fees/totals or assume CNY/VND merely from a fixture.

Required checks:

- `CHECK ((source_identity_id IS NULL) = (provider IS NULL))`.
- `CHECK (provider_status IS NULL OR provider IS NOT NULL)`.
- Closed stored vocabularies (shipment kind and logistics stage) use VARCHAR plus
  exact CHECK/parity tests, not TypeScript/Prisma/PostgreSQL enums.

Planned indexes:

- `(owner_user_id, logistics_stage, created_at DESC, id DESC)`.
- `(owner_user_id, created_at DESC, id DESC)`.
- `(owner_user_id, tracking_code)`.
- Partial index for open claims (predicate to follow verified provider claim
  semantics; no unverified original codes).
- Partial index where `customer_id IS NOT NULL`.

### shipment_charges

`id`, `shipment_id FK CASCADE`, `line_no SMALLINT NOT NULL`, `charge_code`, `amount NUMERIC(18,2)`,
`currency CHAR(3)`, `provider_label`.

`charge_code` is the closed set UNIT_PRICE, DOMESTIC_SHIPPING, INSURANCE, COUNTING,
WOOD_PACKING, BUBBLE_WRAP, OTHER. `line_no` preserves the provider's fee-line order,
starting at 1. `UNIQUE (shipment_id, line_no)` identifies a line; `charge_code` is
not unique. A parcel may have multiple lines with the same charge_code, for
example several OTHER lines or several domestic shipping legs. Do not merge
lines. Sync replaces the complete charge set in source order within the same
transaction as one explicit provider-owned aggregate operation, not a generic
full-aggregate save. No fixed per-fee Shipment columns.

### shipment_milestones and shipment_items — NEXORA-051

The selected forward migration20261114000000_shipment_milestones_items adds two
provider-owned children without adding columns to shipments. Execution evidence
belongs to NEXORA-051; this section records the approved storage/API contract.

shipment_milestones has DB UUID id, shipment_id UUID NOT NULL (parent FK CASCADE
delete/NO ACTION update), milestone_code VARCHAR32 NOT NULL, occurred_at
TIMESTAMPTZ(3) NOT NULL, nullable location_name/provider_label VARCHAR256, and
UNIQUE(shipment_id,milestone_code). Its validated closed CHECK uses
ORIGIN_RECEIVED, ORIGIN_DISPATCHED, DEST_RECEIVED, DEST_DISPATCHED, in the canonical
Shared declaration/display order. These are carrier-reported times, never stage
history or observation-time fallbacks.

shipment_items has DB UUID id, the same parent FK, line_no SMALLINT NOT NULL,
name VARCHAR512 NOT NULL and quantity INTEGER nullable. It has UNIQUE(parent,line),
CHECK line_no>=1, nonblank btrim(name), and quantity NULL or>=0. Domain bounds
quantity0..2147483647, deriving lineNo from source order. Provider input accepts
at most500 items; persisted SMALLINT line numbers through32767 remain hydratable.
No indexes beyond PK/UNIQUE, which already cover shipment_id queries.

All three provider-owned current collections share the authority rule: absent
means preserve; explicit complete valid snapshot reconciles by stable key and
deletes excess rows; complete empty clears; invalid/partial/unknown-key input
rejects the entire proposal. Fees/items use line_no, milestones use milestone_code.
Retain existing row IDs, update payload only when IS DISTINCT FROM, never bulk
delete/reinsert. Milestones permit at most4 unique codes and use the existing
strict provider date parser; optional labels/location are bounded text256 or NULL.
Items require nonempty-after-trim text512 names; quantity may be NULL. Provider-only
root timestamps retain the existing apply behavior for child-only updates.

### shipment_stage_history

`id`, `shipment_id UUID NOT NULL FK CASCADE`, `from_stage NULL`, `to_stage`, `provider_status`,
`provider_changed_at NULL`, `observed_at`, `sync_job_id NULL FK SET NULL`,
`source_version INTEGER NOT NULL`, `processor_version INTEGER NOT NULL`.

`UNIQUE (shipment_id, source_version, processor_version)` makes transition observations idempotent;
index `(shipment_id, observed_at)` supports history reads. History is append-only
and written when the stage changes. Original provider time may be absent; observed
local time does not pretend to be provider_changed_at. No mutable history child or
invented transition event. Reprocessing the same source_version with a new
processor_version (for example after mapping a previously UNKNOWN provider code)
can append the transition UNKNOWN → the mapped stage. Repeating the same data
with the same processor still cannot create duplicate history. A processor change
alone never inserts history when the stage does not change. Source version tracks
the observed payload version; processor version tracks processing/mapping semantics,
so a processor upgrade does not manufacture a new source version. These meanings
follow the existing Sync version contract.

The forward migration enforces:

```sql
shipment_id UUID NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
source_version INTEGER NOT NULL,
processor_version INTEGER NOT NULL,
UNIQUE (shipment_id, source_version, processor_version)
```

All three fields are NOT NULL because PostgreSQL UNIQUE permits repeated NULLs.
This single history identity supports append-only actual stage changes and
idempotent retries; there is no second history key scheme.

### Later tables

`shipment_tags`, `shipment_claim_cases`, `shipment_reconciliations` are deferred.
The internal claim case is independent of provider_claim_status.

## Sync ingestion and read flow

`sync_configs → sync_jobs → adapter (code) → sync_source_identities + provider_source_records → processor → Shipment domain binding → read API`.

1. Adapter code owns URL/auth/pagination/key extraction/response validation;
   identity schemes are versioned (for example uniship-parcel-v1). Changing a key
   requires a new scheme and data-transition plan. DB configuration holds only
   schedules/enabled flags/watermarks and encrypted secrets, alongside unchanged
   operational engine state.
2. Normalize only necessary authorized fields and minimize personal data;
   do not retain a raw response to reinterpret it on every read.
3. Processor uses the existing narrow session. Binding finds the Shipment by
   source_identity_id within the immutable source scope, creates it or updates
   only the provider-owned set, reconciles explicitly complete charges (preserving omitted collections) and appends history for a stage
   change; an unknown code yields UNKNOWN plus warning.
4. Binding runs inside Sync's authorization/lease/version-fenced transaction.
   Domain writes, history, source outcome and bookkeeping commit together with the
   final fence. Reuse the existing ACTIVE user→epoch→connection→job order and
   scoped domain locks; never network under locks. Unique source/history keys,
   version checks and unchanged-payload no-write with the same processor preserve idempotency. No separate
   scheduler/worker or in-memory consistency substitute.
5. API reads persisted scoped projections, not provider payloads or full aggregates
   for lists. Charges are fetched for detail; history is a separate projection.

Shipment source linkage remains on shipments; no Shipment-specific column enters
Sync. Customer source cardinality is many sources → one Customer, now
[resolved by ADR-011](../decisions/shipment-domain-data-ownership.md#customer-source-cardinality--resolved).
The current Customer source FK/link_origin representation is retained as a bounded
compatibility exception; Customer owns decisions/validation and confirmed results
remain durably persisted across restarts, resync, payload change and retention.
No new table, matching algorithm or storage relocation is required for Shipment
Core. Customer physical cleanup is DEFERRED, non-blocking, with no selected
destination schema. Unused-field cleanup needs its own justified assessment.
The production capability registry remains empty; this design activates nothing.

## Read API

These authenticated routes have generated OpenAPI/SDK contracts:

| Endpoint                       | Contract                                                                                         |
| ------------------------------ | ------------------------------------------------------------------------------------------------ |
| GET /api/shipments             | Stage filter, tracking search, pagination, scoped counts; claim semantics explicitly unavailable |
| GET /api/shipments/:id         | Owner-scoped Shipment detail including charges                                                   |
| GET /api/shipments/:id/history | Owner-scoped append-only stage history                                                           |

Every query/count includes the resolved owner and matching search scope; stable
ordering uses created_at DESC/id DESC. Use indexed bounded projections without
list N+1, full aggregate hydration or provider requests. The NEXORA-050 baseline searched literal tracking text; see [Customer assignment](#nexora-076-customer-assignment) for current search and link filtering. Stage uses the closed stage vocabulary; page/pageSize follow shared validation (default 1/20, maximum 100). Counts share owner/q, ignore page/stage and include UNKNOWN. Claim count is null, claimFilterAvailable=false; claim=open returns CLAIM_FILTER_UNAVAILABLE (422). Detail exposes decimal strings and charges ordered by lineNo; history is paginated observedAt DESC/id DESC. Existing authentication/no-store/error envelope applies.

NEXORA-095 reuses the list projection for Sharing. Exact `customerId`
narrows the visible, owner-scoped roots to the owner’s linked customer.
A separate literal `shipmentQ` scope applies tracking and product matches
without expanding eligibility. The existing owner lock and deterministic
pagination keep page and totals consistent. Customer status still controls
Assignment eligibility, while reads may include shipments of an inactive
customer.
Nexora business write commands are later work.

## Ten Uniship verifications before an adapter

The [portal contract and evidence ledger](../integrations/uniship-portal-api.md)
distinguishes confirmed observations, assumptions and unknowns. Retained captures
and synthetic cases have separate provenance; no live activation is implied.

1. **Answered for1–5 and13:** original codes and tab mappings owner-confirmed by
   status filters; Status0 meaning, unfamiliar/cancelled/returned codes unresolved.
2. **Partly answered:** Status13 replaces the physical stage and signals a claim;
   preserve stage under the ordered OldStatus/prior-stage rule. OldStatus meaning
   and claim completion require real redacted lifecycle captures (open/update/return
   to normal) and corresponding future adapter tests before production reliance;
   derived null/unknown/contradictory-stage cases establish policy only.
3. **Observed form answered:** numeric ID is the source-key candidate under
   uniship-parcel-v1; stability/uniqueness through resync and scope remain assumed.
4. **FULL only:** page starts1; owner tested rowsPerPage50 and100, select100 for
   future sync. Captured page uses15. Non-equal filters, incremental ordering and
   update/watermark semantics remain unverified.
5. **Selected Mapping V2 answered:** PriceAmount is VND/kg; selected fee/total/payment
   amounts are VND, counts are distinct. ProductAmount is confirmed CNY; unselected aliases and
   exchange-rate effective time remain unresolved.
6. **Owner-authorized read scope answered:** ADR007 dated NEXORA-054 amendment
   records own-account portal access and automatic encrypted-password login;
   hard-close and remaining auth/live gates stay unchanged.
7. **Unresolved:** cancellation, return and exceptional flows.
8. **Partly answered:** ChinaStoreID resolves origin name via chinaStores;
   ReceivePlaceName supplies destination directly, not a ReceivePlaceID join.
   Vietnam local time (UTC+7; retained owner policy) and ExportDate selection are owner-confirmed; ExDate only guards conflicts.
9. **Product shape answered:** ProductName is a scalar string (one item line when
   nonempty), not an observed product array. Quantity/per-item value mapping and
   actual maximum charge/item rows per parcel remain unverified. ProductNumber is
   the confirmed aggregate itemCount; NumberOfPack/RealNumberOfPack are declared/actual counts, owner-confirmed2026-11-20.
10. **Separate flags answered:** services use IsGuarantee/IsCheck/IsFragileGoods/IsFoam,
    not fee presence. Owner confirmed IsFragileGoods = Đóng gỗ and IsFoam = Bọt khí
    directly on Uniship on 2026-11-15 (mapping table above). Retail uses independent
    serviceSummary facts; deprecated chargeSummary flags retain fee-presence semantics.
    Numeric1/0/null flags are now owner-confirmed; unselected fee currencies remain gates.

Confirmed status codes and owner authorization do not settle the remaining
[unknowns and guessing risks](../integrations/uniship-portal-api.md#unknowns-and-the-consequence-of-guessing).
Production capabilities remain unregistered and Carrier live traffic remains closed.

## Implementation roadmap

1. This documentation design task (NEXORA-049), with cardinality resolved by v3.
2. Shipment backend core: aggregate, schema, fenced persistence and read API;
   test-first domain and genuine PostgreSQL status/FK/uniqueness/rollback tests.
3. [NEXORA-045](../tasks/completed/NEXORA-045-pager-filter-convergence.md) in parallel;
   complete shared Pager/filter follow-ups before Shipment UI integration.
4. Connect Retail UI to real read API with exhaustive tab mapping.
5. Uniship Shipment adapter only after official documentation and the ten verifications.
   The [child snapshot bounds and batch writes prerequisite (issue #50)](https://github.com/dinhphuquy2k1/nexora/issues/50)
   is resolved by NEXORA-053, with real SyncRepository timeout measurements.
   All other authorization/adapter/capacity prerequisites remain.
6. Later: independently authorized provider Customer/Shipment capabilities and
   separately justified storage/unused-field cleanup (not prerequisites to Core);
   multi-employee data-owner access and Nexora business operations,
   manual/Excel ingestion and further shipment kinds/providers.

Customer Sync is not a prerequisite to Uniship Shipment Sync or Shipment Core.
Future providers may support CUSTOMER, SHIPMENT or both through independent
static pairs; any provider-specific coordinated ordering needs its own evaluation.
No scheduler/worker per type, implicit external Customer matching or flag-only
activation is introduced. The NEXORA-054 portal contract confirms the owner-reported status dictionary and
read-access scope; unresolved field semantics and remaining live gates still block
activation. No production mapper or adapter is added by that documentation task.

## Core implementation contract — NEXORA-050

Before implementation, the normalized provider command distinguishes an absent
`charges` collection (preserve current lines), an explicit `{complete: true,
lines: [...]}` valid snapshot (reconcile every ordered position), an explicit
complete empty snapshot (clear), and partial/malformed/ambiguous data (reject the
entire source proposal; preserve current state). A later authorized adapter must
prove completeness from its official API contract; synthetic fixtures do not.
Reconcile by `line_no`: preserve unchanged row IDs, update changed position values,
insert new positions and delete absent positions only for complete snapshots.
Order changes update position contents without moving unique keys. No generic
aggregate save, bulk delete/reinsert, money conversion or total recomputation.
Amounts are decimal strings validated against precision/scale before PostgreSQL
can round. Charge labels do not establish unverified provider meanings.

The current core code convention is `SHP000001` (at least six sequence digits),
`shipment_code_seq` and `next_shipment_code()`, following the Customer pattern.
PostgreSQL generates this internal business identifier from one global sequence
per Nexora instance: 1 → SHP000001, 123 → SHP000123, 999999 → SHP999999 and
1000000 → SHP1000000. Six digits is a minimum width, not a maximum. Allocation
never resets per date, owner, carrier or account; rollback/consumption gaps are
acceptable, so numbering is not gapless. Database UNIQUE protects code identity.
Provider payloads cannot assign/mutate code. External tracking_code may repeat,
and Sync matches source_identity_id, never this internal code.
V3 supersedes v2's historical VD implementation decision; verification evidence
and immutable historical snapshots remain in the active task.

Provider-only creation takes a separate trusted owner/source/provider/connection
scope. Root ID/code remain unassigned until DB persistence. Hydration loads the
actual root and ordered Charge children under locks; provider operations cannot
set identity or Nexora-owned state. Snapshot copies preserve current omitted fees.
An explicit normalized providerChangedAt supplies a history-only stage time;
providerUpdatedAt remains the root source-update time. Omitting stage time means
NULL in history, never a fallback to source update or local observation time.

last_synced_at records the last applied provider operation, not every unchanged
fetch. An unchanged payload with the same processor is skipped by the Sync engine
and does not rewrite Shipment/charges/history merely to update this timestamp.

## Retail list data contract — NEXORA-051

Shipment API reads lock the owner's users row FOR UPDATE. The Sync worker locks it FOR SHARE through public.sync_lock_user() in shared authorization mode, so reads and worker writes exclude each other while worker jobs may run concurrently. Page, counts and child summaries are read inside that single locked transaction. Future Nexora write commands on shipments or child tables must lock the owner's users row FOR UPDATE. A REPEATABLE READ read snapshot may replace the exclusive read lock only after measured contention, in a separate task.

Each summary adds nullable originWarehouse, exact-string weightKg, packageCount,
itemCount, exact-string declaredValue and declaredCurrency. chargeSummary contains
unitPrice, domesticShipping, insurance, counting, woodPacking and bubbleWrap with
state NONE/SINGLE/MULTIPLE: 0 lines means NONE with NULL amount/currency; 1 means
SINGLE with exact amount::text/currency (preserving explicit "0.00"); 2+ means
MULTIPLE with NULL values. Never add amounts, pick a single line when multiple exist,
convert currencies, or derive fees from service enabled flags. Four legacy flags
(`hasInsurance`, `hasCounting`, `hasWoodPacking`, `hasBubbleWrap`, deprecated in OpenAPI)
indicate existence of INSURANCE, COUNTING, WOOD_PACKING and BUBBLE_WRAP rows, provisionally,
and remain independent of `serviceSummary`.

milestoneSummary has originReceivedAt, originDispatchedAt, destReceivedAt and
destDispatchedAt nullable ISO times; destWarehouse is only DEST_RECEIVED.location_name.
itemSummary has the lowest-line name or NULL and lineCount>=0, not a quantity sum
or replacement for provider itemCount. No reported time is invented from history.

Keep existing page/count/stats queries, filters and pagination. Nonempty pages add
exactly3 grouped queries on shipment_id=ANY(page UUIDs) for charges, milestones
and items/min line/count, within the same transaction; join per-root Maps in TS.
Empty pages skip child queries. No per-shipment SQL/N+1 or root summary columns.
Detail inherits all summaries and adds full milestones in canonical code order
and items ordered by lineNo. CLAIM_FILTER_UNAVAILABLE is422, same code and safe
envelope; provider claims remain unavailable. In the NEXORA-051 backend scope, UI,
advanced server filters, claims,
provider_attributes/trigram, real adapters and registration remain out of scope.

### Item reported unit value

shipment_items additionally stores nullable unit_value NUMERIC(18,2) and currency CHAR(3), both NULL or both present. CHECKs enforce the pair, reject NaN/negative values and require uppercase three-letter currency. Domain reuses exact DecimalValue/currency policies and rejects number inputs, overscale/overflow and incomplete pairs on input and hydration. Missing/null fields mean NULL in an authoritative item snapshot. Worker may INSERT/UPDATE both payload columns; API remains SELECT-only.

This is the carrier-reported declared value per product unit, distinct from shipment_charges.UNIT_PRICE (freight unit price) and shipments.declared_value (whole-parcel declared value). Never multiply by quantity, sum or reconcile these values. List itemSummary stays firstName/lineCount without prices; detail items include exact decimal-string unitValue and nullable currency.

## Retail read integration — NEXORA-052

The protected Retail screen consumes the existing list/detail/history APIs with
server pagination and counts. Five physical stage tabs map exhaustively; UNKNOWN
is shown in All with a warning, while the claim tab remains disabled and uncounted.
Legacy advanced filters remain inert. Create/export stay disabled. Reported decimal
strings retain exact precision; no client money aggregation is performed. Detail
shows ordered charges/items, canonical milestones and observed stage history.
This Web integration changes no backend contract and enables no Sync provider.

## Bounded provider child snapshots — NEXORA-053

Provider normalization accepts at most50 charge lines,500 item lines and4 unique
milestones per shipment. Exceeding a bound raises VALIDATION_ERROR and the existing
processor resolves that shipment as REJECTED_SOURCE; valid siblings on the same
page still apply. These incoming limits are distinct from persisted SMALLINT
lineNo representation (1..32767); legacy stored snapshots still hydrate. Existing
64KiB Sync payload bounds remain independent. No API/DTO/SDK/schema change.

Each present nonempty collection uses one parameterized INSERT SELECT FROM unnest
with typed parallel arrays and the existing conditional ON CONFLICT update,
followed by excess-row deletion: at most2 child write statements per table,
independent of row count. Empty collections delete all; absent collections perform
no child writes. Stable keys/IDs and IS DISTINCT FROM preserve unchanged row xmin;
nullable quantities, values/currencies, labels and locations stay null. All child
writes remain within the existing root/history/source/outcome transaction and final
lease fence. Sync retains LIMIT100,15000ms timeout and retry/lease/version policy.

The capacity target is first apply≤7500ms for100 shipments each carrying50 charges,
500 items and4 milestones, leaving half the transaction timeout. Test evidence also
records changed and identical payloads; identical source payloads skip binding
writes. The approved500→250→100 item fallback was not needed locally. Synthetic
capacity evidence does not register or authorize a Shipment capability or Uniship
adapter; verify actual provider maxima in checklist point9 before activation.

## Independent service facts — NEXORA-055

Shipment owns Service children alongside charges, milestones and items. Each row
has id UUID generated by PostgreSQL, shipment_id FK (DELETE CASCADE, UPDATE NO ACTION),
service_code VARCHAR(32) and enabled BOOLEAN NOT NULL, without an enabled default.
UNIQUE(shipment_id, service_code) supplies the lookup index; the validated closed
CHECK matches Shared ShipmentServiceCode: INSURANCE, COUNTING, FRAGILE_GOODS, FOAM.
These are provider-neutral reported facts, not fees or verified Uniship mappings.
A true row is known enabled; a false row is known disabled; no row is unknown.
There is no is_known flag, backfill, fee inference or service-to-charge derivation.

Normalized services?: { complete:true; entries:readonly {serviceCode,enabled}[] }
is authoritative only when present. Absence preserves; complete empty clears;
missing entries become unknown. Strict booleans, exact keys, unique known codes
and the four-entry catalogue bound are validated atomically. Immutable children
retain IDs by code. SQL batch upserts update enabled only when distinct, preserving
unchanged IDs/xmin, and delete excluded rows only for a complete snapshot. Existing
Sync source/version/lease fences and transactions govern all children; service-only
changes do not fabricate stage history. SQL/programming failures propagate.

List/detail serviceSummary has insurance, counting, fragileGoods and foam, each
boolean|null; ordered detail services contain id/serviceCode/enabled. Legacy
chargeSummary.hasInsurance/hasCounting/hasWoodPacking/hasBubbleWrap remain deprecated
fee-presence booleans with their original meaning. Neither representation falls
back to the other. Four page-scoped child queries share the existing locked actor
transaction; empty pages query no children, detail authorizes its owner first.
Retail insurance/counting and the owner-confirmed Đóng gỗ/Bọt khí columns use
serviceSummary.insurance/counting/fragileGoods/foam, with unknown distinct from
false in accessible labels. RETAIL_SERVICE_CATALOG_PRESENTATION remains NOT
VERIFIED for a separate owner-approved column/label/detail presentation task; this
foundation does not claim that UI redesign or any live provider integration.

## NEXORA-060 — owner-confirmed Mapping V2 (2026-11-20)

The dated ADR-011 amendment implements canonical columns plus existing children
and bounded typed reference attributes. packageCount is NumberOfPack (declared
count); actualPackageCount is RealNumberOfPack, independently nullable. destinationWarehouse
is the provider destination name. providerPaidAmount/providerRemainingAmount are
reported VND amounts, not sums of charges or Nexora accounting balances;
providerPaidAt is the reported payment time. Never calculate total by adding these
amounts. Missing/null provider facts preserve prior state; explicit zero writes zero.

chargePatch.lines accepts only WEIGHT_FREIGHT, INSURANCE, COUNTING, WOOD_PACKING and BUBBLE_WRAP
with exact amount/currency. Unique existing charge code updates its line while
preserving ID, position and label; absent code appends. Multiple existing matches
raise ShipmentPatchConflict and NEEDS_REVIEW/SOURCE_CONFLICT atomically. New collections
are capped at50; legacy larger collections may update existing targets but not grow.
milestonePatch.entries updates by canonical code; omitted location/other milestones
and labels survive. Complete snapshots retain previous replacement/empty semantics;
complete and partial input for the same collection is rejected. The aggregate merges
against locked current state before reusing conditional stable-key batch persistence.
No stage-history row is added merely for enrichment.

providerAttributesPatch merges four known slots under schemaVersion1 and the trusted
provider namespace. Omitted/null leaves preserve; nested freight price is a complete
typed object. The stored schema and 1024-byte limit are validated on hydration too.
No raw JSON reaches API/Web. Summary adds actualPackageCount, destinationWarehouse
and typed freightUnitPrice {amount,currency,unit}; detail adds providerPaidAmount,
providerRemainingAmount, providerPaidAt, originWarehouseProviderId, providerCreatedAt
and lastMileMethod. Legacy nullable rows remain readable. Retail uses actual currency
and /kg for mapped prices, legacy UNIT_PRICE currency without an invented unit, and
separate declared/actual counts and source-reported financial facts.

Owner decision2026-11-22: Uniship development processor defaults to version1.
Mapping V2 names the field mapping, not a processor upgrade. New richer observations
advance sourceVersion1→2 under the same processor1; identical repeats stay2.
This does not change source identity, FULL scope,
owner locks, lease/version fencing or production hard-close. Reprocessing old minimal
staging cannot recover never-staged fields; new observation under the same source key
is required. Owner discussion fixtures establish mapping acceptance, not new live
provider evidence or NEXORA-058 production readiness.

## NEXORA-060 review v2 — owner evidence2026-11-20

Vietnam local time (UTC+7; retained owner policy). The intervening UTC-only interpretation is superseded as current policy; the conflicting observation remains open for review.
OrderMD59639 CreatedDate2026-11-20T03:03:16 displayed20-11-2026 10:03:16; browser
session began03:02:35UTC. Parcel343558 ModifiedDate03:19:58 preceded capture03:20:50UTC.
parseUnishipLocalTimestamp validates source calendar/format/milliseconds and subtracts7hours to store UTC. The original helper body is retained. UI
Vietnam-time rendering stays unchanged; no automatic repair of previously normalized
shifted timestamps or live backfill is claimed. Immutable snapshotv1/evidence remain
historical and are not current timestamp-correctness proof.

Owner saw numeric1 labels in all four columns: Bảo hiểm chính ngạch đường bộ,
Kiểm đếm gói A, Dịch vụ đóng gỗ, Dịch vụ bọt khí. Map IsGuarantee→INSURANCE,
IsCheck→COUNTING, IsFragileGoods→FRAGILE_GOODS, IsFoam→FOAM; numeric0 is false,
null/missing creates no row (unknown), other values raise VALIDATION_ERROR through
the existing safe source rejection path. Existing complete:true services snapshot
contains supplied numeric flags only; if all missing/null, omit services. Omitted
entries inside a supplied complete snapshot become unknown per existing semantics.
Fees never imply service state. CheckFeeVND is COUNTING VND, including0.0.

ProductAmount1000 corresponds to GIÁ TRỊ(¥)1,000: exact nonnegative declaredValue
with CNY. ProductNumber23 corresponds to SỐ SẢN PHẨM23: strict aggregate itemCount.
Nonblank ProductName becomes one complete item {name}; null/trim-empty omits items.
No inferred item quantity/unit value. FeeShip/FeeShipVN/FeeOther/unsuffixed fees remain
deferred because no nonnull owner sample establishes their semantics. No migration,
grant, API/SDK contract change, source identity/FULL/fence change or production enablement.

Owner decision 2026-11-20: package_count holds NumberOfPack (declared count). The Uniship UI column 'SỐ KIỆN (CHÍNH)' showed 0 while NumberOfPack was 1 on all weighed samples; its source is unknown, so Nexora's value may differ from that column.

## Latest retained-time policy — owner request2026-11-21

Owner decision 2026-11-20: Vietnam local time (UTC+7). Conflicting observation kept for review: order MD59639 API CreatedDate 2026-11-20T03:03:16 while the Uniship UI showed 20-11-2026 10:03:16.

The policy remains UTC+7→UTC with the original parseUnishipLocalTimestamp body.
The preceding UTC-only decision/synthetic test expectations are now historical,
not current policy or proof resolving this conflict. All selected service/product/
COUNTING mappings and both count sources stay unchanged. Web explicitly renders
Shipment milestones in Asia/Ho_Chi_Minh, independently of host timezone.

NEXORA-058 must, after first controlled real sync and before enabling automatic
schedules, compare warehouse import/export times of three parcels between Nexora
and Uniship UI. Record redacted observations. If Nexora is7hours off, stop/keep
automatic schedules disabled, implement a separate task switching interpretation
to UTC, then sync fresh observations again to overwrite provider-owned timestamps
under existing source/version/transaction fences. Stage history is not fabricated.
This task performs no live sync and does not open production.

## FULL Sync visibility lifecycle — NEXORA-062

Shipment owns derived ACTIVE(sync_hidden_at NULL,missing_streak0), SUSPECTED_MISSING
(nonnull,1) and CONFIRMED_MISSING(nonnull,>=2). This is not logistics_stage,
provider_status or an interpretation of Uniship SoftDeleted. Missing means absent from
an eligible observed scope, not proven upstream deletion. Never hard delete.

A pure Shipment policy evaluates admitted capability, technical validity, matching
scope/baseline and explicit safety limits. Set-based persistence is a reviewed
aggregate-hydration omission: only the two visibility columns change; no100k aggregate/
child hydration or generic full save. First missing sets timestamp/streak1; subsequent
qualified missing preserves timestamp and increments once. Seen hidden identities
restore NULL/0 even with unchanged payload or REJECTED_SOURCE and no processor apply.
UPDATE only absent or hidden rows, so all-ACTIVE/all-seen scans write0 visibility rows.
updated_at/last_synced_at, stage/history, IDs, Customer/assignee/note and children are
unchanged by reconciliation. Actual provider apply remains a separate existing action.

Candidates use exact source owner/provider/account/SHIPMENT/scheme plus root owner/
provider and stable source UUID, never tracking code. Manual/NULL-source/incompatible
sources are excluded. NULL connection after deletion is allowed; any different nonnull
root connection is conservatively SOURCE_SCOPE_CONFLICT, never silently reassigned.
Reconnecting the same account reuses source/Shipment IDs and compatible baseline.

First qualified newly admitted scan establishes baseline without hide/restore. Empty
scan with existing candidates is anomalous and cannot bootstrap. Skipped, failed,
cancelled, untrusted or incomplete jobs cannot increment/reset streak or restore.
A changed fingerprint always requires a separately designed migration/repair policy;
no automatic rebootstrap or hidden reset across narrow/wide query scopes. At int32
streak limit, skip the entire operation; a later seen identity can still restore.

Default list/search/stage counts/total/pagination share sync_hidden_at IS NULL.
Detail/history use the same owner/visibility rule and404 NOT_FOUND. No hidden-state
DTO/SDK or privileged bypass endpoint is introduced. Retail manual refresh/reopen/
error retry revalidate server data; no Sync completion signal/global polling is
invented. Parent manual refresh remounts an open detail read; detail keys include
session epoch. Any revalidation NOT_FOUND or denial clears retained detail even when
a sibling transport error arrives first. Data may remain from its last successful
read until an actual revalidation occurs; no immediate push-update claim is made.
The Retail toolbar Làm mới and error Thử lại share list/statistics/open-detail
revalidation; they only read Nexora data, never start a provider SyncJob or reload
the document. Invalid/unsupported queries and pending reads disable toolbar refresh.
Search, stage, legacy inert filters and page size remain unchanged. A successful
current-query/API/session response whose pagination.totalPages no longer covers
the current page replaces the URL with the last valid page (at least1) and fetches
it; retained loading/error totals and uncommitted search never drive recovery.
During an out-of-range transition the range is unavailable, never reversed or a
fabricated valid-page range. User navigation retains existing Back/Forward behavior.

## Controlled runtime composition — NEXORA-058 (2026-11-24)

Earlier unregistered-capability statements record their milestone baseline. Shared
API/Worker composition can now register the existing Uniship Shipment binding only
under explicit runtime readiness and account-scoped activation. The external live
gate remains closed. Mapping V2, UTC+7, FULL100/source identity, processor1, existing
Domain invariants and reconciliation v3 are unchanged. Missing reconciliation JSON
still records POLICY_NOT_CONFIGURED without hide/restore; no production thresholds
are supplied. The first live manual sync, three-parcel timezone comparison, remaining
external semantics and owner-approved AUTO/reconciliation gates remain separate in
[the activation runbook](../tasks/evidence/NEXORA-058/external-gates-and-runbook.md).

## NEXORA-076 Customer assignment

Shipment owns its nullable Customer reference. A single command assigns or
reassigns 1–100 visible Shipment roots for the owner. The target must be an
ACTIVE Customer of that owner. Each Shipment supplies its previously observed
Customer ID, including null. All snapshots must match before persistence.
Moving a Shipment from another Customer requires explicit confirmation.
Already linked roots are unchanged, including updater and timestamp.
The API serializes assignment, eligibility and visibility with the existing
owner-first lock order. Provider ingestion and reconciliation retain ownership
of their existing fields and preserve Customer links.
