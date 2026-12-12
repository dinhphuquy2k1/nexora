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
[PR #91](https://github.com/dinhphuquy2k1/nexora/pull/91). The later Development
acceptance is recorded below.

## Round 4 evidence

| Claim                      | Evidence                                                                                                                                                                                                                                                                      | Date       | Result |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Health RED                 | Against the reviewed build on PostgreSQL 17.11, the existing connectivity fixture received a false readiness result from a working administrative test connection.                                                                                                            | 2026-12-12 | FAIL   |
| Health GREEN               | The same real PostgreSQL test passed with the restored connectivity query, storage check and preserved HTTP shape.                                                                                                                                                            | 2026-12-12 | PASS   |
| Modal RED                  | The rendered same-customer case exposed the obsolete notice and differed from the ordinary submit label.                                                                                                                                                                      | 2026-12-12 | FAIL   |
| Restricted-role assignment | 27 integration tests passed, including a worker-ingested Shipment, real assignment and no-op audit, owner isolation, stale writes and a transaction rollback with the sanitized SQL diagnostic.                                                                               | 2026-12-12 | PASS   |
| Authenticated browser      | The validated Cloud Compose project, with host-packaged API and Web, passed E2E01–E2E08. Ten POSTs included a fixture-row persistence failure, one deliberate successful retry and the later audit-preserving UNCHANGED. The modal runner also passed all 22 required checks. | 2026-12-12 | PASS   |

## Owner-reported Development acceptance

On 2026-12-12, the owner reported that the API rebuild succeeded and retrying
assignment of an existing customer passed. The successful Assignment API
outcome is owner-reported. The installed source or image SHA, modal closure
and table update, linkage after reload, manual same-customer submission and
manual reassignment were not independently verified. Automated
`UNCHANGED` and reassignment results are recorded separately below.

The original failing POST was reported under request ID
`8199efbc-208b-4739-97dd-03e497437630`. The owner supplied a separate
Development log for request `0edea8d4-8473-4133-a355-55ad78de7f5e` with
HTTP 500, Prisma `P2010` and PostgreSQL `42501`. The affected installation,
the original matching log and the failed statement are unavailable. The
owner suspected the process had been running an older build. The successful
retry and the separate insufficient-privilege log leave the historical
HTTP 500 root cause unverified.

## Pre-merge verification checkpoint

These results apply to source `2eb90ad873870153a30e5b259a7622ad0773c90e`,
prior to the documentation cleanup. Hosted PR checks tested merge checkout
`211b113f5fb2193b4660cc25ef17ceb2769459fd` on base
`ff547f0b8f4d4360ca4c6e8f3fd5fe7bc7b38546`. Final-head checks are tracked
in [PR #91](https://github.com/dinhphuquy2k1/nexora/pull/91).

| Claim                                                  | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Date       | Result |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Foundation attempt 1                                   | The [Foundation run](https://github.com/dinhphuquy2k1/nexora/actions/runs/48961393556/attempts/1) stopped on a Retail popover width assertion (267 actual, 268 expected).                                                                                                                                                                                                                                                                                                                                                                             | 2026-12-12 | FAIL   |
| Foundation attempt 2                                   | On the same source, the [Foundation run](https://github.com/dinhphuquy2k1/nexora/actions/runs/48961393556/attempts/2) stopped before Retail when the runner could not start Chromium.                                                                                                                                                                                                                                                                                                                                                                 | 2026-12-12 | FAIL   |
| Foundation attempt 3                                   | Run [48961393556](https://github.com/dinhphuquy2k1/nexora/actions/runs/48961393556) completed at 10:43:36 UTC. [Fast Static](https://github.com/dinhphuquy2k1/nexora/actions/runs/48961393556/job/150597391744), [Development Quality](https://github.com/dinhphuquy2k1/nexora/actions/runs/48961393556/job/150597392450), [Release Operations](https://github.com/dinhphuquy2k1/nexora/actions/runs/48961393556/job/150597390339) and [Docker Foundation](https://github.com/dinhphuquy2k1/nexora/actions/runs/48961393556/job/150601608989) passed. | 2026-12-12 | PASS   |
| Release Retail and Assignment                          | In the same [Release job](https://github.com/dinhphuquy2k1/nexora/actions/runs/48961393556/job/150597390339), `sh scripts/runtime-smoke.sh` passed the Retail selection, focus and reflow checks and E2E01–E2E08 with ten real browser POSTs. Assertions covered committed assignment and reassignment, stale conflict, owner isolation, same-customer audit preservation, and a genuine PostgreSQL rollback with short local feedback and one deliberate successful retry.                                                                           | 2026-12-12 | PASS   |
| Governance, scoped verification and optional selection | [Preflight 48961393600](https://github.com/dinhphuquy2k1/nexora/actions/runs/48961393600/job/150591188678) completed at 10:07:49 UTC. [Targeted Sync PostgreSQL 48961393543](https://github.com/dinhphuquy2k1/nexora/actions/runs/48961393543/job/150591188642) completed at 10:12:23 UTC. [Public HTTPS 48961393587](https://github.com/dinhphuquy2k1/nexora/actions/runs/48961393587) completed selection at 10:07:42 UTC with both optional jobs skipped.                                                                                          | 2026-12-12 | PASS   |

GitHub verified source association for [browser artifact 16612099651](https://github.com/dinhphuquy2k1/nexora/actions/runs/48961393556/artifacts/16612099651),
created at 10:42:56 UTC and available at inspection (1,312,395 bytes).
GitHub reported digest
`sha256:f55f1fbe7d9489d379091e32153a35660dee8c322f9e8da3d8b62fb52c0a59bc`.
The digest was not recomputed and screenshots were not manually reviewed
at this checkpoint.

The full-diff technical self-review found no blocking code defect.
**INDEPENDENT REVIEW UNAVAILABLE — OWNER REVIEW REQUIRED.** GitHub had no
submitted review or review thread at the checkpoint. The earlier Round 3
local canonical image build failure remains historical.
