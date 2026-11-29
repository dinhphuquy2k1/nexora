# NEXORA-071 — Uniship Live Acceptance & Automatic Sync Activation

## 1. Task Metadata & Classification

- **Task ID**: `NEXORA-071`
- **Task Title**: `Uniship Live Acceptance & Automatic Sync Activation`
- **Classification**: `SIGNIFICANT`
- **Documentation Impact**: `REQUIRED`
- **Target Branch & PR**: `feat/uniship-live-automatic-sync-acceptance`
- **Plan revision**: `rev-2026-11-29-live-automatic-sync-v1`
- **Reviewed Baseline HEAD**: `6452005685e42e03258111ea6b85ad23ebb13f35` (branched from `main` `7491e61f1064325d741185fd16146bf4a96f9608`)

## 2. Requirements & Boundary Scope

- **Business Need**: Complete governance closure of `NEXORA-070` (merged PR #70, `7491e61f1064325d741185fd16146bf4a96f9608`), perform read-only audit of existing Scheduler/Worker/Uniship/Reconciliation/Fee-projection capabilities and current owner Mode B runtime readiness, verify local/hosted technical suites on the current baseline, and establish exact operational authorization checkpoints for:
  1. Authenticated Backend fee readback (`GET /api/shipments`, `GET /api/shipments/:id`).
  2. One separately authorized repeated Manual `FULL` sync (`POST /api/carrier-connections/:id/sync-jobs`) and canonical identity/idempotency check.
  3. External source completeness, cross-page (>100 parcels), omission semantics, and mandatory 3-parcel warehouse milestone (`UTC+7 -> UTC -> Asia/Ho_Chi_Minh`) verification.
  4. Separately authorized Stage 4 Reconciliation activation (`20/500/1000`) & qualified `FULL` trusted baseline establishment.
  5. Separately authorized Stage 5 `AUTOMATIC` activation (`60` min) & first naturally due `AUTO` observation.
  6. Stop, fencing, and rollback safety verification.
- **Explicit Non-Goals & Out-of-Scope Items**:
  - Zero production source edits, schema/migration additions, new scheduler/timer, new tests duplicating existing suites, or dependency changes (zero production defects identified by Phase 1 audit).
  - Zero CI workflow/helper edits (retaining PR #70 two defensive P3 observations solely in documented backlog).
  - Zero Frontend/Web UI edits (`carrier-connections` / `retail-packages`).
  - Zero unauthorized live provider requests, primary Uniship account connection, ENV/credential mutations, container restarts/upgrades, DB data edits, Reconciliation activation, `AUTOMATIC` activation, or backup/restore/export/clone actions.
  - `PUBLIC_HTTPS` acceptance stays in `NEXORA-046`.

## 3. Relevant Documentation & Canonical Owners

- **Governance**: `AGENTS.md`, `docs/ai/README.md`, `docs/ai/PROJECT_CONTEXT.md`, `docs/ai/PROJECT_RULES.md`, `docs/ai/TASK_WORKFLOW.md`, `docs/ai/IMPLEMENTATION_WORKFLOW.md`, `docs/ai/DOCUMENT_ROUTER.md`
- **ADRs**: `docs/decisions/mandatory-pre-code-design-review.md` (`ADR-009`), `docs/decisions/tactical-ddd.md` (`ADR-008`), `docs/decisions/multi-carrier-architecture.md` (`ADR-007`), `docs/decisions/sync-worker-staging.md` (`ADR-010`), `docs/decisions/shipment-domain-data-ownership.md` (`ADR-011`)
- **Architecture & Domain**: `docs/architecture/{overview,backend,database,runtime,api-contract,reusable-components}.md`, `docs/domains/shipments.md`, `docs/integrations/uniship-portal-api.md`
- **Operations & Runbook**: `docs/operations/{setup,configuration,testing}.md`, `docs/tasks/evidence/NEXORA-058/external-gates-and-runbook.md`
- **Task Chain**: `docs/tasks/completed/NEXORA-068-uniship-owner-runtime-and-data-acceptance.md`, `docs/tasks/completed/NEXORA-069-uniship-reconciliation-acceptance.md`, `docs/tasks/completed/NEXORA-070-uniship-automatic-sync-acceptance.md`, `docs/tasks/active/NEXORA-071-uniship-live-automatic-sync-acceptance.md`

## 4. Existing Code References & Search Scope

- **Searched Directories**: `apps/api/src/worker/`, `apps/api/src/sync/`, `apps/api/src/carrier/`, `apps/api/src/shipment/`, `apps/api/test/`, `apps/api/integration/`
- **Audited Symbols & Files**:
  - `apps/api/src/worker/sync-worker.module.ts` (`SyncWorkerModule`, `WorkerLoop.run`)
  - `apps/api/src/sync/infrastructure/uniship-sync.runtime.ts` (`UnishipSyncRuntime`, `authorize`, `ready`)
  - `apps/api/src/sync/infrastructure/uniship-runtime-policy.ts` (`createUnishipRuntimePolicy`, `accepts`, `scheduleCandidates`, `jobCandidates`)
  - `apps/api/src/sync/infrastructure/uniship-sync.config.ts` (`readUnishipSyncConfig`, `allowsUnishipActivation`, `UnishipActivationMode`)
  - `apps/api/src/sync/infrastructure/sync-job.repository.ts` (`SyncRepository`: `admit`, `claim`, `fence`, `assertLease`, `release`, `apply`, `wait`, `schedule`, `cleanup`)
  - `apps/api/src/sync/infrastructure/queries/{sync-scheduling,sync-lease,uniship-runtime}.queries.ts`
  - `apps/api/src/sync/application/{sync-admission,sync-job-executor}.service.ts` (`SyncService`, `SyncJobExecutor`)
  - `apps/api/src/sync/infrastructure/{sync-runtime-capabilities,sync-capability.registry,sync-scan-observation,sync-domain.binding}.ts`
  - `apps/api/src/carrier/infrastructure/{carrier-runtime.ts,uniship/uniship-http.client.ts,uniship/postgres-http-admission.ts}`
  - `apps/api/src/shipment/infrastructure/{uniship/uniship-shipment.provider.ts,uniship/uniship-full-scan.ts,shipment-provider.persistence.ts,shipment-reconciliation.ts,shipment.adapter.ts}`
  - `apps/api/src/shipment/domain/shipment-reconciliation.ts` (`reconciliationPolicy`, `decideShipmentReconciliation`)
  - `apps/api/src/shipment/{application/shipment-read.port.ts,presentation/shipment.dto.ts}` & `packages/sdk/src/generated/api.ts`

## 5. Mandatory Reuse & Design Audit Matrix

| Field                        | Worker Loop & Scheduler Admission                                                                                                                                                       | Controlled Uniship Scope & Activation Policy                                                                                                                           | Ingestion, Identity & Reconciliation Policy                                                                                                          | Shipment Service Fee Projection & Read APIs                                                                                                               | Owner Runtime Readiness & Staged Live Acceptance                                                                                            |
| :--------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------ |
| **Component**                | Existing `WorkerLoop` and `SyncRepository` admission/claim/completion pipeline                                                                                                          | Existing `UnishipSyncRuntime`, `createUnishipRuntimePolicy`, and `readUnishipSyncConfig`                                                                               | Existing `UnishipShipmentProvider`, `UNISHIP_SCAN`, `ShipmentAdapter`/binding, and `decideShipmentReconciliation`                                    | Existing `GET /api/shipments` and `GET /api/shipments/:id` with `chargeSummary()`                                                                         | Existing Docker Mode B containers, PostgreSQL roles, and canonical `NEXORA-058` Stage 2–6 runbook                                           |
| **Existing implementations** | `worker/sync-worker.module.ts`, `sync-job.repository.ts`, `sync-scheduling.queries.ts`, `sync-lease.queries.ts`, `sync-job-executor.service.ts`                                         | `uniship-sync.runtime.ts`, `uniship-runtime-policy.ts`, `uniship-sync.config.ts`, `uniship-runtime.queries.ts`, `uniship-http.client.ts`, `postgres-http-admission.ts` | `uniship-shipment.provider.ts`, `uniship-full-scan.ts`, `shipment-provider.persistence.ts`, `sync-scan-observation.ts`, `shipment-reconciliation.ts` | `shipment-read.port.ts`, `shipment.adapter.ts` (`chargeSummary`), `shipment.dto.ts`, `apps/api/openapi/openapi.json`, `packages/sdk/src/generated/api.ts` | `compose.yml`, `compose.dev.yml`, private runtime `.env`, `docs/tasks/evidence/NEXORA-058/external-gates-and-runbook.md`                    |
| **Domain owner**             | Sync infrastructure/application                                                                                                                                                         | Sync/Carrier controlled runtime boundary                                                                                                                               | Shipment domain & Sync observation binding                                                                                                           | Shipment read model & API contract                                                                                                                        | Operations / project owner + `NEXORA-058` runbook                                                                                           |
| **Reuse alternatives**       | Add custom timer, cron script, or second queue vs reuse single canonical `WorkerLoop` + SQL admission                                                                                   | Relax `MANUAL_ONLY`, add global min-60 guard, or hardcode account IDs vs account-scoped JSON policy                                                                    | Modify `UNISHIP_SCAN` pageSize, patch SQL timestamps, or invent small-account thresholds vs reuse `FULL100` & `20/500/1000`                          | Mock JSON, direct DB query bypass, or add new fee endpoint vs existing authenticated read APIs                                                            | Create second runbook, restart runtime without permission, or run CI fixtures on owner DB vs read-only audit + strict checkpoints           |
| **Selected approach**        | Reuse existing single loop & repository with zero production changes                                                                                                                    | Keep `MANUAL_ONLY`, `SYNC_ENABLED=true`, `UNISHIP_LIVE_AUTHORIZED=true`, blank reconciliation unchanged; enforce Uniship-only `>=60m` AUTO rule                        | Reuse existing ingestion, `uniship-parcel-v1` identity, `VALIDATED` scan contract, and `20/500/1000` policy unchanged                                | Verify existing `insurance`, `counting`, `woodPacking`, `bubbleWrap` contract technically and on owner runtime once authenticated read access is provided | Inspect sanitized Mode B state read-only; stop cleanly at operational checkpoints requiring separate owner permission                       |
| **Rationale**                | Phase 1 inspection confirmed coalescing, one-active-lane index/query, completion-based `next_run_at`, and `admit` vs `execute` fencing already match contract                           | Prevents accidental `AUTO` or cross-account dispatch while keeping `MANUAL` independent of `enabled`/`due` and protecting non-Uniship intervals                        | Preserves immutable source identity, non-destructive `sync_hidden_at` visibility, and owner-approved safety guards                                   | Reuses `ShipmentAmountSummary` with zero extra queries (`7` list / `6` detail) and zero Frontend edits                                                    | Prevents stale-process ambiguity (`worker` PID 72 predating PR #69/#70), protects owner data/credentials, and avoids unverified PASS claims |
| **Risks**                    | Overdue `next_run_at` (`2026-11-28T15:46:33Z`) will fire `AUTO` immediately upon future switch to `AUTOMATIC`; stale worker child PID needs homogeneous rebuild/recreate when upgrading | Treating `MANUAL_ONLY` or `SYNC_ENABLED=true` as global `AUTO` permission; exposing raw policy secrets in reports                                                      | Only `2` live parcels and `0` `shipment_milestones` currently exist in Mode B DB; synthetic fixtures cannot satisfy external live gates              | Live DB currently has `0` `shipment_charges` rows (`NONE` behavior observable, non-zero amounts rely on synthetic unit tests until naturally populated)   | Treating host Mode B container readiness as granted live execution authorization                                                            |
| **Verification**             | Existing unit (`uniship-runtime-config`, `uniship-rate-admission`) & disposable PG suites (`sync-integration`, `uniship-runtime-integration`) + exact-source CI                         | Existing `uniship-runtime-config.test.cjs` & signed `uniship-runtime-activation.cjs` + sanitized API/Worker process parity audit                                       | Existing `reconciliation.test.cjs`, `sync-observation-integration.test.cjs`, `uniship-shipment-integration.test.cjs` + read-only DB count audit      | `read.test.cjs`, `services-read.test.cjs`, `contracts.test.cjs`, `pnpm contracts:check` + live authenticated API checkpoint                               | Sanitized `docker`/DB inspection + `docs:check` / `preflight:check` / hosted CI (`Preflight`, `Foundation`, `Sync Targeted` if triggered)   |

## 6. Domain Invariants, Tactical DDD Rationale & Compatibility Impact

- **Omission Rationale (No New Aggregate / VO / Migration)**: `NEXORA-071` audits and accepts already-implemented Sync V1, Carrier Custody, Shipment Read/Projection, and Missing Reconciliation capabilities. No business defect was established during Phase 1 inspection; therefore zero Aggregates, Value Objects, ports, endpoints, DTOs, OpenAPI/SDK definitions, or database migrations are added or modified.
- **Preserved Domain Invariants**:
  - `Shipment` domain ownership (`customer_id`, `assignee_user_id`, `internal_note`, `updated_by_user_id`) remains excluded from `nexora_sync` SQL column `UPDATE` grants and Sync binding updates.
  - `uniship-parcel-v1` source identity + `(source_version, processor_version)` drive idempotency and transition history deduplication (never tracking code).
  - Single canonical `WorkerLoop` with lease/generation/lifecycle-version fencing (`SyncRepository.fence`, `assertLease`), completion-based `next_run_at`, and coalesced `AUTO` admission.
  - Account-scoped `UNISHIP_ACTIVATION_POLICY_JSON` (`UNISHIP_LIVE_AUTHORIZED` + `SYNC_ENABLED` + `UNISHIP_LIVE_CONTRACT_VERIFIED` + `CARRIER_KEYRING_JSON`) and `>=60m` `AUTO` rule scoped strictly to `uniship:SHIPMENT`.
  - No-policy `FULL` runs record `SKIPPED / POLICY_NOT_CONFIGURED` and never create a trusted reconciliation baseline.
- **Public Contract, Schema & Locking Impact**: None (`0` production code changes, `0` schema/migration changes, `0` lock-order changes).

## 7. Operational Authorization Boundaries, Stop Conditions & Verification Plan

- **Operational Authorization Boundaries**:
  - **Authorized in this session**: Git closure of `NEXORA-070`, `NEXORA-071` planning/reuse audit/snapshot, sanitized read-only inspection of host Mode B containers/processes/DB, pinned local static/unit/contract verification, PR creation bound to `NEXORA-071`, and independent read-only review.
  - **Blocked / Requires Separate Explicit Owner Permission**:
    1. Authenticated API session/token for live `GET /api/shipments` & `GET /api/shipments/:id` readback (`401` unauthenticated).
    2. Homogeneous Mode B container refresh/recreation (`api`, `sync-worker`, `web`) to align image/process runtime cleanly to merged PR #70 HEAD (`7491e61f+`) — keeping volumes, credentials, keys, MFA, and `MANUAL_ONLY` / blank reconciliation intact.
    3. Exactly one repeated Manual `FULL` via `POST /api/carrier-connections/:id/sync-jobs` after Stage 2 checkpoint report.
    4. Live Stage 4 Reconciliation activation (`UNISHIP_RECONCILIATION_POLICY_JSON={"maxNewlyMissing":20,"maxMissingRatioBps":500,"maxObservedDropRatioBps":1000}`) + separate qualified `FULL` for trusted baseline (only after ID/cross-page/source/3-parcel warehouse gates pass).
    5. Live Stage 5 `AUTOMATIC` activation (`mode: "AUTOMATIC"`, `60`m interval) after all mandatory `NEXORA-058` gates pass.
- **Live Acceptance Dependencies**: Existing live test dataset currently has `2` parcels (`page=1` of `rowsPerPage=100`), `0` `shipment_charges`, and `0` `shipment_milestones`; cross-page (>100 parcels), source omission, natural fee values, and mandatory 3-parcel warehouse milestones depend on real account/provider data or must stay `NOT VERIFIED`.
- **Stop Conditions**: Immediately halt per `NEXORA-058` Stage 6 upon wrong account scope, unexpected `AUTO`, API/Worker config mismatch, duplicate identity, source completeness anomaly, 7-hour timestamp skew, unexpected hidden rows, invalid baseline, overlapping active lane, repeated `429`, provider stop request, or security anomaly.
- **Technical Verification Plan**:
  - Pinned host toolchain checks (`pnpm format:check`, `pnpm lint`, `pnpm test:lint`, `pnpm contracts:check`, `pnpm docs:check`, `pnpm preflight:check`, `pnpm test:docs`, `pnpm test:preflight`, `node scripts/boundaries.mjs`, `git diff --check`).
  - Prerequisite API build (`pnpm --filter @nexora/api... build`) + targeted API unit suites (`uniship-runtime-config`, `uniship-rate-admission`, `reconciliation`, `read`, `services-read`, `contracts`) and broader `pnpm typecheck` / `@nexora/api test` / `pnpm test` where host environment permits (explicitly recording OS/runtime limits without fabricating disposable/owner DB overlap).
  - Hosted exact-source CI (`Preflight`, `Foundation`, and `Sync Targeted` only if triggered) on PR.
- **Unresolved PLAN ISSUES**: `NONE` for `NEXORA-071` acceptance scope (two PR #70 CI defensive P3 backlog items remain tracked out-of-scope in `NEXORA-070` closure and `docs/operations/testing.md`).

## 8. Snapshot Pinning & Governance

- **Reviewed Baseline**: `6452005685e42e03258111ea6b85ad23ebb13f35`
- **Owner Approval**: Not required for pre-code/design review (`ADR-009`); required separately before any operational runtime/provider execution.
