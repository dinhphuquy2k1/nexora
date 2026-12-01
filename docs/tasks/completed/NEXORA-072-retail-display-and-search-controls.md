# NEXORA-072 — Retail display and shared search controls

Status: COMPLETED
Capability: IMPLEMENTED
Verification: VERIFIED

## Scope

Owner presentation-only task: integer Retail list/mobile values with exact detail,
shared SearchInput for Retail/Picker/Customer, sticky optional index plus tracking,
row-hover synchronization and existing native/CDP production verification.
No API/SDK/database/business/query/auth/ENV/dependency/CI-routing changes.

## Design Review & Reuse Decision

Task ID: NEXORA-072
Classification: SIGNIFICANT
Plan revision: rev-2026-11-29-retail-display-and-search-v1
Reviewed baseline: 6dbe5364b3ceee967c4701801c2464fcf1c28655
Design Snapshot: docs/tasks/design-reviews/NEXORA-072-rev-2026-11-29-retail-display-and-search-v1.md
Design SHA-256: 17a9bc2dc6cee18f118da7606adb54a79efca9ce8e3adde035723292dceae104

Full read-only inventory, reuse matrix, selected interfaces, conditional measured
sticky decision, alternatives, risks and verification are frozen in the formatted
v1 snapshot above before production/test edits. Presentation feature, no new business aggregate or VO.
Existing format parts/grouped, TextInput/Button/ControlSize, Retail table/registry,
Node tests and Chromium/CDP harnesses are selected reuse owners. Baseline runtime
inspection/build outputs use owned temporary memory-backed paths because disk is low.

| Field                    | Decision                                                               |
| ------------------------ | ---------------------------------------------------------------------- |
| Component                | Numeric presentation, shared search composition, feature sticky layout |
| Existing implementations | Retail format.ts/row.ts/Table; ui Controls; existing browser helpers   |
| Domain owner             | TierA ui and TierC Retail/Customer presentation                        |
| Reuse alternatives       | Extend existing owners versus generic parser/form/table framework      |
| Selected approach        | Exact/integer mode, native controlled composition, local sticky helper |
| Rationale                | Preserve data precision, query semantics and canonical design system   |
| Risks                    | CSS order, refs/clear, table expansion, layering and regression oracle |
| Verification             | Meaningful RED/GREEN, compiled geometry, exact-head full Foundation    |

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

Search API/spacing, Retail list presentation and sticky contract; closes merged071
technical/audit deliverable and transfers original external gates to PLANNED073.

### Canonical owners

Design system, reusable components, frontend and testing; closure071/073 and058 links.

### Documentation verification

Existing docs/preflight/format and source-bound CI; all operational actions remain out of scope.

## Evidence

Planning and implementation evidence are recorded below. PR71 receipts establish
closure only; final exact-source hosted acceptance for072 remains pending.

| Claim                                    | Evidence                                                                                                                                                                                                                                                                     | Date       | Result |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Baseline and planning identity inspected | git fetch origin/main6dbe536, PR71 merge/API receipts verified, clean initial tree, no open PR, IDs072/073 absent from active/completed/snapshots; branch fix/retail-display-and-search-controls created from main. Planning/transfer evidence only, no UI/live verification | 2026-11-29 | PASS   |

## Recorded implementation plan

1. First commit9365c3b closes merged071 technical/audit scope, preserves its historical
   evidence/snapshot, repairs links and transfers original live gates to PLANNED073.
2. Read-only production/fixture baseline; record normal direct/navigation measurements
   separately from actual shared-CSS reordering. Preserve parser/exact detail and
   native control/query/column state contracts. Freeze v1 (Prettier before SHA).
3. Add meaningful numeric, native search contract/type and geometry/cascade/sticky/
   hover RED; do not call missing-import or setup errors RED. Use existing renderer/CDP.
4. Implement exact/integer formatting and explicit contexts; shared native composition
   and three migrations; local sticky classes/one offset/row-background source.
5. Extend current fixture and protected production-browser helpers; cover viewport,
   presets/visibility, native pointer, token overrides, interactions and restoration.
6. Update four canonical docs, run requested checks, independent review, push/create
   exact-title PR, wait canonical final-source CI and update PR receipts. No merge.

## Initial observations and inspection re-plan

Production baseline build PASS on pinned Node24.19.0/pnpm10.34.6, actual Next Web
with synthetic loopback API (no genuine auth/live acceptance claim). Normal direct
and client-navigation Retail/Customer clearance9px, picker5px, including1px border;
normal-load overlap NOT reproduced. Shared/feature padding specificity remains
source-order-sensitive and must be tested by relocating actual compiled shared CSS.
Default overflow widths1440/1280/1024/768: index40/static, tracking left0 after
scrollLeft200. Preset/visibility/sidebar measurement will decide observer need.

Initial inspection setup failures are retained separately: relocating Next output
required a task-local node_modules link (missing runtime module caused500, resolved
without production change). Temporary CDP hover inspection timed out because it
assumed data-column on ordinary body cells and first tbody row was a data row.
After repeated unresolved utility attempts, stopped that path and re-planned:
select explicit data-package-id row, resolve column by header, validate outside
animation-frame callbacks and persist independent measures before hover. No setup
failure is used as meaningful UI RED; no timeout/assertion is relaxed.

| Claim                     | Evidence                                                                                                                                                                                                                     | Date       | Result |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Baseline production build | API_INTERNAL_URL=synthetic loopback pnpm --filter @nexora/web build exit0; actual Next16.3.8 output in owned /dev/shm; normal route inspections recorded /tmp/nexora072-baseline-measurements.json; no product files changed | 2026-11-29 | PASS   |
| Inspection setup failures | Initial relocated-output module lookup and temporary CDP hover selector/callback timeouts; /tmp/nexora072-baseline-inspection.log; excluded from meaningful RED, re-plan above                                               | 2026-11-29 | FAIL   |

## Acceptance checklist

- [x] Integer list/mobile weights and all monetary columns; exact detail retained.
- [x] Unsafe strings, negative zero, null/currency/unit and immutable DTO semantics.
- [x] Shared SearchInput exported without new dependency; native ref/events/props.
- [x] Retail/picker/customer geometry, clear/focus/state and exact query behavior.
- [x] Actual production direct/navigation and late-shared-CSS/token override checks.
- [x] Optional sticky index/tracking offsets, presets and header/body/skeleton parity.
- [x] Opaque synchronized hover, real pointer/stacking/copy/detail interactions.
- [x] Canonical docs and unchanged backend/API/DB/query/auth/config/CI boundaries.
- [x] Meaningful RED/GREEN, requested quality and independent review.
- [ ] Full exact-source hosted mandatory CI; source/merge/run/job/attempt receipts.

## Domain Invariants and Tactical DDD boundaries

No new business domain, Aggregate, Value Object, repository or domain service is
introduced. Nexora Shipment ownership, exact transport/storage precision, API/SDK,
Sync fences and operational authorization remain unchanged. This task is presentation
or planning-only acceptance ownership; it cannot authorize provider/runtime mutation.

### Measured implementation decisions before code

Actual compiled shared stylesheet reinserted after feature CSS reproduces negative
clearance: Retail -15px, Picker -11px, Customer -15px; normal direct/navigation remains
9/5/9px with1px border. This establishes source-order fragility, not a normal-load
reproduction. Inspector setup now selects actual data rows and rejects invalid
selectors outside animation callbacks. Baseline hover shows row changing toward
subtle while sticky tracking stays white; final regression waits actual transitions.

Measured Basic/All/Default at1440/1280/1024/768: every overflowing state has index
width40px. Basic1440/1280 expands index50/43.015625px without horizontal overflow;
natural flow still positions tracking adjacent. Choose configured width CSS property,
no observer/scroll listener; verify expanded/non-overflow geometry and sidebar states
in final browser coverage. Hidden index sets property0 immediately. No widths changed.
Search accessories align inside existing1px input border, so measured content-gap is
exactly space2/space1 (8/4px), including under icon overrides. No new sizing map.

## Implementation and verification delta

Numeric exact remains the default; list/mobile opt into integer and detail explicitly
selects exact. Lexical truncation preserves unsafe-sized digits, currency/null/unit
and immutable source data. Shared SearchInput reuses native TextInput/Button and
ControlSize; three consumers retain their original handlers/query/refocus behavior.
Local sticky helper covers optional index, tracking, header/body/skeleton; one opaque
row variable synchronizes hover. Registry widths/order/presets remain unchanged.

Meaningful RED commands: node --test apps/web/test/retail-shipment-model.test.mjs
(new matrix3 FAIL, old8 PASS); node --test /tmp/nexora072-browser-red.test.mjs
(measured baseline5 FAIL: three negative late-CSS clearances, static index and
white sticky hover). Baseline JSON was measured from actual production, not a
fabricated DOM. Missing-component interface errors are not meaningful RED.
GREEN targeted numeric/Search14, related suites75, sticky2 and UI typecheck PASS.
Full UI tests PASS. Full Web initially failed two existing token-policy tests due
new private variables; constrained owner/declaration bindings and a CSS default
resolve them (15 token tests PASS), without a broad token allowlist.

Task-added browser setup/assertion corrections retained: CSSOM rule traversal must
inspect self before empty cssRules; production synthetic detail GET must preserve
HTTP shipment envelope; detail intentionally spaces VND suffix; old loading left0
oracle must now equal visible index width. No timeout, product assertion or genuine
auth/empty-read coverage was removed. Local synthetic API is not auth/live proof.
Pager browser PASS (16 captures), standard/compact gaps8/4 in both stylesheet orders
and icon24px override with exact value/priority restore; all sizes/ref/maxLength/native
clear and custom clear focus covered. Actual production sticky/numeric stages PASS;
full Retail fixture and requested broader checks remain pending at this checkpoint.

Independent read-only review by delivery_review: no concrete P1/P2/P3 in source
numeric/search/sticky implementation or tests; delivery/CI not yet verified. Four
canonical docs now describe public composition, contexts, layering and test ownership.
Local Docker quality NOT RUN: root disk57MiB and only existing postgres image present;
no owner images/volumes were removed. Task-owned production output and browser profiles
use /dev/shm; canonical hosted Foundation remains mandatory, no routing change.

### Full local browser and final review

Retail actual compiled production plus isolated fixture browser PASS, including all
existing seven-tab/read-state/refresh/pagination/page2 native-dialog/history/error/
abort assertions. Numeric fixture check runs on a clean page1 after preserving the
existing page2 proof; assuming the fractional row on page2 was a task checker error,
not product failure. Skeleton geometry passes before/after horizontal scrolling.
Full Web412 and UI40 tests PASS. Frozen offline install, lint, docs and preflight PASS.
Independent final-delta read-only review reports no P1/P2/P3; quality/hosted receipts
remain separate mandatory delivery evidence. See [evidence](../evidence/NEXORA-072/README.md)
and its baseline JSON and local screenshot manifest (working-tree provenance explicit).

### Final local quality receipt

Pinned pnpm quality exit0: format, lint, preflight, docs, workspace typecheck, all
script/workspace unit tests, reproducible contracts and workspace builds PASS.
Commands used task-owned TMPDIR/TURBO_CACHE_DIR in /dev/shm and synthetic loopback
API_INTERNAL_URL; NODE_ENV=production. Turbo emitted a cache-archive warning for the
memory-backed Next symlink (no check failure). The original ignored .next directory
was preserved by rename, then restored byte-for-byte after terminating owned Web/API
processes. No symlink/output is staged. Frozen install exit0, no lock/dependency change.
Final docs/format/preflight checks run after this receipt; exact-source hosted CI is
still pending and must be recorded in PR metadata, not inferred from local success.

## Closure after merge — 2026-11-30

PR72 merged at2026-11-29T22:57:51Z (2026-11-30 Asia/Saigon), merge
7c2f3bc05e0754ea5ae067246b8892163ecca45d, source
ab9abbc24c58985d9e113c1854cd8a6eee937c66. Git tree equality verified between merged
main and tested source. Preflight46283003295/job141409189363 and
Foundation46283003268 attempt1 PASS on actual checkout
0565c793ca8ac9ff439a47f86c43f1e02a269736; fast141409189453,
development141409189173, release141409189421 and gate141413405121 success;
sequential skipped, Sync Targeted not triggered by paths. Runtime/browser, migrated
integration, Pager/filter, HMR/drift and persistence passed; no rerun/merge action by
agent. Hosted Retail artifact15319495798 manifest matches checkout,132 ADMIN captures;
representative actual production and sticky images were opened during delivery.
Historical FAILs, pre-push checklist and immutable v1 bytes remain unchanged. The
P3 vertical-scroll assertion weakness is carried into NEXORA-074's explicit real
scroll verification, not silently reclassified as historical stronger coverage.
NEXORA-073 stays PLANNED with its original unexecuted live gates.

| Claim                           | Evidence                                                                                                                                                                                                                          | Date       | Result |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Merged presentation task closed | PR72 merge7c2f3bc, sourceab9abbc; tree equality exit0; Preflight46283003295 and Foundation46283003268 attempt1/native gate PASS on checkout0565c793, jobs above; https://github.com/dinhphuquy2k1/nexora/actions/runs/46283003268 | 2026-11-30 | PASS   |
