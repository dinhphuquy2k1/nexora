# NEXORA-069 — Uniship Reconciliation Acceptance

## 1. Metadata

Task ID: NEXORA-069
Classification: SIGNIFICANT
Documentation Impact: REQUIRED
Plan revision: rev-2026-11-29-reconciliation-acceptance-v1
Reviewed baseline: 4f08de7b047463858edba0cf2f41d73caa99f274
Branch: feat/uniship-reconciliation-acceptance
Task Reference: docs/tasks/active/NEXORA-069-uniship-reconciliation-acceptance.md

## 2. Scope

Accept and verify the existing Nexora Shipment Missing Reconciliation implementation (`NEXORA-062`) against the single owner-approved threshold set (`maxNewlyMissing=20`, `maxMissingRatioBps=500`, `maxObservedDropRatioBps=1000`) and retained external acceptance gates transferred from closed `NEXORA-068`.

- Primary operational settings: keep Development Mode B running with the existing Uniship test account, `MANUAL_ONLY`, `SYNC_ENABLED=true`, `UNISHIP_LIVE_AUTHORIZED=true`, 60-minute schedule intent, and blank `UNISHIP_RECONCILIATION_POLICY_JSON=` unless all Stage 4 external gates and explicit operational authorization are satisfied.
- Out of scope: connecting the primary Uniship account (~400 parcels), deleting test-account credentials/data, Stage 5 `AUTOMATIC` scheduling, production/HTTPS deployment (`NEXORA-046`), new reconciliation engines, new API/SDK/schema/migrations, test-account-specific runtime branches or defaults, per-candidate `q` verification pipelines, or any backup/restore work.
- No production code changes are planned because read-only inspection confirmed zero defects in existing policy, infrastructure, runtime config, and Retail visibility code.

## 3. Canonical owners

- Domain invariants & visibility lifecycle: `docs/domains/shipments.md` (`FULL Sync visibility lifecycle — NEXORA-062`).
- Provider contract & safety boundary: `docs/integrations/uniship-portal-api.md` (`Missing reconciliation safety boundary — NEXORA-062`, `Confirmed Uniship status mapping`).
- Operations & configuration: `docs/operations/configuration.md` (`Controlled activation configuration — NEXORA-058`).
- Canonical activation runbook: `docs/tasks/evidence/NEXORA-058/external-gates-and-runbook.md` (Stages 2–6).
- Testing registry: `docs/operations/testing.md` (`FULL missing reconciliation verification — NEXORA-062`).
- Active task record & closure provenance: `docs/tasks/active/NEXORA-069-uniship-reconciliation-acceptance.md`, `docs/tasks/completed/NEXORA-068-uniship-owner-runtime-and-data-acceptance.md`.

## 4. Read-only inspection & baseline facts

Direct source and read-only Development Mode B runtime inspection on `4f08de7b047463858edba0cf2f41d73caa99f274` established:

1. **Production code (`zero defects`)**:
   - `apps/api/src/shipment/domain/shipment-reconciliation.ts`: `reconciliationPolicy()` validates exact three non-negative integer keys (`maxNewlyMissing <= 2147483647`, `maxMissingRatioBps <= 10000`, `maxObservedDropRatioBps <= 10000`), returning frozen policy or `undefined`. `decideShipmentReconciliation()` enforces ordered admission, validated scan, scope/fingerprint, policy presence, conflict, zero-result anomaly, baseline unavailability/establishment, three OR mass-hide guards (`f.newlyMissing > p.maxNewlyMissing || f.newlyMissing * 10000 > f.currentlyVisible * p.maxMissingRatioBps || Math.max(0, f.baseline.observed - f.currentObserved) * 10000 > f.baseline.observed * p.maxObservedDropRatioBps`), and int32 streak overflow (`nextMissingStreak()`).
   - `apps/api/src/shipment/infrastructure/shipment-reconciliation.ts` & `queries/shipment-reconciliation.queries.ts`: `createShipmentReconciler()` locks `sync_source_identities` (`ORDER BY s.id FOR UPDATE OF s`) then candidate `shipments` (`ORDER BY p.id FOR UPDATE OF p`), isolates by `owner_user_id`/`provider`/`external_account_id`/`SHIPMENT`/`uniship-parcel-v1`, selects compatible prior `baseline` (`SUCCEEDED`, `VALIDATED`, matching `reconciliation_version`, `BASELINE_ESTABLISHED`/`APPLIED`), and atomically updates only missing/hidden rows via `clock_timestamp()`, preserving `updated_at`, `last_synced_at`, children, history, customer, assignee, and note.
   - `apps/api/src/sync/infrastructure/uniship-sync.config.ts`, `uniship-runtime-policy.ts`, `uniship-sync.runtime.ts`: symmetric API/Worker ENV parsing, blank `UNISHIP_RECONCILIATION_POLICY_JSON` = disabled, non-empty invalid = fail-closed startup error without ENV value leakage, and `MANUAL_ONLY` blocks `AUTO` regardless of `sync_configs`.
   - `apps/api/src/shipment/infrastructure/uniship/uniship-full-scan.ts` & `uniship-shipment.provider.ts`: single immutable `UNISHIP_SCAN` definition (`GET /client/api/transition/`, `ecommerce=true`, `IsEcommerce=1`, `empty q`, `rowsPerPage=100`, `uniship-parcel-v1`, `FULL`). No per-candidate `q` verification exists.
2. **Existing test gap (`bounded unit coverage`)**:
   - `apps/api/test/shipment/reconciliation.test.cjs` currently uses `{ maxNewlyMissing: 5, maxMissingRatioBps: 5000, maxObservedDropRatioBps: 5000 }` and does not explicitly test the approved `20 / 500 / 1000` fixture policy, all 7 required boundary scenarios, or single-guard isolation (each guard breached individually while the other two pass, exact equality allowed, smallest +1 overshoot blocked, and `currentlyVisible` vs `baseline.observed` denominators).
   - `apps/api/integration/sync-observation-integration.test.cjs` (`fixtures/sync-observation-reconciliation.cjs`, `sync-observation-reconciliation-schema.cjs`), `apps/api/integration/uniship-shipment-integration.test.cjs`, `apps/api/integration/fixtures/uniship-runtime-activation.cjs`, `apps/web/test/retail-*.test.mjs`, and `scripts/retail-refresh-checks.mjs` already cover PostgreSQL lifecycle, atomicity, concurrency, role grants, CHECK constraints, and Retail visibility/refresh/pagination.
3. **Read-only Development Mode B runtime inspection**:
   - All four containers (`nexora-api-1`, `nexora-sync-worker-1`, `nexora-postgres-1`, `nexora-web-1`) are `healthy`. `21/21` migrations applied.
   - API and Sync Worker share homogeneous effective settings (`SYNC_ENABLED=true`, `UNISHIP_LIVE_AUTHORIZED=true`, `CARRIER_ACTIVE_KEY_VERSION=1`, `activationMode=MANUAL_ONLY`, policy SHA-256 prefix `4dc98f7849b7`, `reconciliationBlank=true`).
   - Database holds `1` `CONNECTED` `uniship` connection, `1` enabled 60m `SHIPMENT` schedule, `1` terminal job (`3a63d4ff-0cfd-437b-b4b1-685c314dcba2`, `MANUAL`, `FULL`, `SUCCEEDED`, `fetched=2`, `applied=2`, `rejected=0`, `scan_observed_count=2`, `scan_integrity_status=VALIDATED`, `reconciliation_status=SKIPPED`, `reconciliation_reason=POLICY_NOT_CONFIGURED`), `0` `AUTO` jobs, `2` distinct `uniship-parcel-v1` source identities, `2` visible `TO_ORIGIN_WAREHOUSE` shipments (`missing_streak=0`), `0` `shipment_milestones`, and strict `nexora_sync` column-only `UPDATE(sync_hidden_at, missing_streak)` grants.
   - **External gate verdict**: Live repeated-FULL `uniship-parcel-v1` stability, live cross-page traversal (>100 parcels), external omission semantics, and mandatory 3-parcel warehouse milestones (`0` milestones across `2` parcels) remain `NOT RUN / NOT VERIFIED`. Therefore Stage 4 live activation MUST remain OFF (`UNISHIP_RECONCILIATION_POLICY_JSON=` blank) at this checkpoint.

## 5. Reuse audit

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

## 6. Alternatives

- **Modify production thresholds as defaults**: Rejected. Violates owner decision and `NEXORA-062` safety boundary (`POLICY_NOT_CONFIGURED` when blank).
- **Create a new test suite for NEXORA-069**: Rejected. Project convention requires extending existing table-driven tests (`reconciliation.test.cjs`, `uniship-runtime-config.test.cjs`).
- **Force Stage 4 live activation without repeated FULL / 3-parcel warehouse gates / operational authorization**: Rejected. Violates `NEXORA-058` runbook Stage 3–4 gates and prompt scope.

## 7. Selected design and interfaces

Zero changes to production TypeScript interfaces, OpenAPI contracts, `@nexora/sdk`, Prisma schema, migrations, Compose templates, or `.env.example`.

Test additions in `apps/api/test/shipment/reconciliation.test.cjs` & `apps/api/test/uniship-runtime-config.test.cjs`:

- Fixture constant `approvedPolicy = { maxNewlyMissing: 20, maxMissingRatioBps: 500, maxObservedDropRatioBps: 1000 }` (explicitly documented as test-fixture only).
- Scenarios covering:
  1. Required 7 scenarios: `(400,400,400,0)->APPLIED`, `(400,400,399,1)->APPLIED`, `(400,400,380,20)->APPLIED`, `(400,400,379,21)->SKIPPED`, `(400,400,200,200)->SKIPPED`, `(eligible>0,0)->ZERO_RESULT_ANOMALY`, `(2,2,1,1)->SKIPPED`.
  2. Single-guard isolation (each guard tested independently while the other two are well within threshold):
     - Absolute guard only: `500 visible, baseline 500, observed 480, newlyMissing 20 -> APPLIED`; `500 visible, baseline 500, observed 479, newlyMissing 21 -> SKIPPED` (`21/500 = 4.2% <= 5%`, drop `4.2% <= 10%`).
     - Missing-ratio guard only + `currentlyVisible` denominator: `200 visible, baseline 200, observed 190, newlyMissing 10 -> APPLIED` (5.00% exact); `200 visible, baseline 200, observed 189, newlyMissing 11 -> SKIPPED` (`11 <= 20`, drop `5.5% <= 10%`, missing ratio `5.5% > 5%`); `380 visible, baseline 400, observed 380, newlyMissing 20 -> SKIPPED` (`20 <= 20`, drop `5% <= 10%`, `20/380 = 5.26% > 5%` proves denominator is `currentlyVisible`, not `baseline.observed`).
     - Observed-drop guard only + `baseline.observed` denominator: `400 visible, baseline 400, observed 360, newlyMissing 1 -> APPLIED` (drop `10.00%` exact); `400 visible, baseline 400, observed 359, newlyMissing 1 -> SKIPPED` (`1 <= 20`, `1/400 = 0.25% <= 5%`, drop `10.25% > 10%`).
  3. Zero partial visibility counts (`newlyHidden=0, restored=0, stillMissing=0`) verified on every `SKIPPED` result.
- Config parsing test in `uniship-runtime-config.test.cjs`: verify `JSON.stringify(approvedPolicy)` parses to frozen `reconciliation` object while blank/undefined stays `undefined`.

## 8. Security and concurrency

- Preserve `UNISHIP_RECONCILIATION_POLICY_JSON=` blank by default and in templates; no implicit production defaults, no hardcoded account values, no `.env` or secret exposure in Git or logs.
- Existing `FOR UPDATE OF s` (`sync_source_identities`) -> `FOR UPDATE OF p` (`shipments`) deterministic lock order, 15s transaction bounds, lease/takeover fencing, and `nexora_sync` column-only grants remain untouched.
- Development runtime keeps `MANUAL_ONLY` and 60-minute schedule intent; zero `AUTO` jobs permitted.

## 9. Compatibility and DDD

- Tactical DDD ownership remains intact (`Shipment` domain owns visibility policy and `sync_hidden_at`/`missing_streak`; `Sync` engine owns fencing/orchestration; infrastructure owns scoped SQL).
- No new aggregate, value object, port, endpoint, migration, or cross-domain import.

## 10. Verification-first plan

1. Commit 1: Close `NEXORA-068` into `docs/tasks/completed/`, update links, seed `PLANNED` `NEXORA-069`.
2. Format & SHA-256 hash this snapshot (`v1`), bind `NEXORA-069` plan/design snapshot in `docs/tasks/active/NEXORA-069-uniship-reconciliation-acceptance.md`.
3. Add threshold-boundary unit assertions in `apps/api/test/shipment/reconciliation.test.cjs` and `apps/api/test/uniship-runtime-config.test.cjs` (note: since production logic already passes the approved thresholds, verify test failure sensitivity cleanly if helpful or confirm deterministic test assertions against built dist without mutating production code).
4. Synchronize canonical docs (`docs/operations/configuration.md`, `docs/tasks/evidence/NEXORA-058/external-gates-and-runbook.md`, `docs/operations/testing.md`, and `docs/tasks/active/NEXORA-069-uniship-reconciliation-acceptance.md`).
5. Run pinned verification: `pnpm --filter @nexora/api build`, `node --test apps/api/test/shipment/reconciliation.test.cjs apps/api/test/uniship-runtime-config.test.cjs`, `pnpm --filter @nexora/api test`, `pnpm --filter @nexora/web test`, `pnpm format:check`, `pnpm lint`, `pnpm test:lint`, `pnpm typecheck`, `pnpm contracts:check`, `pnpm docs:check`, `pnpm preflight:check`, `node scripts/boundaries.mjs`, `git diff --check` (honestly noting Windows EPERM on `test:docs`/`test:preflight` and local signed PostgreSQL integration requirements vs hosted `Sync Targeted` & `Foundation`).
6. Independent read-only review (or record limitation if unavailable and hand over to owner review), push branch, create PR bound to `NEXORA-069` & snapshot `v1` SHA-256, verify hosted CI (`Preflight`, `Foundation`, `Sync V1 targeted`) on exact final HEAD, record CI receipts in PR body without creating a self-referential commit.

## 11. Governance and delivery

- Task remains `Status: VERIFICATION PENDING`, `Capability: IMPLEMENTED`, `Verification: PARTIALLY VERIFIED` at completion because external source stability, cross-page traversal, 3-parcel warehouse milestones, and natural Stage 4 live hide/restore remain unexecuted/unverified in live data.
- Never self-merge; never push secrets/PII; preserve historical FAIL rows and immutable snapshots.

## 12. Stop conditions

- Stop if any existing test uncovers an actual production defect in threshold, lifecycle, atomicity, or Retail visibility -> record defect cause & update plan before any production edit.
- Stop before modifying live `.env` or running live Sync Jobs; report Stage 4 checkpoint honestly with exact remaining gates and owner authorization boundary.
- Stop after three consecutive unresolved failures in any check/CI step and report exact diagnostics.
