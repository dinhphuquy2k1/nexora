# ADR-012 · Shared UI Architecture: Native-First with Base UI Foundation for Complex Primitives

Accepted 2026-12-04.

## 1. Context

Nexora's Shared UI library (`packages/ui`, `@nexora/ui`) started with native HTML controls (`Button`, `TextInput`, `Textarea`, `Checkbox`, `Select`, `SearchInput`, `TabBar`, `Pager`, `Overlay`) styled strictly through CSS Modules and semantic design tokens (`apps/web/styles/tokens.css`). Up to now, Shared UI avoided third-party primitive libraries and required multiple active consumers before extracting into `@nexora/ui` to prevent speculative abstractions.

Upcoming multi-domain workflows (including server-backed entity pickers with rich option rendering, keyboard navigation, accessibility semantics, native `<dialog>` top-layer compatibility, and infinite scroll) require complex interactive behavior (e.g. searchable comboboxes) where hand-rolling ARIA active-descendant state, IME composition handling, typeahead/external-filtering coordination, and collision positioning is brittle and error-prone.

## 2. Decision

Nexora adopts a scoped dual-track foundation for Shared UI (`packages/ui`):

1. **Native-First for Simple Controls**: Existing and new simple controls (`Button`, `TextInput`, `Textarea`, `Checkbox`, `Select`, `SearchInput`, `StatusBadge`, `Panel`, `EmptyState`, `TabBar`, `Pager`, `Overlay`) remain native HTML elements without third-party UI runtime dependencies. No bulk migration of existing components is permitted.
2. **Base UI (`@base-ui/react`) for Complex Interactive Primitives**: `@base-ui/react` (exact pinned version, installed strictly in `packages/ui`) is the official foundational primitive library for complex interactive shared components when native HTML lacks required semantics/positioning (starting with `SearchableCombobox`).
3. **Encapsulation Inside `@nexora/ui`**: Feature modules (`apps/web/features/**`) and app shell components (`apps/web/components/**`) consume only public exports from `@nexora/ui` and must never import `@base-ui/react` directly.
4. **Styling & Design System Authority**: CSS Modules (`*.module.css`) and semantic tokens from `apps/web/styles/tokens.css` remain the sole official presentation layer, preserving Nexora's existing sizing, focus, palette, and CSS policy contract (`form-control-contracts.test.mjs`).
5. **Authorized Shared Primitive Extraction**: `SearchableCombobox` is authorized as an official Shared UI primitive in `@nexora/ui` ahead of multiple downstream consumers. The general rule against speculative abstractions elsewhere in the repository remains unchanged, and no fake feature consumers may be created to justify extraction.
6. **Prohibition on Additional UI Libraries**: Contributors must not install or introduce alternative headless/UI component frameworks (`@mui/base`, `@base-ui-components/react`, React Aria, Radix UI, Headless UI, shadcn CLI, or Tailwind CSS) or standalone positioning engines directly where Base UI already provides positioning.
