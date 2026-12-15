# NEXORA-098 · Saved configuration replay byte limit

Task ID: NEXORA-098
Plan revision: rev-2026-12-15-preferences-v3
Reviewed baseline: 76e55043eb7e72e2d6826e0b9b52d3a04f738f7d
Classification: SIGNIFICANT
Documentation Impact: REQUIRED

## Confirmed F06 defect and delta from v2

On 2026-12-15 the signed restricted PostgreSQL HTTP suite reproduced
POST 201 and PUT 200 from an under-cap UTF-16LE JSON request carrying
semantically valid Search criteria. Their serialized UTF-8 configuration
exceeded 100 KiB. Canonical UTF-8 Search replay returned 413. An equivalent
disposable stored JSONB row returned 200 from GET and List. The request parser
limits the byte length of the incoming document, not the size of its later
UTF-8 serialization. UTF-16 code-unit lengths and canonical operand limits
do not enforce the transport budget.

Apply the existing 100 KiB API JSON limit to the bytes of the compact,
canonical UTF-8 configuration produced by the Preference serializer. Use
the same named byte limit for the existing Express JSON transport.
Keep UTF-16 support and the existing transport parser behavior. An
oversized request received at the parser retains 413. A parsed write whose
configuration exceeds the canonical Search replay budget is invalid
configuration and returns the existing safe 400. Detail and List use the
same validation for stored records and return safe 500 on a corrupt
requested row/page. Exact revision replacement with valid v1 criteria
and exact revision deletion keep their current recovery policy.

## Reuse and boundaries

| Component           | Owner and source                                               | Alternative considered                                                        | Selected result                                                                             | Verification                                                                                                       |
| ------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| API JSON byte limit | API transport, `apps/api/src/http.ts`, Express                 | Change charset support or raise the transport cap                             | Name the existing cap and use it in transport and replay validation                         | Exact HTTP boundary and existing parser/error/Identity regression                                                  |
| Wire validation     | Preferences, `filter-preference-input.ts` and existing adapter | Duplicate Search parser, separate read check, or a schema migration           | Reuse the existing serialized wire and count UTF-8 bytes in the shared read/write validator | Genuine UTF-16 ingress, ordinary UTF-8, Unicode escaping, 102400/102401 evidence, safe stored rejection and replay |
| Recovery            | Preference adapter and existing revision policy                | Rewrite stored rows, filter them out of List, or introduce a special endpoint | Preserve fail-closed reads and existing explicit verified mutations                         | Snapshot comparison and owned exact/stale/foreign revision cases                                                   |

No migration, version bump, data rewrite, new endpoint, locking change or
Search criteria behavior change is part of v3. The guard applies to the
configuration sent directly to Search and does not reserve room for arbitrary
fields the caller might add. Retain v1/v2 as immutable. API Contract owns
write/read semantics and documentation of the replay budget. Testing owns
fixture and verification evidence.
