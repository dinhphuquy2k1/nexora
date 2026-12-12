# NEXORA-093 · Fix Retail Customer Assignment Runtime Failure and Scoped Mutation Recovery

## 1. Task identity

Task ID: NEXORA-093
Classification: SIGNIFICANT
Task Reference: docs/tasks/active/NEXORA-093-retail-customer-assignment.md
Plan revision: rev-2026-12-12-assignment-v1
Design Snapshot: docs/tasks/design-reviews/NEXORA-093-rev-2026-12-12-assignment-v1.md
Reviewed baseline: ff547f0b8f4d4360ca4c6e8f3fd5fe7bc7b38546
Documentation Impact: REQUIRED

## 2. Scope

Verify and diagnose the authenticated assignment on existing provider-ingested shipments. Correct an evidenced server or upgrade defect at its owner. Admit same-customer completion in Retail and reduce recovery to the affected Shipment. Exclude bulk UI, provider calls, new endpoints, mutation replay, and owner database or volume operations.

## 3. Canonical ownership

ADR-008 and ADR-009 govern design. Frontend Architecture and Reusable Components own Retail controller composition. Testing owns reproduction and execution. Database, Runtime, API Contract and Shipment domain will be updated only if their facts change.

## 4. Inspection

Traced assignCustomer through ShipmentController, ShipmentService, assignment parser, ShipmentWritePort, ShipmentAdapter and planCustomerAssignment to PostgreSQL. Examined provision-runtime.mjs shipment/customer/user grants, existing runtime smoke, shipment integration fixtures and role assertions. The frontend trace covers the SDK parser, assignmentFailure, controller reconciliation, CustomerAssignmentModal, Retail page admission and shared desktop/mobile CustomerCell. Before changes, the policy and modal both reject same-target selection and page admission is globally dependent on an unresolved operation.

## 5. Design Review & Reuse Decision

| Component | Existing implementation | Domain owner | Reuse alternatives | Selected approach | Rationale | Risks | Verification |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Eligibility and update | apps/api/src/shipment/domain/shipment-customer-assignment.ts and infrastructure/shipment.adapter.ts | Shipment | Existing planner or second write path | Keep the planner, locked UPDATE and ordered response | Preserve optimistic concurrency and no-op audit | Original runtime is unavailable | Authenticated provider fixture, unchanged row and concurrency |
| Runtime provisioning | packages/database/scripts/provision-runtime.mjs and scripts/runtime-smoke.sh | Database/Runtime | Repeat existing provisioning or add grants | Compare retained role and migrations with canonical startup. Amend only upon reproduced defect | Preserve least privilege | Test-only drift may differ from owner environment | Disposable Docker and retained-volume checks |
| Modal admission | apps/web/features/retail-packages/shipment-assignment-policy.ts and CustomerAssignmentModal.tsx | Retail | Existing command or local completion | Submit existing endpoint with a fresh expected value and no confirmation for same target | Enforce eligibility and server audit behavior | Case, stale confirmation or invalid projection | Unit and modal browser |
| Recovery | apps/web/features/retail-packages/useShipmentCustomerAssignment.ts | Retail | Single slot, row controllers or UUID records | Keep one controller and store dismissed blocked presentations by normalized UUID within the current epoch | Preserve independent recovery and exact operation ownership | Stale read and cross-modal receipts | Strict Mode controlled POST/GET and page scenarios |
| UI and synchronization | RetailPackageListPage.tsx, RetailPackageTable.tsx and CustomerCell.tsx | Retail | Global notice or local trigger | Reuse row trigger to reopen the affected recovery and existing single receipt to refresh the accepted list | No duplicate queries or manual acknowledgement | Read admission, focus and selection regressions | Desktop/mobile, keyboard and read-race checks |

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

## 11. Readiness

Read-only inspection and design review completed 2026-12-12. No design approval gate. Record runtime evidence in the active task. Any material scope change gets a new immutable revision.

## 12. Open issue

No access to the reported installation or its request logs. An isolated runtime can confirm or disprove hypotheses on the tested revision, with source and data provenance kept explicit.
