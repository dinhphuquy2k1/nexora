# NEXORA-095 · Multi-Customer Shipment Sharing Reference Migration

Status: VERIFICATION PENDING
Capability: IMPLEMENTED
Verification: PARTIALLY VERIFIED

## Design Review & Reuse Decision

Task ID: NEXORA-095
Task Reference: docs/tasks/active/NEXORA-095-multi-customer-shipment-sharing.md
Classification: SIGNIFICANT
Plan revision: rev-2026-12-12-sharing-v1
Reviewed baseline: 1daea7d00d3a5b9d144b638cefaad0c0adb369fe
Design Snapshot: docs/tasks/design-reviews/NEXORA-095-rev-2026-12-12-sharing-v1.md
Design SHA-256: 0356db7f5501947fea0222c23338da35bb7b096eb066a624916f4a8e9fcfa3d2

The [versioned design](../design-reviews/NEXORA-095-rev-2026-12-12-sharing-v1.md)
records the owner reference, interaction matrix, reuse audit, integration
gaps and test-first plan.

| Component           | Existing implementations                                              | Domain owner          | Reuse alternatives                                               | Selected approach                                                    | Rationale                                                          | Risks                                       | Verification                                   |
| ------------------- | --------------------------------------------------------------------- | --------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------- | ---------------------------------------------- |
| Modal and admission | RetailPackageDialog.tsx, RetailPackageListPage.tsx and shared Overlay | Retail and Shared UI  | Extend Retail or create a separate overlay                       | Add a Retail size and admit from the accepted list session           | Retain shared focus and cross-page selection                       | Overlay race, stale query and narrow reflow | Chromium                                       |
| Customer assignment | CustomerPicker.tsx and retail-packages/api.ts                         | Customer and Shipment | Reuse SDK or duplicate single assignment controller              | Reuse picker and group expected-null writes through the existing SDK | Retain ACTIVE search and authoritative write contract              | Partial commit and unknown outcome          | Web tests and restricted-role PostgreSQL suite |
| Sharing draft       | Existing Shipment list and Customer read projections                  | Retail                | Traverse all paginated shipments or defer the missing projection | Isolated fixture supplies bounded counts, preview and result data    | Server remains the authority for prospective production activation | Incorrect counts or cross-customer data     | Pure draft tests, browser and diff review      |

## Domain invariants and Tactical DDD boundaries

Shipment owns linkage and Customer owns active eligibility. A batch writes
only through the existing transaction and its owner, Customer and Shipment
locks. Its command uses a target Customer UUID, unique Shipment UUIDs and
expected-null linkage. The frontend draft neither persists links nor grants
public visibility. A rejected, observed, confirmed or unknown outcome remains
distinct. No schema, grant, public route or SDK contract changes in this task.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

Multi-Customer Sharing has a feature-local reference workflow and isolated
acceptance harness. Production sharing is gated by authoritative data
and issuance availability. Unassigned resolution reuses Shipment Assignment.

### Canonical owners

- docs/architecture/frontend.md
- docs/operations/testing.md

### Documentation verification

- pnpm docs:check
- pnpm preflight:check

## Delivery scope

The feature and the unassigned-assignment orchestration are exercised in the
isolated Retail fixture. The existing authenticated Shipment endpoint remains
the persistence authority. Production leaves Share disabled. The scope omits
link issuance, link management and public tracking pending the server
capabilities in the design. Retail and share draft identity are keyed by
distinct Shipment and Customer UUIDs.

## Evidence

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

## Review

**INDEPENDENT REVIEW UNAVAILABLE — OWNER REVIEW REQUIRED.** The
reference interaction and source self-review are distinct from an independent
approval. Exact final-head hosted checks and review disposition belong in the PR.
