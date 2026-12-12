# NEXORA-092 · Retail visual fidelity follow-up

Status: VERIFICATION PENDING
Capability: IMPLEMENTED
Verification: PARTIALLY VERIFIED

## Scope

Align the Retail selection controls, Customer unlinked hint, header actions
and footer with the supplied PO references. The Shipment list continues to
show provider-only tracking metadata.

## Design Review & Reuse Decision

Task ID: NEXORA-092
Classification: SIGNIFICANT
Plan revision: rev-2026-12-11-retail-review-v2
Reviewed baseline: a90c65f1a4b1376eeb9025f39db0c622f9e35bfb
Design Snapshot: docs/tasks/design-reviews/NEXORA-092-rev-2026-12-11-retail-review-v2.md
Design SHA-256: 9662a03e9e429d16a7e9c2bdac244fe352e188d75a0a949f4c6b210682c0b165

| Component        | Existing implementations                                | Domain owner             | Reuse alternatives                        | Selected approach                          | Rationale                                  | Risks                   | Verification                   |
| ---------------- | ------------------------------------------------------- | ------------------------ | ----------------------------------------- | ------------------------------------------ | ------------------------------------------ | ----------------------- | ------------------------------ |
| Checkbox and dot | Shared Checkbox and Retail CustomerCell CSS             | Shared UI and Retail     | Add shared variant or style locally       | Native checkbox and feature decorations    | One native input and valid unlinked branch | Focus and mobile        | SSR and CDP                    |
| Tracking         | Retail row projection and Shipment summary DTO          | Shipment read and Retail | Read label from contract or show provider | Provider only                              | Scoped response lacks connection metadata  | Misattributed accounts  | DTO and rendered tracking      |
| Deck and footer  | ListCommandDeck, Button, Pager and controlled selection | Retail                   | Add toolbar/state or reuse existing       | Reuse deck slots, pager, and accepted read | One scope and count source                 | Wrap or stale breakdown | CDP by viewport and read state |

The [visual comparison and reuse audit](../design-reviews/NEXORA-092-rev-2026-12-11-retail-visual-follow-up-v1.md)
records scope, invariants, risks and the verification plan.

The [strict review plan](../design-reviews/NEXORA-092-rev-2026-12-11-retail-review-v2.md)
records the membership, reflow and accessibility checks on the reviewed HEAD.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

Retail gives the native Checkbox separate dark and light appearances. The
command deck shows two count-aware disabled bulk placeholders. The footer
uses only an accepted page for the off-page breakdown, and the unlinked
customer label has a presentation-only dot.

### Canonical owners

- docs/architecture/frontend.md
- docs/architecture/design-system.md
- docs/operations/testing.md

### Documentation verification

- pnpm docs:check
- pnpm preflight:check

## UI-02B — DEFERRED: AUTHORITATIVE ACCOUNT METADATA NOT AVAILABLE

The DTO, SDK and owner-scoped Shipment read contain the provider label source
but no account display name or connection key. Tracking keeps the provider
line with truncation and a title. The Shipment read-model maintainer owns
[NEXORA-093](NEXORA-093-shipment-carrier-account-projection.md), which tracks
the scoped association and acceptance criteria.

## Evidence

| Claim                               | Evidence                                                                                                                                                                                                                                         | Date       | Result |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- | ------ |
| Reference provenance                | Verified the supplied ZIP SHA-256 and compared the two PO images to rendered baseline desktop and mobile.                                                                                                                                        | 2026-12-11 | PASS   |
| Baseline Retail Node                | Five existing Retail suites passed 91/91 on a source tree identical to ff547f0.                                                                                                                                                                  | 2026-12-11 | PASS   |
| Follow-up RED                       | Four new rendered/SSR expectations failed against ff547f0 for tracking metadata title, unlinked dot, deck actions and accepted-page summary.                                                                                                     | 2026-12-11 | FAIL   |
| Follow-up GREEN                     | Focused Retail presentation suites passed 15/15 after implementation. Retail Node passed 188/188 and Shared UI passed 54/54.                                                                                                                     | 2026-12-11 | PASS   |
| CSS token policy RED                | Hosted Foundation 48744596433 rejected local checkbox aliases and incorrect semantic token roles in the Web suite.                                                                                                                               | 2026-12-11 | FAIL   |
| CSS token policy GREEN              | Replaced the aliases with existing surface, border and foreground tokens. The unmodified form-control contract suite passed 12/12.                                                                                                               | 2026-12-11 | PASS   |
| Strict review RED                   | On a90c65f duplicate rows counted as three current-page selections out of two selected IDs. An explicit false flag counted as selected. Chromium rendered a 325px document at 320 CSS px with 100 selected and a 1.48:1 unchecked body boundary. | 2026-12-11 | FAIL   |
| Selection and token checks          | The two actual-page membership regressions passed after the fix. The existing control token suite passed 12/12.                                                                                                                                  | 2026-12-11 | PASS   |
| Checkbox contrast and narrow reflow | Chromium measured a 3.59:1 enabled body boundary and 3.08:1 white mark. With 100 selected at native 400% zoom, the bulk button ended at x286 inside the x302 deck edge. Automated CDP exercised 1,000 IDs at 320 CSS px.                         | 2026-12-11 | PASS   |
| Narrow search RED                   | At 320 CSS px, Chromium on 2e8a2a9 measured 16px of typing space next to the disabled filter, against 86.84px for a normal fixture tracking code.                                                                                                | 2026-12-11 | FAIL   |
| Narrow search GREEN                 | The same Chromium probe measured 198px of typing space after the Retail search field wrapped.                                                                                                                                                    | 2026-12-11 | PASS   |
| Zoomed toolbar RED                  | Native 200% Chromium zoom on 00060ba left Search 51px of typing space at a 650 CSS px viewport because the toolbar-end controls competed for the row.                                                                                            | 2026-12-11 | FAIL   |
| Zoomed toolbar GREEN                | With the toolbar allowed to wrap when its own row is constrained, Chromium native zoom measured 233px at 200% and 203px at 400% for the search value.                                                                                            | 2026-12-11 | PASS   |

## Release review

The supplied PO brief records the disabled actions and permits removing the
disabled Create placeholder. The full-diff technical self-review found no
blocking Retail issue. The existing list controls and browser assertions
remain the owners of the selection, focus, pagination and reflow behavior.

[Foundation attempt 3](https://github.com/dinhphuquy2k1/nexora/actions/runs/48961393556)
passed the Release Retail browser checks on 2026-12-12 at 10:43:36 UTC (workflow
completion). It tested source `2eb90ad873870153a30e5b259a7622ad0773c90e`
at merge checkout `211b113f5fb2193b4660cc25ef17ceb2769459fd`. The
[NEXORA-094 verification checkpoint](NEXORA-094-retail-customer-assignment.md#pre-merge-verification-checkpoint)
retains the run details and earlier failed attempts. Final-head checks are
tracked in [PR #91](https://github.com/dinhphuquy2k1/nexora/pull/91).

**INDEPENDENT REVIEW UNAVAILABLE — OWNER REVIEW REQUIRED.** GitHub had no
submitted review or review thread at the pre-merge checkpoint.
