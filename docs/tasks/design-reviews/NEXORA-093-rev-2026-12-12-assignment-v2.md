# NEXORA-093 · Shipment assignment runtime diagnostic amendment

Task ID: NEXORA-093
Classification: SIGNIFICANT
Task Reference: docs/tasks/active/NEXORA-093-retail-customer-assignment.md
Plan revision: rev-2026-12-12-assignment-v2
Design Snapshot: docs/tasks/design-reviews/NEXORA-093-rev-2026-12-12-assignment-v2.md
Reviewed baseline: ff547f0b8f4d4360ca4c6e8f3fd5fe7bc7b38546
Documentation Impact: REQUIRED

This amendment incorporates [the v1 design, reuse matrix, security boundaries
and regression plan](./NEXORA-093-rev-2026-12-12-assignment-v1.md).
The runtime trace identified that the centralized failure path logs request ID
and status but supplies no exception category or raw-query SQLSTATE. The absent
category makes permission drift and other database failures indistinguishable.
The original runtime and its logs are unavailable.

## Design Review & Reuse Decision

| Component                | Existing implementation                                                                                                               | Domain owner                      | Reuse alternatives                                                                  | Selected approach                                                                                                                                                                            | Rationale                                                                                                                  | Risks                                                                                                  | Verification                                                                                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| HTTP error diagnostics   | apps/api/src/http.ts ErrorFilter and request finish log; sync/infrastructure/worker-failure-log.ts uses allowlisted worker categories | API transport                     | Log raw exceptions, import worker machinery or extend the centralized HTTP filter   | Emit the request ID, HTTP status and a closed allowlist of failure codes. Classify unexpected errors generically when no code matches                                                        | Correlate database failures without serializing exception details or depending on Prisma in the HTTP layer                 | Unknown throwables or property accessors; duplication of unrelated worker policy; sensitive log fields | RED/green HTTP filter tests, controlled PostgreSQL rejection, request ID correlation                              |
| Grant drift verification | packages/database/scripts/provision-runtime.mjs and apps/api/integration/fixtures/shipment-assignment-remediation.cjs                 | Database and Shipment test owners | Test as admin, force an opaque HTTP error or reproduce ACL drift in the isolated DB | Run the real authenticated assignment with the app role against missing Shipment column grants, then run canonical provisioning on the same database and retry with a fresh explicit command | Establish the failure mechanism and prove privilege and data restoration without assuming the owner runtime has that fault | Controlled drift is not owner-runtime evidence                                                         | Compare exact privileges and authenticated response, request ID and unchanged row before and after rejected write |

The HTTP response schema, error codes and status mapping are unchanged. The
HTTP filter can recognize the safe shape of a raw-query database failure
without importing database infrastructure. It reads only Prisma code and
SQLSTATE from a closed allowlist, never emits a raw message, stack, exception
name, SQL, metadata object, path, request body or headers. Classifier errors are
handled as unexpected failure. No API authority, database role, migration,
application transaction or security boundary changes.

Extend the existing HTTP filter test first and record RED. Then verify the
filter and include an authenticated HTTP regression for deliberately removed
grants on the fixture-owned database. Existing canonical provisioning is the
control for restored access. Run the API tests, docs and contract checks, and
the Docker role suite. Backend architecture owns the added logging contract.
Document the observed results separately from this immutable design.
