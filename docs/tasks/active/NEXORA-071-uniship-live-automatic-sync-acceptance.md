# NEXORA-071 — Uniship Live Acceptance & Automatic Sync Activation

Status: VERIFICATION PENDING
Capability: IMPLEMENTED
Verification: PARTIALLY VERIFIED

## Origin and Scope

Follow-up external live acceptance and staged operational readiness transferred from closed
[NEXORA-070](../completed/NEXORA-070-uniship-automatic-sync-acceptance.md) under
[Task workflow §1.7](../../ai/TASK_WORKFLOW.md#17-closing-a-task-after-merge).

Scope verifies existing Sync Worker, controlled Uniship activation, Backend service-fee
projection, Reconciliation, and stop/fencing safety without building a new Sync Engine,
scheduler, UI screen, threshold formula, or migration:

- Owner-confirmed business decisions retained verbatim: current Uniship test account only
  (primary account out of scope), maintain `MANUAL_ONLY` until Stage 5 gates and explicit
  authorization are met, intended `AUTO` interval `60` minutes, previously approved manual
  `SYNC_ENABLED=true`, `UNISHIP_LIVE_AUTHORIZED=true` within approved scope, current
  `UNISHIP_RECONCILIATION_POLICY_JSON` blank (`OFF`), approved operational thresholds
  `maxNewlyMissing=20` / `maxMissingRatioBps=500` / `maxObservedDropRatioBps=1000` (not
  implicit production defaults and no custom small-account threshold), retain test
  credentials/data, no backup/restore/export/clone without explicit owner request, and
  keep `PUBLIC_HTTPS` acceptance in
  [NEXORA-046](NEXORA-046-production-https-acceptance.md) and CI optimizations out of scope.
- Operational runbook ownership stays solely in
  [NEXORA-058](../evidence/NEXORA-058/external-gates-and-runbook.md). No provider request,
  runtime restart/upgrade, ENV edit, Reconciliation activation, live baseline mutation, or
  `AUTOMATIC` activation is authorized merely by this task specification.

## Design Review & Reuse Decision

Task ID: NEXORA-071
Classification: SIGNIFICANT
Plan revision: rev-2026-11-29-live-automatic-sync-v1
Reviewed baseline: 6452005685e42e03258111ea6b85ad23ebb13f35
Design Snapshot: docs/tasks/design-reviews/NEXORA-071-rev-2026-11-29-live-automatic-sync-v1.md
Design SHA-256: eea719e1ab914044f280b0128c5b65c9f7b931132106647792b2dbb2bcbc92e5

| Field                    | Worker Loop & Scheduler Admission                                                                                                                                                       | Controlled Uniship Scope & Activation Policy                                                                                                                           | Ingestion, Identity & Reconciliation Policy                                                                                                          | Shipment Service Fee Projection & Read APIs                                                                                                               | Owner Runtime Readiness & Staged Live Acceptance                                                                                            |
| :----------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------ |
| Component                | Existing `WorkerLoop` and `SyncRepository` admission/claim/completion pipeline                                                                                                          | Existing `UnishipSyncRuntime`, `createUnishipRuntimePolicy`, and `readUnishipSyncConfig`                                                                               | Existing `UnishipShipmentProvider`, `UNISHIP_SCAN`, `ShipmentAdapter`/binding, and `decideShipmentReconciliation`                                    | Existing `GET /api/shipments` and `GET /api/shipments/:id` with `chargeSummary()`                                                                         | Existing Docker Mode B containers, PostgreSQL roles, and canonical `NEXORA-058` Stage 2–6 runbook                                           |
| Existing implementations | `apps/api/src/worker/sync-worker.module.ts`, `sync-job.repository.ts`, `sync-scheduling.queries.ts`, `sync-lease.queries.ts`, `sync-job-executor.service.ts`                            | `uniship-sync.runtime.ts`, `uniship-runtime-policy.ts`, `uniship-sync.config.ts`, `uniship-runtime.queries.ts`, `uniship-http.client.ts`, `postgres-http-admission.ts` | `uniship-shipment.provider.ts`, `uniship-full-scan.ts`, `shipment-provider.persistence.ts`, `sync-scan-observation.ts`, `shipment-reconciliation.ts` | `shipment-read.port.ts`, `shipment.adapter.ts` (`chargeSummary`), `shipment.dto.ts`, `apps/api/openapi/openapi.json`, `packages/sdk/src/generated/api.ts` | `compose.yml`, `compose.dev.yml`, private runtime `.env`, `docs/tasks/evidence/NEXORA-058/external-gates-and-runbook.md`                    |
| Domain owner             | Sync infrastructure/application                                                                                                                                                         | Sync/Carrier controlled runtime boundary                                                                                                                               | Shipment domain & Sync observation binding                                                                                                           | Shipment read model & API contract                                                                                                                        | Operations / project owner + `NEXORA-058` runbook                                                                                           |
| Reuse alternatives       | Add custom timer, cron script, or second queue vs reuse single canonical `WorkerLoop` + SQL admission                                                                                   | Relax `MANUAL_ONLY`, add global min-60 guard, or hardcode account IDs vs account-scoped JSON policy                                                                    | Modify `UNISHIP_SCAN` pageSize, patch SQL timestamps, or invent small-account thresholds vs reuse `FULL100` & `20/500/1000`                          | Mock JSON, direct DB query bypass, or add new fee endpoint vs existing authenticated read APIs                                                            | Create second runbook, restart runtime without permission, or run CI fixtures on owner DB vs read-only audit + strict checkpoints           |
| Selected approach        | Reuse existing single loop & repository with zero production changes                                                                                                                    | Keep `MANUAL_ONLY`, `SYNC_ENABLED=true`, `UNISHIP_LIVE_AUTHORIZED=true`, blank reconciliation unchanged; enforce Uniship-only `>=60m` AUTO rule                        | Reuse existing ingestion, `uniship-parcel-v1` identity, `VALIDATED` scan contract, and `20/500/1000` policy unchanged                                | Verify existing `insurance`, `counting`, `woodPacking`, `bubbleWrap` contract technically and on owner runtime once authenticated read access is provided | Inspect sanitized Mode B state read-only; stop cleanly at operational checkpoints requiring separate owner permission                       |
| Rationale                | Phase 1 inspection confirmed coalescing, one-active-lane index/query, completion-based `next_run_at`, and `admit` vs `execute` fencing already match contract                           | Prevents accidental `AUTO` or cross-account dispatch while keeping `MANUAL` independent of `enabled`/`due` and protecting non-Uniship intervals                        | Preserves immutable source identity, non-destructive `sync_hidden_at` visibility, and owner-approved safety guards                                   | Reuses `ShipmentAmountSummary` with zero extra queries (`7` list / `6` detail) and zero Frontend edits                                                    | Prevents stale-process ambiguity (`worker` PID 72 predating PR #69/#70), protects owner data/credentials, and avoids unverified PASS claims |
| Risks                    | Overdue `next_run_at` (`2026-11-28T15:46:33Z`) will fire `AUTO` immediately upon future switch to `AUTOMATIC`; stale worker child PID needs homogeneous rebuild/recreate when upgrading | Treating `MANUAL_ONLY` or `SYNC_ENABLED=true` as global `AUTO` permission; exposing raw policy secrets in reports                                                      | Only `2` live parcels and `0` `shipment_milestones` currently exist in Mode B DB; synthetic fixtures cannot satisfy external live gates              | Live DB currently has `0` `shipment_charges` rows (`NONE` behavior observable, non-zero amounts rely on synthetic unit tests until naturally populated)   | Treating host Mode B container readiness as granted live execution authorization                                                            |
| Verification             | Existing unit (`uniship-runtime-config`, `uniship-rate-admission`) & disposable PG suites (`sync-integration`, `uniship-runtime-integration`) + exact-source CI                         | Existing `uniship-runtime-config.test.cjs` & signed `uniship-runtime-activation.cjs` + sanitized API/Worker process parity audit                                       | Existing `reconciliation.test.cjs`, `sync-observation-integration.test.cjs`, `uniship-shipment-integration.test.cjs` + read-only DB count audit      | `read.test.cjs`, `services-read.test.cjs`, `contracts.test.cjs`, `pnpm contracts:check` + live authenticated API checkpoint                               | Sanitized `docker`/DB inspection + `docs:check` / `preflight:check` / hosted CI (`Preflight`, `Foundation`, `Sync Targeted` if triggered)   |

Zero production code defects were identified during Phase 1 inspection; no new Aggregate,
Value Object, application port, API endpoint, DTO, OpenAPI/SDK change, or schema/migration
is added.

## Domain Invariants & Phase 1 Technical Audit

| Invariant                                          | Inspected Source (`7491e61f`+)                                                                                                                                       | Inspected Coverage                                                                                                                                                           |
| :------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Single Worker polling loop                         | `apps/api/src/worker/sync-worker.module.ts` (`WorkerLoop.run` lines `30–53`: `schedule -> claim -> execute -> cleanup -> heartbeat -> delay`)                        | `uniship-runtime-composed.cjs` & `sync-integration.test.cjs`                                                                                                                 |
| Controlled Uniship opt-in & `MANUAL_ONLY`          | `apps/api/src/sync/infrastructure/{uniship-sync.config,uniship-runtime-policy,uniship-sync.runtime}.ts`, `uniship-runtime.queries.ts`                                | `uniship-runtime-config.test.cjs` & `uniship-runtime-activation.cjs`                                                                                                         |
| Uniship `>=60m` `AUTO` scoped without global limit | `uniship-runtime-policy.ts` (`s.interval_minutes>=60`), `uniship-sync.config.ts`, `sync-scheduling.queries.ts`                                                       | `uniship-runtime-config.test.cjs`, `uniship-runtime-activation.cjs`, `sync-integration.test.cjs`                                                                             |
| Admission vs execution separation & lease fences   | `sync-job.repository.ts` (`admit`, `claim`, `fence`, `assertLease`, `release`, `apply`, `wait`, `schedule`), `sync-lease.queries.ts`, `sync-job-executor.service.ts` | `uniship-runtime-config.test.cjs` (`admit` vs `execute`), `sync-integration.test.cjs`, `uniship-runtime-integration.test.cjs`                                                |
| Completion-based `next_run_at` & coalescing        | `sync-job.repository.ts` (`clock_timestamp() + interval_minutes`), `sync-scheduling.queries.ts` (`ACTIVE_SYNC_JOBS` exclusion + keyset cursor)                       | `sync-integration.test.cjs`, `uniship-runtime-composed.cjs` (`413–450`)                                                                                                      |
| HTTP spacing & credential custody                  | `uniship-http.client.ts`, `postgres-http-admission.ts`, `carrier-runtime.ts`                                                                                         | `uniship-rate-admission.test.cjs`, `uniship-runtime-integration.test.cjs`                                                                                                    |
| Ingestion, identity, reconciliation & 4 fees       | `uniship-shipment.provider.ts`, `uniship-full-scan.ts`, `shipment-provider.persistence.ts`, `shipment-reconciliation.ts`, `shipment.adapter.ts`, `shipment.dto.ts`   | `reconciliation.test.cjs`, `read.test.cjs`, `services-read.test.cjs`, `contracts.test.cjs`, `sync-observation-integration.test.cjs`, `uniship-shipment-integration.test.cjs` |

## Recorded Plan

1. Commit 1 (`6452005`): Close merged `NEXORA-070` (`7491e61f1064325d741185fd16146bf4a96f9608`) into `docs/tasks/completed/` with exact PR #70 merge/CI receipts and relative link repairs (`NEXORA-069`, `NEXORA-058` runbook), transferring unexecuted external acceptance to `NEXORA-071` while retaining PR #70's two out-of-scope CI P3 backlog items.
2. Perform Phase 1 read-only code/test audit and Phase 2 sanitized read-only owner Mode B runtime/DB readiness inspection without modifying ENV, containers, DB rows, or calling Uniship.
3. Record `rev-2026-11-29-live-automatic-sync-v1` reuse audit and formatted immutable Design Snapshot (`eea719e1ab914044f280b0128c5b65c9f7b931132106647792b2dbb2bcbc92e5`) in Commit 2.
4. Execute pinned local verification (prerequisite API build, unit/fee/reconciliation/admission suites, static/lint/contracts/docs/preflight/boundaries checks), run independent read-only code/governance review, open PR bound to `NEXORA-071`, and observe hosted CI (`Preflight`, `Foundation`, and `Sync Targeted` if triggered).
5. Stop cleanly at operational checkpoints requiring separate explicit owner permission (authenticated API fee readback, Mode B homogeneous container rebuild/recreate proposal, single repeated Manual `FULL`, Stage 4 Reconciliation activation, Stage 5 `AUTOMATIC` scheduling).

## Phase 2 — Read-Only Owner Runtime Readiness (2026-11-29)

Context inspected: local Windows Docker context `desktop-linux` with existing Mode B
containers (`nexora-api-1`, `nexora-sync-worker-1`, `nexora-web-1`, `nexora-postgres-1`, all
`healthy`; zero mutations made).

- **Runtime revision & process parity**:
  - `nexora-api-1`, `nexora-sync-worker-1`, and `nexora-web-1` run container image
    `nexora-dev:0.1.0` created `2026-11-28T14:18Z–14:32Z` (pre-PR #69/#70 root `js-yaml` lockfile
    addition); `nexora-postgres-1` runs `postgres:17.11-bookworm` (`started=2026-11-26T14:13:02Z`).
  - `/workspace/apps/api/dist/shipment/infrastructure/shipment.adapter.js` mtime is
    `2026-11-29T06:11:42.749Z` (`distHasFeeProj=true`, `distHasLiveGate=true`, `sdkHasFeeProj=true`).
  - `nexora-api-1` live child PID `42001` (`node dist/main.js`) restarted at
    `2026-11-29T06:11:41Z` (has `PR #69` compiled `dist`), whereas `nexora-sync-worker-1`
    child PID `72` (`node apps/api/dist/worker/main.js`) has been running continuously since
    `2026-11-28T14:32:39Z` (prior to PR #69/#70) with active heartbeat (`943ms` age at probe).
  - Recommended homogeneous refresh before operational `FULL`/Stage 4–5 steps (requires separate
    owner authorization per `setup.md`/`runtime.md` and `NEXORA-058` Stage 0): stop `api`/`web`/`sync-worker`,
    build/recreate `dependencies`, verify `21/21` migrations + `db-runtime`, then recreate `api`/`sync-worker`/`web`
    (`--build -d` preserving all volumes, keys, and MFA enrollment).
- **Database migrations & restricted role custody**:
  - `21/21` Prisma migrations applied (`20261127000000_carrier_credential_purposes` latest).
  - API runs under `nexora_app`; Sync Worker runs under `nexora_sync` (verified `0` direct
    table grants on `carrier_connection_secrets`/`user_mfa`, column-scoped `shipments` `UPDATE`
    excluding `customer_id`/`assignee_user_id`/`internal_note`/`updated_by_user_id`, and all
    `14` expected restricted routines `sync_carrier_*`/`sync_lock_*`/`next_shipment_code`).
- **Sanitized homogeneous runtime settings & state**:
  - API and Worker share identical flags: `SYNC_ENABLED=true`, `UNISHIP_LIVE_AUTHORIZED=true`,
    `UNISHIP_API_URL=https://kh.uniship.vn`, `UNISHIP_RECONCILIATION_POLICY_JSON` blank (`true`),
    `UNISHIP_ACTIVATION_POLICY_JSON` `mode=MANUAL_ONLY`, `connectionId` omitted (`false`), policy
    SHA-256 prefix `4dc98f7849b7`, `CARRIER_ACTIVE_KEY_VERSION=1` (`keyringVersions=["1"]`);
    Worker has `hasIdentityKeyring=false` (API `true`).
  - Scoped hash parity `sha256(ownerUserId|externalAccountId|loginIdentifier)` prefix
    `d2101808adba` matches across API, Worker, and the single `CONNECTED` `uniship` row in
    `carrier_connections`. `carrier_connection_secrets` holds `ACCESS_TOKEN` (`key_version=1`)
    and `PASSWORD` (`key_version=1`).
  - `sync_configs`: `SHIPMENT`, `enabled=true`, `interval_minutes=60`, `last_success_at =
last_completed_at = 2026-11-28 14:46:33.968+00`, **`next_run_at = 2026-11-28 15:46:33.968+00`
    (already overdue — switching `MANUAL_ONLY` to `AUTOMATIC` would trigger `AUTO` immediately once
    all prior gates are satisfied)**.
  - `sync_jobs`: `1` `MANUAL FULL SUCCEEDED` job (`3a63d4ff-0cfd-437b-b4b1-685c314dcba2`,
    `fetched=2`, `applied=2`, `rejected=0`, `scan_integrity_status=VALIDATED`, `scan_observed_count=2`,
    `reconciliation_status=SKIPPED`, `reconciliation_reason=POLICY_NOT_CONFIGURED`), `0` active
    jobs, `0` `AUTO` jobs.
  - `shipments`: `2` visible (`0` hidden); `shipment_milestones`: `0` rows; `shipment_charges`: `0` rows.
  - HTTP `GET http://127.0.0.1:3001/api/health/ready` returned `200` (`database: true, storage: true`);
    `GET http://127.0.0.1:3001/api/shipments` returned `401` (requires authenticated owner session).

## Acceptance Criteria Ledger

- [x] `AC01`–`AC02`: `NEXORA-070` closed cleanly in Commit 1 (`6452005`); `NEXORA-071` read-only
      Phase 1 inspection, 8-field reuse audit matrix, and immutable Design Snapshot recorded.
- [x] `AC03`: Owner Mode B runtime & database read-only audit completed and sanitized facts recorded
      (live homogeneous refresh needed when authorized due to stale `sync-worker` PID `72` and
      pre-PR #70 `nexora-dev:0.1.0` image).
- [ ] `AC04`: Actual Backend Fee API (`GET /api/shipments`, `GET /api/shipments/:id`) authenticated
      readback on owner runtime: `NOT RUN / NOT VERIFIED` (unauthenticated probe returns `401`;
      owner session required, and Mode B DB currently holds `0` `shipment_charges` rows).
- [ ] `AC05`–`AC06`: Exactly one separately authorized repeated Manual `FULL` sync & canonical
      identity/idempotency check: `NOT RUN / NOT VERIFIED` (requires separate explicit owner
      permission).
- [ ] `AC07`: External cross-page (>100 parcels), source completeness, and omission semantics:
      `NOT VERIFIED` (`2` live parcels on single page; external gates open).
- [ ] `AC08`: Mandatory 3-parcel real warehouse milestone (`UTC+7 -> UTC -> Asia/Ho_Chi_Minh`)
      comparison: `NOT VERIFIED` (`0` rows in `shipment_milestones`).
- [ ] `AC09`–`AC10`: Stage 4 Reconciliation (`20/500/1000`) activation & qualified `FULL` trusted
      baseline: `NOT RUN / BLOCKED` (requires `AC03`–`AC08` + separate operational authorization;
      runtime remains blank `OFF`).
- [ ] `AC11`–`AC12`: Stage 5 `AUTOMATIC` activation & first natural `AUTO` completion-based
      `next_run_at`: `NOT RUN / BLOCKED` (requires all prior gates + separate operational
      authorization; `MANUAL_ONLY` maintained, noting overdue `next_run_at`).
- [x] `AC13`–`AC15`: Stop/fencing technical evidence (`PASS` in synthetic/unit suites; operational
      live drill `NOT RUN`), pinned local checks (`PASS`), independent read-only review
      (`PASS` after clearing 2 P2 items; `2` non-blocking P3 items retained), and exact-source
      hosted CI: PR #71 `Preflight` `46262172299` PASS; `Foundation` `46262172215` `fast-static`
      PASS, `release-operations` PASS, `development-quality` FAIL (`Development HMR and dependency
      drift smoke` — identical failure to post-merge `main` `46258878016`, pre-existing, unrelated
      to Uniship/NEXORA-071 scope), `docker-foundation` FAIL (fail-closed downstream of
      `development-quality`); no Uniship-scope regression introduced.
- [x] `AC16`: Zero unauthorized provider calls, runtime mutations, ENV/credential/data edits,
      backup/restore, or auto-merge performed.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

- Close `NEXORA-070` into `docs/tasks/completed/` with PR #70 merge/CI provenance and relative
  link fixes (`NEXORA-069`, `NEXORA-058` runbook), retaining PR #70's two out-of-scope CI P3
  backlog observations.
- Record `NEXORA-071` mandatory Phase 1 reuse audit, immutable design snapshot (`v1`), Phase 2
  sanitized Mode B read-only runtime readiness findings, technical verification receipts, and
  gated operational checkpoints for `AC04`–`AC12` (zero production source or operational runbook
  rule changes).

### Canonical owners

- `docs/tasks/completed/NEXORA-070-uniship-automatic-sync-acceptance.md`
- `docs/tasks/completed/NEXORA-069-uniship-reconciliation-acceptance.md`
- `docs/tasks/evidence/NEXORA-058/external-gates-and-runbook.md`
- `docs/tasks/design-reviews/NEXORA-071-rev-2026-11-29-live-automatic-sync-v1.md`
- `docs/tasks/active/NEXORA-071-uniship-live-automatic-sync-acceptance.md`

### Documentation verification

- `pnpm format:check`, `pnpm docs:check`, `pnpm preflight:check`, `pnpm test:docs`,
  `pnpm test:preflight`, and hosted PR `Preflight` + `Foundation`.

## Evidence

| Claim                                                        | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Date       | Result |
| :----------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------- | :----- |
| Baseline verification and NEXORA-070 closure                 | Closed `NEXORA-070` in Commit `6452005` (`git mv` to `completed/`), recorded PR #70 merge (`7491e61f1064325d741185fd16146bf4a96f9608`, `ab1a3be8b245fa2569be9d0a217aa99a79c55b61`, PR CI `46255429510`, `46255429523`, `46255429487`, `46255429480`), updated links (`NEXORA-069`, `NEXORA-058` runbook), and recorded post-merge `main` `Preflight` `46258877954` PASS vs `Foundation` `46258878016` FAIL (`141333722200` `RESTART_EXISTING_MFA_SESSION` expected `200`, `liveStatus: 500`, `apiListenerPresent: false`, distinct from Uniship scope)                                                                                                                                                                                   | 2026-11-29 | PASS   |
| Phase 2 read-only Mode B runtime & DB audit                  | Inspected host `desktop-linux` Mode B (`api`, `sync-worker`, `web`, `postgres` `healthy`; `21/21` migrations; `nexora_app`/`nexora_sync` role & column-grant separation + `14` restricted routines; homogeneous `SYNC_ENABLED=true`, `UNISHIP_LIVE_AUTHORIZED=true`, `MANUAL_ONLY`, blank reconciliation, scope parity `d2101808adba`; `sync_configs` `enabled=true`, `interval_minutes=60`, overdue `next_run_at=2026-11-28T15:46:33.968Z`; `0` active/`0` AUTO jobs; `2` visible parcels, `0` charges, `0` milestones; identified `sync-worker` PID `72` started `2026-11-28T14:32:39Z` before PR #69/#70 vs API PID `42001` restarted `2026-11-29T06:11:41Z`; HTTP `/api/health/ready` `200`, `/api/shipments` `401` unauthenticated) | 2026-11-29 | PASS   |
| Pinned local build, static, contract & workspace unit checks | On host Windows Node `v24.16.0` / pnpm `10.34.6`: `pnpm --filter @nexora/api... build`, `65/65` Uniship/Sync/Shipment targeted tests (`14` files), `pnpm --filter @nexora/api test` (`309/309`, `51` suites), `@nexora/shared` (`2/2`), `@nexora/database` (`6/6`), `@nexora/ui` (`37/37`), `pnpm test:lint` (`70/70`), `NODE_ENV=production API_INTERNAL_URL=http://api:4000 pnpm typecheck` (`10/10`), `pnpm build` (`4/4` tasks), `pnpm format:check`, `pnpm lint`, `pnpm contracts:check`, `pnpm docs:check`, `pnpm preflight:check`, `node scripts/boundaries.mjs`, and `git diff --check` all `PASS` (`0` production code changes)                                                                                                 | 2026-11-29 | PASS   |
| Host Windows POSIX script/Web lifecycle limits               | On Windows host: `pnpm --filter @nexora/web test` `395/407` (`12` `dev`/`start` signal/spawn failures), `node --test "scripts/**/*.test.mjs"` `274/295` (`21` OS/POSIX/CLI environment failures including `pnpm test:docs` `9/10` linked-worktree `EPERM` and `pnpm test:preflight` `22/24` `symlinkSync` `EPERM`); local `test:integration` and Docker smoke `NOT RUN` against owner Mode B DB/volumes — hosted Linux CI authoritative                                                                                                                                                                                                                                                                                                  | 2026-11-29 | FAIL   |
| Independent read-only code & governance review               | Independent `research` subagent audited `7491e61f..HEAD` + working tree against `.github/skills/implementation-code-review/SKILL.md`: `0 P1`, `0 P2` (initial P2-1 line 72 digest & P2-2 premature `PASS` wording fixed and re-verified on working tree), `2` non-blocking `P3` items; confirmed zero secrets/PII, zero unauthorized edits, and `format:check`/`docs:check`/`preflight:check`/`boundaries`/`git diff --check` PASS                                                                                                                                                                                                                                                                                                       | 2026-11-29 | PASS   |

| Hosted PR CI receipts (PR #71 HEAD `1eadd506`)               | `Preflight` run `46262172299` check `141344093588` PASS; `Foundation` run `46262172215`: `fast-static` PASS, `release-operations` PASS, `development-quality` FAIL (step `Development HMR and dependency drift smoke` — identical to post-merge `main` run `46258878016` same step same job, pre-existing unrelated to Uniship scope, `0` Uniship production files changed in PR #71), `docker-foundation` FAIL (fail-closed downstream gate of `development-quality`); `sequential-foundation` skipped; no Uniship-scope regression introduced | 2026-11-29 | FAIL (pre-existing) |
