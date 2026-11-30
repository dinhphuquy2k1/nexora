# NEXORA-074 — List loading and manual refresh v2

## 1. Task metadata and classification

Task ID: NEXORA-074
Classification: SIGNIFICANT
Plan revision: rev-2026-11-30-list-refresh-v2
Reviewed baseline: e7c26ce1059db78f27e27cf07e89704c09a393e8
Documentation Impact: REQUIRED

PR73, existing branch refactor/shared-list-ui-standardization; main7c2f3bc. Owner
adds material loading/URL behavior, superseding visible-row retention only for
manual toolbar refresh. Immutable v1 and all historical FAIL/evidence remain.

## 2. Requirements and boundaries

Manual refresh hides accepted rows/confirmed empty behind existing five skeletons,
spins only refresh icon, preserves internal snapshots, authority/security/request
counts and stops on matching settlement/cancellation. Initial/query/background reads
keep existing policies. Customer route uses authenticated owner-keyed initialSearch,
neutral browser URL subscription and persistent feature layout, not useSearchParams
Suspense text. Remove only unrequested stage-empty All CTA. No other visual changes,
TabBar/Pager/SearchInput/columns/density/Drawer/auth/API/SDK/schema/dependencies/CI.
R02/R03 and original074 F01–F20 stay covered. New loading F IDs are this owner delta,
not a rewrite of original historical requirements.

## 3. Governance and canonical owners

Follow AGENTS, AI reading route, ADR009 and local pre/code-review skills. Design-system
owns loading visuals; frontend owns feature request/URL behavior; reusable-components
owns new technical interfaces; testing owns assertions. Task/PR own mutable receipts.
No new governance policy/ADR.074 stays active;073 PLANNED, no live operations/merge.
Runtime authorization is separate workstream, task/branch from main, not this PR.

## 4. Inventory and actual baseline

Customer handleReload already synchronously locks and tracks requestId/settledId;
read-state retains compatible data and denied fences. Customer uses useSearchParams,
raw history writes and feature popstate refresh. CustomerTable renders five native
skeleton rows, including horizontal native table on mobile; no Customer card layout
exists to preserve. Retail useShipmentRead has revision/generation/AbortController,
ready/error and same-key snapshot retention; toolbar/retry currently share wrapper
that refreshes list and increments detailRevision. Retail table has five desktop
rows and five mobile cards. Retail query already uses useSyncExternalStore/custom
history notification. Existing Customer spin has no other consumer. No existing
RefreshButton, neutral skeleton-decision or location-search hook found by symbol search.

## 5. Mandatory reuse audit matrix

| Component         | Existing implementations                                            | Domain owner                             | Reuse alternatives                                                 | Selected approach                                                                                                                    | Rationale                                                            | Risks                                                                   | Verification                                                                               |
| ----------------- | ------------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Refresh control   | CustomerFilters Button/RefreshCw/spin; Retail toolbar Button        | Tier B Web list                          | Duplicate feature CSS, neutral icon slot Tier A, Web RefreshButton | One Tier B RefreshButton wrapping existing Button, lucide16 and Vietnamese label                                                     | Same geometry/dependency ownership, no new foundation                | Disabled guards/reduced motion/manual-only animation                    | SSR/current CSS/native browser measurements and duplicate clicks                           |
| Skeleton decision | CustomerTable loading/noRows; RetailPackageTable desktop/cards      | Tier B list                              | Duplicate expression or generic request hook                       | Pure shouldShowListSkeleton({loading,manualRefreshing,hasRows})                                                                      | Share presentation only; retain shapes/state authority               | Ready-before-loading, stale error/empty                                 | Boolean matrix, retained snapshots, actual held GET desktop/mobile                         |
| Customer cycle    | manualReloadId/ref lock; CustomerReadLane/settlement                | Feature Customer                         | New boolean or existing ID                                         | Keep ID/lock; clear superseded manual intent on navigation, pass presentation prop                                                   | Preserve mutation/reconciliation and request fences                  | Draft commit/history ordering                                           | Scheduler/source plus actual protected pending/manual/error/navigation browser             |
| Retail cycle      | useShipmentRead revision/generation; page correction/detailRevision | Feature Retail                           | Copy Customer lane, timer, expose minimal revision                 | Refresh returns monotonic revision; state tags accepted revision; page owns manual query/API/epoch intent and lock                   | Old ready cannot settle new intent; corrected-page reads share cycle | Fast/batched results, abort/API/session switch, page correction flicker | Hook harness before/after effects, page fixture held/error/denied/correction/detail counts |
| URL subscription  | useRetailQuery subscribe and history writes; Customer raw writes    | Neutral Web navigation + feature parsers | Feature duplication, monkey patch, neutral snapshot/notification   | useLocationSearch(initialSearch), notifyLocationSearchChanged; native pop notification queued after synchronous feature cancellation | Reuse subscribe/cleanup and exact raw URL, no query business         | Changed-key versus same-key pop reread, hydration/repeats               | Actual parser/listener and protected hydration/Back/Forward request counters               |
| Stage CTA         | retailListState action all and list branch                          | Retail presentation                      | Replace CTA or remove                                              | Remove action/branch only, preserve stage/title/icon/description                                                                     | Owner explicit correction; no navigation invention                   | Empty fixtures/copy or safety Retry reset removal                       | Unit action undefined and actual selected-stage no CTA                                     |

## 6. Public interfaces and selected design

RefreshButtonProps {refreshing:boolean,disabled?:boolean,onClick:()=>void,
ariaLabel?:string,className?:string}; secondary native Button, type button, existing
names, disabled||refreshing, aria-busy, icon16/spin1s/reduced motion. No width/text/
control CSS change. list-loading helper returns manualRefreshing||(loading&&!hasRows).
Both table components gain optional manualRefreshing=false; busy includes intent
before generic loading render, same skeleton policy across existing responsive views.

useLocationSearch(initialSearch:string):string owns raw snapshot and listeners only;
notifyLocationSearchChanged() follows each successful feature history write once.
Native popstate notifies in a microtask after feature cancellation handlers. Customer
pop handler cancels draft/intent immediately, invalidates changed-key reads without
refresh revision; same-key pop invokes refresh once. Domain parsers/serializers remain
feature-owned. No monkey patch/global URL store. Server serialization appends repeated
values and retains session guard/owner mount; no server list GET.

Retail generic hook adds revision tag to read state/visible pending state and returns
revision from refresh; no second request lane/cache. Manual cycle binds query/API/epoch
and returned revision. Query/API/session/idle invalidation cancels. Accepted success
settles unless an existing correction is needed; correction updates expected query
before replace, keeping manual presentation through corrected-page settlement.
Errors settle and reveal existing compatible data; denied never reveals old data.
Retry wrappers stay nonmanual; list/detail refresh increment preserved exactly once.
Customer keeps existing ID policy and background mutation refresh distinct.

## 7. Visual contract and intentional deltas

Only: existing skeletons during manual refresh, refresh icon rotation, removal of
Customer text-only fallback, removal of stage-empty All CTA. Headers/colgroup/sticky,
TabBar/badges/search/toolbar/deck/pagination/buttons/drawers/sizes/spacing/colors/fonts
stay unchanged. Customer mobile retains native table, Retail retains existing cards;
do not invent Customer mobile card redesign. Keep five shapes and reduced motion.

## 8. Alternatives and rationale

Reject clearing data, boolean-only unbound manual flag, timers, copying Customer lane,
unifying domain query/reconciliation, history monkey-patch, a generic list/request
framework or a new CTA. Reuse minimal technical policy and existing request identity.
Microtask native URL notification gives synchronous cancellation a defined boundary;
no API request follows mere layout/history notification. Same-key pop reread retained.

## 9. Domain invariants, security, concurrency and compatibility

No Domain/aggregate/write/port/transaction changes. Keep CustomerPowerFlight,
writeUnresolvedScope/mutation-policy/drawer/recovery and server authentication. Keep
API/session/owner/query fences, no stale response revival, exact numeric formatting,
UNKNOWN scoped stats versus badgeStats and zero/unavailable distinction. Preserve
page/query/size/history on toolbar refresh, existing corrected-page authority, native
links and all safety Retry/Reset. New optional table prop preserves standalone callers;
CustomerListPage initialSearch required so fixtures must provide explicit snapshot.

## 10. Test-first and verification strategy

RED actual existing tables with rows+manual intent, shared behavior/policy, route
fallback and stage action; no setup/import error claimed product RED. Extend existing
hook scheduler with ready-before-effect revision/fast/late/error/denied/API/session,
and actual page correction cycle. Browser: held populated/empty responses, five rows/
Retail cards, icon-only animation/disabled/busy, counts unchanged, errors/retry,
page5→4/1/empty counts/history and detail revision. Protected Customer first pending
paint via real authenticated compiled route: direct/query/client nav/hard reload,
invalid/repeated params, Back/Forward and same-key reread/draft supersession; no text
fallback in intermediate DOM. Existing writes/background reconciliation unchanged.
Keep R02/R03/four Pager consumers, viewport/token/sticky checks. Pinned quality,
independent UI review, metadata/CI exact-source receipts in PR, no receipt-only commit.

## 11. Environment and resource ownership

Node24.19.0/pnpm10.34.6; original environment default24.22 is not pinned execution.
Chromium available; root43MiB, SHM3.9GiB, CPU3/memory~8GiB available. Only postgres
Docker image, no tools image. Local canonical Docker reproduction requires resources;
no owner deletion/prune/reset/backup. Existing authorized Foundation can provide
isolated diagnostics/runtime evidence on separately planned branch; no new workflow
or routing change. Generated output/profiles in ignored SHM; preserve original .next
with rename-only relocation/restoration if build needs it.

## 12. Plan readiness and issues

UI design ready before code/tests. Runtime root cause remains an open PLAN ISSUE;
no causal fix selected by this snapshot. Separate authorized runtime branch from main
uses unused task ID, own plan/snapshot/diagnostics and causal revision when proven.
Only owner merges hotfix; then merge main into PR73 preserving history and verify
fresh final-source Foundation. No extra owner approval required to implement this
recorded UI plan. Report blocked/unexecuted acceptance honestly, preserve history.
