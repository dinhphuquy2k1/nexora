# NEXORA-079 — Shared SearchableCombobox with Base UI Foundation

Task ID: NEXORA-079
Classification: SIGNIFICANT

Plan revision: rev-2026-12-04-searchable-combobox-v1

Reviewed baseline: 8606a520cf443f9f68107924a239ea467cb25b3d

Reference ZIP SHA-256: 3bf264fd3234c874a6f3050a4659c7baef3006a4860df47c484f71195e701588 (`src/components/packages/CustomerSelector.tsx`)

## Scope and reuse decision

| Component / Area                  | Existing owners / implementations                                             | Selected approach                                                                                                                                                                                           |
| --------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Combobox interaction & ARIA state | None (`SearchInput`/`Select` are simple native inputs)                        | Adopt `@base-ui/react@1.9.0` `Combobox` primitives encapsulated inside `packages/ui/src/SearchableCombobox.tsx` per ADR-012. Do not reimplement keyboard, active-descendant, or positioning engines.        |
| Control sizing & semantic tokens  | `apps/web/styles/tokens.css`, `Controls.module.css`, `SearchInput.tsx`        | Style `SearchableCombobox.module.css` using canonical root semantic tokens (`--control-size-*`, `--focus-ring-on-light`, `--color-*`, `--shadow-lg`) and Base UI CSS vars without modifying `Controls.*`.   |
| Icons                             | `lucide-react@0.546.0` in `apps/web/package.json`                             | Declare `lucide-react: "0.546.0"` in `packages/ui/package.json` dependencies alongside `react-dom: "19.3.0"` peerDependency. Decorative icons use `aria-hidden="true"`.                                     |
| Native modal compatibility        | `packages/ui/src/Overlay.tsx` (`dialog.showModal()`)                          | Discover enclosing `<dialog>` (`closest("dialog")`) as `Combobox.Portal container` so popup stays in top layer / modal focus containment. Keep `Overlay.tsx` untouched unless spike proves required.        |
| Infinite scroll & load more       | None                                                                          | Implement `packages/ui/src/useComboboxLoadMore.ts` using native `IntersectionObserver` rooted on listbox viewport (`rootMargin: "0px 0px 80px 0px"`) with synchronous guard + non-option footer retry/more. |
| Test & browser fixture harness    | `scripts/build-retail-fixture.mjs`, `scripts/pager-filter-browser-checks.mjs` | Add `packages/ui/test/searchable-combobox.test.mjs`, `apps/web/test/fixtures/searchable-combobox-entry.tsx`, and `scripts/searchable-combobox-browser-checks.mjs`.                                          |

## Public API contract (`@nexora/ui`)

Exports from `packages/ui/src/index.tsx`:

```ts
export {
  SearchableCombobox,
  type SearchableComboboxProps,
  type SearchableComboboxStatus,
  type ComboboxPagination,
} from "./SearchableCombobox";
```

Generic single-selection contract:

```ts
export type SearchableComboboxStatus =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "ready" }
  | { kind: "empty"; message?: string }
  | { kind: "error"; message: string; onRetry?: () => void };

export type ComboboxPagination = {
  total?: number;
} & (
  | { kind: "complete" }
  | { kind: "has-more"; onLoadMore: () => void }
  | { kind: "loading-more" }
  | { kind: "load-more-error"; message: string; onRetry: () => void }
);

export interface SearchableComboboxProps<T> {
  label: string;
  placeholder?: string;
  items: readonly T[];
  value: T | null;
  onChange: (value: T | null) => void;
  searchValue: string;
  onSearchChange: (query: string) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  getItemKey: (item: T) => string;
  getItemLabel: (item: T) => string;
  renderItem?: (item: T) => ReactNode;
  renderSelected?: (item: T) => ReactNode;
  isItemDisabled?: (item: T) => boolean;
  status: SearchableComboboxStatus;
  pagination?: ComboboxPagination;
  datasetKey: string;
  disabled?: boolean;
  required?: boolean;
  clearable?: boolean;
  size?: ControlSize;
  id?: string;
  name?: string;
  invalid?: boolean;
  className?: string;
}
```

## External filtering, identity & selected presentation rules

- Maintain `knownItems` = deduplicated `items` plus `value` (when `value !== null` and `getItemKey(value)` is not in `items`) passed to `Combobox.Root items`, and deduplicated `items` passed to `Combobox.Root filteredItems`, with `filter={null}`, `itemToStringLabel={getItemLabel}`, `itemToStringValue={getItemKey}`, `isItemEqualToValue={(a, b) => getItemKey(a) === getItemKey(b)}`.
- `onInputValueChange(next, { reason })` forwards to `onSearchChange(next)` only for user typing/clear reasons (`"input-change"`, `"input-clear"`, `"clear-press"`), never for `"item-press"` or close resets.
- Pressing `Clear` (`clearable && value !== null && !disabled`) calls `onChange(null)` once and clears search without double-emitting.
- `renderSelected`: when `!open && value && renderSelected`, render the custom selected presentation inside the control while keeping `<Combobox.Input>` as the single focusable combobox element (preserving native keyboard/focus/IME semantics).
- Form serialization (`name`): hidden/serialized submission uses `itemToStringValue` (`getItemKey`), never `searchValue` or `getItemLabel`.

## Verification & Documentation Impact

- Documentation Impact: `REQUIRED` (`ADR-012`, `docs/decisions/README.md`, `docs/architecture/frontend.md`, `docs/architecture/design-system.md`, `docs/architecture/reusable-components.md`, plus Rule A closure of merged `NEXORA-076` and `NEXORA-077`).
- Milestone sequence: M1 (Dependency + Compatibility Spike in Chromium outside & inside `Overlay`) → M2 (Presentation & CSS Modules) → M3 (Selection/Search/Keyboard/IME unit & browser tests) → M4 (Infinite scroll/race/retry/reset) → M5 (Full Chromium visual + AC01–AC30 + docs + `pnpm quality` + independent review + PR + hosted CI).
