# NEXORA-079 — Shared SearchableCombobox with Base UI Foundation

Status: VERIFICATION PENDING
Capability: IMPLEMENTED
Verification: PARTIALLY VERIFIED

## Scope

Introduce domain-agnostic `SearchableCombobox<T>` inside `@nexora/ui` (`packages/ui`) backed by `@base-ui/react@1.9.0`, supporting server-controlled search/filtering, native `IntersectionObserver` infinite scroll (`useComboboxLoadMore`), custom item and selected identity presentation, native `<dialog>` (`Overlay`) top-layer compatibility, and Design System token alignment. Close merged tasks NEXORA-076 and NEXORA-077 under Rule A. Customer Picker and Customer Assignment workflows remain strictly out of scope.

## Design Review & Reuse Decision

Task ID: NEXORA-079
Classification: SIGNIFICANT
Plan revision: rev-2026-12-04-searchable-combobox-v2
Reviewed baseline: 8606a520cf443f9f68107924a239ea467cb25b3d
Design Snapshot: docs/tasks/design-reviews/NEXORA-079-rev-2026-12-04-searchable-combobox-v2.md
Design SHA-256: c04efcd8d2d53995ea50c87853503c5122279bd22ab6db6e3ea92f07a9706f4e

| Component                    | Existing implementations                                              | Domain owner            | Reuse alternatives                                | Selected approach                                                                                  | Rationale                                                           | Risks                                 | Verification                                         |
| ---------------------------- | --------------------------------------------------------------------- | ----------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------- | ---------------------------------------------------- |
| Combobox interactive core    | `SearchInput.tsx`, native `Select` in `Controls.tsx`                  | Shared UI (`Tier A`)    | Hand-rolled controller vs `@base-ui/react`        | Encapsulate `@base-ui/react@1.9.0` `Combobox` in `packages/ui/src/SearchableCombobox.tsx`          | Avoids fragile ARIA active-descendant, IME, and flip positioning    | External filtering and input resets   | Compatibility spike, unit tests, Chromium CDP        |
| Control sizing & token layer | `apps/web/styles/tokens.css`, `Controls.module.css`                   | Design System           | Copy `Controls.module.css` vs consume root tokens | Consume canonical semantic `--control-*` and `--color-*` tokens in `SearchableCombobox.module.css` | Preserves single token authority and CSS policy compliance          | Raw color or fallback lint failure    | `form-control-contracts.test.mjs`, runtime overrides |
| Vector icons                 | `lucide-react@0.546.0` in `apps/web/package.json`                     | Shared UI (`Tier A`)    | SVG copies vs pinned dependency                   | Declare `lucide-react: "0.546.0"` in `packages/ui/package.json` dependencies                       | Prevents undeclared dependency leakage; keeps existing pin          | React peer/tree-shaking drift         | `pnpm install --frozen-lockfile`, `typecheck`        |
| Native modal containment     | `packages/ui/src/Overlay.tsx` (`dialog.showModal()`)                  | Shared UI (`Tier A`)    | Replace `Overlay` vs scoped portal container      | Pass enclosing `<dialog>` (`closest("dialog")`) as `Combobox.Portal container`                     | Keeps top layer and native inert behavior without rewriting Overlay | `Overlay` Tab trap or Escape conflict | Compatibility spike & Chromium modal tests           |
| Infinite scroll pagination   | None in `packages/ui` or `apps/web/components`                        | Shared UI (`Tier A`)    | Third-party scroller vs native observer           | Custom `useComboboxLoadMore.ts` (`IntersectionObserver` on viewport + synchronous lock)            | Zero extra packages; prevents duplicate page requests               | Stale closure or repeated trigger     | Fixture 1,000-row race, retry & reset tests          |
| Browser test & bundle runner | `scripts/build-retail-fixture.mjs`, `pager-filter-browser-checks.mjs` | Test infra (`scripts/`) | New test runner vs existing CDP harness           | Add `searchable-combobox-entry.tsx` and `searchable-combobox-browser-checks.mjs`                   | Reuses webpack fixture builder and Node WebSocket CDP               | Fixture path mismatch in CI           | Chromium CDP acceptance across desktop & mobile      |

See [v1 design snapshot](../design-reviews/NEXORA-079-rev-2026-12-04-searchable-combobox-v1.md) and [v2 design snapshot](../design-reviews/NEXORA-079-rev-2026-12-04-searchable-combobox-v2.md) for the exact public interfaces, external filtering rules, and option sizing contract.

## Domain Invariants and Tactical DDD boundaries

`SearchableCombobox` belongs strictly to Tier A Shared UI (`packages/ui`) and owns zero business domain models, API endpoints, SDK clients, or Customer/Shipment vocabulary. Selection identity relies exclusively on consumer-supplied `getItemKey`, keeping `knownItems` and `filteredItems` separated so external server results are never double-filtered by client display labels, while search text remains independent from the committed value. Base UI dependencies stay encapsulated inside `@nexora/ui`.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

- Record [ADR-012](../../decisions/shared-ui-base-ui-foundation.md): Native-first for simple controls and `@base-ui/react` inside `@nexora/ui` for complex interactive primitives (`SearchableCombobox`).
- Update `docs/architecture/frontend.md`, `docs/architecture/design-system.md`, and `docs/architecture/reusable-components.md` to document `@base-ui/react@1.9.0` encapsulation, `SearchableCombobox` / `useComboboxLoadMore` contracts, and control sizing/token rules.
- Close merged `NEXORA-076` and `NEXORA-077` in `docs/tasks/completed/` and carry forward manual visual acceptance of `NEXORA-077` to `NEXORA-047`.

### Canonical owners

`docs/decisions/shared-ui-base-ui-foundation.md`, `docs/architecture/frontend.md`, `docs/architecture/design-system.md`, and `docs/architecture/reusable-components.md`.

### Documentation verification

Run `pnpm docs:check`, `pnpm preflight:check`, `pnpm --filter @nexora/ui typecheck`, and `node --test apps/web/test/form-control-contracts.test.mjs`.

## Evidence

| Claim                                                  | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Date       | Result |
| :----------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------- | :----- |
| `@base-ui/react@1.9.0` installed and lockfile verified | `pnpm --filter @nexora/ui add -E @base-ui/react@1.9.0 lucide-react@0.546.0` and `pnpm install --frozen-lockfile` + `pnpm --filter @nexora/ui typecheck` passed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | 2026-12-04 | PASS   |
| Base UI + Native `Overlay` compatibility spike         | Headless Chromium CDP (`1280x800`) on `artifacts/combobox-spike` (`outside modal` + `inside Overlay`): input click, option click, ArrowDown/Up+Enter, touch tap, portal inside `<dialog>`, 1st `Escape` closes dropdown (`dialogOpen: true`), 2nd `Escape` closes modal (`dialogOpen: false`), 0 runtime errors (`COMPATIBILITY_SPIKE_PASS`)                                                                                                                                                                                                                                                                                                                            | 2026-12-04 | PASS   |
| M2-M4 Implementation, CSS tokens & UI unit suites      | `pnpm --filter @nexora/ui typecheck`, `pnpm --filter @nexora/ui test` (`48/48` across 8 suites including `searchable-combobox.test.mjs`), `node --test apps/web/test/form-control-contracts.test.mjs` (`12/12`), and domain/layer purity checks (`--anchor-width`/`--available-width`/`--available-height` scoped to `SearchableCombobox.module.css`)                                                                                                                                                                                                                                                                                                                   | 2026-12-04 | PASS   |
| M4 Chromium CDP acceptance across desktop & mobile     | `node scripts/build-retail-fixture.mjs artifacts/searchable-combobox-fixture apps/web/test/fixtures/searchable-combobox-entry.tsx` + `node scripts/searchable-combobox-browser-checks.mjs` (`SEARCHABLE_COMBOBOX_BROWSER_ACCEPTANCE_PASS`): `36/40/48px` heights, single `role="combobox"`, custom avatar/duplicate-label selection, wheel/scrollbar no-selection, Vietnamese IME, server debounce & stale fencing, 1,000-row infinite scroll/error/retry, `<form>` submit value without Enter submit, `Overlay` `Tab`/`Shift+Tab` & 1st/2nd `Escape`, `flipSide="top"`, `390x844`/`375x812` mobile touch with zero horizontal overflow, 12 visually inspected captures | 2026-12-04 | PASS   |
| M6 Option Sizing & Design Token Compliance (v2)        | `data-size={size}` on `Combobox.Item`, `.option` aligned to `--control-size-default / -medium / -large` (removed `48px` hardcode): `@nexora/ui typecheck`, `@nexora/ui test` (`48/48`), `@nexora/web typecheck`, `form-control-contracts.test.mjs` (`13/13`), `shared-ui.test.mjs` (`4/4`), Chromium acceptance + dynamic token override matrix (`--control-size-default` `36→42`, `--control-size-medium` `40→46`, `--control-size-large` `48→54` with exact inline restore), plain `36/40/48px`, rich 2-line (`48.03px`), rich 3-line (`66.88px`), long wrap (`81.06px`), `Overlay` `36/40/48px`, visually inspected captures                                         | 2026-12-04 | PASS   |
