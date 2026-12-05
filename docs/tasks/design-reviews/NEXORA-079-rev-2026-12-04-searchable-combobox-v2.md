# NEXORA-079 — Shared SearchableCombobox Option Sizing & Design Token Compliance (v2)

Task ID: NEXORA-079
Classification: SIGNIFICANT

Plan revision: rev-2026-12-04-searchable-combobox-v2

Reviewed baseline: adda2738e6fee9a15c23bf2e840610b8da226fcd (v1 baseline: 8606a520cf443f9f68107924a239ea467cb25b3d)

Reference ZIP SHA-256: 3bf264fd3234c874a6f3050a4659c7baef3006a4860df47c484f71195e701588 (`src/components/packages/CustomerSelector.tsx`)

## Delta from rev-2026-12-04-searchable-combobox-v1

Fixes hardcoded `min-height: 48px` on `.option` in `packages/ui/src/SearchableCombobox.module.css` by aligning option minimum interactive target heights strictly with Nexora's canonical `ControlSize` tokens while allowing intrinsic height expansion from custom consumer `renderItem` content.

## Option Sizing & Reuse Contract

| `ControlSize`         | Input height (`min-height`) | Option `min-height` token | Intrinsic expansion behavior                                                      |
| --------------------- | --------------------------- | ------------------------- | --------------------------------------------------------------------------------- |
| omitted / `"default"` | `--control-size-default`    | `--control-size-default`  | Expands naturally beyond minimum target for multi-line / rich custom `renderItem` |
| `"medium"`            | `--control-size-medium`     | `--control-size-medium`   | Expands naturally beyond minimum target for multi-line / rich custom `renderItem` |
| `"large"`             | `--control-size-large`      | `--control-size-large`    | Expands naturally beyond minimum target for multi-line / rich custom `renderItem` |

- **Direct Portal-Safe Selector**: `packages/ui/src/SearchableCombobox.tsx` sets `data-size={size}` directly on `<Combobox.Item>` so Base UI Portal rendering inside `document.body` or native `<dialog>` (`Overlay`) does not rely on `.field` CSS ancestor selectors.
- **Pure Public Sizing Tokens**: `packages/ui/src/SearchableCombobox.module.css` uses `--control-size-default`, `--control-size-medium`, `--control-size-large`, `--space-2`, `--space-3`, `--font-size-sm`, and `--line-height-snug`. Zero private `--_control-*` tokens from `Controls.module.css`, zero root token overrides, zero new tokens, and zero fixed `height` / `max-height` constraints on `.option`.
- **Unchanged Scope**: Keeps existing `SearchableComboboxProps<T>`, `Combobox.Item`, hover/highlight/selected/disabled styles, `useComboboxLoadMore.ts`, scroll viewport, and footer layout untouched. No domain-specific option props or Customer option components are added in `packages/ui`.

## Verification Plan

- **Static & Contract Tests**:
  - `packages/ui/test/searchable-combobox.test.mjs`: assert `--control-size-*` tokens on `.option`, no `min-height: 48px`, no fixed option `height`/`max-height`, no private `--_control-*`, and SSR `data-size` propagation on rendered items.
  - `apps/web/test/form-control-contracts.test.mjs`: verify via existing `parseCssDeclarations` parser that `.option` and `[data-size="medium"|"large"]` map to `--control-size-default|medium|large` without hardcoded `48px` or private token leaks.
- **Browser Acceptance (`scripts/searchable-combobox-browser-checks.mjs`)**:
  - Test Fixture A (Plain 1-line across `default`/`medium`/`large`), Fixture B (Rich 2-line matching reference ZIP), Fixture C (Rich 3-line w/ badge & icon), Fixture D (Long wrap/truncate label), and Fixture E (sizes inside native `Overlay`).
  - Dynamic CSS Custom Property Runtime Override Tests (`try/finally` exact inline value + priority restore): override `--control-size-default` (`36px` → `42px`), `--control-size-medium` (`40px` → `46px`), `--control-size-large` (`48px` → `54px`) and assert independent target updates, Portal inheritance, rich-option intrinsic height preservation, and baseline restoration.
