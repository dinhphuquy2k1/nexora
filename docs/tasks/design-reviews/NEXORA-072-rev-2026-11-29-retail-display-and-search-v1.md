# NEXORA-072 — Retail display, SearchInput and sticky columns v1

## 1. Identity and scope

Task ID: NEXORA-072
Classification: SIGNIFICANT
Documentation Impact: REQUIRED
Plan revision: rev-2026-11-29-retail-display-and-search-v1
Reviewed baseline: 6dbe5364b3ceee967c4701801c2464fcf1c28655
Branch: fix/retail-display-and-search-controls

Presentation-only owner F01–F10. Integer Retail list/mobile display truncates toward
zero without floating point; existing exact detail stays unchanged. Shared native
SearchInput serves Retail main, Column Picker and Customer. Optional index and
required tracking form sticky group with row-hover opaque backgrounds. Extend
existing Node/CDP/production-route acceptance, document and verify full CI.
No new business Aggregate/VO/domain service: no business-domain expansion.

## 2. Read-only inventory and baseline

AGENTS/AI router, project/task/implementation policies, ADR009, both repository
skills and design template govern this work. Current064 v2/v3 owns36/40/48 sizing,
14/16px control typography and16/18/20 icons; historical031/052 records remain
immutable. Existing070 CI topology/advisory/gate and071 remediation remain unchanged.
Inspect design-system/frontend/reusable-components/API-contract/Shipments/testing,
active tasks and031/052/064/070 completed snapshots/evidence. No open PR at start;
072/073 IDs unused. Closure071 follows1.7 and preserves pending live gates in073.

Searches cover formatWeight/formatMoney/toRetailRow, search CSS/classes, control
props/ref, sticky/header/body/skeleton renders, all three consumers and existing
browser helper imports/callers. Existing parts()/grouped() parse lexical decimals;
row fee summary SINGLE/MULTIPLE/NONE and typed freight unit preserve provider data.
Current list map(toRetailRow) and default exact drawer share the same projection.
Controls TextInput spreads native ref/events; Button has pressEffect=none. UI has
React peer only. Current feature search padding and shared input have equal selector
specificity; no justified reason to add icon dependency or a new form/table framework.

Baseline actual Next production build ran with pinned host tooling and a loopback
synthetic API, not live Uniship or a security-acceptance substitute. Direct and client
navigation currently measure Retail/Customer9px and picker5px clearance including1px
border (not an observed normal-load overlap). Source-order perturbation must use
actual compiled shared CSS to expose fragility; do not call setup errors UI RED.
Default overflow viewports1440/1280/1024/768 measure index40px/static and tracking
left0 after scrollLeft200. Preset/sidebar states remain to be checked before choosing
an observer. Existing CDP setup selector assumptions required diagnosis/replan;
normal cells lack data-column and notice rows must not be mistaken for data rows.

## 3. Reuse audit

| Field                    | Numeric presentation                                        | Shared search                                                         | Sticky feature layout                                                        | Verification                                                                                      |
| ------------------------ | ----------------------------------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Component                | format.ts/row.ts/list/detail                                | UI SearchInput                                                        | RetailPackageTable/CSS                                                       | Existing native/CDP suites                                                                        |
| Existing implementations | parts/grouped, fee, typed freight, exact detail             | Controls TextInput/Button/ControlSize/TextInputProps, Controls CSS    | columns registry, colgroup/fixed table, header/skeleton/data                 | render-component, control-sizes, Retail model, retail/picker/pager/customer/browser-login helpers |
| Domain owner             | TierC Retail presentation                                   | TierA UI; feature owns labels/query                                   | TierC Retail                                                                 | Test infrastructure; canonical production runtime smoke                                           |
| Reuse alternatives       | Extend lexical mode vs Number/new parser                    | Composition/icon slot vs dependency/own input                         | Local class/CSS variable vs generic DataTable                                | Extend current CDP vs new browser framework                                                       |
| Selected approach        | exact(default)/integer, explicit list/detail contexts       | Controlled native value, ReactNode slots, inherited native ref/events | One helper and one offset property; preserve registry                        | Meaningful RED, independent numeric oracle, actual DOM geometry/pointer/protected routes          |
| Rationale                | Preserve precision/null/currency                            | Cascade-safe spacing with existing states                             | Correct visibility/layering without business state                           | Avoid self-oracle and fixture-only CSS certainty                                                  |
| Risks                    | Negative zero, unsafe strings, callback index, dash/unit    | Native/custom clear, slot sizing, focus/state/padding order           | Expanded table width, hidden mobile table, notice/skeleton, overlap          | Selectors, real navigation/style order, cleanup/privacy                                           |
| Verification             | lexical + immutable DTO rows; fractional list/detail/mobile | native SSR/props/ref/events + sizes, browser bounds/overrides         | presets/visibility, scroll matrix, header/body/skeleton/hover/layers/actions | Existing discovery, UI/Web types/tests, quality and exact-source Foundation                       |

## 4. Selected interfaces

NumericDisplayMode = exact | integer. formatWeight(value, mode=exact),
formatMoney(value,currency,mode=exact), toRetailRow(summary,mode=exact). Reuse parser
and grouping; never Number/parseInt/parseFloat/Math for production decimal strings.
Integer uses lexical integer and suppresses negative zero, retaining currency/grouping.
Thread mode through all fees/declared/total/weight/typed freight; dash has no unit.
List wraps map callback with integer; drawer passes exact; fee/item/balance detail
formatters keep exact. No DTO mutation, data recomputation or API/query changes.

SearchInputProps omit native value/defaultValue and add controlled string value,
leadingIcon ReactNode, density standard|compact, wrapperClassName and optional
clearAction {label,icon,onClick}. Reuse TextInputProps including ref, native handlers,
size and native type (search default; Customer explicitly text). No internal query
state, debounce, API, labels or domain logic. Consume custom props before DOM spread.
Custom clear only for configured/nonempty/enabled/writable values, type button;
reserve trailing space when configured, suppress only that input's native cancel.
Use existing Button ghost/icon and pressEffect=none to avoid centering conflict.

## 5. CSS and consumer contracts

Search wrapper and actual input both reuse .size[data-size] mapping; no new size map.
Leading inset from control padding (compact space2), gap space2/space1, slot and SVG
from private control icon. Scoped parent>input selector outranks plain input independent
of source order, without important. Preserve native TextInput state precedence.
Picker muted normal background uses scoped existing public control-bg token; shared
focus/invalid/readonly/disabled behavior remains owned by Controls. Feature keeps
width/flex/responsive/panel geometry; remove only proven unused accessory CSS.
Retail retains native cancel,200 limit, query debounce/Enter/blur/history/dedup.
Picker keeps refs, focus/open/clear return/presets. Customer keeps id/name/label,
type text and existing clear callback. Auth fields unaffected.

## 6. Sticky layout decision and alternatives

One feature helper maps index/tracking to sticky classes for header/skeleton/body,
composed with existing alignment/index/meta classes. No sticky colspan cells.
Index remains optional, tracking required; widths/order/presets unchanged.
One table --\_retail-tracking-offset is zero without index. Prefer configured width
only after actual browser proves configured=rendered in all relevant horizontal-
overflow states (including presets/sidebar/viewports); no-overflow expansion must
retain correct natural cell geometry. If proof fails, measure actual header width
in layout effect/ref and minimal ResizeObserver, ignore hidden zero measurements,
remeasure visibility, disconnect on cleanup; no scroll listener or per-scroll state.
Both conditional paths are scoped here; record measured decision before implementation.
Do not change table width100%, min-width sum, colgroup or layout to force a test.

Body row owns surface variable, hover sets subtle; both sticky cells use opaque
variable. Header uses primary background independently. Bodyz2/headerz3/intersectionz4,
existing outer tracking shadow only, no index inner shadow or header shadow. Preserve
skeleton/stale/error/empty/notice/pagination/copy/detail behavior and reduced-motion
policy. Validate actual elementFromPoint stacking and real CDP hover; no z-index hack.

## 7. Verification-first / test-first sequence

1. Baseline read-only compiled fixture/production observations; record normal and
   deliberately reordered actual shared stylesheet separately. Probe setup failures
   remain failures, not meaningful RED. Preserve original source and generated cache.
2. Before production edits add numeric rows/unsafe/null/currency/sign/mode tests,
   native SearchInput contract/type tests, shared CSS specificity/token/consumer tests,
   browser numeric/list-detail and sticky/search/hover regressions. RED must be wrong
   measured behavior/assertion, not missing import/syntax/setup.
3. Implement numeric; targeted GREEN. Implement SearchInput/migrations/dead CSS;
   targeted GREEN. Implement local sticky/hover based on measured width; GREEN.
4. Extend existing pager/retail/picker/customer production browser helpers; native
   pointer, same tolerances, finite transitions/readiness, exact token restoration.
   Cover direct/client navigation and actual protected production Web, not just fixtures.
5. Canonical docs: design-system visual contract, reusable-components API/consumers,
   frontend Retail modes/sticky policy, testing harness ownership. New list policy
   supersedes only052 list numeric precision; exact detail unchanged.
6. Frozen install, UI/Web tests/types, relevant standalone static/contracts/quality,
   fixtures/CDP and canonical Docker where available; final full hosted Foundation
   and Preflight (Sync only if triggered), independent read-only review. No blind
   rerun; after3 unresolved attempts stop and re-plan. No test weakening.

## 8. Environment, safety and delivery

Cloud root has about58MiB free; Chromium and installed pinned toolchain exist. Use
owned4.9GiB /dev/shm for generated bundles/Chrome profiles/temporary Next output.
Preserve original ignored .next by rename only, no copied backup, and restore its
path before final verification/staging. No owner asset deletion, Docker prune or
volume reset. Local production CSS inspection uses controlled synthetic API/session;
real authentication/API/security acceptance comes from unchanged canonical hosted
runtime/browser smoke with the extended assertions. Report any unavailable local
Docker execution explicitly; hosted PASS is required, not inferred from source.

No API/SDK/DB/Shipment/Uniship/Sync/auth/ENV/dependency/token-default/CI-routing change,
new framework, rounding, invented currency/unit, new feature capability or live call.
No owner runtime mutation, backup/restore/export/clone, stress/warm campaign or merge.
Record compact text RED/GREEN/source/CI receipts, keep media/logs ignored/artifacts.
Final source/merge/run/job/attempt receipts go in PR description without receipt-only
commit loop. Current task remains active VERIFICATION PENDING until later closure.
