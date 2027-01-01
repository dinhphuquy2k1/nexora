# Reusable Components Registry

This registry catalogues canonical, reusable technical components and shared vocabularies in Nexora, established per [ADR-009](../decisions/mandatory-pre-code-design-review.md). Before proposing or implementing new primitives, contributors must consult this inventory to avoid redundant implementations.

---

## 1. UUID Validator

- **Owner Path**: `packages/shared/src/validation/uuid.ts`, exported through `@nexora/shared/validation`; API callers retain the compatible `apps/api/src/common/validation/uuid.ts` re-export.
- **Exported Contract**: `export function isUuid(value: unknown): value is string;`
- **Intended Consumers**: All API domain modules, application input validation boundaries, controller parameters, and service layers (e.g. Customer, Carrier, Identity, Shipments), plus browser response guards requiring UUID transport identifiers.
- **Supported Behavior**:
  - Validates 8-4-4-4-12 hexadecimal groups.
  - Case-insensitive acceptance (matches both lowercase and uppercase hex characters).
  - Validates all standard UUID versions and variants without restriction.
  - Zero implicit trimming (leading or trailing whitespace returns `false`).
  - Pure type predicate (`value is string`).
- **Explicit Non-Goals**:
  - Does not generate UUIDs (UUID generation remains owned by PostgreSQL `gen_random_uuid()` or `node:crypto`).
  - Does not enforce domain-specific error mapping or lowercase normalization (callers perform their own domain error handling and `.toLowerCase()` where required).
- **Dependency Restrictions**: Strictly zero external dependencies. Pure TypeScript.
- **When to Reuse**: Whenever an API module or browser response guard needs to validate whether an unknown value or string conforms to the standard 8-4-4-4-12 UUID format.
- **When NOT to Reuse**: Do not use for non-standard IDs (e.g. ULID, NanoID, sequential integers).

---

## 2. Lowercase Hex64 Validator

- **Owner Path**: `apps/api/src/common/validation/hex.ts`
- **Exported Contract**: `export function isLowercaseHex64(value: unknown): value is string;`
- **Intended Consumers**: Identity token validation, setup links, MFA challenges, session tokens, and recovery code hashes.
- **Supported Behavior**:
  - Validates exactly 64 lowercase hexadecimal characters (`[0-9a-f]{64}`).
  - Case-sensitive (uppercase or mixed case returns `false`).
  - Zero implicit trimming.
  - Pure format validation.
- **Explicit Non-Goals**:
  - Does not perform cryptographic hashing (SHA-256 remains owned by `node:crypto`).
  - Does not enforce token expiration, replay protection, or authorization.
  - Does not conflate different business token lifecycles into a single type.
- **Dependency Restrictions**: Zero dependencies. Pure TypeScript.
- **When to Reuse**: Whenever validating strings that must be exactly 64-character lowercase hex digests (e.g. SHA-256 output).
- **When NOT to Reuse**: Do not use for generic hex strings of arbitrary length, case-insensitive hex, or token authorization logic.

---

## 3. PhoneNumber Value Object

- **Owner Path**: `apps/api/src/common/value-objects/phone-number.ts`
- **Exported Contract**:
  - `export class PhoneNumber`
  - `PhoneNumber.parse(value: unknown, defaultCountry?: CountryCode): PhoneNumber`
  - `phone.value: string` (immutable E.164 representation, e.g. `+84912345678`)
  - `phone.equals(other: unknown): boolean`
  - `export class InvalidPhoneNumberError extends Error`
- **Intended Consumers**: Customer domain, recipient address records, future Identity user contact, and future Shipment dispatch/recipient contacts.
- **Supported Behavior**:
  - E.164 normalization using pinned `libphonenumber-js/max`.
  - Telephone validity checks per country numbering plans.
  - Rejection of extensions (`phone.ext`).
  - Value-based equality (`.equals()`).
  - Immutable instance (`Object.freeze`).
  - Explicit default country context parameter for national number parsing (e.g. `"VN"`).
- **Explicit Non-Goals**:
  - Does not assume phone belongs to a Customer or enforce uniqueness.
  - Does not send SMS or OTP codes.
  - Does not throw domain-specific errors (throws `InvalidPhoneNumberError`).
  - Does not enforce raw input length limits (domain policy boundary handles raw length, e.g. Customer max 64).
- **Dependency Restrictions**: Limited to pinned `libphonenumber-js/max`. No NestJS, Prisma, or business domain imports.
- **When to Reuse**: Whenever parsing, validating, and normalizing telephone numbers to E.164 format across backend domains.
- **When NOT to Reuse**: Do not use in `@nexora/shared` (heavy phone metadata library is not browser-safe for frontend bundles).

---

## 4. CountryCode Value Object

- **Owner Path**: `apps/api/src/common/value-objects/country-code.ts`
- **Exported Contract**:
  - `export class CountryCode`
  - `CountryCode.parse(value: unknown): CountryCode`
  - `code.value: string` (immutable ISO 3166-1 alpha-2, e.g. `"VN"`, `"US"`)
  - `code.equals(other: unknown): boolean`
  - `export class InvalidCountryCodeError extends Error`
- **Intended Consumers**: Customer Address, Carrier routing, and future Shipment destination/origin countries.
- **Supported Behavior**:
  - ISO 3166-1 alpha-2 validation using pinned `i18n-iso-countries`.
  - Trimming and uppercase normalization (e.g. `" vn "` → `"VN"`).
  - Explicit exclusion of unrecognized code `"XK"`.
  - Immutable instance (`Object.freeze`).
  - Value-based equality (`.equals()`).
- **Explicit Non-Goals**:
  - Does not own address hierarchy, provinces, or postal codes.
  - Does not dictate default country policy (e.g. Customer address default `"VN"` remains Customer domain policy).
  - Does not couple postal country to telephone parsing country.
- **Dependency Restrictions**: Limited to pinned `i18n-iso-countries`. No NestJS, Prisma, or business domain imports.
- **When to Reuse**: Whenever validating ISO 3166-1 alpha-2 country codes across backend domains.
- **When NOT to Reuse**: Do not use for province, district, or ward level administrative boundaries.

---

## 5. Generic Safe HTTP Error Message

- **Owner Path**: `apps/api/src/common/http/error-messages.ts`
- **Exported Contract**: `export const GENERIC_ERROR_MESSAGE = "Không thể thực hiện yêu cầu";`
- **Intended Consumers**: All API domain error mappers (Customer, Identity, Carrier).
- **Supported Behavior**: Centralized Vietnamese safe generic error message string for public error envelopes.
- **Explicit Non-Goals**:
  - Does not define HTTP status codes (domains keep their own status code mapping).
  - Does not replace feature-local specific messages for domain conflicts (e.g. "Tên đăng nhập đã tồn tại", "Cần chuyển địa chỉ mặc định trước khi xóa").
- **Dependency Restrictions**: Zero dependencies. Pure string constant.
- **When to Reuse**: Whenever an API error mapper needs a safe generic message without exposing internal system details.
- **When NOT to Reuse**: Do not use when a specific, actionable business validation error message is required.

---

## 6. Shared CustomerStatus & Presentation Labels

- **Owner Path**:
  - Codes: `packages/shared/src/customer-status.ts`
  - Labels: `packages/shared/src/customer-status-labels.ts`
  - Barrel: `packages/shared/src/index.ts`
- **Exported Contract**:
  - `CustomerStatus = { ACTIVE: "ACTIVE", INACTIVE: "INACTIVE" } as const`
  - `type CustomerStatusCode = "ACTIVE" | "INACTIVE"`
  - `isCustomerStatus(value: unknown): value is CustomerStatusCode`
  - `CustomerStatusLabelsVi: Record<CustomerStatusCode, string>`
- **Intended Consumers**:
  - `CustomerStatus` / `CustomerStatusCode`: API Domain `CustomerStatusVO`, API Presentation DTOs, Web frontend pages/components.
  - `isCustomerStatus`: Web Customer list/detail response validation through `@nexora/shared`; membership derives from canonical codes without coercion or normalization.
  - `CustomerStatusLabelsVi`: API Presentation presenter (`statusLabel` response property), Web Customer profile status dropdown and statistics tabs. List/Detail `CustomerBadge` displays the API response `statusLabel` directly; shared status codes still control badge tone.
- **Supported Behavior**:
  - Browser-safe, framework-independent, single source of truth for customer status codes and Vietnamese presentation labels.
  - Pure code leaf subpath allows backend Domain to import codes without loading presentation labels.
- **Explicit Non-Goals**:
  - Does not replace Domain `CustomerStatusVO` validation or Aggregate transition rules.
  - Does not permit Domain to import presentation labels.
- **Dependency Restrictions**: Zero dependencies. Browser-safe ESM and CommonJS exports.
- **When to Reuse**: Whenever API Presentation or Web frontend needs customer status codes or their display labels.
- **When NOT to Reuse**: Do not use in Domain business logic for display strings; Domain only uses codes.

---

## 7. Canonical Form Control Primitives

- **Owner Path**:
  - Components: `packages/ui/src/Controls.tsx`
  - Styling: `packages/ui/src/Controls.module.css`
  - Barrel: `packages/ui/src/index.tsx`
- **Exported Contract**:
  - `Button(props: ButtonProps)` renders a single native button and accepts
    its native ref. The exported union is `StandardButtonProps` |
    `InlineButtonProps` | `CompactButtonProps`, discriminated by
    `ButtonPresentation`. Standard maintains existing native form types,
    sizes, variants, `icon`, `pressEffect`, and primary default.
    `buttonClassName` remains available for styling navigation links.
  - Inline exposes `InlineButtonTone`. Compact exposes `CompactButtonSize`
    and `CompactButtonTone` and requires `aria-label` or `aria-labelledby`.
    Both use native `type="button"` and exclude standard variant, size, icon
    and press-effect props.
  - `export function TextInput(props: TextInputProps): JSX.Element`
  - `export function Textarea(props: TextareaProps): JSX.Element`
  - `export function Checkbox(props: CheckboxProps): JSX.Element`
  - `export function Select(props: SelectProps): JSX.Element`
- **Intended & Active Consumers**:
  - Login (`LoginForm`), Setup (`SetupForm`), modal dialogs and Customer M2 forms/filters.
  - Retail uses inline for Customer assignment and tracking detail, and
    compact for Customer Edit and More, the index Eye, and tracking Copy.
  - Public table-action tokens live in `apps/web/styles/tokens.css`.
    `Controls.module.css` maps those tokens to targets and interactive states.
    The control type fixture, Chromium shared controls suite, and Retail
    browser suite verify the public contract, runtime sizing and consumers.
- **Supported Behavior**:
  - **Canonical Sizing & Typography Contract**: `size="default"` → shared `--control-size-default` (`36px`), `size="medium"` → `40px`, `size="large"` → `48px` (used on Login/MFA/Setup primary controls), `border-radius: var(--control-radius)` (default `8px`), `box-sizing: border-box`, and `font-size: var(--_control-font-size)` (`14px` default/medium, `16px` large; button weight `500`, input/textarea weight `400`, shared across `TextInput`, `Button`, and `Textarea` for cohesive typography scaling).
  - **State Parity**: Complete contract covering default, hover, focus/focus-visible, disabled, readonly, invalid (`aria-invalid="true"`), and placeholder.
  - **State Precedence**: Focus and invalid states strictly override hover styling via `:not(:focus):not([aria-invalid="true"])`.
  - **Button Contrast & Canonical Palette**: Primary button uses `--color-text-on-accent: var(--color-white)` (`#FFFFFF`) on `--color-accent: var(--brand-orange)` (`#F58A24`), transitioning foreground on hover (`--color-accent-hover`: `#E07716`) to `--color-text-on-accent-hover` (`#FFFFFF`) with `color 0.15s ease` per the authorized canonical palette fidelity contract (replacing the earlier `#172B4D` on `#F58A24` draft). Disabled button preserves `--control-disabled-text`. Verified on real rendered elements in genuine `:hover` state via CDP pointer dispatch, and negative regression tests prove inaccessible contrast/token regressions fail closed.
  - **Textarea Parity**: Retained in `@nexora/ui` to guarantee domain-neutral form control contract parity with `TextInput`. Reuses identical colors, borders, radius, focus rings, disabled/readonly/invalid states, with default three rows, size-aware multiline minimum and vertical resize.
  - **Self-Contained Styling**: Owns all default control appearance in `Controls.module.css` through direct token consumption.
- **Styling / Token Dependencies**:
  - Sizing & Radius: `--control-size-default/medium/large`, `--control-radius`, size-specific `--control-padding-default/medium/large`, `--control-padding-block-default/medium/large`, `--control-font-size`.
  - Colors & States: `--control-bg`, `--control-bg-focus`, `--control-text`, `--control-placeholder`, `--control-border`, `--control-border-hover`, `--control-focus-border`, `--control-focus-ring`, `--control-disabled-bg`, `--control-disabled-text`, `--control-disabled-border`, `--control-readonly-bg`, `--control-invalid-border`, `--control-invalid-focus-ring`, `--color-accent`, `--color-accent-hover`, `--color-text-on-accent`, `--color-text-on-accent-hover`.
- **Fallback Policy**:
  - `apps/web`: Mandatory theme tokens guaranteed by root `tokens.css`; fallbacks in `apps/web` are prohibited.
  - `packages/ui`: Standardized on direct canonical token consumption (`var(--control-border)`). Standalone fallbacks are permitted only where an explicit standalone-consumer contract requires independent execution outside the Nexora theme.
  - Deeply nested fallback chains (e.g. `var(--a, var(--b, c))`) and repeating raw hex values solely to echo default theme tokens are forbidden.
- **Explicit Non-Goals**:
  - Does not manage form submission, data-binding, or validation logic. Consuming feature components handle validation.
  - Does not use `!important` or broad global selectors.
- **Native Select Contract (M2)**:
  - Standard established: `size="default"` → shared `--control-size-default` (`36px`), identical borders, radius (`8px`), background, and focus ring matching `TextInput`.
  - `Select` is exported from Controls.tsx and shares the input class/state tokens; actual consumers are Customer status/page-size/replacement filters. It is a native select, without a custom listbox or invented readonly state. Browser parity remains an executed acceptance gate.
  - Retail operators opt into `picker="accent"` for a themed native single-select picker where base-select and the picker selector are supported. Multiple selects, forced colors and unsupported engines retain platform behavior. Field search still uses SearchableCombobox.
  - `Radio` wraps one native radio in a label with size tokens. Supply one shared name for an exclusive group. Retail owns the linkage descriptions and card layout. Independent stage and Customer choices continue to use Checkbox.
- **When to Reuse**:
  - Whenever rendering standard text inputs, textareas, primary buttons, or checkboxes across web features.
- **When NOT to Reuse**:
  - Do not create duplicate local control styles or custom `<input>` styling in feature CSS Modules.
  - Do not render raw HTML `<button>` or `<input>` for primary form interactions.

---

## 8. Modal Dialog & Overlay Primitive

- **Owner Path**:
  - Component: `packages/ui/src/Overlay.tsx`
  - Styling: `packages/ui/src/Overlay.module.css`
  - Barrel: `packages/ui/src/index.tsx`
- **Exported Contract**:
  - `export function Overlay(props: OverlayProps): JSX.Element`
- **Intended Consumers**:
  - Mobile navigation drawer (`ShellClient`), Login help dialog (`LoginForm`), and future feature confirmation/modal dialogs.
- **Supported Behavior**:
  - Native HTML `<dialog>` with top-layer placement, background inerting, keyboard focus trapping, Escape key closing, backdrop click dismissal, and body overflow restoration on unmount. Optional `className` provides a neutral layout slot for Customer right-side form drawers; it does not replace native focus/close behavior.
- **Styling / Token Dependencies**:
  - Background & Elevation: `--color-surface`, `--color-border`, `--shadow-lg`, `--radius-lg`.
  - Backdrop: `rgb(15 23 42 / 55%)` (or `rgba(15, 23, 42, 0.55)`) applied strictly to `::backdrop` or `.overlay::backdrop`; compound selector lists containing non-backdrop elements are forbidden.
- **Fallback Policy**:
  - Standalone fallbacks are not permitted for Overlay; direct semantic token references are enforced.

- **Explicit Non-Goals**:
  - Does not replace lightweight popovers; popovers use `useDismissable` hook.
- **When to Reuse**:
  - Whenever modal dialogs, drawers, or alert overlays are required.
- **When NOT to Reuse**:
  - Do not use for lightweight dropdown menus or tooltips (use popover semantics via `useDismissable`).

---

## 9. Content Card Panel Primitive

- **Owner Path**:
  - Component: `packages/ui/src/Panel.tsx`
  - Styling: `packages/ui/src/Panel.module.css`
  - Barrel: `packages/ui/src/index.tsx`
- **Exported Contract**:
  - `export interface PanelProps { title: string; children: ReactNode; className?: string; }`
  - `export function Panel(props: PanelProps): JSX.Element`
- **Intended Consumers**:
  - Overview cards (`/`), System health status panels (`/system`), and Settings sections (`/settings`).
- **Supported Behavior**:
  - Semantic `<section>` container with consistent title typography (`<h2>`), internal padding, border, radius, and subtle elevation.
  - Scoped paragraph styling resets paragraph bottom margin on `:last-child`.
- **Styling / Token Dependencies**:
  - Background & Border: `--color-surface`, `--color-border`, `--color-primary`, `--radius-lg`, `--shadow-sm`.
- **Fallback Policy**:
  - Permitted standalone fallbacks matching root theme (`#ffffff`, `#e2e8f0`, `12px`).
- **When to Reuse**:
  - Whenever grouping related information or settings into a distinct content card across pages.
- **When NOT to Reuse**:
  - Do not use as a generic unstyled wrapper; use a layout `<div>` instead.

---

## 10. Status Indicator Badge Primitive

- **Owner Path**:
  - Component: `packages/ui/src/StatusBadge.tsx`
  - Resolver: `packages/ui/src/status-tone.ts`
  - Styling: `packages/ui/src/StatusBadge.module.css`
  - Barrel: `packages/ui/src/index.tsx`
- **Exported Contract**:
  - `export interface StatusBadgeProps { ok: boolean | null; children: ReactNode; className?: string; }`
  - `export function StatusBadge(props: StatusBadgeProps): JSX.Element`
  - `export function resolveStatusTone(ok: boolean | null): "good" | "bad" | "pending"`
- **Intended Consumers**:
  - System health indicators (`/system`), session connection badges, Customer M2 badges and future Shipment indicators.
- **Supported Behavior**:
  - Maps tri-state boolean (`true` -> `good`, `false` -> `bad`, `null` -> `pending`) to semantic status colors.
  - Renders inline-flex pill badge with uppercase styling, 12px font size, and full border radius.
- **Styling / Token Dependencies**:
  - Status tokens: `--color-status-success-*`, `--color-status-error-*`, `--color-status-pending-*`, `--radius-full`.
- **Fallback Policy**:
  - Permitted standalone fallbacks matching root semantic status colors.
- **When to Reuse**:
  - Whenever rendering tri-state health, connectivity, or operational readiness indicators.
- **When NOT to Reuse**:
  - Do not use for domain-specific multi-state business badges (e.g. Shipment tracking stages); use domain-specific tag components instead.

---

## 11. Shared Line TabBar & TabCountBadge

- **Owner Path**:
  - Components: `packages/ui/src/TabBar.tsx`, `packages/ui/src/TabCountBadge.tsx`
  - Styling: `packages/ui/src/TabBar.module.css`
  - Barrel: `packages/ui/src/index.tsx`
- **Exported Contract**:
  - `export interface TabBarItem<T extends string> { id: T; title: string; icon?: ReactNode; activeIconColor?: string; disabled?: boolean; tooltip?: string; }`
  - `export interface TabBarProps<T extends string> { items: readonly TabBarItem<T>[]; value: T; onValueChange: (value: T) => void; renderTrailing?: (item: TabBarItem<T>, state: { active: boolean }) => ReactNode; idPrefix: string; panelId: string; ariaLabel: string; }`
  - `export function TabBar<T extends string>(props: TabBarProps<T>): JSX.Element`
  - `export interface TabCountBadgeProps extends ComponentPropsWithoutRef<"span"> { value?: number; active?: boolean; ariaLabel?: string; srText?: string; reserveDigits?: 3; className?: string; }`
  - `export function TabCountBadge(props: TabCountBadgeProps): JSX.Element`
- **Intended Consumers**:
  - Retail Packages list page (`/shipments/retail`).
  - CustomerStatsBar adapter and Carrier Connections; both use the existing line/manual contract.
- **Supported Behavior**:
  - Single display style: LINE TABBAR (underline indicator).
  - Controlled selection via `value` and `onValueChange`. Selecting the active tab is a no-op.
  - Manual keyboard activation per W3C APG Tabs (Arrow keys navigate focus without changing selection/URL; Enter or Space activates).
  - Horizontal scrolling track with responsive overflow buttons (left/right) that do not overlay tab text or badges.
  - Automatic container-relative scrolling to keep the selected and focused tab in viewport.
  - One ResizeObserver tracks outer capacity, scroll track and intrinsic tab list, including count updates with stable item references. Overflow uses no-controls outer content capacity; left/right reachability uses the rendered track, preventing control-induced hysteresis.
  - Focused scroll controls recover to the valid roving tab before disable/removal; external focus and controlled selection are preserved.
  - Clean observer and listener lifecycle teardown via `useEffect`.
  - Accessible semantics: `role="tablist"`, `role="tab"`, `aria-selected`, `aria-controls`, `aria-label`, roving `tabIndex`.
  - `TabCountBadge` supports exact numeric counts (including `0`), uncounted states (`undefined` displays `—`), tabular numbers, and stable height to prevent layout shifts.
- **Styling / Token Dependencies**:
  - Dedicated Line tokens: `--color-tab-line-indicator`, `--color-tab-line-selected-text`, `--color-tab-line-unselected-text`, `--color-tab-line-hover-bg`, `--color-tab-line-border`, `--color-count-line-selected-bg`, `--color-count-line-selected-text`, `--color-count-line-unselected-bg`, `--color-count-line-unselected-text`.
- **Explicit Non-Goals**:
  - No capsule, pipeline, cards, or KPI tab styles.
  - No style switcher dropdown or `variant` prop.
  - No internal API calls, React Context, or URL synchronization (parent owns business state).
- **When to Reuse**:
  - Whenever a list or dashboard requires top-level category or status switching using an accessible underline-style tab bar with optional count badges.
- **When NOT to Reuse**:
  - Do not use for segmented toggle button groups; Customer status navigation now uses this line component.
  - Do not use for in-table actions or button groups.

## Shared SelectButton (@nexora/ui, NEXORA-031 M3 v5/v6)

- **Owner Path**: `packages/ui/src/SelectButton.tsx`, `packages/ui/src/SelectButton.module.css`
- **Exported Contract**:
  - `export interface SelectButtonOption<T extends string> { value: T; label: string; disabled?: boolean; }`
  - `export type SelectButtonProps<T extends string> = ...` (discriminated union of single segmented and multiple stacked modes)
  - `export function SelectButton<T extends string>(props: SelectButtonProps<T>): JSX.Element`
- **Intended Consumers**:
  - Retail Column Picker (`RetailColumnPicker.tsx`): single segmented with `appearance="text-actions"` for presets (all, basic, default) and multiple stacked for column visibility.
  - Shipment Sharing: single segmented with `appearance="navy"` for scope and result filters, and `appearance="outlined"` for expiry.
  - Potential future consumer: `AddressForm.tsx` (address label chips, supports `allowEmpty=true`). Note: Customer UI is NOT migrated in PR #29.
- **Supported Behavior**:
  - Exactly two supported modes and layouts:
    1. `mode: "single", layout: "segmented"`: Composes `@nexora/ui` `Button` with `aria-pressed`, controlled single value, optional `allowEmpty` (default `false`). Supports `appearance?: "default" | "text-actions" | "navy" | "outlined"`:
       - `"default"`: Segmented pill container with white raised button on selected item, subtle border and shadow.
       - `"text-actions"`: Flat action container with decorative `|` separators, hoverable transparent buttons without raised selected pill/shadow, designed for fast action presets.
       - `"navy"`: A neutral track with a navy selected item and on-dark label. Use for dense modal decisions with a strong selected state.
       - `"outlined"`: Separately bordered neutral choices with a navy selected state, used by Shipment Sharing expiry.
    2. `mode: "multiple", layout: "stacked"`: Composes `@nexora/ui` `Checkbox` with native `input[type=checkbox]`, full-row clickability, custom trailing content support via `renderOption`. Concrete `appearance` values are rejected (`appearance?: never`); appearance is single/segmented-only. The compiler uses inherited strict mode without exactOptionalPropertyTypes, so explicit undefined retains standard optional-property behavior. Stacked items render muted slate for unselected rows and primary navy with muted background for selected rows.
  - Retail-specific unselected text uses `--color-colpicker-option-unselected-text`; shared muted-text defaults and other consumers are unchanged. Its search now uses the shared SearchInput composition, including native ref and consumer-owned clear/focus behavior (NEXORA-072).
  - Invariant: Toggling multiple stacked options preserves selected values outside the current filtered `options` list.
  - Zero external dependencies: no PrimeVue, PrimeReact, Radix, React Aria, Base UI, or shadcn.
- **Explicit Non-Goals**:
  - No single stacked or multiple segmented modes.
  - No fake checkboxes or nested labels.
  - No business domain logic or Shipment knowledge in `@nexora/ui`.

### Neutral action hierarchy (Customer M2 actual consumers)

Button primary(default)/secondary/ghost/ghost-on-dark variants share control sizing/radius/font, focus ring and disabled behavior. Secondary uses surface/text/border semantic tokens; ghost uses transparent surface and semantic text; ghost-on-dark uses transparent fill, `--color-text-on-dark-muted`, `--color-surface-on-dark-hover`/`--color-text-on-dark` hover and `--focus-ring-on-dark` focus for dark-surface modal headers; none relies on feature CSS state overrides. `icon` makes width/min-width equal to the selected control size, retaining canonical hit target; consumers provide an accessible name. Actual consumers: Customer toolbar/reload/clear, pagination, profile/address inline actions, drawer Cancel/Save, and Retail Customer Assignment modal header close (`ghost-on-dark`). Input/Select/Textarea share the approved size API; multiline/native multiple exceptions remain. New root semantic text-on-dark accent and accent-border tokens belong to dark brand icons/default-address emphasis, not interchangeable palette shortcuts. Genuine computed-style/contrast/token-override and M1/Login regression remain acceptance requirements.

### v3 shared control API migration

Controls export `ControlSize` (`default | medium | large`), typed native/ref props, `ButtonVariant` (`primary | secondary | ghost | ghost-on-dark | emphasis | navy`) and `buttonClassName` for real navigation presentation. The Retail filter disclosures and saved preference dialogs consume `navy`. Input and Select omit numeric native size. Textarea honors explicit `rows={1}` and `rows={2}` and enforces its three-line minimum for `rows >= 3`. Native multiple Select retains auto-height. `Controls.module.css` owns private mappings and control states. The [Design System](design-system.md) owns current defaults and public runtime points.

## Shared Toast and modal viewport

Owner: packages/ui/src/Toast.tsx, toast-state.ts and Toast.module.css. Exports ToastProvider, useToast, ToastViewport, Toast and ToastMessage. Domain/transport-neutral bounded queue and live-region/dismissal/timeout behavior; actual consumers are Customer List/Detail read feedback and profile/address/default/delete/Power mutations. AppShell keys provider by verified user identity; native Overlay registers its optional active viewport. No API calls, Customer imports, raw HTML or browser persistence. See [Design System](design-system.md); static/SSR tests do not replace native dialog/focus/session/CDP acceptance.

Toast messages may include an optional native action supplied by the feature.
They follow the existing timeout and pause behavior. An active modal shows
ordinary notifications and leaves interactive notices queued for the workspace.
Customer Create supplies its profile link after the authoritative read completes.

Panel now supports optional standard/compact density and actions; Customer Detail
uses compact panels for profile/addresses. Workspace frame CSS is shared by Header
inner/main and is selected by canonical route metadata. ToastProvider/Viewport API
and all size/color contracts are owned by [Design System](design-system.md).

## Shared BE/FE validation (NEXORA-031, 2026-10-27)

- **Canonical owners**: `packages/shared/src/validation/pagination.ts`, `text.ts`, and `customer-limits.ts`, exported through `@nexora/shared`. The domain-safe pure functions are also explicitly exported through `@nexora/shared/validation`; only this narrow subpath is allowed by the API domain purity boundary (in addition to the historical CustomerStatus import).
- **Consumers**: Customer frontend URL/form parsing and backend Customer input/query validation; future modules may reuse the pure primitives but must declare their own domain policies.
- **Pagination**: `page` defaults to 1, `pageSize` defaults to **20** in both API and UI; maximum page size 100, page/offset maximum 2147483647. Canonical positive decimal syntax, safe integer and offset guards are shared. Duplicate/unknown HTTP query parameter checks remain at the corresponding boundary.
- **Text**: pure trimmed string bounds and optional raw-length-before-trim checks. `CustomerInputLimits` describes Customer transport policy, not a global limit for every domain.
- **Phone (option A)**: Frontend validates raw requiredness/length/trim only, enforcing the Customer 64-character input limit **before** trim; backend trims first, then checks the 64-character bound and authoritatively validates/normalizes E.164 using `apps/api/src/common/value-objects/phone-number.ts`. This pre-existing UX/API difference is protected by independent Web/API compatibility tests: a padded number over 64 raw characters is rejected by Web, but can be valid directly through the API. No phone-number parsing library is added to browser/shared bundles.
- **Boundaries**: shared never throws NestJS/React/Customer errors or imports application packages; backend retains Domain VOs, Zod email format, owner invariants and HTTP error mapping; frontend retains field messages and safe UX. `scripts/boundaries.mjs` enforces that each file under `packages/shared/src/validation/` imports/re-exports only relative modules within that directory; shared modules outside validation, framework packages and other dependencies are prohibited. Positive and negative boundary tests protect this constraint.
- **Date validation**: no speculative date utility; extract only when a concrete BE/FE consumer appears.

## Bounded pagination presentation window

`apps/web/lib/pagination.ts` owns the pure population-independent `pageWindow()`
used by Customer and Retail pagination. Customer keeps its `customerPageWindow`
alias for compatibility; the existing algorithm and tests are unchanged. This
helper owns only bounded page-number presentation, not feature page-size defaults,
API pagination authority, query validation or read/mutation lifecycle.

## Shared Pager

Owner: `packages/ui/src/Pager.tsx` and `Pager.module.css`, exported by `@nexora/ui`.
A controlled presentation primitive: features supply page/window, explicit
first/previous/next/last targets, five independent disabled states, selection
callback, icon nodes and accessible labels. It never derives counts, authority,
page windows, URLs or reset policies. `summary: ReactNode` retains feature markup;
optional `pageSize: ReactNode` retains the real feature Select and callback.
`summaryClassName` preserves the existing summary wrapper when supplied.

Actual consumers: CustomerPagination, RetailPagination,
CarrierConnectionPagination and SyncHistoryPanel. Customer/Retail now converge to
canonical emphasis selection,14px navigation icons, grouped numbers, default press
and non-icon numbers. Carrier account and history configurations remain unchanged;
history retains its icon numbers and inline number layout. Feature CSS retains responsive/outer geometry;
Pager owns common control and grouped-number layout. `currentPageKnown` controls
current-page semantics separately from the supplied disabled states. Features
must explicitly disable navigation when data is unavailable or estimated.
Decorative separators (`…`) are always `aria-hidden="true"` regardless of
`numberLayout`. Retail's native nav has the descriptive label
`Phân trang kiện lẻ`; the feature's outer role-less div no longer owns an
ARIA label. Both are intentional M5 v3 accessibility corrections.

### Canonical configuration for new screens

New screens omit selectedVariant (default emphasis), keep numberLayout grouped (default), pressEffect scale (default), numberIcon false (default) and pass 14px navigation icons. selectedClassName, unselectedClassName, numberIcon, numberLayout="inline" and pressEffect="none" exist only to preserve the approved appearance of existing screens; new screens must not use them. NEXORA-074 converges Customer to this canonical configuration. Carrier filter CSS remains separate; historical NEXORA-052 did not change either.

## Web FilterPopoverShell

Owner: `apps/web/components/filter-popover/FilterPopoverShell.tsx` and its CSS.
Tier B Web component, consumed by RetailFilterPopover and CarrierFilterPopover;
not exported by `packages/ui`. Reuses Web `useDismissable` rather than copying it.
Owns trigger/panel/header/close markup, open state, refs, stable generated IDs,
Escape/outside listeners through the hook, initial field focus and restoration.

The form render slot receives `close()` for successful feature submission/cancel;
explicit close restores trigger focus. Outside dismissal preserves the clicked
target's focus; Escape delegates restoration to the existing hook. `onDismiss`
allows Carrier to clear its existing transient error; trigger toggling preserves
drafts/errors as before. Retail/Carrier retain fields, operators, values,
provider/environment availability, validation, duplicate/max-12 policy and onAdd.
The shell imports no feature model. Existing trigger/dialog accessible names and
press effects remain; `aria-controls` is present only while open, references the
rendered dialog and uses the same stable id after close/reopen. Low-specificity surface/header/form defaults allow class hooks for
existing feature geometry, typography and mobile positioning, not control-state
redesign. Retail retains its compact surface; Carrier retains its wider padded
surface and heading/field/footer spacing.

RetailColumnPicker retains its independent feature anchor CSS, and
CarrierSyncInspection retains the feature pageButtons rule for issue navigation;
neither is an additional M5 consumer. Their existing behavior is preserved rather
than extending this extraction beyond the agreed four pagers/two filters.

## Shipment core code leaves

packages/shared/src/shipment/index.ts exports ShipmentKind, LogisticsStage and
ShipmentChargeCode (as const plus derived unions) via @nexora/shared/shipment for
the approved API/future Web contract. No labels or Aggregate behavior in this leaf.
Shipment Domain owns DecimalValue and strict provider commands; other domains do
not import these business policies. Common isUuid and shared parsePagination remain
the neutral primitives, not duplicated in Shipment. Extend vocabulary lint with new
stored code contexts; migrations keep explicit SQL CHECK values and real PG parity.

The same browser-safe shipment subpath exports ShipmentSearchOperator
and its derived ShipmentSearchOperatorCode for the closed Search wire
vocabulary. ShipmentSearchOperators remains the ordered field-specific
matrix used by the API parser, OpenAPI generator and Retail editor. Use that
matrix for admissibility and the generated SDK for condition shapes.
Retail owns operator labels, editor defaults and warning predicates.
Use stageLabel in apps/web/features/retail-packages/presentation.ts for
Shipment rows, history, filter options and single-stage chips. Keep the
separate tab mapping and disputed captions. Retail checks incoming Saved
stage and preset membership with the same filter-values.ts predicates as
the editor and uses shared isUuid for Customer IDs. Preserve valid wire
values and reject the entire unreadable response before applying it.
Deploy the Web and API from the same revision. No storage change is involved.

Retail Shipment integration uses the existing Pager with server totals; advanced
filter disclosure remains disabled while its standalone consumer behavior is retained.
TabBar tooltip passes an optional native button title for unavailable tabs without
changing default styles or geometry.

### Retail loading composition — NEXORA-052 v2

RetailPackageTable reuses Customer's five-row semantic skeleton behavior as a
feature-local implementation over Retail visibleColumns; it does not import
Customer CSS or introduce a shared skeleton framework. Retail owns separate scoped
backend statistics and local three-digit badge reservation. TabCountBadge and
TabBar remain unchanged; larger counts may grow rather than clip.

## Exact numeric primitives and Shipment unit vocabulary

`@nexora/shared/numeric` owns pure exact-string algorithms in `packages/shared/src/numeric/`.
It has no framework, Node, database, Domain or provider dependency. `parseNonNegativeInt32`
retains bounded integral decimal/exponent counts; `parseUnsignedIntegerText` and
`parseUnsignedSafeInteger` retain separate strict plain ID/status/paging grammar.
`isDecimalString` is lexical only; `parseExactDecimal` additionally enforces caller
precision/scale, pads zeros and normalizes negative zero without rounding or Number conversion.

Shipment Domain's `DecimalValue.parse` remains the business facade and translates
failure to `ShipmentError(VALIDATION_ERROR)`. Uniship infrastructure retains NumericLexeme,
JSON source context, envelope/status/provider/timezone dictionaries and nonnegative money policy.
Retail response guards consume only the lexical predicate and keep their existing object
prototype policy; numeric URL filters retain their separate bounds/coercion policy.
`ShipmentWeightUnit.KILOGRAM` and `ShipmentWeightUnitCode` in the existing Shipment leaf
own the single wire value `kg`, consumed by Domain, mapping, reads, Swagger and Web.
There is no unit conversion layer; independent wire tests retain literal `kg` expectations.

## Shared SearchInput — NEXORA-072

Owner: packages/ui/src/SearchInput.tsx and Controls.module.css; Tier A native
composition exported from @nexora/ui. Retail list, Retail column picker and Customer
filters consume it. It reuses TextInput, ghost icon Button and ControlSize without
query state, debounce, filtering or new dependencies. Consumers own controlled value,
onChange and optional clearAction { label, onClick, icon }; leadingIcon is ReactNode.
Native input props, id/name/ARIA, maxLength, event objects and input ref pass through.
Clear is type=button and appears only for nonempty writable enabled values; consumers
choose refocus. Native search cancel is hidden only when custom clear is configured.

Standard and compact density reserve token-derived leading clearance of space2/space1
(8/4px). Size mappings, focus/hover/disabled/readOnly and typography remain owned by
Controls. The scoped wrapper/input selector wins over a later plain TextInput rule;
there is no important override. Inline SVG dimensions follow the active icon token.
Feature modules retain outer layout only; no copied search state/padding/accessory CSS.

## Shared EmptyState — NEXORA-074

Owner packages/ui/src/EmptyState.tsx and EmptyState.module.css; public export from
@nexora/ui. EmptyStateProps {icon?:ReactNode,title:string,description?:ReactNode,
action?:ReactNode,className?:string}. Actual consumers: CustomerTable and Retail list
state presentation through RetailPackageTable. It owns neutral icon/title/description/
action layout, not classification, roles/live regions, API calls or retry behavior.
Consumers pass existing Button actions and own safe error/status semantics. No lucide
or other dependency is added to ui. Panel remains a separate titled-section primitive.

TabCountBadge reserveDigits?:3 is an explicit Customer/Retail shared opt-in for stable
minimum geometry; default preserves Carrier. It consumes the prop, renders stable
data-tab-count-badge/data-reserve-digits metadata and never leaks a custom native
attribute. No loading prop or per-feature geometry override. Visual values belong
to design-system; both large counts and unavailable/zero remain distinct.

## Web list composition — NEXORA-074

Owner apps/web/components/list/ (Tier B), actual consumers Customer and Retail lists.
ListCommandDeckProps {title:string,titleId?:string,icon:ReactNode,ariaLabel:string,
actions?,tabs?,toolbar?,filters?:ReactNode}. It retains a focusable-by-code heading
and labelled section, owns surface/title/action/section structure and no query state.
ListToolbarProps {start?,end?:ReactNode,className?:string} owns flex/wrap/gaps/padding;
feature retains search width, filter anchors, disclosure/disabled state and callbacks.
ListPaginationFooter {children:ReactNode} owns outer footer; shared ListLayout CSS
supplies summary/divider/page-size layout. Existing Pager/Select own controls and
feature models retain all authority/labels/ranges/options. No generic page framework.

ListTable.module.css is neutral table/row/skeleton presentation, not a DataTable
component. Customer/Retail compose it with feature layout/columns/shapes/actions.
Its private row-surface mapping is consumed only by these composed feature sticky
cells, not a public theme override. Other consumers retain their own table geometry.
Do not import feature vocabulary or transport into these components/styles.

## List loading/refresh and URL subscription — NEXORA-074 v2

Tier B owners: apps/web/components/list/RefreshButton.tsx, RefreshButton.module.css
and list-loading.ts. RefreshButtonProps {refreshing:boolean,disabled?:boolean,
onClick:()=>void,ariaLabel?:string,className?:string}; wraps existing secondary Button
and Web lucide RefreshCw16 with unchanged Vietnamese text. Existing Customer/Retail
accessible names are retained; disabled is disabled||refreshing, aria-busy follows
refreshing, icon-only rotation honors reduced motion. Carrier/history controls are
not migrated. Customer Power retains its existing feature animation.

shouldShowListSkeleton({loading,manualRefreshing,hasRows}) returns manualRefreshing
||(loading&&!hasRows). It is presentation policy only; both native tables consume it
with optional manualRefreshing=false. It neither clears data nor owns requests,
errors, mutations, query interpretation or responsive shapes.

Neutral Web navigation owner apps/web/lib/navigation/useLocationSearch.ts exports
useLocationSearch(initialSearch:string):string and notifyLocationSearchChanged().
It reads raw browser search with a server snapshot and owns popstate/custom-event
subscribe/unsubscribe. Native pop notification is queued after synchronous feature
listeners; pending callbacks are suppressed after cleanup. Customer/Retail callers
retain parsers/history mutations/cancellation and notify after writes once. No
domain vocabulary, router/API call, cache or history monkey patch is owned here.

## Shared SearchableCombobox — NEXORA-079

Canonical reusable server-searchable combobox exported from `@nexora/ui` (`packages/ui/src/SearchableCombobox.tsx`, styled by `SearchableCombobox.module.css`, paired with `packages/ui/src/useComboboxLoadMore.ts`):

- **Foundation & Encapsulation**: Composes `@base-ui/react/combobox` (`@base-ui/react@1.9.0`, `lucide-react@0.546.0`) and Shared `Button` from `./Controls` behind `@nexora/ui` without exposing Base UI imports or option-object references to feature consumers.
- **Public Contract (`SearchableCombobox<T>`)**: Accepts `items: readonly T[]`, `value: T | null`, `onChange: (next: T | null) => void`, controlled `searchValue`/`onSearchChange`, required `open`/`onOpenChange`, required `datasetKey: string`, identity `getItemKey: (item: T) => string`, label `getItemLabel: (item: T) => string`, optional `isItemDisabled`, async `status: SearchableComboboxStatus` (`idle` | `loading` | `ready` | `empty` | `error`), `pagination?: ComboboxPagination` (`has-more` with required `requestKey: string` | `loading-more` | `load-more-error` | `complete`), `name`, `renderItem?: (item: T, state: ComboboxOptionState) => ReactNode` (where `ComboboxOptionState` `{ selected, highlighted, disabled }` flows straight from Base UI `Combobox.Item` render callback), `renderSelected`, `size` (`default` | `medium` | `large`), `clearable`, `required`, validation state, and native input focus/accessibility forwarding (`inputRef`, `autoFocus` including DOM `autofocus` attribute sync for native `<dialog>.showModal()`, `"aria-describedby"`). Exported types include `SearchableComboboxProps`, `SearchableComboboxStatus`, `ComboboxPagination`, and `ComboboxOptionState`.
- **Selectable Data Gating & Item Stability**: Sets `filter={null}` so client labels never hide server matches (e.g., phone, code, accent/no-accent queries). `uniqueItems` deduplicates by `getItemKey`, while `selectableItems` exposes options strictly when `status.kind === "ready"` (using a stable empty array during `idle`, `loading`, `error`, and `empty` so stale results never leak or trigger `"item-press"` or load-more). `knownItems` preserves committed `value` when absent from current `selectableItems`, and selection protection keeps committed `value` across dataset transitions and out-of-window results.
- **Option & Selected Slots (`renderItem(item, state)`, `renderSelected(item)`)**: Pure presentation slots supporting avatars, text, metadata, decorative icons, status badges, and custom layouts without nested interactive controls (do not place `<button>`, action links, `<input>`, nested comboboxes, or independent interactive checkboxes inside `renderItem` or `renderSelected`).
- **Search and selection**. The typed Base UI value callback accepts an enabled `"item-press"` present in `selectableItems` for a distinct stable key or a closed `"clear-press"` with a selection and `clearable=true`. Other value changes are canceled through Base UI event details. The input callback forwards the full edited value from Base UI’s `"input-change"` event. A closed edit requests opening even when the edited value is empty. The same native event produces one open request. The consumer controls search and open state.
- **Clear actions**. When open with a query, **Xóa từ khóa tìm kiếm** clears the query once and keeps the selection, input focus and popup. When closed with a clearable selection, Base UI Clear exposes **Xóa lựa chọn**, is in the tab sequence, emits one `onChange(null)` on Enter, Space or pointer activation, and restores input focus.
- **Accessible presentation**. Native `<label htmlFor={inputId}>` associates the field label directly with `<Combobox.Input id={inputId}>` (preserving click-to-focus, required marker hiding via `aria-hidden="true"`, explicit `id` / `useId()` binding, and zero `<Combobox.Label>` trigger-misuse console errors in `@base-ui/react`). The real combobox input carries `getItemLabel(value)` when closed. Supply a label that distinguishes duplicate names, such as a name plus code. The closed, unfocused input can display decorative `renderSelected(value)` content hidden from the accessibility tree. Supply content without nested buttons, links or inputs. Focus shows the editable label and selects it once on entering closed editing. Focus alone leaves the popup closed and emits no search event. Opening shows the editable query. Composition Enter and Escape suppress Base UI handling while preserving the browser’s native composition action. Enter outside composition prevents implicit form submission while the popup is open. Callback refs can return a React 19 cleanup.
- **Option presentation**. The shared row owns its divider, surface states and Check. The inset focus ring reflects a keyboard highlight reported by Base UI for the current dataset. Pointer highlights use the surface treatment while selected rows retain the selected surface. Consumers own avatar and metadata layout through `renderItem(item, state)`.
- **Result footer, pagination & focus restoration**. Ready, nonempty lists show a count whether or not pagination is supplied. `formatResultCount?: (info: ComboboxResultCountInfo) => string` customizes wording. `loadedCount` counts rendered unique rows and `total` is passed only when the consumer supplied it. The default distinguishes complete results from loaded pages. The shared footer adds the keyboard hint when at least one option can be selected. The result count and keyboard hint wrap as separate groups when the popup narrows, with 4 px vertical and 12 px horizontal padding. Ghost pagination actions and feedback sit outside the scroll viewport. Tab from the input reaches the active Initial Retry, Load More or Retry Load More action. Shift+Tab returns to the input and forward Tab continues to the next eligible form control. Activating an active popup action or unmounting a focused popup action while the popup remains open restores focus to the real combobox `<input>` (without stealing focus moved to another control or triggered passively by the observer when another control holds focus).
- **Sizing and visual reference**. Shared Button ghost styling supplies the Base UI Clear/Trigger appearance and search clear action. Their embedded width follows the control token (36/40/48 px). Height leaves room for the two control borders and glyphs retain 16/18/20 px sizing. Decorative selected content can grow intrinsically. The list viewport is capped at 224 px and the popup is constrained by Base UI's available geometry. The source-driven fixture lives in `apps/web/test/fixtures/searchable-combobox-reference.tsx`.
- **Infinite Scroll & Consumer Ownership (`useComboboxLoadMore.ts`)**: Shared UI owns only the `IntersectionObserver` (`root: viewport`, `rootMargin: "0px 0px 80px 0px"`, `threshold: 0`, guarded by committed `(datasetKey, requestKey)` identity fencing and `observerGenerationRef`), unified `triggerLoadMore` emission deduplication (`createLoadMoreGuard`: `setDataset`, `tryTrigger`, never mutating refs/guard in render), and layout-phase scroll reset (`{ datasetKey, viewport }` prior to observer attachment). Shared UI never performs HTTP requests or client pagination retries. Consumers own HTTP fetches, debounce, request cancellation/stale generation fencing, `datasetKey` generation per lifecycle (changing on query/filter/refresh; preserved across append/retry/reopen of the same dataset), stable `requestKey` per load-more opportunity (never regenerated per render or derived solely from `items.length`), full-list deduplication, no-progress handling (stopping auto-pagination on duplicate/empty/non-advancing pages), and retry recovery:

```tsx
// Static list (no pagination required)
<SearchableCombobox
  ...
  status={{ kind: "ready" }}
  datasetKey="static-options-v1"
/>

// Remote paginated list
<SearchableCombobox
  ...
  status={{ kind: "ready" }}
  datasetKey="customers:q=nguyen:filter=active:gen=1"
  pagination={{
    kind: "has-more",
    requestKey: "page:2:attempt:1",
    total: 350,
    onLoadMore: loadNextPage,
  }}
/>
```

- **Native `Overlay` & Explicit `PortalTarget` Readiness**: Resolves the portal host via an internal discriminated `PortalTarget` (`unresolved` | `document` | `dialog`) synchronously in `useIsoLayoutEffect` using `closest("dialog")` (suppressing un-targeted portal markup during SSR/first paint before host resolution so initial-open controls never mount onto `document.body` first, and matching initial client hydration cleanly before `hydrateRoot` commits). Routes inside enclosing `<dialog>` elements directly into `<dialog>` with `positionMethod="fixed"` and scoped `Tab` handoff propagation guards, keeping pointer/touch inside native modal top-layer inertia across both centered dialogs and `side={true}` drawers while `Escape` dismisses the popup before dismissing `<dialog>`. Each `Combobox.Item` carries `data-size={size}` directly so Portal options resolve canonical `--control-size-default`/`medium`/`large` minimum targets regardless of DOM ancestry while allowing intrinsic expansion for rich `renderItem` content.

## Production CustomerPicker — NEXORA-080 (Task 02)

Feature-owned Customer selector under `apps/web/features/customers/` (`CustomerPicker.tsx`, `CustomerPicker.module.css`, `useCustomerPickerRead.ts`, pure `customer-picker-state.ts`) wrapping frozen `@nexora/ui` `SearchableCombobox<Summary>` without adding Shipment domain coupling or duplicate UI/auth mechanisms:

- **Public Contract (`CustomerPickerProps`)**: Accepts parent-controlled `value: Summary | null`, `onChange: (customer: Summary | null) => void`, `label: string`, optional `disabled`, `required`, `autoFocus`, `id`, `name`, `"aria-describedby"`, and `sessionEpoch?: number | string`. Production transport (`customerApi.list`), `pageSize = 20`, `debounceMs = 300`, `CustomerStatus.ACTIVE` query scope, and closed initial mount are fixed inside `CustomerPicker` and are not exposed as caller-overridable props.
- **Request Ownership, Intent Fencing & Render Isolation**: `useCustomerPickerRead` distinguishes external picker `sessionEpoch` from Workspace auth epochs (`apps/web/lib/api/workspace-auth.ts`). During render, `effectiveActive` immediately hides stale items whenever `open && !disabled`, `normalizedQuery`, or `Object.is(datasetSessionEpoch, sessionEpoch)` mismatches. Pre-paint `useIsoLayoutEffect` invalidates prior `generation`, cancels pending timers/transports, and clears consumed intents; `useEffect` schedules `0 ms` initial/reopen (including active-on-mount `<StrictMode>` mounts) vs `300 ms` debounced search fetches (strictly 1 initial HTTP request under React 19 `<StrictMode>`). When `isCustomerQueryTooLong(normalizedQuery)` exceeds `CustomerInputLimits.QUERY_TEXT`, initial `status.kind === "error"` omits `onRetry` (`undefined`) and `canAcceptInitialRetryIntent` rejects retry dispatch. Exposed `onLoadMore` / `onRetry` callbacks capture explicit `(sessionId, generation, datasetKey, expectedPage, attempt, recovery)` / `requestId` intents (`buildAppendIntentKey`) and reject duplicate or cross-generation calls synchronously in the coordinator even between settlement and React state commit (`CB01`–`CB09`, `RC05`–`RC08`). `onUnauthenticated` (`toast.clear`) fires only for the current authorized request owner; HTTP `401 UNAUTHORIZED` session expiration stays owned by `createWorkspaceApiClient()`.
- **Backend-Aligned Validate-Before-Commit Pagination & Explicit Dataset Refresh (`v7`)**: Enforces `readCustomerPage` wire validation plus consumer invariants aligned with `customer.adapter.ts` (`page`, `pageSize === 20`, `customers.length <= pageSize`, `totalPages === Math.ceil(total / pageSize)`, `empty: total === 0 & totalPages === 0`). Nonempty `complete` state requires `items.length === pagination.total` and `page === totalPages` (an initial short terminal page yields initial `error`, while an append short terminal page triggers `load-more-error`). `applyAppendPageResult` validates envelope metadata and deduplicated candidate progress **before** committing: envelope/transport failures produce `createAppendFailure(previous, "retry-page", PAGINATION_ERROR_MESSAGE)` retrying the current page, whereas dataset shrink, `page > totalPages`, empty/duplicate-only pages, or incomplete terminal totals produce `createAppendFailure(previous, "refresh-dataset", DATASET_CHANGED_ERROR_MESSAGE)` retaining accepted items and selection without auto-polling until the user triggers `"Thử lại"` (`executeDatasetRefresh` bumps `generation` and `datasetKey` while keeping `sessionId` and parent `value`, clears old items, and fetches page `1`). If `appendKind === "load-more-error"` lacks `appendRecovery`, `hasInvalidLoadMoreRecovery` degrades safely to initial `error` recovery (`handleInitialRetry`) rather than rendering a no-op callback or falling through to `complete`. Result counts display neutral `"Hiển thị N khách hàng"` / `"Hiển thị X / Y khách hàng"` wording via `formatCustomerResultCount`, preserving `isItemDisabled` (`status !== CustomerStatus.ACTIVE`).

### Shipment assignment controller composition

NEXORA-080 Tasks 03–04 compose the Retail-owned mutation policy and `useShipmentCustomerAssignment` controller in `RetailPackageListPage`, passing `CustomerAssignmentModal` confirmation/shipment snapshot props, nullable/recovery `submitAllowed`/`recoveryAction` props, `RetailPackageDialog` `returnFocusTarget`, and production `CustomerPicker` (`customerApi.list`) while enabling desktop and `[data-mobile-customer]` `CustomerCell` triggers on valid UUID projections.

The Retail page consumes the exact completion receipt once and refreshes the
current list projection. A matching confirmed or target-observed settlement
closes its own editor and returns focus to `#retail-packages-heading`. The
shared desktop/mobile Customer cell exposes the local retry entry point for
a parked operation. The controller owns the Shipment UUID scope, and the
page keeps its existing overlay and authorized-read admission. See the
[Retail assignment contract](frontend.md#retail-shipment-customer-assignment-mutation).

The Retail page preserves list authorization denial through refresh loading and
ordinary read failures for the current Workspace epoch and API. Protected actions
consult the committed page access gate. A successful current list read clears the
page gate, while the assignment controller retains ownership of mutation access.

## NEXORA-085 Web table mechanics

`apps/web/components/list/table/table-features.ts` is the neutral Tier B
registration for column visibility and row-selection eligibility. The
Customer list is the sole current consumer. It passes the accepted page and
seven-track metadata, while `@nexora/ui` supplies native controls and the
feature renderer owns native table semantics. WP1 uses a fixed visible
projection and explicitly denies selection in both the adapter and controls.
See [Frontend Architecture](frontend.md#nexora-085-table-platform-production-pilot)
for physical layout and state ownership.
