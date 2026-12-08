# NEXORA-083 · Customer List reference presentation

Status: COMPLETED
Capability: IMPLEMENTED
Verification: PARTIALLY VERIFIED

## Scope

Modernize the protected Customer List with the supplied seven-column presentation. Product workflows and the server-authoritative list contract continue under their existing owners.

## Design Review & Reuse Decision

Task ID: NEXORA-083
Classification: SIGNIFICANT
Plan revision: rev-2026-12-08-customer-list-presentation-v1
Reviewed baseline: 0376f93b3c4e65bd0c799044f24469d12b6a01ca
Design Snapshot: docs/tasks/design-reviews/NEXORA-083-rev-2026-12-08-customer-list-presentation-v1.md
Design SHA-256: 088c6fff21695a6e2c5aea145fcd2d80905ee3ee7e8af9d9e3b87a1e9a2f5638

The [design snapshot](../design-reviews/NEXORA-083-rev-2026-12-08-customer-list-presentation-v1.md) records the read-only inspection, reuse audit, regional reference and capability mapping, risks and executable verification plan.

| Component               | Existing implementations                               | Domain owner                      | Reuse alternatives                                | Selected approach                                                   | Rationale                                       | Risks                               | Verification                          |
| ----------------------- | ------------------------------------------------------ | --------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------- | ----------------------------------- | ------------------------------------- |
| Commands and tabs       | ListCommandDeck, SearchInput, RefreshButton and TabBar | Shared list and Customer          | Existing composition or reference markup          | Add the disabled controls in the shared deck                        | Preserves keyboard controls and statistics      | Narrow wrapping and descriptions    | SSR and Chromium                      |
| Table and loading       | CustomerTable, customerColumns and ListTable styles    | Customer                          | Native registry or prototype automatic layout     | Seven native tracks with a persistent header and colgroup           | Keeps row, skeleton and empty layout aligned    | Pinning and long text               | Real scrolling and per-cell geometry  |
| Actions and counts      | Shared Button, Checkbox, Next Link and CustomerBadge   | Customer presentation and backend | Link and existing callbacks or prototype behavior | Group name/code, use guarded real actions and render unknown counts | Shows the capabilities supplied by the list API | Disabled semantics and stale writes | Native keyboard and mutation coverage |
| Pagination and feedback | CustomerPagination, Pager and Customer read state      | Customer and shared UI            | Retain or recreate pagination                     | Retain the existing model outside row scrolling                     | Preserves authoritative scope, totals and URL   | Manual loading or false empty       | Browser history and SSR/model checks  |

### Tactical DDD boundaries

Workspace owns verified admission and transport. The Customer backend owns row
identity, status, scope, statistics and write commands. The existing frontend
controller owns query and read/write settlement. The seven-column presentation
uses those inputs and invokes the established guarded actions.

## Acceptance Criteria

- Production Customers renders the three-tier deck, seven-column native table, sticky selector and identity cells, and real pagination.
- Stable identity, fields and current list read/write owners are preserved. Unavailable counts and disabled actions have accessible descriptions.
- Loaded, loading, empty, error, retained and denied behavior is verified with responsive, keyboard and scrolling checks. Production runtime and visual evidence record tested source and limitations.
- Independent review checks the reference mapping, assertion quality and impact on shared consumers.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

Customer column order and grouped cell presentation, availability of list controls, sticky geometry and browser verification.

### Canonical owners

- docs/architecture/frontend.md
- docs/architecture/design-system.md
- docs/operations/testing.md

### Documentation verification

- pnpm docs:check
- pnpm preflight:check

## Evidence

| Claim                                                               | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Date       | Result |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Focused Customer presentation, retention and mutation checks        | Focused Node suite on the implementation worktree with Node 24.19.0: 57 passed. The pre-change run failed on the old list DOM and registry.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | 2026-12-08 | PASS   |
| Initial Customer presentation capture and old running assertions    | Iteration `29291c4` reproduced a 390px page-level overflow and a 12px track movement between overflowing and short tables. The old shared header oracle and page-one text expectation also failed during the follow-up browser runs. Local changes scoped hidden descriptions, reserved scrollbar space, corrected the loaded-row selector, exercised both fixture pages and centered the native header checkbox.                                                                                                                                                                                                                                                | 2026-12-08 | FAIL   |
| Customer production route, existing GET-only CDP presentation phase | `CUSTOMER_PRESENTATION_SUITE=1 node /workspace/work/capture-customer-list.mjs candidate` reached `PRODUCTION_CUSTOMER_PRESENTATION_PASS` at 22:27 ICT on clean `26d2bb5c8013badfbc2517fd42a0e29c121f5745`, Web build `LKgJoPN10_7SgSAtrutTu`, Chromium 156.0.8078.79. Six responsive widths, a 40-row fixture, 100px actual vertical scroll, up to 601px horizontal scroll, native controls, search and history, error/denial and read-supersession assertions passed. The scratch exporter then missed `BUILD_ID` because a host typecheck rebuilt Web concurrently. Screenshots, CDP output and the recorded build receipt existed before that exporter error. | 2026-12-08 | PASS   |
| Workspace server verification and Customer write reconciliation     | `API_INTERNAL_URL=http://127.0.0.1:4012 CI=true node scripts/workspace-session-browser-checks.mjs --head-only` passed at 22:24 ICT on clean `308428f74dfbb2de225ed7172315bc2753135247` using the recorded Web build. Evidence JSON SHA-256 `e7af0cef4cef5ecb400b92f0eb23cf98ab4284224f05801ccb2c376d3d258394`.                                                                                                                                                                                                                                                                                                                                                   | 2026-12-08 | PASS   |
| Independent review                                                  | Read-only source and visual review covered the seven-column contract, scoped CSS, accessible and disabled controls, existing behavior, and test oracles. The independent reviewer reported 32 passing tests and flagged obsolete selectors, long-line measurement and narrow overflow. Follow-up commits addressed those findings and the new Chromium run exercised the affected paths.                                                                                                                                                                                                                                                                         | 2026-12-08 | PASS   |
| Recorded follow-up on the PR's initial checkout                     | On clean `1b390f3710bb5a00f0c769bcc75e3bba6757fe19`, the recorded Web build, Workspace `--head-only` and full Customer GET-only browser phase passed with a completed capture manifest. Workspace evidence JSON SHA-256 `058536ad39491b713394a3278e9457672ee247151e4e8d74b069c36aeff5acda`. The subsequent evidence-table correction is documentation only.                                                                                                                                                                                                                                                                                                      | 2026-12-08 | PASS   |
| Repository quality and contracts                                    | Node 24.19.0 and pnpm 10.34.6 passed format, lint, documentation, preflight, typecheck and `pnpm contracts:check`. `pnpm test` passed 1,238 tests across root scripts and five packages. The additional lint, documentation and preflight suites passed 72, 10 and 24 tests.                                                                                                                                                                                                                                                                                                                                                                                     | 2026-12-08 | PASS   |
| First hosted runtime on `e4ea361`                                   | Foundation run 48094766875 built Workspace and passed its admission probe. `runtime-smoke` reached the authenticated Customer status-and-count phase and failed because the probe still selected the old seventh-column badge. The follow-up binds the contrast probe to actual status cells and the late-read probe to the stable native identity link. Canonical rerun is tracked on the PR.                                                                                                                                                                                                                                                                   | 2026-12-08 | FAIL   |
| Focused follow-up to the authenticated runtime assertions           | The updated status and late-read helpers passed through the actual route with a disposable GET-only upstream. A separate Chromium interaction opened the filtered Customer list with `?q=`, focused the native identity link and pressed Enter to reach its Detail page. This exercised the query-aware readiness change found by independent review.                                                                                                                                                                                                                                                                                                            | 2026-12-08 | PASS   |
| PR #83 merged                                                       | [PR #83](https://github.com/dinhphuquy2k1/nexora/pull/83) merged at 16:10:52 UTC as `d4166d04cd1231493f0811f3fd62c7108876ece1`. Its [Foundation run](https://github.com/dinhphuquy2k1/nexora/actions/runs/48097169301) passed on the PR merge checkout.                                                                                                                                                                                                                                                                                                                                                                                                          | 2026-12-08 | PASS   |

### Visual comparison

The baseline application build came from `0376f93` before the administrative
closure commit. The ZIP preview used the supplied fixture and local Inter. The
capture metadata records the checkout at capture time. The source identity
of the prototype is the ZIP digest in the immutable snapshot. Matched desktop
images use Chromium 156.0.8078.79, 1400×778 CSS px, DPR 1, default zoom,
expanded desktop sidebar, initial scroll, all statuses and 14 synthetic customer
identities with 10 per page. Baseline, reference and candidate images were opened
and compared by region. The narrow candidate capture uses 390×844. Additional
captures cover one row, filtered empty, cold loading, long and missing email,
and a controlled 503 on the production route.

The measured reference starts the table near (255, 248), with a 36px header and
53.44px rows. The candidate uses the Workspace gutters at (265, 257), shared
typography, actions and Pager, a 35px header and 53px rows. The implementation
retains 8px shared block padding because the shared 36px actions give closer row
density than the proposed 10px block padding in the snapshot. The table is 1104px
wide through loaded, empty and loading states in the matched viewport. The
mobile document scroll width is exactly 390px. Availability, counts and search
support follow the list API, and the default page size is 20. The original
baseline, reference and candidate matched-shot SHA-256 values are respectively
`159e880c685d98a63426591a0b72921fdc99d9b3273281a9c0d275868c1d5cc8`,
`51a15c60609691ef6f20317d998af3fe55e3678f8169d98baa2560dc7e3f6adf` and
`e5441b762ce33ab5af60f4ef3918499ba7117d8b43753715752765650876b6c3`.

## Limitations

Canonical Docker, authenticated runtime smoke and hosted merge-checkout evidence
are tracked on the task's PR. The comparison uses disposable fixture records and
local prototype assets.
