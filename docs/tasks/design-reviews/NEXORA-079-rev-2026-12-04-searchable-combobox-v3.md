# NEXORA-079 — Shared SearchableCombobox Option Slot & Design System (v3)

Task ID: NEXORA-079
Classification: SIGNIFICANT

Plan revision: rev-2026-12-04-searchable-combobox-v3

Reviewed baseline: a176db83c15774f2f97c0767ed91028234ab7bd2 (v2 baseline: 2233a112d8286cd06ad4e7d67b651809a052a910, v1 baseline: 8606a520cf443f9f68107924a239ea467cb25b3d)

Reference ZIP SHA-256: 3bf264fd3234c874a6f3050a4659c7baef3006a4860df47c484f71195e701588 (`src/components/packages/CustomerSelector.tsx`)

## Delta from rev-2026-12-04-searchable-combobox-v2 (Task 02)

Implements option slot state exposure, canonical Design System token alignment, Shared `Button` reuse inside popup actions, and explicit CSS specificity across all option interaction states without altering Option Sizing v2 (`--control-size-*`, `data-size={size}` on `Combobox.Item`), Clear Search/selected input semantics (Task 03), footer count contract (Task 04), or pagination lifecycle (Task 05).

## Public API Extension (`@nexora/ui`)

```ts
export interface ComboboxOptionState {
  selected: boolean;
  highlighted: boolean;
  disabled: boolean;
}

// Updated slot in SearchableComboboxProps<T>:
renderItem?: (item: T, state: ComboboxOptionState) => ReactNode;
```

- Export `type ComboboxOptionState` from `packages/ui/src/index.tsx` alongside `SearchableCombobox`, `SearchableComboboxProps`, `SearchableComboboxStatus`, and `ComboboxPagination`.
- `SearchableCombobox` uses Base UI 1.9.0 `Combobox.Item` `render={(itemProps, itemState) => ...}` directly so `itemState.selected`, `itemState.highlighted`, and `itemState.disabled` come straight from Base UI (`ComboboxItemState`), forwarding all `itemProps` (`role="option"`, `aria-selected`, `data-highlighted`, `data-selected`, `data-disabled`, `data-size`, refs, and handlers) onto the outer option `<div>` while keeping `<Combobox.ItemIndicator>` inside `ComboboxItemContext`. Zero local `highlightedIndex`/`selectedIndex` state or `MutationObserver`.

## Design Token Mapping & Shared Control Reuse

| Role in `SearchableCombobox`                                    | Previous                                                       | Task 02 Target                                                                                                                    | Owner / Reason                                                                                                 |
| --------------------------------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `.label` font weight                                            | `--font-weight-semibold` (`600`)                               | `--font-weight-medium` (`500`)                                                                                                    | Matches canonical Form Label token in `docs/architecture/design-system.md` (`md / medium / 20px`)              |
| `.clear` & `.trigger` button target                             | Hardcoded `24px × 24px`                                        | `min-width` & `height`: `calc(var(--icon-control-default) + var(--space-2))` (scaled cleanly for `medium` and `large`)            | Aligns touch/click container to `--icon-control-*` + `--space-2` without repurposing table-action `24px` token |
| Clear (`X`), Chevron (`ChevronDown`), Check (`Check`) SVG sizes | Hardcoded JSX `size={14}` / `16`                               | CSS-driven `var(--icon-control-default)` (`16px`), scaled to `--icon-control-medium` (`18px`) and `--icon-control-large` (`20px`) | Matches `Controls.module.css` / `SearchInput` SVG sizing across `ControlSize`                                  |
| Error `AlertCircle`, loading `Loader2`, inline footer `Loader2` | Hardcoded JSX `18` / `16` / `12`                               | `.errorIcon` (`--icon-control-medium`), `.loadingSpinner` (`--icon-control-default`), `.footerSpinner` (`1em` inline scale)       | Uses semantic icon scale for icons and `em`-relative inline sizing for footer text spinner                     |
| Initial Retry CTA                                               | Custom `<button className={styles.retryButton}>` (`32px`)      | `<Button type="button" variant="secondary" disabled={disabled} onClick={status.onRetry}>`                                         | Canonical `36px` secondary button from `Controls.tsx`; removes `.retryButton*` CSS                             |
| Footer `Tải thêm` & `Thử lại` actions                           | Custom `<button className={styles.footerAction\|footerRetry}>` | `<Button type="button" presentation="inline" tone="accent" disabled={disabled} onClick={...}>`                                    | Canonical inline action button from `Controls.tsx`; removes `.footerAction`/`.footerRetry` CSS                 |
| `.footer` `6px` vertical padding & `1px` borders/sentinel       | Retained                                                       | Retained (`1px` technical, `6px` footer deferred to Task 04)                                                                      | Strict scope boundary (no footer refactor in Task 02)                                                          |

## Option State Specificity Matrix (`SearchableCombobox.module.css`)

- **Default**: `.option` -> `var(--color-surface)` / `var(--color-text)`
- **Hover / Keyboard Highlighted (unselected)**: `.option:hover:not([data-disabled]):not([data-selected])`, `.option[data-highlighted]:not([data-disabled]):not([data-selected])` -> `var(--color-surface-subtle)`
- **Selected (unhighlighted)**: `.option[data-selected]:not([data-highlighted]):not([data-disabled])` -> `var(--color-accent-light)`
- **Selected + Hover / Highlighted**: `.option[data-selected]:hover:not([data-disabled])`, `.option[data-selected][data-highlighted]:not([data-disabled])` -> `var(--color-accent-light)` with `box-shadow: inset 2px 0 0 var(--color-accent)` (keeps selected indicator visible)
- **Disabled (unselected)**: `.option[data-disabled]:not([data-selected])` -> `opacity: 0.55; cursor: not-allowed; background-color: var(--color-surface); color: var(--color-text-muted);`
- **Selected + Disabled**: `.option[data-selected][data-disabled]` -> `background-color: var(--color-accent-light); opacity: 0.55; cursor: not-allowed;`

## Verification Plan

- Typecheck (`@nexora/ui`, `@nexora/web`), unit/SSR (`packages/ui/test/searchable-combobox.test.mjs`), CSS contract (`apps/web/test/form-control-contracts.test.mjs`, `apps/web/test/shared-ui.test.mjs`), and Chromium browser acceptance (`scripts/searchable-combobox-browser-checks.mjs`) verifying `renderItem(item, { selected, highlighted, disabled })`, ZIP-faithful entity option layout, duplicated labels with distinct keys, option states, Shared `Button` mouse/keyboard activation inside popup without premature dismissal, preserved Option Sizing v2 + dynamic token overrides, and `Overlay` containment.
