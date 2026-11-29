# NEXORA-071 — Uniship Live Acceptance & Automatic Sync Activation

Status: COMPLETED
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
  [NEXORA-046](../active/NEXORA-046-production-https-acceptance.md) and CI optimizations out of scope.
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

| Field                    | Worker Loop & Scheduler Admission                                                                                                                                                                                                     | Controlled Uniship Scope & Activation Policy                                                                                                                           | Ingestion, Identity & Reconciliation Policy                                                                                                          | Shipment Service Fee Projection & Read APIs                                                                                                                | Owner Runtime Readiness & Staged Live Acceptance                                                                                          |
| :----------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------- |
| Component                | Existing `WorkerLoop` and `SyncRepository` admission/claim/completion pipeline                                                                                                                                                        | Existing `UnishipSyncRuntime`, `createUnishipRuntimePolicy`, and `readUnishipSyncConfig`                                                                               | Existing `UnishipShipmentProvider`, `UNISHIP_SCAN`, `ShipmentAdapter`/binding, and `decideShipmentReconciliation`                                    | Existing `GET /api/shipments` and `GET /api/shipments/:id` with `chargeSummary()`                                                                          | Existing Docker Mode B containers, PostgreSQL roles, and canonical `NEXORA-058` Stage 2–6 runbook                                         |
| Existing implementations | `apps/api/src/worker/sync-worker.module.ts`, `sync-job.repository.ts`, `sync-scheduling.queries.ts`, `sync-lease.queries.ts`, `sync-job-executor.service.ts`                                                                          | `uniship-sync.runtime.ts`, `uniship-runtime-policy.ts`, `uniship-sync.config.ts`, `uniship-runtime.queries.ts`, `uniship-http.client.ts`, `postgres-http-admission.ts` | `uniship-shipment.provider.ts`, `uniship-full-scan.ts`, `shipment-provider.persistence.ts`, `sync-scan-observation.ts`, `shipment-reconciliation.ts` | `shipment-read.port.ts`, `shipment.adapter.ts` (`chargeSummary`), `shipment.dto.ts`, `apps/api/openapi/openapi.json`, `packages/sdk/src/generated/api.ts`  | `compose.yml`, `compose.dev.yml`, private runtime `.env`, `docs/tasks/evidence/NEXORA-058/external-gates-and-runbook.md`                  |
| Domain owner             | Sync infrastructure/application                                                                                                                                                                                                       | Sync/Carrier controlled runtime boundary                                                                                                                               | Shipment domain & Sync observation binding                                                                                                           | Shipment read model & API contract                                                                                                                         | Operations / project owner + `NEXORA-058` runbook                                                                                         |
| Reuse alternatives       | Add custom timer, cron script, or second queue vs reuse single canonical `WorkerLoop` + SQL admission                                                                                                                                 | Relax `MANUAL_ONLY`, add global min-60 guard, or hardcode account IDs vs account-scoped JSON policy                                                                    | Modify `UNISHIP_SCAN` pageSize, patch SQL timestamps, or invent small-account thresholds vs reuse `FULL100` & `20/500/1000`                          | Mock JSON, direct DB query bypass, or add new fee endpoint vs existing authenticated read APIs                                                             | Create second runbook, restart runtime without permission, or run CI fixtures on owner DB vs read-only audit + strict checkpoints         |
| Selected approach        | Reuse existing single loop & repository with zero production changes                                                                                                                                                                  | Keep `MANUAL_ONLY`, `SYNC_ENABLED=true`, `UNISHIP_LIVE_AUTHORIZED=true`, blank reconciliation unchanged; enforce Uniship-only `>=60m` AUTO rule                        | Reuse existing ingestion, `uniship-parcel-v1` identity, `VALIDATED` scan contract, and `20/500/1000` policy unchanged                                | Verify existing `insurance`, `counting`, `woodPacking`, `bubbleWrap` contract technically and on owner runtime once authenticated read access is provided  | Inspect sanitized Mode B state read-only; stop cleanly at operational checkpoints requiring separate owner permission                     |
| Rationale                | Phase 1 inspection confirmed coalescing, one-active-lane index/query, completion-based `next_run_at`, and `admit` vs `execute` fencing already match contract                                                                         | Prevents accidental `AUTO` or cross-account dispatch while keeping `MANUAL` independent of `enabled`/`due` and protecting non-Uniship intervals                        | Preserves immutable source identity, non-destructive `sync_hidden_at` visibility, and owner-approved safety guards                                   | Reuses `ShipmentAmountSummary` with zero extra queries (`7` list / `6` detail) and zero Frontend edits                                                     | Separates process start times from unverified source revision, protects owner data/credentials, and avoids unverified PASS claims         |
| Risks                    | At the 2026-11-29 audit, `next_run_at` was overdue; future `AUTO` may be admitted once every activation/admission condition holds; runtime revision parity is unverified; refresh/recreation only if needed and separately authorized | Treating `MANUAL_ONLY` or `SYNC_ENABLED=true` as global `AUTO` permission; exposing raw policy secrets in reports                                                      | At the 2026-11-29 audit: `2` live parcels and `0` `shipment_milestones` in Mode B DB; synthetic fixtures cannot satisfy external live gates          | At the 2026-11-29 audit: `0` `shipment_charges` rows (`NONE` behavior observable, non-zero amounts rely on synthetic unit tests until naturally populated) | Treating host Mode B container readiness as granted live execution authorization                                                          |
| Verification             | Existing unit (`uniship-runtime-config`, `uniship-rate-admission`) & disposable PG suites (`sync-integration`, `uniship-runtime-integration`) + exact-source CI                                                                       | Existing `uniship-runtime-config.test.cjs` & signed `uniship-runtime-activation.cjs` + sanitized API/Worker process parity audit                                       | Existing `reconciliation.test.cjs`, `sync-observation-integration.test.cjs`, `uniship-shipment-integration.test.cjs` + read-only DB count audit      | `read.test.cjs`, `services-read.test.cjs`, `contracts.test.cjs`, `pnpm contracts:check` + live authenticated API checkpoint                                | Sanitized `docker`/DB inspection + `docs:check` / `preflight:check` / hosted CI (`Preflight`, `Foundation`, `Sync Targeted` if triggered) |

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
4. Execute local verification (the historical Windows execution used below-minimum Node24.16.0; compliant canonical verification remains separately required): (prerequisite API build, unit/fee/reconciliation/admission suites, static/lint/contracts/docs/preflight/boundaries checks), run independent read-only code/governance review, open PR bound to `NEXORA-071`, and observe hosted CI (`Preflight`, `Foundation`, and `Sync Targeted` if triggered).
5. Stop cleanly at operational checkpoints requiring separate explicit owner permission (authenticated API fee readback, possible homogeneous refresh if needed, single repeated Manual `FULL`, Stage 4 Reconciliation activation, Stage 5 `AUTOMATIC` scheduling).

## Review remediation plan — recorded before corrections (2026-11-29)

Bounded reporting/governance remediation within SIGNIFICANT v1; no material design
change or new snapshot. Reviewed/current source eac7d71f32637d2055bc5863b0a5064d4eb9806b,
base7491e61f1064325d741185fd16146bf4a96f9608, PR71 OPEN with four commits and five
documentation files; clean working tree, no overlapping open HMR/CI PR observed.

Reuse this mutable task ledger/evidence and existing PR description. Canonical
owners are TASK_WORKFLOW evidence/lifecycle and testing.md checkout provenance;
no validator, runbook, production, CI, ENV or dependency changes are needed.
Correct F01 formatting after all edits; F02 audit AC01–AC16 and separate audit
completion from owner-runtime acceptance; F03 canonicalize Result while retaining
historical source/run/date/outcomes; F04 separate observed failures from hypotheses;
F05 publish final receipts in PR description after CI; F06 preserve actual Windows
results with below-minimum Node limitation. Immutable v1, completed069/070 and
058 operational sequence remain unchanged. Only this task file is planned to change.

Verification-first: baseline format:check, raw v1 SHA and historical job logs;
then targeted Prettier, format:check, docs:check, preflight:check, test:docs,
test:preflight, lint, test:lint, contracts:check, boundaries and diff check on
Node24.19.0/pnpm10.34.6 where available. Independent read-only review; push same
branch; fresh ordinary Foundation and Preflight; Sync only if actually triggered.
Final receipts live in PR description, avoiding a self-referential CI commit loop.

Read-only restart investigation covers dev-smoke, runtime probe, watcher command,
health controller/Compose probe and Web proxy. Keep A–E as hypotheses until causal
evidence; propose a separate main-based hotfix plan only. No dev-smoke reproduction,
implementation hotfix, owner-runtime action, extra CI stress or warm rerun here.

## Phase 2 — Read-Only Owner Runtime Readiness (2026-11-29)

Context inspected: local Windows Docker context `desktop-linux` with existing Mode B
containers (`nexora-api-1`, `nexora-sync-worker-1`, `nexora-web-1`, `nexora-postgres-1`, all
`healthy`; reported read-only audit, no mutations recorded).
These are historical observations at that audit, not current Cloud runtime state;
no owner-runtime reinspection or mutation is performed by this remediation.

- **Runtime revision & process parity**:
  - `nexora-api-1`, `nexora-sync-worker-1`, and `nexora-web-1` run container image
    `nexora-dev:0.1.0` created `2026-11-28T14:18Z–14:32Z` (pre-PR #69/#70 root `js-yaml` lockfile
    addition); `nexora-postgres-1` runs `postgres:17.11-bookworm` (`started=2026-11-26T14:13:02Z`).
  - `/workspace/apps/api/dist/shipment/infrastructure/shipment.adapter.js` mtime is
    `2026-11-29T06:11:42.749Z` (`distHasFeeProj=true`, `distHasLiveGate=true`, `sdkHasFeeProj=true`).
  - `nexora-api-1` live child PID `42001` (`node dist/main.js`) restarted at
    `2026-11-29T06:11:41Z` (feature markers present in `dist`, not exact process revision proof), whereas `nexora-sync-worker-1`
    child PID `72` (`node apps/api/dist/worker/main.js`) has been running continuously since
    `2026-11-28T14:32:39Z` (prior to PR #69/#70) with active heartbeat (`943ms` age at probe).
  - Homogeneous runtime revision remains NOT VERIFIED. Different PIDs/start times,
    image age and compiled-file markers do not establish which exact source revision
    either process loaded. No stale-revision defect is confirmed by these observations.
    Refresh/recreation is proposed only if needed and separately authorized, retaining
    volumes, keys, credentials, MFA and manual-only/blank reconciliation settings.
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
    (overdue at that audit; not itself a defect. A future switch may admit `AUTO` as
    soon as all policy, schedule, runtime and admission conditions hold)**.
  - `sync_jobs`: `1` `MANUAL FULL SUCCEEDED` job (`3a63d4ff-0cfd-437b-b4b1-685c314dcba2`,
    `fetched=2`, `applied=2`, `rejected=0`, `scan_integrity_status=VALIDATED`, `scan_observed_count=2`,
    `reconciliation_status=SKIPPED`, `reconciliation_reason=POLICY_NOT_CONFIGURED`), `0` active
    jobs, `0` `AUTO` jobs.
  - `shipments`: `2` visible (`0` hidden); `shipment_milestones`: `0` rows; `shipment_charges`: `0` rows.
  - HTTP `GET http://127.0.0.1:3001/api/health/ready` returned `200` (`database: true, storage: true`);
    `GET http://127.0.0.1:3001/api/shipments` returned `401` (requires authenticated owner session).

## Acceptance Criteria Ledger

Checkboxes represent the entire original criterion, not a successful subactivity.
Operational state below refers to the recorded 2026-11-29 owner audit only.

- [x] `AC01`: Merged070 technical closure and transfer recorded by6452005, with
      completed069/070 and058 ownership links retained; no live criterion upgraded.
- [x] `AC02`: Phase1 read-only inspection, reuse audit and immutable v1 recorded;
      raw snapshot SHA verified during this remediation.
- [ ] `AC03`: Current owner runtime revision and configuration compatibility remains
      NOT VERIFIED. Read-only runtime/database audit completed; migration history,
      restricted roles and sanitized settings have evidence. Homogeneous runtime
      revision remains unverified. Refresh/recreation only if needed and separately
      authorized; PID/start-time differences alone do not prove stale source.
- [ ] `AC04`: Authenticated Backend Fee API list/detail readback NOT RUN / NOT VERIFIED.
      Historical unauthenticated401 and zero charge rows do not satisfy this criterion.
- [ ] `AC05`: Exactly one separately authorized repeated Manual FULL NOT RUN.
- [ ] `AC06`: Real repeated-FULL canonical identity/idempotency acceptance NOT VERIFIED;
      synthetic coverage does not replace the authorized repeated live observation.
- [ ] `AC07`: External cross-page (>100), source completeness and omission semantics
      NOT VERIFIED; the audit observed only two parcels on one page.
- [ ] `AC08`: Mandatory three-parcel real warehouse milestone comparison NOT VERIFIED;
      audit observed zero milestone rows. Keep UTC+7→UTC→Asia/Ho_Chi_Minh policy unchanged.
- [ ] `AC09`: Stage4 Reconciliation20/500/1000 activation NOT RUN / BLOCKED by prior
      external gates and separate operational authorization; audit policy was blank/OFF.
- [ ] `AC10`: Qualified FULL trusted reconciliation baseline NOT RUN / BLOCKED;
      historical SKIPPED/POLICY_NOT_CONFIGURED cannot establish it.
- [ ] `AC11`: Stage5 AUTOMATIC activation NOT RUN / BLOCKED; retain MANUAL_ONLY until
      all prior gates and separate authorization are satisfied.
- [ ] `AC12`: First natural AUTO and completion-based next_run_at acceptance NOT RUN;
      overdue schedule observed historically is not authorization or a bug.
- [ ] `AC13`: Full stop/fencing acceptance remains incomplete. Synthetic technical
      coverage includes sync-integration F4 late-result fencing and uniship-runtime
      shutdown/abort/drain suites (PR70 sourceab1a3be, signed Sync46255429523,
      job141322841166 PASS; prior receipts remain in completed070). Live owner stop
      drill NOT RUN; no unauthorized drill is required or performed here.
- [ ] `AC14`: Canonical technical verification and exact-source Foundation pending
      for the remediation source. Historical local/hosted results are below; eac7d71
      Foundation46263897366 FAIL is not final-source PASS. Final result will be recorded
      in PR71 description after CI, without another receipt-only source commit.
- [x] `AC15`: Remediation independent read-only review and documentation checks
      completed as recorded below; older pre-eac7d71 review stays historical.
      This does not certify AC03 or external/live readiness, or satisfy AC14.
- [x] `AC16`: Recorded prior work was read-only; this remediation performs only repo
      documentation/governance, read-only code/CI diagnosis and authorized verification.
      No provider call, owner runtime/ENV/credential/data mutation, backup/restore,
      reconciliation/AUTO activation or merge is performed by this remediation.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

- Close `NEXORA-070` into `docs/tasks/completed/` with PR #70 merge/CI provenance and relative
  link fixes (`NEXORA-069`, `NEXORA-058` runbook), retaining PR #70's two out-of-scope CI P3
  backlog observations.
- Record `NEXORA-071` mandatory Phase 1 reuse audit, immutable design snapshot (`v1`), Phase 2
  sanitized Mode B read-only runtime readiness findings, technical verification receipts, and
  gated operational checkpoints for `AC03`–`AC13` (zero production source or operational runbook
  rule changes).
- Correct acceptance/evidence/toolchain reporting for F01–F06 and retain a read-only
  restart-recovery investigation/proposed separate hotfix plan. No material design change.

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

| Claim                                                                      | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Date       | Result |
| :------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------- | :----- |
| Baseline verification and NEXORA-070 closure                               | Closed `NEXORA-070` in Commit `6452005` (`git mv` to `completed/`), recorded PR #70 merge (`7491e61f1064325d741185fd16146bf4a96f9608`, `ab1a3be8b245fa2569be9d0a217aa99a79c55b61`, PR CI `46255429510`, `46255429523`, `46255429487`, `46255429480`), updated links (`NEXORA-069`, `NEXORA-058` runbook), and recorded post-merge `main` `Preflight` `46258877954` PASS vs `Foundation` `46258878016` FAIL (`141333722200` `RESTART_EXISTING_MFA_SESSION` expected `200`, `liveStatus: 500`, `apiListenerPresent: false`, distinct from Uniship scope)                                                                                                                                                                                   | 2026-11-29 | PASS   |
| Phase 2 read-only Mode B runtime & DB audit                                | Inspected host `desktop-linux` Mode B (`api`, `sync-worker`, `web`, `postgres` `healthy`; `21/21` migrations; `nexora_app`/`nexora_sync` role & column-grant separation + `14` restricted routines; homogeneous `SYNC_ENABLED=true`, `UNISHIP_LIVE_AUTHORIZED=true`, `MANUAL_ONLY`, blank reconciliation, scope parity `d2101808adba`; `sync_configs` `enabled=true`, `interval_minutes=60`, overdue `next_run_at=2026-11-28T15:46:33.968Z`; `0` active/`0` AUTO jobs; `2` visible parcels, `0` charges, `0` milestones; identified `sync-worker` PID `72` started `2026-11-28T14:32:39Z` before PR #69/#70 vs API PID `42001` restarted `2026-11-29T06:11:41Z`; HTTP `/api/health/ready` `200`, `/api/shipments` `401` unauthenticated) | 2026-11-29 | PASS   |
| Historical Windows successful individual build/static/contract/unit checks | On host Windows Node `v24.16.0` / pnpm `10.34.6`: `pnpm --filter @nexora/api... build`, `65/65` Uniship/Sync/Shipment targeted tests (`14` files), `pnpm --filter @nexora/api test` (`309/309`, `51` suites), `@nexora/shared` (`2/2`), `@nexora/database` (`6/6`), `@nexora/ui` (`37/37`), `pnpm test:lint` (`70/70`), `NODE_ENV=production API_INTERNAL_URL=http://api:4000 pnpm typecheck` (`10/10`), `pnpm build` (`4/4` tasks), `pnpm format:check`, `pnpm lint`, `pnpm contracts:check`, `pnpm docs:check`, `pnpm preflight:check`, `node scripts/boundaries.mjs`, and `git diff --check` all `PASS` (`0` production code changes)                                                                                                 | 2026-11-29 | PASS   |
| Historical Windows failed script/Web lifecycle checks                      | On Windows host: `pnpm --filter @nexora/web test` `395/407` (`12` observed `dev`/`start` signal/spawn failures; individual causes not established), `node --test "scripts/**/*.test.mjs"` `274/295` (`21` reported environment/POSIX failures, not individually causally classified, including `pnpm test:docs` `9/10` linked-worktree `EPERM` and `pnpm test:preflight` `22/24` `symlinkSync` `EPERM`); local `test:integration` and Docker smoke NOT RUN; no disposable runtime execution was established, and owner Mode B DB/volumes must not be used for destructive fixtures; canonical Linux verification required                                                                                                                | 2026-11-29 | FAIL   |
| Historical pre-eac7d71 independent read-only review                        | Independent `research` subagent audited `7491e61f..HEAD` + working tree against `.github/skills/implementation-code-review/SKILL.md`: `0 P1`, `0 P2` (initial P2-1 line 72 digest & P2-2 premature `PASS` wording fixed and re-verified on working tree), `2` non-blocking `P3` items; confirmed zero secrets/PII, zero unauthorized edits, and `format:check`/`docs:check`/`preflight:check`/`boundaries`/`git diff --check` PASS                                                                                                                                                                                                                                                                                                       | 2026-11-29 | PASS   |
| Hosted PR CI receipts (PR #71 HEAD `1eadd506`)                             | `Preflight` run `46262172299` check `141344093588` PASS; `Foundation` run `46262172215`: `fast-static` PASS, `release-operations` PASS, `development-quality` FAIL (step `Development HMR and dependency drift smoke` — RESTART_RECOVERY API unhealthy, different diagnostics from main46258878016; shared root cause not established; PR71 changes documentation only), `docker-foundation` FAIL (fail-closed downstream gate of `development-quality`); `sequential-foundation` skipped; this row is historical and does not establish final-source mandatory verification                                                                                                                                                             | 2026-11-29 | FAIL   |

## Historical verification qualifications — review correction

Historical Windows verification used Node.js24.16.0 and pnpm10.34.6; Node was below
repository minimum>=24.19.0<25 and was not canonical pinned verification. Individual
successful commands in the PASS row remain successful as observed; Web395/407,
scripts274/295, docs9/10 and preflight22/24 remain failures. These are observed
Windows/POSIX compatibility failures, not proof that every failure is OS-only.
Original command outcomes/date/source references are retained; missing original
per-command timestamps are not invented. Historical review preceded eac7d71 and
cannot certify this remediation diff.

The historical Foundation1eadd506 row's Result was corrected from FAIL (pre-existing)
to canonical FAIL; its qualifier moved into the Evidence cell and its unsupported
identical-cause/no-regression claims are superseded by actual diagnostics below.
No historical failure is converted to PASS or removed; completed069/070 and immutable
v1 are untouched. Potential validator coverage gap: Preflight passed an invalid
Result qualifier; validator changes are explicitly outside this PR.

## Restart recovery — read-only evidence and proposed separate hotfix

| Claim                                | Evidence                                                                                                                                                                                                                                                                                                                                   | Date       | Result |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- | ------ |
| Main7491e61f Foundation              | Run46258878016 attempt1/job141333722200: RESTART_RECOVERY; DEV_MFA_HTTP_FAILED, RESTART_EXISTING_MFA_SESSION expected200/actual500, ASSERTION_FAILED. Diagnostic12:02:18.485Z: API running/healthy, apiListenerPresent=false, liveStatus=500, readyStatus=500; databaseReady/storageReady=null                                             | 2026-11-29 | FAIL   |
| Prior PR71 source1eadd506 Foundation | Run46262172215 attempt1/job141344093904, actual merge02c82d20df14a23126e8e5d13b31e9a33e1e8b33: API unhealthy at12:38:48.716Z, DEV_SMOKE_FAILED; diagnostic12:38:49.096Z phaseRESTART_RECOVERY, listener=false, live/ready200, database/storage=true. Failure precedes restart-marker verification/probe/MFA assertion; different from main | 2026-11-29 | FAIL   |
| Reviewed eac7d71 Foundation          | Run46263897366 attempt1, mergec575f2a83e40a7ad5000a28e10125dc7a0e72a75: fast-static141349439494 and development141349439168 fail format:check on this task file; HMR not executed after earlier mandatory failure                                                                                                                          | 2026-11-29 | FAIL   |

The post-merge main and previous PR source both failed during Development restart
recovery with different diagnostics. Shared root cause is NOT established. PR71 has
only documentation changes and no Uniship production source edits; that fact is not
proof of no regression. eac7d71 additionally introduced a documentation formatting
regression. Mandatory final-source Foundation remains pending at this checkpoint.

Source inspection on eac7d71 (production tree equals main7491e61f):

- scripts/dev-smoke.sh:104–134 verifies existing prerequisites, captures container
  IDs/StartedAt, restarts API, waits Compose health, checks API-only restart markers,
  probes API/Worker ENV, then independently asserts authenticated MFA session.
  Restart markers verify container identity/StartedAt, not child-process generation.
- compose.yml:148–159 healthcheck samples API loopback /api/health/ready every5s,
  timeout8s, retries20. It does not establish permanent future listener stability.
- scripts/dev-runtime-environment-probe.mjs:96–203 already requires matching API
  process socket ownership before and after reading ENV; wait wrapper:340–399 retries
  only transient discovery gaps for15s. It does NOT merely check PID/ENV, but neither
  proves continuous post-return availability or authenticated-session readiness.
- apps/api/package.json:8 runs tsc --watch and node --watch concurrently; compose.dev.yml
  api also runs shared/database dev tasks on shared dist volumes. This supports a
  watcher-generation race hypothesis, not a confirmed restart cause.
- scripts/dev-smoke.sh:41–46 samples Compose state, listener, then Web live/ready
  sequentially during cleanup. They are not an atomic snapshot and lack a common
  process-generation timestamp. Listener=false plus later200 is not a contradiction.
- apps/api/src/health/application/health.service.ts:15–24 checks database/storage;
  health controller returns200/503. apps/web/next.config.ts:29–35 rewrites /api to API.
  Web-proxy status is distinct from direct listener and authenticated session results.

Hypotheses A–E remain open: health/readiness transition race; TypeScript/Node watcher
restart; a post-probe serving gap (not missing listener validation); sequential
observation timing; runner resource/cache effects. Available sanitized logs do not
contain correlated compiler emission/exit/restart generation and HTTP timestamps
needed to choose among them. No causal defect fix is authorized or performed here.

Proposed separate hotfix plan (not a new task/branch/PR or implementation): first
confirm owner-authorized implementation scope and an unused task ID, branch from
current main, record scoped reuse/design. Reuse existing readiness/probe/diagnostic
helpers; if needed add bounded generation/monotonic-time/build-watch/health transition
observations without raw ENV/logs/cookies. Reproduce only on owned disposable Linux
with pinned toolchain and prerequisites. Classify A–E from correlated observations;
fix only a demonstrated boundary/lifecycle defect with relevant existing-suite
regression tests. Keep original deadline, MFA assertions, dependency isolation,
fail-closed gate and canonical dev-smoke/full Foundation; independent review and
separate PR, no merge. After three unresolved attempts stop and re-plan. No sleep,
assertion retry, timeout increase, topology/cache change or stress campaign.

No local dev-smoke reproduction: Cloud has about58MiB free and no application/tooling
images; existing owner runtime must not be reused. No overlapping hotfix PR was open
at initial inspection. Hotfix readiness is diagnosis/proposal only, not implementation
or merge readiness. A green later CI sample would not prove a causal fix.

## Remediation verification checkpoint — before final-source hosted CI

Environment: disposable Cloud Linux, scoped PATH selects Node24.19.0 and
pnpm10.34.6 (verified command output). Default shell initially resolved Node24.22.1
and pnpm11.25.0; no global toolchain changed. Existing dependencies were reused;
no manifest/lockfile change or new dependency install. Local genuine integration,
root build/typecheck and dev-smoke NOT RUN: about58MiB available, only PostgreSQL17.11
image, no active containers/application/tooling images. No owner environment used.

| Claim                                          | Evidence                                                                                                                                                                                                                                                                                           | Date       | Result |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Formatting regression RED                      | Reviewed sourceeac7d71 run46263897366 jobs141349439494/141349439168 fail this task's format:check; local pre-correction format check also exit1, /tmp/nexora071-format-red.log                                                                                                                     | 2026-11-29 | FAIL   |
| Corrected local static/governance verification | Node24.19.0/pnpm10.34.6: targeted prettier write, format:check, docs:check, preflight:check, lint, contracts:check, node scripts/boundaries.mjs and git diff --check PASS; command logs /tmp/nexora071-\*                                                                                          | 2026-11-29 | PASS   |
| Documentation/preflight/lint regression suites | pnpm test:docs10/10, test:preflight24/24, test:lint70/70 PASS; no tests changed                                                                                                                                                                                                                    | 2026-11-29 | PASS   |
| Independent remediation review                 | delivery_review read-only diff against eac7d71: no concrete P1/P2/P3; independently recomputed v1 SHA eea719e1ab914044f280b0128c5b65c9f7b931132106647792b2dbb2bcbc92e5. Reviewer did not execute tests or certify original CI logs/updated PR body; those are independently checked by implementer | 2026-11-29 | PASS   |

AC14 remains pending for a fresh complete final-source Foundation. Preflight or
partial lanes cannot satisfy it, even if failure also occurred on main. Final
HEAD/base/actual merge/run/job/attempt/outcomes and AC14 post-CI disposition will
be published in PR71 description without an additional receipt-only commit.
No operational gate is satisfied by documentation remediation or a passing CI sample.

## Closure under Task workflow1.7 — NEXORA-072

Merged PR71 at2026-11-29T13:30:43Z as6dbe5364b3ceee967c4701801c2464fcf1c28655;
source5a5b458d96110547c21573c9c40afc9770081a8b. Closed audit/governance/technical
remediation deliverable, retaining historical ledger checkpoints, FAIL outcomes and
immutable v1. Mandatory technical verification was completed after its documentation
checkpoint and is recorded below; no restart root-cause fix is claimed.

Unexecuted owner-runtime compatibility, fee API readback, repeated authorized FULL,
identity/idempotency, external source/cross-page/omission, three-parcel warehouse,
stop/fencing drill, qualified trusted baseline and Stage4/5 activation move to named
[NEXORA-073](../active/NEXORA-073-uniship-live-acceptance-follow-up.md), PLANNED.
These criteria are transferred, not PASS. Original test-account scope, MANUAL_ONLY,
blank reconciliation, interval60,20/500/1000 and separate operational authorization
remain unchanged. Sole runbook remains058. No operational action is performed.

| Claim                               | Evidence                                                                                                                                                                                                                                                                                                                                                                                              | Date       | Result |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Merged technical remediation closed | PR71 merge6dbe536 at13:30:43Z; source5a5b458; Preflight46265700581/job141355056429 and Foundation46265700632 attempt1 PASS on actual mergeee105d4d97dc34cb83680bdd3ab67cd259602fd4. Jobs141355056840/141355056949/141355056644/141358992430 PASS, sequential skipped; Sync not triggered by docs. Restart/HMR passed as a sample, not causal fix. Local Git verified merged tree equals tested source | 2026-11-29 | PASS   |
