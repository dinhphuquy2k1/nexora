# NEXORA-069 — Uniship Reconciliation Acceptance

Status: COMPLETED
Capability: IMPLEMENTED
Verification: VERIFIED

## Origin and scope

Follow-up external acceptance transferred from closed
[NEXORA-068](../completed/NEXORA-068-uniship-owner-runtime-and-data-acceptance.md)
under [Task workflow §1.7](../../ai/TASK_WORKFLOW.md#17-closing-a-task-after-merge), plus
acceptance verification of existing `NEXORA-062` Missing Reconciliation against the
single owner-approved threshold set:

- `maxNewlyMissing = 20`
- `maxMissingRatioBps = 500` (5%)
- `maxObservedDropRatioBps = 1000` (10%)

Owner-confirmed scope decisions (2026-11-29):

- Development Mode B continues using the existing Uniship test account (`MANUAL_ONLY`,
  60-minute schedule intent, `SYNC_ENABLED=true`, `UNISHIP_LIVE_AUTHORIZED=true`); do not
  connect the primary Uniship account (~400 parcels) or clean up the test account here.
- Keep existing test account, credentials, connection, and synced parcels intact. Never
  introduce test-account-specific thresholds (such as `1 / 5000 / 5000`), runtime
  branches, ENV flags, or implicit production threshold defaults. Blank
  `UNISHIP_RECONCILIATION_POLICY_JSON` remains disabled (`POLICY_NOT_CONFIGURED`).
- Stage 5 `AUTOMATIC` scheduling remains off and deferred; `STANDARD`/`PUBLIC_HTTPS`
  deployment and production host/TLS/DNS/firewall/NTP acceptance remain in
  [NEXORA-046](../active/NEXORA-046-production-https-acceptance.md).
- Canonical [explicit-owner backup/restore policy](../../ai/PROJECT_RULES.md#explicit-owner-authorization-for-backup-and-restore)
  applies; no backup, export, snapshot, or recovery drill is created or executed.

## Design Review & Reuse Decision

Task ID: NEXORA-069
Classification: SIGNIFICANT
Plan revision: rev-2026-11-29-service-fee-projection-v2
Reviewed baseline: 2be467701b3efa3ff225e71cefe61ea0cd013e79
Design Snapshot: docs/tasks/design-reviews/NEXORA-069-rev-2026-11-29-service-fee-projection-v2.md
Design SHA-256: 94dad93ed88cdcd3fab2d526e7b4158428ccf3636d8e96e515caffc9502d7d1b

Prior immutable `v1` snapshot: `docs/tasks/design-reviews/NEXORA-069-rev-2026-11-29-reconciliation-acceptance-v1.md` (`SHA-256: 25406d1d5601295306791e3ec491996a8dc563742305940a9ae4c303eace5103`).

### Material revision — `v2` (2026-11-29): Extend Shipment service fee read projection (Backend + Contracts/SDK only)

Added scope (owner request, 2026-11-29): expose exact amount summaries (`insurance`, `counting`, `woodPacking`, `bubbleWrap`) using existing `ShipmentAmountSummary` inside `ShipmentChargeSummary` on Shipment Summary (`GET /api/shipments`) and Shipment Detail (`GET /api/shipments/:id`), plus regenerated OpenAPI (`apps/api/openapi/openapi.json`) and `@nexora/sdk` (`packages/sdk/src/generated/api.ts`). No Web application code (`apps/web/features/**`, `apps/web/app/**`, `packages/ui/**`), CSS, Retail UI, `uniship-normalizer.ts`, persistence, or SQL queries change. Compatibility assessment: `apps/web/features/retail-packages/response.ts` already tolerates additive fields, while strictly typed synthetic test fixture `apps/web/test/fixtures/retail-packages.ts` (`REFERENCE_DETAILS: ShipmentDetail[]`, never imported by production) requires populating those four `ShipmentAmountSummary` keys in alignment with its existing synthetic `charges` array once `ShipmentChargeSummaryDto` adds required properties.

| Field                    | ShipmentReadPort Extension                                                          | Adapter `chargeSummary()` Projection                                                      | DTO & OpenAPI/SDK Contract                                                                     | Backend Regression Tests                                                                                                   | Typed Synthetic Test Fixture                                                                                          |
| ------------------------ | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Component                | Add `insurance`, `counting`, `woodPacking`, `bubbleWrap` to `ShipmentChargeSummary` | Return 4 `amount(C.*)` fields in existing `chargeSummary()`                               | Extend `ShipmentChargeSummaryDto` + `pnpm contracts:generate`                                  | Extend `read.test.cjs`, `services-read.test.cjs`, `contracts.test.cjs`                                                     | Populate 4 `chargeSummary` fields in `retail-packages.ts` fixture                                                     |
| Existing implementations | `apps/api/src/shipment/application/shipment-read.port.ts` (`ShipmentAmountSummary`) | `apps/api/src/shipment/infrastructure/shipment.adapter.ts` (`chargeSummary`, grouped SQL) | `apps/api/src/shipment/presentation/shipment.dto.ts`, `packages/sdk/src/generated/api.ts`      | `apps/api/test/shipment/{read,services-read,contracts}.test.cjs`                                                           | `apps/web/test/fixtures/retail-packages.ts`                                                                           |
| Domain owner             | Shipment application read port                                                      | Shipment read adapter                                                                     | Shipment presentation & generated SDK                                                          | Shipment unit/contract tests                                                                                               | Web Retail fixture test-only helper                                                                                   |
| Reuse alternatives       | New summary interface, new endpoint, or query split                                 | New SQL query, second adapter, or aggregate hydration                                     | Make fields optional or hand-edit SDK                                                          | Create new test files                                                                                                      | Modify Web application code or weaken DTO                                                                             |
| Selected approach        | Reuse `ShipmentAmountSummary` on existing `ShipmentChargeSummary`                   | Reuse existing `amount(code)` and existing SQL queries in `list()`/`get()`                | Add 4 `@ApiProperty({ type: () => ShipmentAmountSummaryDto })` fields and regenerate contracts | Extend existing 3 suites test-first (RED -> GREEN) + assert exact SQL call counts                                          | Update synthetic fixture helper (`retail-packages.ts`) only to satisfy regenerated `ShipmentDetail` type              |
| Rationale                | Preserves contract uniformity & backward compatibility                              | Zero new queries, zero N+1, identical list/detail semantics                               | Canonical OpenAPI/SDK workflow; additive required properties                                   | Verifies all 4 charge codes, `NONE`/`SINGLE` zero & nonzero/`MULTIPLE`, service independence, query count, auth/visibility | Preserves strict TypeScript safety without modifying Web production/UI code                                           |
| Risks                    | Breaking typed synthetic fixtures expecting exact 6-key `ShipmentChargeSummary`     | Accidentally coupling fee amount to `serviceSummary` or altering SQL                      | Contract drift if SDK isn't regenerated cleanly                                                | Mock SQL in unit tests masking integration behavior (mitigated by hosted `Sync Targeted` / `Foundation`)                   | Inconsistency between synthetic `charges` and `chargeSummary` in fixture                                              |
| Verification             | `pnpm typecheck`, `contracts.test.cjs`                                              | `read.test.cjs`, `services-read.test.cjs` (incl. `calls.length` query count)              | `pnpm contracts:generate` + `pnpm contracts:check`                                             | `node --test apps/api/test/shipment/{read,services-read,contracts}.test.cjs` + `@nexora/api test`                          | `NODE_ENV=production API_INTERNAL_URL=http://api:4000 pnpm typecheck` + `node --test apps/web/test/retail-*.test.mjs` |

### Historical `v1` Reuse Audit (Reconciliation acceptance)

| Field                    | Approved Policy Unit Boundary Tests                                                                     | Runtime Config Threshold Parsing                                                                                | PostgreSQL Lifecycle & Atomicity Verification                                                                                     | Retail Visibility, Refresh & Pagination                                                                        | External & Stage 4 Checkpoint                                                                                    |
| ------------------------ | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Component                | Table-driven tests in `reconciliation.test.cjs`                                                         | `uniship-runtime-config.test.cjs`                                                                               | Existing integration & schema fixtures                                                                                            | Existing Retail Web unit & CDP fixtures                                                                        | Canonical runbook Stages 2–4 & ENV guardrails                                                                    |
| Existing implementations | `apps/api/test/shipment/reconciliation.test.cjs`                                                        | `apps/api/test/uniship-runtime-config.test.cjs`, `uniship-sync.config.ts`                                       | `sync-observation-integration.test.cjs`, `fixtures/sync-observation-reconciliation*.cjs`, `uniship-shipment-integration.test.cjs` | `apps/api/test/shipment/read.test.cjs`, `apps/web/test/retail-*.test.mjs`, `scripts/retail-refresh-checks.mjs` | `docs/operations/configuration.md`, `docs/tasks/evidence/NEXORA-058/external-gates-and-runbook.md`               |
| Domain owner             | Shipment domain (`apps/api/src/shipment/domain/`)                                                       | Sync runtime config (`apps/api/src/sync/infrastructure/`)                                                       | Shipment & Sync integration (`apps/api/integration/`)                                                                             | Web Retail presentation (`apps/web/features/retail-packages/`)                                                 | Operations / external acceptance (`NEXORA-058` / `NEXORA-069`)                                                   |
| Reuse alternatives       | Create a duplicate test suite or second policy engine                                                   | Hardcode production constants or new ENV var                                                                    | Re-run ad-hoc SQL or create parallel harness                                                                                      | Add hidden-read API or custom polling                                                                          | Force Stage 4 ON or loosen thresholds to 1/5000/5000                                                             |
| Selected approach        | Extend `reconciliation.test.cjs` with `approvedPolicy` (test-fixture only) and isolated boundary matrix | Extend `uniship-runtime-config.test.cjs` to assert valid parse/freeze of `20/500/1000` JSON alongside blank=off | Reuse existing suites as-is without duplication or owner DB mutation                                                              | Reuse existing Retail tests & adapter checks as-is (zero defects found)                                        | Record approved `20/500/1000` settings in docs while keeping live runtime blank & stopping at Stage 4 checkpoint |
| Rationale                | Proves exact policy boundaries & independent guard isolation without touching production code           | Confirms parser accepts approved config cleanly without creating implicit defaults                              | Already proves baseline, 1st/2nd missing, restore, scope/conflict, concurrency, ACLs                                              | Already enforces `sync_hidden_at IS NULL`, 404 detail/history, manual refresh, and pagination recovery         | Preserves canonical Stage 4 external gates, operational authorization boundary, and zero unverified claims       |
| Risks                    | Conflating fixture policy with production default; multi-guard breach masking single-guard proof        | Treating approved settings as active production rollout                                                         | Running signed tests on owner DB                                                                                                  | Claiming immediate push refresh                                                                                | Prematurely ticking unverified external/live Stage 4 acceptance items                                            |
| Verification             | `node --test apps/api/test/shipment/reconciliation.test.cjs`                                            | `node --test apps/api/test/uniship-runtime-config.test.cjs`                                                     | Hosted `Sync Targeted` PostgreSQL regression (`sync-observation`, `uniship-shipment`, `uniship-runtime`)                          | `pnpm --filter @nexora/web test` + hosted `Foundation`                                                         | Read-only Dev Mode B evidence + explicit `NOT VERIFIED` documentation                                            |

Zero production code defects were discovered during read-only inspection; no Tactical DDD
Aggregate, Value Object, application port, API endpoint, SDK contract, schema, or
migration is modified or added.

## Plan

1. Commit 1: Close merged `NEXORA-068` (`4f08de7b047463858edba0cf2f41d73caa99f274`) via `git mv` to `completed/` and transfer unexecuted external criteria to `PLANNED` `NEXORA-069`.
2. Record `NEXORA-069` plan & Design Snapshot `v1` (`rev-2026-11-29-reconciliation-acceptance-v1`, SHA-256 `25406d1d5601295306791e3ec491996a8dc563742305940a9ae4c303eace5103`).
3. Extend `apps/api/test/shipment/reconciliation.test.cjs` and `apps/api/test/uniship-runtime-config.test.cjs` with approved threshold (`20/500/1000`) boundary scenarios, independent single-guard isolation tests, and `currentlyVisible` vs `baseline.observed` denominator checks.
4. Perform read-only inspection of current Development Mode B runtime, external ID/query/source gates, and warehouse milestone status without running new Sync Jobs or mutating `.env`/DB.
5. Synchronize `docs/operations/configuration.md`, `docs/tasks/evidence/NEXORA-058/external-gates-and-runbook.md`, `docs/operations/testing.md`, and this task record (`Documentation Impact: REQUIRED`).
6. Run pinned unit/static/contract/governance verification, perform read-only code review (or record reviewer limitation), open PR bound to `NEXORA-069`, verify hosted CI (`Preflight`, `Foundation`, `Sync V1 targeted`) on exact final HEAD, and stop at Stage 4 external/authorization checkpoint without merging.
7. (`v2`) Record Design Snapshot `v2` (`rev-2026-11-29-service-fee-projection-v2`, SHA-256 `94dad93ed88cdcd3fab2d526e7b4158428ccf3636d8e96e515caffc9502d7d1b`) and add test-first RED assertions in `apps/api/test/shipment/{read,services-read,contracts}.test.cjs`.
8. (`v2`) Extend `ShipmentChargeSummary` (`shipment-read.port.ts`), `chargeSummary()` (`shipment.adapter.ts`), and `ShipmentChargeSummaryDto` (`shipment.dto.ts`); build `@nexora/api`, run `pnpm contracts:generate`, update strictly typed test-only fixture `apps/web/test/fixtures/retail-packages.ts` (`no` Web application/UI edits), and verify targeted GREEN + `pnpm contracts:check`.
9. (`v2`) Synchronize `docs/domains/shipments.md`, `docs/architecture/api-contract.md`, `docs/operations/testing.md`, and this task record.
10. (`v2`) Run full pinned verification (`@nexora/api test`, `retail-*.test.mjs`, `format:check`, `lint`, `test:lint`, `typecheck`, `contracts:check`, `docs:check`, `preflight:check`, `boundaries`, `git diff --check`), run independent read-only review, push to PR #69, verify hosted CI, and update PR #69 receipts without a self-referential commit.

## Acceptance

### Governance

- [x] `NEXORA-068` closed in Commit 1 (`01cc174`) per `TASK_WORKFLOW §1.7` without altering immutable snapshots or historical `FAIL` rows.
- [x] Remaining external acceptance criteria transferred cleanly without synthetic PASS claims.
- [x] `NEXORA-069` plan and immutable `v1` design snapshot (`SHA-256: 25406d1d5601295306791e3ec491996a8dc563742305940a9ae4c303eace5103`) bound before test/doc edits.

### Technical reconciliation

- [x] Approved thresholds `20 / 500 / 1000` verified in `reconciliation.test.cjs` & `uniship-runtime-config.test.cjs`.
- [x] Independent single-guard boundary tests verified for absolute count (`>20`), missing ratio (`>500 bps` using `currentlyVisible`), and observed drop (`>1000 bps` using `baseline.observed`).
- [x] Technical synthetic/disposable verification of first qualified `FULL` (`BASELINE_ESTABLISHED`), missing (`SUSPECTED_MISSING`), repeated missing (`CONFIRMED_MISSING`, int32 overflow protection), reappearance restore, no hard delete, mass-hide/zero-result guardrails, scope/fingerprint/version protections, atomicity/restricted roles, and Retail visibility/refresh/pagination verified in existing source/unit suites; hosted PR69 Sync Targeted signed PostgreSQL and Foundation browser receipts verified below; no live baseline claimed.

### Actual Development acceptance

- [x] Read-only Development Mode B runtime readiness checked and documented.
- [ ] External ID stability over repeated `FULL`, live cross-page consistency, external omission semantics, and mandatory 3-parcel warehouse milestone comparison (`NOT RUN / NOT VERIFIED` due to missing repeat `FULL`, >100 parcels, and `0` live `shipment_milestones`).
- [x] Stage 4 live activation remains OFF (`UNISHIP_RECONCILIATION_POLICY_JSON=` blank) until external gates and explicit operational authorization are satisfied; no trusted baseline established on live owner DB; zero `AUTO` jobs; test account preserved; primary account untouched.

### Service fee read projection (`v2`)

- [x] Shipment list (`GET /api/shipments`) returns all four service fee summaries (`insurance`, `counting`, `woodPacking`, `bubbleWrap`).
- [x] Shipment detail (`GET /api/shipments/:id`) returns identical four service fee summaries via `chargeSummary()`.
- [x] Reuses existing `ShipmentAmountSummary` and `chargeSummary()` (`NONE`/`SINGLE`/`MULTIPLE`).
- [x] Query count unchanged (no N+1, no SQL edits, empty page runs 0 child queries).
- [x] Missing/null fee (`NONE`/`null`/`null`) distinct from explicit `"0.00"` (`SINGLE`/`"0.00"`/currency).
- [x] `MULTIPLE` never sums amounts or picks a single line.
- [x] Service state (`serviceSummary`) remains independent of fee amount (`true`+`NONE`, `false`+actual fee, `null`+actual fee).
- [x] Legacy `hasInsurance`, `hasCounting`, `hasWoodPacking`, `hasBubbleWrap` semantics preserved (`deprecated: true`).
- [x] OpenAPI (`apps/api/openapi/openapi.json`) and SDK (`packages/sdk/src/generated/api.ts`) regenerated & `contracts:check` reproducible (`pass` after commit).
- [x] Backend regression tests (`read.test.cjs`, `services-read.test.cjs`, `contracts.test.cjs`) PASS test-first (RED -> GREEN).
- [x] Existing consumer compatibility verified (`pnpm typecheck` `10/10` + Web tests `162/162` PASS, synthetic fixture aligned without weakening types or editing Web application code).
- [x] No Frontend application code or UI changes (`RetailPackageTable.tsx`, `row.ts`, `response.ts`, CSS untouched).

### Delivery

- [x] Canonical docs synchronized (`configuration.md`, `external-gates-and-runbook.md`, `testing.md`, `shipments.md`, `api-contract.md`, `NEXORA-069`).
- [x] Required local targeted/static checks PASS; hosted CI (`Preflight`, `Foundation`, `Sync V1 targeted`) PASS on exact final HEAD (receipts recorded in PR description).
- [x] Independent `v2` read-only review performed & owner merge review preserved; zero out-of-scope changes; zero runtime/DB edits; zero backup/restore; no auto-merge.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

- (`v1`) Record owner-approved Uniship reconciliation threshold values (`maxNewlyMissing=20`, `maxMissingRatioBps=500`, `maxObservedDropRatioBps=1000`) as operational settings (not implicit production defaults and not yet activated on live Dev Mode B runtime) in `docs/operations/configuration.md` and canonical Stage 4 of `docs/tasks/evidence/NEXORA-058/external-gates-and-runbook.md`.
- (`v1`) Document the added approved-threshold boundary and single-guard isolation assertions in `docs/operations/testing.md`.
- (`v1`) Close `NEXORA-068` into `docs/tasks/completed/` (with relative link updates in `NEXORA-066` and `NEXORA-067`) and record `NEXORA-069` reuse audit, read-only Dev Mode B state, technical PASS receipts, and remaining external limitations here.
- (`v2`) Extend `ShipmentChargeSummary` / `ShipmentChargeSummaryDto` on Shipment Summary and Detail APIs with `insurance`, `counting`, `woodPacking`, and `bubbleWrap` (`ShipmentAmountSummary`, preserving `NONE`/`SINGLE`/`MULTIPLE`, legacy `has*` booleans, and `serviceSummary` independence) in `docs/domains/shipments.md`, `docs/architecture/api-contract.md`, regenerated `openapi.json`/`@nexora/sdk`, and `docs/operations/testing.md` (`no` Frontend/UI changes).

### Canonical owners

- `docs/operations/configuration.md`
- `docs/tasks/evidence/NEXORA-058/external-gates-and-runbook.md`
- `docs/operations/testing.md`
- `docs/domains/shipments.md`
- `docs/architecture/api-contract.md`
- `docs/tasks/completed/NEXORA-068-uniship-owner-runtime-and-data-acceptance.md`
- `docs/tasks/design-reviews/NEXORA-069-rev-2026-11-29-reconciliation-acceptance-v1.md`
- `docs/tasks/design-reviews/NEXORA-069-rev-2026-11-29-service-fee-projection-v2.md`
- `docs/tasks/active/NEXORA-069-uniship-reconciliation-acceptance.md`

### Documentation verification

`pnpm format:check`, `pnpm docs:check`, `pnpm preflight:check`, `pnpm test:docs`, `pnpm test:preflight`, and hosted `Preflight` + `Foundation`.

## Evidence

| Claim                                                                                           | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Date       | Result |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| NEXORA-068 closure and link synchronization                                                     | Commit `01cc174` moved `NEXORA-068` to `completed/`, updated `NEXORA-066`/`NEXORA-067` links, recorded PR #68 merge (`4f08de7b`) & CI receipts, preserved main `Foundation` `46215903756` failure, and bound `NEXORA-069`; `docs:check` & `preflight:check` PASS                                                                                                                                                                                                                                                                                                                                                                                                                                                    | 2026-11-29 | PASS   |
| Read-only Dev Mode B runtime inspection                                                         | Containers (`api`, `sync-worker`, `postgres`, `web`) healthy; `21/21` migrations; homogeneous `api`/`sync-worker` effective ENV (`SYNC_ENABLED=true`, `UNISHIP_LIVE_AUTHORIZED=true`, `MANUAL_ONLY`, policy SHA-256 `4dc98f7849b7`, `reconciliationBlank=true`); `1` `CONNECTED` connection, `1` 60m schedule, `1` `MANUAL` `FULL` `SUCCEEDED` job (`3a63d4ff-0cfd-437b-b4b1-685c314dcba2`, `fetched=2`, `applied=2`, `rejected=0`, `scan_observed_count=2`, `VALIDATED`, `SKIPPED / POLICY_NOT_CONFIGURED`), `0` `AUTO` jobs, `2` distinct `uniship-parcel-v1` identities, `2` visible `TO_ORIGIN_WAREHOUSE` shipments, `0` `shipment_milestones`, `nexora_sync` column-only visibility grants                     | 2026-11-29 | PASS   |
| Approved threshold & single-guard unit verification                                             | `node --test apps/api/test/shipment/reconciliation.test.cjs apps/api/test/uniship-runtime-config.test.cjs` `6/6` PASS: verified `approvedPolicy` (`20/500/1000`) across all 7 matrix scenarios (`400->400/399/380/379/200`, `observed=0` `ZERO_RESULT_ANOMALY`, `2->1` `SKIPPED`), isolated single-guard proofs (`500/20->APPLIED` vs `500/21->SKIPPED`, `200/10->APPLIED` vs `200/11->SKIPPED`, `380 visible / baseline 400 / missing 20->SKIPPED` vs `420/400/20->APPLIED`, `400/360/1->APPLIED` vs `400/359/1->SKIPPED`, observed increase clamped to 0), zero partial counts on `SKIPPED`, and strict JSON parse/freeze (`undefined` when blank); `pnpm --filter @nexora/api test` `305/305` (`51` suites) PASS | 2026-11-29 | PASS   |
| Canonical docs synchronized (`configuration.md`, `external-gates-and-runbook.md`, `testing.md`) | Recorded `2026-11-29` owner-approved `20/500/1000` operational settings (`not` implicit defaults, `UNISHIP_RECONCILIATION_POLICY_JSON` stays blank pending external gates & Stage 4 operational authorization) and `reconciliation.test.cjs` / `uniship-runtime-config.test.cjs` boundary coverage                                                                                                                                                                                                                                                                                                                                                                                                                  | 2026-11-29 | PASS   |
| Local static, contract, Retail & governance checks                                              | `format:check`, `lint`, `test:lint` (`70/70`), `typecheck` (`10/10` with `NODE_ENV=production API_INTERNAL_URL=http://api:4000`), `contracts:check`, `docs:check`, `preflight:check`, `node scripts/boundaries.mjs`, `git diff --check`, and `7` `retail-*.test.mjs` suites (`162/162`) all PASS on host Node `v24.16.0` / pnpm `10.34.6`                                                                                                                                                                                                                                                                                                                                                                           | 2026-11-29 | PASS   |
| Host Windows POSIX test environment errors (`test:docs` / `test:preflight`)                     | `pnpm test:docs` `9/10` (`1` Windows `EPERM` on temp linked-worktree `.git` write) and `pnpm test:preflight` `22/24` (`2` Windows `EPERM` on `symlinkSync`); test harness untouched; Linux hosted `Preflight` & `Foundation` authoritative                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | 2026-11-29 | FAIL   |
| Independent read-only audit & Guard 3 denominator refinement                                    | Independent read-only review found `0 P1`, `0 P2`, `2` non-blocking `P3` items; added Guard 3 `baseline.observed` denominator divergence boundary cases (`450/400/359/1->SKIPPED`, `350/400/360/1->APPLIED`) and re-ran targeted/static/doc/preflight checks `PASS`; owner merge review preserved                                                                                                                                                                                                                                                                                                                                                                                                                   | 2026-11-29 | PASS   |
| (`v2`) Causal RED for service fee projection                                                    | Before Backend edits: `node --test apps/api/test/shipment/read.test.cjs apps/api/test/shipment/services-read.test.cjs apps/api/test/shipment/contracts.test.cjs` yielded `6/9` PASS, `3` expected failures (`missing required insurance` in `contracts.test.cjs`, missing `insurance`/`counting`/`woodPacking`/`bubbleWrap` in `read.test.cjs` & `services-read.test.cjs`)                                                                                                                                                                                                                                                                                                                                          | 2026-11-29 | FAIL   |
| (`v2`) Service fee projection implementation, contracts, API/Web tests & full typecheck         | Extended `ShipmentChargeSummary` (`shipment-read.port.ts`), `chargeSummary()` (`shipment.adapter.ts`, unchanged SQL/query count), `ShipmentChargeSummaryDto` (`shipment.dto.ts`); regenerated `openapi.json` & `@nexora/sdk`; aligned synthetic test fixture `apps/web/test/fixtures/retail-packages.ts` (`0` Web app/UI edits). Post-edit GREEN: `read`/`services-read`/`contracts` `10/10`, `@nexora/api test` `308/308` (`51` suites), `7` `retail-*.test.mjs` `162/162`, `pnpm typecheck` `10/10` (with `NODE_ENV=production API_INTERNAL_URL=http://api:4000`), `docs/domains/shipments.md`, `docs/architecture/api-contract.md`, `docs/operations/testing.md` synced                                          | 2026-11-29 | PASS   |
| (`v2`) Independent read-only audit & contract-check boundary                                    | Independent read-only `v2` audit found `0 P1`, `0 P2`, `1` non-blocking `P3` (ordering of audit row vs checkbox); confirmed zero Web app/UI/SQL/normalizer edits, zero query-count increase (`7` list / `6` detail), strict `retail-packages.ts` fixture alignment, and `10/10` + `162/162` + `70/70` `test:lint` + `format`/`lint`/`docs`/`preflight` PASS; `pnpm contracts:check` verified post-commit                                                                                                                                                                                                                                                                                                            | 2026-11-29 | PASS   |

Note on local integration & Docker smoke: local `test:integration` (`sync-observation-integration.test.cjs`, `uniship-shipment-integration.test.cjs`, `uniship-runtime-integration.test.cjs`) and local Docker smoke scripts were `NOT RUN` against the host Dev Mode B stack to preserve owner runtime/volumes; hosted Linux `Sync V1 targeted PostgreSQL verification` and `Nexora foundation` execute these suites against isolated disposable CI containers.

## Remaining external verification limitations (outside Evidence table)

- **Live `uniship-parcel-v1` identity stability across repeated `FULL`**: `NOT VERIFIED` (only 1 live `FULL` job `3a63d4ff-0cfd-437b-b4b1-685c314dcba2` has run; no repeat `FULL` authorized or executed here).
- **Live cross-page consistency (>100 parcels)**: `NOT VERIFIED` (live test account currently contains `2` parcels on page 1 of `rowsPerPage=100`).
- **External omission/deletion & snapshot completeness semantics**: `NOT VERIFIED`.
- **Mandatory 3-parcel warehouse milestone timestamp comparison (`UTC+7 -> UTC -> Asia/Ho_Chi_Minh`)**: `NOT RUN / NOT VERIFIED` (`0` rows in `shipment_milestones` across the `2` live `Status=1` parcels).
- **Actual Stage 4 activation, live trusted baseline establishment, and natural live hide/restore**: `NOT RUN / NOT VERIFIED` (`UNISHIP_RECONCILIATION_POLICY_JSON` stays blank pending external gates and explicit operational authorization; `0` live baseline jobs; on a 2-parcel population, 1 missing = 50%/5000bps would legitimately trigger `SKIPPED / MASS_HIDE_THRESHOLD_EXCEEDED`).
- **Stage 5 `AUTOMATIC` scheduling**: `DEFERRED` (kept `MANUAL_ONLY`, `0` `AUTO` jobs).

## Closure by NEXORA-070 — 2026-11-29

COMPLETED/VERIFIED refers to the delivered technical reconciliation verification and
Backend fee projection, not unexecuted external acceptance. Remaining runtime fee
readback, repeated FULL/identity, cross-page/source/omission and three-parcel warehouse
gates, Stage4 qualified baseline/natural hide-restore and Stage5 AUTO acceptance
transfer to PLANNED [NEXORA-070](../active/NEXORA-070-uniship-automatic-sync-acceptance.md).
No missing external criterion becomes PASS. Test account retained; primary account,
cleanup, production HTTPS and backup/restore work remain outside this closure.

PR69 sourcee5baf1b012f50b86b0a79f646116e713f847c6bc merged at2026-11-29T04:30:41Z,
main7aff36c8bb61a1860c6438537b8e52029fe127a0. Actual PR checkout094f502e3301d3a94a7c1168aeb0c8a6f26fb968 observed in raw Sync/Foundation logs. All attempt1:
Preflight46223036534/job141221798515 PASS; Sync46223036557/job141221798656 PASS
(no unsigned skip, actual scoped AUTO and Nest API/Worker cases executed);
Foundation46223036515/job141221798487 PASS04:02:42Z–04:23:45Z, all required steps.
Post-merge main Preflight46225117958 PASS; Foundation46225117949 was still running
at closure inspection, no main PASS inferred from PR receipts.

Historical HTTP500 clarification: main-after68 run46215903756/job141199853356
failed RESTART_EXISTING_MFA_SESSION (expected200/actual500); PR69v1
run46219861987/job141211930987 failed EXPLICIT_ORIGIN_REPLACEMENT
(expected403/actual500). These are distinct assertions, not one repeated failure.
Final69 Foundation passed restart/session/assurance/replay at04:22:31.066Z and
explicit-Origin/Host negatives at04:22:47.396Z; this does not establish that all
intermittent HTTP500 causes are fixed. Old FAIL rows/snapshots/limitations remain.

| Claim                               | Evidence                                                                                                                                                                                                                       | Date       | Result |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- | ------ |
| Merged technical deliverable closed | PR69 merged7aff36c at04:30:41Z; sourcee5baf1b; verified exact-source Preflight46223036534, signed Sync46223036557 and Foundation46223036515 attempt1 PASS on checkout094f502e; external gates transferred070 without execution | 2026-11-29 | PASS   |
| Historical restart-session HTTP500  | Main-after68 Foundation46215903756/job141199853356; RESTART_EXISTING_MFA_SESSION expected200/actual500; not replaced by final69 success                                                                                        | 2026-11-29 | FAIL   |
| Historical explicit-Origin HTTP500  | PR69v1 Foundation46219861987/job141211930987; EXPLICIT_ORIGIN_REPLACEMENT expected403/actual500; exact exception cause not inferred                                                                                            | 2026-11-29 | FAIL   |
