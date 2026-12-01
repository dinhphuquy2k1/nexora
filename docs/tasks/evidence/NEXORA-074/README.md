# NEXORA-074 verification receipts

Baseline main: `7c2f3bc05e0754ea5ae067246b8892163ecca45d`. Branch:
`refactor/shared-list-ui-standardization`. Source and hosted receipts are completed
in the PR description after push. No generated screenshots, manifests or raw logs
are committed. Local paths below identify execution receipts in this workspace.

## RED and GREEN

| Group                             | RED                                                                                                                                                        | GREEN                                                                                                                                                         |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Retail statistics / Customer tabs | New scheduler and adapter assertions failed against baseline (`/tmp/nexora074-state-tabs-red.log`)                                                         | 17 tests passed (`state-tabs-green.log`); q/clear keeps badges only, scoped UNKNOWN invalidated, API/epoch/denied/malformed fences and late responses covered |
| Shared visuals / sticky / empty   | Six measured baseline assertions failed (`/tmp/nexora074-geometry-red.log`): old title/toolbar/table density, monospace badge, static sticky, empty center | Actual production/fixture Chromium passes listed below                                                                                                        |
| Very large pagination             | Browser navigation escaped mobile footer (`/tmp/nexora074-pager-large-red.log`)                                                                            | Scoped list-footer wrapping passed at390/375; other Pager consumers retain defaults                                                                           |
| Observer lifecycle                | Planned probe absent at first review                                                                                                                       | Actual CustomerTable effect probe passes4 tests (`/tmp/nexora074-observer-lifecycle.log`)                                                                     |

Initial full Web migration run had14 failed old visual assertions. Updated assertions
follow actual shared owners and new required semantics; later full Web419/UI43 passed.
Subsequent57-test targeted run passed, including owner-bound private CSS-variable
negative cases. A previous page-size wrapper assertion failed after the wrapper was
removed; replacement checks the real label and direct Select. Historical FAIL logs
are retained rather than relabeled PASS.

## Executed browser coverage

| Execution                                                                | Receipt / result                                                                                                                                                      |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Customer protected production route, GET-only synthetic40-row population | `/tmp/nexora074-customer-browser3.log`, PASS; all six viewports, skeleton/ready, real X/Y scroll, keyboard focus/activation, empty/error/clear/retry and native press |
| Retail actual production plus compiled synthetic fixture                 | `/tmp/nexora074-retail-browser5.log`, PASS; existing dialogs/actions/numeric/copy/read tests plus held q/clear in six viewports and six classified empty states       |
| Four Pager consumers, controls and huge list totals                      | `/tmp/nexora074-pager-final.log`, PASS;16 captures plus Customer/Retail total1,000,000,000 at390/375                                                                  |
| Carrier compatibility                                                    | `/tmp/nexora074-carrier-candidate.log`, same actual baseline geometry: four22px badges, tab-list698.671875px                                                          |

Customer first detail column measured80.234375px, replacing nominal80px offset for
the code column. Header/body/skeleton offsets agree. Positive vertical scroll is
required (observed max544px), and hover verifies elementFromPoint reaches intended
normal/sticky TD at scroll0 and160, then proves leave restoration. Header natural
height35px remains35px for empty states. Empty panel center matches visible viewport
at horizontal start/middle/end, including mobile viewport centers195 and187.5px.
Huge Pager at390: footer352/nav320px; at375: footer337/nav305px, contained.

Rendered captures were produced. Manual visual inspection separately performed on
Customer shared-list sticky screenshot and Retail filtered-empty375 screenshot:
readable tabs/actions, opaque sticky cells and centered neutral empty panel. This is
representative inspection, not a claim that every capture was manually viewed.
Temporary media: `/dev/shm/nexora074/`; never repository evidence payloads.

Failed browser history: Retail reference sampled an active tab transition (fixed by
awaiting actual finite animations); obsolete wrapper selector; real task regression
from missing toolbar positioning (restored shared containing block); obsolete empty
copy expectation. Customer immediate held-request check raced CDP event delivery,
then explicit request synchronization passed. No timeout/tolerance/assertion weakening.

## Commands and limits

Pinned Node24.19.0/pnpm10.34.6 frozen offline install PASS. Plan docs/preflight PASS;
production build3 PASS; full Web419/UI43 PASS; lint/typecheck/docs/preflight PASS at
intermediate checkpoints. Final root quality receipt is pending below. First root
quality stopped at build because invocation lacked API_INTERNAL_URL; log preserved
at `/tmp/nexora074-quality.log`; rerun supplies the synthetic loopback upstream.

Local canonical Docker: NOT RUN (tooling images absent and root disk constrained).
Hosted Foundation remains mandatory for genuine protected Customer CRUD, permission,
security, runtime and complete canonical browser acceptance. No live provider action,
backup, reset, owner asset deletion, dependency or backend change was performed.

Independent read-only final review: no concrete P1/P2/P3 finding; reviewer explicitly
did not execute final-source CI. New shared APIs are neutral ListCommandDeck,
ListToolbar, ListPaginationFooter, EmptyState and badge reserveDigits?:3 opt-in.
Only Customer/Retail reserve digits; Carrier global defaults are unchanged.

## Final local quality

`API_INTERNAL_URL=http://127.0.0.1:49991 pnpm quality`: PASS (exit0), pinned
Node24.19.0/pnpm10.34.6. Includes format, boundaries/ESLint, preflight, docs,
workspace typecheck, test discovery,335 script tests,421 Web tests,43 UI tests,
309 API tests,6 database tests,2 shared tests, contract drift check and builds.
No failed/skipped tests. Receipt: `/tmp/nexora074-quality2.log`.
Turbo warned about archiving the temporary .next symlink outside its directory;
the command passed. Original ignored .next restored before staging, own synthetic
Web/API stopped. Only task-owned temporary output was relocated, with no backup.

## First hosted attempt: retained FAIL

Source361a5fa, baseline7c2f3bc, merge4594854b32af28679cf3df8aac5782e08ad9fa5f.
Preflight46337822571/job141582136640 PASS; Foundation46337822597 attempt1:
fast-static141582137291 PASS, release-operations141582136990 FAIL at local release
browser. Fixed diagnostic: CUSTOMER_admin_CUSTOMER_SEGMENTED_STATUS,
ASSERTION_FAILED, actual ACTIVE versus expected INACTIVE at former checker line1511.
The old checker expected End to activate automatically; owner requires manual line
activation. Corrected to prove End/Home focus only, unchanged URL, then Enter/Space
activation with accepted URL and ready rows. No production change, timeout increase,
assertion removal or unrelated runtime repair. Later missing artifacts follow the
early browser stop and do not represent completed Retail/Carrier acceptance.

Correction verification: `node --test scripts/customer-browser-checks.test.mjs`
PASS4; lint/docs/preflight PASS. A mistyped nonexistent test filename was rejected
before execution; corrected command above is the executed receipt. Independent
read-only reviewer checked the manual-activation correction and remaining Customer
helpers: no new findings. Production source is unchanged by this correction.

## Review remediation — R02/R03,2026-11-30

Reviewed sourcece741e14ceb2aa46b582b97ef52498c1c2b601aa, baseline/main7c2f3bc.
Remediation plan recorded in active task before code/tests. Immutable v1 digest
73f00e821a3a226b31aaa63aa8b485ecf2d7366ae74a3cb5c248f0d66932ca62 unchanged.

| Claim                                   | Evidence                                                                                                                                                                                                                                           | Date       | Result |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| R02 expansion defect reproduced         | Existing compiler + real Chromium runner, baseline shared TabBar: content667.875→759.3125px, outer capacity692px, arrows remain0; /tmp/nexora074-remediation-browser-red.log                                                                       | 2026-11-30 | FAIL   |
| R02 hysteresis independently reproduced | After explicit resize initializes arrows: track604px, content shrinks to667.875px (fits outer692px), arrows remain2; same baseline receipt before production edit                                                                                  | 2026-11-30 | FAIL   |
| R03 enhanced baseline coverage passes   | Same actual compiled fixture at390/375, both feature callbacks go page2→100000000→1→2 with total1e9/pageSize10; every control AX/name/geometry/clipping/text/hit and endpoints pass before product changes                                         | 2026-11-30 | PASS   |
| R02 correction passes                   | Candidate real Chromium:759.3125px expansion yields2 arrows;667.875px shrink yields0 and restores track692px; end reachability, sequence stability, manual keys, arrow disable/removal and external focus pass                                     | 2026-11-30 | PASS   |
| R02 StrictMode/unmount lifecycle passes | Browser instrumentation retains native ResizeObserver:2 created/2 disconnected, outer/list/track observed, zero remaining scroll/resize listeners, zero loop/uncaught errors and zero fetches; bounded frames show no continuing observer delivery | 2026-11-30 | PASS   |
| Default badge compatibility passes      | Default Carrier-style badges22px/min20, selected700/unselected600, no reserveDigits; Customer/Retail opt-in unchanged; actual Carrier/Retail fixtures rebuilt with new shared TabBar                                                               | 2026-11-30 | PASS   |
| Targeted existing suites pass           | Pinned Node24.19.0/pnpm10.34.6; node --test packages/ui/test/tabbar.test.mjs scripts/customer-browser-checks.test.mjs:19 pass/0 fail; existing static CDP syntax guard includes both new helpers                                                   | 2026-11-30 | PASS   |

Before/after use identical actual React fixture, constant item array and actual CSS/
font. No mock geometry, observer replacement, synthetic resize/scroll to wake expansion,
production flag/route or second browser launcher. Instrumentation forwards native
observer callbacks. Existing four Pager consumers/filter/SearchInput coverage remains.
R03 needed no production Pager/layout/model correction. Valid wrapping is accepted.

Initial candidate full runner passed; strengthened follow-up rebuilt actual Retail/
Carrier bundles with the new shared source and passed16 visual captures plus new
behavior assertions. Generated manifests/media/logs remain ignored SHM output, not
Git evidence. Capture and assertion execution do not imply all images manually viewed.

[R01 read-only investigation and separate-hotfix plan](runtime-recovery-investigation.md)
keeps historical main/PR71/PR73 failures distinct. No runtime implementation was
performed and no causal runtime fix is claimed. Final-source mandatory CI remains
pending; final receipts are updated in PR description, never a receipt-only commit.

### Final local remediation verification

Pinned Node24.19.0/pnpm10.34.6, Chromium156.0.8078.79. Frozen offline install PASS.
Final root `API_INTERNAL_URL=http://api:4000 pnpm quality` PASS (exit0):335 script,
421 Web,43 UI,309 API,6 database and2 shared tests; no failures/skips, plus formatting,
boundaries/ESLint, docs/preflight, types/contracts/builds. Receipt:
`/tmp/nexora074-remediation-quality3.log`. Existing runtime/environment unit suites
PASS14 separately; this is not Docker runtime reproduction. Canonical Docker locally
NOT RUN (missing tools image,44MiB root); final-source Foundation remains mandatory.
Original ignored .next restored after a rename-only temporary relocation; no backup.

Preserved verification corrections: first quality FAIL on a helper regex escape;
that escape also suppressed numeric text-range classification. Replaced with [0-9]
and added mandatory numeric branch coverage, then reran baseline/candidate. A new
grouped-wrapper assertion initially rejected normal flex-item blockification from
inline-flex to flex; corrected the oracle while retaining one-button span grouping.
Second quality FAIL because the SHM output symlink target directory did not exist;
created the task-owned target. These are distinct checker/environment failures, not
production RED or timeout/assertion relaxations.

Final baseline `/tmp/nexora074-remediation-browser-baseline-final.log`: R03 PASS at
both widths with50 control observations/20 numeric ranges each, then expected R02
expansion FAIL. Final candidate `/tmp/nexora074-remediation-browser-verified2.log`:
full16-capture runner PASS, all new assertions PASS. Numeric ranges, actual AX,
per-control clipping and document-coordinate non-overlap all execute. Page2→last
100000000→first1→2 is observed through real callbacks independently of rendered targets.
R02 reachability: atEnd left229/right disabled; growth keeps left229 and enables right;
shrink clamps left138/right disabled. Final StrictMode cleanup2/2, listener counts0,
loop/uncaught/fetch counts0; outer/list/track all observed, no continuing deliveries
once stable. Selected/focused tab visibility checked after End.

Final independent read-only remediation review: no P1/P2/P3 findings. Reviewer read
production/harness/docs/evidence but did not run browser/quality or certify hosted CI.
Source bound final CI receipts belong in PR description after push; RA15 is still open.

## Owner loading/refresh v2 checkpoint — before hosted verification

Reviewed e7c26ce1059db78f27e27cf07e89704c09a393e8. New material plan
rev-2026-11-30-list-refresh-v2 formatted before raw digest
e32a840709fb3fe686b3b504efdcba1b34a0c80a60ebd5623041ddb33dcc8575.
V1 remains immutable. No claim that earlier CI verifies this new source.

| Claim                                                | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                 | Date       | Result |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- | ------ |
| Manual loading/route/stage baseline RED              | node --test apps/web/test/list-refresh.test.mjs apps/web/test/retail-list-state.test.mjs; actual existing tables rendered real rows/empty under manual intent, Customer text fallback remained, stage action all remained; /tmp/nexora074-loading-red.log                                                                                                                                                                | 2026-11-30 | FAIL   |
| Manual intent and URL targeted GREEN                 | Actual tables, boolean matrix, RefreshButton SSR/CSS, real location subscription ordering/cleanup and Retail before-effect revision/late/error/snapshot regression; targeted28 PASS /tmp/nexora074-loading-targeted2.log                                                                                                                                                                                                 | 2026-11-30 | PASS   |
| Existing Web regressions GREEN                       | pnpm --filter @nexora/web test:434 PASS/0 fail/skip, /tmp/nexora074-loading-web-test2.log                                                                                                                                                                                                                                                                                                                                | 2026-11-30 | PASS   |
| Customer initial/manual/history/errors browser GREEN | Actual compiled protected route with owned loopback synthetic API/GET payloads; pending direct/query/hard reload/client navigation, invalid/repeated params, first-paint fallback observer, manual populated/empty desktop/mobile, duplicate suppression, draft commit, same/changed-key history, supersession and ordinary/transport/malformed/denied recovery; /tmp/nexora074-loading-customer-browser2.log            | 2026-11-30 | PASS   |
| Retail manual/correction/detail browser GREEN        | Full existing production/fixture runner; four populated/empty desktop/mobile cases, five rows/cards, no visible rows/empty,36px icon-only animation/busy/disabled, reduced motion, unchanged badge text/styles, duplicate suppression; four error kinds and Retry;5→4/1/empty exact2 reads/one replace, observer rejects premature manual settlement, detail404 exact2 reads; /tmp/nexora074-loading-retail-browser2.log | 2026-11-30 | PASS   |

Local loopback execution is presentation evidence, not genuine auth/server acceptance;
fresh canonical hosted Foundation remains required. Generated media/logs remain in
ignored SHM output. No new operational backup, dependency or runtime implementation
in PR73. Customer mobile remains its actual native table; no card redesign invented.

Preserved corrections: first build FAIL from import before use-client (not product
RED); initial test-tree walker did not traverse the new RefreshButton and the actual
layout-effect VM lacked its new plain helper import. Updated actual-owner resolution,
retaining all assertions. New Retail denied Retry selector initially targeted the
hidden alert instead of its existing visible EmptyState button; corrected selector,
then full runner passed. Power icon also uses feature spin: original CSS restored
unchanged, and the v2 inventory mistake is recorded in task, not rewritten snapshot.

Scope audit versus e7c26ce: only manual skeleton/icon, persistent Customer initial
layout/URL subscription and removal of stage All CTA are visual/behavior deltas.
No Table/TabBar/Pager/SearchInput/Drawer/AppShell geometry/style owner changed.
Retry/Reset/recovery/clear actions retain their existing safe handlers; stage All
has no replacement CTA. Customer mutation-policy/PowerFlight/read-state unchanged;
Retail accepted snapshots and badgeStats fences remain. Independent UI source review
reported no P1/P2/P3; reviewer did not run tests or certify future CI. Final committed
review/quality/source receipts remain pending, and runtime075 is a separate workstream.

Final local v2 quality: pinned frozen source, root pnpm quality PASS exit0
(/tmp/nexora074-loading-quality2.log),434 Web/43 UI/335 script/309 API/6 DB/2 shared
tests, types/contracts/builds and static checks. First quality failed missing Node
global declarations in the new subscription test; fixed test bindings, no lint-policy
change. Final four-Pager/R02/R03 compiled browser runner PASS16captures at current
source (/tmp/nexora074-loading-pager-browser.log). Owned Web stopped and original
.next restored; local API is synthetic presentation only. No canonical local Docker
claim. Final hosted receipts remain source-bound in PR description.

### UI v2 canonical probe correction

Source `93fd98ed51a88171a14751f31f01a32f1c0156d9`, Foundation
46415641497 / release-operations job141837505387 failed in the new Customer
loading observer: `TypeError: Cannot read properties of undefined (reading
'fallbackSeen')` (2026-11-30 12:14:01 UTC). The canonical login runner had not
enabled the CDP Page lifecycle. The local runner had enabled it, masking this
helper setup defect. This is a new task-script defect, not runtime causal proof.

Correction: the presentation helper enables Page before registering its document
start observer, and asserts the probe exists rather than treating absence as
false. RED is the hosted failure above. GREEN: pinned Node24.19.0 synthetic
protected production route with caller Page.enable removed,
`/tmp/nexora074-loading-customer-browser4.log` PASS: initial direct/query/reload,
invalid/repeated URL, client navigation, manual populated/empty at1440/390,
transport/malformed/denied/500, Back/Forward, request counts and existing geometry.
This local synthetic fixture does not certify authentication; fresh canonical
Foundation is required after the correction. No runtime cause is inferred.
