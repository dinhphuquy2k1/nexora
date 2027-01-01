# NEXORA-100 · Retail Advanced Filter UI

Status: VERIFICATION PENDING
Capability: IMPLEMENTED
Verification: PARTIALLY VERIFIED

## Design Review & Reuse Decision

Task ID: NEXORA-100
Task Reference: docs/tasks/active/NEXORA-100-advanced-filter-ui.md
Classification: SIGNIFICANT
Plan revision: rev-2027-01-01-wp4-v14
Reviewed baseline: fd151386c80ec29677594d7c33b9fa24f4754e14
Design Snapshot: docs/tasks/design-reviews/NEXORA-100-rev-2027-01-01-wp4-v14.md
Design SHA-256: 3af4d567b0a05ffa9cdb8067c6cc5d78ceaf41edf7f2d40e12f38365ed963278

### Round 13 pre-code review

The [v14 reuse audit](../design-reviews/NEXORA-100-rev-2027-01-01-wp4-v14.md)
covers shared control presentation and currency suggestions. Keep the
[Round 12 snapshot](../design-reviews/NEXORA-100-rev-2026-12-31-wp4-v13.md)
and its verification history. Owner visual and device checks remain open.

### Round 12 pre-code review

The [v13 reuse audit](../design-reviews/NEXORA-100-rev-2026-12-31-wp4-v13.md)
covers Customer status, the Web stage labels and strict nested Saved response
values. The v12 binding reviewed 80f7707 with digest
`a9b1ac7105b0b09d684f6c0c58df31d51b25c8c12ea5ce7866390230adb23057`.

### Round 12 implementation

Retail reuses CustomerStatus and the presentation stage labels. Saved reads
check stage, Customer ID and date preset membership before display or apply.
A malformed successful write uses the existing uncertain-result inspection.
The List, Detail, Create and Replace controls and browser cases are described
in [Testing](../../operations/testing.md). No Shared or API contract changes.
Keep UUID key normalization, linkage, defaults and lint proposals separate.
Compare both historical focus and geometry issues against 3d53fa2. WP4 stays
pending owner visual review, real phone testing, local launcher evidence
and NEXORA-099. Keep the earlier local cluster timeout separate.

### Round 11 pre-code review

The [v12 reuse audit](../design-reviews/NEXORA-100-rev-2026-12-31-wp4-v12.md)
covers Shared Search vocabulary, Retail operator use, units and name length.
Preserve the ordered matrix and every wire and UI behavior. The v11 binding
reviewed 5e1637e with digest
`9fba3ad72cdca2a594acb4d5c3d25eafcf491c4bc395d86963930d6137cfa12b`.

### Round 10 pre-code review

The [v11 review and reuse audit](../design-reviews/NEXORA-100-rev-2026-12-31-wp4-v11.md)
scopes V15 tail focus and contradictory empty guidance separately from
V20 single-row positioning. Preserve the existing Search and Saved owners.
The previous v10 binding reviewed 5d95a1b with digest
`11372e36ced62dfbb942bd0bb9042265f8dcaf0ca5ff39250c1a6d714668018a`.

### Round 9 pre-code review

The [v10 review and reuse audit](../design-reviews/NEXORA-100-rev-2026-12-30-wp4-v10.md)
limits presentation changes to Customer overflow, clause grouping, first
Saved feedback, freight range preview and the name counter. Verify actual
Search totals, navigation, phone availability and Rename independently.
The previous v9 binding reviewed 37ac621 with digest
`f5c059df5c7cc4f61ba8fb9af3daed5205c44775a822589f7dd23ee6cb1a15aa`.

### Round 8 pre-code review

The [v9 presentation plan and reuse audit](../design-reviews/NEXORA-100-rev-2026-12-30-wp4-v9.md)
extends v8 after Round 7. Reuse the Retail controls and existing runner.
Limit UX changes to the toolbar, editor, customer choices, applied chips
and Saved feedback. Keep contract and state owners unchanged.

### Round 6 pre-code review

The [v8 acceptance plan and reuse audit](../design-reviews/NEXORA-100-rev-2026-12-29-wp4-v8.md)
starts at the integrated v7 head. Extend the existing Preference fixture
to release a stale Detail failure while a new intent is busy. Check the
request sequence through Back and Forward in D05 after a workspace change.
Extend hook tests for quick and advanced criteria at fixed q. Retain the
same browser runner, model contracts and state owners. Record
independent review, local and hosted results separately.

### Round 5 pre-code review

The [v7 inspection, transition table, reuse matrix and rollback plan](../design-reviews/NEXORA-100-rev-2026-12-29-wp4-v7.md)
starts at c399c69 with F13–18 integrated. Baseline native checks passed.
Today Page → Applied hook and views, Editor → local setters, Saved → embedded
dialog and Applied focus. Keep one page instance and move only the owners below.
Retain UI state, feedback, focus, request keys and guards. Roll back each move
with its wiring and module-specific tests in reverse dependency order.

| Risk                | Symbol and decision                                                                                       | Checks        |
| ------------------- | --------------------------------------------------------------------------------------------------------- | ------------- |
| Draft drift         | ConditionEditor → filter-editor-draft.ts for initial and next values only                                 | A5, G01/05    |
| Session bleed       | Page → useRetailFilters.ts, Applied uses its type, update pagination VM                                   | B5, G02–04/10 |
| Write replay        | Saved → RetailSavedFilterDialog.tsx owns SavedDialog, previews and intent type, keep key and List outside | C5, G06/12    |
| Wrong normalization | Reuse existing filter-values, identity, display, validation, contradiction and query owners               | D5            |
| Stale reads         | Retain shell, dismissal, picker, API and Shipment read owners and their independent guards                | E5, G07–11    |

### Round 4 pre-code review

The [v6 inspection and reuse matrix](../design-reviews/NEXORA-100-rev-2026-12-29-wp4-v6.md)
binds this round to fc897c8. Round 3 is present. Keep M07–12 and E01–06
as regression gates for Customer labels, page selection, chip positions,
batch literals, dates and exact decimals. Retain shell and Overlay ownership,
local draft and applied state, shared transport and recovery. Avoid global
focus or CSS changes. Revert local behavior with its tests if it regresses.

| Finding | File and planned behavior                                                                                       | Tests  | Visual      |
| ------- | --------------------------------------------------------------------------------------------------------------- | ------ | ----------- |
| F13     | RetailFilterPopover, FilterCustomerOptions, Pager runner. Native initial focus, keyboard and dismissal          | K01–06 | V02–14      |
| F14     | RetailFilterPopover and filter-field-search.ts. Local folded matching                                           | S01–05 | V09         |
| F15     | Retail editor, options, applied and saved controls and retail-filters CSS. Compare with ZIP and preserve tokens | P01–06 | V01–20      |
| F16     | Retail filter CSS and toolbar only on measured overflow. Reflow, hits and scroll                                | R01–06 | V01–20      |
| F17     | RetailSavedFilters, RetailPackageListPage and local CSS. ID disclosure, metadata and safe modal intent          | U01–06 | V16–18      |
| F18     | RetailSavedFilters and feedback consumers. Page retry and independent busy/error states                         | L01–07 | V10, V15–20 |

**F18 fixture delta before tests.** The existing isolated Retail read seam can hold, reject transport or return 500 and 403, but cannot distinguish timeout and 503. Extend only the test-only fail switch in `apps/web/test/fixtures/retail-entry.tsx` to inject those outcomes for L05. The existing Preference stub will also reject a Detail read with TimeoutError for L03. Keep the SDK, auth and production handlers unchanged.

### Round 3 pre-code review

The [v5 inspection, eight-column reuse audit and rollback plan](../design-reviews/NEXORA-100-rev-2026-12-28-wp4-v5.md)
starts from f4d7b34. Both supplied reference digests match. The picker owns
full labels only until unmount. Keep a session-scoped projection separate
from draft, query and saved identity. Accept edits only after Apply and
prune across all Customer clauses. Avoid storage, DTO caching, duplicate
parsers and global summary changes. Roll back the Web-only delta together
if request, focus or session regressions appear.

| Finding | File and scope                                                                                                                        | Tests              |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| F07     | RetailAppliedFilters, RetailPackageListPage, RetailFilterPopover, FilterCustomerOptions, filter-display.ts. Draft and applied labels. | M07.1–5, E01/03/04 |
| F08     | FilterCustomerOptions and local retail-filters CSS. Page, preview and mixed states.                                                   | M08.1–5            |
| F09     | filter-display.ts and RetailAppliedFilters. Typed chips and original indexes.                                                         | M09.1–4, E02/05    |
| F10     | RetailFilterPopover. Existing trackingBatch, counters and preserved sets.                                                             | M10.1–5            |
| F11     | RetailFilterPopover and local CSS. Independent clear and Vietnam preview.                                                             | M11.1–5            |
| F12     | RetailFilterPopover and local CSS. Exact decimal guidance and suffix.                                                                 | M12.1–6, E06       |

### Round 2 pre-code review

The [v4 inspection, reuse matrix and plan](../design-reviews/NEXORA-100-rev-2026-12-28-wp4-v4.md)
builds on Round 1 at ae80f49. The owner SPEC digest matches WP3. The original ZIP
was unavailable. Before code, reviewed the pair-only warning, ambiguous nullable
validation, UUID spelling count, shared touched state and inconsistent edit paths.
Keep Round 1 identity and lifecycle. Add pure, bounded diagnostics and test the
editor against the actual SDK union and backend rules. Short model paths are
under apps/web/features/retail-packages/. The existing Retail runner invokes
scripts/retail-saved-filter-checks.mjs, which owns the needed browser fixture.

| Rule                | Authority checked                                                                                          | Change or reuse                                                                                      | Cases                              |
| ------------------- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------- |
| Decimal and NULL    | SPEC §§3.3/3.6, shipment-search-input.ts, shipment-search.queries.ts and shared numeric                    | filter-values.ts and filter-contradictions.ts use scale 3/2 and compatible price units               | W01–04, W10, VLD03–04              |
| Calendar            | SPEC §3.5 and shipment-search-dates.ts                                                                     | filters.ts and filter-contradictions.ts share explicit Vietnam preview days                          | W05–07, VLD05                      |
| Typed sets and text | SPEC §§3.1–4, shipmentId, normalizeShipmentSearchTextBatch and Shipment integration vectors                | filter-values.ts and filters.ts share canonical operands, filter-contradictions.ts respects ANY/NONE | W08–09, W11–12, VLD01–02, VLD06–07 |
| Edit admission      | ShipmentSearchOperators, ShipmentSearchLimits, generated ShipmentSearchDto, SPEC §§4–5 and merged envelope | filter-validation.ts uses applyFilter, shipmentListQuery, filterIdentity and shipmentJsonFits        | VLD08–12, M01–03                   |
| Accessible feedback | SPEC WP4/§11, v2 confirmation, v3 baseline                                                                 | RetailFilterPopover.tsx and RetailAppliedFilters.tsx using current controls and status               | UI01–06                            |

### Round 1 pre-code review

The [v3 audit and plan](../design-reviews/NEXORA-100-rev-2026-12-28-wp4-v3.md)
extends v2 on the clean PR #95 head. F01 separates current Create from
Duplicate in RetailSavedFilters and RetailAppliedFilters and selects the
returned baseline by intent. F02 replaces raw JSON dirty checks with
applySavedFilters and filterIdentity in query.ts. F03 keeps the modal draft
through 409 and uncertain writes, separates GET errors and verifies SDK
responses before changing saved-filter-api.ts. F04 tests the existing
applyRetailFilters timer, navigation, budget and epoch guards before changing
any failing path. Editor draft, applied query and server record stay
independent. Stale results, unintended replay and wrong-ID updates are the
primary risks. Use native Web tests A01–D05 and the Retail Chromium runner
with separate disposable authenticated checks. No SPEC or ZIP was supplied
for this revision. The historical evidence below belongs to v2.

The [WP4 design snapshot](../design-reviews/NEXORA-100-rev-2026-12-16-wp4-v2.md)
records the reuse and token matrices, scope, reference provenance and checks.
[WP3](../completed/NEXORA-098-saved-filter-preferences.md) established the saved
wire budget and recovery policy. [NEXORA-099](NEXORA-099-main-branch-enforcement.md)
retains the external owner gate. This task does not set a record quota.

### Reuse & Design Audit Matrix

| Component         | Existing implementations                                                | Domain owner                  | Reuse alternatives                               | Selected approach                                           | Rationale                                              | Risks                                       | Verification                                       |
| ----------------- | ----------------------------------------------------------------------- | ----------------------------- | ------------------------------------------------ | ----------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------- | -------------------------------------------------- |
| Filter surface    | `FilterPopoverShell`, `Button`, `SearchableCombobox`, `Overlay`         | Web application and shared UI | Native inputs, existing shell or copied portal   | Existing primitives with scoped anchored editor composition | One disclosure owner and shared interaction policy     | Nested focus and geometry                   | Browser focus, position and visual regions         |
| Search            | `useRetailQuery`, `shipmentListQuery`, `useShipmentRead`, Workspace SDK | Retail                        | URL only, duplicate loader or existing lifecycle | Memory criteria and full typed request reuse                | Preserve scoped navigation and current admission logic | Old responses and URL migration             | Native tests and authenticated HTTP                |
| Saved preferences | Filter Preferences v3 and Workspace SDK                                 | Retail                        | Mock store, generic settings or actual API       | On-demand CRUD with revision checks                         | Resource and query lifecycles are independent          | Stale edits and ambiguous mutation outcomes | HTTP cases, conflict controls and transport limits |

## Domain invariants and Tactical DDD boundaries

Shipment owns Search and the result population. Preferences owns saved wire
criteria and revision checking. The Retail UI owns draft/applied coordination
and display. Customer options provide labels and IDs under the existing owner
scope. Assignment and Sharing retain their settled-read authorization gates.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

Round 11 makes named Search operators available from the existing Shared
shipment subpath. Reusable Components records the matrix and vocabulary
owners. Testing records ordered parity and Retail compatibility checks.

Round 10 restores keyboard focus after removing the last advanced chip,
uses the applied warnings to guide an empty Search and stabilizes the
compact Saved input for a single result. Frontend and Testing own the
interaction contract and its checks.

Round 9 groups the advanced join and clause, compacts the Customer
overflow label and freight range preview, separates the name count and
stabilizes first-page Saved feedback. Testing owns the regression checks.

Round 8 changes local labels, feedback and layout. Testing owns the
additional browser coverage. This task tracks visual and runtime evidence.

Round 7 adds verification evidence to this task only. The launcher budget,
application, test procedures and v8 design remain unchanged.

Round 6 extends test coverage for obsolete Detail failures, navigation
across an epoch and badge scope. Testing and this task own the changes.
Production ownership and the architecture documents remain current.

Round 5 separates draft transitions, applied orchestration and dialog recovery.
Record actual feature ownership in Frontend and coverage in Testing.

Round 4 scopes initial focus and folded field search to Retail, reflows
Customer and saved controls, and separates failed page retry from reload.
Existing query, write, revision and session contracts remain authoritative.

Round 3 separates applied and draft Customer labels. It adds typed set chips,
tracking batch counts, independent date clear actions, and exact decimal
guidance. Search, saved lifecycle and session boundaries remain authoritative.

Round 2 adds typed editor issues and advisory applied-group warnings.

The Retail feature owns the editor draft, applied memory criteria and saved
preference interactions. It sends full typed queries through the Workspace
SDK. The front-end tests distinguish authenticated HTTP results from fixture
and visual evidence. The API Contract remains authoritative for wire semantics.

### Canonical owners

- docs/architecture/frontend.md
- docs/operations/testing.md
- docs/architecture/design-system.md
- docs/architecture/reusable-components.md

### Documentation verification

- `pnpm docs:check`
- `pnpm preflight:check`

## Evidence

| Claim                            | Evidence                                                                                                                                                                                                                                                                                                                   | Date       | Result |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Baseline and reference           | Verified latest main and PR94 merge at `bca816e73d89df221b533736267dda04d8d6fe50`. Both ZIP and SPEC raw digests match the owner inputs recorded in the snapshot.                                                                                                                                                          | 2026-12-16 | PASS   |
| Round 1 RED                      | 01:35–01:40 UTC, reviewed source plus new tests. Native suite lacked the comparator and accepted malformed POST. Retail Chromium failed A01 active after save, C01 server preview and D05 active and quick draft isolation.                                                                                                | 2026-12-28 | FAIL   |
| Review RED                       | 01:44–01:46 UTC, native nested criteria rejection and fixture direct DELETE 404 submit guard failed on the initial implementation.                                                                                                                                                                                         | 2026-12-28 | FAIL   |
| Initial broader checks           | 01:42–01:44 UTC, pnpm lint reported missing globals in tests. Web tests found a port 3001 collision and a pagination VM listener error. Fixed globals and listener lifecycle, stopped the local server before rerunning.                                                                                                   | 2026-12-28 | FAIL   |
| Native and static GREEN          | 01:47–01:50 UTC, Node 24.19.0 and pnpm 10.34.6. Frozen install, Shared build, 17 native tests, pnpm --filter @nexora/web test (526), Web typecheck, pnpm lint, pnpm test:lint (72), node scripts/boundaries.mjs, pnpm docs:check and preflight passed.                                                                     | 2026-12-28 | PASS   |
| Retail and Pager Chromium        | 01:49–01:54 UTC, node scripts/build-retail-fixture.mjs and verifyRetailBrowser fixtureOnly with M3 evidence. All A, C and D fixture assertions and existing Retail phases passed. node scripts/pager-filter-browser-checks.mjs artifacts ../pager --acceptance passed with 18 separate captures.                           | 2026-12-28 | PASS   |
| Authenticated HTTP               | 01:47 and 01:52 UTC, local Chromium CDP over disposable Next/Nest and PostgreSQL. A01, A02, C01, C02, C03, D02. Confirmed DB readback via owner Detail and List and inspected request counts and payloads.                                                                                                                 | 2026-12-28 | PASS   |
| Independent re-review            | 01:50 UTC, ab219ba. Review of Round 1 and PR scope, 17 native tests, 15 additional malformed-response probes, both diff checks, v3 digest and boundaries. No remaining Round 1 finding.                                                                                                                                    | 2026-12-28 | PASS   |
| Local Docker quality             | 01:42–01:47 UTC, sh scripts/quality-docker.sh. Initial certificate error. Temporary build secret allowed image builds. Local VFS capacity prevented full execution.                                                                                                                                                        | 2026-12-28 | FAIL   |
| Initial host quality             | 01:49–01:53 UTC, pnpm quality passed typecheck then failed 1 of 468 tooling tests at the maintenance fixture DDL_AND_FIXTURES step under concurrent load.                                                                                                                                                                  | 2026-12-28 | FAIL   |
| Maintenance fixture in isolation | 01:53 UTC, node --test scripts/dev-cleanup-smoke.test.mjs passed 3/3 without code changes. PR #95 tracks the full quality rerun and hosted gates.                                                                                                                                                                          | 2026-12-28 | PASS   |
| Round 2 baseline                 | 02:34–02:36 UTC, ae80f49 on PR #95. Round 1 source and v3 checks present. 17 native Web and six API baseline tests passed. Matched supplied SPEC digest and recorded the v4 plan in 95f383e before tests.                                                                                                                  | 2026-12-28 | PASS   |
| Round 2 RED                      | 02:37–02:39 UTC, W01 and W05 returned false from the old pair helper. VLD07 rejected the hundredth distinct UUID with another spelling. New model entry points absent. UI01 later reproduced the missing required alert on clearing then blurring text.                                                                    | 2026-12-28 | FAIL   |
| Round 2 review RED               | Additional tests reproduced unsafe historical price and preset evaluation, Unicode case expansion and sibling errors obscuring currency or the last endpoint. Confirmed the wrong endpoint on authenticated Chromium before prioritizing the last invalid control blurred.                                                 | 2026-12-28 | FAIL   |
| Round 2 native                   | 06:23 UTC, Node 24.19.0 and pnpm 10.34.6. 44/44 passed in UTC and 44/44 in Asia/Ho_Chi_Minh. Includes 27 new native tests and 17 existing cases. Web typecheck passed.                                                                                                                                                     | 2026-12-28 | PASS   |
| Round 2 independent review       | 06:24 UTC, second read-only review against ae80f49 including new files, Frontend and Testing. Both 44-test runs, ten additional probes, imports, request adapter and diff checks passed. No open Round 2 findings.                                                                                                         | 2026-12-28 | PASS   |
| Round 2 Retail Chromium          | 06:23–06:27 UTC, rebuilt Retail fixture, verifyRetailBrowser fixtureOnly. UI01–UI06 including D02/D04 passed. Error and warning captures at 1440×900, 1280×800, 1024×768, 768×1024, 390×844 and 375×812, scale 1 and default zoom.                                                                                         | 2026-12-28 | PASS   |
| Round 2 authenticated            | 06:26 UTC, Chromium 1440×900, production Web build, local Nest and disposable PostgreSQL 17.11. UI01, reversed range and repair, AND warning, remove/reset and saved preset edit. Eight Search calls including initial load, two Preference GETs, zero UI writes. Separate setup session seeded a preset and checked List. | 2026-12-28 | PASS   |
| Round 2 lint                     | 06:26 UTC, pnpm lint including boundaries and pnpm test:lint (72/72).                                                                                                                                                                                                                                                      | 2026-12-28 | PASS   |
| Round 3 baseline                 | PR #95 at f4d7b34, main bca816e. Confirmed Round 2 implementation, Shared build and 44/44 baseline. Reference hashes match v5. Plan 6e65ee9 precedes source and tests.                                                                                                                                                     | 2026-12-28 | PASS   |
| Round 3 RED                      | Failed retained cross-page label, mixed UUID selection, set wording, batch counts, missing date clear and invalid /kg suffix assertions on the old controls.                                                                                                                                                               | 2026-12-28 | FAIL   |
| Round 3 review RED               | Rejected page selection lost indeterminate. Repeated saved values inflated counts. Updating or removing a chip detached the focused button. A long applied interval widened the page at 390 px.                                                                                                                            | 2026-12-29 | FAIL   |
| Round 3 native                   | Node 24.19.0 and pnpm 10.34.6, 49/49 under UTC and Asia/Ho_Chi_Minh. The 98 operator combinations are formatter and model checks.                                                                                                                                                                                          | 2026-12-29 | PASS   |
| Round 3 Chromium                 | Mounted M07–M12 and E01–E06 including retained labels, held List responses, exact wire assertions, composite saved edits, stage reset, late Search and confirmation. M09 and E03 rerun after focus and overflow fixes.                                                                                                     | 2026-12-29 | PASS   |
| Round 3 HTTP                     | Local production Web, Nest and disposable PostgreSQL 17.11. 12 successful Search responses including initial load, 1 empty Customer List, 2 Preference reads, 0 browser preference writes. A separate client seeded a preset.                                                                                              | 2026-12-29 | PASS   |
| Round 3 independent review       | Read-only review against f4d7b34. Reproduced and resolved three P2s. Reviewer reran both native zones, 100 Customer and six tracking probes, M07–M09 and diff checks. No remaining P1–P3 reported.                                                                                                                         | 2026-12-29 | PASS   |
| Round 4 RED                      | Chromium focused the operator, consumed Escape, lost detached focus, missed unaccented labels and retried pages 1,2,3,1. A 291px Customer pager occupied 250px. The long selected row shrank its remove control.                                                                                                           | 2026-12-29 | FAIL   |
| Round 4 review RED               | Independent Chromium probes found BODY after saved actions or failed reads, duplicate AX names without descriptions and 358/356px Delete overflow. A long preview could take initial focus.                                                                                                                                | 2026-12-29 | FAIL   |
| Round 4 native and browser       | 50/50 per TZ. Mounted K, S, P04, R, U and L checks. Replayed replaced value focus, long Delete, disclosure, retry and Detail after review. Pager with Carrier and SearchableCombobox acceptance passed.                                                                                                                    | 2026-12-29 | PASS   |
| Round 4 geometry                 | Resize and real browser zoom 100/125/150/200 with 16 keyboard traversals. Modal 356/356px after reflow. Narrow Customer pager, dismissal and footer hit tests passed.                                                                                                                                                      | 2026-12-29 | PASS   |
| Round 4 HTTP                     | Disposable PostgreSQL 17.11, production Web and Nest. Successful authenticated run observed 12 Search, one Customer List, five Preference List, three Detail and one each explicit POST, PUT and DELETE. Initial Delete Enter cancelled.                                                                                   | 2026-12-29 | PASS   |
| Round 4 independent review       | Reviewer confirmed both P2 and one P3 addressed through keyboard, Chromium accessibility tree and geometry probes. Owner visual decision remains open.                                                                                                                                                                     | 2026-12-29 | PASS   |
| Round 5 baseline                 | c399c69, native 50/50 and full loopback Retail phase. New characterization passed before production edits, including A1 → B → A2, 24/300, stale confirmation and competing reads.                                                                                                                                          | 2026-12-29 | PASS   |
| Round 5 diagnostics              | First zoom probe stayed at 100%. Initial graph assertion rejected a pre-existing Assignment type cycle. Synthetic phone substring collided with the UUID suffix.                                                                                                                                                           | 2026-12-29 | FAIL   |
| Round 5 reruns                   | Chromium profile 200%, 720×450 inner width and height, four Tab walks. Compared runtime and type imports against baseline. Distinct phone marker, modal rerender and live Search boundary rerun passed.                                                                                                                    | 2026-12-29 | PASS   |
| Round 5 moves                    | Native 52/52 in UTC and Asia/Ho_Chi_Minh, page VM subset 40/40, typecheck and focused Chromium checks after extraction. Injected 102400/102401 UTF-8 envelope guards for Search and writes.                                                                                                                                | 2026-12-29 | PASS   |
| Round 5 independent review       | Compared production blocks with c399c69, checked the page caller and matched 13 defaults, 98 valid pairs and 884 same-field operator transitions independently. No new P1–P3 at 9f5fceb. Owner review remains open.                                                                                                        | 2026-12-29 | PASS   |
| Round 6 baseline                 | 6aadf7a at 07:20–07:29 UTC. Native 52/52 in UTC and Asia/Ho_Chi_Minh and full loopback Retail through Assignment passed. ZIP and SPEC match. No owner WebP in the supplied sources.                                                                                                                                        | 2026-12-29 | PASS   |
| Round 6 test diagnostics         | 01:00–01:01 UTC before bb8af88. ESLint rejected the bare DOMException identifier. Hook suites reported 37/38 and 16/17 because strict equality observed different prototypes across the VM boundary.                                                                                                                       | 2026-12-30 | FAIL   |
| Round 6 scope checks             | 01:00:05–01:01:54 UTC. Focused Chromium C5 and D05 passed for the bb8af88 test blocks. Use globalThis and structuredClone for the cross-realm assertion. Targeted ESLint passed and node --test on retail-shipment-api and retail-pagination-recovery passed 38/38 at bb8af88.                                             | 2026-12-30 | PASS   |
| Round 6 independent review       | Review of bb8af88 against v8 found no outstanding P1 or P2 in the test changes. Report Preference status mapping and Workspace authentication coverage separately.                                                                                                                                                         | 2026-12-30 | PASS   |
| Round 7 local integration        | a080679, 02:02–02:07 UTC. One measured signed shipment-worker run exited 1. Shipment 43/43, Observation 44/47. Launcher timeout at 02:07:08.643 preceded DB SIGKILL at .801 and a lost benchmark connection. Both containers were destroyed. No labeled container or network remained.                                     | 2026-12-30 | FAIL   |
| Round 7 hosted comparison        | Foundation 52651096747 and Preflight 52651096725 passed on e55ea68, same tree as a080679. Signed Shipment 43/43 and Observation 47/47 including both benchmarks. These runs describe the starting revision only.                                                                                                           | 2026-12-30 | PASS   |
| Round 7 main enforcement         | Read-only GitHub queries at 02:03–02:06 UTC returned protected=false, no effective branch rules, no visible rulesets including parents, no reported required checks and HTTP 403 for detailed protection. Mandatory enforcement remains unverified.                                                                        | 2026-12-30 | FAIL   |
| Round 7 reference and focus      | Verified original WebP SHA-256 and 2044×1148 dimensions. Chromium 156 pointer input on a080679 at 02:08 UTC reproduced V01/V02 with the empty tracking field focused, 0/200, disabled submit, no extra Search or Preference write and widths 440/360 at 1440/390.                                                          | 2026-12-30 | PASS   |
| Round 8 baseline                 | 37ac621 product bundle on design-only 4470686. Reproduced disappearing numeric labels, weak warning, repeated customer summary, missing delete scope, rename confirmation mismatch and untouched blur on field navigation.                                                                                                 | 2026-12-30 | FAIL   |
| Round 8 focused browser          | Local v9 candidate after toolbar padding adjustment. S01–05 and R8 presentation checks including the 375px customer Pager, native clear, keyboard cancel and repeated conflicts.                                                                                                                                           | 2026-12-30 | PASS   |
| Round 8 independent review       | 8910228. Two P2 findings reproduced in RETAIL_R8_WARNING_SCOPE. Scoped the footer to Saved and distinguished a single impossible bound. Added same-name deselection and obsolete conflict read coverage.                                                                                                                   | 2026-12-30 | FAIL   |
| Round 8 review recheck           | Candidate including review fixes. S01–05, R8 warning scope and R8 presentation passed in Chromium, including an epoch change while reading a conflicting rename. Full suite and hosted outcomes tracked separately.                                                                                                        | 2026-12-30 | PASS   |

### Round 11 focused verification

On 2026-12-31 UTC, before changing production code on the v12 plan, the
extended four Retail suites passed 57/57 in UTC, including the new warning,
draft, linkage and Saved cases. The counter fixture accepted the existing
behavior. Shared passed the ordered matrix test and failed only the missing
named export. After building Shared, 4/4 passed. On the working diff,
the same Retail suites passed 57/57 in both time zones. Captured matrix,
ordered menus, labels and sample payload matched 80f7707 byte for byte.

The Web lint configuration does not enable the API vocabulary rule. It
guards selected persisted vocabulary contexts in API production code.
Keep operator parity checks independent of that rule. Final SHA, HTTP,
browser, review and CI evidence belong to Draft #95 and its handoff.
Keep the Round 10 cluster timeout history and Q7.4 local launcher result
separate from hosted checks. WP4 stays pending with Q6.3, Q6.6 and Q8.5 open.

### Round 10 focused verification

At 5e1637e on 2026-12-31 UTC, Chromium at 390×844 reproduced BODY focus
on tail deletion and a 621 → 668.3125 input shift on one Saved row.
The empty table offered keyword clearing despite a weight contradiction.
With plan 628d232 and the working diff, the new assertions failed against
the old behavior (01:22–01:23 UTC). At 01:24 UTC, the focused Retail
fixture steps RETAIL_R10_REMOVE_FOCUS, RETAIL_R10_EMPTY and RETAIL_R9_LIST
passed, including the case where the entire bar disappears.
`node --test apps/web/test/retail-list-state.test.mjs` passed 2/2.
The pagination recovery suite passed 21/21. The authenticated Search
check, final SHA, independent review and hosted outcomes are tracked
separately in Draft #95 and the external handoff.

Keep Q6.3 for owner visual review and Q6.6 for physical phone testing.
Keep the Q7.4 historical local failure and the external NEXORA-099 gate
for Q8.5. WP4 remains VERIFICATION PENDING and NO-GO.

### Round 9 presentation and verification limits

R9_START matches 5d95a1b. Reproduced a separate +1 line, detached joins,
a split price unit and a split count at narrow widths. During one opening
at 390×844, held page one moved the search input from y=626 to 597 on
empty and 581 on failure with caret 2 intact. The five RETAIL_R9 cases
failed against that bundle, then passed individually on local changes.
The first desktop Customer recheck exposed an extra line boundary in
the full button text. Grouping the text preserved the accessible name
and the original switch action. Keep one scroll area and shared Pager.

Shipment supplies the settled total. The Preferences contract increments
the revision on a matching PUT even for identical values. Keep both
behaviors and the field menu unchanged. Track exact candidate HTTP
readbacks, paired captures, independent review and CI in Draft #95 and
the owner handoff. Roll back presentation and its focused assertions
per v10. No migration. WP4 remains VERIFICATION PENDING and NO-GO.
Q6.3 needs owner review, Q6.6 needs PHONE-01–05 on a real device,
Q7.4 retains the signed local failure and Q8.5 depends on NEXORA-099.

### Round 8 presentation and verification limits

Use the v9 binding above. Round 8 preserves Shipment totals, the owner
and revision of saved records, the single editor and the existing
native search clear. RefreshButton has no compact variant. Group real
actions with local spacing and retain its busy label. Only untouched
navigation into the field selector bypasses the initial tracking error.
The inclusive date label follows the next-day upper boundary in
shipment-search-input.ts. Preserve the typed batch result of three codes
from four inputs, the link confirmation, the eight presets and separate
keyword count. Review the right-edge case independently of V02.

Compare the 24 states, geometry and authenticated readback in the external
Round 8 handoff. Track hosted checks by exact candidate SHA in PR #95.
Keep owner acceptance pending, phone checks NOT RUN, the local signed
timeout (43/43 and 44/47) and the external NEXORA-099 gate open.
Roll back related presentation and assertions as a group per v9.

### Round 7 verification limits

The original WebP SHA-256 is
`e65ee5c8cff697f65a2dbaaa6ddec19170b0f0732d61a9f766b3734522788716`.
Compare only the visible toolbar and open tracking editor. The reference
does not establish CSS viewport or zoom. The app retains its shared icon,
shorter hint, field spacing and action styles. At 390 CSS pixels the measured
client width was 384 with a 6px gutter. Two 12px margins leave 360px.
Keep the earlier matrix as history. Owner visual acceptance is pending.
R06 with a physical phone keyboard remains untested. No layout change.

The 180-second budget covers the attached worker, including three builds
and both suites. The earlier bb8af88 worker exited before DB shutdown.
Both earlier a080679 attempts and this run show DB shutdown before worker exit.
Do not infer the cause of the earlier assertion or a product regression.
Keep the separate HTTP diagnostics and NEXORA-099 open for owner review.
The Round 7 owner report and filtered logs stay outside Git. The PR records
the final checkout and CI links. Default CI artifact retention is 14 days.

### Round 6 limits and provenance

Keep historical failures. The final PR report records the exact candidate,
checkout and run links after publication. Browser captures remain outside
Git. CI evidence follows the default 14-day retention policy. Physical
mobile keyboard testing and owner visual acceptance remain open. Read-only
inspection on 2026-12-29 returned protected false and no effective branch
rules. The detailed protection endpoint returned 403. Keep NEXORA-099
external and the PR in Draft. No change to runtime or enforcement.

### Round 5 verification and follow-up

Plan cdb38fd and characterization b36be28 preceded source moves abefd0c,
f96bf1c and 9f5fceb. Both reference digests still match. R5_START is the
integrated Round 4 head. Its complete loopback Retail phase reached Assignment
integration. The additional checks use the same bundle pipeline and synthetic
loopback runner. G06 also covers live Apply with an independent envelope.
The initial phone marker matched part of the synthetic UUID. A distinct
marker checks exact leakage without this collision.

The runtime graph has no new cycles. Including type imports removes the
Applied/Saved cycle. The Assignment modal/policy type cycle exists on both
heads and is outside scope. No shared contract was changed. Final command,
browser, visual, authenticated and hosted results belong to the PR head
report. Historical visual failures, physical keyboard evidence and owner
acceptance remain open. Keep Draft and VERIFICATION PENDING.

### Round 4 verification and follow-up

The v6 plan was committed as `9f84cc120115776ad5c022314f1eb440da0ab9c8`.
Implementation and tests are `66e716f78e9e280247a2650fc53aee9e5a21a30b`
and `69b931e68744a25a9c8b317542cb0fb62f1a5325`.
The latter covers selection when the old value is removed without pointer
focus transfer. Keep a surviving combobox focused.

The full K01–06, S01–05, P01–06, R01–06, U01–06 and L01–07 matrix and
the V01–20 measurement ledger accompany the PR review. The matching ZIP
and SPEC retain the same digests as Round 3. Reference and actual captures
use Inter at 1440×900 and 390×844, Chromium 156, DPR 1. The actual 390px
fixture reserves a 6px gutter. The 360px panel respects 12px margins.
Control height, palette, native Overlay, local loaded-record guidance,
advanced counts and recovery previews explain visible differences.
The narrower Customer list wraps its pager, status and selection labels.
No shared shell or token change was necessary.

Keep all prior visual failures for traceability. The owner must assess
current differences. Standalone owner WebP and physical virtual keyboard
evidence are unavailable. Keep Draft, verification pending and separate
hosted results by exact PR head. No additional round is included.

### Round 3 verification and follow-up

The [v5 plan](../design-reviews/NEXORA-100-rev-2026-12-28-wp4-v5.md)
is bound at `6e65ee913eb07e9d2c5b576df387b30e8169ba40`. Source and tests
are `1e1a66387cdaaaae39148d36ec1d54938a8d4c48`. The F09 formatter shares
the existing canonical set keys in filters.ts. It never reparses historical
tracking literals. Stateless action positions keep focus across replacement
and deletion. The applied row can shrink and long amounts and ranges wrap.

The first integrated run raced a debounced Customer response. The fixture
now holds that response while testing row availability. D05 also failed
under load when separate browser commands let the quick search timer run
before the epoch switch. The test now schedules that switch in the same
browser turn. Both cases passed on rerun. The Web suite initially observed
the repeated-value RED test while it was being added and subsequently
passed 558/558. Pager acceptance produced 18 captures. See PR #95 for
the final build, quality and hosted checks against the published revision.

Chromium 156.0.8078.79, Inter, synthetic data, 1440×900 and 390×844 at DPR 1.
Compared isolated ZIP controls and the mounted Retail fixture for V02–V15
and V19, with extra V13 invalid and V14 long decimal states. Also used
720×450 at DPR 2 to simulate 200% reflow. The 390 px interval and expanded
composite bar passed after the local CSS fix. The ZIP and application
still differ in controls, spacing, status, pager, chip colors and validation
copy. The prototype treats tabs and currencies differently. Keep the
historical visual table below unchanged. V01 and V16–V18/V20 are smoke
coverage only. Owner visual acceptance and NEXORA-099 remain open. No
change to Saved lifecycle, API, schema, dependencies or WP5.

### Round 2 verification and follow-up

The v4 plan commit is `95f383ee83108f0b4644a74a775722225fdb55a8`.
The reviewed source and tests are `a228ca5e562ac2ae40e97f8ebf0961007e6fbbfd`.
See the [test procedure](../../operations/testing.md) and PR #95 for the
final documentation commit, checked merge tree and hosted job results.
Evidence dates use UTC. Historical Round 1 runs do not qualify this change.

| Cases       | Coverage                                                                                                                                                                                                                                                                 |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| W01–W04     | Exact inclusive and open bounds, single remaining point, holes at scale, zero, large amounts, currency and compatible units.                                                                                                                                             |
| W05–W07     | Same-field days, Vietnam midnight, all eight presets, leap February, week, month and year boundaries.                                                                                                                                                                    |
| W08–W12     | Multiway intersection, exclusion, literal tracking, presence, product opposites and original indexes across collapsed criteria.                                                                                                                                          |
| VLD01–VLD07 | Registry and invalid pairs, text, signed zero, precision, scale, dates, boolean, UUID, stages, raw paste and distinct sets. The 13/98 matrix is a model test.                                                                                                            |
| VLD08–VLD12 | Replaced slots, stale and duplicate edits, 300/301 wire operands, reversal versus advisory conflict, complete UTF-8 request at 102400/102401 bytes. The injected Search adapter saw one dispatch at the limit and none over. D03 retains the separate saved Apply guard. |
| M01–M03     | Frozen nested inputs, deterministic clock, malformed historical values, canonical duplicate, dirty and warning distinctions, bounded work at 24 conditions and 300 operands.                                                                                             |
| UI01–UI04   | Per-control feedback and ARIA, internal calendar focus, invalid submit, one changed Search, page reset, committed AND, warning removal, replace at capacity, cancel and stale target after navigation.                                                                   |
| UI05–UI06   | Round 1 D02 and D04 exercise both unlink paths and stage/tab behavior. Dynamic Apply keeps preset codes, sends separate List and Detail reads and no automatic write.                                                                                                    |

Fixture corrections used an actually unsupported operator, an explicit
page size of 20 for UI06 and distinct helper names. The snapshot check
measures the bordered field combobox and the inner trigger plus its two
borders. Other controls retain the existing size assertion. No CSS changed.

The independent review prompted guards for malformed historical data,
conservative Unicode inference, input-specific feedback and an additional
adapter boundary test. Tracking preserves accents. For scripts or case
expansions without proven SQL parity the detector skips uncertain text
inferences. Server matching and preset resolution remain authoritative.
The original prototype ZIP was unavailable. V01–V20, owner visual review,
later findings and NEXORA-099 remain open. Keep WP4 partially verified
and PR #95 Draft.

### Round 1 verification and follow-up

The Round 1 source commit is `ab219ba5618303e9971973561284308d7fd198e2`.
The plan commit is `aed0ec19704e175618ac00e986119bf258f82123`. The
2026-12-28 UTC window below includes pre-commit checks on the same source
and excludes historical WP4 CI. The PR tracks the subsequent documentation
commit, GitHub merge ref and hosted results.

| Cases    | Executed behavior                                                                                                                                                                                                                                                  |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A01, A02 | Fresh and dirty saves selected the POST ID. The next PUT targeted that ID and revision while the previous record stayed unchanged. Copy from null and dirty selections preserved URL, page and active.                                                             |
| A03, A04 | Active and other targets, cancel, 100/101 code points, repeated submit, concurrent navigation and late settlement. A held write dispatched once.                                                                                                                   |
| B01–B04  | Customer, stage and tracking sets, exact price and weight, range order, presets, navigation exclusion, linkage compatibility, undo and frozen inputs.                                                                                                              |
| C01, C02 | Repeated 409s required separate reads and confirmations. The fixture observed PUT revisions 1, 2, 3. Cancel sent no further write. Rename kept typed name and latest criteria. Create instead preserved the source.                                                |
| C03      | Delete conflict, cancel, explicit new revision, unavailable target on DELETE or GET. No POST or implicit removal.                                                                                                                                                  |
| C04, C05 | Lost writes, duplicate candidates, paged List and Detail, read retry, explicit duplicate warning, invalid successes, HTTP 400/401/403/404/408/409/413/429/500/503 and exact UTF-8 envelopes at 102400/102401 bytes.                                                |
| D01, D02 | Zero Shipment Search from editor drafts or CRUD. One per changed commit, zero on identical Apply. Separate blur, pending timer, URL, stage, reset, customer scope and page size assertions.                                                                        |
| D03, D04 | Incompatible and oversized Apply retained baseline without dispatch. Failed Search retained committed criteria and disabled Share. Both unlink paths preserved state on cancel and committed once on confirmation. Positive and negative Customer cases exercised. |
| D05      | Late List and Detail after reopen, held A→B→A reads, epoch replacement during reads, timer and mutation. Old intent, active and late responses stayed out of the new dialog.                                                                                       |

The local authenticated check used Chromium 156, a synthetic OPERATOR,
two independent login sessions, Nest, Next and a fresh PostgreSQL 17.11
container with applied migrations and the restricted app role. It exercised
A01, A02, C01, C02, C03 and D02 through actual HTTP.
Fault injection and the remaining branches used the loopback Retail fixture
and native client injection. No production writes or user volumes were used.

The Retail runner captured active, reconciled Rename and uncertain POST
inspection at six viewports each. The 390×844 examples were reviewed.
The 18 synthetic PNGs and checksums stay outside Git. No new reference
comparison was possible without the original ZIP and SPEC.

The first independent review found unsafe nested response shapes (P1),
direct 404, timeout and stale empty inspection handling, and coverage gaps
(P2). The second review checked the fixes at the source commit, including
15 injected response rejections, and reported no outstanding P1/P2/P3
within Round 1. This recommends owner review only.

**Follow-up outside Round 1.** The original V01–V20 disposition and
NEXORA-099 remain open. The Next build reports the existing middleware
deprecation and Edge runtime warnings. These received no changes.
Local Docker quality remains incomplete. The first build failed TLS trust.
Using a temporary Compose build CA secret got through image builds. The
rootless VFS run was stopped during container creation at about 3 GB free
on a 32 GB disk. The isolated stack was taken down without deleting volumes.

## Visual acceptance

The prototype ran from the original ZIP and the application at the authenticated Retail route. Captures used Chromium 156, Inter, 100% zoom, device scale factor 1, desktop 1440×900 and mobile 390×844. The reference used 81 prototype Shipments. Nexora used 32 synthetic Shipments and real Customer and Preference reads, with an injected HTTP 503 for the Preference error presentation. The capture IDs identify the matching interaction states. V03 and V07 also use the supplied screenshots. Rows marked FAIL still have differences for owner review. Raw reference assets stay outside Git. Foundation publishes actual Pager and Retail fixture captures in its existing browser artifacts.

| ID  | Reference source and capture                   | Nexora region and capture                          | Difference                                                                                                        | Visual result |
| --- | ---------------------------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------- |
| V01 | `RetailPackagesView.tsx`, V01                  | Retail command deck, V01                           | Control order retained. Shell, totals and toolbar offsets reflect the Retail route.                               | FAIL          |
| V02 | `FilterEditorPopover.tsx`, V02                 | `RetailFilterPopover`, V02                         | Width 440px and radius 12px. Shared Combobox, initial focus and body height differ.                               | FAIL          |
| V03 | Editor and supplied weight screenshot, V03     | `RetailFilterPopover`, V03                         | Empty value, `kg` and disabled action present. Shared input fill, typography and height differ.                   | FAIL          |
| V04 | Editor, V04                                    | `RetailFilterPopover`, V04                         | Valid summary and navy action present. Vertical geometry differs.                                                 | FAIL          |
| V05 | Editor, V05                                    | `RetailFilterPopover`, V05                         | Error and disabled action verified. Error tone and wrapping differ.                                               | FAIL          |
| V06 | `FilterValueEditors.tsx`, V06                  | `RetailFilterPopover`, V06                         | Two radio cards with icons and descriptions. Confirmation is required before removing existing customer criteria. | FAIL          |
| V07 | Editor and supplied date screenshot, V07       | `RetailFilterPopover`, V07                         | Width 480px, eight options, orange selection. Canonical 36px controls differ from 32px reference presets.         | FAIL          |
| V08 | Editor, V08                                    | `RetailFilterPopover`, V08                         | Two date inputs and native calendars. Clear affordance and spacing differ.                                        | FAIL          |
| V09 | `FilterFieldSelector.tsx`, V09                 | SearchableCombobox, V09                            | Groups and keyboard navigation present. Search placement and option geometry differ.                              | FAIL          |
| V10 | `CustomerMultiSelect.tsx`, V10                 | `FilterCustomerOptions`, V10                       | Width 500px. Pager and status-badge styling differ.                                                               | FAIL          |
| V11 | Customer selector, V11                         | `FilterCustomerOptions`, V11                       | Selected rows offer direct removal and preserve missing IDs. Tab and row styling differ.                          | FAIL          |
| V12 | Customer selector, V12                         | `FilterCustomerOptions`, V12                       | Indeterminate state verified. Pager, status and row heights differ.                                               | FAIL          |
| V13 | `FilterValueEditors.tsx`, V13                  | `RetailFilterPopover`, V13                         | Width 480px. Count presentation and textarea spacing differ.                                                      | FAIL          |
| V14 | Editor, V14                                    | `RetailFilterPopover`, V14                         | Width 464px. Editable ISO currency covers the API's accepted codes. The prototype uses a fixed list.              | FAIL          |
| V15 | `ActiveFilterBar.tsx`, V15                     | `RetailAppliedFilters`, V15                        | Canonical amber chips and action styles differ from the prototype blue chips and red reset.                       | FAIL          |
| V16 | `SavedFiltersPopover.tsx`, V16                 | `RetailSavedFilters`, V16                          | Width 400px. Seeded record counts, metadata and row-action disclosure differ.                                     | FAIL          |
| V17 | `SavedFilterModals.tsx`, V17 create and rename | Shared Overlay, V17 create and rename              | Native modal, preview and spacing differ.                                                                         | FAIL          |
| V18 | Saved dialogs, V18 delete and conflict         | Shared Overlay, V18 delete and live HTTP 409       | Explicit recovery choices present. Conflict feedback is inline and Delete uses the standard action palette.       | FAIL          |
| V19 | Editor, V19 mobile                             | `RetailFilterPopover`, V19                         | Width 366px at 390px. Footer visible and reachable. Body height and toolbar layout differ.                        | FAIL          |
| V20 | Saved list, V20 loading, empty and error       | `RetailSavedFilters`, V20 loading, empty and error | Nexora states observed. Loading duration and row counts differ.                                                   | FAIL          |

### Implementation token mapping

| Property            | Reference                                            | Nexora mapping                                                                                                  | Difference                                                                                   |
| ------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Primary and hover   | Navy `#172B4D`, `#1E3A5F`                            | `Button` appearance `navy`, `--color-primary`, `--color-primary-hover`                                          | The existing `primary` default is orange. The added shared appearance owns the navy states.  |
| Selected and focus  | Orange `#F58A24` and pale orange                     | `--color-accent`, `--color-accent-light`, shared focus tokens                                                   | Native Radio and shared Combobox preserve their focus behavior.                              |
| Border and radius   | Slate `#CBD5E1`, 12px panel, 8px input               | `--color-border-subtle`, `--radius-lg`, `--control-border`, `--control-radius`                                  | This mapping corrects the strong-border token name in the immutable plan.                    |
| Surface and shadow  | White panel, muted footer and shadow                 | `--color-surface`, `--color-surface-muted`, `--shadow-lg`                                                       | Native modal backdrop and existing shared control fills differ.                              |
| Type and spacing    | Inter and compact controls                           | Inter, `--type-small-size`, `--type-card-heading-size` and canonical control sizing                             | Default shared controls retain 14px type and 36px height.                                    |
| Disabled and error  | Muted disabled submit and rose validation            | `--control-disabled-border`, `--control-disabled-text`, `--color-status-error-text`, `--control-invalid-border` | Validation tone and wrapping differ.                                                         |
| Scroll and position | Bounded body, accessible footer, mobile bottom inset | Shared positioned shell, native overflow and CSS Modules                                                        | Footer is outside editor-body scroll. Existing Retail shell has a different anchor position. |

### Scope and verification

- The diff contains the WP3 closure, immutable WP4 snapshots, Retail frontend, scoped shared controls, canonical documentation and regression fixtures. The pull request Files changed view lists the complete manifest.
- The editor, customer options, applied filters, linkage confirmation and saved preferences replace the legacy registry, disabled trigger and URL-owned clauses. Assignment, Sharing and table selection retain the settled-read gates. The shared control appearance has no default-consumer change.
- Backend, schema, migrations, generated SDK and dependencies remain at the merged base. Record quota remains deferred. Visual deviations require owner review, and NEXORA-099 remains an external owner gate.
- Signed PostgreSQL verification passed 43 Shipment and 47 observation tests. Authenticated local Chromium exercised typed HTTP Search, cross-page and mixed Customer selection up to 100 IDs, top-layer confirmation, saved CRUD, duplicate names, 409 resolution, literal tracking values and HTTP 413. It observed Workspace session recovery after HTTP 401, Search during a Preference 503 and recovery after a committed POST lost its response.
- The canonical Retail browser run exposed two layout regressions while adding toolbar controls. The start group wraps with enough room for a tracking code at 650 px. Empty results reserve the vertical scrollbar gutter so the sticky state remains centered in the visible scrollport. Existing refresh and loading assertions cover actual memory criteria and account for the applied filter strip.
- The local Docker wrapper reached the migrate build and failed with `ResourceExhausted` and `no space left on device` on rootless VFS. Hosted Foundation Docker verification is tracked separately.
