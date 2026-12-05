# NEXORA-079 — Shared SearchableCombobox Selection & Accessibility (v4)

Task ID: NEXORA-079
Classification: SIGNIFICANT

Plan revision: rev-2026-12-04-searchable-combobox-v4

Reviewed baseline: 4de63269f12dc54e69e77f76ceb54003d8912e21 (v3 baseline: a176db83c15774f2f97c0767ed91028234ab7bd2, v2 baseline: 2233a112d8286cd06ad4e7d67b651809a052a910, v1 baseline: 8606a520cf443f9f68107924a239ea467cb25b3d)

Reference ZIP SHA-256: 3bf264fd3234c874a6f3050a4659c7baef3006a4860df47c484f71195e701588 (`src/components/packages/CustomerSelector.tsx`)

## Delta from rev-2026-12-04-searchable-combobox-v3 (Task 03)

Hardens Clear Search vs Clear Selection separation, protects committed selection against Base UI input-clear / closed-escape / blur resets, enforces strict `clearable` user-action gating, unifies closed accessible display value with rich selected visual presentation, guards IME composition Enter keys, and adds minimal Focus API props (`inputRef`, `autoFocus`, `aria-describedby`). Keeps Option Sizing v2, `ComboboxOptionState` / `renderItem(item, state)` (v3), Shared `Button` reuse, and pagination/footer contracts unchanged.

## Clear Search vs Clear Selection & Selection Protection

- **Derived Clear Availability**:
  - `canClearSelection = !disabled && clearable && !effectiveOpen && value !== null` -> renders Base UI `<Combobox.Clear>` with accessible name `"Xóa lựa chọn"`.
  - `canClearSearch = !disabled && effectiveOpen && searchValue.length > 0` -> renders dedicated non-stealing clear button (`aria-label="Xóa từ khóa tìm kiếm"`) that calls `onSearchChange("")` only and restores focus to the input while keeping popup open and committed `value` intact (allowed even when `clearable={false}`).
- **Typed Base UI Event Reason Filtering (`ComboboxRootChangeEventReason`)**:
  - `onValueChange(nextValue, eventDetails)` permits commits **only** on:
    - `"item-press"`: calls `onChange(nextValue ?? null)` unless disabled or `nextValue !== null && value !== null && getItemKey(nextValue) === getItemKey(value)` (prevents duplicate commit emissions on unchanged key identity).
    - `"clear-press"`: allowed **only** when `!disabled && clearable && !effectiveOpen && value !== null`; otherwise invokes `eventDetails.cancel()`.
  - Any other reason (`"input-clear"`, `"escape-key"`, `"outside-press"`, `"focus-out"`, `"none"`, `"input-change"`, etc.) calls `eventDetails.cancel()` so Backspace/Ctrl+A/Delete to empty query, Escape (open or closed), outside press, or Tab blur never clear committed `value`. Consumer-controlled `value={null}` remains unaffected.
- **Typed Search Reasons (`onInputValueChange`)**:
  - Forwards only user typing (`"input-change"` / `"input-clear"`) when enabled, and `"clear-press"` only when clearing selection (`!disabled && clearable && !effectiveOpen && searchValue.length > 0`).
  - When typing begins directly from a closed selected state (`!effectiveOpen && value !== null`), strips any leading `getItemLabel(value)` prefix from `nextInput` so the display label is never forwarded as a remote search query.

## Display Value, Rich Selected Accessibility & IME

- **Closed Display & Accessible Value**: `controlledInputValue = effectiveOpen ? searchValue : value !== null ? getItemLabel(value) : ""`.
- **Single Accessible Combobox**: `<Combobox.Input>` always carries the accessible `value` (`getItemLabel(value)` when closed with a selection), while visual `renderSelected(value)` renders inside `.selectedPresentation` with `aria-hidden="true"` and `.inputOverlay` (`opacity: 0; caret-color: transparent; z-index: 1`) beneath `.endControls` (`z-index: 2`), avoiding duplicate combobox roles or screen-reader double announcements.
- **IME Composition & Form Safety**: On `<Combobox.Input onKeyDown>`, if `(event.nativeEvent.isComposing || event.keyCode === 229 || event.which === 229)` and `event.key === "Enter" || event.key === "Escape"`, cancels Base UI handling (`event.preventDefault(); event.preventBaseUIHandler();`) so IME confirmation never commits an option or submits an enclosing form. When `!isComposing && event.key === "Enter" && effectiveOpen`, calls `event.preventDefault()` so `<form>` does not submit on Enter.

## Minimal Focus API Extension (`SearchableComboboxProps<T>`)

Adds only:

```ts
inputRef?: Ref<HTMLInputElement>;
autoFocus?: boolean;
"aria-describedby"?: string;
```

Merged cleanly with internal `inputRef` via React ref callback without losing focus restoration or breaking native `<dialog>` `Overlay` containment.

## Verification Plan

- Typecheck (`@nexora/ui`, `@nexora/web`), unit/SSR (`packages/ui/test/searchable-combobox.test.mjs`), CSS contracts, and expanded Chromium browser tests covering `AC-SA01` through `AC-SA20` (onChange/onSearchChange instrumentation, Chromium Accessibility Tree inspection of accessible name & value in plain and rich selected states, active IME composition `Enter` without commit/submit, `clearable=false`, `inputRef`/`autoFocus`/`aria-describedby` inside `Overlay`, plus preserved v2/v3 regression suites).
