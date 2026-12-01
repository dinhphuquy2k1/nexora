# NEXORA-074 — Customer and Retail list standardization v1

## 1. Task metadata and classification

Task ID: NEXORA-074
Classification: SIGNIFICANT
Documentation Impact: REQUIRED
Plan revision: rev-2026-11-30-shared-list-ui-v1
Reviewed baseline: 7c2f3bc05e0754ea5ae067246b8892163ecca45d
Branch: refactor/shared-list-ui-standardization
PR title: refactor(web): standardize customer and retail list interfaces

## 2. Requirements and boundaries

Implement owner F01–F20 in one presentation-only PR: badge-only search retention,
Customer shared line tabs/manual activation, shared badge geometry, Tier B list
composition, table typography/density/hover, Customer sticky identity, neutral empty
presentation/viewport positioning, canonical Pager/footer and skeleton visuals.
Retain all072 numeric/search fixes, five skeletons, full-query rows and scoped UNKNOWN.
No API/SDK/database/domain/auth/ENV/dependency/CI-routing/live/backup/reset changes.
No new Aggregate/VO/repository, generic DataTable/form/cache/loading framework,
Customer mutation/query/phone scope changes, drawer redesign or Carrier redesign.

## 3. Governance and canonical owners

AGENTS/AI README routed policies, ADR009, pre-code/code-review skills and twelve-part
review template govern this work. Current064 v2/v3 controls36/40/48 and table12px
supersede historical031/v1 defaults. Read frontend/design-system/reuse/API/Shipments/
testing; inspect030/031/033/052/064/072 task/snapshots and canonical workflows/scripts.
Immutable historical snapshots are not current approval gates and remain unchanged.
First commit da72a92 closes merged072 using actual CI/merge receipts;073 stays PLANNED.
No open PR or074 task/reference existed at inspection. No production/test edit before
this plan. Four canonical UI/testing docs own changed durable facts; no API-doc edit.

## 4. Inventory and actual baseline

Search paths: packages/ui/src/test; apps/web/components/features/customers and
retail-packages/test/fixtures; scripts browser/geometry/loading/refresh/read-races.
Symbols: useShipmentList/statistics/scope, CustomerStatsBar, TabBar/TabCountBadge,
commandDeck/titleRow/toolbar, statePanel/EmptyState/Panel, Pager, skeleton/ResizeObserver.

Existing useShipmentList has one q/API-scoped stats snapshot; generic read hook owns
abort/generation/full-key retention. CustomerStatsBar duplicates segmented buttons,
dots/counts and automatic activation; shared TabBar already owns manual navigation,
scroll/roving tabindex and IDs. Retail and Carrier consume shared TabCountBadge;
Carrier supplies no counts, and compatibility must still be measured. SearchInput,
Button, Select, Pager, Overlay and Toast already exist. Panel is a titled section,
not suitable for neutral empty presentation. No existing ListCommandDeck/Toolbar/
EmptyState equivalent found. Customer titleGroup/brandIcon/toolbar also serve detail
and drawers: keep those consumers' styles. Customer table state priority and cqw
positioning already exist. Both features share footer/control structure but retain
independent models. Customer registry sums1308 and min-width rounds to1312.

Actual baseline Next production output built from ab9abbc is tree-identical to merged
main7c2f3bc (git diff exit0), with synthetic loopback API; no genuine auth/live claim.
Customer detail rendered80.234375px, table1312px, viewport1150px, actual scroll168px,
vertical overflow361px; header/body identity static. Customer title/toolbar block8,
header/body block6; badge22px high and monospace. Retail title14/toolbar8, heading11px;
empty text center1035 vs visible viewport840 after horizontal scroll200. These are
measurements, not missing-import RED. Root disk46MiB, /dev/shm4.6GiB available.

## 5. Mandatory reuse audit matrix

| Component              | Existing implementations                                                                       | Domain owner                              | Reuse alternatives                                            | Selected approach                                                                                                                  | Rationale                                          | Risks                                                 | Verification                                                                                       |
| ---------------------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Retail badge retention | useShipmentRead.ts one snapshot/full-key hook; presentation/api; hook scheduler                | Tier C Retail                             | Remove q everywhere / duplicate cache / one enriched snapshot | One {scope nullable,epoch,api,stats}; scoped stats and badgeStats views                                                            | Retain badge without wrong UNKNOWN                 | q revival/session/API/error/late response             | Existing scheduler matrix and held actual-input browser search/clear                               |
| Customer tabs          | CustomerStatsBar; UI TabBar/TabCountBadge; shared statuses/labels                              | Feature adapter / Tier A interaction      | Duplicate segmented / shared line                             | Existing TabBar and badge, keep freshness wrapper/status/props                                                                     | One keyboard/scroll owner                          | Manual activation, IDs/page reset                     | SSR/handlers and genuine keyboard/request/browser geometry                                         |
| Count geometry         | TabBar.module.css; Retail .tabCount; Carrier connection tabs                                   | Tier A UI                                 | Global geometry / opt-in                                      | Move Retail3ch+padding+border minimum and semibold/nonshrink to shared badge; remove Retail override                               | Stable digits without fixed width                  | Carrier layout                                        | All consumers,0/large counts, hover/focus/tokens                                                   |
| Command deck/toolbar   | Both list pages/CSS; Customer detail uses some same class names                                | Tier B Web composition                    | Keep duplicates / generic page framework / neutral slots      | ListCommandDeck, ListToolbar, ListLayout CSS; migrate only list                                                                    | Stable demonstrated two-consumer structure         | Dead CSS removal, slots/focus/mobile                  | Actual render slots/no leaked props, cross-feature computed contract                               |
| Table visuals/skeleton | Both native tables, registry/colgroup, feature skeleton shapes                                 | Tier B styles / Tier C layout             | Duplicate paint / DataTable / small CSS owner                 | Shared ListTable CSS for neutral paint/type/padding/row surface and skeleton pulse; feature widths/shapes/layout/actions           | Same contract without business coupling            | Specificity/empty cell overrides/sticky/row expansion | SSR parity, token scanner, real hover and measured padding/shape/reduced motion                    |
| Customer sticky        | CustomerTable/columns;072 Retail sticky pattern; TabBar native observer lifecycle              | Tier C Customer                           | Hardcode80 / configured / measured width                      | Local typed helper header/body/skeleton; registry initial offset then actual header width via layout effect/minimal ResizeObserver | Measured80.234375 differs from80; table can expand | Hidden zero, observer cleanup, ref writes             | Genuine scroll both axes, width/adjacency/skeleton/sidebar/resize, disconnect unit probe           |
| Empty presentation     | CustomerTable state JSX/cqw; Retail text; Panel incompatible                                   | Tier A EmptyState / Tier C classification | Panel / duplicate states / neutral composition                | EmptyState icon/title/description/action/className, no live role; feature wrappers/classification and cqw positioning              | Reuse visuals without business inference           | Duplicate alerts/stale stats/row fill heights         | State-priority matrix, real retry/clear and viewport center at scroll positions                    |
| Pagination footer      | Customer/RetailPagination; UI Pager/Select and lib pageWindow                                  | Tier B layout / feature model             | Duplicate geometry / move model / shared outer footer         | ListPaginationFooter and shared summary/divider/size layout; canonical Customer Pager config                                       | Two real consumers; authority untouched            | Unknown/empty defaults/wrapping                       | Existing model/SSR and four-consumer browser acceptance                                            |
| Verification           | Existing Node renderer/scheduler, protected browser/CDP, compiled fixtures, quality/Foundation | Tests/operations                          | New framework / extend                                        | Extend existing helpers/callers; small neutral geometry helpers and actual-component fixture only where needed                     | Preserve genuine runtime and mutation assertions   | Selector assumptions/false vertical PASS              | Positive scrollTop and normal movement, full checks, independent read-only review, final-source CI |

## 6. Public interfaces and selected design

Tier A EmptyStateProps: icon?:ReactNode, title:string, description?:ReactNode,
action?:ReactNode, className?:string. No implicit alert/status/transport/feature labels.
Reuse Button in consumer action slot; consume custom props rather than DOM spread.

Tier B ListCommandDeckProps: title:string,titleId?:string,icon:ReactNode,
ariaLabel:string,actions?,tabs?,toolbar?,filters?:ReactNode. Own surface/radius/shadow,
heading tabIndex=-1, title/action wrappers and sections, no fetching/query/state.
ListToolbarProps {start?,end?:ReactNode,className?:string}; flex/min-width/wrap/padding.
ListPaginationFooterProps {children:ReactNode}; shared outer surface/border/spacing,
with shared neutral CSS summary/divider/page-size classes. Features retain all values,
choices, labels, authority and callbacks. Stable structural data attributes support
actual geometry checks. Components are imported within existing client boundaries.

Statistics snapshot adds epoch and nullable scope, no second stats state/cache. Ready
accepted data replaces it. Loading retains badge only within same epoch/API; a changed
scope is permanently null until new accepted response, so returning to old q cannot
revive UNKNOWN. Disabled/invalid/denied/error clears. Return scoped stats only for
matching nonnull scope; badgeStats only ready/loading. No request or generic hook change.

Customer uses all/ACTIVE/INACTIVE adapter with canonical labels/icons/tokens and
customer-tab-* IDs/customer-results. Preserve busy/freshness/hidden status and mutation
fences. Arrow/Home/End focus only; Enter/Space/click activate; active click no-op.
Badge defaults become20px height, >=3ch+2*space1+2px, tabular, semibold, nonshrink;
large counts expand. Carrier regression determines if scoped opt-in is needed; no
Carrier design/content change. Keep all TabBar/Pager business contracts unchanged.

Retail state classification uses current committed query/current accepted read only:
search empty precedes stage empty; global empty requires ready unfiltered authoritative
zero; error/invalid/disputed/unavailable and out-of-range are distinct. Never badgeStats.
Existing query controller clears only search; stage reset only through its existing
callback. Retained-row error stays one existing alert/stale notice; no-row error has
one feature-owned alert in state panel with safe message/retry. Avoid duplicate mobile
live regions by responsive wrappers/live ownership. Table state prop is ReactNode;
feature owns classification. Customer priority pendingFilter/error/filtered/global and
Feedback/Toast semantics remain unchanged.

## 7. Visual contract and intentional deltas

List title block12/inline16,20px/600/28, brand box32/icon18, action gap8; toolbar
block12/inline16/gap8. Semantic surface/border/radius-lg/shadow-sm; controls36/40/48
unchanged. Header/toolbar actions reuse secondary/emphasis and default16px icons;
disabled Excel no green override. Customer Add remains enabled as before.

Tables use type-table-cell/type-table-heading, heading uppercase semibold, primary/
on-dark header, padding8block/12inline, subtle row hover, semantic separators,
tabular numbers, no vertical gridlines. Native fixed widths/order remain. Customer
changes collapse to separate/spacing0 to match sticky rendering; keep detailLink26
exception, no forced equal row height, long content wraps. Header z3/intersectionz4,
body stickyz2, opaque shared row surface; outer group edge shadow only if needed.

State content centered in visible scroll viewport using container-type inline-size,
sticky left0/width100cqw/box-sizing border-box. Avoid table fill-height expanding th;
state viewport wrapper owns space, not row/header height hacks. Mobile cards remain
separate. Shared skeleton paint/radius/pulse/reduced motion; feature shape widths and
five-row lifecycle remain. Footer muted, border top, padding12/16, tabular summary,
responsive wrap; Customer converges Pager emphasis/grouped/default press/non-icon
numbers/14px navigation icons. Models/defaults/choices remain feature-owned.

## 8. Alternatives and rationale

Reject q removal globally (wrong UNKNOWN), second stats cache (duplicate authority),
new TabBar/segmented variant (existing manual contract), generic DataTable/form/global
state (not needed), Panel-as-empty (wrong heading/section semantics), feature-specific
copy of shared visuals and observer by default. Measured Customer width justifies one
local observer, no scroll listener/frame state. Shared table CSS owns stable neutral
paint; field geometry/action variants and lifecycle remain separate. No palette,
breakpoint or column-size change to force test success. Shared consumer regression
must be resolved with scoped shared opt-in rather than Carrier redesign if necessary.

## 9. Domain invariants, security, concurrency and compatibility

Presentation-only, no new business domain or Aggregate/VO/commands/ports/persistence.
Owner/session/API isolation, exact transport/numeric data, full-query rows, request
count, AbortController/generation fences,300ms debounce/history/page recovery remain.
Customer stats q/phone scope, Power synchronous guards/reconciliation, native links,
permissions and all real writes remain unchanged. UI has no lucide dependency: icons
are ReactNode. No new dependencies, API/schema/SDK or environment drift, authorization
bypass/live call/backup/restore/reset. Test-only GET adapters supply explicit synthetic
records; genuine auth/empty-read/runtime tests remain separate and mandatory.

## 10. Test-first and verification strategy

Meaningful RED before implementation for each behavior group: hook badge retention
with scoped-stat assertions kept; actual Customer render line/manual contract;
shared badge sizes from real computed baseline; measured title/table/sticky/state
viewport failures. Missing imports/setup/syntax are not RED. Keep historical failures.
After three unresolved attempts stop editing and re-plan; no timeout/assertion weakening.

Scheduler covers stage/page/size, initial, q/clear/rapid/back-to-q, late/abort/latest,
zero, API/epoch/disabled/invalid/401/403/malformed/error/retry and no extra requests.
SSR/native/type tests cover shared slot interfaces/no DOM prop leak/live duplication,
feature mapping/freshness/IDs/callbacks, sticky header/body/skeleton and state priorities.
Real browser uses held Retail response and actual user input for committed q/clear:
five skeletons/no wrong rows/scoped UNKNOWN, stable badges/colors/opacity/icons and
header/footer, changed q counts/zero and request count. Actual Customer manual keyboard
focus versus selection/request, shared paint/computed contracts, active overflow,
all six viewports/short-height/sidebar, both scroll axes positive, normal cell movement,
hover/pointer/focus/layers/Eye/native code links/Edit/Power, skeleton parity and centered
empty/error at start/middle/max/resize/mobile. Fix072 P3 vertical false-PASS by asserting
real overflow and scrollTop>0 on sufficiently populated data, not relaxing tolerances.
Preserve existing mutation/auth/error/read-race and four-Pager/Carrier regressions.

Pinned frozen install; UI/Web tests/types; format/lint/test:lint/docs/preflight/contracts;
root quality; existing three webpack fixtures and actual Chromium/protected production;
canonical Docker when available, otherwise explicit NOT RUN and full hosted Foundation.
Independent read-only source review and fix scoped findings, commit/push/new exact-title
PR/five metadata lines, final HEAD/base/actual checkout/run/job/attempt/native results.
No merge; task remains active for later closure. Generated media/manifests/logs stay
ignored/artifacts; Git keeps compact text/necessary measured metadata only.

## 11. Environment and resource ownership

Use existing pinned host tooling and task-owned /dev/shm for output/profiles/cache.
Original ignored .next is relocated by rename only and restored before staging;
this is generated-cache path management, no copy/archive of owner assets. No prune,
owner volume/container/config modification or new backup work. Synthetic loopback
inspection is presentation evidence, never genuine auth/live acceptance. Foundation
must still pass exact source. Existing CI optimization/routing/gates are unchanged.

## 12. Plan readiness and issues

Plan-first gate complete after formatting and raw SHA binding to active task/PR.
Owner approval is not required; none fabricated. No unresolved product PLAN ISSUE.
Local Docker image/disk constraints are verification limitations, not permission gates.
Execution/CI logs belong to mutable task/evidence/PR, never these frozen bytes.
