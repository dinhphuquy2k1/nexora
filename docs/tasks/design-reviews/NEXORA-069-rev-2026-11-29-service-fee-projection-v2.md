# NEXORA-069 v2 — Extend Shipment Service Fee Read Projection

## 1. Metadata

Task ID: NEXORA-069
Classification: SIGNIFICANT
Documentation Impact: REQUIRED
Plan revision: rev-2026-11-29-service-fee-projection-v2
Reviewed baseline: 2be467701b3efa3ff225e71cefe61ea0cd013e79
Branch: feat/uniship-reconciliation-acceptance
Task Reference: docs/tasks/active/NEXORA-069-uniship-reconciliation-acceptance.md
Prior immutable snapshot: docs/tasks/design-reviews/NEXORA-069-rev-2026-11-29-reconciliation-acceptance-v1.md (`SHA-256: 25406d1d5601295306791e3ec491996a8dc563742305940a9ae4c303eace5103`)

## 2. Material revision scope

Extend `NEXORA-069` on active PR #69 to expose the exact amount summaries of the four service fee categories (`insurance`, `counting`, `woodPacking`, `bubbleWrap`) inside the existing `ShipmentChargeSummary` read projection on both Shipment Summary (`GET /api/shipments`) and Shipment Detail (`GET /api/shipments/:id`), plus regenerated OpenAPI and `@nexora/sdk` artifacts.

- **Backend + Contracts/SDK only**: no changes to Web application code (`apps/web/features/**`, `apps/web/app/**`, `packages/ui/**`), CSS, Retail UI columns, `serviceSummary`, `uniship-normalizer.ts`, `UnishipShipmentProcessor`, Shipment persistence, PostgreSQL schema/migrations, SQL queries, query count, Reconciliation policy (`20 / 500 / 1000`), runtime `.env`, or live owner data.
- **Typed fixture compatibility delta (non-application test fixture)**: read-only inspection confirmed `apps/web/features/retail-packages/response.ts` ignores additive `chargeSummary` fields, while `apps/web/test/fixtures/retail-packages.ts` (`REFERENCE_DETAILS: ShipmentDetail[]`) is strictly typed against `@nexora/sdk` `ShipmentChargeSummaryDto`. Adding required `insurance`, `counting`, `woodPacking`, and `bubbleWrap` properties to `ShipmentChargeSummaryDto` requires updating only that synthetic test fixture (`apps/web/test/fixtures/retail-packages.ts`, never imported by production) to populate the four properties consistently with its existing synthetic `charges` array, without altering Web application code or weakening DTO requiredness.

## 3. Canonical owners

- Domain read contract: `docs/domains/shipments.md` (`Retail list data contract — NEXORA-051`, `Independent service facts — NEXORA-055`).
- API contract: `docs/architecture/api-contract.md` (`Shipment list extensions — NEXORA-051`, `Shipment service contract — NEXORA-055`).
- Provider mapping boundary: `docs/integrations/uniship-portal-api.md` (normalizer unchanged).
- Testing registry: `docs/operations/testing.md`.
- Task record: `docs/tasks/active/NEXORA-069-uniship-reconciliation-acceptance.md`.

## 4. Read-only inspection facts

1. `apps/api/src/shipment/infrastructure/uniship/uniship-normalizer.ts` already maps `GuaranteeAmountVND -> INSURANCE`, `CheckFeeVND -> COUNTING`, `FragileFeeVND -> WOOD_PACKING`, `FoamFeeVND -> BUBBLE_WRAP` independently of `IsGuarantee/IsCheck/IsFragileGoods/IsFoam -> shipment_services`.
2. `apps/api/src/shipment/application/shipment-read.port.ts` (`ShipmentChargeSummary`) defines `unitPrice`, `domesticShipping` (`ShipmentAmountSummary`) and legacy `hasInsurance`, `hasCounting`, `hasWoodPacking`, `hasBubbleWrap` (`boolean`).
3. `apps/api/src/shipment/infrastructure/shipment.adapter.ts`:
   - `list()` already runs one grouped query on `shipment_charges` (`GROUP BY shipment_id, charge_code`) returning `{ shipmentId, chargeCode, count, amount, currency }` for all charge codes on non-empty pages (0 child queries when page is empty).
   - `get()` already queries `shipment_charges` with `count(*) OVER (PARTITION BY charge_code)::int AS count` ordered by `line_no`.
   - Both `list()` and `get()` pass rows to `chargeSummary()` which already implements `amount(code)` (`NONE`, `SINGLE`, `MULTIPLE`) without floating-point math, summing, or currency conversion.
4. `apps/api/src/shipment/presentation/shipment.dto.ts` (`ShipmentChargeSummaryDto`) uses `@ApiProperty({ type: () => ShipmentAmountSummaryDto })` and marks `has*` fields `deprecated: true`.
5. Web consumer compatibility: `apps/web/features/retail-packages/response.ts` (`isSummary`) only reads `unitPrice`, `domesticShipping`, and `has*`, tolerating extra fields cleanly; `apps/web/test/fixtures/retail-packages.ts` constructs `REFERENCE_DETAILS: ShipmentDetail[]` and requires matching the four new `ShipmentChargeSummaryDto` properties once `@nexora/sdk` regenerates.

## 5. Reuse audit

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

## 6. Alternatives

- **Make the 4 new DTO fields optional (`@ApiPropertyOptional`)**: Rejected. Section 5 & Section 8 specify required `ShipmentAmountSummaryDto` properties on `ShipmentChargeSummaryDto`, matching `unitPrice` and `domesticShipping` (`@ApiProperty` without optionality).
- **Add new endpoint or modify SQL**: Rejected. Existing `list()` grouped query and `get()` window query already fetch all `chargeCode` values and counts.

## 7. Selected design and interfaces

1. `apps/api/src/shipment/application/shipment-read.port.ts` (`ShipmentChargeSummary`):
   Add `insurance: ShipmentAmountSummary;`, `counting: ShipmentAmountSummary;`, `woodPacking: ShipmentAmountSummary;`, `bubbleWrap: ShipmentAmountSummary;` alongside unchanged `unitPrice`, `domesticShipping`, `hasInsurance`, `hasCounting`, `hasWoodPacking`, `hasBubbleWrap`.
2. `apps/api/src/shipment/infrastructure/shipment.adapter.ts` (`chargeSummary`):
   Return `insurance: amount(C.INSURANCE)`, `counting: amount(C.COUNTING)`, `woodPacking: amount(C.WOOD_PACKING)`, `bubbleWrap: amount(C.BUBBLE_WRAP)` using existing `amount(code)` and canonical `ShipmentChargeCode`. Keep SQL queries, locking, owner scoping, visibility filters, and transaction boundaries completely untouched.
3. `apps/api/src/shipment/presentation/shipment.dto.ts` (`ShipmentChargeSummaryDto`):
   Add four `@ApiProperty({ type: () => ShipmentAmountSummaryDto })` fields: `insurance!`, `counting!`, `woodPacking!`, `bubbleWrap!`.
4. Regenerate OpenAPI & SDK (`pnpm contracts:generate`): updates `apps/api/openapi/openapi.json` and `packages/sdk/src/generated/api.ts`.
5. Test-only fixture alignment (`apps/web/test/fixtures/retail-packages.ts`):
   Compute the 4 fee amount summaries from `p.hasInsurance`/`p.hasInspection`/`p.hasWoodenCrate`/`p.hasBubbleWrap` consistently with `charges` lines (`"0.00"`/`"CNY"` if true, else `NONE`/`null`/`null`), with zero changes to Web application source (`apps/web/features/**`, `apps/web/app/**`).

## 8. Security and concurrency

- Unchanged `FOR UPDATE` on `users` owner row inside `ShipmentAdapter.transaction()`, `sync_hidden_at IS NULL`, `owner_user_id = ${owner}::uuid`, `NOT_FOUND` for foreign/hidden IDs, and no-store responses.
- No sensitive provider payload, plaintext credentials, or UI changes introduced.

## 9. Compatibility and DDD

- Additive response fields only; `unitPrice`, `domesticShipping`, `hasInsurance`, `hasCounting`, `hasWoodPacking`, `hasBubbleWrap`, `serviceSummary`, error envelopes, query params, and HTTP statuses remain unchanged.
- Read-model projection remains strictly aggregate-hydration-free inside `ShipmentAdapter`; Domain write invariants and `UnishipShipmentNormalizer` remain untouched.

## 10. Verification-first plan

1. Commit `v2` snapshot (formatted & raw SHA-256 bound) and updated `NEXORA-069` plan (`Status: IN PROGRESS`) before editing code/tests.
2. Add test-first RED assertions across `apps/api/test/shipment/read.test.cjs`, `apps/api/test/shipment/services-read.test.cjs`, and `apps/api/test/shipment/contracts.test.cjs` covering: all 4 codes (`INSURANCE`, `COUNTING`, `WOOD_PACKING`, `BUBBLE_WRAP`), `NONE`, explicit `"0.00"` `SINGLE`, nonzero `SINGLE`, `MULTIPLE` (null/null, no sum), service/fee independence (`true`+`NONE`, `false`+actual fee, `null`+actual fee), `list` & `get` consistency, legacy `has*` unchanged, multiple shipments without N+1 (`calls.length === 7`, `ANY(` count `=== 4`), empty page zero child queries, wrong owner `UNAUTHORIZED`/`NOT_FOUND`, hidden shipment `NOT_FOUND`, and OpenAPI/SDK schema checks. Run RED (`node --test ...`) before production edits.
3. Implement `shipment-read.port.ts`, `shipment.adapter.ts`, `shipment.dto.ts`; build `@nexora/api`; run `pnpm contracts:generate`; update `apps/web/test/fixtures/retail-packages.ts` if needed for strict `@nexora/sdk` typing; verify targeted tests GREEN.
4. Synchronize `docs/domains/shipments.md`, `docs/architecture/api-contract.md`, `docs/operations/testing.md`, and `docs/tasks/active/NEXORA-069-uniship-reconciliation-acceptance.md`.
5. Run pinned checks: `node --test apps/api/test/shipment/{read,services-read,contracts}.test.cjs`, `pnpm --filter @nexora/api test`, `node --test apps/web/test/retail-*.test.mjs`, `pnpm contracts:check`, `pnpm format:check`, `pnpm lint`, `pnpm test:lint`, `NODE_ENV=production API_INTERNAL_URL=http://api:4000 pnpm typecheck`, `pnpm docs:check`, `pnpm preflight:check`, `node scripts/boundaries.mjs`, `git diff --check` (noting Windows-only `test:docs`/`test:preflight` EPERM).
6. Independent read-only review (P1/P2/P3), commit, push to PR #69, verify hosted CI (`Preflight`, `Sync V1 targeted`, `Foundation`), and record exact receipts in PR #69 description without a self-referential commit.

## 11. Governance and delivery

- Preserve `NEXORA-069-rev-2026-11-29-reconciliation-acceptance-v1.md` and `NEXORA-069` historical `v1` Evidence rows (including Windows EPERM `FAIL` row).
- Keep `NEXORA-069` at `Status: VERIFICATION PENDING`, `Capability: IMPLEMENTED`, `Verification: PARTIALLY VERIFIED` at handoff because external Stage 3/4 Uniship acceptance remains `NOT RUN / NOT VERIFIED`.
- Never touch Retail UI, runtime `.env`, owner DB, or auto-merge.

## 12. Stop conditions

- Stop if unexpected Web consumer incompatibility arises outside typed synthetic test fixtures (`apps/web/test/fixtures/retail-packages.ts`) -> report before touching Web application code.
- Stop after 3 consecutive unresolved failures in build, contracts, typecheck, or CI.
