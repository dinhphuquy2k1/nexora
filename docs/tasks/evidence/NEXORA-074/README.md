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
