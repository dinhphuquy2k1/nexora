# Frontend Architecture

## Current identity and deployment profiles

Both ACTIVE roles use independent Nexora credentials. Logical PR6 now requires ADMIN password then TOTP or a single-use recovery code before issuing an MFA session. OPERATOR retains password-only login. Database-backed ADMIN + MFA is mandatory across administrative APIs. LOCAL remains the default loopback profile. NEXORA-024 adds the explicit PUBLIC_HTTPS application/ingress profile; real production activation still requires DNS/TLS/firewall/host NTP evidence. Carrier UI-only presentation is implemented in NEXORA-033; Carrier backend integration and shipment sync remain PLANNED. Executed full canonical verification is recorded in completed NEXORA-022; PR19 records the final exact-head CI.

`/login` renders one Nexora form for both roles. Legacy provider/admin mode selection is removed; password visibility, loading/errors, server session redirects, sanitized `from`, logout and HttpOnly cookies remain. `/setup` reads only the token fragment client-side, clears URL history, retains it in memory, validates password/confirmation and posts only the JSON body. It returns to `/login` after success without issuing a session. The page uses no-store/no-referrer and existing local assets; no token enters SSR HTML or browser storage. Query-string tokens are rejected.

Next.js App Router provides the user interface and transport-only `/api/:path*` rewrite proxy. Server configuration selects `http://api:4000`, while client code in the browser consumes the generated SDK using relative same-origin paths. No database access, secrets, or internal server URLs are imported by client components. The build consumes committed SDK definitions and does not generate contracts on the fly.

## 1. Component Ownership & Tier Model

Nexora enforces three distinct component ownership tiers to prevent component duplication and premature global abstractions:

### Tier A: Shared UI Primitives (`packages/ui/`)

Reusable, business-agnostic presentation and interaction primitives (e.g. `Panel`, `StatusBadge`, `Button`, `TextInput`, `Textarea`, `Select`, `TabBar`, `TabCountBadge`, `SearchableCombobox`):

- **Domain Agnostic**: Must never import Shipment, Customer, or Identity domain models, API endpoints, or SDK clients.
- **Native-First with Scoped Base UI Foundation ([ADR-012](../decisions/shared-ui-base-ui-foundation.md))**: Simple controls remain native HTML elements. Complex interactive primitives needing ARIA active-descendant state, IME coordination, and floating collision positioning (`SearchableCombobox`) are built on pinned `@base-ui/react` (`1.9.0`) strictly inside `packages/ui`; `apps/web` features must never import `@base-ui/react` directly.
- **Self-Contained Styling**: Owns its CSS Modules (`*.module.css`) and consumes semantic design tokens. Fallbacks in `packages/ui` are permitted only under a documented standalone consumer contract consistent with root defaults.
- **Extraction Criterion**: Extract into `packages/ui` only when a primitive has no domain coupling and is actively reused across multiple distinct features or applications, or when explicitly authorized as a shared foundational primitive by ADR (e.g. `SearchableCombobox` in ADR-012).

### Tier B: Application-Level Components (`apps/web/components/`)

Components dedicated to Nexora's application shell, layout frame, and cross-route coordination:

- **`AppShell` (`AppShell.tsx`)**: Authoritative Server Component layout frame consumed exclusively in the protected workspace layout `apps/web/app/(workspace)/layout.tsx`.
- **`ShellClient` (`ShellClient.tsx`)**: Client boundary managing interactive sidebar collapse state (`isSidebarCollapsed`) and rendering workspace navigation chrome. Fully decoupled from public login routes.
- **`Sidebar` (`Sidebar.tsx`, `Sidebar.module.css`)**: Logistics navigation bar with geometric monogram logo, grouped navigation items, active route indicators, and planned item tags.
- **`Header` (`Header.tsx`, `Header.module.css`)**: Top bar containing sidebar toggle, pathname-driven breadcrumbs, and authenticated user account disclosure (`AccountMenu`).
- **`AccountMenu` (`AccountMenu.tsx`, `AccountMenu.module.css`)**: Accessible account disclosure with authenticated username/initials, neutral account subtitle, planned Profile, native Carrier Connections Link and real POST logout with retry.
- **`Breadcrumb` (`Breadcrumb.tsx`)**: Pathname-driven breadcrumbs consuming shared navigation metadata.
- **`NavigationItem` (`NavigationItem.tsx`)**: Distinguishes available routes (Next.js `Link`) from planned features (disabled action button with "Chưa triển khai" label).
- **Popover Semantics (`use-dismissable.ts`)**: Reusable disclosure hook managing outside pointer dismissal and Escape key closing with focus restoration.
- **Main Content Frame (`ShellClient.tsx`, `AppShell.module.css`)**: Renders `<main className={`${frame.frame} ${styles.contentArea}`} id="workspace-content" tabIndex={-1}>`, establishing a landmark destination for skip-navigation links and programmatic route transitions. To prevent UA focus rings from creating unintended border artifacts around the layout surface when focus is placed on the container, `.contentArea:focus { outline: none; }` is applied at the shell level. Interactive child controls maintain their own `:focus-visible` rings.

### Tier C: Feature-Level Components (`apps/web/features/<feature>/`)

Future feature-specific modules (e.g., `ShipmentTable`, `TrackingTimeline`, `CustomerForm`):

- Kept strictly local to the feature directory.
- Reuses Tier A shared UI primitives and Tier B layout slots.
- May own feature-specific validation schemas, presentation types, and SDK caller hooks.

## 2. Design Tokens & Styling Strategy (Official Styling Policy)

The frontend enforces a strict Design Token and CSS Modules architecture. `apps/web/styles/tokens.css` is the canonical Single Source of Truth for all design tokens across the Nexora frontend.

### Shared visual contract owner

[Design System](design-system.md) now owns the foundation→semantic→component token architecture, size/state/typography/spacing/radius/icon/color/density/layout contracts, the canonical [Visual Fidelity Contract](design-system.md#visual-fidelity-contract-reference-migration) for reference migrations, and migration guidance. The root theme remains apps/web/styles/tokens.css; neutral UI maps sizes at actual consumers. Public default/medium/large sizes are 36/40/48px (icons 16/18/20px, fonts 14/14/16px), with Login/MFA/Setup primary controls using `large` (`48px`); --control-height and Customer-scoped 28/32px overrides are retired. Input/Select numeric native size conflicts are resolved by the shared typed size API. Textarea remains multiline and Checkbox retains a separate indicator/target.

Use shared components and explicit size/variant APIs. Native refs/attrs remain; input icon positions and genuine feature widths are layout exceptions, not authority to override control min-height or interaction states. Root public size/font/radius overrides must affect actual shared consumers and restore cleanly. Button default colors preserve Login/MFA; emphasis is the approved accessible Customer color option. Shared typography aliases reuse existing scales.

The following policy-parser implementation details remain here until final documentation consolidation; visual contract truth belongs to design-system.md.

### E. Legitimate CSS-Local Exceptions & Literal-Color Policy

Nexora enforces an automated CSS policy scanner (`analyzeCssPolicy`) that inspects all production CSS in `apps/web/**/*.css`, `packages/ui/**/*.css`, and future `apps/web/features/**/*.css`.

The scanner is powered by a deterministic, character-level state machine parser (`parseCssDeclarations`) rather than loose regex matching:

- **Boundary Precision**: Correctly parses declarations terminated by semicolons (`;`) or closing block braces (`}`). It prevents declarations lacking semicolons from swallowing subsequent selectors or blocks.
- **In-Parser Comment Tokenization & String Safety**: Comments (`/* ... */`) are tokenized strictly within the state machine when outside string literals and escapes. When comments are discarded, token boundaries are preserved with whitespace so property names or values never glue together. Isolated comment markers inside string literals or URLs (e.g. `content: "/*"` or `content: "*/"`) never trigger comment stripping or drop subsequent declarations.
- **Escape, String & URL Safety**: Respects escaped quotes (`\"`, `\'`), string literals, URL tokens, and nested parenthesis depth (`calc()`, `var()`, `url()`), ensuring semicolons inside URLs or strings never truncate values.
- **Context & Hierarchy Retention**: Tracks selector nesting hierarchy across `@media`, `@supports`, and `@keyframes` blocks, ensuring pseudo-classes and pseudo-elements (e.g. `:hover`, `::backdrop`) are never misidentified as CSS property names.
- **Syntax-Safe Selector Splitting & Scope Invariant**: Comma-separated selector lists are split using `splitSelectorList`, which respects parenthesis depth, bracket depth (e.g. `:is()`, `:not()`, `:where()`, attribute selectors `[data-...]`), and string literals. A declaration with a selector list is exempted only if EVERY selector in the list belongs strictly to the permitted scope (`selectors.every(...)`). Combined declarations (such as `.collapsedLogo, .card` or `.overlay::backdrop, .card`) fail closed.

Raw CSS literals are strictly forbidden in production component CSS, with only these explicit, audited, and narrowly scoped exceptions:

1. **Foundational Token Palette**: Strictly scoped to normalized repository path `apps/web/styles/tokens.css`, and **only** to custom property definitions (`--token: value`). Non-token component declarations inside `tokens.css` or files named `tokens.css` located in feature or UI directories (e.g. `apps/web/features/orders/tokens.css`) are strictly forbidden and fail policy enforcement.
2. **Standard Contextual Constants**: `0`, `auto`, `inherit`, `transparent`, `currentcolor`, `100%`, `50%`, `100vh`, `100dvh`.
3. **Component-Local Geometric Coordinates**: Local layout positioning, offsets, and icon alignments (e.g. `top: 10px; right: 12px;`, `left: calc(100% + 8px);`, active bar `top: 6px; bottom: 6px; width: 4px;`).
4. **Documented Monogram Micro-Shadows**: Explicitly limited to audited owner paths, exact selectors (no substring matching), and exact values:
   - `apps/web/components/app-shell/Sidebar.module.css`: exact selector `.logoMonogram` with exact value `0 1px 2px rgba(0, 0, 0, 0.2)`.
   - `apps/web/components/app-shell/Header.module.css`: exact selector `.collapsedLogo` with exact value `0 1px 2px rgba(0, 0, 0, 0.1)`.
   - `apps/web/app/login/login.module.css`: exact selector `.logoMonogram` with exact value `0 1px 2px rgba(0, 0, 0, 0.05)`.
   - Arbitrary component shadows (e.g. `.card`), near-match selectors (e.g. `.collapsedLogoExtra`), altered opacities (e.g. `0.9`), selector lists containing non-approved selectors (`.collapsedLogo, .card`), pseudo-class extensions (`.logoMonogram:is(...)`), or multi-layer shadow additions are strictly rejected. Production analyzers contain zero simulated fixture rules.
5. **Documented Native Overlay Backdrop**: Explicitly limited to `packages/ui/src/Overlay.module.css` where all selectors in the selector list match `::backdrop` or `.overlay::backdrop`, properties `background` / `background-color`, and documented color `rgb(15 23 42 / 55%)` or `rgba(15, 23, 42, 0.55)`. Declarations containing additional unauthorized colors (e.g. `linear-gradient(red, rgb(...))`) or non-backdrop selectors in the selector list fail policy enforcement.
6. **Documented Standalone Fallbacks in `packages/ui`**: Permitted strictly within audited components with documented standalone consumer contracts (`packages/ui/src/Panel.module.css` and `packages/ui/src/StatusBadge.module.css`). Arbitrary UI components (such as `NewControl.module.css`) do not receive automatic exemptions; raw colors outside `var()` and nested fallback chains remain strictly forbidden.

Creating single-use tokens for purely local coordinates or micro-adjustments is an anti-pattern. Blanket allowlists that bypass scanner policy on entire files or components are strictly forbidden.

### F. Testing Strategy & Runtime Token Override

Feature tests cover real data, authorization-aware workflows, native controls,
error recovery, keyboard and layout safety. Customer owns Create width,
responsive thresholds and native submit intent. Retail's Customers round trip
owns same-document navigation and the ability to resume Retail interaction.
The Customer table browser checks own actual header/body alignment, containment
and focus; shared styling and placeholder decoration do not require feature
source-string assertions.

The [Design System contract owners](design-system.md#verification-ownership)
cover shared sizes, typography, tokens and real computed states. A rendered
check records initial styles, applies root token overrides, checks the changed
styles and restores both computed and inline values. Keep negative probes and
alpha-aware contrast checks where the contract requires them. Selected
canonical palette measurements retain their documented exceptions.
[Testing](../operations/testing.md#feature-ui-verification) lists the focused
commands, evidence modes and required full CI path.

### G. Header First-Paint Responsive Parity & Accessibility at 901–1100px

To eliminate visual layout shifts, misleading accessibility semantics, and hydration discrepancies at compact desktop viewports (901–1100px):

- Header implements a CSS-first responsive button triad:
  - `.desktopExpandedToggle`: visible only on wide desktop (>1100px), static `aria-expanded="true"` and `aria-label="Thu gọn thanh điều hướng"`.
  - `.desktopCompactToggle`: visible only on compact desktop (901–1100px), static `aria-expanded="false"` and `aria-label="Mở rộng thanh điều hướng"`.
  - `.mobileToggle`: visible only on mobile/tablet (<=900px), dynamic `aria-expanded={mobileOpen}` and `aria-label={mobileOpen ? "Đóng menu di động" : "Mở menu di động"}`.
- First-Paint Parity: Before React hydration completes, the visible button in the accessibility tree and visual layout match the 72px collapsed Sidebar identically without layout shift (shift < 0.05, typically 0.00) or hydration warning.
- Post-Hydration Interaction: Manual sidebar toggle overrides cleanly switch to user-controlled state (`userOverride`), with interactive clicks at 1024px expanding the sidebar to 240px and collapsing back to 72px without breaking responsive rules.

### H. Minimal Global Styles (`apps/web/styles/globals.css`)

Global CSS is restricted to root token imports, basic CSS reset, base typography, and macro page layout grids (`.grid`, `.status-grid`). All internal component presentation for `Panel`, `StatusBadge`, and form controls is decoupled into `@nexora/ui` CSS Modules.

## 3. Server vs. Client Component Conventions

Nexora adheres strictly to Next.js App Router boundary best practices:

- **Server Components by Default**: All page routes (`/`, `/settings`, `/system`) and static wrappers (`AppShell`) are Server Components unless client state is required.
- **Narrow Client Boundaries**: Client boundaries (`"use client"`) are pushed to the smallest possible leaf nodes (e.g., `ShellClient` for collapse state, `AccountMenu` for disclosure, `/system` for live polling).
- **Serialization Invariant**: Server-to-Client boundaries only pass serializable data (primitives, plain objects, strings). React component constructors and icon factories are never passed across boundaries; components resolve string identifiers (`iconKey`) via local lookup registries.

## 4. Feature Data-Fetching & UI State Conventions

- **Data Ownership**: Page and feature boundaries own API data fetching; shared UI primitives remain completely transport-agnostic.
- **Typed Workspace Requests**: Feature APIs use `createWorkspaceApiClient()`, which configures the generated Nexora SDK and keeps the existing Workspace 401 observer. A presentation-only Page can render its feature component directly. Feature code can provide an `AbortSignal` and import generated SDK types.
- **Truthful UI State Modeling**:
  - Always distinguish empty data from unsupported or planned features.
  - Planned features must render explicit "Chưa triển khai" indicators and must never show mock records or fake success toasts.
  - Interactive requests must handle loading, error, and cancellation cleanly without external global state stores (Redux, Zustand) until multi-feature operational complexity proves a concrete requirement.

## 5. Navigation Contract & Single Source of Truth

Navigation metadata is centralized in `apps/web/lib/navigation/nav-config.ts`:

- **Typed Configuration (`NAVIGATION_ITEMS`)**: Single source of truth defining `id`, `label`, `href`, `status` (`available` | `planned`), `group` (`Workspace` | `System`), and `iconKey`.
- **Approved Navigation Contract (`navigation.test.mjs`)**: Verified against an independent `APPROVED_NAVIGATION_CONTRACT` table in Node.js test runner. Detects unauthorized route additions, missing items, status alterations, or planned items with navigable URLs.
- **Pure Resolvers (`apps/web/lib/navigation/resolve-active.ts`)**: Pure functions for URL normalization (`normalizePathname`), active route matching (`isItemActive`, `resolveActiveItem`), and breadcrumb trail derivation (`resolveBreadcrumbs`).
- **Collapsed Sidebar Overflow Handling**: Tooltips use `visibility: hidden` and `opacity: 0` in resting state, revealed on `:hover` and `:focus-within`. `.collapsed .nav { overflow: visible; }` ensures tooltip visibility without clipping, while compact header layout guarantees `scrollWidth <= clientWidth` across all approved viewports.

## 6. Product Scope Boundaries & Exclusions (ADR-002)

Nexora is a local-first shipment management platform. In foundation v0.1.0, the UI scope includes Overview (`/`), System Health (`/system`), and Settings (`/settings`). The reference prototype contained sourcing and customer portal features that are strictly excluded from Nexora production code:

- **Excluded Sourcing Features**: China sourcing search (Taobao, 1688, Tmall), image recognition modal, product category grid, search result feedback mockups, and supplier directory listings.
- **Excluded Financial Features**: Customer wallet balance, VIP tiers, currency exchange rate ticker, payment assistance, and simulated transaction logs.
- **Preserved Existing Pages**:
  - `/` (Overview): Concise, professional page hierarchy featuring page title (`Tổng quan`), subtitle (`Quản lý vận đơn, trạng thái nền tảng và kiện hàng.`), compact foundation notice, and 3 capability cards with truthful "Chưa triển khai" indicators.
  - `/system` (System Health): Real SDK client calls to `/api/health/live` and `/api/health/ready`, database/storage health checks, refresh action, and request ID tracking.
  - `/settings` (Settings): Foundation version, single-machine local runtime mode, Vietnamese language, and explicit notes on unconfigured network authentication.

## 7. Automated Verification & Runtime Evidence

- **Pure Navigation Tests**: `node --test apps/web/test/navigation.test.mjs` verifies contract compliance, route normalization, active matching, and breadcrumb derivation.
- **Shared UI & Token Tests**: `node --test apps/web/test/shared-ui.test.mjs` verifies 2-tier design token architecture, absence of global component class coupling in `styles.css`, self-contained CSS modules in `@nexora/ui`, and repository-wide token reference integrity without undeclared CSS custom property usage.
- **Shared UI Primitives Tests**: `node --test packages/ui/test/status-tone.test.mjs` verifies the pure `resolveStatusTone` resolver in `@nexora/ui` across boolean and null states using Node 24 native TypeScript type stripping.
- **Workspace Build**: Turbo and Next.js webpack production build (`pnpm build`) transpile `@nexora/ui` and prerender all static pages (`/`, `/_not-found`, `/settings`, `/system`) with zero errors.
- **Typecheck & Lint**: Zero errors in `pnpm --filter @nexora/ui typecheck`, `pnpm --filter @nexora/web typecheck`, `pnpm lint`, `node scripts/boundaries.mjs`, and `pnpm format:check`.
- **Interactive Browser & Theme Override Verification**:
  - Validated across 1440×900, 1280×800, and 1024×768 viewports in expanded and collapsed sidebar modes with `scrollWidth <= clientWidth`.
  - Tested dynamic theme override of `--color-primary` and `--color-accent` in browser runtime, confirming coherent, system-wide updates without hardcoded color leaks.
  - Verified Panel paragraph typography and StatusBadge tone mapping visually in the rendered DOM across `/`, `/system`, and `/settings`.

## 8. Authentication & Route Protection

- **Layout Architecture & Route Groups**:
  - **Root Layout (`apps/web/app/layout.tsx`)**: Owns `html`, `body`, global `styles.css`, and application metadata. Does not render `AppShell`.
  - **Standalone Public Login Route (`apps/web/app/login/`)**: One local Nexora form for both roles, brand monogram, accessible errors, password visibility and sanitized return URL. No mode toggle or AppShell. Posts to `/api/auth/login`, then `/api/auth/mfa/verify` for ADMIN; cancel revokes the pending challenge through `/api/auth/mfa/cancel`.
  - **Public Setup Route (`apps/web/app/setup/`)**: One-time fragment secret, password confirmation, no-store/no-referrer, memory-only token and return to login without auto-login.
  - **Protected Workspace Route Group (`apps/web/app/(workspace)/`)**: The dynamic Layout calls `getWorkspaceSessionOrRedirect()` during bootstrap. Verified users enter AppShell. Unauthenticated requests go to Login with the existing sanitized pathname, and failed verification renders a full-screen unavailable alert.
  - **Page admission**: Home, Settings, System and Carrier Connections render without an independent Page session check. Customers and Retail compose their feature through the route-local server helper `renderWorkspacePage()`. The helper uses the existing verifier, lets unauthenticated redirects propagate, and renders upstream failures as an inline alert in the existing shell. For an authenticated session it passes verified identity to the Page callback. Customers uses it for `ownerId` and the React key, and Retail uses it for the React key.
  - **Admission recovery**: Both unavailable alerts expose “Thử lại”. The route-local Client Component uses the shared Button and runs Next.js `router.refresh()` for the current URL and query in a React transition. “Đang thử lại…” is busy and disabled while the transition is pending. The server render decides whether to admit, redirect to Login, or show an unavailable alert. Refresh can rerun the Layout and turn an inline alert into a full-screen alert. Shell unmount can discard local state. Feature actions still own mutation reconciliation.
  - **Navigation and session freshness**: Every new RSC request that executes a Customers or Retail Page verifies the session before calling the feature callback. A shared Layout or Router Cache entry can be reused without executing a Page or verifier. Viewport and hover prefetch depend on the production Link and Next.js route behavior. Previously loaded presentation can remain visible until a verifying request. The Backend still authenticates and authorizes each protected API request. A confirmed `401 UNAUTHORIZED` masks the content and initiates the existing single-flight Login navigation. Cross-tab identity binding and middleware pathname/query behavior follow their existing contracts.
- **Route Guarding (`middleware.ts`)**: Enforces Host allowlist validation at ingress across all matched paths including `/api/*`. Provides fast loopback redirection for unauthenticated workspace requests lacking `nexora_session` cookies, and injects `x-pathname` header for downstream Server Components while avoiding network requests in middleware.
- **Authenticated Account State (`AccountMenu`)**: Displays authenticated username with neutral “Tài khoản Nexora” subtitle and username-derived avatars. The disclosure has exactly three entries: planned/disabled Profile, native Carrier Connections Link (NEXORA-033 UI-only route), and real server-side logout destroying the session in PostgreSQL and clearing cookies. It contains no environment/runtime status, wallet/VIP or inferred role. Checks response status before redirecting and renders safe accessible error feedback on failure with retry.
- **Upstream API Proxy (`next.config.ts`) & Server API Configuration (`lib/api/config.ts`)**: Authoritative configuration owner validates `API_INTERNAL_URL` as a required HTTP/HTTPS origin without path, credentials, query, or fragment. No implicit application fallback is permitted; Compose supplies `http://api:4000` for container runtime. Server Component session verification (`lib/api/session.ts`) queries `/api/auth/session` using this configuration, distinguishing authenticated (200), unauthenticated (401), and upstream unavailable (5xx/network) states while performing redirects strictly outside catch blocks.
- **Centralized Workspace Session Expiration Policy (NEXORA-035)**:
  - **Single Boundary Handler (`ShellClient.tsx` & `workspace-auth.ts`)**: Session expiration (`401 UNAUTHORIZED`) is coordinated centrally at the Web Application Boundary. `ShellClient` registers a listener with the auth coordinator; when a legitimate workspace session expiration is notified, content is masked with an accessible expiration notice (`role="alert"`) and a single-flight redirect to sanitized `/login?from=...` is initiated.
  - **Shared Client Middleware (`workspace-client.ts`)**: Client instances created via `createWorkspaceApiClient()` attach a response observer middleware that non-destructively clones 401 responses, verifies `{ code: "UNAUTHORIZED" }`, and fences against stale in-flight responses from prior sessions using session epochs (`getCurrentSessionEpoch()`).
  - **Early Initialization & Lifecycle Invariants**: The session generation is initialized on first demand (`getCurrentSessionEpoch()` returns an active epoch >= 1), ensuring child component requests dispatched before the boundary effect completes have valid generation tracking. Boundary registration binds `userId` without bumping the epoch, preserving early in-flight requests. React Strict Mode remounts preserve generation and immediately dispatch any expiration buffered during transient unmount gaps.
  - **Feature Invariant Preservation**: Feature callers (Customer and Carrier hooks/drawers/pages) use `createWorkspaceApiClient()` and do not perform local navigation redirects. Local abort controllers, denial states (`read.deny()`, `onDenied()`, `denied.current`), mutation locks, and reconciliation invariants are strictly preserved.
  - **Strict Error Separation**: HTTP 400, 403, 429, 500, 503, and carrier provider credential rejections (`400 PROVIDER_AUTH_FAILED`) are never classified as workspace session expiration and do not trigger login navigation.

## 9. Authentication transport and session payload validation

The Workspace client injects native Fetch through the existing SDK factory. Each GET or HEAD gets a fresh 30,000 ms signal combined with the caller's signal. That signal stays active while Fetch reads the response body. Native cancellation and errors propagate to the feature. Browser suspension can pause the native active-time budget. Workspace mutations retain their existing deadlines and write settlement rules. This policy adds no retries.

### Workspace browser transport requirements

Workspace reads require native Fetch with response-body cancellation, `AbortSignal.timeout()` with a `TimeoutError` reason, and `AbortSignal.any()` with first-abort reason propagation, including an already-aborted caller. The composed timeout can abort a pending response body without aborting the caller's signal. See the [DOM AbortSignal algorithms](https://dom.spec.whatwg.org/#interface-abortsignal) and [Fetch cancellation](https://fetch.spec.whatwg.org/#abort-fetch).

[MDN Browser Compatibility Data for AbortSignal](https://github.com/mdn/browser-compat-data/blob/c64863cd708af9ad1103b4ac13c1b4d3bc3bd210/api/AbortSignal.json), consulted on December 8, 2026, lists both APIs with the required timeout reason starting at Chrome 124, Firefox 124 and Safari 17.4. Earlier Chromium releases with a partial timeout implementation reported `AbortError` instead. These published API versions describe technical prerequisites. The [Workspace browser probe](../operations/testing.md#workspace-http-and-session-boundary-verification) records the actual engine and executable version used for native HTTP assertions. Browser evidence applies to that run. A product-wide browser support matrix requires separate coverage.

The Base SDK's default Fetch behavior is unchanged. Login and MFA use the Base SDK. Setup Password and AccountMenu Logout keep their existing same-origin POSTs. These requests do not receive a new deadline. Web forwards them through the existing rewrite and retains Host validation. Web ESLint restricts direct raw Fetch calls, direct Base SDK factory imports, direct `openapi-fetch` imports and inline per-request Fetch overrides. The named exceptions are Workspace transport, server verification, LoginForm, SetupForm and the AccountMenu logout POST.

The server-side verifier makes a no-store GET to the configured internal API URL with the current session cookie and a 5,000 ms deadline. React request memoization is scoped to the server render. HTTP 200 authenticates only when `authenticated === true` and the supplied ID and username are nonempty strings. Missing cookies and 401 mean unauthenticated. Timeout, network failure, malformed payloads and other upstream errors mean unavailable. LoginPage keeps the form and displays its existing unavailable feedback when verification fails. AccountMenu renders the identity from Layout, AppShell, ShellClient and Header. It never refreshes the session on mount.

PR4 owner amendment (2026-10-16) is backend-only: connect/reconnect SDK contracts do not add a Carrier Settings page, credential form or navigation item. Carrier UI remains PLANNED in a separate future task. No UI worker or shipment sync is introduced.

## ADMIN second step — NEXORA-022

LoginForm consumes the generated same-origin SDK. It parses the successful password result strictly: mfaRequired displays the second step without protected navigation and clears password state; only an actual user session result permits the existing sanitized return URL. TOTP input preserves leading zeros and supports one-time-code autocomplete, accessible labels/focus, six-digit validation and disabled/loading states. Recovery mode accepts the documented four-group code; switching clears input/errors.401 explains invalid/expired proof and offers retry or cancel/back;429 requests a later retry without promising a fixed wait. Correct-password unenrolled ADMIN sees trusted CLI guidance.

Cancel calls the Origin-protected pending-challenge revocation endpoint before returning to the password form. Network/cancel failures stay on the current step. No pending token is read by JavaScript, stored in browser storage, URL or SSR. Existing server session validation, layout, Host guard, fragment setup, AppShell and OPERATOR one-step login remain. Browser smoke uses disposable CLI-enrolled ADMIN fixtures, checks no session or navigation before MFA, wrong-code/expired-challenge/back/retry, TOTP/recovery input mode, successful MFA then the existing onboarding/OPERATOR/logout checks.

## Public profile ingress — NEXORA-024

PUBLIC_HTTPS Web uses the same pure profile/authority policy as API, with explicit exact Host authorities and no implicit loopback allowlist. Host rejection occurs in middleware before /api rewrites; forwarded Host is not accepted as authority. Public redirects use configured PUBLIC_ORIGIN, not request/forwarding values. Existing LOCAL loopback/custom-host behavior is retained with strict malformed authority rejection. Next16 middleware compatibility remains; no unrelated proxy-convention migration.

Login/MFA/setup/AccountMenu continue same-origin browser requests and generated SDK. Public Secure cookies are HttpOnly and keep existing paths/SameSite; frontend receives no keys or pending token. Canonical HTTPS fragment setup, history clearing/memory-only token/no-auto-login remain. Public network publishing belongs solely to approved Nginx, not Web. HTTPS test evidence is distinct from actual production DNS/TLS/firewall/NTP readiness.

## Customer shared vocabulary contract — NEXORA-027 amendment

Customer UI M2 is implemented with verification pending in NEXORA-031/PR28. The owner-approved cross-package contract exposes CustomerStatus/CustomerStatusCode and exhaustive CustomerStatusLabelsVi from @nexora/shared for future filters/comparisons/badges. Use generated SDK HTTP types, never Backend Domain imports or hand-written response substitutes. A targeted Web contract fixture checks imports/types without introducing a Customer page.

Filters send canonical status codes; labels are display-only. ALL/Tất cả is UI state, not a persisted status. Two static options require no metadata endpoint. Labels have one shared Vietnamese mapping, no Domain/UI color coupling or new i18n framework. API Customer Summary/Detail now include required statusLabel; see [API contract](api-contract.md). Same-revision API/Web builds/deployment are assumed; a shared source package cannot synchronize separately deployed versions automatically. Shared exports are pure/browser-safe and Next transpiles the existing package.

## NEXORA-029 selected migration design — implementation PLANNED

[Active NEXORA-029](../tasks/completed/NEXORA-029-full-frontend-migration.md) and its [v8 snapshot](../tasks/design-reviews/NEXORA-029-rev-2026-10-23-frontend-migration-v8.md) specify planned visual migration, not implemented routes or API behavior. Owner selected Option B: no China sourcing route/navigation/screens/showcase/product/image search/scraping/Gemini in production; ZIP sources remain provenance only. Login Quick Fill is deliberately excluded for security. Existing server session/MFA ownership and neutral UI tiers remain authoritative.

CustomerStatsBar exists in M2 code; runtime acceptance remains pending. Merged NEXORA-030/PR26 already implements required owner/q/phone-scoped stats on GET /api/customers and its generated SDK; status/page/pageSize do not filter stats, and the eight endpoints remain. The selected M2 test runtime must verify the actual API/SDK contract. Never derive counts from page rows/pagination.total or fabricate zeros for missing/old-server stats. M1 merged in PR27 at55e3c1595d2b90a8cd85f5e3c06ab1f0552933f5. The owner's 2026-10-24 directive moves Customer UI/M2 to a new branch/PR under NEXORA-031; its v2 revision/digest approval was authenticated on PR28 comment6385229351 before implementation. Customer routes now exist; verification and navigation activation remain pending. Historical NEXORA-029/031 approved snapshots remain unchanged.

## NEXORA-031 M1 foundation

M1 implements the approved presentation foundation on the existing App Router/security architecture; M2–M5 are NOT STARTED. Header56px, sidebar240px/72px, current navy/orange semantic palette and local Inter normal-variable100–900 are retained as central tokens. The unmodified font and SIL OFL license/provenance are in apps/web/assets/fonts; actual cmap covers U+1EA0–U+1EF9 plus Đ/đ, verified against source bytes. next/font/local supplies the root --font-inter variable; no external font request. Existing Panel and boolean/null StatusBadge semantics are unchanged.

Neutral packages/ui Button/TextInput/Checkbox are consumed by Login/MFA; Overlay is consumed by mobile navigation and login-help dialog. No unused Select or generic form framework. Overlay uses native modal dialog/top-layer/inert background/focus containment, Escape/backdrop dismissal and overflow restoration. Existing useDismissable remains the popover policy. The shell adapts to tablet collapse and off-canvas at widths<=900px, closes on route/viewport change, restores trigger focus and exposes the existing honest empty NotificationMenu. Navigation registry and availability remain unchanged: Overview/System/Settings only; no Customer/Retail/Carrier activation.

AppShell selects only safe deployment text on the server using existing shared policy (selective PR21 helper reuse); ShellClient receives text/user props, never environment/keys or authorization responsibility. Existing workspace server guard, session verification, safe-from, Host/Origin rules, cookie/MFA/setup/logout behavior remain authoritative. Login visual changes reuse current password/MFA outcome logic and API contracts. Remember Me stores only trimmed username (<=50) under nexora_remembered_username, clears unchecked preference on valid submit, tolerates blocked storage and never changes session TTL. Password/MFA/session/recovery secrets are never persisted. Forgot-password help directs users to their administrator; there is no fake reset endpoint or Quick Fill.

Native Node tests and real CDP viewport/auth evidence are tracked in [NEXORA-031](../tasks/completed/NEXORA-031-full-frontend-migration.md) and PR27. Implemented UI is distinct from passing visual/runtime acceptance. Full M5 reference-image comparison and Customer/Carrier/retail consumer acceptance remain later milestones; no production deployment is claimed.

## NEXORA-031 M2 Customer UI — implemented, acceptance pending

Protected /customers and /customers/[id] route files delegate to apps/web/features/customers under the existing workspace server layout. Same-origin generated SDK owns eight operations and transport types; backend session determines owner for OPERATOR and ADMIN. No client owner/scope selection, API/Domain import, new token storage or backend contract change. Customer navigation remains planned until genuine route acceptance; code presence alone is not verification.

CustomerListPage composes filters, CustomerStatsBar, semantic scrollable table and Create/Edit drawers. URL page/pageSize/q/status/phone is committed state;300ms q draft invalidates/aborts the read lane immediately. Normalized keys/generations fence data/errors/loading; same-key history transitions restart reads, Back/Forward cancels drafts, unmount invalidates. Missing/malformed stats is unavailable, never zero or a page-derived count. List Summary has no addressCount and no per-row detail fetch.

Customer mutation reconciliation treats a transport/malformed-response/5xx write failure as an unknown outcome, not a proven rejection. In particular, a missing response to default-address PUT or address DELETE requires authoritative GET before the user may determine what committed; no automatic PUT/DELETE retry is permitted. Explicit 4xx rejection and local draft validation remain deterministic. Retain page-level unresolved protection and safe user-driven recovery. The unresolved page guard and the active Customer/Address Drawer hook must settle together: only a fresh accepted owner-scoped GET in the original mutation query key, at or beyond its reconciliation request generation, plus explicit user acknowledgement/discard can release both guards; closing a drawer alone never releases the page guard. On the List page, the guard remembers the original filter key and last settled read at write-failure time: an unrelated filtered GET or older cached response never authorizes page-level acknowledgement. For a known customer ID, both the open Customer Drawer and the List page after the Drawer closes additionally perform a fresh owner-scoped `GET /api/customers/:id` immediately before an explicit recovery decision; a failed read or mismatched ID retains the write guard, and the GET proves the customer identity/snapshot, not whether the lost write committed. A CREATE whose response was lost may not supply an ID, so it retains conservative keyed-list reconciliation and explicit user judgement; do not guess the customer ID from fields or automatically repeat POST. Partial default-address replacement followed by a failed/ambiguous DELETE must not auto-unlock on a successful GET; it requires explicit acknowledgement after re-reading the affected customer. The page's own mutation must use explicit resolution, not a reset that rejects unknown outcomes. Rejected 403/404/409 writes require GET revalidation of concurrent ownership/address changes before unlocking UI controls; they remain proven rejected, distinct from an unknown write, and do not trigger an automatic repeated write.

CustomerDetailPage presents one profile edit action in its identity header.
The 5:7 contact/address panels stack at 1000px and below. Contact data and
address metadata come from the accepted Detail response. The page highlights
the stored default and uses each persisted address ID for its own actions.
Address Edit, Delete and Set Default names identify the target by its label
and distinguish duplicate or unnamed addresses using the displayed position.
Sharing, clipboard actions and shipment counts
require authoritative integrations before they can appear on this route.

CustomerDetailPage composes profile and real addresses. Shared AddressForm serves initial creation/add/edit; shared profile fields serve Create/Edit. Explicit payload allowlists preserve nullable clearing, backend recipient fallback and200/2000 text bounds. Editing baseline remains immutable while drafts survive errors/refresh. Generated AddressPatchDto requires countryCode; send current/edited countryCode only alongside a real edit, no no-op PATCH or replacement DTO.

Mutations serialize in each active parent surface, retain forms on failure and gate retries while reconciliation is pending/failed. Confirmed commits trigger refetch; refresh failure does not retract the committed save. Default deletion is explicit PUT default then DELETE, never atomic across requests; PUT failure forbids DELETE, partial/ambiguous results reconcile without reverse rollback. Legacy zero/no-default remains honest and owner-directed. HTTP401 alone triggers sanitized Login;403 is not session expiry,400/404/409 and unknown errors retain safe distinct feedback without PII logging.

M1 neutral controls/tokens/Overlay remain authoritative. Native Select consumes the same control class; Overlay's optional className is a neutral layout slot, with right-side Customer forms and centered confirmation. No duplicate focus trap/framework. All actual runtime/browser/reference/CI acceptance remains pending in task031/PR28; M3–M5 not implemented.

### Create Customer validation feedback

The Create SDK caller accepts allowlisted issues only from a
`400 VALIDATION_ERROR`. The drawer maps them to Vietnamese text under the
shared controls, using stable `aria-describedby` IDs and `aria-invalid`.
A short summary accompanies multiple errors. Focus moves to the first
invalid field in native form order, and any required scrolling is limited
to the drawer body. Editing clears only that field's error and preserves
both the draft and focus. Structured Create errors have no duplicate
toast. Legacy or malformed issue responses use existing safe feedback.
The 400 is a confirmed rejection. Unknown write outcomes still use the
existing GET reconciliation and explicit recovery.

### Customer List reference presentation

`/customers` uses the protected Workspace frame and a three-tier command deck.
The title row contains tracking share, Excel export and Add Customer. Three
shared line tabs display backend counts for Tất cả khách hàng, Đang hoạt động
and Ngừng hoạt động. The toolbar pairs the customer code, name and phone search
with applied-filter feedback, Hiển thị and refresh. An exact-phone URL filter
continues to use the existing query and clear action.

The native table renders selection, customer, contact, packages, addresses,
status and actions in that order. The customer cell groups name and code in one
native detail link. The contact cell groups phone and email, with `—` for a
missing email. Both cells keep their full DOM text. Creation dates remain in
Customer Detail. The column registry owns the colgroup, header, five skeleton
rows and empty-state span. The header sticks vertically, and the selection and
customer columns stick horizontally. The footer stays outside the table viewport
and reports authoritative range and totals. The page size defaults to 20, with
choices of 5, 10, 20, 50 and 100.

| Capability                   | List behavior                                                                                                                                     |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Selection and tracking share | Controlled selection and toolbar/row Share on an accepted read through [Unified Shipment Sharing](#unified-shipment-sharing--nexora-095)          |
| Excel export and Hiển thị    | Native disabled controls with accessible explanations and no request handlers                                                                     |
| Package and address counts   | `—` and a screen-reader description for each count because the list response lacks aggregates                                                     |
| Add, Edit and Power          | Existing authorized actions and read/write guards. Power updates status through `customerApi.update` and retains the existing read reconciliation |
| Tab counts and status        | Counts come from `CustomerStatsDto` under the existing scope and freshness checks. Row badges use the backend label and status                    |

## Shared validation boundary (NEXORA-031)

The Customer URL query and draft input validation reuse pure `@nexora/shared` primitives for positive decimal pagination, overflow checks, bounded text and raw-length-before-trim. Pagination defaults to 20 rows in both API and UI (maximum 100). Customer-only bounds remain `CustomerInputLimits`; display labels and `INVALID_FILTER`/`DraftError` remain feature-owned. Phone input UX is basic only: the API backend `PhoneNumber` Value Object is authoritative for country-specific validation and E.164 normalization. Shared validation has no React, Next, NestJS, Prisma or phone-metadata dependency.

Customer Edit admission requires a successful current-scope GET and settled manual Reload; retained rows on a pending/failed GET remain visible but cannot open a writable stale editor. The List page owns optional row navigation and native customer links remain. For a confirmed Customer/Address write, a Drawer stays mounted through its authoritative same-scope GET; the saved/close callback runs only on successful read. Failed/unscheduled GET retains the confirmed-write guard and permits GET-only Retry without repeating a mutation. Unknown write recovery still requires separate explicit user acknowledgement.

## Retail Shipment reads — NEXORA-052

Protected `/shipments/retail` keeps the authenticated wide AppShell and existing
20-column registry, presets, widths, cards and dialogs. The route reads current
Shipment list through POST Search and uses GET for detail and stage history
through the generated SDK and Workspace client. Search applies the existing
Workspace read timeout and caller cancellation policy. Backend pagination, counts and summaries are authoritative;
Web does not filter, slice, count or aggregate monetary values locally.

URL status/search/page/pageSize/filters restore on direct entry, refresh and
Back/Forward. Existing validated advanced-filter chips remain visible but inert;
removing them preserves the page and does not issue another effective API query.
Advanced filtering, Create and export remain disabled. The disputed tab is disabled,
uncounted and titled Chưa hỗ trợ; UNKNOWN appears only in All with a warning.
The five physical stage tabs map exhaustively to backend stages.

Feature-local strict response guards and abort/generation-fenced read hooks protect
query/ID changes and denied reads. Same-key refresh may retain accepted data;
401/403 clears it, including when the sibling detail/history request failed first.
A failed list reload with retained rows adds “Đang hiển thị dữ liệu của lần tải trước.”
to the existing error alert; denied reads have neither rows nor that notice. Missing
values remain a bare em dash without weight, package-count or pagination unit suffixes.
Loading, failure/retry, known empty and detail404 states are explicit. No production
synthetic records, provider account suffixes, writes or provider activation exist.

String-only decimal formatting preserves precision without rounding or Number
conversion; weights keep the existing decimal point. Dates use Asia/Ho_Chi_Minh.
The drawer shows reported ordered charges, canonical milestone slots, item lines
and observed stage history; it neither invents future events nor sums money.
Native dialog/focus behavior and existing shared Pager/filter controls are retained.
Synthetic SDK DTO adapters and the old reference oracle live only under test fixtures.

## Account Menu — NEXORA-032

AccountMenu renders inside the AppShell Header with the verified SessionUser supplied by the shell. SessionUser contains the ID and username. Deployment metadata is independent of identity.

The Account disclosure has a username summary and exactly3 native entries. Profile
remains a disabled button with its accessible Chưa triển khai description. NEXORA-033
activates Carrier Connections as a native Link to the guarded UI-only route
/settings/carrier-connections. Backend integration remains unavailable. This UI
checkpoint does not complete M4.

Reuse shared Button, useDismissable and native Tab flow; the disclosure is a labelled
region, not a modal/menu widget. Escape restores trigger focus; outside dismissal
preserves the clicked target, pathname navigation closes the disclosure. Logout
retains POST/api/auth/logout and the res.ok gate before /login; a ref-backed
single-flight guard blocks duplicate submissions, and failure keeps workspace
state and permits retry. No Identity/MFA/Origin/cookie/backend contract changes.

Visual geometry and permitted Account-only appearance are owned by design-system;
ZIP reference mock name/code/VIP/wallet and4 demo entries are intentionally excluded.
Real user data replaces mock identity, the unavailable Profile route is disabled, and
canonical `medium` (40px) trigger / `default` (36px) menu-row controls replace arbitrary ZIP sizing.

## Carrier Connections presentation — NEXORA-033

`/settings/carrier-connections` composes the existing guarded workspace and wide
frame. Its nested breadcrumb is System → Settings → Carrier Connections; Settings
remains the Sidebar ancestor and no additional Sidebar destination is introduced.
AccountMenu owns its native Link. No auth/session/MFA behavior changes.

`features/carrier-connections` separates pure query/validation/presentation,
list/toolbar/pagination, credential/details/confirmation drawers and the three-tab
sync drawer. Existing shared controls, line TabBar/count badges and native Overlay
own interaction semantics. A separate command deck contains the three header actions,
four presentation tabs and advanced-filter popover/search toolbar; conditional chips
occupy their own row. The remaining-height table card has seven auto-layout native
colgroup columns, source width/minimum contracts and Carrier-scoped vertical dividers.
Sticky headers and an independently scrolling body preserve the fixed numbered
pagination footer (default10, choices5/10/20/50). ERROR and REAUTH_REQUIRED combine
under Cần kiểm tra without adding domain statuses. Sandbox/environment require
explicit readonly metadata; missing metadata is not a production environment claim.
Forms are512px and sync drawers540px/full-width mobile. Details are a centered512px
modal and disconnect a centered384px warning. Headers/footers stay fixed while bodies
scroll. Split row actions expose frontend inspections/editing and disabled backend
commands. The sync drawer preserves local schedule switches/intervals/dirty-close
confirmation and filtered, paginated four-row history with nested native inspections.

This is UI-only: the server page injects no records or sync data and makes no Carrier
API call. Unknown counts display an em dash; unavailable copy distinguishes absence
of integration from an authoritative zero. Production forms offer only Uniship
username/password credentials. Required/max-length checks only validate a local,
unsaved draft; no save/sync/disconnect/verification success can be emitted. Password
exists only in mounted form state and is discarded on dismissal. Schedule changes
are unsaved local drafts with no timer, persistence or next-run claim. Actual backend
integration, shared Shipping Scope and overall M4 remain pending.

Populated rows/providers, running/error/progress/history are dependency-injected
only by isolated test entries, never imported by the production route. Browser tests
exercise these components without inventing persisted connections. No new SDK
operation, database/schema, business rule or shared framework is introduced.

Carrier regression correction: connection badges always present the SDK-derived
row.status, independent of optional verified environment metadata. Navy headers
use separate success/error semantic roles; environment never masks ERROR or
REAUTH_REQUIRED. Portaled row menus close on captured scroll (including nested
horizontal/vertical table scrolling) and resize, with symmetric listener cleanup
and conditional focus restoration that does not scroll the trigger into view.

History type options derive from distinct raw dataType values actually supplied;
no Shipment/Customer-only limit or label-to-code inference. SyncHistoryEntry has a
required full ISO startedAt with explicit Z or ±HH:MM; time is display-only.
Feature-local validation rejects calendar/time/offset rollover or missing timezone
and reports invalid history data even without an active range. Ranges retain the
Vietnamese UTC+07 day, inclusive00:00:00 through23:59:59.999. Type/state/range filters
combine without changing source records; filters reset paging and derived pages
clamp to current results. This is frontend normalization, not an API/SDK contract.

## Sync V1 transport integration — NEXORA-034

The Carrier route reads real connection metadata and reuses the existing Drawer,
three tabs, Inspection and shared controls. Generated SDK calls provide Sync config
availability and job counters/history. AbortController/generation guards isolate
connection reads; mutations have a synchronous single-flight gate, and confirmed
write completion is separate from read reconciliation. Unsupported types remain
unavailable; no mock production jobs or new page/design/token changes. Default
UI-only fixtures remain explicitly injected. The separate issues fixture uses SDK
reads only against an owned loopback synthetic server, never live Provider traffic.

The existing CarrierSyncInspection consumes the existing Job Detail endpoint through
the generated SDK. It shows only safe Source ID/source version/processor version/
outcome/error code with server issue pagination. Selection/page/connection reads
have AbortController and generation fences, no polling;401 closes Inspection and
uses the parent sticky denial/login flow,403/404 clear scoped data. Inspection
changes never remount the Drawer or reset its draft/tab/history query. Existing
overlay and shared controls/styles are reused; no new page, modal or review actions.

Final Sync review presentation corrections retain the existing Schedule/History
layout and controls. Next Run uses only the Backend-confirmed nextRunAt, formatted
by displayTime in Vietnam time; it is unavailable when the saved schedule is off,
the timestamp is invalid/missing, or that row's draft differs from saved settings.
Other rows' unsaved drafts do not hide a confirmed schedule. History SHIPMENT and
CUSTOMER use Package/User and Vietnamese labels; legacy preview aliases stay
presentation-only, unknown types retain fallback, and filter values/page semantics
remain the original Backend codes. No schedule arithmetic, extra request or timer.

### Sync Inspection log capability boundary

Live Sync presentation renders only Job metadata supplied by the existing API:
state, counters, phase and safe error code. The API supplies no realtime Worker
log stream. Inspection therefore hides the log block for a Live Job reader and
never substitutes preview lines or an empty realtime-log claim. Existing populated
reference-preview logs retain their presentation; SyncItem.logs is preview-only.
No streaming endpoint, WebSocket/SSE, backend log persistence or new polling is
introduced. Existing issue paging, cancellation, denial and Drawer state remain.

## Carrier Lifecycle UI Wiring — NEXORA-068

The live Carrier workspace (`CarrierConnectionsLive` / `CarrierConnectionsPage` /
`CarrierConnectionDrawer` / `CarrierConfirmDialog` / `sync-api`) wires optional
lifecycle mutations directly onto the existing generated SDK client (`POST
/api/carrier-connections`, `POST /api/carrier-connections/:id/reconnect`, `PATCH
/api/carrier-connections/:id`, and `DELETE /api/carrier-connections/:id`),
exposes manual table refresh plus tolerant per-connection `syncByConnection`
config/job summary hydration, and triggers a list refresh when
`CarrierLiveSyncDrawer` closes. Callback-less `<CarrierConnectionsPage />`,
`<CarrierConnectionDrawer />`, and `<CarrierConfirmDialog />` renders preserve
their draft-only / fixture presentation unchanged, and single-flight guards,
raw password preservation (cleared on success or `401`), and safe
`SyncApiError` handling without leaking raw provider payloads remain enforced.

PR68 review v2 separates a confirmed Reconnect from a subsequent Rename failure.
CarrierPartialEditError carries only confirmed-reconnect, rejected/unknown rename
and session-expiry state, never credentials or provider response/cause. The Drawer
clears password immediately, preserves the requested name and stays open. It uses
an optional owner-scoped connection-list read through Live/Page to reconcile the
current name; Page also updates its selected row so retries compare the fresh
baseline. A matching name blocks unnecessary Rename; a differing name permits
user-driven retry without repeating Reconnect. A deliberately entered new password
still requests Reconnect after settlement.

Transport/malformed/5xx Rename outcomes remain unknown; explicit4xx is a rejection.
The Reconnect wrapper requires the expected connection ID and CONNECTED status;
the Rename wrapper validates returned connection ID/name before confirming success.
Failed/missing reconciliation retains a write block and offers GET-only retry.
No mutation is retried automatically. Abort/generation and unmount fences protect
read settlement; synchronous flight and centralized workspace401 handling remain.
Confirmed mutation refresh is independent from the read-reconciliation outcome.
No backend/SDK/session/Sync contract or callback-less fixture presentation changes.

## Frontend asset and stylesheet ownership

`apps/web/app/` owns App Router routes and layouts. Root Layout imports
`styles/globals.css` once; that file owns global reset, base typography and the
existing global rules, loading `styles/tokens.css` first. Source assets imported
or bundled by Web live under `assets/`: the
unmodified local Inter4.1 font, OFL license and provenance are in `assets/fonts/`.
Root Layout continues to use `next/font/local` with `--font-inter`, display swap
and variable weights100–900; Next builds and serves the bundled font locally.

`styles/tokens.css` remains the canonical design-token source. CSS Modules stay
with their component or feature owner; shared primitives keep their CSS under
`packages/ui`. Stylesheets are not moved into assets. `public/` is reserved for
files that need stable public URLs, rather than being synonymous with source
assets. Create `assets/images/` or `assets/icons/` only when actual owned files
require them; keep Lucide imports and do not copy library icons into SVG files.

## M5 shared pagination and filter disclosure

Tier A `@nexora/ui` Pager presents explicit feature-owned page windows, navigation
targets/disabled states and ReactNode summary/page-size slots. Customer keeps
`derivePaginationModel`, Retail its server totals and page-size reset callback,
Carrier its account model, and history its every-page-through-five rule followed
by `pageWindow`. Counts and availability never move into shared UI. Existing
outer wrappers, Customer range/total strong elements, Retail data-retail-count
text, Carrier data-carrier-pagination and history page/total markup remain.

All four actual control groups use labeled native nav landmarks. Retail's former
div/group and Carrier account's nav with overriding group role now expose
navigation semantics: intentional accessibility improvements, not a claim of an
identical accessibility tree. Existing control labels, disabled behavior and
aria-current policy remain feature-supplied; no nested navigation is introduced.
The Pager decorative ellipsis is always aria-hidden, in grouped and inline
layouts. Retail's nav is specifically named "Phân trang kiện lẻ"; its outer
non-landmark pagination div has no redundant aria-label. These are intentional
v3 accessibility corrections, not changes to visual layout.

Tier B FilterPopoverShell owns the common Retail/Carrier disclosure structure,
state, generated trigger/panel association, initial focus, canonical useDismissable
integration and close render slot. Stable aria-controls is an intentional
accessibility change. Features retain filtering models, submit/error lifecycle and
visual geometry exceptions. Shared behavior and public customization details are
owned by the [reusable registry](reusable-components.md#web-filterpopovershell-m5).
No new dependencies, backend contracts, routes or security changes are introduced.

### Retail loading and scoped statistics — NEXORA-052 v2

Retail keeps command deck, header/colgroup and pagination mounted while five
feature-local decorative skeleton rows follow the visible column registry. Mobile
uses five card placeholders. One hidden status announces loading; the table/cards
expose busy/stale state and reduced motion disables skeleton animation. Valid
same-key snapshots remain internally; manual toolbar refresh renders skeletons while
automatic/background revalidation keeps existing visible-row retention. The UNKNOWN warning uses scoped statistics
and lives inside scrolling results below the desktop header (inside cards on mobile),
so receiving counts does not displace the persistent header. The route has no
redundant text-only Suspense fallback; the existing session guard remains.

Backend statistics use one accepted snapshot with epoch/API identity and nullable
search scope. NEXORA-074 supersedes052 v2 only for badge presentation across search:
loading retains badgeStats within the same owner/session/API, while scoped stats
require the current q. A changed q permanently invalidates the scoped view until a
new accepted response, even on return to an old q. UNKNOWN uses scoped stats only.
Disabled/invalid, denied, error, API or epoch changes clear retention; ready results
never fall back to old statistics. Rows remain full-query-bound, counts authoritative,
zero distinct from unavailable, with no extra request or global/q-indexed cache.
Customer statistics q/phone retention and mutation fences are unchanged.

The sticky tracking header neutralizes its independent cell shadow; its shared
bottom border, dark background, z-index and sticky positioning remain. Body
tracking cells retain their existing shadow separation.

## Retail authoritative service reads — NEXORA-055

Retail uses generated SDK serviceSummary for insurance/counting and the
owner-confirmed Đóng gỗ/Bọt khí labels (fragileGoods/foam; 2026-11-15), never deprecated
fee-presence flags. Unknown remains nullable and has a distinct accessible label
from explicit false. Wood-packing and bubble-wrap columns retain their layout and
render true/false/null from the corresponding independent service facts.
Strict response guards validate nullable summary booleans and detail service UUIDs,
booleans and strictly increasing canonical code order (including partial/empty
collections). Detail serviceSummary must equal the service collection projection,
with missing rows null; contradictory facts reject MALFORMED_RESPONSE. List rows
validate their summaries independently because they do not carry service entries.
UUID validation reuses the pure @nexora/shared/validation predicate without changing
validation of unrelated DTO identifiers. RETAIL_SERVICE_CATALOG_PRESENTATION is a named NOT VERIFIED
follow-up for owner-approved catalogue labels/columns/detail presentation; no page
redesign or provider-specific interpretation is claimed here.

## Retail display contexts and sticky columns — NEXORA-072

formatWeight/formatMoney default to exact; toRetailRow accepts exact or integer mode.
Retail list/mobile explicitly use integer; PackageDetailDrawer explicitly uses exact.
Integer formatting drops the lexical fraction toward zero, normalizes negative zero
and preserves arbitrary-length integer digits, grouping, currency/unit and null dash.
No Number conversion, rounding or source DTO mutation is involved. This supersedes
NEXORA-052's list precision policy only; exact detail/storage/transport remain intact.
Freight keeps its typed per-unit suffix; unknown values never acquire a suffix.

SearchInput is Tier A; Retail/Customer query and focus behavior remain Tier C. Sticky
classes are shared across header, data and skeleton cells. Optional index stays left0,
tracking follows its visible configured width; hidden index means offset0. An opaque
row background synchronizes hover across both sticky cells. Header intersections
remain above body cells; the tracking outer shadow and dialogs/pickers retain layers.
No columns, widths, defaults, pagination, read retention or authorization change.

## Customer and Retail shared list composition — NEXORA-074

Tier A owns native controls, TabBar/badge/Pager and neutral EmptyState. Tier B list
composition/styles own deck/toolbar/footer and neutral table/skeleton presentation;
Tier C retains models, labels, columns, request/query/read/write lifecycle and state
classification. Customer adapter preserves all/ACTIVE/INACTIVE and customer-tab-\*/
customer-results associations; focus keys do not select/request, Enter/Space/click
activate and reset page through the existing callback. Current visual values and
public interfaces belong to design-system and reusable-components respectively.

Customer detail/code header/data/skeleton cells share sticky identity classes; code
offset starts from registry then uses actual rendered detail width. One layout-effect
observer handles width changes/hidden-zero protection and disconnects on unmount.
No scroll listener or per-frame state. Existing native links/Edit/Power and Customer
q/phone/session/mutation/reconciliation behavior remain. Customer detail/drawer layout
styles remain with their existing consumers, not the migrated list composition.

Feature-owned Retail state classification uses only committed query/current accepted
response: global/stage/filtered empty, error/invalid/unsupported/unavailable and page
recovery differ. badgeStats is never classification input. Clear search reuses the
current controller and preserves stage/other filters. A retained-row failed reload
keeps the existing alert/stale notice; no-row error has one hidden feature alert and
responsive neutral visible content, avoiding duplicate live regions. Customer state
priority and Feedback/Toast semantics remain. Empty content centers in the visible
scroll viewport with cqw/sticky positioning and natural header height; mobile cards
stay separate. Pagination calculations/defaults/choices and072 numeric modes are
unchanged. Shared list presentation introduces no backend or authorization behavior.

### Manual list refresh and Customer URL snapshot — NEXORA-074 v2

Accepted same-query snapshots remain internal authority for error recovery, totals
and reconciliation. User-triggered toolbar refresh hides visible rows/confirmed empty
behind existing skeletons and activates the shared refresh control; background GETs
after mutations/reconciliation retain their original presentation. Customer continues
to bind its manual lock to requestId/settledId. Retail returns a monotonic read revision
and tags pending/accepted state so old ready cannot settle a new intent; page-owned
manual intent binds query/API/session and survives the existing corrected-page read.
Navigation/API/session supersession cancels presentation intent. No extra statistics
request, cache, row authority or mutation lane is introduced; denied data stays masked.

The authenticated owner-keyed Customer route serializes repeated server searchParams
into required initialSearch without useSearchParams or whole-feature text fallback.
Title/tabs/toolbar/header/pager mount with the list skeleton. Shared location-search
subscription owns raw URL snapshots/notifications only; feature parsers,300ms draft,
trim/history policies and write reconciliation remain separate. Native popstate
notifies after synchronous feature cancellation; Customer changed-key history
invalidates before a key-driven read, same-key history explicitly refreshes once.
Every successful feature history write notifies once; no history monkey patch/global
URL store. Invalid queries stay fail closed, with existing reset/security actions.
Retail badgeStats versus scoped UNKNOWN and Customer owner/q/phone statistics remain
unchanged. Stage-empty Retail has no navigation action or replacement CTA.

### Retail Shipment Customer column — NEXORA-077

Retail displays the nullable Shipment Customer projection after the tracking
code. The optional column is visible by default and in the basic preset. Its
two-line cell presents either the linked Customer's name and code or the
unlinked state. The name links to the existing Customer detail route by UUID.
List and Detail both reject missing or inconsistent Customer projections as
malformed responses.

Disclosure reads Customer Detail for the phone using the existing workspace client. Switching or closing aborts the previous read. Exact Customer filtering and sharing remain visible as unavailable actions; Customer assignment activates via the Task 04 modal flow below.

Retail composes shared inline and compact Buttons for its desktop tracking
and index actions, Customer assignment, Edit, and More. Feature styles own
cell layout and tracking text truncation. The [Design System](design-system.md#button-presentations)
owns control geometry and states.

Mobile Retail cards expose a native tracking-code detail button alongside the
Customer actions. Card pointer interaction observes that boundary. The
Customer disclosure closes when focus leaves, and Tab continues from its
trigger's position in the page. A skeleton transition closes the disclosure
before an outdated anchor can be used. Phone lookup distinguishes loading, a successful result and a read error.
Customer Detail requires a nonblank phone, so blank or mismatched data is a
read error.

### Retail Shipment customer assignment mutation

Retail mounts one `useShipmentCustomerAssignment` controller per page. The
command captures the Shipment UUID and expected nullable Customer UUID. Selecting
the already linked ACTIVE Customer submits the same command with a fresh expected
UUID and completes on `UNCHANGED`. Only a move to another Customer requires the
explicit confirmation tuple. A synchronous write guard and ownership checks on
workspace epoch, modal session, operation and read attempt fence duplicate
submissions and late results.

The controller distinguishes confirmed, rejected and unknown outcomes. The
owner-scoped detail GET reads the current linkage once per reconciliation
attempt. After a correlated Nexora HTTP 500, an original linkage read permits
an explicit retry. A genuinely ambiguous POST remains guarded for that
Shipment while the original linkage is still observed. Desktop and mobile
cells reopen the affected editor for a read retry. Other Shipments remain
editable. The workspace scope protects newer editors and discards old
operations on teardown. Errors use concise local feedback and the request ID
remains in the HTTP diagnostics.

An unknown POST whose target linkage is observed settles with informational
feedback about the observed state. If the observed linkage differs from both
the target and the original, the editor adopts the fresh snapshot and clears
confirmation. A deliberate subsequent move requires a new confirmation. These
observations retain the unknown POST outcome and carry no server action.
Business rejections keep their own messages and use authoritative revalidation
when required.

The page consumes a completion receipt once by exact workspace epoch and
operation ID, then runs the existing background list refresh against the current
query. Confirmed writes and observed targets close the matching Shipment and
presentation session and return focus to `#retail-packages-heading`. Confirmed
writes with a different current linkage display informational feedback. A successful assignment, reassignment or same-customer completion uses the same short success notice. A same-customer selection uses the normal editor controls. Actual reassignment retains the existing confirmation. List
read failure retains the accepted rows and the confirmed write outcome and
offers a list read retry. Refresh preserves filters, pagination and manual row
selection within the accepted read scope.

Opening an editor requires a valid UUID projection on the current accepted
list revision, matching URL query, committed admission and overlay exclusivity.
A pending search draft invalidates admission synchronously. List authorization
denial hides the editor projection and blocks protected requests through
loading and ordinary errors until a current authorized read is accepted.
Assignment authentication or authorization failure keeps the controller's
global access gate closed. Cancel or Escape restores the usable row action,
with heading fallback when the action is unavailable. Session replacement
suppresses return focus from the prior workspace.

### Create and Edit Customer drawers

Both profile drawers use the native shared Overlay, a right-side
`min(580px, 100vw)` panel and 16px inline padding through 600px. The navy
header and two-action footer stay outside the scrolling body. Create shows
name, phone and initial address first. Its controlled country code is VN.
Supplemental fields live in a collapsed disclosure that preserves the draft
and reveals invalid fields before focusing them. Edit uses native status
radios for the controlled draft and saves through the existing profile PATCH.
When an active Customer is about to be deactivated, the Edit drawer announces
the unsaved change and labels submit “Lưu và ngừng hoạt động”. Reverting the
radio clears the advisory. The advisory is hidden while a write is pending or
being reconciled. Changing a radio alone sends no request.
The supplemental card reports when the email or note is populated.
A short notice explains that saved addresses are managed on Customer Detail.
Address-only drawers retain their independent presentation.

Native Enter uses the sole Create submitter. A confirmed Create and its
authoritative read produce one success notification with a link to the
returned Customer ID. Navigation requires explicit activation. The existing
unknown-write recovery does not offer a link without a confirmed identity.

## Web Table Platform

### NEXORA-085 Table Platform production pilot

Web pins `@tanstack/react-table@9.3.1`. The neutral Tier B registry at
`apps/web/components/list/table/table-features.ts` registers column visibility
and row-selection eligibility mechanics. The only WP1 consumer is the Customer
list. Customer Detail imports the shared feature-local badge independently
from the list renderer.

| Concern                                         | WP1 authority                                                                              |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Accepted rows, stale/denied recovery and writes | `CustomerListPage.tsx` and the Customer read/mutation controllers                          |
| Authorization and owner/epoch                   | Backend and Workspace authority, enforced by the Customer feature                          |
| URL query, page, page size and totals           | `CustomerListPage.tsx` and the accepted API response, rendered by `CustomerPagination.tsx` |
| Row identity and visible leaf projection        | TanStack v9 maps the accepted DTO UUID and Customer's column registry                      |
| Default widths and physical pinning             | `columns.ts`, native CSS and the existing `CustomerTable.tsx` ResizeObserver               |
| Selection                                       | Disabled in the engine and native controls. WP1 has no active selection state owner        |

The adapter projects the complete accepted server page in API order through the
core row model. The registry supplies no pagination or logical pinning state. One visible leaf list drives native
colgroup, headers, body, skeleton and empty span. Dynamic sizing, reorder,
pinning, persisted preferences and bulk actions are outside WP1. Server
sorting and grouping require separate feature and API contracts.

### NEXORA-091 Retail table consumer

Retail uses the same v9 registry and a Retail adapter for UUID row projection
and selection mechanics. One accepted server page feeds the core row model.
The list page controls one ID record across page and page-size changes.
The header checkbox operates on the current server page and uses the native
indeterminate state. Desktop rows and mobile cards read the same selection.
The footer counts IDs across pages and can clear them all.

Selection is scoped by workspace epoch, API identity, committed search and
status. The draft masks selection while it differs from the committed search.
Returning to the committed text before a new commit restores the same selection
and enables interaction on an admitted page. Both selection and Customer
Assignment check the current draft synchronously at their action boundary.
The accepted read, URL, epoch, revision and overlay checks still govern
assignment. Calling the search handler with the committed value, or batching a
draft change and revert, preserves an otherwise valid assignment token.
Read readiness, query identity and revision gate interaction. Manual refresh,
committed scope changes and lost authorization clear the selection. Pending
paging, an ordinary read error and background assignment refresh retain
same-scope IDs. The scope follows the effective server dataset. Legacy filter
chips are presentation-only and neither change the server query nor reset
selection. Selected IDs represent user intent. Only accepted reads establish
current server-authorized records. Future actions must separately validate
ownership, eligibility and current state at execution time.

Retail owns configurable columns, picker presets, physical geometry and server
pagination. Selection is a separate system column. Share remains visible with
native disabled semantics, an accessible explanation and no Tab stop. Bulk
operations and all-matching selection are outside this delivery. The
existing shipment API and mutation recovery are used as before.
See the [engine decision](../decisions/table-platform-feasibility.md).

### Retail visual fidelity follow-up

The Retail command deck orders Excel, Share and Bulk Customer Update.
Share and Bulk Customer Update read the same global TanStack selected count
as the footer. Share opens the unified dialog with an accepted selection.
Excel export and independent bulk customer updates remain unavailable.

The footer derives off-page selections by subtracting distinct selected
IDs on an accepted page from the global count of true selection entries.
Pending or failed reads retain the total when
the selection scope is still valid and omit the off-page breakdown.
One live region announces the total. Clear All returns focus to the adjacent
page-size control when the inline clear action disappears.

Tracking displays the provider label from the Shipment summary and exposes
the full label if truncated. The internal Shipment–Carrier Connection link
is absent from the list projection, so the Retail list has no authoritative
account display name. [NEXORA-093](../tasks/active/NEXORA-093-shipment-carrier-account-projection.md)
tracks the owner-scoped read contract.

### Retail advanced filters and saved preferences

In `apps/web/features/retail-packages/`, `RetailPackageListPage` calls
`useRetailFilters.ts` once. Chips and linkage confirmation in
`RetailAppliedFilters.tsx` share these controls. The hook re-reads the live
query on commit, accepts labels only after Apply succeeds, retains them by
the union of applied IDs, and confirms only against the same query reference.
It derives dirty from the ordered saved projection. `useRetailQuery.ts`
owns session memory and navigation. `useShipmentRead.ts` fences results.

`ConditionEditor` in `RetailFilterPopover.tsx` owns a single editor state.
`filter-editor-draft.ts` initializes it from a field or condition and
transitions operators synchronously. UI feedback, known labels, replacement
intent and focus stay in the editor. Preserve historical tracking literals
before validation. A retained upper bound is only sent for a range.

`RetailSavedFilters.tsx` owns disclosure, search, paging, List and Detail
controllers and the dialog key. `RetailSavedFilterDialog.tsx` owns previews,
name draft, revision conflict inspection and mutation lifetime. Abort of a
read cannot resolve an uncertain write. Keep the existing explicit recovery
actions and the `saved-filter-api.ts` transport.

The Retail filter shell shares the command deck with Search, status tabs and
the linkage shortcut. Each editor owns its draft until Apply. Retail retains
applied clauses and linkage in workspace-session memory. Navigation holds the
tab, quick search, pagination and compatible customer scope. Existing links
that carry the retired `filters` parameter still open and retain navigation.

Retail sends the complete request to Shipment Search through the Workspace
SDK. Search determines rows, statistics and totals. Assignment and Sharing
continue to require a settled result for the exact current request. The filter
editor generation and the Search lifecycle guard superseded reads. The
customer filter picker uses existing Customer search with both active and
inactive results and retains selected IDs across pages and queries.

The quick linkage button and advanced linkage editor share the same state.
Selecting unlinked while customer conditions are applied opens a confirmation.
Accepting it removes the customer conditions and applies unlinked atomically.
Advanced stage conditions select the All tab. Choosing a specific tab clears
those conditions. Reset clears quick search, linkage, conditions and tab and
returns to page one, retaining the existing page size and column preferences.

Saved preferences load on demand in pages of ten. Search by name applies to
loaded records. Apply reads the selected record and replaces quick search,
linkage and advanced clauses. Creating, copying, renaming, updating and
deleting require explicit actions. Revision conflicts require reconciliation.
An ambiguous mutation result requires checking the server before another
attempt. The client measures the complete UTF-8 JSON request envelope for
Search and each preference write before sending it.

#### Retail filter keyboard and feedback

Retail marks one native value control per editor for the existing shell.
Presence uses the operator. Customer uses the search input. A focused
combobox dismisses its list before the editor. Composition and multiline
input keep their native editing behavior. If a committed edit removes the
opener, Retail restores focus to its filter trigger after the DOM update.
Linkage confirmation and saved actions use the existing native Overlay.
Outside clicks retain their destination.

Removing an advanced clause keeps the action at the same position when
a successor takes its place, even when that successor was collapsed.
After accepting removal of the last clause in order, Retail focuses the
previous clause's Edit button or the Filter trigger if no clause remains.
Quick search, status and Saved metadata do not count as advanced clauses.

Field lookup uses `filter-field-search.ts` on the registry in declaration
order. Compare the query independently with the original label and group
after collapsing whitespace, lowercasing in Vietnamese, decomposing Unicode,
removing combining marks and folding đ to d. This only affects the field
picker. Product, tracking, customer and Shipment queries keep their own
semantics. At narrow widths the Customer pager and badge can wrap and the
remove action retains its width.

Each saved row describes advanced count, keyword and linkage, revision and
the existing active or edited state. The disclosure belongs to the row ID.
A single Detail read owns the next intent. Loading more or retrying a List
page preserves the current query and previously loaded records. Only a
successful current response can show empty or no match. Reopening the list
or refreshing after a mutation still starts a new version at page one.
Detail errors leave the current list available. Recovery after an uncertain
write remains explicit.

On compact screens the Saved list reserves the first response space for
a single row, accounting for the search hint shown with loaded records.
The list can scroll and a long name or expanded actions can grow naturally.

#### Editor validation and applied warnings

Retail keeps the Shipment SDK condition union. The feature's
`filter-values.ts` validates each draft against the shared operator registry,
presets, UUID, stage and exact decimal rules. It returns a condition or typed
issues with the affected control and parameters. The existing nullable
constructor delegates to it. `filters.ts` retains the import surface, labels,
identity, calendar and request limits. Count distinct canonical set values
separately from the local paste guard and all operands left on the wire.
Presence contributes zero. Freight contributes three for one amount and
four for a range including currency and unit.

`filter-validation.ts` checks the original edit target, including the
linkage shortcut. It projects the replacement with `applyFilter`, checks
duplicates and counts on that candidate and measures the full Search
envelope. The editor previews this transition and repeats it against the
latest query on submit. Customer removal still needs explicit confirmation.
An invalid draft stays open. The editor maps issues to Vietnamese feedback,
prioritizing the most recently blurred invalid control. Explicit limits
can appear immediately. Moving within a date control keeps it untouched.
The affected control references its alert. Configuration issues belong to
the form. A pristine invalid draft disables submit without showing an error.

`filter-contradictions.ts` groups all applied clauses by field and returns
one advisory per conflicting group with original indexes. Exact integer
ticks and calendar days handle open bounds and exclusions. Price comparisons
require compatible currency and unit. Set intersections apply to single
values. Separate product matches may refer to different items. The detector
avoids uncertain Unicode case comparisons and does no row matching.
Preset previews use one supplied clock and the same Vietnam calendar as
the editor. The server resolves the original preset codes. Warnings render
in the status region without changing Search, the URL, saved state or
selection. Duplicate, dirty and contradictory have distinct meanings even
where they share canonical keys.

The list page passes the same warning result to the applied bar and
empty-state classifier. When the current Search settles at zero with a
warning, direct the user to edit or remove conflicting conditions.
The keyword clear action stays on its chip. Other zero-result states
retain their usual recovery actions. An advisory never sets the total.

#### Retail filter display and editing

Retail keeps Customer labels in memory for the current workspace session.
The editor starts with the applied labels and refreshes selected IDs from
the current Customer List page. A result row can display its supplied phone.
Only ID, name, code and status enter the draft label map. The picker uses
the existing server search and five-row pages across both statuses. An
aborted lookup or an old session cannot publish results or errors. Page
selection uses normalized UUIDs and rejects an oversized union as a whole.
The preview shows two people. Its remaining count opens the selected list,
where an unknown saved ID can be inspected in full or removed.

Only an accepted condition change publishes draft labels. Retail retains
labels for the union of all applied Customer clauses and hides them on the
first render of another session. Cancel, validation and pending confirmation
cannot publish draft labels. Neither lookup nor display data changes the
Search body, URL, preference configuration or dirty comparison.

Applied chips use `filter-display.ts` for Customer, stage and tracking sets.
Count distinct members with the same keys as identity without splitting
stored literals. The edit and remove names include the condition position
for sets. Open the editor to inspect the list. Scalar chips continue to
use the existing summary. Saved previews keep their original formatter.

The tracking textarea reports entered, distinct and discarded duplicate
counts from the draft parser. Validation still checks every nonempty token.
A saved code containing a separator stays literal until explicit replacement.
Date text and calendar share a draft. Clearing one endpoint returns focus
to that text input and leaves the other endpoint intact. Preset previews
use Vietnam time on render and only the code travels over the wire.
Decimal inputs preserve the typed string. Both freight bounds use one
editable currency and show a suffix only for a valid code.

#### Active saved filter and recovery

An accepted Apply selects the latest Detail as the baseline. Only q, linkage
and conditions participate in comparison. Both sides use the same linkage
projection, trimmed case-sensitive quick search and ordered filter identities.
Set order within an operand is immaterial. Ranges retain endpoint order and
decimal precision. An incompatible saved linkage cannot compare clean or
replace the current query. The query admission check includes pagination
and scope in its UTF-8 budget. A later Search failure retains the committed
criteria and blocks bulk actions until the current read settles.

Saving current criteria as a new record, including after an Update conflict,
selects the POST response. Update selects the PUT response. Duplicate keeps
the prior selection. Rename refreshes only a matching baseline and Delete
clears only that baseline after 204. These actions leave Search alone.
Dirty state reflects edits made even while a write is pending. Successful
Reset clears active. Changing Workspace generation discards editor, dialog,
confirmation and active state and cancels the prior quick search timer.

The dialog separates the opening criteria, editable name and latest server
record. A revision conflict requires Detail and a new confirmation before
another PUT or DELETE. Update keeps local criteria and adopts an unedited
server name. Rename keeps the typed name and latest server criteria. Delete
never offers a copy. An unavailable record allows List refresh without
inferring a successful deletion. After an uncertain write, including an
unreadable response, the dialog keeps its draft. A known target requires a
fresh Detail. For an unknown POST identity, staff inspect List pages and
optional Detail in place. Only a deliberate action after the duplicate
warning issues another POST. Neither read retries nor matching names or
criteria acknowledge a write.

### Unified Shipment Sharing — NEXORA-095

Retail and the Customer List mount one Sharing dialog owned by
`features/shipment-sharing/`. Retail supplies an accepted Shipment UUID
selection. The Customer List supplies an accepted Customer UUID selection,
including toolbar and single-row entry. Each list owns its controlled table
selection, preserves it through same-scope paging and closes the dialog
without clearing it. Search, filter and Workspace changes fence selection.
Overlay admission requires a settled current read and no competing overlay.
The feature-local preparation hook reserves one accepted read and snapshots
the selected UUIDs, settled list admission, session and actual Share trigger.
The originating button shows progress in its existing icon slot. Retail
toolbar, Customer toolbar and Customer row keep the modal unmounted until
the source can configure at least one group or resolve an unlinked shipment.

The list still owns query, read and selection admission. A new read, query,
route or session can invalidate preparation. Cancelled and late results
cannot open a dialog or release another request's reservation. A usable
partial source keeps its missing/read-failure notices and unknown counts.
Unusable sources leave selection available for an explicit retry outside
the modal. Preparation has a 20-second overall deadline and a keyboard-accessible
cancel action outside the modal. Both release the originating control and
abort reads while retaining selection. After the deadline, staff can retry
with Share or reduce the selection. For bulk preparation, work in batches
of up to 50 selected Customers or Retail Shipments. This recommendation
covers up to 100 or 150 GETs respectively at four concurrent reads. Larger
selections are still accepted and the application keeps every selected ID.
SDK GETs keep their Workspace timeout.
The Workspace boundary handles confirmed unauthorized responses. Unconfirmed
401 and transient failures use safe Sharing feedback. A 429 stops the current
batch. There is no second initial read after prepared source injection.

On accepting a Retail source, the page forwards actual observed linkages to
the existing Assignment controller. A missing shipment supplies no
observation. Explicit refresh after Assignment still belongs to the modal.
The native Overlay contains focus. Sharing restores the captured Share
trigger, or the page heading if the trigger is unavailable.

Each modal owns a fresh draft, with shared visibility, expiry, Vietnam date
format, preview, reuse and result presentation. Retail defaults to selected
Shipments and offers fixed, all-customer and mixed scope. Customer entry
defaults to all eligible shipments, keeps customers with a known zero and
omits scope editing and unassigned resolution. A single group uses the
shared configuration preview. The full single-customer layout is deferred.

The compact Customer row restores disclosure from every non-control
pointer area. Checkbox and scope areas retain their own behavior. A single
native disclosure button exposes a UUID-bound panel to keyboard and
assistive technology. Expanded groups remain independent. Customer
summary presents the included count, shipment total and future-shipment
scope together. Excluded, known-zero, empty-fixed and unknown counts
carry distinct labels.

Group search appears above three groups or with an active query. Preview
search appears above five effective shipments, for unknown totals or while
a query is active. The filtered result count and effective sharing count
stay separate. A new search or preview intent clears its prior result.
A repeated query stays pending until its current request settles. Missing
and failed scoped searches use the incomplete-search retry state.
Scope confirmation expires when authoritative group counts change. A validated unfiltered preview from the active source revision
can update the dialog's effective Customer count. A contradiction with selected
Shipment identities makes the eligible total unknown and requests an explicit
refresh. Fixed memberships are stable. A known-zero Customer does not fetch an
empty preview. The Configure header lets staff explicitly refresh the source
and retain the draft when the previously observed Retail linkages still
match. A refresh that finds a different linkage or a previously unreadable
selected Shipment stops the current configuration and asks staff to reopen
from their retained list selection. Missing rows do not erase the last
accepted relationship. The expected unlinked-to-Customer change from a
confirmed or observed Assignment in the same dialog can continue.
Global scope confirmation appears beneath the scope selector. A
per-customer confirmation appears beneath its row whether expanded or
collapsed. Changing the search, page, inclusion or source invalidates a
pending request. The inline actions scroll into view within Sharing.

Temporary Sharing configuration dismisses directly from either entry and
retains the list selection. Retail asks for confirmation only when leaving
the Assignment view with unsaved Customer choices. A centered confirmation
inside the existing native Overlay keeps the Assignment scroller mounted
and makes the background content inert. Continuing restores the previous
focus without moving the scroll position. Discarding removes only the local
choices and follows the requested Back or Close action. Committed changes
and unresolved writes retain their existing Assignment semantics. HTTP 429 stops later batches and reconciliation
in the same save. An already-unknown write keeps its reservation. Unsaved
choices remain available for an explicit retry.

The Retail source validates Shipment detail identity. Both sources resolve
Customer identity and per-customer totals. A feature-local queue limits actual
Sharing GET dispatches to four across preparation, refresh, group search and
preview for each page's reader set. Dynamic previews use exact Customer UUID
filtering and the authenticated Shipment SDK. All-customer groups delegate
Shipment text search to that API. Fixed groups search only their included fixed
Shipment identities, using literal case-insensitive, accent-sensitive matching
against each raw tracking code or item name. Customer identity search keeps
accent folding. Unknown and
unavailable data remain distinct from zero. Aborted, stale and denied reads
cannot publish customer data across sessions. Inventory, issuance, link
management and public tracking require their own capabilities. Production
Configure announces the unavailable issuance capability while Retail Assignment
continues to persist eligible customer linkages.

Retail unassigned resolution uses CustomerPicker, the existing
expected-null Assignment SDK and the page-owned restoration controller. It
retains partial commits and checks unresolved shipments before any future
write. Customer entry performs only reads.
