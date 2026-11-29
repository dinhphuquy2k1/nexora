# NEXORA-068 — Uniship owner runtime and data acceptance

Status: COMPLETED
Capability: IMPLEMENTED
Verification: PARTIALLY VERIFIED

## Origin and retained scope

Only existing unexecuted external acceptance transferred from completed066 by067,
per TASK_WORKFLOW section1.7; no new capability or criterion. Connection protection
and conditional gate decision belong to067. Production host/TLS/DNS/firewall/NTP
remain046. Reuse canonical058 stages, never a duplicate runbook.

At the original transfer, runtime upgrade/custody/MFA, owner UI connection,
controlled MANUAL_ONLY FULL, mapping and timezone observations were unexecuted.
The historical checkpoints below now record completed Stage0–2 and selected
mapping observations. Mandatory three-parcel warehouse milestone comparison remains
unverified; reconciliation and AUTOMATIC remain deferred. Do not manufacture source
events or repair directly with SQL.

This record grants no live request, activation, deployment, account/ENV/key change,
threshold, AUTO or manual FULL permission. No backup/restore/export/clone/drill task
or gate; canonical explicit-owner policy applies. Future execution needs its own
recorded scope/design and actual operational authorization. Existing privately
provided account scope remains unchanged and is not published here.

Historical v1 (`rev-2026-11-28-live-manual-sync-v1`) covered Stage 0/Stage 1 Docker
Development Mode B verification/upgrade, fixing the inspected UI Connect lifecycle
wiring gap without adding new routes/screens, owner interactive Uniship Connect (`SYNC_ENABLED=false`),
`SYNC_ENABLED=true` (`MANUAL_ONLY`, blank reconciliation) Manual FULL Shipment sync, and
initial Retail/mapping/three-parcel warehouse timestamp verification. Stage 4 (reconciliation
auto-hide thresholds/baseline) and Stage 5 (`AUTOMATIC` scheduling) stay deferred out-of-scope (`PLANNED`).

## Design Review & Reuse Decision

Task ID: NEXORA-068
Classification: SIGNIFICANT
Plan revision: rev-2026-11-29-live-manual-sync-v3
Reviewed baseline: 076972d614db9c6f3c1a9d541157cc10458cac57
Design Snapshot: docs/tasks/design-reviews/NEXORA-068-rev-2026-11-29-live-manual-sync-v3.md
Design SHA-256: b14329ba0826718ff208ab5d4ea8a231a762c7c2fe30c467ad960944f78ce877

| Field                    | UI Connection Lifecycle Wiring                                                                                                       | Live Table Sync Summary & Refresh                                                           | Fixture Parity Compatibility                                                              | Development Mode B Upgrade & Live Acceptance                                                                                                   |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Component                | `sync-api.ts` + `CarrierConnectionsLive.tsx` + `CarrierConnectionsPage.tsx` + `CarrierConnectionDrawer.tsx` + `CarrierConfirmDialog` | `CarrierConnectionsLive.tsx` + `CarrierConnectionToolbar` (`syncByConnection`, `onRefresh`) | Optional callbacks preserve offline draft-disabled defaults                               | `compose.yml` + `compose.dev.yml`, `migrate`, `db-runtime`, `CarrierLiveSyncDrawer`, Retail UI                                                 |
| Existing implementations | `apps/web/features/carrier-connections/*`; `@nexora/sdk` generated `/api/carrier-connections*`; `CarrierLifecycleController`         | `syncPresentation` (`sync-response.ts`), `api.configs`, `api.jobs`                          | `carrier-connections.test.mjs`, `carrier-entry.tsx`, `scripts/carrier-browser-checks.mjs` | `docs/operations/setup.md`, `docs/operations/configuration.md`, `NEXORA-058` runbook                                                           |
| Domain owner             | Web `carrier-connections` presentation                                                                                               | Web `carrier-connections` presentation                                                      | Web tests / parity harness                                                                | Operations / runtime acceptance (`NEXORA-068`)                                                                                                 |
| Reuse alternatives       | Curl workaround or new screen/route                                                                                                  | Leave table summary `"Chưa khả dụng"`                                                       | Rewrite parity harness                                                                    | Custom DB/script shortcuts                                                                                                                     |
| Selected approach        | Extend `sync-api.ts` with `connect`/`reconnect`/`rename`/`remove` and pass handlers from `CarrierConnectionsLive`                    | Load `syncPresentation(configs, jobs)` per connection cleanly and support Refresh button    | Keep callback-less `<CarrierConnectionsPage />` / drawers disabled draft-only             | Owner-authorized Mode B upgrade (`migrate`, `db-runtime`, private ENV), interactive UI Connect, `SYNC_ENABLED=true` Manual FULL & Retail audit |
| Rationale                | Reuses existing validated forms, SDK client, and backend endpoints (`no new screen/API`)                                             | Exposes real sync status and last sync timestamp in table cleanly                           | Preserves 100% of `NEXORA-033` & 6-viewport visual parity invariants                      | Preserves volumes/users/keys and `MANUAL_ONLY` / blank-reconciliation guardrails                                                               |
| Risks                    | Retained password state, double submit, 401 vs 400 confusion                                                                         | Single-row config read error breaking table                                                 | Fixture test regression on disabled button text                                           | Stale `api_dist` or worker ENV mismatch blocking Connect/Sync                                                                                  |
| Verification             | TDD unit tests for `sync-api` & drawer/live states + `@nexora/web test` + hosted browser checks                                      | Render & unit tests + live table inspection                                                 | Existing `carrier-connections.test.mjs` & `verifyCarrierBrowser` unchanged                | Verified DB migrations, grants, `CONNECTED`, job counts, Retail/mapping/timestamps                                                             |

No new Tactical DDD Aggregate, Value Object, domain module, API endpoint, SDK change,
or DB schema/migration is introduced. Backend Carrier/Sync/Shipment invariants stay intact.

## Plan

1. Commit 1: Close merged `NEXORA-067` (`f6219f2cbcc4d78de1cdc41825c2c5fcee0715e9`) via `git mv` to `completed/`.
2. Record `NEXORA-068` v1 plan/design snapshot (`rev-2026-11-28-live-manual-sync-v1`) and resolve UI Connect wiring defect (`CarrierConnectionDrawer` / `CarrierConnectionsLive` / `sync-api.ts`) via RED -> GREEN tests without breaking offline fixture/parity behavior.
3. Obtain explicit owner confirmation to apply private Stage 0/Stage 1 Development Mode B upgrade (`CARRIER_KEYRING_JSON`, homogeneous ENV, `SYNC_ENABLED=false`, forward `migrate` + `db-runtime`, `up --build -d`) preserving all volumes, Identity keys, and enrolled `quydp` MFA.
4. Owner executes interactive Uniship Connect via `Settings -> Kết nối hãng`; verify `CONNECTED`, account scope, encrypted secrets, and default `sync_configs` (0 jobs).
5. Owner authorizes `SYNC_ENABLED=true` (`MANUAL_ONLY`, blank reconciliation) and triggers Manual FULL; inspect job summary (`SKIPPED` / `POLICY_NOT_CONFIGURED`), Retail list/stats/detail, mapping vs contract, 3-parcel warehouse timestamps (`UTC+7 / UTC / Asia/Ho_Chi_Minh`), and optional repeat FULL.
6. Update docs/evidence honestly (`NOT VERIFIED` where applicable, zero secrets/raw PII), run independent review + pinned checks, open PR, and verify hosted CI PASS without merging.

## Acceptance

- [x] Existing Development Mode B environment upgraded on `f6219f2c+` (`migrate`, `db-runtime`, homogeneous `api`/`sync-worker`, private `CARRIER_KEYRING_JSON`, preserved volumes & `quydp` MFA).
- [x] Existing Carrier Connection UI (`CarrierConnectionDrawer` + `CarrierConnectionsLive`) wired cleanly to existing SDK lifecycle endpoints without breaking offline fixture tests (`RED -> GREEN`).
- [x] Owner UI Connect succeeds (`CONNECTED`, matching external account, encrypted password/token, default `sync_configs`, 0 jobs with `SYNC_ENABLED=false`).
- [x] With owner-authorized `SYNC_ENABLED=true` & `MANUAL_ONLY` (reconciliation blank), Manual FULL completes cleanly (`SKIPPED` / `POLICY_NOT_CONFIGURED`), zero AUTO execution, no duplicate canonical parcel identity.
- [x] Retail list/statistics/detail and supported mapping verified for the two observed live parcels.
- [x] ModifiedDate UTC+7 to UTC conversion verified.
- [ ] Mandatory three-parcel warehouse milestone comparison: NOT RUN due to insufficient source events (transferred to [NEXORA-069](../active/NEXORA-069-uniship-reconciliation-acceptance.md)).
- [x] NEXORA-067 closed in the first commit; historical runtime evidence retained.
- [x] F01–F05 corrections, focused behavioral regressions and documentation synchronized; final hosted gate below remains open.
- [x] Required hosted CI PASS on exact final candidate (PR #68 source `42f0ec9ab14308074aa65e0d69980eaa2efba3f7`, PR CI merge checkout `f14ae5897e5fda1036983e1dce2854e8067bdc13`: Preflight `46213712619`/job `141192896142` PASS, Foundation `46213712617`/job `141192896097` PASS).

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

- First-commit closure of `NEXORA-067` and `NEXORA-066` relative link update.
- Minimal Carrier UI lifecycle wiring behavior (`CarrierConnectionDrawer` / `CarrierConnectionsLive` / `sync-api.ts` active when connected to server vs draft-only in offline preview fixtures) recorded in `docs/architecture/frontend.md` and `docs/operations/testing.md`.
- `NEXORA-068` executed runtime/live-connect/manual-FULL/mapping/timezone acceptance evidence recorded here (and relevant integration/runbook status notes if observed facts update them).

### Canonical owners

- `docs/architecture/frontend.md`, `docs/operations/testing.md`
- `docs/tasks/completed/NEXORA-067-controlled-uniship-live-activation.md`, `docs/tasks/completed/NEXORA-066-uniship-external-controlled-acceptance.md`
- `docs/tasks/design-reviews/NEXORA-068-rev-2026-11-28-live-manual-sync-v1.md`, this active task (`NEXORA-068`)
- `docs/integrations/uniship-portal-api.md` & `docs/tasks/evidence/NEXORA-058/external-gates-and-runbook.md` (if live acceptance facts update them)

### Documentation verification

`pnpm format:check`, `pnpm docs:check`, `pnpm preflight:check`, `pnpm test:docs`, `pnpm test:preflight`.

## Evidence

| Claim                                                                     | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Date       | Result |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Existing acceptance transferred without execution                         | NEXORA-067 first-commit closure of merged066; preserved external prerequisites only, no new backup work or live acceptance                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | 2026-11-28 | PASS   |
| Read-only Dev Mode B & UI inspection completed                            | Verified `nexora` Mode B stack from 2026-11-26 (`19` applied migrations, missing `20261124000000` & `20261127000000`, `nexora`/`nexora_app`/`nexora_sync` roles, active ADMIN `quydp` MFA `mfa_count=1`, empty `CARRIER_KEYRING_JSON`/`UNISHIP_ACTIVATION_POLICY_JSON`, mismatched worker ENV, stale `api_dist` `false`); confirmed UI defect in `CarrierConnectionDrawer.tsx` (`disabled`) vs existing `@nexora/sdk` `/api/carrier-connections*`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | 2026-11-28 | PASS   |
| Carrier Connection UI lifecycle wiring fix (`v1`)                         | Wired `connect`, `reconnect`, `rename`, `remove`, table refresh & tolerant `syncByConnection` summary (`CarrierConnectionsLive`, `CarrierConnectionDrawer`, `CarrierConfirmDialog`, `sync-api`) preserving offline draft-disabled parity; synchronized `frontend.md` & `testing.md` (`RED -> GREEN`: `40/40` Carrier UI/lifecycle/sync-api/navigation tests, `lint`, `typecheck`, `contracts:check`, `docs:check`, `preflight:check`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | 2026-11-28 | PASS   |
| Stage 0/1 Dev Mode B runtime upgrade (`SYNC_ENABLED=false`)               | Owner-authorized upgrade on `5de3a82`: private `CARRIER_KEYRING_JSON` v1 (32 CSPRNG bytes), `UNISHIP_LIVE_AUTHORIZED=true`, `MANUAL_ONLY` account policy (no `connectionId`), blank reconciliation; applied `20261124000000_uniship_controlled_runtime` & `20261127000000_carrier_credential_purposes` (`21/21` migrations), `db-runtime` PASS (`nexora_app`/`nexora_sync`, `9` `sync_carrier_*` & `2` rate-limit functions, `0` direct secret table grants to worker), `DIST_LIVE_GATE=true`, preserved volumes & active ADMIN MFA (`user_mfa=1`), `0` jobs                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | 2026-11-28 | PASS   |
| Stage 1 live owner UI Connect (`SYNC_ENABLED=false`)                      | Owner connected live Uniship account via `/settings/carrier-connections` (`status=CONNECTED`, owner/account/login match, HTTP `201`, `CONNECT` `SUCCESS` audit, `0` plaintext token/password leaks in logs); stored encrypted `PASSWORD` & `ACCESS_TOKEN` (`key_version=1`, live JWT `ACCESS_TOKEN.expires_at` observed at 1 year `+365d` `2026-11-28 -> 2027-11-28`, `PASSWORD.expires_at=null`), default `SHIPMENT` `sync_configs` (`enabled=true`, `interval_minutes=60`), `0` `sync_jobs`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | 2026-11-28 | PASS   |
| Stage 2 `SYNC_ENABLED=true` (`MANUAL_ONLY`) runtime verification          | Recreated `api` & `sync-worker` with homogeneous `SYNC_ENABLED=true`, `UNISHIP_LIVE_AUTHORIZED=true`, `MANUAL_ONLY` policy, blank reconciliation; verified `shipmentCapabilityAvailable=true`, `customerCapabilityAvailable=false`, healthy worker heartbeat (`278 ms`), preserved `CONNECTED` row & schedule, `0` AUTO jobs before manual trigger                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | 2026-11-28 | PASS   |
| Stage 2 first Manual FULL `SHIPMENT` sync & Retail readback               | Owner triggered `Đồng bộ ngay` in UI: job `3a63d4ff-0cfd-437b-b4b1-685c314dcba2` (`trigger=MANUAL`, `strategy=FULL`, `rowsPerPage=100`, `page=1`, duration `7.605s`) reached `SUCCEEDED`; `fetched=2`, `new=2`, `changed=0`, `unchanged=0`, `applied=2`, `rejected=0`, `needs_review=0`; `scan_integrity=VALIDATED` (`2/2`); `reconciliation=SKIPPED / POLICY_NOT_CONFIGURED` (`hidden=0`, `restored=0`); `0` duplicate canonical identities (`uniship-parcel-v1`); `uniship_http_budget` `failures=0`; `0` `AUTO` jobs; Retail API readback passed `readShipmentPage`/`readShipment`/`readShipmentHistory` (`2` `Status=1` `TO_ORIGIN_WAREHOUSE` parcels, `originWarehouseId=19` -> `Kho TMĐT (3-4 ngày-Không VAT)` & `Kho Hà Nội`, null/populated services preserved cleanly without converting null to false; `0` charges and `0` warehouse milestones currently exist on the 2 parcels, so Stage 3 3-parcel warehouse milestone & UTC+7 comparison stays NOT RUN pending owner data check)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | 2026-11-28 | PASS   |
| Mapping verification, Retail UI list/stats/detail, UTC+7 timestamp policy | Parcel 1 (`f8dfd42d`): `TransactionCode`→`tracking_code`; `Status=1`→`provider_status="1"`, `logistics_stage=TO_ORIGIN_WAREHOUSE`; `Weight=0`→`weight_kg="0.000"` (explicit 0); `RealNumberOfPack=1`→`actual_package_count=1`; `NumberOfPack=null`→`package_count=null` (absent); `ProductNumber=23`→`item_count=23`; `ProductName="A"`→`items[{name:"A"}]`; `ProductAmount=1000 CNY`→`declared_value="1000.00" CNY`; `TotalAmount=0`→`total_amount="0.00" VND` (explicit 0); `ExchangeRate=3980`→`exchange_rate="3980.000000"`, `exchange_rate_at=null` (per contract); `ChinaStoreID=19`→`origin_warehouse="Kho TMĐT (3-4 ngày-Không VAT)"` (lookup PASS); `ReceivePlaceName`→`destination_warehouse="Kho Hà Nội"`; `IsGuarantee/IsCheck/IsFragileGoods/IsFoam=1`→services `INSURANCE/COUNTING/FRAGILE_GOODS/FOAM enabled=true`; charges=0 & milestones=0 (fields absent at Status=1). Parcel 2 (`c0272005`): `ProductNumber=null`→`item_count=null` (absent); `ProductAmount=null`→`declared_value=null` (absent); services=0 (all Is\* flags null/absent). UTC+7 policy: `ModifiedDate 2026-10-18T15:35:48.000`→stored `2026-10-18T08:35:48.000Z` UTC (confirmed in DB). Retail UI table shows `Kiện hàng: Hoàn tất (2)` at `21:46 28/11/26` (owner screenshot). `readShipmentPage` pagination `{page:1,pageSize:20,total:2,totalPages:1}`, stats `{total:2,TO_ORIGIN_WAREHOUSE:2}`, `claimFilterAvailable=false`; `readShipment` detail passes `isDetail()` guard; `readShipmentHistory` returns 1 entry per parcel (`null→TO_ORIGIN_WAREHOUSE`). Owner isolation verified (`37291e04`). `0` plaintext JWT/password leaks. `NEXORA-067` moved to `completed/` (commit `337c99c`). | 2026-11-28 | PASS   |
| Local checks PASS on final HEAD                                           | `pnpm lint`, `typecheck`, `contracts:check`, `docs:check`, `preflight:check`, `format:check` PASS; `node --test` 371/371 PASS on HEAD `d531582`; Windows EPERM on `test:docs` (9/10) & `test:preflight` (22/24) are known OS-only limitations (`.git` write in temp linked worktree, `symlinkSync` elevation) — Linux CI is the authoritative gate for these two suites.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | 2026-11-28 | PASS   |

## Remaining verification limitations

- Mandatory three-parcel warehouse milestone comparison: NOT RUN. Both existing
  live parcels have no required warehouse events; do not manufacture source data.
- Optional repeat FULL: NOT RUN. No additional provider request is authorized by
  this remediation; this is not a new mandatory criterion.
- Reconciliation and AUTOMATIC: deferred Stage4/5, outside this revision.
- Hosted CI was PENDING when the historical record was written; subsequent actual
  failures are retained below. Final-source receipts belong in PR68 description.

### Original unexecuted notes (moved from invalid Evidence result cells)

**Stage 3 warehouse milestone & UTC+7 comparison (3-parcel)** (2026-11-28, NOT RUN): NOT RUN — both parcels synced at `Status=1 / TO_ORIGIN_WAREHOUSE` with `0` warehouse milestones in provider payload (`StoreCNImportDate`, `StoreVNImportDate` all null). Data limitation: parcels have not passed through origin warehouse yet. UTC+7 parsing policy confirmed correct via `ModifiedDate` above. No code defect identified; comparison deferred until parcels acquire milestone events.

**Hosted CI — Linux authoritative gate** (2026-11-28, PENDING): NOT RUN — branch not yet pushed at time of this record; CI result to be recorded after push.

## Review remediation — v2 (2026-11-28)

Reviewed source ea0c639e02d96d21a22916edb296390859e28bef; working tree clean.
F01–F05 are scoped in the immutable v2 snapshot before code/tests. Reuse existing
SDK/workspace client, feature-local errors, flight/abort/generation fences and
componentHarness; no Customer framework copy or new provider/runtime operation.
Keep Promise<void>, propagate confirmed Reconnect via a safe typed partial error;
clear password before authoritative owner-scoped connection-name reconciliation,
block writes after failed reads and permit GET-only recovery. No auto mutation retry.

Historical v1 raw digest remains525af59d86d73288079049a614437d4a46d9106f70c080dc60bad5afb6964055.
Local checks referring to d531582 remain historical, not final-candidate PASS.
Stage0–2 acceptance is retained as prior-agent/owner runtime evidence; this cloud
remediation does not re-execute or independently re-observe the Windows runtime.
Current revision changes frontend protection/tests and documentation only.

| Claim                                     | Evidence                                                                                                                                                                                                                                        | Date       | Result |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Historical PR68 metadata rejection        | Preflight46159270100/job141022709547, sourceea0c639e02d96d21a22916edb296390859e28bef; placeholders rejected; no parser/workflow change                                                                                                          | 2026-11-28 | FAIL   |
| Historical PR68 evidence-schema rejection | Foundation46159270149/job141022709798; sourceea0c639e02d96d21a22916edb296390859e28bef, merge15427f99d3446f4d584f96e3469270f252739746; Docker quality failed on NOT RUN/PENDING Evidence cells before browser steps, missing artifacts secondary | 2026-11-28 | FAIL   |

### Implemented v2 and verification provenance

Production changes are limited to Carrier Web: safe CarrierPartialEditError;
confirmed Reconnect then rejected/unknown Rename propagation; immediate password
clearing; owner-scoped read reconciliation through Live/Page; authoritative selected
row/name baseline; failed-read write block with GET-only retry; session/abort/
unmount/flight boundaries. Existing SDK wrappers reject malformed Reconnect
(id/CONNECTED) and Rename (id/name) response bodies instead of claiming confirmed
success. No backend, SDK, schema, CI, CSS or actual owner runtime changes.

Tests use the existing componentHarness with only optional named-export selection.
The old handwritten Drawer VM harness was replaced by the same helper while
retaining raw-password/trim/flight/success assertions. Behavioral tests execute
actual Live/Page/Drawer and synthetic SDK methods, checking request payload/order,
state, persistence-free feedback and mutation counts. Unknown outcomes include
503, network, missing/malformed nested data and committed-with-lost-response.

Local v2 working-diff receipts (reviewed baseea0c639; exact committed candidate
and hosted receipts recorded in PR68 after commit, never attributed to d531582):

| Claim                                            | Evidence                                                                                                                                                                                                                       | Date       | Result |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- | ------ |
| Causal partial-state RED before production edits | Pinned node --test carrier-connections:29/36 PASS,7 intended failures on retained password/missing reconciliation; an earlier cross-realm test-payload comparison was corrected before causal RED                              | 2026-11-28 | FAIL   |
| Supplemental malformed-success RED               | Before response checks, nested-malformed Rename closed the drawer; malformed Reconnect admitted PATCH1 vs expected0; both focused regressions subsequently GREEN                                                               | 2026-11-28 | FAIL   |
| Focused behavioral GREEN                         | Four requested Carrier suites55/55; partial retry total Reconnect1/Rename2, no auto retry, authoritative read prevents redundant committed Rename, failed read GET-only recovery, double-submit/abort/offline parity           | 2026-11-28 | PASS   |
| Full Web regression GREEN                        | pnpm --filter @nexora/web test407/407 on v2 working source after clearing only failed-build generated cache; first broader405/405 preceded final response-guard cases                                                          | 2026-11-28 | PASS   |
| Local root typecheck environment failure         | NODE_ENV=production API_INTERNAL_URL=http://api:4000 pnpm typecheck failed Web webpack ENOSPC, not a TypeScript assertion; existing assets/volumes untouched; no blind retry of root build                                     | 2026-11-28 | FAIL   |
| Concurrent full Web environment failure          | Root build consumed remaining75MiB; simultaneous final Web run386/407 PASS,21 temporary-directory/launcher ENOSPC failures; generated failed-build cache removed and isolated Web rerun407/407 PASS, no test/harness weakening | 2026-11-28 | FAIL   |
| Direct Web typecheck                             | pnpm --filter @nexora/web exec tsc --noEmit PASS; separate from failed canonical-root command                                                                                                                                  | 2026-11-28 | PASS   |
| Local static/contracts/governance                | format/lint/boundaries, test:lint70/70, contracts/docs/preflight, test:docs10/10, test:preflight24/24 and diff check PASS; final metadata/raw snapshot checked separately                                                      | 2026-11-28 | PASS   |

Pinned tools: Node24.19.0/pnpm10.34.6. Local times retained in private command logs;
source exactness will be confirmed by post-commit checks/hosted checkout receipts in
PR68. Initial format check caught two newly edited files; formatted and reran PASS.
A success double initially inherited ERROR from a reused row fixture; corrected to
CONNECTED to model a successful reconnect, never weakened the production guard.
Historical CI root errors were read directly: Preflight placeholders at
2026-11-28T15:19:50.694Z; Foundation invalid Evidence results at15:22:17.643Z,
actual merge15427f99d3446f4d584f96e3469270f252739746. Upload failures were secondary.

Independent read-only review found a malformed-Reconnect confirmation gap; a causal
RED and minimal response validation resolved it. Final review/CI receipts will be
recorded in PR68; this task remains VERIFICATION PENDING/PARTIALLY VERIFIED because
the mandatory warehouse milestone comparison is still unavailable. No extra live
request, job, credential operation, owner restart, backup or merge was performed.

## F06 investigation and v3 plan — 2026-11-29

Reviewed076972d614db9c6f3c1a9d541157cc10458cac57, clean working tree. Only F06;
F01–F05 stay resolved. Documentation Impact remains REQUIRED for existing testing
operations, this task and v3 snapshot. Immutable v1/v2 retain their raw digests.
The v3 recorded reuse audit selects the same prerequisite helper and API-only
no-deps pattern already used for explicit-Origin recreation, before code/tests.

### Actual logs and confidence

Runtime/smoke files named by the owner (13 paths including Compose, Turbo,
entrypoints, probes, package and Foundation workflow) have no base-to-candidate diff.
Existing failed candidate versus historical main comparison (UTC2026-11-28):

| Observation                                   | Main f6219f2                     | Candidate076972d                                         |
| --------------------------------------------- | -------------------------------- | -------------------------------------------------------- |
| Foundation                                    | 46150741263/job140996630176 PASS | 46162656341/job141033229315 attempt1 FAIL                |
| API restarted/started                         | 13:59:31.181 /13:59:36.334       | 16:18:01.128 /16:18:06.288                               |
| Dependencies started/exited after API restart | 13:59:37.768 /13:59:49.774       | 16:18:07.726 /16:18:19.728                               |
| Outcome                                       | Full Dev Smoke PASS              | Compose health wait failed before probe/post-restart MFA |

Candidate builder/init/migrate/db-runtime also restarted after API was already
running; final one-shot exit codes0. This directly proves unwanted dependency
startup exists in the shared sequence, including main, not that UI caused failure.
Dependencies runs frozen install and API dependency builds with the same writable
api_dist/database_dist/shared_dist/root_deps/turbo_cache mounts as active watchers.
Exact file modification/child exit/health-transition timeline is unavailable.
Race is a supported mechanism hypothesis; do not claim its exact process cause
fully confirmed or call this an MFA assertion failure. Sequential listener/live/
ready measurements may differ; later HTTP200 does not prove prior API health.

Failure diagnostic2026-11-28T16:19:48.8442027Z: RESTART_RECOVERY107000ms,
apiListenerPresent=false, api running/unhealthy, postgres/worker/web healthy;
liveStatus200, readyStatus200, databaseReady/storageReady true. Complete safe fixed
diagnostic is retained in PR68 along with actual merge8132deeb28323d0eb71260107865d9d9098529b8.

### Local reproduction limitations

Controlled local base/candidate Docker comparison and canonical Dev Smoke NOT RUN:
Docker29.9.2/Compose2.40.3 available, only postgres17.11 image,74MiB free. No tools/app
images or required disk; no owner assets deleted/build/runtime created for a PASS.
Historical main PASS is not a controlled new baseline reproduction, and the failed
candidate run is not proof of deterministic failure. No additional provider calls.

### Implementation/verification plan

Extract unchanged inline verifyDevSmokeDependenciesReady invocation into one local
shell function. Before actual restart, fail-closed precheck and fixture-only start
markers; add --no-deps to the existing wait, keeping180seconds and real restart.
Compare only ID/StartedAt markers: same API container/new start, unchanged other
starts; emit fixed booleans only. Keep separately guarded force-recreate, runtime
probes, old-session/fresh-TOTP/admin/replay/Origin checks, HMR/drift/data and cleanup.
Extend existing helper-negative/phase-order tests before script edits. Structure
RED/GREEN proves orchestration, not actual Docker-race elimination. Required hosted
Foundation must supply actual marker/probe/MFA and all later-phase receipts.

| Claim                                                      | Evidence                                                                                                                                                                                                                    | Date       | Result |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Historical F06 Foundation failure                          | 46162656341/job141033229315 attempt1, source076972d614db9c6f3c1a9d541157cc10458cac57, merge8132deeb28323d0eb71260107865d9d9098529b8; RESTART_RECOVERY API unhealthy107s, steps4–9 and cleanup PASS; no post-restart MFA ran | 2026-11-28 | FAIL   |
| Shared orchestration defect established from existing logs | Base46150741263/job140996630176 and candidate46162656341/job141033229315 both restart dependencies after API starts; identical relevant runtime source; exact child/file cause unresolved                                   | 2026-11-29 | PASS   |

### F06 implementation and local verification

Only five paths change from076972d: dev-smoke.sh, existing smoke-checks tests,
testing documentation, this task and immutable v3. Same prerequisite invocation is
extracted and reused before actual API restart and separate recreate. Restart wait
adds --no-deps; real restart,180s, all probes/security/HMR/drift/data assertions remain.
Fixture-only before/after ID+StartedAt assertions print only six booleans. No process,
ENV or credential capture; no new readiness framework or runtime/helper algorithm.

Verification-first structure RED11/13: two expected failures for missing phase-local
precheck/API-only wait and missing marker verifier. GREEN requested three suites27/27
and sh-n PASS. The inline verifier is executed against synthetic marker files for
actual restart, no restart, accidental recreation, dependency/postgres/Worker restart
and missing service. Existing prerequisite negatives cover every missing/failed
one-shot and unhealthy postgres. This is unit/source-structure evidence, not a local
Docker race reproduction. Pinned Node24.19.0/pnpm10.34.6; post-commit exact-source
receipts and hosted marker/probe/MFA results will be recorded in PR68.

Local root typecheck NOT RUN for v3: known74MiB disk constraint and previous076972d
root Web ENOSPC retained above; no TypeScript/application change, use hosted canonical
quality. Local base/candidate Docker smoke NOT RUN for prerequisites stated above.
No owner asset, environment or container was modified to obtain verification.

| Claim                                 | Evidence                                                                                                                                                                                                      | Date       | Result |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| F06 structure RED                     | node --test scripts/smoke-checks.test.mjs before script edits:11/13 PASS,2 expected order/marker failures; base076972d plus frozen v3 plan/tests                                                              | 2026-11-29 | FAIL   |
| F06 targeted GREEN and shell syntax   | node --test scripts/smoke-checks.test.mjs scripts/dev-runtime-environment-probe.test.mjs scripts/runtime-environment.test.mjs27/27; sh-n dev-smoke.sh PASS on v3 working code; unit marker outcomes sanitized | 2026-11-29 | PASS   |
| F06 local static/contracts/governance | Pinned format/lint/testlint70/contracts/docs/preflight/testdocs10/testpreflight24, boundaries and diff check PASS; no workflow/timeout/assertion weakening                                                    | 2026-11-29 | PASS   |
| F06 independent read-only review      | No P1/P2/P3 in v3 script/tests/docs; restart semantics, no-deps/precheck, boolean privacy and retained later phases checked; final hosted evidence pending                                                    | 2026-11-29 | PASS   |

Working-source SHA-256 receipts (before commit; final commit recorded in PR):

- scripts/dev-smoke.sh: ab7f21558d4286382fe42388c634d82c6c648d4fc1c384c3cef4d316101f92b0

- scripts/smoke-checks.test.mjs: 2d09e078c303a831565906236954e59fb54b3b6a33ad6918753a5f29a5ab0d81

## Closure by NEXORA-069 — 2026-11-29

PR #68 (`feat/uniship-live-manual-sync-acceptance`, final source HEAD `42f0ec9ab14308074aa65e0d69980eaa2efba3f7`, final PR CI merge checkout `f14ae5897e5fda1036983e1dce2854e8067bdc13`) merged into `main` at `4f08de7b047463858edba0cf2f41d73caa99f274` on `2026-11-29T02:27:47Z`. Note: PR CI merge checkout SHA (`f14ae5897e5fda1036983e1dce2854e8067bdc13`) and actual `main` merge commit (`4f08de7b047463858edba0cf2f41d73caa99f274`) are distinct commits. Historical `v1`/`v2`/`v3` design snapshots and historical `FAIL` rows remain immutable.

Remaining unexecuted external acceptance criteria — live `uniship-parcel-v1` source identity stability over repeated authorized `FULL`, live cross-page/query consistency where source data permits, external omission/source semantics, mandatory three-parcel warehouse milestone comparison (`StoreCNImportDate`/`StoreVNImportDate`/`StoreVNExportDate` under `UTC+7 -> UTC -> Asia/Ho_Chi_Minh`), Stage 4 reconciliation acceptance with owner-approved thresholds (`20 / 500 / 1000`), and related runbook observations — are transferred to `PLANNED` [NEXORA-069](../active/NEXORA-069-uniship-reconciliation-acceptance.md) (never claimed `PASS` here). Historical optional repeat `FULL` remains optional for `NEXORA-068`. Stage 5 `AUTOMATIC` scheduling stays deferred; connecting the primary Uniship account, cleaning up the development test account, and production HTTPS acceptance ([NEXORA-046](../active/NEXORA-046-production-https-acceptance.md)) remain out of scope.

| Claim                                                    | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                       | Date       | Result |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- | ------ |
| PR #68 merged and PR CI merge-checkout receipts verified | Merged PR #68 into `main` (`4f08de7b047463858edba0cf2f41d73caa99f274`, `2026-11-29T02:27:47Z`); final source `42f0ec9ab14308074aa65e0d69980eaa2efba3f7`, final PR CI merge checkout `f14ae5897e5fda1036983e1dce2854e8067bdc13`: Preflight `46213712619`/job `141192896142` (`PASS`), Foundation `46213712617`/job `141192896097` (`PASS`). Post-merge `main` (`4f08de7b`) Preflight `46215903727`/job `141199853301` (`PASS`). | 2026-11-29 | PASS   |
| Post-merge main Foundation run failed on HMR/drift smoke | Hosted `main` (`4f08de7b047463858edba0cf2f41d73caa99f274`) Foundation `46215903756`/job `141199853356` (`docker-foundation`): steps 1–9 and 11–19 `PASS`, step 10 (`Development HMR and dependency drift smoke`) `FAIL` at `2026-11-29T02:47:21Z`. Preserved honestly without extrapolation.                                                                                                                                   | 2026-11-29 | FAIL   |
