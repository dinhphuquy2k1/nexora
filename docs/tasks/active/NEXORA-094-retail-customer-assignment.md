# NEXORA-094 · Fix Retail Customer Assignment Runtime Failure and Scoped Mutation Recovery

Status: VERIFICATION PENDING
Capability: IMPLEMENTED
Verification: PARTIALLY VERIFIED

## Design Review & Reuse Decision

Task ID: NEXORA-094
Task Reference: docs/tasks/active/NEXORA-094-retail-customer-assignment.md
Classification: SIGNIFICANT
Plan revision: rev-2026-12-12-assignment-v4
Reviewed baseline: 6b262448a0980566a5ad0e6c37df222390ba8581
PR integration baseline: 94590dd6702bd2e909a9b3f90924f4ed21686bb1
Design Snapshot: docs/tasks/design-reviews/NEXORA-094-rev-2026-12-12-assignment-v4.md
Design SHA-256: f2d63c75feffd15f1ac514ca3069e5bd2433d45bda66684862a63b244d1aa0f1

The [versioned design review](../design-reviews/NEXORA-094-rev-2026-12-12-assignment-v4.md)
records the reuse audit, domain and transaction boundaries, and test-first plan.

| Component             | Existing implementations                            | Domain owner          | Reuse alternatives                     | Selected approach                                  | Rationale                                        | Risks                                        | Verification                                           |
| --------------------- | --------------------------------------------------- | --------------------- | -------------------------------------- | -------------------------------------------------- | ------------------------------------------------ | -------------------------------------------- | ------------------------------------------------------ |
| Assignment and grants | Shipment adapter and Database runtime provisioner   | Shipment and Database | Existing contract or second write path | Existing locked planner, UPDATE and provisioning   | Preserve owner, snapshot and audit semantics     | Missing privileges on retained installations | Signed worker-ingest and restricted-role HTTP fixtures |
| Runtime diagnostics   | API ErrorFilter and request finish logger           | API transport         | Raw exception or closed projection     | Allowlisted Prisma/SQL diagnostics with request ID | Trace HTTP 500 without private data              | Driver error shape can change                | Central filter test and authenticated 42501 case       |
| Editor and recovery   | Retail controller, Customer cell and shared Overlay | Retail                | Global operation or UUID-scoped record | Park blocked presentations by Shipment UUID        | Independent recovery and exact receipt ownership | Workspace and modal races                    | Strict Mode, browser and late-result assertions        |

Round 4 restores connectivity-only Health and keeps the assignment path with
Shipment. The Retail controller retains its concurrency and receipt guards
with a simpler editor. The browser exercises a single fixture-row persistence
error and deliberate retry in the existing authenticated smoke.

The historical [v1](../design-reviews/NEXORA-094-rev-2026-12-12-assignment-v1.md),
[v2](../design-reviews/NEXORA-094-rev-2026-12-12-assignment-v2.md) and
[v3](../design-reviews/NEXORA-094-rev-2026-12-12-assignment-v3.md) snapshots retain
their original audit.

| Classification | Round 4 audit                                                                                                                                                              |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| KEEP           | The Shipment transaction and canonical grants, 092 Retail List scope, exact receipt guards, real permission and rollback evidence.                                         |
| FIX            | Verify owner request diagnostics if accessible. In the disposable browser, check the existing-customer POST and safe deliberate retry against a genuine persistence error. |
| SIMPLIFY       | The normal same-customer editor, single success notice and concise failure feedback.                                                                                       |
| REMOVE         | Display-only state, duplicate alert and notice styles, duplicated ACL exercise and retained-upgrade orchestration from browser acceptance.                                 |
| REVERT         | Shipment permission checks and expectations in Health.                                                                                                                     |

## Domain invariants and Tactical DDD boundaries

Shipment owns the aggregate root and Customer linkage. Customer owns active
eligibility. The application passes trusted actor and strict command through
the existing write port. Infrastructure locks owner, Customer and ordered
Shipment roots before persistence; a fresh same-target command preserves audit
fields. The API owns the failure envelope. The Retail feature owns recovery
presentation and treats observations independently from write outcomes.

## Delivery scope

The owner directed this fix into [PR #91](https://github.com/dinhphuquy2k1/nexora/pull/91).
NEXORA-092 remains the PR's original preflight task. The PR head already reserves
NEXORA-093 for Shipment carrier account projection. NEXORA-094 binds the
assignment follow-up and preserves the earlier PR source and evidence.

## Acceptance

- Authenticated restricted-role assignment of an existing provider Shipment with committed linkage and safe error handling.
- Same-customer completion with no audit change; strict stale and confirmed reassignment behavior.
- Shipment-local recovery, exact receipt ownership and GET-only reconciliation without mandatory acknowledgement.
- Stable accepted-list query, filters, page, selection and focus.
- Exact-source tests, browser and Docker evidence, and independent review disposition.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

Retail uses the normal editor and a single success notice for assignment,
reassignment or same-target completion. Health measures connectivity and
storage. The central HTTP filter retains sanitized diagnostics. The
authenticated browser smoke runs the direct failure and retry sequence.

### Canonical owners

- docs/architecture/backend.md
- docs/architecture/database.md
- docs/architecture/frontend.md
- docs/architecture/runtime.md
- docs/operations/deployment.md
- docs/operations/setup.md
- docs/operations/testing.md

### Documentation verification

- pnpm docs:check
- pnpm preflight:check

## Evidence

| Claim                              | Evidence                                                                                                                                                                                                                                                                                                                                      | Date       | Result |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Baseline                           | Isolated runtime baseline at ff547f0b8f4d4360ca4c6e8f3fd5fe7bc7b38546                                                                                                                                                                                                                                                                         | 2026-12-12 | PASS   |
| Same-customer RED                  | Node policy regression failed with same-customer rejection on baseline.                                                                                                                                                                                                                                                                       | 2026-12-12 | FAIL   |
| Scoped recovery RED                | Chromium controller fixture rejected opening Shipment B when Shipment A was dismissed with an unresolved operation.                                                                                                                                                                                                                           | 2026-12-12 | FAIL   |
| Diagnostic RED                     | HTTP filter test received the safe response but found no request-correlated diagnostic on baseline.                                                                                                                                                                                                                                           | 2026-12-12 | FAIL   |
| Canonical Docker baseline          | PostgreSQL 17.11, 21 applied migrations, restricted nexora_app, API image c75480433a3d. An existing provider-backed fixture returned HTTP 200 ASSIGNED and then UNCHANGED with the entire row unchanged.                                                                                                                                      | 2026-12-12 | PASS   |
| Retained-volume drift reproduction | Deliberately removing the three column grants on an isolated Compose project returned HTTP 500 (request a1a34d13-7b2d-4ed9-82a3-f875c9062d34), with PostgreSQL 42501 and no row change. The same database and existing canonical db-runtime job restored the scoped grants. HTTP 200 followed (request 4cc5cb09-49b6-4fe9-ae4b-62a3b661b2a5). | 2026-12-12 | PASS   |
| API unit and HTTP filter           | Pinned Node 24.19.0 ran the Shipment assignment and HTTP filter Node tests (29 passes), including safe driver metadata projection.                                                                                                                                                                                                            | 2026-12-12 | PASS   |
| Restricted-role HTTP integration   | 28 tests on PostgreSQL 17.11 with worker-ingested fixture; forced grant drift logged P2010/42501, canonical reprovision restored exact grants, and the affected row linked on the next explicit request.                                                                                                                                      | 2026-12-12 | PASS   |
| Focused Retail tests               | 72 Node assertions including same-customer UI admission, access and late receipt fencing.                                                                                                                                                                                                                                                     | 2026-12-12 | PASS   |
| Returned 500 RED                   | Chromium SDK loopback reports blocked after original linkage despite a correlated completed Nexora response, before v2 implementation.                                                                                                                                                                                                        | 2026-12-12 | FAIL   |
| Returned 500 GREEN                 | The 38-scenario controller browser run distinguishes matching and mismatched request IDs. A correlated response reopens editing after one GET and one POST, with the POST outcome still unknown.                                                                                                                                              | 2026-12-12 | PASS   |

## Round 3 acceptance

| Claim                          | Evidence                                                                                                                                                                                                                                                                                                   | Date       | Result |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Readiness RED                  | Restricted-role HTTP regression at the v2 baseline returned 200 after the three column grants were deliberately revoked. The new assertion expected 503, with liveness still 200.                                                                                                                          | 2026-12-12 | FAIL   |
| Readiness GREEN                | PostgreSQL 17.11 restricted-role API gate returned 503 during controlled grant drift with live 200. Canonical provisioning restored ready 200 and authenticated assignment. 28 integration tests passed.                                                                                                   | 2026-12-12 | PASS   |
| Shipment permissions           | The signed disposable PostgreSQL suite exercised the app and worker column grants and append-only history.                                                                                                                                                                                                 | 2026-12-12 | PASS   |
| Controller browser             | 38 scenarios passed, including matching and mismatched response correlation and single-GET recovery.                                                                                                                                                                                                       | 2026-12-12 | PASS   |
| Host quality                   | Frozen install, lint and lint-policy tests, docs, preflight, generated contract identity and the full host quality command passed.                                                                                                                                                                         | 2026-12-12 | PASS   |
| Focused Compose browser        | E2E01–E2E08 passed in a validated Cloud project with host-packaged API/Web. Ten total POSTs included the real correlated 500, one deliberate 200 retry and the later UNCHANGED request. Two canonical retained starts preserved PostgreSQL 17.11, 21 applied migrations, credentials and the provider row. | 2026-12-12 | PASS   |
| Retained smoke assertion order | Foundation run 48954348592 reordered the same PostgreSQL mount entries after startup. The test compared their array order. The corrected comparison keys each mount by destination and retains every mount field.                                                                                          | 2026-12-12 | FAIL   |

Historical retained startup and earlier browser evidence are recorded in
[PR #91](https://github.com/dinhphuquy2k1/nexora/pull/91). Owner-installation
acceptance requires the actual request correlation, then a successful deliberate
assignment and matching UI completion on the same retained installation.

## Round 4 evidence

| Claim                      | Evidence                                                                                                                                                                                                                                                                      | Date       | Result |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Health RED                 | Against the reviewed build on PostgreSQL 17.11, the existing connectivity fixture received a false readiness result from a working administrative test connection.                                                                                                            | 2026-12-12 | FAIL   |
| Health GREEN               | The same real PostgreSQL test passed with the restored connectivity query, storage check and preserved HTTP shape.                                                                                                                                                            | 2026-12-12 | PASS   |
| Modal RED                  | The rendered same-customer case exposed the obsolete notice and differed from the ordinary submit label.                                                                                                                                                                      | 2026-12-12 | FAIL   |
| Restricted-role assignment | 27 integration tests passed, including a worker-ingested Shipment, real assignment and no-op audit, owner isolation, stale writes and a transaction rollback with the sanitized SQL diagnostic.                                                                               | 2026-12-12 | PASS   |
| Authenticated browser      | The validated Cloud Compose project, with host-packaged API and Web, passed E2E01–E2E08. Ten POSTs included a fixture-row persistence failure, one deliberate successful retry and the later audit-preserving UNCHANGED. The modal runner also passed all 22 required checks. | 2026-12-12 | PASS   |

## Limitations

The owner supplied request ID `8199efbc-208b-4739-97dd-03e497437630`. The original
API log and affected installation are unavailable. Historical permission-drift
and fixture errors establish disposable mechanisms. The reported cause remains
unverified.

The previous Foundation evidence remains historical. The Round 3 local
canonical image build exhausted the Cloud VFS disk. Current verification and
independent review disposition belong in PR #91. Owner review is required if
an independent reviewer is unavailable.
