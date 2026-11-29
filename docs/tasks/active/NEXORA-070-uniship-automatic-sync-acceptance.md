# NEXORA-070 — Uniship Automatic Sync Readiness & Acceptance

Status: VERIFICATION PENDING
Capability: IMPLEMENTED
Verification: PARTIALLY VERIFIED

## Scope

Existing capability acceptance only; close069 first, audit/reuse current scheduler,
admission/execution/fences, fee projection and tests. No production code without a
concrete defect. Transfer remaining external acceptance from
[069](../completed/NEXORA-069-uniship-reconciliation-acceptance.md), retaining its
historical limitations. Canonical058 runbook remains the only operational sequence.

Read-only owner runtime/Backend fee readback, exactly one separately authorized
repeated Manual FULL and natural source/warehouse observations remain unexecuted.
Current selected Cloud workspace is Linux with no owner containers; Windows
Development Mode B historical observations are not current verification. No extra
provider request or runtime change authorized by technical implementation.

Keep test account/scope and60-minute intent; thresholds20/500/1000 approved but
not defaults. Reconciliation stays blank and MANUAL_ONLY retained until actual
mandatory gates and separate operational authorizations are satisfied. No primary
account, data cleanup, UI/mapping/engine refactor, backup/restore or merge.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

069 closure and named owner for unresolved acceptance, technical readiness audit.

### Canonical owners

This task, completed069, existing058 canonical runbook if facts change.

### Documentation verification

Pinned docs/preflight checks and immutable design binding before technical checks.

## Evidence

| Claim                                | Evidence                                                                                                                                | Date       | Result |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Baseline and task identity inspected | Clean main7aff36c8bb61a1860c6438537b8e52029fe127a0; registry070 unused, no open overlapping PR; PR69 merge/source/CI independently read | 2026-11-29 | PASS   |

## Design Review & Reuse Decision

Task ID: NEXORA-070
Classification: SIGNIFICANT
Plan revision: rev-2026-11-29-automatic-sync-acceptance-v1
Reviewed baseline: 7aff36c8bb61a1860c6438537b8e52029fe127a0
Design Snapshot: docs/tasks/design-reviews/NEXORA-070-rev-2026-11-29-automatic-sync-acceptance-v1.md
Design SHA-256: 23054191401232c944fc85f604080dfa489a44be87505e7ae28158835ab5fa2a

| Field                    | Existing technical capability and acceptance                                                                                                                                                                 |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Component                | Existing scheduler/runtime policy/executor, fee projection and staged acceptance                                                                                                                             |
| Existing implementations | worker/sync-worker.module.ts; uniship-runtime-policy.ts; sync-job.repository.ts; sync-scheduling/uniship-runtime/sync-lease queries; Shipment adapter/DTO; activation/composed and sync-integration fixtures |
| Domain owner             | Sync infrastructure/application; Shipment read/domain ownership; Carrier credentials; owner operations                                                                                                       |
| Reuse alternatives       | New scheduler/framework or duplicated fixtures versus existing loop, policy, SDK reads and canonical058 runbook                                                                                              |
| Selected approach        | No production changes; execute existing tests, one missing direct admission-vs-execution policy regression, gated runtime/live checkpoints only when accessible/authorized                                   |
| Rationale                | Preserve tested ownership and avoid redundant code or manufactured live evidence                                                                                                                             |
| Risks                    | Misread disabled schedule as cancellation, promote fixture evidence to live, baseline from no-policy scan, unintended immediate AUTO                                                                         |
| Verification             | Current targeted unit and signed disposable suites; new exact-source CI; runtime/fee/repeat/warehouse/baseline/AUTO remain separate observations                                                             |

## Recorded plan

1. First commit f7a3522 closes069 with independently verified merge/CI receipts and
   transfers only unresolved external acceptance here; snapshots/FAIL rows retained.
2. Freeze v1 after formatting and raw hash before touching tests; inspect exact loop,
   admission/execution, scope/fences, terminal clock and fee contracts.
3. Add one test to existing runtime-config suite for admitted AUTO under changed
   enabled/due facts versus scope/mode revocation; no production defect found.
4. Build prerequisites, run pinned targeted/fee/budget tests, static/contracts/docs
   and canonical signed suites where prerequisites allow; label limitations honestly.
5. Independent review, new PR with bound metadata and required exact-source CI.
6. Owner operational checkpoint only after current runtime access/readiness and
   explicit one-repeat-FULL permission; no Reconciliation/AUTO without all gates.

## Domain invariants and technical audit

| Invariant                                    | Existing source                                                             | Existing verification                                                                     |
| -------------------------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Single Worker loop                           | worker/sync-worker.module.ts33–55 schedule/claim/execute/cleanup            | Actual Nest composed fixture, no extra timer/module                                       |
| Mode/globalOFF/SHIPMENT/scope/min60          | uniship-sync.config.ts; runtime policy; runtime candidate SQL               | runtime-config/composition; activation fixture570–713                                     |
| Enabled/due/no active lane/keyset/coalescing | sync-scheduling.queries.ts; repository schedule1361+                        | sync-integration admission/future/concurrent and F3 101st-lane cases                      |
| Admission differs from execution             | uniship-runtime-policy.ts accepts phase admit/execute                       | One added direct policy test; existing scope and runtime cases retained                   |
| Completion-based timestamps/watermarks       | repository success1217+, failure1278+/1337+, exhausted637+ and cancellation | sync-integration terminal/cancellation/delayed-completion checks; composed fixture413–450 |
| Lease/epoch/lifecycle/stale Worker           | repository fence/assertLease and sync-lease query; executor                 | Existing signed Sync/runtime/Shipment fencing and rollback fixtures                       |
| Request spacing/admission                    | Existing Uniship HTTP admission and acquisition budgets                     | Existing rate-admission and signed controlled HTTP fixtures                               |
| Four fee summaries                           | Existing Shipment adapter/read port/DTO/SDK69                               | read/services-read/contracts tests; not actual owner-runtime readback                     |

No new production defect identified by source audit. The new test verifies existing
behavior; a passing baseline is expected and no fictitious behavioral RED is claimed.

## Acceptance and operational checkpoint

- [x] NEXORA-069 technical closure, historical CI/failures and external transfer recorded.
- [x] Existing scheduler ownership audited; no duplicate implementation or UI change.
- [ ] Current technical verification and exact-source required CI recorded.
- [ ] Current owner runtime compatibility and four fee summaries in actual list/detail.
- [ ] Exactly one separately authorized repeated FULL, stable IDs/idempotency/no duplicates.
- [ ] External cross-page/source/omission and mandatory three-parcel warehouse comparison.
- [ ] Qualified reconciliation baseline only after gates and separate authorization.
- [ ] Actual AUTO only after gates and separate authorization, interval60 preserved.

Current live observations: NOT RUN/NOT VERIFIED. Docker context here has no owner
containers; no Windows runtime or private scope is available. No authenticated read,
provider request, configuration/credential mutation, job admission or runtime rebuild
has occurred. Historical two-parcel/one-FULL069 state is not assumed current.
Thresholds20/500/1000 and interval60 are accepted; never requested again or changed.
No-policy scans cannot establish baseline. Source completeness/omission and three
warehouse parcels remain unproven; no source manipulation, principal account, custom
small-account policy or blanket waiver. Disable schedule is not cancellation.

Local signed PostgreSQL/service fixtures and root build/typecheck may be NOT RUN:
only PG image and about73MiB free, previous root Web ENOSPC retained historically.
Use required current hosted evidence, never run fixtures on owner DB or weaken F06.
Existing signed PR69 receipts are historical ancestor evidence only, not this HEAD.

## Current technical verification — 2026-11-29

API prerequisite build PASS; targeted policy/runtime/fee/read/contracts/admission
suite PASS 45/45. Format, lint, lint tests, contracts and documentation checks PASS.
Initial preflight FAIL required an explicit domain-invariants heading; corrected
here without changing production behavior. Independent read-only review found no
P1/P2/P3 findings; final hosted receipts remain pending.

Local root typecheck and signed PostgreSQL/service integration: NOT RUN. This
workspace has about 73 MiB free and lacks app/tooling images; root Web build had
previously exhausted disk. Current hosted canonical checks must supply that evidence.
Live fee readback, repeat FULL, identity/source/warehouse, baseline and AUTO: NOT RUN.

| Claim                                                  | Evidence                                                                               | Date       | Result |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------- | ---------- | ------ |
| Prerequisite API build and targeted technical coverage | API dependency build; 45/45 policy/runtime/Shipment fee/contracts/admission tests      | 2026-11-29 | PASS   |
| Initial task governance check                          | preflight rejected missing explicit domain-invariants documentation; corrected heading | 2026-11-29 | FAIL   |
| Independent review                                     | Read-only final_review: no P1/P2/P3; live acceptance remains pending                   | 2026-11-29 | PASS   |

| Corrected local governance and regression checks | format:check, lint, test:lint, contracts:check, docs:check, preflight:check, test:docs, test:preflight and git diff --check | 2026-11-29 | PASS |
