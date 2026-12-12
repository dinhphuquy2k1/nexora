# NEXORA-095 · Multi-Customer Shipment Sharing Reference Migration

Status: VERIFICATION PENDING
Capability: IMPLEMENTED
Verification: PARTIALLY VERIFIED

## Design Review & Reuse Decision

Task ID: NEXORA-095
Task Reference: docs/tasks/active/NEXORA-095-multi-customer-shipment-sharing.md
Classification: SIGNIFICANT
Plan revision: rev-2026-12-12-sharing-v3
Reviewed baseline: 6afcccc646721aee49f3ef9e3d867f552554e801
Design Snapshot: docs/tasks/design-reviews/NEXORA-095-rev-2026-12-12-sharing-v3.md
Design SHA-256: 3cde481c177068f062b8101c0cab30e477b620e9b1b95cd101a3d049a3fea01c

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

| Verification              | Round 3 evidence                                                                                                                                                                                                                                                                                                |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reference fixture         | 6/63/29 Retail totals and 10 Customer groups with 47 shipments, including zero. Both modes were checked in Chromium at native 200% and 400% zoom.                                                                                                                                                               |
| Authenticated application | The disposable browser journey passed on both routes, including cross-page selection, known-zero Customer, all/mixed Retail scope and row Share.                                                                                                                                                                |
| Shipment database         | Restricted-role HTTP/PostgreSQL verifies exact customer filtering, hidden and foreign cases, literal search and deterministic pages. The first run rejected an incomplete hidden-row fixture. The next run encountered the existing performance limit under concurrent local checks. A serial run passed 27/27. |
| Final checkout            | Exact-source build, screenshot archives and hosted gate results are recorded in the PR.                                                                                                                                                                                                                         |

## Review

**INDEPENDENT REVIEW UNAVAILABLE — OWNER REVIEW REQUIRED.** The
reference interaction and source self-review are distinct from an independent
approval. Exact final-head hosted checks and review disposition belong in the PR.
