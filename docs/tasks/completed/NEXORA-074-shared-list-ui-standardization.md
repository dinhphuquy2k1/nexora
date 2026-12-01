# NEXORA-074 — Customer and Retail list UI standardization

Status: COMPLETED
Capability: IMPLEMENTED
Verification: VERIFIED

## Scope

Owner F01–F20: badge-only search retention, Customer shared line tabs/manual
activation, shared badges/command deck/toolbar/footer/table/skeleton/empty visuals,
Customer sticky detail/code and viewport-aware states. No backend/API/SDK/database,
domain/auth/ENV/dependency/CI-routing/live operation or072 numeric/search rework.

## Design Review & Reuse Decision

Task ID: NEXORA-074
Classification: SIGNIFICANT
Plan revision: rev-2026-11-30-list-refresh-v2
Reviewed baseline: 7c2f3bc05e0754ea5ae067246b8892163ecca45d
Design Snapshot: docs/tasks/design-reviews/NEXORA-074-rev-2026-11-30-list-refresh-v2.md
Design SHA-256: e32a840709fb3fe686b3b504efdcba1b34a0c80a60ebd5623041ddb33dcc8575

Twelve-section pre-code review and complete per-component reuse matrix are frozen
above (Prettier before raw SHA). No implementation/test edits before this checkpoint.
No owner approval gate. User request supplies the intentional visual/keyboard deltas.

| Field                    | Selected design                                                                                                          |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Component                | Retail stats view, Customer tabs, shared list/empty presentation                                                         |
| Existing implementations | useShipmentRead, CustomerStatsBar, ui TabBar/badge/Pager/SearchInput, both native tables and CDP helpers                 |
| Domain owner             | Tier A neutral UI, Tier B Web list composition, Tier C feature state/data                                                |
| Reuse alternatives       | Existing primitives/neutral extraction versus duplicate UI or generic framework                                          |
| Selected approach        | One statistics snapshot/two views; shared native composition and local measured Customer sticky offset                   |
| Rationale                | Scoped correctness, stable visual contract and unchanged business authority                                              |
| Risks                    | q revival, session/API fences, CSS cascade, actual column width, live regions, false scroll PASS                         |
| Verification             | Scheduler/SSR/type RED→GREEN, actual compiled protected/fixture browser, quality, independent review and exact-source CI |

## Domain Invariants and Tactical DDD boundaries

Presentation task only, no new Aggregate, Value Object, domain service, command,
repository, transaction or persistence port. Retain owner/session/API isolation,
full-query rows, scoped UNKNOWN, exact decimals,300ms debounce/history, Customer
q/phone stats scope and all mutation/security/reconciliation/native-link invariants.
No provider/auth/config/backup/reset actions.073 remains PLANNED and unexecuted.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

Badge-only retention, Customer line/manual tabs, list/table/empty/footer/skeleton
visual contract and corresponding verification. Only the affected historical visual
contracts are superseded; immutable snapshots/evidence remain unchanged.

### Canonical owners

Design-system owns visual contract; reusable-components owns APIs/consumers;
frontend owns data/feature boundaries; testing owns executed harness methodology.
No backend API-contract documentation changes.

### Documentation verification

Pinned format/docs/preflight and source-bound hosted governance; update canonical
owners in same PR. Keep generated captures/manifests/logs outside tracked task trees.

## Evidence

| Claim                                         | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Date       | Result |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Baseline/identity and merge closure inspected | Clean tree, fetched main7c2f3bc; no open PR or074 reference; branch created from verified main. PR72 merged, sourceab9abbc tree-equal to main, CI46283003268/46283003295 success; closure first commitda72a92. This is planning evidence only                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | 2026-11-30 | PASS   |
| Production baseline measured                  | Actual prior production build sourceab9abbc tree-identical to main; task-owned synthetic loopback API/CDP, /tmp/nexora074-baseline.json. Customer detail80.234375 vs configured80, viewport1150/table1312/scroll168/maxY361; title/toolbar8, table6. Retail title14/toolbar8/heading11; empty center1035 vs viewport840 at scroll200                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | 2026-11-30 | PASS   |
| PR #73 merged and closed in NEXORA-073        | PR #73 (`https://github.com/dinhphuquy2k1/nexora/pull/73`, reviewed source `798694c6a49769e35e74a45f03d82a8d237db5b6`, tested synthetic merge `143c2c95d12fdbb236419fd82c5bfb675ad5e0a3`, parents `ba2e8679119d18c0c198a4101be089b598320b98` and `798694c6a49769e35e74a45f03d82a8d237db5b6`) merged to `main` at `ae006dfbe559de1a6d6c11b0b7e087a71d310607` (2026-12-01). Hosted CI: Foundation `46594587168` (`Fast Static 142460438389`, `Development Quality 142460438141`, `Release Operations 142460438527`, `Foundation Gate 142466602059`), Preflight `46594587228` PASS. Owner-accepted independent read-only integration review (0 P1/P2; 1 advisory P3 on PR description historical checkpoints). Chromium startup timeout did not recur on final source (historical attribution remains unconfirmed). Unexecuted `NEXORA-073` remains separate. | 2026-12-01 | PASS   |

## Recorded plan

1. Closure072 is first commit; preserve073 and historical outcomes/snapshots.
2. Freeze this review/baseline/decisions before code/tests; meaningful RED by group.
3. Retail one snapshot: nullable scope plus epoch/API, separate badgeStats view.
4. Customer adapter to actual shared line/manual TabBar; shared badge geometry.
5. Shared Tier B deck/toolbar/footer and neutral table/skeleton CSS; migrate lists,
   preserve Customer detail/drawer class consumers and feature data/controllers.
6. Local measured sticky helper/ref/ResizeObserver justified by observed80.234375;
   no per-scroll state/listener. Shared EmptyState, feature classification/cqw.
7. Canonical Pager presentation only, unchanged models/choices/defaults.
8. Extend real held-query, cross-feature, scroll/state/action/consumer browser tests;
   keep old assertions and strengthen072 vertical scroll weakness.
9. Canonical docs/checks/review, commit/push/create exact-title PR, final-source CI,
   PR metadata receipts. No merge or self-closure.

## Acceptance / F01–F20

- [x] F01–F02 Retail badge retention without scoped-stat/row/query regression.
- [x] F03–F04 Customer shared line tabs and manual keyboard/IDs/freshness.
- [x] F05 Shared badge minimum/large expansion and Carrier compatibility.
- [x] F06–F09 Deck/toolbar/action standardization and safe CSS cleanup.
- [x] F10–F12 Shared table type/density/opaque hover and unchanged widths.
- [x] F13 Customer measured sticky detail/code, header/body/skeleton/layers/actions.
- [x] F14–F16 Neutral EmptyState, correct feature classification and viewport center.
- [x] F17 Canonical Pager/footer, same models/defaults/authority.
- [x] F18 Five skeletons/responsive/reduced motion and shared paint.
- [x] F19 Meaningful RED/GREEN, real scroll/keyboard/held-search/cross-feature checks.
- [x] F20 Canonical docs, independent read-only review and final-source mandatory CI.

## Environment and limitations

Pinned Node24.19.0/pnpm10.34.6; Chromium present. Root46MiB, task-owned /dev/shm
output/profiles/cache. Generated .next relocated by rename only, restored before
staging; no owner asset copy/delete. Local canonical Docker NOT RUN initially
(tooling images absent/disk constrained); hosted Foundation remains mandatory.
Synthetic loopback rendering is presentation evidence, not genuine auth/live proof.

## Carrier compatibility decision within frozen plan

Before the conditional badge compatibility correction, actual baseline Carrier
production tabs measured badge22px each and tab-list width698.671875px (synthetic
safe error/uncounted state). Global three-digit reservation would expand all four
badges. Select the plan's shared opt-in alternative: TabCountBadge reserveDigits?:3,
consumed only by Customer/Retail; shared CSS owns the three-digit minimum and600
weight, old Carrier default width/selected weight preserved. No loading/style-switcher
variant. Verify actual candidate Carrier geometry before claiming compatibility.

### Fixed identity-cell layout exception

Retail index stays40px with the existing36px native icon action. Preserve its existing
4px inline cell gutter as a local dense identity layout exception; converge its block
padding to8px. Applying12px inline gutters would not fit the fixed action/column.
No width/control-size change. All ordinary Customer/Retail body cells follow8/12;
Customer detail link remains26px. Verify actual index action bounds and sticky group
adjacency in browser; document this scoped exception in canonical design-system.

## Browser verification corrections retained

First full Retail run failed the new badge color comparison because its reference
was captured during the preceding tab transition (for example rgb187,69,22 versus
settled194,65,12); count text was retained correctly. Checker now awaits actual finite
TabBar animations before sampling, with no sleep/timeout/tolerance relaxation. Next
run passed held q/clear across all six sizes, then exposed an obsolete tabBarWrapper
selector; migrate it to shared structural metadata, preserving style assertions.
Third run exposed a real task regression: removing feature toolbar positioning made
mobile static popover anchors resolve against a wider ancestor. Restore the containing
block in the shared Toolbar; no breakpoint/panel/default-control changes. Existing
unchanged picker bounds assertion is the regression oracle. These failures remain
FAIL history, distinct from planned baseline RED and never reported as product PASS.

### Pagination boundary RED and scoped correction

Added test-only listTotal=1000000000 for Customer/Retail while Carrier/history keep
their normal fixture totals. Actual Pager Chromium RED: navigation escaped the
mobile footer at390/375 (normal16-capture acceptance already PASS). Shared footer
now constrains/wraps its own nav at the existing600 breakpoint; Pager algorithms,
props and other consumers remain unchanged. This is bounded presentation layout,
not a new pagination model. Keep the failed command/log and verify GREEN after
rebuilding actual fixtures. Fourth full Retail run passed picker/positive vertical
scroll, held search and dialog, then stopped on the deliberately superseded old
empty message assertion; update copy oracle, retaining authoritative-empty checks.

## Implementation and local verification checkpoint

F01–F18 implemented; F19 local scheduler/SSR/Chromium executed; F20 canonical
owners updated and independent review complete, final-source hosted CI pending.
See [compact evidence](../evidence/NEXORA-074/README.md) for executed results and
limits. No claim of live acceptance or merge readiness before mandatory CI.

Independent read-only delivery review reported no concrete P1/P2/P3 findings after
final follow-up. Its initial observer-test gap was addressed by executing the actual
CustomerTable layout effect with a fake ResizeObserver: positive initial measurement,
resize, zero ignored, disconnect and observer unavailable. Reviewer did not execute CI.

Additional checker correction: initial Customer skeleton may render before the CDP
requestPaused event arrives. Wait for the held request explicitly before releasing it;
the old immediate assertion failed, and the strengthened browser run then passed.
This does not change application waits or request behavior. Genuine mutation/auth
coverage remains in the canonical Customer browser workflow; local isolated GET-only
presentation is explicitly synthetic.

Final local root quality PASS (421 Web/43 UI/335 script tests plus all workspace
suites, types, contracts and builds). Frozen offline install PASS. Original ignored
.next restored and owned services stopped before staging. Final-source hosted
Preflight/Foundation and genuine canonical browser acceptance remain pending.

First hosted release browser attempt failed a pre-existing End autoactivation oracle
affected by the owner-required manual-tab behavior. Corrected End/Home focus-only
checks and Enter/Space activation; fixed test suite4/lint/docs/preflight PASS.
First attempt diagnostics are retained in the evidence README; no green claim for it.

## Review remediation plan — R01/R02/R03 (2026-11-30, before code)

Reviewed source ce741e14ceb2aa46b582b97ef52498c1c2b601aa; current main unchanged
7c2f3bc05e0754ea5ae067246b8892163ecca45d; PR73 OPEN, clean tree, no other open
hotfix PR. Snapshot v1 raw digest verified unchanged. This is bounded implementation
remediation of the existing SIGNIFICANT plan, not a public/material design revision.
No new props, styles, dependencies, domain/API/schema or runtime implementation.

| Component            | Existing implementation                                                                                                                               | Domain owner                       | Reuse alternatives                                                                               | Selected approach                                                                                                                                | Rationale                                                                                               | Risks                                                                                       | Verification                                                                                                |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| TabBar overflow      | packages/ui/src/TabBar.tsx observer/scroll logic; CustomerStatsBar, RetailPackageListPage, CarrierConnectionsPage and CarrierDataSyncDrawer consumers | Tier A neutral UI                  | Observe outer/list/track; restore measured controls capacity; reserve controls; overlay controls | Extend the existing single observer to outer/list/track; compare list intrinsic width with outer content capacity, actual track for reachability | Avoid stale content measurements and control-induced hysteresis without changing visual/public contract | Fractional pixels, focus loss when controls disable/unmount, callback teardown, oscillation | Actual compiled fixture Chromium baseline RED then same candidate cases, lifecycle and real consumer checks |
| Large Pager          | scripts/pager-filter-browser-checks.mjs and pager-filter-entry.tsx; existing four consumers/models                                                    | Tier A + harness                   | Extend existing case versus separate launcher                                                    | Extend same large-total case with per-control bounds/clipping/hit targets and real First/Last callback state                                     | Independent total/page-size oracle; preserve pagination authority                                       | False-positive nav-only bounds, legitimate wrapping, nested SVG hit targets                 | Actual390/375 Chromium, all four consumers and final-source Foundation                                      |
| Development recovery | dev-smoke.sh, dev-runtime-environment-probe.mjs, dev-mfa-http-smoke.mjs, existing watchers/Compose                                                    | Separate runtime reliability scope | Read logs/code and disposable reproduction versus speculative readiness patch                    | Read-only investigation here; report correlated facts/limitations and concrete separate-hotfix plan                                              | Owner explicitly excludes runtime implementation from PR73                                              | Secret custody, incomplete historical logs, conflating different failures                   | Historical3 runs, current process/listener/watch ownership and prerequisites; no owner runtime              |

R02: keep2px rounding tolerance; no hardcoded scroll-control capacity. Recover focus
before disabling/removing a focused scroll control, only to a valid existing roving
tab; never steal external focus or change selection/requests. Compare actual outer
content box (excluding padding/border) with actual list border box. No polling or
per-tab observers. Keep existing keyboard/selected scrolling and cleanup.

R03: use existing fixture callbacks and current page/page-size to verify independent
ceil(total/pageSize), full numeric names/text, disabled endpoints, per-control
visible interior hit and real pointer navigation. If baseline passes, record coverage
hardening, not fake RED. Only change production layout on confirmed browser defect.

R01 investigation may be limited locally: only PostgreSQL image present, root44MiB;
no tooling images. Do not delete owner assets or bypass prerequisites. Runtime
implementation requires a separately scoped hotfix authorization/task from main.
Original F01–F20,073 PLANNED, all security/runtime checks and evidence history remain.
Documentation Impact remains REQUIRED: reusable-components and testing own changed
behavior/verification; design-system only if visual contract actually changes.

## Review remediation checkpoint

R02 confirmed separately in actual baseline Chromium: expansion759.3125px against
outer692px left arrows absent; shrink667.875px against outer692px left arrows present
because track604px. Single shared observer now measures outer/list/track, uses outer
content capacity for necessity, actual track for reachability and recovers focused
arrows before commit. Public contract/visual controls/Carrier defaults unchanged.
R03 is coverage hardening: baseline per-control AX/hit/clipping/numeric text and real
Last/First callbacks passed375/390. No production Pager/model change.

See remediation evidence in README and [R01 investigation](../evidence/NEXORA-074/runtime-recovery-investigation.md).
R01 root cause remains unconfirmed; separate-hotfix implementation is not authorized
in this PR. Existing dev smoke has required no-deps safeguards; no retry/sleep/auth
relaxation or runtime implementation. RA01–RA14 pending final verification/review;
RA15 mandatory exact-source Foundation remains open. Keep task active.

Local remediation checkpoint: R02 baseline RED→candidate GREEN, R03 enhanced baseline
and candidate PASS, final full Chromium runner PASS; root quality PASS and independent
read-only final review no P1/P2/P3. RA01–RA06/RA08–RA11 locally verified; final-source
canonical consumer/F01–F20 evidence and mandatory RA15 are pending hosted Foundation.
R01 remains an explicit open PLAN ISSUE with read-only diagnosis and separate-hotfix
plan; no implementation or causal runtime fix claimed. Do not close074 before merge.

## Owner loading/refresh delta — v2 before code

Material behavior revision on reviewed e7c26ce; frozen v2 above formatted before raw
SHA. V1 and historical F01–F20/R02/R03 evidence remain unchanged. Selected interfaces,
8-field reuse matrix and event ordering are in v2. Only skeleton/manual icon, initial
URL/layout and removal of stage All CTA; no layout redesign. Runtime workstream is
now authorized separately from main, not in PR73. New runtime task ID must be unused.

### V2 inspection correction before cleanup

Power icon in CustomerTable also consumes styles.spin; preserve the existing feature
spin/keyframes for Power unchanged. The frozen v2 inventory assertion of no other
spin consumer was incorrect; no duplicate public refresh owner is created. Shared
RefreshButton owns only manual-refresh animation. Initial build also exposed an
import placed before RetailPackageTable's use-client directive; restore directive
first. Neither build/setup error is claimed as product RED.

V2 local implementation/checkpoint: all434 Web tests and root quality PASS; Customer
initial/manual/history/error browser and Retail manual/error/corrected-page/detail
browser PASS; R02/R03/four Pager runner PASS. Independent UI source review no P1/P2/P3.
Keep verification pending for committed review/exact-source CI and separately
authorized runtime hotfix merge dependency; no task closure or merge.

UI v2 probe correction: Foundation46415641497 on93fd98e exposed a task-added
Customer document-start observer setup defect. Helper now enables CDP Page itself
and requires observer installation. Synthetic production browser GREEN with
caller Page.enable removed; see evidence README. Fresh exact-source Foundation
is pending. Independent review of93fd98e had no P1/P2/P3; correction review pending.

## Runtime integration checkpoint

PR #73 incorporates main `ba2e8679119d18c0c198a4101be089b598320b98` through a
merge that preserves UI and runtime source. The only textual conflict was in
Testing. Both UI and runtime verification contracts were retained. The
NEXORA-072 closure already present on both sides has an identical blob.
NEXORA-075 closure is deferred to the first commit of the next eligible task PR.
The existing design v2 governs the integrated scope. Fresh exact-source
Foundation and independent source review govern final acceptance.
