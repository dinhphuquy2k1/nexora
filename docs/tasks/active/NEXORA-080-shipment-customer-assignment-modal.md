# NEXORA-080 — Shipment Customer Assignment Modal Shell & Visual Implementation

Status: IN PROGRESS
Capability: IMPLEMENTED (Task 01 modal shell & presentation; Tasks 02–05 planned)
Verification: PARTIALLY VERIFIED

## Scope

Execute **Task 00 (Pre-code Design Review & Component Inventory)** and **Task 01 (Modal Shell & Visual Implementation)** for single-shipment Customer Assignment (`assign` and `reassign` modes) on the Retail Packages workflow, closing merged `NEXORA-079` under Rule A (`TASK_WORKFLOW.md §1.7`). Tasks 02–05 (`CustomerPicker`, Assignment Mutation, Retail Table Integration, Final E2E/CI) are planned and scoped with acceptance contracts in [Snapshot v1](../design-reviews/NEXORA-080-rev-2026-12-05-shipment-customer-assignment-modal-v1.md) and remain strictly excluded from Task 01 implementation.

## Design Review & Reuse Decision

Task ID: NEXORA-080
Classification: SIGNIFICANT
Plan revision: rev-2026-12-05-shipment-customer-assignment-modal-v1
Reviewed baseline: 39b7a893c1a5051386f5daf4396f8c9a45edd730
Design Snapshot: docs/tasks/design-reviews/NEXORA-080-rev-2026-12-05-shipment-customer-assignment-modal-v1.md
Design SHA-256: 427e2f0e2ed7da840cd0e5e87a63bc1cbd091a016ca783399ac6a0de7d075b60

| Component                      | Existing implementations                                                                            | Domain owner           | Reuse alternatives                                      | Selected approach                                                                                                                                                        | Rationale                                                                                                                             | Risks                                             | Verification                                                                                |
| ------------------------------ | --------------------------------------------------------------------------------------------------- | ---------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Modal shell & focus return     | `packages/ui/src/Overlay.tsx`, `apps/web/features/retail-packages/RetailPackageDialog.tsx`          | Shared UI / Retail Web | Custom fixed modal vs `Overlay` + `RetailPackageDialog` | Add `size?: "detail" \| "compact"` (default `"detail"`) on `RetailPackageDialog` using `.packageOverlayCompact` (`520px`)                                                | Retains native `<dialog>` top layer, inert backdrop, Tab containment, and trigger focus return without affecting `860px` detail modal | CSS specificity or detail modal regression        | Unit, detail regression screenshot, Chromium CDP (`MOD01`–`MOD08`, `INT10`)                 |
| Dark header close button       | `packages/ui/src/Controls.tsx`, `Controls.module.css` (`primary`, `secondary`, `ghost`, `emphasis`) | Shared UI (`Tier A`)   | Raw `<button>` vs Shared `Button` variant               | Add `"ghost-on-dark"` to `ButtonVariant` with transparent fill, `--color-text-on-dark-muted`, `--color-surface-on-dark-hover`, `--focus-ring-on-dark`                    | Keeps 36/40/48 px sizing, disabled opacity `0.65`, reduced-motion, and focus behavior unified across Shared UI                        | Regressing existing button variants or CSS policy | `control-sizes.test.mjs`, `form-control-contracts.test.mjs`, Chromium CDP (`HDR09`–`HDR12`) |
| Assignment modal content       | `PackageDetailDrawer.tsx` (summary), ZIP `CustomerAssignmentModal.tsx`                              | Retail Web (`Tier C`)  | Generic slot modal vs controlled feature component      | New `CustomerAssignmentModal.tsx` + `.module.css` consuming `Pick<RetailRow, ...>`, deriving mode from `customerId`, and using semantic `<dl>` + `CustomerStatus.ACTIVE` | Preserves presentation-only boundary before Task 02–04 API/UI integration with zero domain/type duplication                           | Stale confirmation across selection change        | Unit + fixture Chromium acceptance (`SUM01`–`ACT12`, `RE01`–`RE09`)                         |
| Customer picker slot (Task 01) | `packages/ui/src/SearchableCombobox.tsx`, `searchable-combobox-reference.*`                         | Shared UI (`Tier A`)   | Re-implement selector vs reuse `SearchableCombobox`     | Pass actual `SearchableCombobox` through Task 01 `picker` slot in fixture (Task 02 replaces with Production `CustomerPicker`)                                            | Preserves `v9` visual and `v11`/`v12`/`v13` async/portal contracts untouched                                                          | Portal clipping or fake metadata leak             | Chromium portal, focus, and keyboard tests (`PICK01`–`PICK12`, `INT01`–`INT09`)             |
| Confirmation & actions         | `Checkbox` & `Button` in `packages/ui/src/Controls.tsx`                                             | Shared UI (`Tier A`)   | Copy `CustomCheckbox` vs Shared `Checkbox`              | Reuse Shared `Checkbox` (with reset effect on customer/shipment change) and Shared `Button` (`secondary` / `primary`)                                                    | Native accessibility, exact 16 px indicator / 36 px target, and consistent disabled contract                                          | Missing confirmation reset or busy dismissal      | State transition & dismissal guard assertions (`ACT05`–`ACT12`, `RE04`–`RE09`)              |

See [Design Snapshot v1](../design-reviews/NEXORA-080-rev-2026-12-05-shipment-customer-assignment-modal-v1.md) for the complete Group A–H Component Inventory, exact token mappings, intentional differences (`accountName`, `accountUsername`, disabled opacity `0.65`, typography), and planned Task 02–05 contracts.

## Domain Invariants and Tactical DDD boundaries

`CustomerAssignmentModal` belongs to Retail Web Tier C presentation (`apps/web/features/retail-packages/`) and owns zero persistence logic, synthetic APIs, or duplicated Customer/Shipment DTOs. Mode derives strictly from `shipment.customerId === null ? "assign" : "reassign"`. Eligibility enforces `CustomerStatus.ACTIVE` from `@nexora/shared`, rejects same-customer reassignment, requires explicit unchecked-by-default `confirmed` confirmation in reassign mode (resetting on customer ID, shipment ID, or current customer changes), never turns missing `customer` projection with non-null `customerId` into `"Chưa liên kết"`, and blocks all dismissal paths (`Escape`, backdrop, Cancel, Close) while `busy === true`. Shared `Button` (`ghost-on-dark`) in `packages/ui` remains completely domain-agnostic.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

- Close merged `NEXORA-079` under Rule A (`TASK_WORKFLOW.md §1.7`) in `docs/tasks/completed/NEXORA-079-shared-searchable-combobox.md` and link remaining manual mobile virtual keyboard and screen-reader checks in `docs/tasks/active/NEXORA-047-frontend-reference-acceptance.md`.
- Document Shared `Button` `"ghost-on-dark"` variant in `docs/architecture/reusable-components.md` and `docs/architecture/design-system.md`.
- Document `CustomerAssignmentModal` fixture and Chromium acceptance checks in `docs/operations/testing.md`.

### Canonical owners

`docs/architecture/reusable-components.md`, `docs/architecture/design-system.md`, and `docs/operations/testing.md`.

### Documentation verification

Execute `pnpm docs:check`, `pnpm preflight:check`, `pnpm --filter @nexora/ui test`, and `node --test apps/web/test/form-control-contracts.test.mjs apps/web/test/shared-ui.test.mjs`.

## Evidence

| Claim                                                                        | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                           | Date       | Result |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Task 00 baseline, ZIP digest & v1 design snapshot                            | `origin/main` = `39b7a893c1a5051386f5daf4396f8c9a45edd730`, ZIP SHA-256 verified = `3bf264fd3234c874a6f3050a4659c7baef3006a4860df47c484f71195e701588`, Snapshot v1 SHA-256 = `427e2f0e2ed7da840cd0e5e87a63bc1cbd091a016ca783399ac6a0de7d075b60`                                                                                                                                                                                                    | 2026-12-05 | PASS   |
| Shared `ghost-on-dark` Button & `@nexora/ui` suite                           | `pnpm --filter @nexora/ui typecheck` & `pnpm --filter @nexora/ui test` (53/53 tests across 8 suites, including `packages/ui/test/controls-ghost-on-dark.test.mjs`) on host and Docker `quality`                                                                                                                                                                                                                                                    | 2026-12-05 | PASS   |
| Web typecheck, CSS policy & Retail modal tests                               | `API_INTERNAL_URL=http://127.0.0.1:4000 pnpm --filter @nexora/web typecheck` & `node --test apps/web/test/form-control-contracts.test.mjs apps/web/test/shared-ui.test.mjs apps/web/test/control-sizes.test.mjs apps/web/test/retail-packages.test.mjs` (68/68 tests across 9 suites) on host and Docker `quality`                                                                                                                                 | 2026-12-05 | PASS   |
| Repo gates (`format`, `lint`, `test:lint`, `docs`, `preflight`, `contracts`) | `pnpm format:check`, `pnpm lint`, `pnpm test:lint` (70/70 across 9 suites), `pnpm docs:check`, `pnpm preflight:check`, `pnpm contracts:check`                                                                                                                                                                                                                                                                                                      | 2026-12-05 | PASS   |
| Actual-component fixture & Chromium visual/interaction checks                | Built via `node scripts/build-retail-fixture.mjs artifacts/customer-assignment-modal-fixture apps/web/test/fixtures/customer-assignment-modal-entry.tsx` (host + Docker `quality`) and verified via `node scripts/customer-assignment-modal-checks.mjs artifacts/customer-assignment-modal-fixture artifacts/customer-assignment-modal` (13 screenshots, computed styles, keyboard/Escape/focus-return/reassign/mobile/860px regression, 0 errors) | 2026-12-05 | PASS   |

## Remaining Checks

Physical mobile virtual keyboards, manual screen-reader sessions (`NVDA`/`VoiceOver`/`TalkBack`), hosted CI runs on the pushed PR, and Tasks 02–05 integration checks remain outside Task 01 automated verification (`NOT TESTED`).
