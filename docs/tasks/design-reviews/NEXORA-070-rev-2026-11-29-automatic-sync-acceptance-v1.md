# NEXORA-070 — Automatic Sync readiness and acceptance

## 1. Metadata

Task ID: NEXORA-070
Classification: SIGNIFICANT
Documentation Impact: REQUIRED
Plan revision: rev-2026-11-29-automatic-sync-acceptance-v1
Reviewed main: 7aff36c8bb61a1860c6438537b8e52029fe127a0
Closure commit: f7a3522
Branch: feat/uniship-automatic-sync-acceptance

## 2. Scope and exclusions

Close069, verify existing fee projection and Automatic Sync readiness, assess live
external gates and perform only separately authorized/accessible operational work.
No scheduler/engine/provider/UI/mapping/contract/schema/dependency/default changes
without a concrete defect. No principal account, test-account cleanup, backup/restore,
production/Standard/public rollout, threshold relaxation or automatic activation.

## 3. Canonical owners

Follow AGENTS and routed AI workflow/ADR009; ADR007/010/011, Sync/backend/database/
runtime/API and Shipment ownership, configuration/setup/testing/integration and the
single058 Stage2–6 runbook. Closed058/060/061/062/065/067/068 and active069 provide
historical provenance, not current owner-runtime proof. Only task/test/closure and
cross-reference facts change unless inspection establishes a genuine defect.

## 4. Read-only inspection

Read shared runtime config/policy/composition/capability registry, SyncService,
executor, SyncRepository admit/claim/fence/schedule/terminal writes and scheduling/
admission/lease/runtime SQL. Actual WorkerLoop in worker/sync-worker.module.ts owns
schedule→claim→execute→cleanup; no new loop or timer. Existing fixture/unit paths
listed by owner cover current contract. Fee summaries reuse Shipment amount projection
and DTO/SDK69; no Web application change required.

## 5. Reuse audit

| Field                    | Scheduler/readiness                                                                                                                                             | Operational acceptance                                                                                         |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Component                | Existing policy, repository, executor, WorkerLoop and tests                                                                                                     | Existing fee GETs, Carrier UI/manual FULL,058 runbook                                                          |
| Existing implementations | uniship-sync.config.ts, uniship-runtime-policy.ts, sync-job.repository.ts, sync-scheduling.queries.ts, uniship-runtime.queries.ts, worker/sync-worker.module.ts | Shipment adapter/DTO; signed activation/composed fixtures;069 projection tests;058 staged gate ledger          |
| Domain owner             | Sync infrastructure/application; Shipment owns projection/domain writes; Carrier owns credentials                                                               | Owner runtime/authorization, technical versus live evidence                                                    |
| Reuse alternatives       | Duplicate scheduler/guards vs reuse exact existing implementation; duplicate integration suites vs targeted missing coverage                                    | New runbook/API/SQL job shortcuts vs current UI/read APIs and scope                                            |
| Selected approach        | No production change; rerun existing suites, add one focused policy admission-versus-execution regression                                                       | Record unavailable runtime and unresolved gates honestly; no operational mutation without permission/access    |
| Rationale                | Preserve scheduler/admission ownership and tested invariants without speculative code                                                                           | Cannot infer live identity/completeness/warehouse acceptance from fixtures                                     |
| Risks                    | Treat disabled schedule as cancellation, overwrite15/30 intent, confuse technical/live proof                                                                    | Unsafe AUTO due immediately, unqualified baseline, repeated requests or credential exposure                    |
| Verification             | Current targeted unit/fee tests and signed disposable PostgreSQL, exact-source CI                                                                               | Read-only current runtime and one owner-authorized repeated FULL only when accessible; no forced source events |

## 6. Invariant-to-evidence inventory

- WorkerLoop: worker/sync-worker.module.ts33–55; queue.schedule owns bounded keyset
  admission; no provider-specific timer or second queue.
- MANUAL_ONLY/globalOFF/min60/scope/SHIPMENT: uniship-runtime-policy.ts accepts and
  candidate SQL; activation fixture570–713, runtime-config and composition tests.
- Enabled/due/active lane/coalescing: sync-scheduling.queries.ts; sync-integration
  enabled/future/concurrent/admission and F3 101st-lane tests.
- Execution differs from admission: runtime policy accepts phase execute without
  rechecking enabled/due while still checking scope/mode/min60. Concrete missing
  direct regression: admitted AUTO after schedule disable/future date. Add one test
  in existing uniship-runtime-config.test.cjs using real policy and transaction double;
  no new harness/production edit or fabricated behavioral RED.
- Completion clock: SyncRepository apply/wait/exhausted/cancel terminal updates;
  sync-integration completion latency/window/failure/disabled/watermark checks;
  composed fixture413–450 verifies actual Nest AUTO and completion+60 timing.
- Lease/lifecycle/epoch/fencing and request spacing: existing signed runtime/Sync/
  Shipment fixtures, activation/composed and rate-admission tests. They are technical
  disposable evidence, not actual Uniship observations.
- Fees: existing read/services-read/contracts tests verify four summaries, list/detail,
  NONE versus zero, MULTIPLE and service-state independence, unchanged query counts.

## 7. Selected test contract

Import existing createUnishipRuntimePolicy after prerequisite build. Under the same
approved synthetic scope and interval60, disabled/future facts reject AUTO admission
but do not cancel its execution authorization. A mode/scope revocation must still
reject execution. Existing generic enabled/due/interval/lease tests stay; no redundant
suite or expected-value copy. This is verification of existing behavior, not a fix.

## 8. Operational authorization and gates

Cloud is Linux with no owner containers; historical Windows ModeB state is not current
readiness. Do not inspect full ENV or secrets, initialize keys, deploy/rebuild owner
runtime, execute provider calls, or start jobs. Current fee readback and pre-FULL
facts require access to that actual runtime. Exactly one repeated Manual FULL needs
separate explicit permission and conflict/readiness check; no SQL admission/retries.

Keep current private account/scope/MANUAL_ONLY and blank reconciliation. Thresholds
20/500/1000 and interval60 are accepted facts, not operational go-live permission or
implicit defaults. Source ID/repeat/cross-page/completeness/omission and mandatory
three-parcel warehouse comparison remain external gates. No baseline from no-policy
scan. Reconciliation/AUTOMATIC require all gates and separate permission; overdue
next_run_at may cause immediate AUTO. Never reduce page100/interval60 or manufacture
parcels/omission; no principal account or test cleanup. Follow058 incidents, no new
provider pipeline or expired-token gate for the accepted test account.

## 9. Ownership/security/compatibility

No aggregate/VO/port/public contract added. Provider-owned updates never overwrite
customer/assignee/notes. Keep restricted roles, custody/MFA, leases, source identity,
completion-based pacing and existing request budgets. Test double has synthetic
IDs/flags only, no DB/provider. Actual activation writes are not authorized by plan.

## 10. Verification

Pinned Node24.19.0/pnpm10.34.6, prerequisite API dependency build, five requested unit
files plus relevant fee and request-admission tests; one concrete regression only.
Reuse signed PostgreSQL suites through existing canonical harness; local limitations
must be NOT RUN, never unsigned-as-signed PASS. Current host has only PG image and
about73MiB disk; root build/typecheck and service integration may need hosted evidence.
Run applicable format/lint/testlint/contracts/docs/preflight/docs/preflight tests,
boundaries/diff checks. Required new-head Preflight/Foundation and matching Sync.
Existing069 CI is historical, not new candidate proof. No optional stress/rerun.

## 11. Governance and delivery

First commit f7a3522 closes069 and creates PLANNED070 without erasing external gates.
Preserve snapshots/FAIL rows and distinguish historical HTTP500 assertions:
RESTART_EXISTING_MFA_SESSION expected200 vs EXPLICIT_ORIGIN_REPLACEMENT expected403.
Record actual category if a required CI run fails, no assumed old race, arbitrary
retry/timeout or unrelated harness refactor. After three unresolved attempts stop.
Format snapshot then hash raw bytes, bind task/PR before test changes. Independent
review and new PR, final source/merge/run/job/attempt receipts in description without
self-referential commit. No merge, no extra acceptance task chain.

## 12. Outcome boundaries

A technical/test/documentation-only delivery is valid if no production defect.
Leave task VERIFICATION PENDING/IMPLEMENTED/PARTIALLY VERIFIED while runtime/live
gates cannot be observed. No live fee/repeat/identity/baseline/AUTO PASS is inferred
from synthetic tests, source review, historical state or green CI. Report remaining
access/one-FULL authorization checkpoint and stop for owner review.
