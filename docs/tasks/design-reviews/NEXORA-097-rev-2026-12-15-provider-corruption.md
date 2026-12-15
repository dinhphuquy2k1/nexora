# NEXORA-097 · Provider corruption remediation amendment

Task ID: NEXORA-097
Plan revision: rev-2026-12-15-provider-corruption
Reviewed baseline: 1700127eb71339c9b80f02d86563288bacc5ee84
Classification: SIGNIFICANT
Documentation Impact: REQUIRED

## Authority and delta from v2

The owner-supplied SPEC SHA-256 is
`d5c8060720b0bfd1cc78a8cbdf1ba0529305dd73fc2ad93c8fbc1ff75aad302e`.
SPEC §§3.3, 3.5–3.6 and 4.3 govern presence, provider date and price, and
consistent counts. The owner selected option A for corrupt provider attributes
on 2026-12-15 after a genuine PostgreSQL reproduction. The PR base remains
`2b1183f43bdc26e1cb6e2cbf2029e07978f9431a`. The v1 and v2 snapshots stand as
historical records. All decisions in v2 outside this amendment continue to
apply.

## Business semantics and alternatives

A canonical valid envelope with a comparable value uses the existing
operator. SQL NULL or a valid envelope missing the field matches `isMissing`.
Legacy price without a comparable typed value still matches price `isMissing`.
Zero is present when the typed price is comparable. An existing envelope
rejected by the canonical parser is invalid and is ineligible for any query
containing a `providerCreatedAt` or `freightUnitPrice` condition. This includes
`isMissing`, `isPresent` and all positive and negative comparators. A valid
envelope missing one field remains comparable on its other field.

Option B would fail every page and count in the affected query scope when it
encounters corruption. It preserves strict failure in projection at the cost
of expanding the set of user queries that fail and requiring an integrity scan
before returning results. Option A maintains a consistent provider-filter
population and keeps ordinary Search and Detail fail-closed when they project
an invalid envelope. Retain existing sanitized HTTP diagnostics on these read
paths. Provider-filtered responses contain neither raw attributes nor a new
public corruption indicator. No migration or data repair is selected.

## Scoped implementation and reuse

| Component                  | Existing implementation                                                                 | Domain owner         | Alternatives                                                         | Selected approach                                                                           | Rationale                                                         | Risks                                                                 | Verification                                                                    |
| -------------------------- | --------------------------------------------------------------------------------------- | -------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Stored envelope state      | `shipment-search-attributes.queries.ts` and canonical `parseShipmentProviderAttributes` | Shipment             | Separate validity predicate or reuse existing checked JSON           | Use existing `checked` plus the distinction between SQL NULL and a rejected stored envelope | One SQL validator and no data rewrite                             | SQL NULL, invalid JSON and missing field can be conflated             | Genuine PostgreSQL parity and exact IDs                                         |
| Search population          | `ShipmentAdapter.search`, shared page/count lateral and base predicates                 | Shipment             | Add one predicate per compiler branch or reject via provider lateral | Apply one eligibility predicate inside the existing provider-only lateral join              | Covers all provider operators with the same page/count population | Global exclusion if the existing conditional lateral guard is dropped | Test provider/non-provider combinations, counts, stage, hidden and foreign rows |
| Projection                 | `attributes`, `rootProjection` and canonical parser in Shipment domain                  | Shipment             | Relaxed projection or preserve strict contract                       | Keep the strict parser and projection                                                       | Preserve Detail and ordinary Search data integrity                | Accidentally swallowing corrupt data                                  | Assert safe 500 for Detail and no-provider-filter reads                         |
| Contracts and verification | API contract and existing real PostgreSQL fixtures                                      | Shipment and Testing | New response field or reuse exact envelope                           | Document updated Search matching semantics and retain wire shape                            | No consumer changes or dependencies                               | Stale count claims                                                    | RED/GREEN, restricted role, exact CI and independent review                     |

The existing join is only included for a provider condition. Within it,
preserve genuinely absent attributes and envelopes producing a checked value.
Use the same join in both queries. Keep compiler comparisons, authorization,
lock semantics, Search read port, child batching and strict domain parsing.
Do not change schema, dependencies, Sync, Assignment, Sharing, UI or
selection. No production deployment or PR2 is included.

## Verification and acceptance

Rerun the original paging reproduction using three genuinely missing values
for each provider field, plus valid comparable rows, a legacy price, malformed
nested attributes, foreign/hidden rows and stable page order. Compare exact
IDs on pages 1, 2 and outside the range, and assert the same base counts and
per-stage totals. Move a corrupt row into the first page's sort region and
prove the filtered result is stable. Assert that non-provider Search and
Detail still fail safely when they project corrupt rows. Verify parser parity,
combined criteria, benchmark and read-only restricted-role behavior. Repeat
local and hosted quality at the final commit. An independent reviewer verifies
scope and the exact evidence. Branch protection stays an owner action.
