# NEXORA-073 — Uniship Live Acceptance, Reconciliation & Automatic Sync Readiness v2

Task ID: NEXORA-073
Plan revision: rev-2026-12-01-live-acceptance-v2
Reviewed baseline: ae006dfbe559de1a6d6c11b0b7e087a71d310607
Classification: SIGNIFICANT
Documentation Impact: REQUIRED

## 1. Scope & Authorization Boundary

This revision records the pre-execution reuse audit, architectural boundaries, and verification plan for `NEXORA-073` on `main` (`ae006dfbe559de1a6d6c11b0b7e087a71d310607`, post-`NEXORA-074`/`NEXORA-075` closure).

- **Capability status**: `IMPLEMENTED` — existing Sync Worker, controlled Uniship runtime policy, `UNISHIP_SCAN` (`FULL100`), `uniship-normalizer.ts`, `shipment.adapter.ts` (`chargeSummary`), `decideShipmentReconciliation`, and `NEXORA-058` Stage 0–6 runbook are already implemented.
- **No new engine or UI**: No new Sync Engine, scheduler, queue, UI screen, threshold formula, or Prisma migration is planned. Production code is modified only if a confirmed defect is observed with deterministic RED/GREEN regression coverage.
- **Operational authorization boundary**: Task implementation authorization does **not** authorize live Uniship provider requests, account reconnection, container restarts/rebuilds, private `.env` edits, Manual `FULL` triggers, Stage 4 Reconciliation activation, Stage 5 `AUTOMATIC` scheduling, or Stage 6 stop drills. Each operational action requires separate explicit owner authorization and adheres to existing gates (`test account only`, `MANUAL_ONLY` until Stage 5, `interval=60`, blank reconciliation until Stage 4, approved thresholds `20/500/1000`, no primary account, no backup/restore/export/clone).

## 2. Mandatory Eight-Field Reuse Audit

| Component         | Existing implementations                                                                                                | Domain owner         | Reuse alternatives                              | Selected approach                                                      | Rationale                                                                                      | Risks                                                            | Verification                                                 |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------- | -------------------- | ----------------------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------ |
| Runtime readiness | Existing Compose (`compose.yml`, `compose.dev.yml`), `scripts/dev-api.mjs`, `scripts/dev-runtime-environment-probe.mjs` | Operations / Runtime | Rebuild immediately or audit read-only first    | Read-only audit first                                                  | Preserves owner state and distinguishes Git HEAD, dist, image, and child PIDs after NEXORA-075 | Mixed revision across API and Worker containers                  | Sanitized runtime identity, role, and config parity evidence |
| Manual admission  | `SyncController.admit`, `SyncService.admit`, `SyncPort.admit`, `POST /api/carrier-connections/:id/sync-jobs`            | Sync                 | Custom CLI/SQL insert or existing API           | Existing authenticated endpoint                                        | Preserves owner authorization, `OriginGuard`, and `MANUAL` trigger fencing                     | Duplicate active-lane jobs                                       | Job admission & lifecycle readback                           |
| FULL scan         | `UNISHIP_SCAN` (`uniship-full-scan.ts`), `UnishipShipmentProvider.fetch`, `sync-scan-observation.ts`                    | Sync / Shipment      | New pagination or reuse `FULL100`               | Reuse `FULL100` (`IsEcommerce=1`, `pageSize=100`, `uniship-parcel-v1`) | Canonical completeness and scope fingerprint consistency                                       | Untrusted scan or provider total drift                           | Actual page, count, and scan integrity evidence              |
| Fee readback      | `ShipmentAdapter` (`chargeSummary()`), `GET /api/shipments`, `GET /api/shipments/:id`, `@nexora/sdk`                    | Shipment             | New fee endpoint or existing read API           | Existing authenticated read APIs                                       | Avoids duplicate projections; preserves `NONE`/`SINGLE`/`MULTIPLE` and tri-state service flags | Zero vs null ambiguity; absent live charge rows                  | Authenticated list/detail readback + unit/contract tests     |
| Mapping           | `uniship-normalizer.ts` (`parseUnishipLocalTimestamp`, `sourceDecimal`, milestone/charge patches)                       | Shipment integration | SQL timestamp patch or provider pipeline        | Existing normalizer & persistence pipeline                             | Preserves canonical ownership and UTC+7 → UTC → `Asia/Ho_Chi_Minh` semantics                   | 7h timezone drift or decimal precision drift                     | Real 3-parcel warehouse milestone comparison                 |
| Reconciliation    | `decideShipmentReconciliation` (`shipment-reconciliation.ts`), `shipment-reconciliation.queries.ts`                     | Shipment             | New algorithm or current policy (`20/500/1000`) | Existing policy & Stage 4 gating                                       | Preserves owner-approved thresholds and `currentlyVisible` / `baseline.observed` denominators  | Premature hide/restore if Stage 3/external gates open            | Qualified `FULL` baseline + synthetic v3 suites              |
| AUTO scheduling   | `WorkerLoop` (`sync-worker.module.ts`), `SyncJobRepository`, `createUnishipRuntimePolicy`                               | Sync                 | Separate cron/queue or reuse                    | Existing scheduler (`>=60m`, `clock_timestamp()`)                      | Single execution authority, completion-based `next_run_at`, no overlap                         | Overdue `next_run_at` firing immediately upon `AUTOMATIC` switch | Natural `AUTO` execution observation after Stage 5 auth      |
| Operational stop  | `NEXORA-058` Stage 6 controls, epoch/credential fences, `WorkerLoop` shutdown                                           | Operations / Sync    | Custom SQL kill or canonical controls           | Existing Stage 6 controls                                              | Preserves lease/epoch fencing and non-destructive error history                                | Stale job revival or stale staging replay                        | Authorized stop drill or disposable failure regressions      |

## 3. Domain Boundaries, Invariants & Public Contract Impact

- **Tactical DDD & Layering**: Domain/application/presentation remain Prisma-free; only API infrastructure imports `@nexora/database`. `apps/web` remains isolated from `apps/api` and `@nexora/database`.
- **Shipment & Sync Invariants**:
  - `uniship-parcel-v1` immutable source identity; Nexora-owned fields (customer assignment, assignee, internal notes) preserved across resyncs.
  - `chargeSummary` returns `NONE`/`SINGLE`/`MULTIPLE` without summing `MULTIPLE`; `0` is distinct from `null`/absent; service tri-state (`insurance`, `counting`, `fragileGoods`, `foam`) is independent of `chargeSummary`.
  - `parseUnishipLocalTimestamp` converts Vietnam UTC+7 wall time to UTC; `ORIGIN_DISPATCH_CONFLICT` suppresses conflicted export milestone emission.
  - `createUnishipRuntimePolicy` enforces exact account scope (`ownerUserId`, `externalAccountId`, `loginIdentifier`, optional `connectionId`) and restricts `AUTO` to `AUTOMATIC` mode with `intervalMinutes >= 60` without imposing a global 60-minute limit on other providers.
- **Public Contract Impact**: None (`0` API, DTO, OpenAPI, SDK, UI, or Prisma schema changes planned).

## 4. Risks & Verification Strategy

- **Risks**:
  - Owner host runtime may have stale container images or mixed API/Worker processes predating `ae006dfbe` (`NEXORA-074`/`NEXORA-075`).
  - Test account may still have insufficient live parcels (`<101` for cross-page), `0` `shipment_charges`, or `<3` parcels with warehouse milestones, blocking live `AC04`–`AC13` until natural data or separate owner action exists.
  - Host Windows environment runs Node `v24.16.0` (below pinned `>=24.19.0 <25`) and has known POSIX/symlink test limits; hosted Linux CI (`Preflight`, `Foundation`) is authoritative for full POSIX/Docker verification.
- **Verification Strategy**:
  1. Read-only Mode B runtime/DB inspection (allowlisted metadata only, zero secrets/PII).
  2. Pinned static, contract, boundary, docs, preflight, and targeted Uniship/Sync/Shipment/Runtime unit & integration tests on disposable fixtures.
  3. Independent read-only review against `.github/skills/implementation-code-review/SKILL.md`.
  4. PR delivery with exact-source hosted `Preflight` and `Foundation` CI, keeping all unexecuted live criteria truthfully `NOT VERIFIED` / `BLOCKED`.
