# NEXORA-095 · Multi-Customer Shipment Sharing Reference Migration

Status: VERIFICATION PENDING
Capability: IMPLEMENTED
Verification: PARTIALLY VERIFIED

## Design Review & Reuse Decision

Task ID: NEXORA-095
Task Reference: docs/tasks/active/NEXORA-095-multi-customer-shipment-sharing.md
Classification: SIGNIFICANT
Plan revision: rev-2026-12-14-sharing-v8-final
Reviewed baseline: 979378be45df1d31df427163a67131c06c04dc41
Design Snapshot: docs/tasks/design-reviews/NEXORA-095-rev-2026-12-14-sharing-v8-final.md
Design SHA-256: 729d0dc6c337939920a680fd35cfd25129ac1746eab1ff0f7a18333040366975

The [final V8 amendment](../design-reviews/NEXORA-095-rev-2026-12-14-sharing-v8-final.md)
records independently reproduced failures in group and Shipment searches,
scope confirmation after an authoritative count change, and rate-limited
Assignment. Product exposure, cross-session Assignment reservation,
exact-candidate CI, and branch governance remain merge-readiness gates.

The [v8 design](../design-reviews/NEXORA-095-rev-2026-12-14-sharing-v8.md)
records the linkage check on Retail refresh, the advisory 50-item
selection policy, and focus recovery after deadline or cancellation.
[NEXORA-096](NEXORA-096-sharing-batched-reads.md) tracks the separate batch
read proposal. The task remains verification pending for the production
exposure decision, Assignment across session boundaries, and owner
governance verification.

The [v7 design](../design-reviews/NEXORA-095-rev-2026-12-13-sharing-v7.md) records
the measured read path, preparation and modal read ownership, literal search,
production availability and the external owner merge blocker.

The [v6 design](../design-reviews/NEXORA-095-rev-2026-12-13-sharing-v6.md) records
the pre-open source, shared request ownership, trigger feedback, focus and
Assignment observation plan for Retail and both Customer entry points.

The [v5 design](../design-reviews/NEXORA-095-rev-2026-12-13-sharing-v5.md) records
the owner feedback on reference drift and chevron-only interaction, the executable
ZIP identity, the F01–F20 audit and the plan for matched visual acceptance.

The [v4 design](../design-reviews/NEXORA-095-rev-2026-12-13-sharing-v4.md)
records the owner-approved change to dismiss temporary Sharing configuration
immediately and protect unsaved Assignment choices in a centered confirmation.
It owns the current dismissal plan and reuse audit.

The [v3 design](../design-reviews/NEXORA-095-rev-2026-12-12-sharing-v3.md) records the shared entry, visual corrections and scoped Shipment reads.

The [v2 design](../design-reviews/NEXORA-095-rev-2026-12-12-sharing-v2.md)
records production admission, bounded resolution, cross-workflow recovery
and the test plan. The [v1 design](../design-reviews/NEXORA-095-rev-2026-12-12-sharing-v1.md)
retains the original interaction matrix and fixture boundary.

The owner reported that selecting actual Retail shipments left Share
disabled. On the reviewed source the production route supplied no sharing
renderer. The remediation separates configuring verified shipments from
issuing real links.

| Component           | Existing implementations                                              | Domain owner          | Reuse alternatives                                               | Selected approach                                                      | Rationale                                                    | Risks                                       | Verification                                   |
| ------------------- | --------------------------------------------------------------------- | --------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------- | ---------------------------------------------- |
| Modal and admission | RetailPackageDialog.tsx, RetailPackageListPage.tsx and shared Overlay | Retail and Shared UI  | Extend Retail or create a separate overlay                       | Add a Retail size and admit from the accepted list session             | Retain shared focus and cross-page selection                 | Overlay race, stale query and narrow reflow | Chromium                                       |
| Customer assignment | CustomerPicker.tsx and retail-packages/api.ts                         | Customer and Shipment | Reuse SDK or duplicate single assignment controller              | Reuse picker and group expected-null writes through the existing SDK   | Retain ACTIVE search and authoritative write contract        | Partial commit and unknown outcome          | Web tests and restricted-role PostgreSQL suite |
| Sharing draft       | Existing Shipment detail and Customer projection                      | Retail                | Traverse all paginated shipments or defer the missing projection | Use bounded selected-ID detail reads in Retail and richer fixture data | Fixed previews stay useful with unknown totals and inventory | Incorrect counts or cross-customer data     | Pure draft tests, browser and diff review      |

## Domain invariants and Tactical DDD boundaries

Shipment owns linkage and Customer owns active eligibility. A batch writes
only through the existing transaction and its owner, Customer and Shipment
locks. Its command uses a target Customer UUID, unique Shipment UUIDs and
expected-null linkage. The frontend draft neither persists links nor grants
public visibility. A rejected, observed, confirmed or unknown outcome remains
distinct. Round 3 adds two optional Shipment GET fields to the SDK. Schema,
grants, write contracts and public routes retain their existing behavior.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

Retail and Customer open the same configuration and preview for their
accepted selections. Both use exact Customer counts through the Shipment
read contract. Unassigned resolution reuses the Retail Assignment recovery
controller. Active-link matching, issuance and public tracking remain
deferred. Isolated fixtures exercise result and clipboard behavior.

### Canonical owners

- docs/architecture/frontend.md
- docs/architecture/api-contract.md
- docs/domains/shipments.md
- docs/operations/testing.md
- docs/architecture/reusable-components.md
- docs/architecture/design-system.md

### Documentation verification

- pnpm docs:check
- pnpm preflight:check

## Delivery scope

Retail supports fixed, all-customer and mixed scopes with verified Shipment
UUIDs. The Customer List supplies accepted Customer UUIDs and defaults to
all customer shipments, including customers with a known zero. A single
eligible Customer uses the shared configuration preview. Assignment remains
available from Retail. Active-link inventory, management, issuance and
public tracking remain deferred.

## Round 2 review dispositions

| Finding | Remediation                                                                             |
| ------- | --------------------------------------------------------------------------------------- |
| F01     | Share opens from the real authenticated Retail page.                                    |
| F02     | The normal SDK resolves selected UUIDs at a maximum of four concurrent reads.           |
| F03     | Fixed configuration stays available with unknown eligible totals and link inventory.    |
| F04     | One Retail controller reserves pending writes across assignment workflows.              |
| F05     | Conflict and unknown outcomes keep per-Shipment recovery and confirmed partial writes.  |
| F06     | Denied reads clear source and authorization loss stops further writes.                  |
| F07     | Preview and resolution use Retail's existing semantic Shipment status badge.            |
| F08     | Shared SelectButton owns the opt-in navy appearance.                                    |
| F09     | Reuse countdown follows the reference hour and day thresholds.                          |
| F10     | Preview rejects invalid or stale pages and keeps both reference next-page actions.      |
| F11     | Fixture results support copy progress, next uncopied and customer-specific manual copy. |
| F12     | A single Customer uses the existing shell in preview mode.                              |
| F13     | Pure selection updates live in the draft model.                                         |
| F14     | The bounded source reader is isolated and the existing workflow ownership is retained.  |
| F15     | Disposable authenticated Chromium acceptance is wired to the Retail M3 gate.            |

## Round 1 evidence

| Claim                           | Evidence                                                                                                                                                                                                                                                                                                                   | Date       | Result |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Reference identity              | Read executable ZIP sources. The archive's raw bytes matched the owner SHA-256 in the design. GitHub main matched the reviewed baseline.                                                                                                                                                                                   | 2026-12-12 | PASS   |
| RED                             | The focused Web test could not load the sharing draft modules on the baseline.                                                                                                                                                                                                                                             | 2026-12-12 | FAIL   |
| Draft and assignment policy     | The focused Web test passed fixed, all and mixed totals, exact reuse and expiry, batching, partial persistence responses, conflict, unknown outcome and access loss.                                                                                                                                                       | 2026-12-12 | PASS   |
| Chromium interaction and reflow | Existing Retail fixture build and shipment-sharing Chromium runner passed cross-page selection, 6/63/29 scope counts, preview, draft-only assignment and SDK transport fixture, results, copy failure and focus. Native 200% and 400% zoom measured 683 × 312 and 341 × 156 CSS px, respectively, with the footer in view. | 2026-12-12 | PASS   |
| Restricted-role PostgreSQL      | On source 70890b350b29ffa5b3bfcecadba181aaa6b6781c, a disposable PostgreSQL 17.11 cluster ran the real Shipment integration suite. All 27 checks passed, including authenticated owner scope, optimistic assignment, rollback and no-op audit.                                                                             | 2026-12-12 | PASS   |
| Retail regression harness       | On source 70890b350b29ffa5b3bfcecadba181aaa6b6781c, four existing tests failed because the isolated hook harness injects the Search draft by state position. The compatibility follow-up groups the sharing session state with selection and retains the existing assertions.                                              | 2026-12-12 | FAIL   |
| Retail regression GREEN         | `node --test apps/web/test/retail-pagination-recovery.test.mjs apps/web/test/shipment-sharing.test.mjs` passed 28/28 on the corrected tree, including all four prior failures and seven sharing tests.                                                                                                                     | 2026-12-12 | PASS   |

Chromium captured 12 workflow states and six viewport/zoom states. Manual
comparison covered the default, all, mixed, expanded, custom expiry, bulk
assignment, result, mobile and 400% screenshots. Shared controls retain
Nexora sizes, accessible picker labels and native date input formatting.
The browser evidence uses deterministic fixture data, including test results.

## V2 evidence

| Claim                        | Evidence                                                                                                                                                                                                                                                          | Result          |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| Source and assignment policy | Focused Web cases cover missing and denied details, a four-request bound, unknown inventory, malformed reconciliation, exact expiry and preview validation. The Assignment Chromium runner passed 39 scenarios, including protection in both workflow directions. | PASS            |
| Reference Chromium           | Twenty screenshots cover fixed, all, mixed, preview, settings, assignment draft, clipboard fallback, 320 px width and native 200% and 400% zoom.                                                                                                                  | PASS            |
| Authenticated Retail         | Chromium drove the built Web and API against a fresh restricted-role PostgreSQL instance. Two selections across pages, no competing overlay, fixed preview, unavailable capabilities, retry, missing and denied reads, and revoked-session masking passed.        | PASS            |
| Assignment through Share     | Six browser POST attempts on disposable fixtures established four committed linkages, partial failure, a real 409 conflict and preservation after a controlled 403. A transport failure stayed guarded across reviews and reopens with zero replay.               | PASS            |
| Local canonical Compose      | The Cloud Docker storage driver ran out of space during service creation. The hosted Foundation run is the canonical Docker evidence.                                                                                                                             | BLOCKED LOCALLY |

The actual-application screenshots and hosted job links are recorded in PR #92.

## Round 3 delivery

The [v3 design](../design-reviews/NEXORA-095-rev-2026-12-12-sharing-v3.md)
records the S01–S09 appearance changes, A01–A07 entry and selection
integration, E01–E06 scoped read policy and protected Assignment regression.
Retail and Customer share the same modal, controls, preview and draft. The
new exact Shipment filters are additive. This task retains owner visual
acceptance after automated testing.

## V4 dismissal policy

Owner approved an intentional departure from the ZIP. Temporary
configuration now dismisses directly on either route. Retail protects only
pending Customer choices in Assignment with a centered confirmation inside
the existing native Overlay. Continuing preserves the draft, field focus
and scroll position. Back and Close discard only the local Assignment
choices. Existing scope confirmations, partial commits and page-owned
Shipment recovery continue to apply.

## Round 5 reference parity

The owner requested that the compact Customer row expand from its
non-control areas and that the existing Sharing workflow match the
executable reference. The [v5 audit](../design-reviews/NEXORA-095-rev-2026-12-13-sharing-v5.md)
covers F01–F20. It binds Retail and Customer to the same control boundaries,
layout rules, count and link presentation, and contextual scope confirmation.
The replay uses the frozen ZIP lockfile and shared synthetic input data.

The brief references L01–L10 without a numbered definition. The following
labels track its stated leader review constraints.

| ID  | Constraint                                                                                     |
| --- | ---------------------------------------------------------------------------------------------- |
| L01 | Compare the executable reference with equivalent modes, data, viewport, font and clock.        |
| L02 | Keep one Sharing implementation with one draft per modal session for both entries.             |
| L03 | Keep checkbox, scope and expanded actions independent of row disclosure.                       |
| L04 | Use one native disclosure button per UUID and preserve Enter, Space and focus.                 |
| L05 | Render authoritative zero, unknown, excluded, empty-fixed and verified link states distinctly. |
| L06 | Keep bounded and fenced searches and separate filtered from effective totals.                  |
| L07 | Keep scope confirmations by their controls and expire stale requests.                          |
| L08 | Preserve v4 dismissal, in-flight protection, partial commits and unknown recovery.             |
| L09 | Keep public shared controls, server contracts, global tokens and dependency versions.          |
| L10 | Inspect matched visuals and exact-head evidence from both authenticated routes.                |

## Final V8 engineering verification

The independent review reproduced completed A results returning while a new
A request was pending after A → B → A, for both group search and Shipment
preview. It also reproduced a clickable global scope confirmation after an
authoritative count conflict disabled the normal All control. The same
review found that a typed 404 was published as a complete scoped search,
and a 429 from a POST or reconciliation GET could be followed by another
Assignment POST. The amended candidate cleared all of these checks in
controlled Chromium and pinned Node. Existing Customer read reconciliation
invalidated a held Sharing request after a status mutation on both Customer
entry points.

The final review keeps this task VERIFICATION PENDING. The working product
offers configuration without publication and needs an owner exposure decision.
Durable Assignment replay protection across page and Workspace session
boundaries remains open. NEXORA-096 owns the separate read aggregation
proposal. GitHub reported `main` as unprotected with no required contexts.
Full protection details returned HTTP 403, so the owner must verify the
effective review, checks, stale-approval and bypass policy.

## Engineering leader review gates

The reviewed PR source is `26d99008b0851196283a53f0ad81d9300ef55c06`.
[Foundation development-quality](https://github.com/dinhphuquy2k1/nexora/actions/runs/49105616425/job/151053706920)
logged `f5049280e25d16292445592c5a62aff73f716a51` from
`git log -1 --format=%H`. Its two parents are the reviewed base
`1daea7d00d3a5b9d144b638cefaad0c0adb369fe` and the PR source above.
[Preflight](https://github.com/dinhphuquy2k1/nexora/actions/runs/49105616461)
and [Sync PostgreSQL](https://github.com/dinhphuquy2k1/nexora/actions/runs/49105616450)
completed successfully for that source.

- **Product and governance remain open.** The Product Owner must choose
  exposure, a configuration-only name, or gating until issuance. GitHub
  reports `main` as unprotected with no required contexts and returned HTTP
  403 for the detailed protection read. The owner must verify effective
  checks, approval policy, stale approvals and bypass. Keep PR #92 draft.
- **Preparation.** Advise batches of up to 50 selected Customers or Retail
  Shipments. The reviewed authenticated delayed Retail 50-distinct run
  used 150 GETs and took 10.916 s. Retail 100-distinct hit 20 s. The
  timeout returns focus and retains every selected UUID for retry or editing.
  The 50-item guidance is advisory and the reported observations are not a
  service-level guarantee.
- **Assignment.** Reservations are registered before POST. An unresolved
  write stays blocked across dialog dismissal and reopening while the
  Retail controller and Workspace epoch survive. Readback that observes
  the target or a changed relationship reconciles the reservation. An
  unknown transport outcome with the original linkage still present
  remains blocked. Epoch reset clears the in-memory map and a Retail
  controller remount creates a new map. The API locks the Shipment row
  and compares the expected Customer. The real HTTP optimistic-write
  regression verified one success and one 409 for competing expected-null
  requests. Cross-session prevention of duplicate POST dispatch is open.
- **Scoped read performance.** With the restricted `nexora_app` role on
  PostgreSQL 17.11, a synthetic population contained 100,000 Shipments,
  200,000 item rows, 1,080 Customers, and 3 owners. In 25 warm samples per
  workload while local builds were active, a 167-Shipment Customer count
  read measured 66/131 ms median/p95, and an 8,609-Shipment count measured
  85/206 ms. The heavy Customer's filter matched 1,407 Shipments, with
  page-one reads at 1,183/2,057 ms. Filtered pages preserved totals and
  disjoint IDs. The filtered count plan scanned all 200,000 item rows
  and took 412 ms in one EXPLAIN ANALYZE. A four-request same-owner
  search cohort encountered Prisma's 5 s transaction timeout. In a quieter
  repeat, the count p95 values were 67 ms and 33 ms. The heavy filter's
  single-request p95 was 303 ms. Four-request same-owner and mixed-owner
  cohorts both completed 28/28, with p95 values of 1,082 ms and 668 ms.
  This is synthetic, contention-sensitive evidence. Recheck the plan and
  lock wait as part of NEXORA-096 before approving a backend contract.
- **Visual evidence.** The reviewed source's
  [Retail and Customer Sharing screenshots](https://github.com/dinhphuquy2k1/nexora/actions/runs/49105616425/artifacts/16672888395)
  cover the authenticated first Configure frame and prep and partial states.
  The candidate's Chromium fixture separately captured native 200% and
  400% zoom. On the candidate's production Web build, real API and
  disposable PostgreSQL, authenticated Chromium captured normal and held
  preparation, a real 20-second timeout, cancel and retry, a hidden row
  in a partial selection, a Customer with zero Shipments, 390 px mobile,
  and lazy preview loading and settlement. The Share button held its
  bounds while preparing. Preview kept the same open dialog while the
  scoped read settled. Two authenticated tabs exercised the competing
  200/409 writes and the notice after a selected Shipment was relinked.

## Round 6 prepare Sharing before opening

The accepted Retail or Customer selection now starts a feature-owned
preparation with a captured trigger and page admission. Only that button
shows busy feedback. The page opens Sharing once with usable data after
revalidating ownership. Unusable initial reads leave selection and retry
on the list. Usable partial reads keep their existing limitations.
Retail observes returned linkage through its existing Assignment
controller before opening. Focus restores to the actual trigger or the
list heading. Preview and search continue to load on demand.

The Round 6 canonical owners are the frontend architecture and testing
guide. There is no Round 6 change to the public UI, SDK, API, schema,
domain, token or dependency contracts.

## Round 7 Sharing stability and maintainability

Preparation has a 20-second operation budget, explicit cancellation and
typed read-failure handling. A four-slot coordinator owns actual GET dispatch
for preparation, refresh, preview and group search. Current unfiltered preview
observations reconcile eligible counts from one source. A contradiction with
selected Shipment linkage or identity requires refresh. Fixed Shipment search
uses each raw tracking code and raw item name, while Customer identity search
continues to fold accents. Production Configure explains that issuance is
unavailable. Retail Assignment continues to own its real write and recovery.

The Retail presentation owners are `retail-packages/row.ts` and
`retail-packages/RetailShipmentStatusBadge.tsx`. The Customer and Retail SDK
adapters, Workspace transport, native Overlay, Button and Assignment policy
are reused. No component rewrite or shared package transfer is required.

**EXTERNAL MERGE BLOCKER — OWNER ACTION REQUIRED.** GitHub reported
`main` as unprotected, an empty read-visible rule set and insufficient
permissions for protection details. Effective protection remains unverified.
The owner must verify protection and anti-bypass settings on `main`, the
required workflow names, required review and stale-approval policy before merge.

### Round 7 workload evidence

Authenticated Chromium against a production Web build, live SDK/API and
synthetic data on disposable PostgreSQL 17.11. Baseline
`a16e671b792145f4cb2cf0fb1c6e75a8e6e8ba4c` and the V7 read implementation
were sampled once per matrix cell. The recorded metric is click-to-first
Configure. All completed workloads issued distinct requests. Peak counts for
a workload matched between builds. Browser latency was injected at the
request boundary. Percentiles and server lock wait times were not measured.

| Workload                   | Size | GETs | Peak | Normal ms, before → candidate |            +250 ms per GET, before → candidate |
| -------------------------- | ---: | ---: | ---: | ----------------------------: | ---------------------------------------------: |
| Customer                   |    1 |    2 |    1 |                     150 → 169 |                                      572 → 739 |
| Customer                   |   10 |   20 |    4 |                     351 → 485 |                                    1735 → 1785 |
| Customer                   |   20 |   40 |    4 |                     599 → 549 |                                    2862 → 3016 |
| Customer                   |   50 |  100 |    4 |                   1238 → 1236 |                                    7333 → 7558 |
| Customer                   |  100 |  200 |    4 |                   2152 → 3277 |                                  14701 → 15118 |
| Retail, one customer       |    1 |    3 |    1 |                     125 → 107 |                                      865 → 907 |
| Retail, one customer       |   10 |   12 |    4 |                     256 → 230 |                                    1421 → 1486 |
| Retail, one customer       |   50 |   52 |    4 |                     684 → 926 |                                    4298 → 4465 |
| Retail, one customer       |  100 |  102 |    4 |                   1389 → 1696 |                                    7975 → 8415 |
| Retail, distinct customers |    1 |    3 |    1 |                     112 → 104 |                                      859 → 881 |
| Retail, distinct customers |   10 |   30 |    4 |                     459 → 422 |                                    2699 → 2807 |
| Retail, distinct customers |   50 |  150 |    4 |                   1706 → 1782 |                                  11117 → 12352 |
| Retail, distinct customers |  100 |  300 |    4 |                   3369 → 4017 | 21543 → 20 s deadline, 256 distinct dispatched |

Customer uses `2C` GETs and Retail uses `S + 2C`. An exclusive owner lock
continues to protect the backend Shipment read transaction. It limits the
benefit of parallel client requests. This is a bounded-deadline operating
observation. A separately designed batch or aggregate read remains outside
the frontend change.

Application probes reproduced silent unconfirmed 401 in the baseline. The
candidate shows safe feedback and preserves the Workspace route. HTTP
403/404/500/503 show appropriate feedback. In the ten-customer 429 probe,
only four reads were dispatched. Cancellation at each of the two production
read stages retains selection, geometry and focus. A preview updated 101 to
103 eligible shipments, and the filtered two rows left the effective total
at 103. Focused tests cover cancelled queue entries, abort-ignoring transport
settlement, stale generations and the same-total changed-identity conflict.

The independent code review found and rechecked the count identity, focus,
live announcements and search threshold fixes. Exact HEAD verification and
owner visual acceptance are tracked in PR #92.

## Evidence

| Claim                             | Evidence                                                                                                                                                                                                                               | Date       | Result |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| V8 browser and Web                | Production build, 506 Web tests, isolated Chromium and authenticated Chromium scenarios passed. The reviewed source also reproduced deadline focus loss and premature draft reuse after a linkage change.                              | 2026-12-14 | PASS   |
| Review-gate PostgreSQL            | Shipment integration passed 27/27 after running separately from image builds. Includes owner isolation, hidden Shipment behavior, filtered pagination and literal Customer-scoped search.                                              | 2026-12-14 | PASS   |
| Reference fixture                 | Chromium verified 6/63/29 Retail totals and 10 Customer groups with 47 shipments, including zero. Both modes passed native 200% and 400% zoom.                                                                                         | 2026-12-12 | PASS   |
| Authenticated application         | The disposable browser journey passed on both routes, including cross-page selection, known-zero Customer, all/mixed Retail scope and row Share.                                                                                       | 2026-12-12 | PASS   |
| Shipment database                 | Restricted-role HTTP/PostgreSQL verifies exact customer filtering, hidden and foreign cases, literal search and deterministic pages. The focused suite passed 27/27 on a serial run.                                                   | 2026-12-12 | PASS   |
| Workspace quality                 | `pnpm quality` passed 1,356 tests with no failures, typecheck and production build.                                                                                                                                                    | 2026-12-12 | PASS   |
| V4 dismissal RED                  | The focused Chromium close assertion failed on the reviewed HEAD because edited configuration stayed open with an inline discard prompt.                                                                                               | 2026-12-13 | FAIL   |
| V4 dismissal GREEN                | The Chromium fixture passed direct close on both entries, Assignment confirmation and both discard paths, focus containment, retained scroll, mobile and native 200% and 400% zoom.                                                    | 2026-12-13 | PASS   |
| V4 focused contracts              | The existing Sharing and Web form-control test files passed 26/26.                                                                                                                                                                     | 2026-12-13 | PASS   |
| V4 authenticated browser          | The built Web and API passed both Sharing entries against disposable PostgreSQL. Retail blocked in-flight dismissal and preserved a partial commit and unknown-outcome recovery after discard. Customer generated no Assignment POST.  | 2026-12-13 | PASS   |
| V5 row RED                        | The reviewed build's disclosure remained closed after a Chromium pointer click on the Customer name.                                                                                                                                   | 2026-12-13 | FAIL   |
| V5 executable comparison          | The supplied ZIP matched its SHA-256, installed from its bundled frozen lockfile, built and ran in Chromium. Equivalent Sharing fixtures were captured at 1366 × 768 with the same inputs, Inter and clock.                            | 2026-12-13 | PASS   |
| V5 local Chromium                 | Both entry modes passed the pointer and keyboard row matrix, contextual scopes, counts, conditional search, v4 dismissal and 200%/400% zoom.                                                                                           | 2026-12-13 | PASS   |
| V5 local authenticated acceptance | Retail and Customer passed against disposable PostgreSQL. Retail kept partial commits and zero unknown-write replays. Customer retained selection across pages and displayed authoritative zero and positive results.                  | 2026-12-13 | PASS   |
| V6 initial preparation RED        | On the reviewed HEAD, holding the initial response left an open modal without configuration. Reproduced through Retail toolbar, Customer toolbar and Customer row using authenticated Chromium.                                        | 2026-12-13 | FAIL   |
| V6 authenticated preparation      | The deferred response passed through Retail toolbar, Customer toolbar and row Share on the built application. Geometry remained stable from first configured frame to settled frame. The nine-customer selection used 18 scoped reads. | 2026-12-13 | PASS   |
| V6 reservation and focus          | The isolated Chromium fixture rejected a late failure without clearing the next operation, restored focus to the heading when the trigger became hidden, and ignored late success after a session change.                              | 2026-12-13 | PASS   |
| V6 broad quality first pass       | Two VM-based list test harnesses opened production React or CSS dependencies without their established stub or loader. The test harness follow-up retains their existing measurements and admission assertions.                        | 2026-12-13 | FAIL   |
| V6 Workspace browser first pass   | The application test identified the idle Customer-row Share as the existing busy-capable status control. Share now exposes its busy attribute only while preparing. The status button probe remains unchanged.                         | 2026-12-13 | FAIL   |

The first database run rejected an incomplete hidden-row fixture. The second
hit the existing performance limit during concurrent local checks. The final
screenshot archives and hosted gate results are recorded in PR #92.

## Review

The following disposition belongs to Round 6.

**INDEPENDENT REVIEW UNAVAILABLE — OWNER REVIEW REQUIRED.** The
preparation, reference interaction and source self-review are distinct from an independent
approval. Exact final-head hosted checks and review disposition belong in the PR.
