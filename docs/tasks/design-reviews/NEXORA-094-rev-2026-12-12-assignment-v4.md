# NEXORA-094 v4 · Restore Health ownership and simplify Retail assignment

Task ID: NEXORA-094
Classification: SIGNIFICANT
Plan revision: rev-2026-12-12-assignment-v4
Reviewed HEAD: 6b262448a0980566a5ad0e6c37df222390ba8581
Pre-assignment PR baseline: 94590dd6702bd2e909a9b3f90924f4ed21686bb1
Documentation Impact: REQUIRED

The owner's narrowed scope supersedes the earlier remediation scope. PR #91
retains its NEXORA-092 preflight binding and NEXORA-093 scope. The owner reports
POST request `8199efbc-208b-4739-97dd-03e497437630`. The initial read-only
inspection finds no access to that installation or its matching log. Earlier
disposable 42501 evidence does not establish the original cause. Use the
existing sanitized HTTP diagnostic and leave the write path intact unless
the reported failure can be traced to an actual owner.

| Component                  | Existing implementation                                                                                                             | Owner                                 | Alternatives and decision                                                                                                                                                                                                                                              | Risk and verification                                                                                                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Health readiness           | `health/infrastructure/database.adapter.ts` and existing Health HTTP integration                                                    | Health                                | Revert to the connectivity query from the PR baseline. Retire the assignment privilege probe and the corresponding health assertions.                                                                                                                                  | Preserve storage checks, service shape and database outage handling. Confirm the normal and failed connectivity paths through existing integration.                                                            |
| Assignment and permissions | Shipment aggregate planner and locked adapter, canonical `provision-runtime.mjs`, SQL permission suite and central `http.ts` filter | Shipment, Database and HTTP transport | Keep the endpoint, locks, owner scope, audit, contract and bounded diagnostics. Compare no-op behavior on real persisted rows. Remove the duplicate injected-ACL integration scenario while retaining the genuine persistence rollback and canonical permission tests. | Confirm ASSIGNED/REASSIGNED/UNCHANGED, authorization, stale snapshots, audit and safe errors. Runtime provisioning remains the database owner's responsibility.                                                |
| Retail presentation        | `useShipmentCustomerAssignment.ts`, `CustomerAssignmentModal.tsx`, existing picker and Toast                                        | Retail                                | Remove notice, duplicate reassignment callout, technical status copy and display-only state. Use the normal submit label and one concise success message. Retain exact receipt/fresh read and operation ownership; use concise feedback on real failure.               | Test same-customer UI and actual reassignment confirmation first. Preserve double-submit, stale responses, ambiguous outcomes and independent Shipment actions.                                                |
| Runtime regression         | `browser-login-smoke.mjs` and `retail-browser-checks.mjs` authenticated CDP harness                                                 | Test runtime                          | Remove retained-stack upgrade, role revocation and health matrix. Use a temporary fixture-row constraint in the validated disposable project for the real-failure browser case. Keep prior browser cases and real commit/no-op evidence.                               | Verify the safe correlated failure, unchanged row, deliberate retry and updated Retail view. Remove the fixture constraint before retry and clean it on failure. Never modify an owner volume or installation. |

Record RED/GREEN for the scoped presentation and Health regressions, run
targeted real PostgreSQL and browser tests, then the documented quality and
exact-head Foundation gates. Canonical documentation covers Health,
Shipment assignment presentation, database/runtime ownership, browser testing,
and private owner diagnostics. Preserve immutable v1–v3 snapshots and all
historical PASS/FAIL rows. Record actual installation and independent review
disposition separately from disposable evidence.
