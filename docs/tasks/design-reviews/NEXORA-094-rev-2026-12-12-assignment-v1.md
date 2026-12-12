# NEXORA-094 · Fix Retail Customer Assignment Runtime Failure and Scoped Mutation Recovery

## 1. Task identity

Task ID: NEXORA-094
Classification: SIGNIFICANT
Task Reference: docs/tasks/active/NEXORA-094-retail-customer-assignment.md
Plan revision: rev-2026-12-12-assignment-v1
Design Snapshot: docs/tasks/design-reviews/NEXORA-094-rev-2026-12-12-assignment-v1.md
Reviewed baseline: 94590dd6702bd2e909a9b3f90924f4ed21686bb1
Documentation Impact: REQUIRED

## 2. Scope

Verify and diagnose the authenticated assignment on existing provider-ingested shipments. Correct an evidenced server or upgrade defect at its owner. Admit same-customer completion in Retail and reduce recovery to the affected Shipment. Exclude bulk UI, provider calls, new endpoints, mutation replay, and owner database or volume operations.

## 3. Canonical ownership

ADR-008 and ADR-009 govern design. Frontend Architecture and Reusable Components own Retail controller composition. Testing owns reproduction and execution. Database, Runtime, API Contract and Shipment domain will be updated only if their facts change.

## 4. Inspection

Traced assignCustomer through ShipmentController, ShipmentService, assignment parser, ShipmentWritePort, ShipmentAdapter and planCustomerAssignment to PostgreSQL. Examined provision-runtime.mjs shipment/customer/user grants, existing runtime smoke, shipment integration fixtures and role assertions. The frontend trace covers the SDK parser, assignmentFailure, controller reconciliation, CustomerAssignmentModal, Retail page admission and shared desktop/mobile CustomerCell. Before changes, the policy and modal both reject same-target selection and page admission is globally dependent on an unresolved operation.

## 5. Design Review & Reuse Decision

| Component              | Existing implementation                                                                             | Domain owner     | Reuse alternatives                           | Selected approach                                                                                          | Rationale                                                   | Risks                                             | Verification                                                  |
| ---------------------- | --------------------------------------------------------------------------------------------------- | ---------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------- |
| Eligibility and update | apps/api/src/shipment/domain/shipment-customer-assignment.ts and infrastructure/shipment.adapter.ts | Shipment         | Existing planner or second write path        | Keep the planner, locked UPDATE and ordered response                                                       | Preserve optimistic concurrency and no-op audit             | Original runtime is unavailable                   | Authenticated provider fixture, unchanged row and concurrency |
| Runtime provisioning   | packages/database/scripts/provision-runtime.mjs and scripts/runtime-smoke.sh                        | Database/Runtime | Repeat existing provisioning or add grants   | Compare retained role and migrations with canonical startup. Amend only upon reproduced defect             | Preserve least privilege                                    | Test-only drift may differ from owner environment | Disposable Docker and retained-volume checks                  |
| Modal admission        | apps/web/features/retail-packages/shipment-assignment-policy.ts and CustomerAssignmentModal.tsx     | Retail           | Existing command or local completion         | Submit existing endpoint with a fresh expected value and no confirmation for same target                   | Enforce eligibility and server audit behavior               | Case, stale confirmation or invalid projection    | Unit and modal browser                                        |
| Recovery               | apps/web/features/retail-packages/useShipmentCustomerAssignment.ts                                  | Retail           | Single slot, row controllers or UUID records | Keep one controller and store dismissed blocked presentations by normalized UUID within the current epoch  | Preserve independent recovery and exact operation ownership | Stale read and cross-modal receipts               | Strict Mode controlled POST/GET and page scenarios            |
| UI and synchronization | RetailPackageListPage.tsx, RetailPackageTable.tsx and CustomerCell.tsx                              | Retail           | Global notice or local trigger               | Reuse row trigger to reopen the affected recovery and existing single receipt to refresh the accepted list | No duplicate queries or manual acknowledgement              | Read admission, focus and selection regressions   | Desktop/mobile, keyboard and read-race checks                 |

## 6. Alternatives

A second assignment endpoint or client-only no-op would bypass existing server eligibility and snapshot verification. Background retry or parallel per-row controllers would add transport and receipt ownership. Use one immediate GET after a response requiring reconciliation and one GET per deliberate local retry. A GET that still sees the original linkage can have beaten a pending POST. Retain local protection for that case. For target or different linkage, the prior expected value no longer matches, or the original command was a no-op. Subsequent deliberate edits use the newly observed snapshot and confirmation where required. Keep the existing linkage-based concurrency contract, which does not version ABA changes.

## 7. Domain and persistence

Shipment owns the root and customer linkage. Customer owns ACTIVE eligibility. Shipment UUID and expected customer UUID/null keep their strict parser. The application supplies a trusted actor and uses the write port. Infrastructure locks owner, eligible Customer and ordered Shipment roots, then writes only changed rows. No-op leaves all fields untouched. GET observations are facts about current linkage and do not confirm a POST.

## 8. Security, concurrency and performance

Preserve SessionGuard, OriginGuard, hidden and owner exclusion, current workspace epoch and list authorization, exact operation and read attempt fences. No background reads from parked records. A modal may be dismissed after the attempt reaches blocked state. Reopening its row resumes the existing operation under a new modal session. Other rows may open normally. Any receipt closes only its owning presentation. Use the existing refresh without inserting a row into a filtered projection. Keep authentication and authorization failure fail-closed across the page.

## 9. Compatibility

The command and DTO stay compatible with the existing SDK. Preserve existing schema and runtime grants unless the same restricted role reproduces a provisioning failure. Existing rows, session identity, list filters and selection retain their respective owners. No data migration is planned.

## 10. Test-first plan

1. Record the role, runtime revision, PostgreSQL state and authenticated response on baseline. Diagnose server failures before any production backend edits.
2. RED same-target command and browser recovery assertions. Extend real HTTP fixtures for provider linkage, no-op audit and same-target concurrency. Keep current error and rollback cases.
3. GREEN focused Node and Chromium tests. Extend real runtime smoke to exercise provider linkage and same-customer completion. Run canonical Docker and package checks plus exact-source CI.
4. Review the final SHA against these invariants and request owner review if an independent review is unavailable.

## 11. Integration and readiness

The owner directed delivery through existing PR #91. Its head already reserves
NEXORA-093 for carrier account projection. This task uses NEXORA-094, preserving
that record and the existing PR's NEXORA-092 preflight binding. The task's
initial working designs and evidence exist on the separate candidate branch
at 0d45a5667a089de8f661e7dc007b9fa8d572044b. Keep that history immutable.

Apply the assignment diff on top of the exact PR head. Keep NEXORA-092's
selection counts, bulk placeholders, customer status dot for ordinary unlinked
rows, truncation titles, keyboard and responsive controls. Preserve all existing
coverage for those changes. Validate the combined source with the same targeted
tests, full quality, and hosted PR gates. The reviewed main deployment baseline
for the isolated Docker experiment was ff547f0b8f4d4360ca4c6e8f3fd5fe7bc7b38546.

Read-only inspection and design review completed 2026-12-12. No design approval gate. Record runtime evidence in the active task. Any material scope change gets a new immutable revision.

## 12. Open issue

No access to the reported installation or its request logs. An isolated runtime can confirm or disprove hypotheses on the tested revision, with source and data provenance kept explicit.

## Runtime diagnosis and safe logging design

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
