# NEXORA-073 — Verification & Runtime Readiness Evidence

Date: 2026-12-01 (Asia/Ho_Chi_Minh).
Branch: `feat/uniship-live-acceptance`
Base `main`: `ae006dfbe559de1a6d6c11b0b7e087a71d310607`
Design Revision: `rev-2026-12-01-real-response-replay-v3`
Design Snapshot: [`NEXORA-073-rev-2026-12-01-real-response-replay-v3.md`](../../design-reviews/NEXORA-073-rev-2026-12-01-real-response-replay-v3.md) (`4867681a1b0fe247a1efaaf0e7d10036b8529d4455e659b3ae2f9b7b101b1b44`)

## 1. Phase B Closure Receipts (Commit `d06c862`)

- **NEXORA-074** (`docs/tasks/completed/NEXORA-074-shared-list-ui-standardization.md`): PR #73 (`798694c6a49769e35e74a45f03d82a8d237db5b6`, synthetic merge `143c2c95d12fdbb236419fd82c5bfb675ad5e0a3`, actual merge `ae006dfbe559de1a6d6c11b0b7e087a71d310607`), Foundation `46594587168`, Preflight `46594587228` PASS. Status: `COMPLETED` / `VERIFIED`.
- **NEXORA-075** (`docs/tasks/completed/NEXORA-075-development-runtime-recovery.md`): PR #74 (`d1c1be937779cb49724f95ec9e6962435f1b04de`, actual merge `ba2e8679119d18c0c198a4101be089b598320b98`), Foundation `46555699614`, post-merge Foundation `46592105007`, Preflight `46592104927` PASS. Status: `COMPLETED` / `VERIFIED`. Historical MFA/Origin HTTP 500 attribution remains `UNCONFIRMED`; F01/F02 tracked in `docs/operations/testing.md`.

## 2. Phase E Read-Only Mode B Runtime Audit (2026-12-01)

All checks executed read-only without printing secrets, modifying ENV, restarting containers, or touching owner data/volumes.

| Component                         | Expected (for `ae006df`)                                                                | Actual Observed                                                                                                                                                                                                                                                                      | Result                                                                                                               |
| --------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| Docker image (`nexora-dev:0.1.0`) | Built from current `ae006df` source                                                     | `sha256:13c72e514cb6...` created `2026-11-28T14:13:32Z` (predates PR #73/#74)                                                                                                                                                                                                        | FAIL (stale)                                                                                                         |
| `nexora-api-1` process            | Coordinated `dev-api.mjs` (NEXORA-075)                                                  | `turbo` PID `38` started `2026-11-28`, child `42001` restarted `2026-11-29`                                                                                                                                                                                                          | FAIL (stale)                                                                                                         |
| `nexora-sync-worker-1` process    | Refreshed container aligned to `ae006df`                                                | PID `72` started `2026-11-28T14:32:14Z`                                                                                                                                                                                                                                              | FAIL (stale)                                                                                                         |
| `nexora-web-1` container          | Refreshed container aligned to `ae006df`                                                | Started `2026-11-28T14:18:08Z`                                                                                                                                                                                                                                                       | FAIL (stale)                                                                                                         |
| `nexora-postgres-1` migrations    | `21/21` applied                                                                         | `21` applied (`20261127000000_carrier_credential_purposes`)                                                                                                                                                                                                                          | PASS                                                                                                                 |
| DB roles & grants                 | `nexora_app`/`nexora_sync` non-super/no-bypassrls; Worker has no Identity/secret access | `nexora_app`/`nexora_sync` `f/f`; `23` private routines; `nexora_sync` `0` grants on `user_mfa`, `sessions`, `carrier_connection_secrets`                                                                                                                                            | PASS                                                                                                                 |
| Effective runtime config parity   | Identical API & Worker Uniship/Sync settings; Worker `hasIdentityKeyring=false`         | Both Node `v24.19.0`, `LOCAL`, `SYNC_ENABLED=true`, `UNISHIP_LIVE_AUTHORIZED=true`, `https://kh.uniship.vn`, `reconBlank=true`, `MANUAL_ONLY` (`4dc98f7849b7`), `lease=60`, `poll=1000`, `attempts=5`, `retention=null`, `hasCarrierKeyring=true`; Worker `hasIdentityKeyring=false` | PASS                                                                                                                 |
| Carrier connection & Sync state   | `CONNECTED` Uniship; `0` active/`0` AUTO jobs; `MANUAL_ONLY`                            | `1` `uniship CONNECTED`; `1` `SUCCEEDED MANUAL FULL`, `0` active, `0` AUTO; `sync_configs` `enabled=t`, `interval_minutes=60`, `next_run_at=2026-11-28T15:46:33.968Z` (**overdue**)                                                                                                  | PASS (note overdue `next_run_at`)                                                                                    |
| Live Shipment / Child counts      | Live data readiness for `AC04`, `AC07`, `AC09`                                          | `2` visible shipments (`0` hidden), `0` `shipment_charges`, `0` `shipment_milestones`                                                                                                                                                                                                | PASS (readback); insufficient live data for `AC04` non-zero fees, `AC07` >100 cross-page, `AC09` 3-parcel milestones |
| HTTP readiness & auth gate        | `/api/health/ready` `200`; `/api/shipments` `401` unauthenticated                       | `healthReady=200`, `shipmentsUnauth=401`                                                                                                                                                                                                                                             | PASS                                                                                                                 |

## 3. Phase N Technical Verification Receipts

Host environment: Windows Node `v24.16.0` (below pinned `>=24.19.0 <25`), pnpm `10.34.6`. Hosted Linux CI (`Preflight` + `Foundation`) is authoritative for pinned Node `24.19.0`, POSIX lifecycle, and Docker smoke.

- `pnpm --filter @nexora/api... build`: **PASS**
- Targeted Uniship/Sync/Shipment tests (`16` files): **76/76 PASS**
- `pnpm --filter @nexora/api test`: **309/309 PASS** (`51` suites)
- `pnpm --filter @nexora/shared test`: **2/2 PASS** (`1` suite)
- `pnpm --filter @nexora/database test`: **6/6 PASS** (`2` suites)
- `pnpm --filter @nexora/ui test`: **43/43 PASS** (`6` suites)
- `pnpm lint` (`boundaries.mjs && eslint .`), `pnpm test:lint` (**70/70 PASS**), `pnpm contracts:check` (`Contracts reproducible PASS`), `node scripts/boundaries.mjs`, `NODE_ENV=production API_INTERNAL_URL=http://api:4000 pnpm typecheck` (**10/10 PASS**), `pnpm format:check`, `pnpm docs:check`, `pnpm preflight:check`, `git diff --check`: **PASS**
- `node --test scripts/dev-api.test.mjs scripts/runtime-environment.test.mjs`: **1/5 PASS, 3 SKIP, 1 FAIL** (Windows host POSIX/Turbo dry-run limitation; hosted Linux CI authoritative)
- `test:integration` and local Docker smoke: **NOT RUN** against owner Mode B DB/volumes.

## 4. Gated Operational Checkpoints Pending Separate Owner Authorization

1. **Stage 0 Homogeneous Container Refresh (`AC03`)**: Rebuild/recreate `api`, `sync-worker`, and `web` on `ae006df`+ (`docker compose -f compose.yml -f compose.dev.yml up --build -d --no-deps api sync-worker web`, preserving volumes/credentials/MFA).
2. **Authenticated Fee Readback (`AC04`)**: Provide authenticated owner session to inspect `GET /api/shipments` and `GET /api/shipments/:id` (note: current DB has `0` `shipment_charges` rows, so only `NONE` is observable until naturally populated).
3. **Repeated Manual `FULL` (`AC05`–`AC06`)**: Separate owner authorization for 1 repeated `POST /api/carrier-connections/:id/sync-jobs` (`syncType: "SHIPMENT"`).
4. **External Source & 3-Parcel Milestones (`AC07`–`AC09`)**: Requires >100 parcels on test account for live cross-page (`AC07`), natural omission observations (`AC08`), and 3 real parcels with warehouse milestones (`AC09`).
5. **Stage 4 Reconciliation (`AC10`–`AC11`)**: Blocked until `AC03`–`AC09` pass and owner separately authorizes `UNISHIP_RECONCILIATION_POLICY_JSON={"maxNewlyMissing":20,"maxMissingRatioBps":500,"maxObservedDropRatioBps":1000}` + qualified `FULL`.
6. **Stage 5 `AUTOMATIC` 60m (`AC12`–`AC13`)**: Blocked until Stage 4 passes and owner separately authorizes `mode: "AUTOMATIC"` (note: `next_run_at` is overdue and will admit `AUTO` immediately upon switch).
7. **Stage 6 Stop/Fencing (`AC14`)**: Disposable unit/integration coverage verified (`76/76`); live operational stop drill requires separate authorization.

## 5. Executed AC03 Homogeneous Mode B Rollout & Post-Rollout Verification (2026-12-01)

Following explicit owner authorization for `AC03` (API, Web, Sync Worker, Development image, frozen dependency initialization, migration/role verification, preserving all `18` named volumes and PostgreSQL data without backup/restore/reset or provider calls):

- **Exact Rollout Commands**:
  1. `docker compose -f compose.yml -f compose.dev.yml stop api sync-worker web` (clean drain; `nexora-postgres-1` left running untouched since `2026-11-26T14:13:02Z`)
  2. `docker compose -f compose.yml -f compose.dev.yml build dependencies` (built `nexora-dev:0.1.0` `sha256:8142b9ed36d502f285f509c3c790a163190d42162a357b54ae1a4e9c6f164821` at `2026-12-01T12:54:18Z`)
  3. `docker compose -f compose.yml -f compose.dev.yml up -d --wait api sync-worker web` (canonical graph: `init` -> `dependencies` frozen install & `@nexora/api... build` -> `migrate` -> `db-runtime` -> `api`, `sync-worker`, `web` healthy)
- **Post-Rollout Verification (`AC03 PASS`)**:
  - Image & Containers: `nexora-api-1`, `nexora-sync-worker-1`, `nexora-web-1` all run `sha256:8142b9ed36d5...` (`started=2026-12-01T12:57:39Z`/`12:58:28Z`); `nexora-postgres-1` untouched (`started=2026-11-26T14:13:02Z`).
  - Dependency Parity: Host `pnpm-lock.yaml` and container `/workspace/node_modules/.pnpm/lock.yaml` both match SHA-256 prefix `d0d9a26d45926139` (updated from stale `c3e65614b9653d5a`).
  - API & Worker Generation: `nexora-api-1` runs `node ../../scripts/dev-api.mjs` (ordered initial compile `[nexora-compiler:shared]` -> `[nexora-compiler:database]` -> `[nexora-compiler:api]` -> `port 4000`, `0` errors); `nexora-sync-worker-1` (`PID 20`, `{"event":"sync_worker_started"}`) clean start with `0` watcher restarts and `0` provider calls.
  - Endpoints & Roles: `healthReady=200`, `shipmentsUnauth=401`, `webLogin=200` (`127.0.0.1:3000/login`); `21` migrations, `nexora_app`/`nexora_sync` (`rolsuper=f`, `rolbypassrls=f`); Worker `hasIdentityKeyring=false`.
  - Preserved State & Flags: `SYNC_ENABLED=true`, `UNISHIP_LIVE_AUTHORIZED=true`, `MANUAL_ONLY` (`4dc98f7849b7`), blank reconciliation; `1` `CONNECTED` Uniship, `2` visible shipments, `6` users, `1` MFA enrollment, `0` active/`0` `AUTO` jobs.

## 6. AC04–AC09 Preparation & Pre-Admission Checkpoint

- **Authenticated Owner Session (`AC04`)**: Web `/login` (`200`) and API `/api/health/ready` (`200`) are ready; owner logs in directly in browser/UI (never share password, TOTP, or session cookies in chat).
- **Pre-Admission Checkpoint for 1 Repeated `MANUAL FULL` (`AC05`–`AC06`)**:
  - `AC03` homogeneous runtime: **PASS**
  - `uniship CONNECTED`: `1` | Active/pending sync jobs: `0` | `AUTO` jobs: `0`
  - Flags: `SYNC_ENABLED=true`, `UNISHIP_LIVE_AUTHORIZED=true`, `MANUAL_ONLY`, blank reconciliation
  - Ready for separate explicit owner authorization of `1` `MANUAL FULL` (`POST /api/carrier-connections/:id/sync-jobs` with `syncType: "SHIPMENT"`). Do **not** assume the Uniship account only has 2 parcels from Nexora's stored count; evaluate actual `FULL100` source completeness after authorized execution.

## 7. Executed Authenticated Readback & Repeated Manual FULL (AC04–AC09, 2026-12-01)

- **Pre-Sync Authenticated `GET /api/shipments` Readback**:
  - `SHP000001` (`f8dfd42d-a505-4a1a-8908-448204469b7f`): `serviceSummary={insurance:true,counting:true,fragileGoods:true,foam:true}`, all 6 `chargeSummary` slots (`unitPrice`, `domesticShipping`, `insurance`, `counting`, `woodPacking`, `bubbleWrap`) `{state:"NONE",amount:null,currency:null}`, `hasInsurance..hasBubbleWrap=false`, `milestoneSummary` all `null`.
  - `SHP000002` (`c0272005-ca9a-491e-aa52-47a9e9ba99d0`): `serviceSummary` all `null`, all 6 `chargeSummary` slots `NONE`, `milestoneSummary` all `null`.
- **Repeated `MANUAL FULL` Job (`AC05` PASS)**:
  - Job ID: `7bf56232-c207-4d11-b4d6-3982295acddb` (`SHIPMENT`, `MANUAL`, `FULL`, `SUCCEEDED`, `attempt_count=0`, `last_error_code=null`)
  - Window: `2026-12-01T13:28:20.310Z` → `2026-12-01T13:28:28.589Z`
  - Scan & Reconciliation: `scan_integrity_status=VALIDATED`, `scan_reported_total=2`, `scan_observed_count=2`, `reconciliation_status=SKIPPED`, `reconciliation_reason=POLICY_NOT_CONFIGURED`
  - Schedule update: `last_success_at=2026-12-01T13:28:28.586Z`, `next_run_at=2026-12-01T14:28:28.586Z` (`+60m` completion-based), `active_jobs=0`, `auto_jobs=0`

| Metric                          | Before                  | After                                     |
| ------------------------------- | ----------------------- | ----------------------------------------- |
| Provider reported total         | `2`                     | `2`                                       |
| Fetched                         | `2` (job `3a63d4ff...`) | `2` (job `7bf56232...`)                   |
| Applied                         | `2` (initial)           | `0` (`unchanged=2`, `new=0`, `changed=0`) |
| Rejected                        | `0`                     | `0`                                       |
| Distinct observed               | `2`                     | `2`                                       |
| Visible                         | `2`                     | `2`                                       |
| Hidden                          | `0`                     | `0`                                       |
| Pages observed (`pageSize=100`) | `1`                     | `1`                                       |
| Scan integrity                  | `VALIDATED`             | `VALIDATED`                               |

- **Idempotency & Remaining External Gates**:
  - `AC06` **PASS**: Same `2` `uniship-parcel-v1` identities, same `SHP000001`/`SHP000002` IDs, `0` duplicate shipments/children (`0` charges, `0` milestones, `1` item, `4` services).
  - `AC04` **PARTIALLY VERIFIED**: `NONE` + tri-state service independence verified; non-zero `SINGLE`/`MULTIPLE` live VND amounts await naturally populated provider charges.
  - `AC07`–`AC09` **NOT VERIFIED**: Only `1` page (`2 <= 100`), `0` omissions, and `0` `shipment_milestones` on the test account.

## 8. Real-Response Replay & Phase P Corrections (v3, 2026-12-01)

- **Stage 0 Procedural Deviation**: The prior `AC03` rollout retained `SYNC_ENABLED=true`, `UNISHIP_LIVE_AUTHORIZED=true`, `MANUAL_ONLY`, and blank reconciliation (rather than setting external capability OFF during Stage 0); `0` provider calls occurred during rollout, and full canonical Stage 0 OFF compliance is **not** claimed.
- **Historical Rollout Command Note**: Any earlier recommendation of `up --build -d --no-deps api sync-worker web` is historical/superseded by the executed `build dependencies` + `up -d --wait api sync-worker web` sequence in §5.
- **AC04 Live vs Replay Provenance**: Live Mode B verification (`§7`) observed authenticated `GET /api/shipments` List (`NONE`) and DB counts (`0` charges); live `GET /api/shipments/:id` Detail was not captured from the owner session. Signed authenticated List/Detail replay remains pending execution of the named v4 subtest.
- **Executed Technical Replay (`2026-12-01`)**:
  - `apps/api/test/uniship-fixtures.test.cjs`: **17/17 PASS** (`captured-page-15.json` SHA-256 `b1379d50...`)
  - `apps/api/test/uniship/acceptance-v3.test.cjs`: **2/2 PASS** (`parseUnishipPage` page-15 contract, `FULL100` size-mismatch guard, `65` charge lines, `46` UTC+7→UTC milestones across 3+ parcels, `303`-record `FULL100` 4-page loopback pagination)
  - `pnpm --filter @nexora/api test`: **311/311 PASS** (`52` suites)
  - `apps/web` `retail-shipment-api`/`retail-shipment-ui`/`retail-packages`: **69/69 PASS** (`8` suites)
  - `pnpm lint`, `pnpm contracts:check`, `pnpm docs:check`, `pnpm preflight:check`, `git diff --check`: **PASS**
  - The former standalone test failed in hosted setup before replay assertions. The replacement belongs to the signed Uniship runtime parent. Owner Mode B remains outside technical replay.

## Replay integration remediation

Foundation 46680494405 Development job 142760172991 failed on `e244ffe`,
checkout `513d7f5e72b14bce51f25425038fe0ed07f94c8c`, with Invalid Worker
database custody before business assertions. Sync Targeted 46680494485 ran
the signed parent without the former standalone acceptance fixture. V4
moves the replay into the signed parent. The local unit and fixture scanner
are capture-replay evidence. External/live and signed PostgreSQL outcomes
require their own execution evidence.
