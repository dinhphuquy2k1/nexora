# Nexora Design System

This document owns shared frontend visual contracts. [Frontend architecture](frontend.md) owns routes/data/server boundaries, [Reusable Components](reusable-components.md) owns exported APIs and actual consumers, and [Project Rules](../ai/PROJECT_RULES.md) owns mandatory reuse. **Current control sizing and typography contracts are governed by [NEXORA-064 Design Snapshot v2](../tasks/design-reviews/NEXORA-064-rev-2026-11-26-design-system-refinement-v2.md) as amended by [v3](../tasks/design-reviews/NEXORA-064-rev-2026-11-27-design-system-refinement-v3.md)** (which supersedes prior `NEXORA-031` `32px` default sizing, `14/16/18px` icons, `13px` control font, `600` button weight, and Login/MFA/Setup `32px` defaults while preserving `12px` table density and the v4 canonical color policy); historical provenance remains in the immutable [v3 design](../tasks/design-reviews/NEXORA-031-rev-2026-10-26-design-system-m2-v3.md) and [v4 color policy](../tasks/design-reviews/NEXORA-031-rev-2026-10-26-color-policy-m2-v4.md) snapshots ([NEXORA-031](../tasks/completed/NEXORA-031-full-frontend-migration.md)).

## Ownership and token layers

Use existing Vanilla CSS Modules, local Inter and neutral @nexora/ui components. No duplicate UI library, feature-specific form defaults or unapproved dependencies. Theme source is apps/web/styles/tokens.css:

1. Foundation: existing palette, type10–24px, weights400–800, line heights1.2/1.35/1.5, spacing4/8/12/16/20/24/32, radii4/6/8/12/16/full and shadows.
2. Semantic: text/surface/border/focus/action/status roles, typography aliases and density/layout contracts. Equal current values do not make roles interchangeable.
3. Component: @nexora/ui maps public size tokens to private --\_control-\* values at the actual consumer. Private aliases are owned only by Controls.module.css, not root theme overrides or feature extension points.

## Controls and public APIs

| size                        | Height/min-height/interactive target | Inline padding | Icon | Checkbox indicator | Font size | Line height |
| --------------------------- | ------------------------------------ | -------------- | ---- | ------------------ | --------- | ----------- |
| default, including omission | 36px                                 | 12px           | 16px | 16px               | 14px      | 20px        |
| medium                      | 40px                                 | 16px           | 18px | 18px               | 14px      | 20px        |
| large                       | 48px                                 | 20px           | 20px | 20px               | 16px      | 24px        |

Button, TextInput, Select, Textarea and Checkbox accept size="default"|"medium"|"large" and React19 native refs. Input/Select omit conflicting numeric native size; no current numeric-size consumer exists. Login, MFA, and Setup primary form controls use `size="large"` (`48px`); standard modules use `default` (`36px`). No legacy 44px fallback or Customer 28px density. Decorative logos/avatars and container/navigation geometry have separate semantic roles.

```tsx
<Button>Thêm khách hàng</Button>
<TextInput size="medium" type="number" />
<Select size="large" aria-label="Lựa chọn" />
<Textarea rows={6} />
```

Button variants primary(default), secondary, ghost, ghost-on-dark and emphasis share size/state/focus/disabled behavior, with button `font-weight: 500` (`--font-weight-medium`) and input/textarea `font-weight: 400` (`--font-weight-normal`). Dark-surface header close controls use `ghost-on-dark` (`--color-text-on-dark-muted`, hover `--color-surface-on-dark-hover` + `--color-text-on-dark`, focus `--focus-ring-on-dark`). Labels stay single-line within the selected fixed height; consuming action/feedback groups wrap between controls rather than wrapping a label inside 36px. `icon` gives a square target; consumers supply an accessible name. Real navigation stays a real Link; `buttonClassName` shares presentation with `data-size` without changing link semantics.

Textarea shares font, padding, radius and states, defaults rows3, honors explicit `rows` (including `rows={1}` and `rows={2}`) and vertical resize, and enforces a three-line minimum (`calc(var(--_control-line-height) * 3 + var(--_control-padding-y) * 2 + 2px)` = `78px` default / `86px` medium / `106px` large) for `.textarea:not([rows="1"]):not([rows="2"])`; it is never forced to 36px tall. Checkbox's label is the interactive target; indicator dimensions are separate. One-line native Input types reuse TextInput; no speculative DatePicker, Radio, Switch, Combobox or multi-select framework. Native multiple Select remains auto-height, not a 36px listbox.

### Button presentations

- Standard is the default. It uses `ControlSize` default, medium, and large at
  36px, 40px, and 48px. It retains primary, secondary, ghost, and emphasis
  variants, the `icon` flag, and `pressEffect`.
- Inline uses `presentation="inline"` and `InlineButtonTone` (`accent` or
  `accent-strong`). Table typography determines its height. The optional icon
  measures 12px, and the shared Button owns hover, focus and disabled styles.
  Inline has no standard size.
- Compact uses `presentation="compact"` with `CompactButtonSize` and
  `CompactButtonTone` (`muted`, `subtle`, or `success`). Icon-only actions
  require an accessible name. Small and default target 20px and 24px
  with 12px and 14px glyphs. Touch targets the canonical standard default
  (36px) with the same 14px glyph as compact default. Compact has no standard
  size or variant.

Use Standard for forms, toolbars, dialogs, drawers and ordinary workflow
actions. Use Inline for text actions in a dense layout. Compact contains one
decorative icon with `aria-hidden="true"` and gives its accessible name to the
button. Use text in Standard or Inline and keep interactive descendants outside
the button. Shared Button CSS and public tokens own icon dimensions.

Reserve 20px for secondary actions such as tracking Copy when adjacent targets
have enough separation. Dense desktop table icon actions use 24px. Use the
36px touch target in mobile cards or contexts that need a larger target.
Viewport and touch capability are distinct. Retail selects the target by its
table or card layout.

The Compact subtle foreground resolves through
`--color-table-action-text-subtle` to Gray 500. At the measured white
Retail row background, it provides 4.76:1 contrast for the Copy and More
icons. The disabled Pencil uses the same semantic foreground at the
existing disabled opacity.

An enabled Compact action gains the subtle surface on hover. Muted and subtle
glyphs gain the primary foreground. The success glyph retains its semantic
foreground during hover and keyboard focus.

Retail uses the shared inline and compact Button API for its dense table
actions. Web tokens own the table target, glyph, gap and tone values. The
feature owns cell layout, spacing between controls and tracking text
truncation.

## Verification ownership

The UI package unit suites own primitive semantics and lifecycle. Web
`control-sizes.test.mjs` owns public control sizes, the typed size API and
theme typography contracts. Web `form-control-contracts.test.mjs` owns token
resolution, CSS scanning and negative policy cases. The representative
authenticated Web control probe in `scripts/customer-control-checks.mjs`
exercises actual Input, Button and Select overrides, restoration,
invalidation and interactive states. M1 owns distinct rendered Login,
navigation and Checkbox contracts. Feature tests own their viewport and
interaction results, including cases where shared controls are composed in
forms, menus or scroll regions.

Exact sizing and palette assertions belong to their accepted public contracts,
demonstrated regressions or accessibility thresholds. Reference review and
computed acceptance have distinct evidence. Historical approved decisions
retain their recorded provenance.

## Runtime override and migration

Authoritative public sizing/typography points are `--control-size-default/medium/large`, `--control-radius` (`8px`), `--control-font-size(-default/-medium/-large)`, `--control-line-height(-default/-medium/-large)`, and `--icon-control-default/medium/large`. State colors/focus tokens remain semantic public theme controls. Change a root size or typography token to update that variant across actual compatible consumers; other variants retain their own size. Private `--_control-*` mappings resolve at the control rather than inheriting a feature's shadowed defaults.

`--control-height` and old generic padding aliases are retired. Migrate theme overrides to the selected size token; remove feature-local control height/font/radius/padding declarations and direct button/input/select state overrides. Use explicit shared size/variant APIs. Feature CSS may own widths, positions and tokenized icon input padding, not shared height/min-height or hover/focus/disabled rules.

Tests assert 36/40/48 as owner-defined acceptance values AND dynamically change public size/font/icon values to different measurements. Verify actual computed styles per consumer/variant, isolation, detached-consumer negatives and restoration of exact inline values/priorities plus computed baseline. Changing only test expectations cannot repair a hidden cascade defect.

## Typography, spacing and surfaces

| Role                             | Existing scale & token mapping                                                                     |
| -------------------------------- | -------------------------------------------------------------------------------------------------- |
| Page title                       | 2xl (20px) / semibold (600) / 28px (`--type-page-title-size` / `-line-height`)                     |
| Section heading                  | xl (16px) / semibold (600) / normal (24px) (`--type-section-heading-size`)                         |
| Card / drawer heading            | md (14px) / semibold (600) / 20px (`--type-card-heading-size` / `--type-card-heading-line-height`) |
| Body                             | md (14px) / normal (400) / normal (21px) (`--type-body-size`)                                      |
| Form label                       | md (14px) / medium (500) / 20px (`--type-label-size` / `--type-label-line-height`)                 |
| Button                           | md (14px) / medium (500) / 20px (`--type-button-label-size`; large 16px/500/24px)                  |
| Table body                       | sm (12px) (`--type-table-cell-size: var(--font-size-sm)`), `tabular-nums` numeric                  |
| Caption / table heading / helper | sm (12px) or xs (11px) uppercase `th` with semibold / normal                                       |

Semantic `--type-*` aliases reference the existing scale, not a second font scale. Use canonical weight and line-height variables. Controls share `--control-font-size` (`--type-button-label-size`) and `--control-font-size-large`; headings do not inherit control heights.

Use spacing2 for control gaps/field-label separation; spacing4 for form groups; toolbar padding3/gap2; surface standard padding6, compact4; table inline3/block2; dialog header/body/footer4; pagination3. Use root radius/shadow/border tokens; focus is a distinct role from border/error. Real local coordinates are allowed; arbitrary offsets that conceal a structural defect are not.

Panel/Card/Overlay/Drawer use semantic surface density, automatic content height and appropriate border/elevation. StatusBadge/Toast use semantic typography/padding and automatic height, not input-height constraints. Native Overlay remains the focus/top-layer/body-lock authority; no parallel trap.

## Canonical Color System

The canonical project color specification is owned by this document, and the actual runtime color definitions are owned by `apps/web/styles/tokens.css`. Components and shared UI primitives consume these semantic tokens.

### 1. Design Principles & Color Policy

- **Palette Fidelity Over Mandatory Contrast Gates**: The owner has explicitly decided to prioritize fidelity to the selected brand visual palette over mandatory WCAG AA color-contrast compliance. The combination of `#F58A24` background and `#FFFFFF` foreground text (contrast ~2.46:1) is an authorized design contract and must not be rejected on contrast thresholds alone.
- **Strict Role-Based Semantics**: Every production color has an explicit design role. Raw colors belong solely in the root foundation palette (`tokens.css`) and must never be hardcoded in feature CSS.
- **Three-Tier Token Architecture**: Foundation (raw values) → Semantic (application roles) → Component (private consumer mappings).
- **Prohibition of Automatic Palette Shifting**: Do not automatically darken backgrounds or change white text to navy to satisfy WCAG AA.
- **Non-Color Accessibility Invariant**: All other accessibility requirements remain strictly enforced: semantic HTML, accessible ARIA labels and states, keyboard navigation (Tab/Shift+Tab/Arrow navigation), 36px standard click targets (with scoped Retail compact `20px`–`24px` and inline-text Button presentations), visible focus rings (`:focus-visible`), modal focus traps, and screen reader announcements.
- **Focus Indication & Non-Interactive Layout Surfaces**: Visible focus rings (`:focus-visible`) belong strictly to interactive controls (buttons, links, inputs, selects, textareas). Non-interactive programmatic focus containers, such as `<main id="workspace-content" tabIndex={-1}>` (`.contentArea`), receive programmatic focus during route transitions and skip-navigation without rendering visual focus outlines (`.contentArea:focus { outline: none; }`). This prevents unintended rectangular border artifacts around the main workspace surface while maintaining accessibility focus management and keyboard navigation flow.
- **Self-Contained Contract**: This specification is self-contained and independent of any external files or temporary archives.

### 2. Foundation Palette

| Color Role                   | Foundation Token      | Hex / Value               | Usage Intent                                           |
| :--------------------------- | :-------------------- | :------------------------ | :----------------------------------------------------- |
| **Brand Navy**               | `--brand-navy`        | `#172B4D`                 | Brand primary color, table headers, dark surfaces      |
| **Brand Orange**             | `--brand-orange`      | `#F58A24`                 | Primary brand accent, Add action, selected tab/page    |
| **Brand Orange Hover**       | `--brand-orange-dark` | `#E07716`                 | Hover state for orange actions                         |
| **White**                    | `--color-white`       | `#FFFFFF`                 | Surface default, action foreground text, badge text    |
| **Dark Heading**             | `--gray-900`          | `#0F172A`                 | Primary typography and headings                        |
| **Standard Body Text**       | `--gray-800`          | `#1F2937`                 | Standard readable text                                 |
| **Secondary Text**           | `--gray-600`          | `#475569`                 | Unselected tab/page text, inactive status text         |
| **Muted Text**               | `--gray-500`          | `#64748B`                 | Secondary metadata, dates, table subtitles             |
| **Placeholder / Muted Icon** | `--gray-400`          | `#94A3B8`                 | Input placeholder, deactivate power icon, inactive dot |
| **Light Surface**            | `--gray-50`           | `#F8FAFC`                 | Surface muted, table hover, subtle card background     |
| **Light Neutral Surface**    | `--gray-100`          | `#F1F5F9`                 | Surface subtle, inactive badge bg, deactivate hover bg |
| **Segmented Surface**        | `--gray-100`          | `#F1F5F9`                 | Segmented tab bar container background                 |
| **Standard Border**          | `--gray-300`          | `#CBD5E1`                 | Standard control borders, unselected page border       |
| **Subtle Border**            | `--gray-200`          | `#E2E8F0`                 | Subtle card borders, table dividers                    |
| **Emerald 50**               | `--emerald-50`        | `#ECFDF5`                 | Active status badge bg, activate power hover bg        |
| **Emerald 200**              | `--emerald-200`       | `#A7F3D0`                 | Active status badge border                             |
| **Emerald 500**              | `--emerald-500`       | `#10B981`                 | Active status dot                                      |
| **Emerald 600**              | `--emerald-600`       | `#059669`                 | Inactive customer power activate icon                  |
| **Emerald 700**              | `--emerald-700`       | `#047857`                 | Active status text, activate power hover fg            |
| **Slate 700**                | `--gray-700`          | `#334155`                 | Deactivate power hover fg                              |
| **Amber 50**                 | `--amber-50`          | `#FFFBEB`                 | Filter chip background                                 |
| **Amber 400 (60%)**          | `--amber-400-60`      | `rgba(251, 191, 36, 0.6)` | Filter chip border                                     |
| **Amber 700**                | `--amber-700`         | `#B45309`                 | Filter clear action text                               |
| **Amber 800**                | `--amber-800`         | `#92400E`                 | Filter chip text                                       |
| **Amber 900**                | `--amber-900`         | `#78350F`                 | Filter clear action hover text                         |

### 3. Semantic Component Color Contracts

#### Primary Accent Action (Add Customer / Primary Button)

| Property               | Token                          | Value                     |
| :--------------------- | :----------------------------- | :------------------------ |
| **Default Background** | `--color-accent`               | `#F58A24`                 |
| **Default Foreground** | `--color-text-on-accent`       | `#FFFFFF`                 |
| **Hover Background**   | `--color-accent-hover`         | `#E07716`                 |
| **Hover Foreground**   | `--color-text-on-accent-hover` | `#FFFFFF`                 |
| **Border**             | —                              | `transparent` (1px solid) |
| **Border Radius**      | `--control-radius`             | `8px` (`--radius-md`)     |
| **Standard Height**    | `--control-size-default`       | `36px`                    |

#### Historical Customer segmented palette

NEXORA-074 supersedes Customer's segmented tab/dot/count presentation with the shared
line contract below. Legacy segmented tokens remain for compatibility/provenance;
they no longer prescribe Customer list UI. Historical appearance is retained in
immutable NEXORA-031 snapshots, not a parallel active visual requirement.

#### Status Line TabBar (Customer, Retail and Carrier)

| State / Element            | Indicator / Underline Token  | Indicator Value | Text Token                           | Text Value | Background Token                   | Background Value |
| :------------------------- | :--------------------------- | :-------------- | :----------------------------------- | :--------- | :--------------------------------- | :--------------- |
| **Selected Tab**           | `--color-tab-line-indicator` | `#F58A24`       | `--color-tab-line-selected-text`     | `#1F2937`  | `transparent`                      | `transparent`    |
| **Unselected Tab**         | —                            | —               | `--color-tab-line-unselected-text`   | `#64748B`  | `transparent`                      | `transparent`    |
| **Unselected Tab Hover**   | —                            | —               | `--color-tab-line-selected-text`     | `#1F2937`  | `--color-tab-line-hover-bg`        | `#F8FAFC`        |
| **Selected Count Badge**   | —                            | —               | `--color-count-line-selected-text`   | `#C2410C`  | `--color-count-line-selected-bg`   | `#FFF7ED`        |
| **Unselected Count Badge** | —                            | —               | `--color-count-line-unselected-text` | `#64748B`  | `--color-count-line-unselected-bg` | `#F1F5F9`        |
| **Track Border / Divider** | —                            | —               | —                                    | —          | `--color-tab-line-border`          | `#E2E8F0`        |

##### Active Status Icon Palette (Retail Status Tabs)

| Tab Key      | Status Name       | Lucide Icon     | Active Color Token                   | Active Resolved Hex     | Inactive Color Token                           |
| :----------- | :---------------- | :-------------- | :----------------------------------- | :---------------------- | :--------------------------------------------- |
| `all`        | Tất cả kiện hàng  | `Layers`        | `--color-retail-tab-all-icon`        | `#172B4D` (Navy)        | `--color-tab-line-unselected-text` (`#64748B`) |
| `to_origin`  | Đang đến kho gửi  | `Truck`         | `--color-retail-tab-to-origin-icon`  | `#B45309` (Amber 700)   | `--color-tab-line-unselected-text` (`#64748B`) |
| `at_origin`  | Đã về kho gửi     | `Building2`     | `--color-retail-tab-at-origin-icon`  | `#1D4ED8` (Blue 700)    | `--color-tab-line-unselected-text` (`#64748B`) |
| `in_transit` | Đang về kho nhận  | `Plane`         | `--color-retail-tab-in-transit-icon` | `#4338CA` (Indigo 700)  | `--color-tab-line-unselected-text` (`#64748B`) |
| `at_dest`    | Đã về kho nhận    | `Warehouse`     | `--color-retail-tab-at-dest-icon`    | `#047857` (Emerald 700) | `--color-tab-line-unselected-text` (`#64748B`) |
| `delivered`  | Đã giao hàng      | `CheckCircle2`  | `--color-retail-tab-delivered-icon`  | `#0F766E` (Teal 700)    | `--color-tab-line-unselected-text` (`#64748B`) |
| `disputed`   | Khiếu nại / Xử lý | `AlertTriangle` | `--color-retail-tab-disputed-icon`   | `#BE123C` (Rose 700)    | `--color-tab-line-unselected-text` (`#64748B`) |

#### Pagination Page Controls

| State / Element           | Background Token                   | Background Value | Foreground Token                     | Foreground Value | Border Token / Value           |
| :------------------------ | :--------------------------------- | :--------------- | :----------------------------------- | :--------------- | :----------------------------- |
| **Selected Page**         | `--color-pagination-selected-bg`   | `#F58A24`        | `--color-pagination-selected-text`   | `#FFFFFF`        | `#F58A24`                      |
| **Selected Page Hover**   | `--color-action-emphasis-hover`    | `#E07716`        | `--color-pagination-selected-text`   | `#FFFFFF`        | `#E07716`                      |
| **Unselected Page**       | `--color-pagination-unselected-bg` | `#FFFFFF`        | `--color-pagination-unselected-text` | `#475569`        | `#CBD5E1` (`--gray-300`)       |
| **Unselected Page Hover** | `--color-surface-muted`            | `#F8FAFC`        | `--color-primary`                    | `#172B4D`        | `#CBD5E1`                      |
| **Navigation Buttons**    | `--color-surface`                  | `#FFFFFF`        | `--color-text`                       | `#1F2937`        | `--control-border` (`#CBD5E1`) |

#### Power Status Actions

| Customer Status                         | State   | Icon Color Token                  | Icon Value | Background Token                     | Background Value |
| :-------------------------------------- | :------ | :-------------------------------- | :--------- | :----------------------------------- | :--------------- |
| **ACTIVE Customer** (Deactivate action) | Default | `--color-action-deactivate`       | `#94A3B8`  | `transparent`                        | `transparent`    |
| **ACTIVE Customer** (Deactivate action) | Hover   | `--color-action-deactivate-hover` | `#334155`  | `--color-action-deactivate-hover-bg` | `#F1F5F9`        |
| **INACTIVE Customer** (Activate action) | Default | `--color-action-activate`         | `#059669`  | `transparent`                        | `transparent`    |
| **INACTIVE Customer** (Activate action) | Hover   | `--color-action-activate-hover`   | `#047857`  | `--color-action-activate-hover-bg`   | `#ECFDF5`        |

#### Status Badges

| Status       | Background Token            | Background Value | Text Token                    | Text Value | Border Token                    | Border Value | Dot Token / Value                        |
| :----------- | :-------------------------- | :--------------- | :---------------------------- | :--------- | :------------------------------ | :----------- | :--------------------------------------- |
| **Active**   | `--color-status-success-bg` | `#ECFDF5`        | `--color-status-success-text` | `#047857`  | `--color-status-success-border` | `#A7F3D0`    | `#10B981` (`--color-status-success-dot`) |
| **Inactive** | `--color-status-pending-bg` | `#F1F5F9`        | `--color-status-pending-text` | `#475569`  | `--color-status-pending-border` | `#CBD5E1`    | `#94A3B8` (`--color-status-pending-dot`) |

#### Search, Filter Chip & Table Geometry

Customer search icon uses `--color-search-icon` (`#94A3B8`); search input uses shared `--control-bg` and `--control-border` (with normal shared focus semantics). Customer status dots use `--color-status-success-dot`/`--color-status-pending-dot`; these are semantic roles mapped to the same existing foundation colors. Shared `ListTable` supplies horizontal row separators. Customer adds vertical dividers to its pinned selection and identity columns. The Retail Packages table (`retail-packages.module.css`) applies feature-local vertical column dividers (`1px solid color-mix(in srgb, var(--color-white) 10%, transparent)` / `15%` on `th`, `1px solid var(--color-border)` on `td`) per [NEXORA-077 v2](../tasks/design-reviews/NEXORA-077-rev-2026-12-03-retail-customer-column-v2.md). The table's scroll region keeps its `:focus-visible` indicator, separate from non-interactive main content.

| Element                      | Background Token         | Background Value            | Foreground Token            | Foreground Value            | Border Token / Value                            |
| :--------------------------- | :----------------------- | :-------------------------- | :-------------------------- | :-------------------------- | :---------------------------------------------- |
| **Search Input**             | `--control-bg`           | `#F8FAFC`                   | `--color-text` (`#1F2937`)  | Placeholder `#94A3B8`       | `--control-border` (`#CBD5E1`)                  |
| **Filter Chip ("Đang lọc")** | `--color-filter-chip-bg` | `#FFFBEB`                   | `--color-filter-chip-text`  | `#92400E`                   | `rgba(251, 191, 36, 0.6)`                       |
| **Filter Clear Action**      | `transparent`            | `transparent`               | `--color-filter-chip-clear` | `#B45309` (hover `#78350F`) | `none`                                          |
| **Table Header**             | `--color-primary`        | `#172B4D`                   | `--color-text-on-dark`      | `#FFFFFF`                   | Bottom divider: `1px solid var(--color-border)` |
| **Table Rows**               | `--color-surface`        | `#FFFFFF` (hover `#F8FAFC`) | `--color-text`              | `#1F2937`                   | Bottom divider: `1px solid var(--color-border)` |

### 4. Governance & Token Change Approval

1. **Token Authority**: Root `apps/web/styles/tokens.css` is the sole source of raw colors and public semantic variables. Feature CSS modules must consume `var(--token)`.
2. **Plan-first change governance (ADR-009)**: Record scoped inspection, reuse audit, implementation plan and verification; no authenticated owner approval or GitHub comment is required. Preserve immutable historical snapshots and existing plan/digest bindings.
3. **Automated Regression Verification**:
   - `apps/web/test/form-control-contracts.test.mjs` verifies token acyclicity, CSS policy compliance (zero raw colors in CSS modules), and canonical palette token bindings.
   - `scripts/customer-control-checks.mjs` verifies actual rendered computed styles match canonical tokens for all default and hover interaction states.
   - Dynamic runtime overrides verify that altering a root custom property propagates to all consumers.

## Shared workspace and asynchronous feedback migration

Keyed read/statistics retention, native colgroup and skeleton, and modal-aware Toast follow the v3 Workspace migration. Customer List now uses the seven-column contract below. Standard/wide frame behavior remains owned by the Workspace frame.

The frame contract uses the same Header/content inline gutters 24 desktop / 16 ≤ 900 / 12 ≤ 600, standard max-width 1600 including gutters and wide unrestricted; preserve sidebar 240/72, Header 56 and SSR/mobile behavior. Customer owns column geometry and backend-field truth; shared UI owns generic interaction. Exact backend row/address/status/session rules remain outside this document.

## Reuse, policy and verification

Before any UI change inspect this document and the registry, search actual consumers and choose reuse. Changes to shared defaults require consumer impact and regression verification. Extend the existing CSS declaration/context parser rather than regex-only policy or blanket exceptions. Enforce token existence/cycles/semantic roles, legitimate component mappings and no feature-shadowed public sizes; include negative and valid-future-module tests. No new Python tooling.

Use native Node discovery and existing Chromium CDP session. Test three sizes/omission, type/ref compatibility, native fields, multiline/checkbox behavior, real pointer/keyboard states, public overrides and negative contrast/ownership cases. Full quality/contracts/build/genuine Docker/API/DB/MFA/runtime/HTTPS/data/dev and final-head hosted evidence remain mandatory. Visual acceptance requires opening actual images and DOM measurements at the ten approved viewports, with source/merge lineage and explicit reference differences. Unit or overflow PASS is insufficient.

Exceptions need a concrete consumer/rationale, owner/path, compatibility impact, tests and approved design delta where material. Do not edit approved snapshots. Rollback uses focused source/test/doc commits together, never security assertions, keys or data resets. Current stage outcomes and failures are recorded in task 031 and PR 28.

### Shared Toast and asynchronous outcomes

ToastProvider/useToast/Toast/ToastViewport are neutral UI exports. Workspace owner-keyed provider keeps one bounded/deduplicated queue (3 visible/6 queued), safe text, explicit dismissal, persistent errors and pausable success timers. An open native Overlay registers the sole active viewport so notifications remain inside its top-layer/inert boundary; no provider preserves existing Overlay behavior. Toast does not steal focus. Modal notification placement, pointer/keyboard dismissal, timers and session cleanup require actual browser acceptance.

Customer List/Detail/forms classify API errors with their existing safe mapper and preserve essential inline descriptions. Toast announces API errors once; inline Feedback uses a non-live data-customer-error marker when already announced. Browser gates still assert surface errors and, in API negative cases, an actual error Toast; persistent historical Toasts do not make an otherwise settled surface erroneous. 401 clears retained rows/stats/dialogs/notifications before redirect; generic denial stays latched through failed refresh until accepted success. Power uses a synchronous table-wide gate, not React state as a lock; confirmed write and read reconciliation have separate outcomes and Retry.

### Workspace frame implementation (v3 stage 5)

Canonical navigation metadata supplies `contentVariant`: Customer list/detail use `wide`; Overview/System/Settings use `standard`. Resolution uses the longest available ancestor and rejects prefix near-matches. Unknown routes fall back to standard. `WorkspaceFrame.module.css` owns both Header inner and main frames, centered at 1600px including gutters for standard, unlimited for wide. Root gutter tokens are 24px desktop, 16px at ≤900px and 12px at ≤600px. MainWrapper owns vertical scrolling, so its scrollbar reduces both frames together; Header remains sticky at 56px. Customer no longer selects padding through a pathname-specific CSS class. Sidebar widths/breakpoints and mobile Overlay behavior remain the existing contract. Browser geometry across variants and Sidebar states remains required evidence.

### Customer emphasis and Panel composition (v3 stage 6)

Customer Create and primary drawer/confirmation controls use shared primary/emphasis; Login/MFA keep their existing defaults. NEXORA-074 replaces Customer selected segmented tabs/count dots with shared line tokens and converges pagination to canonical emphasis Pager. Historical selected count/dot white-on-orange appearance remains provenance only. Actual composed-color, hover/focus and runtime measurements remain required.

Panel accepts existing title/children/className plus optional `density` and `actions`. `standard` remains the default; `compact` uses the shared compact surface spacing and heading divider, without outer margin. Customer profile and address sections consume this shared composition; their duplicate card/heading paint was removed. The search field advertises name, code, phone.

Disabled Input/Textarea presentation takes precedence when readonly and invalid are also present; those enabled-state rules exclude `:disabled`. Genuine state probes wait real CSS transitions, verify focus/invalid-focus distinction and compare the combined disabled presentation, restoring native attributes/focus afterward.

Customer List uses two stacked lines in each customer and contact cell. Long text can truncate within each line while the full text stays in the DOM. Name and code share a keyboard-accessible detail link. Browser measurements check each rendered line against its own cell, including long fixtures.

Pending/inactive status text uses its semantic pending foreground mapped to gray-600 (`#475569`), with light background `#F1F5F9` and border `#CBD5E1`. Active status uses emerald-50 (`#ECFDF5`), emerald-700 (`#047857`) text, and emerald-200 (`#A7F3D0`) border.

Retained Customer statistics keep fresh/stale/unavailable metadata without adding visible stale text to the tabbar. Tab contents remain geometrically identical on same-scope refresh; sr-only status and existing table/Toast errors communicate loading or failed reconciliation. Counts remain backend-authoritative and cannot cross owner/search/phone scope. An ambiguous Power response does not establish write failure: retain the table gate through authoritative GET settlement, block on read failure and offer GET-only reconciliation rather than repeating PATCH.

### Customer table skeleton and geometry

`customerColumns` owns the native table tracks. The minimum width is 944px,
with 44px selection, 216px each for customer and contact, 112px packages,
96px addresses, 144px status and 116px actions. Customer and contact share
extra space. Shared 36px actions and 8px block gutters produce about 53px for
normal loaded and skeleton rows, including the separator. Feature CSS shapes
five decorative skeleton rows. Shared ListTable styles supply paint and
reduced-motion behavior.

The header pins vertically. Selection and customer cells pin horizontally, with
the identity offset measured from the rendered selection header. Feature-owned
vertical dividers mark these pins. Sticky cells use opaque surface colors and
follow row hover; the sticky header uses the dark header background and sits
above both pinned columns. A single local viewport reserves scrollbar space to
keep the tracks steady when the row count changes. The Pager sits in a separate
footer.

Header/colgroup stay mounted. Accepted same-query snapshots remain internally; manual
toolbar refresh renders the existing five skeletons instead of real rows or confirmed
empty. Background revalidation retains its existing visible-row behavior. Full-key
changes clear incompatible rows and keep asynchronous announcements. Customer
state placement uses the visible scroll viewport, with a natural-height header.
A local ResizeObserver keeps the pin offset aligned through resizes and
disconnects on cleanup.

## Retail column picker corrective contract (M3 v6)

The Retail unselected option label uses the feature-scoped semantic token
`--color-colpicker-option-unselected-text` → `--gray-400` (`#94A3B8`). Shared
SelectButton stacked defaults and the global `--color-text-muted` (`#64748B`)
remain unchanged. Selected/required labels remain primary navy; required tracking
is bold with its amber badge. The popup uses `--radius-lg` (12px), maximum336px
width,12px padding,8px gaps and a scrollable208px checklist.

Column search inherits shared TextInput typography (14px / 400 / 20px); its leading icon and padding follow the default public icon token. Column search composes TextInput and a ghost icon Button with the standard 36px (`--control-size-default`) square target. Feature CSS owns only clear-button positioning and input accessory padding; shared Button owns hover/focus/disabled states. Clear preserves column selection, keeps the disclosure open, and returns focus to the search input. Native search cancel is suppressed so the two clear mechanisms do not overlap.

SelectButton's standard segmented items inherit `Button` typography (`14px / 500 / 20px`); `.segmented.textActions` retains an intentional compact `11px` (`--font-size-xs`) exception for dense 336px popovers (`Tất cả | Cơ bản | Mặc định`). SelectButton's `appearance` belongs only to single/segmented props; multiple/stacked rejects concrete appearance values (`appearance?: never`), preserving its existing DOM/default styling.

The shared `SelectButton` navy appearance keeps a connected track for scope.
Its outlined appearance gives the expiry choices separate neutral borders
and a navy selected item. Both preserve the standard Button target. The
optional `Checkbox appearance="accent"` paints a canonical orange selection
with a white mark and restores the native high-contrast indicator in forced
colors. Sharing and the Customer list use its default accent colors. Retail
retains its stronger table selection colors and dark-header context via
the shared appearance’s local background overrides.

## AppShell Account disclosure — NEXORA-032

AccountMenu owns the application-specific ZIP-inspired account summary and exactly
three entries. It composes existing shared Button/useDismissable; no shared public
API or default control styling changes. The trigger explicitly selects medium 40px
so its 32px decorative avatar fits Header 56px; menu rows compose shared default Buttons (36px under `--control-size-default`). These deliberate size selections supersede historical migration inventories saying every Header control used default 32px. Mobile (<768px) hides trigger text/chevron; accessible name retains the real username. The summary avatar 40, username 14/600 and subtitle 12 use actual session data and the neutral Tài khoản Nexora label.

Panel geometry: width 256/max viewport-32, radius 12, header padding 16, summary gap 12, entry icon 16, content label 12/normal, inline padding 12, gap 10, radius 8, no row border. Trigger is 40 instead of ZIP 42 to retain the existing shared size API. Account-only avatar/icon tokens preserve global avatar 24 and shared default icon 16px (`--icon-control-default`).

The owner-requested menu appearance is a scoped exception for this AppShell
component: account gray hover and rose logout roles may style shared ghost Buttons
without replacing their size/focus/disabled behavior. Use pressEffect none, no
scale/bounce or ad-hoc focus suppression. The private control sizing aliases remain
owned by shared UI. No generic danger variant/menu framework or global state
palette changes are introduced for this single consumer.

Root tokens own the actual values: account chevron uses a scoped semantic role
for gray400; account hover uses the existing background surface; rose600/rose50 preserve the reference Tailwind4 OKLCH palette through
semantic account logout text/hover roles. Account shadow has the reference two-layer
20px/8px elevation without modifying shared shadow-lg. Other consumers' status,
text-muted, sizes and shadows are unchanged. Native disabled planned entries are
intentionally dimmed; there is no fake enabled destination. Profile/code/role/wallet
and four extra ZIP actions are excluded, so full-reference menu height is not the
product target. Shared focus rings remain visible and reduced motion is respected.

## Carrier ZIP parity scope — NEXORA-033 v2

Carrier composes existing Button, TextInput, Select, TabBar/count badge and Overlay;
no shared API, global control defaults or Customer/Retail appearance changes. Keep
36px default targets (updated from 32px in NEXORA-064), native multiline/focus/disabled behavior and semantic tokens.
ZIP 28/30px targets become 36px; provider-card choices explicitly use large 48px. The
22px switch track sits inside a 36px interactive Button with role=switch and an
accessible name/checked state. Dirty dismissal uses a nested native confirmation.

Scoped source exceptions belong to carrier-connections.module.css: seven-column
auto layout with vertical cell dividers, source badges/logos, navy/rose button
appearances, source typography and fixed overlay geometry. These do not reverse
the Customer table divider policy. Canonical tokens.css owns Carrier rose, sky,
purple, progress fill/divider, selected shadow and success-on-navy semantic roles;
border tokens must not be used as fills/text/shadows. Shared control focus rings
and hit targets remain intact. Source widths apply as width for STT/status/action
and minimum for provider/account/sync/timestamp, rather than seven fixed columns.

Read-only ZIP and candidate renders use identical fixture states, Inter font and
workspace bounds for comparison. Actual shell acceptance independently includes
expanded/collapsed Sidebar and mobile; normalized feature captures do not prove
shell geometry. Unsupported environment/readiness/jobs and backend outcomes stay
unknown/disabled in product; reference-only claims are not copied as facts.

Carrier running badge/note text uses the AA-capable accent-text role, not the
reference's low-contrast orange foreground. Decorative orange icons/progress and
the already authorized shared white-on-orange primary-action exception remain;
this correction does not claim universal WCAG AA for that historical exception.

History inspection is a whole multiline card action, not a fixed-height Button
label. The existing Panel is non-interactive and Button's single-line 36/40/48 API (updated from 32/40/48 in NEXORA-064)
is incompatible with the source row card. Use one native button spanning the full
card (larger than 36px), native Enter/Space, visible inset focus and phrasing-only
children; no nested button or duplicated keyboard handler. This source-specific
exception does not change shared controls. History running chips use their blue
context/dot/Đang chạy label; live stream badges keep the orange progress context.

Connection status remains authoritative on both light tables and navy headers.
Header error background/text/border roles derive from existing rose palette tokens;
the more specific bad-tone selector overrides only colors, preserving badge/control
geometry. Sandbox/Production belong to separate verified environment metadata and
cannot replace the status label. Shared TabBar, Retail-aligned toolbar/footer/table
and all shared control defaults remain unchanged by this corrective scope.

## Search and Retail sticky composition — NEXORA-072

SearchInput is a Tier A composition of existing native controls, not a new sizing
scale. Default/medium/large reuse ControlSize private mappings and canonical tokens.
Standard/compact use space2/space1 for icon-to-text clearance, including dynamic icon
overrides. A private selector owns accessory padding independently of CSS load order.
No shared token default, radius, button size or feature query behavior changes.

Retail Tier C rows own one opaque background variable for ordinary/index/tracking
cells; hover updates that source. Optional index is sticky at zero, tracking follows
the visible configured index width (zero when hidden). Header intersections use the
existing dark header surface above body sticky cells. Widths, order and presets stay
unchanged. Every measured overflowing preset/sidebar state keeps index40px; expanded
nonoverflow tables remain in natural flow. No observer or scroll listener is needed.

## Shared Customer and Retail list visual contract — NEXORA-074

Line TabBar is the current Customer/Retail presentation; Customer uses canonical
labels/icons and the existing manual activation contract. Count badges have stable
20px height. Customer/Retail opt into three-digit minimum reservation, tabular digits,
semibold weight and non-shrink behavior; larger values expand. No badge spinner,
opacity/color shift or visible stale text is introduced during Retail search loading.
Carrier retains its existing default badge geometry/weight; no redesign is implied.

Tier B list composition owns semantic surface/border, radius-lg/shadow-sm, title
block12/inline16,20px/600/28 heading,32px icon box/18px icon,8px action gaps. Toolbar
block12/inline16/gap8 wraps without changing breakpoints or workspace geometry.
Header actions use shared secondary/emphasis and default16px icons; disabled Excel
uses shared disabled foreground. Customer Add remains functional; Retail writes stay
unsupported. Controls still use36/40/48; no global Button palette changes.

Neutral shared table styles use type-table-cell/type-table-heading, uppercase
semibold dark headers,8px block/12px inline cell gutters, horizontal separators and
tabular numbers. Feature geometry remains local. Fixed40px Retail index preserves
its4px inline dense-cell gutter while block becomes8px; this accommodates its native
36px action without changing column/control widths.
Rows and sticky cells share one opaque surface/subtle-hover source and matching
transition/reduced-motion behavior. Intersections sit above ordinary headers, body
sticky cells and ordinary cells; native Overlay remains top-layer authority.

EmptyState owns neutral icon circle, semibold title, muted description and action
spacing, with no implicit live region. Features own classification/alerts/callbacks;
positioning centers content in the visible scrolling viewport using cqw/sticky left0,
not full table width. It does not expand the header or change native column widths.
Footer uses muted surface, top border,12/16 padding, tabular summary and responsive
wrap. Customer/Retail use canonical emphasis/grouped/default-press/non-icon-number
Pager with14px navigation icons; business models/default choices remain separate.

### List manual refresh — NEXORA-074 v2

Customer/Retail manual toolbar refresh uses the existing five native skeleton rows;
Retail mobile uses its five existing skeleton cards, Customer mobile retains its
scrollable native table. Shared RefreshButton rotates only the existing16px icon
while manual intent is active and disables itself with aria-busy. Label, secondary
colors,36px control size, padding/placement and all list geometry remain unchanged.
Reduced motion disables rotation. Initial/query/background reads do not activate
the manual icon. Badges never gain spinner/stale text or changed visual treatment.
Stage-empty Retail retains its existing icon/title/description, without an All CTA.

### Retail table visual contract — NEXORA-077 v3

Retail uses the shared 12px header with 8px × 12px padding and normal letter
spacing. Retail owns its vertical dividers, using the existing on-dark border
tokens. Tracking and Customer remain 150px and 210px. The destination receipt,
destination dispatch, and weight columns use 132px, 130px, and 125px to contain
their full headings. Desktop Customer icon targets are 24px. Mobile Customer
icon targets are 36px, with 14px glyphs in both contexts. Skeleton placeholders
follow each column's alignment and retain the existing loading policy.

### Shared SearchableCombobox visual contract — NEXORA-079

- **Sizing & Typography Alignment**: Field labels match canonical Form Label typography (`--type-label-size` `14px`, `--font-weight-medium` `500`, `--type-label-line-height` `20px`). Combobox input shell consumes canonical `--control-size-default` (`36px`), `--control-size-medium` (`40px`), and `--control-size-large` (`48px`), matching `TextInput`/`SearchInput`/`Select` with `--control-font-size-*` (`14px` default/medium, `16px` large), `font-weight: 400`, `--control-radius`, and shared focus/invalid borders and rings (`--control-focus-border`, `--control-focus-ring`, `--control-invalid-border`, `--control-invalid-focus-ring`). Action icons (`X`, `ChevronDown`, `Check`) and inner clear/trigger hit targets scale from `--icon-control-default|medium|large` (`16/18/20px`) + `--space-2`; popup Retry/Load-more controls reuse Shared `Button` (`variant="secondary"` and `presentation="inline"`).
- **Base UI Floating Sizing**: `SearchableCombobox.module.css` consumes Base UI runtime variables (`--anchor-width`, `--available-width`, `--available-height`) scoped exclusively inside `packages/ui/src/SearchableCombobox.module.css` (registered in `apps/web/test/form-control-contracts.test.mjs` and `apps/web/test/shared-ui.test.mjs`) so closed width follows container constraints, open popup matches anchor width cleanly up to `--available-width`, and long text truncates safely.
- **Option and feedback geometry**. Each Base UI option uses the public 36/40/48 px minimum with 8 px vertical and 12 px horizontal padding. Rows and rich selected content grow with content. The list owns 4 px padding at each scroll edge within the 224 px viewport. The footer and pagination feedback sit outside the scroll region.
- **Option states**. Unselected hover and highlight use surface-muted. Selection uses accent-light and the shared Check. Base UI keyboard highlight adds the full inset focus-ring token, and pointer hover over a selected row adds no decoration. The option divider uses surface-subtle. The approved `#eef2f6` default option avatar background alias (`--_assignment-option-avatar-bg`) and `--color-border-subtle` metadata dot exception live strictly in the NEXORA-079 reference fixture (`apps/web/test/fixtures/searchable-combobox-reference.module.css`) and production `apps/web/features/customers/CustomerPicker.module.css` (reused by the Task 01 modal fixture), while white initials sit on the selected orange avatar and all other production modules stay strictly token-based.

### Retail row selection — NEXORA-091

Retail composes the shared accent Checkbox and supplies its table-specific colors while
retaining the default 36px target and 16px indicator. The table header uses
the on-dark surface and focus ring. Table rows and cards use a light
surface, a focus ring and an enabled unchecked border with at least
3:1 contrast under the default theme. Checked and mixed inputs use the darker brand orange
with a white check or minus. Forced-colors uses native appearance. Selection
and Tracking are the sticky leading tracks. The 40px system track defines the Tracking offset during
horizontal overflow, and the 184px Tracking column keeps Copy accessible.
Actions can be hidden through the existing picker. Eye is interactive and
Share uses a native disabled compact Button with an accessible description.
Selected table cells and mobile cards use the same light accent surface,
including pinned cells. The Retail command deck uses default 36px secondary
and emphasis Buttons for Share and Bulk Customer Update. The modal entry
activates with an accepted selection.
The bulk customer label can wrap as the viewport narrows and keeps the
standard minimum control height. On a narrow toolbar, Search wraps onto a
separate line when sharing a row would leave too little typing space.
The valid unlinked Customer hint has a decorative accent dot. Canonical
stage text accompanies badge colors, and unknown status uses a separate
neutral variant.
