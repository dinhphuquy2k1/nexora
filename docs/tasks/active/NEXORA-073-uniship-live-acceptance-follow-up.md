# NEXORA-073 — Uniship Live Acceptance, Reconciliation & Automatic Sync Readiness

Status: VERIFICATION PENDING
Capability: IMPLEMENTED
Verification: PARTIALLY VERIFIED

## Scope and authorization

Named owner for unexecuted external acceptance transferred from merged
[NEXORA-071](../completed/NEXORA-071-uniship-live-automatic-sync-acceptance.md).
No new feature, gate, provider request or runtime action is authorized by transfer.
Historical observations/tests remain in071/070/069, not current owner-state evidence.

Retain test-account-only scope, MANUAL_ONLY, blank reconciliation, interval60 and
approved20/500/1000 settings until original gates and separate authorizations hold.
The only operational sequence remains
[NEXORA-058](../evidence/NEXORA-058/external-gates-and-runbook.md).
No primary account, backup/restore/export/clone or owner volume reset.

## Acceptance carried forward — none newly executed

- [ ] Current homogeneous owner runtime revision/configuration compatibility.
- [ ] Authenticated Backend fee list/detail readback.
- [ ] Exactly one separately authorized repeated Manual FULL and real identity/idempotency.
- [ ] External source completeness, cross-page and omission semantics.
- [ ] Mandatory three-parcel warehouse milestone comparison under existing timezone policy.
- [ ] Qualified FULL trusted reconciliation baseline and Stage4 authorized activation.
- [ ] Stage5 authorized AUTO60 and natural completion-based schedule observation.
- [ ] Owner stop/fencing acceptance within separately authorized scope.

## Design Review & Reuse Decision

Task ID: NEXORA-073
Classification: SIGNIFICANT
Plan revision: rev-2026-12-01-live-acceptance-v2
Reviewed baseline: ae006dfbe559de1a6d6c11b0b7e087a71d310607
Design Snapshot: docs/tasks/design-reviews/NEXORA-073-rev-2026-12-01-live-acceptance-v2.md
Design SHA-256: 4e34e3a0b35aac055d8a4496c72b4ac4df15cc1ba36746665bdaab3be82a0e65

Prior planning-only revision `rev-2026-11-29-live-acceptance-follow-up-v1` (baseline `6dbe5364b3ceee967c4701801c2464fcf1c28655`) is superseded by `rev-2026-12-01-live-acceptance-v2` after re-inspecting `ae006dfbe559de1a6d6c11b0b7e087a71d310607` and closing `NEXORA-074`/`NEXORA-075` in commit `d06c862`.

| Field                    | Decision                                                                                                                                                                                   |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Component                | Existing Uniship acceptance, runtime readiness, fee readback, reconciliation & AUTO60 checkpoints                                                                                          |
| Existing implementations | `SyncController.admit`, `WorkerLoop`, `createUnishipRuntimePolicy`, `UNISHIP_SCAN`, `uniship-normalizer.ts`, `ShipmentAdapter.chargeSummary`, `decideShipmentReconciliation`, `NEXORA-058` |
| Domain owner             | Operations/owner for live execution; Sync, Shipment, and Carrier for domain/infrastructure boundaries                                                                                      |
| Reuse alternatives       | Reuse canonical `NEXORA-058` Stage 0–6 & existing APIs/pipelines vs custom SQL/scripts/new engines                                                                                         |
| Selected approach        | Read-only runtime audit, disposable technical verification, and strict gated operational checkpoints (`0` production code changes unless a confirmed defect is found)                      |
| Rationale                | Preserves truthful acceptance, domain invariants, and separate explicit owner authorization per stage                                                                                      |
| Risks                    | Stale host runtime processes/images, insufficient live test-account data (`0` charges / `0` milestones / `<101` parcels), host Node `v24.16.0` below `>=24.19.0`                           |
| Verification             | Sanitized Mode B audit, targeted unit/integration suites, static/docs/preflight checks, independent review, and exact-source hosted CI                                                     |

## Acceptance Ledger (AC01–AC18)

| ID   | Criterion                                                 | Expected                                                                   | Actual evidence                                                                                           | Source / Run / Job                                          | Result             | Authorization state      | Blocker / Next action                                             |
| ---- | --------------------------------------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------ | ------------------------ | ----------------------------------------------------------------- |
| AC01 | NEXORA-074/075 closure đúng governance                    | `git mv` to `completed/`, merge SHAs & CI receipts, link sync              | Closed in commit `d06c862` (`ae006df`, `ba2e8679`)                                                        | `d06c862`, `docs:check`                                     | PASS               | Authorized (governance)  | None                                                              |
| AC02 | Current source và design snapshot hợp lệ                  | Re-inspect `ae006df`, record `rev-2026-12-01-live-acceptance-v2` + SHA-256 | Snapshot formatted & SHA `4e34e3a0...` bound                                                              | `preflight:check`                                           | PASS               | Authorized (governance)  | None                                                              |
| AC03 | Owner runtime revision/configuration parity               | Homogeneous `ae006df` API/Worker/Web + valid config/DB roles               | Config/DB roles `PASS`, but containers/image stale (`2026-11-28`, pre-PR #73/#74)                         | Read-only Mode B audit                                      | FAIL               | Read-only only           | Needs separate owner authorization for homogeneous Mode B refresh |
| AC04 | Authenticated fee list/detail acceptance                  | `GET /api/shipments` & `/:id` fee readback (`NONE`/`SINGLE`/`MULTIPLE`)    | Unauth returns `401`; DB has `0` `shipment_charges` rows                                                  | Mode B probe + `services-read.test.cjs` (`76/76` synthetic) | NOT VERIFIED       | Missing owner session    | Needs authenticated session + naturally populated charges         |
| AC05 | Exactly one separately authorized repeated Manual FULL    | 1 `MANUAL FULL` via `POST /api/carrier-connections/:id/sync-jobs`          | Not executed; `1` prior `MANUAL FULL SUCCEEDED` in DB                                                     | Mode B DB audit                                             | NOT VERIFIED       | Not authorized           | Requires `AC03` refresh + separate Stage 2 authorization          |
| AC06 | Stable real identity/idempotency                          | Repeated `FULL` preserves `uniship-parcel-v1` & Nexora fields              | Not executed live; synthetic persistence verified                                                         | `binding.test.cjs`                                          | NOT VERIFIED       | Not authorized           | Requires `AC05` execution                                         |
| AC07 | External cross-page/source completeness                   | Real multi-page (`>100` parcels) `FULL100` completeness                    | Test account has only `2` visible shipments (`<101`)                                                      | Mode B DB audit                                             | NOT VERIFIED       | Data insufficient        | Requires `>100` real parcels on test account                      |
| AC08 | External omission semantics                               | Natural omission/partial snapshot observation                              | No natural omission event observed                                                                        | Mode B DB audit                                             | NOT VERIFIED       | Data insufficient        | Requires natural resync omission observation                      |
| AC09 | Ba real warehouse parcel comparisons                      | 3 real parcels with `UTC+7 -> UTC -> Asia/Ho_Chi_Minh` milestones          | DB has `0` `shipment_milestones` rows                                                                     | Mode B DB audit                                             | NOT VERIFIED       | Data insufficient        | Requires 3 real parcels with warehouse milestones                 |
| AC10 | Stage4 authorization và qualified reconciliation baseline | Stage 4 auth + `20/500/1000` policy + qualified `FULL` baseline            | `UNISHIP_RECONCILIATION_POLICY_JSON` blank (`OFF`)                                                        | Mode B config audit                                         | NOT VERIFIED       | Blocked by `AC03`–`AC09` | Satisfy `AC03`–`AC09` + separate Stage 4 authorization            |
| AC11 | Correct visibility/reconciliation safety                  | Natural hide/restore + `20/500/1000` threshold safety                      | Synthetic v3 verified; live not enabled                                                                   | `reconciliation.test.cjs`                                   | NOT VERIFIED       | Blocked by `AC10`        | Requires Stage 4 activation                                       |
| AC12 | Stage5 separately authorized AUTO60                       | `AUTOMATIC` mode + `interval=60` after Stage 4                             | `MANUAL_ONLY` maintained (`next_run_at` overdue `2026-11-28T15:46Z`)                                      | Mode B config/DB audit                                      | NOT VERIFIED       | Blocked by `AC10`–`AC11` | Satisfy Stage 4 + separate Stage 5 authorization                  |
| AC13 | Natural AUTO execution và completion-based scheduling     | Natural `AUTO` job + `clock_timestamp() + 60m` `next_run_at`               | `0` `AUTO` jobs in DB                                                                                     | Mode B DB audit                                             | NOT VERIFIED       | Blocked by `AC12`        | Requires Stage 5 activation                                       |
| AC14 | Stop/fencing acceptance                                   | Stage 6 stop/fencing safety                                                | Synthetic stop/abort/fencing verified; live drill not run                                                 | `uniship-rate-admission.test.cjs`                           | NOT VERIFIED       | Not authorized           | Requires separate Stage 6 drill authorization                     |
| AC15 | Technical regression verification                         | Targeted + workspace tests, lint, contracts, boundaries, typecheck         | `76/76` targeted, `309/309` API, `2/2` shared, `6/6` db, `43/43` UI; Windows Node `v24.16.0` POSIX limits | Local execution                                             | PARTIALLY VERIFIED | Authorized               | Hosted Linux CI authoritative for POSIX/Docker                    |
| AC16 | Mandatory exact-source CI                                 | Exact-source `Preflight` & `Foundation` PASS                               | Pending PR creation & CI run                                                                              | Pending                                                     | NOT VERIFIED       | Authorized               | Push PR and record CI receipts in PR body                         |
| AC17 | Independent review                                        | Independent read-only review (`0 P1`, `0 P2`)                              | Independent `research` subagent reviewed `ae006df..d98f822`: `0 P1`, `0 P2`, `0 P3`                       | `036b2b57-80eb-48b3-9973-bbe96493bff8`                      | PASS               | Authorized               | Owner merge review required                                       |
| AC18 | Documentation và truthful evidence                        | Synchronized task, evidence, closure, and snapshot docs                    | `NEXORA-073` + `evidence/NEXORA-073/README.md` + `testing.md` updated                                     | `docs:check`, `preflight:check`                             | PASS               | Authorized               | Final re-check after review                                       |

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

- Closed merged `NEXORA-074` (`ae006df`) and `NEXORA-075` (`ba2e8679`) into `docs/tasks/completed/` and updated the active link in `docs/operations/testing.md`.
- Recorded `NEXORA-073` versioned design review `rev-2026-12-01-live-acceptance-v2`, read-only Mode B runtime audit findings (stale `2026-11-28` containers/image vs `ae006df`, config parity, `0` charges/`0` milestones/`2` parcels, overdue `next_run_at`), technical verification receipts, and `AC01`–`AC18` acceptance ledger (`0` production code changes).

### Canonical owners

- `docs/tasks/active/NEXORA-073-uniship-live-acceptance-follow-up.md`
- `docs/tasks/design-reviews/NEXORA-073-rev-2026-12-01-live-acceptance-v2.md`
- `docs/tasks/evidence/NEXORA-073/README.md`
- `docs/tasks/completed/NEXORA-074-shared-list-ui-standardization.md`
- `docs/tasks/completed/NEXORA-075-development-runtime-recovery.md`
- `docs/operations/testing.md`

### Documentation verification

`pnpm format:check`, `pnpm docs:check`, `pnpm preflight:check`, `node scripts/boundaries.mjs`, `git diff --check`, and hosted PR `Preflight` + `Foundation`.

## Evidence

Historical planning evidence from `2026-11-29` is preserved unchanged; new rows record executed checks on `2026-12-01`.

| Claim                                                         | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Date       | Result |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Baseline and planning identity inspected                      | git fetch origin/main6dbe536, PR71 merge/API receipts verified, clean initial tree, no open PR, IDs072/073 absent from active/completed/snapshots; branch fix/retail-display-and-search-controls created from main. Planning/transfer evidence only, no UI/live verification                                                                                                                                                                                                                                                  | 2026-11-29 | PASS   |
| NEXORA-074 and NEXORA-075 closed per TASK_WORKFLOW §1.7       | Commit `d06c862` moved both tasks to `docs/tasks/completed/`, recorded PR #73 (`ae006df`, CI `46594587168`/`46594587228`) and PR #74 (`ba2e8679`, CI `46555699614`/`46592105007`/`46592104927`), and updated `docs/operations/testing.md`; `pnpm docs:check` and `pnpm preflight:check` PASS                                                                                                                                                                                                                                  | 2026-12-01 | PASS   |
| Read-only Mode B runtime revision parity check                | `nexora-dev:0.1.0` (`sha256:13c72e514cb6...`, `2026-11-28T14:13:32Z`), `nexora-api-1` (`turbo` PID `38`, `2026-11-28`), `nexora-sync-worker-1` (PID `72`, `2026-11-28`), and `nexora-web-1` (`2026-11-28`) predate PR #73/#74 (`ae006df`)                                                                                                                                                                                                                                                                                     | 2026-12-01 | FAIL   |
| Read-only Mode B DB, role, config parity & health audit       | `21/21` migrations; `nexora_app`/`nexora_sync` `f/f`; `23` private routines; `nexora_sync` `0` grants on `user_mfa`/`sessions`/`carrier_connection_secrets`; identical API/Worker `SYNC_ENABLED=true`, `UNISHIP_LIVE_AUTHORIZED=true`, `MANUAL_ONLY` (`4dc98f7849b7`), blank reconciliation; `1` `CONNECTED` Uniship; `1` `SUCCEEDED MANUAL FULL`, `0` active/`0` `AUTO`; overdue `next_run_at=2026-11-28T15:46:33.968Z`; `2` visible parcels, `0` charges, `0` milestones; `/api/health/ready` `200`, `/api/shipments` `401` | 2026-12-01 | PASS   |
| Workspace build & unit verification (Windows Node `v24.16.0`) | `pnpm --filter @nexora/api... build` PASS; `76/76` targeted Uniship/Sync/Shipment tests (`16` files); `@nexora/api` `309/309` (`51` suites); `@nexora/shared` `2/2`; `@nexora/database` `6/6`; `@nexora/ui` `43/43`; `pnpm lint`, `pnpm test:lint` (`70/70`), `pnpm contracts:check`, `node scripts/boundaries.mjs`, `NODE_ENV=production API_INTERNAL_URL=http://api:4000 pnpm typecheck` (`10/10`), `pnpm format:check`, `pnpm docs:check`, `pnpm preflight:check`, and `git diff --check` PASS (`0` production changes)    | 2026-12-01 | PASS   |
| Windows host POSIX/Turbo script test limits                   | `node --test scripts/dev-api.test.mjs scripts/runtime-environment.test.mjs`: `1/5` PASS, `3` SKIP, `1` FAIL (Turbo dry-run `null !== 0` on Windows host); local `test:integration` and Docker smoke `NOT RUN` against owner Mode B DB/volumes                                                                                                                                                                                                                                                                                 | 2026-12-01 | FAIL   |
| Independent read-only code & governance review                | Independent `research` subagent (`036b2b57-80eb-48b3-9973-bbe96493bff8`) reviewed `ae006df..d98f822`: `0 P1`, `0 P2`, `0 P3`; confirmed `NEXORA-074`/`NEXORA-075` closure, exact snapshot SHA-256 `4e34e3a0...`, zero secrets/PII, zero production changes, and truthful acceptance separation                                                                                                                                                                                                                                | 2026-12-01 | PASS   |

## Domain Invariants and Tactical DDD boundaries

No new business domain, Aggregate, Value Object, repository or domain service is
introduced. Nexora Shipment ownership, exact transport/storage precision, API/SDK,
Sync fences and operational authorization remain unchanged. This task is presentation
or planning-only acceptance ownership; it cannot authorize provider/runtime mutation.
