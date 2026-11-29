# NEXORA-072 — Retail display and shared search controls

Status: PLANNED
Capability: PLANNED
Verification: NOT VERIFIED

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

Initial closure/planning checkpoint; full inventory, reuse matrix, selected
interfaces and immutable formatted design snapshot will be recorded before any
production/test edit. Presentation feature, no new business aggregate or VO.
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

No implementation verification yet. Baseline/main, task IDs072/073 and branch inspected;
PR71 merge/source/CI receipts establish closure only, not new UI acceptance.

| Claim                                    | Evidence                                                                                                                                                                                                                                                                     | Date       | Result |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Baseline and planning identity inspected | git fetch origin/main6dbe536, PR71 merge/API receipts verified, clean initial tree, no open PR, IDs072/073 absent from active/completed/snapshots; branch fix/retail-display-and-search-controls created from main. Planning/transfer evidence only, no UI/live verification | 2026-11-29 | PASS   |
