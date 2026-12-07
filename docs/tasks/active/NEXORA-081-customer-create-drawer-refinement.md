# NEXORA-081 · Create Customer drawer refinement

Status: VERIFICATION PENDING
Capability: IMPLEMENTED
Verification: PARTIALLY VERIFIED

## Scope

Create Customer field-specific validation feedback through API, SDK and Web. Earlier drawer presentation and verification work remain in the historical evidence below.

## Design Review & Reuse Decision

Task ID: NEXORA-081
Classification: SIGNIFICANT
Plan revision: rev-2026-12-07-customer-validation-feedback-v5
Reviewed baseline: b6c22e150bc3e8380080245bac992cfbe46fde71
Design Snapshot: docs/tasks/design-reviews/NEXORA-081-rev-2026-12-07-customer-validation-feedback-v5.md
Design SHA-256: 430da16a0e4fe008a867a5fcaa4d614bf96c0d7f8739674432291369d1d414f6

| Component                   | Existing implementations                                                     | Domain owner                              | Reuse alternatives                             | Selected approach                                                                       | Rationale                                                      | Risks                                       | Verification                                                       |
| --------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------- | ---------------------------------------------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------ |
| Validation and public error | Customer command, scalar normalizers, error mapper, filter and generated SDK | Customer Domain/API and the HTTP boundary | New validation engine or reuse normalizers     | Collect safe issues for strict Create commands, then project an additive Create 400 DTO | Report multiple independent failures with canonical validators | Leaked values or port use on rejected input | Unit, Nest/PostgreSQL, contract generation and compatibility tests |
| Inline fields and mutation  | Shared controls, Customer fields/drawer, settlement hook and Feedback        | Customer Web                              | Generic toast or authoritative inline feedback | Show static Vietnamese messages, focus first field, clear that field on edit            | Keep draft and recover without duplicate writes                | Stale errors and inaccessible feedback      | SSR and authenticated Chromium with real submit/POST counts        |

## Domain Invariants and Tactical DDD Boundaries

Strict commands, canonical scalar validation, owner scoping, recipient fallback, atomic initial address creation and normalized phone uniqueness remain the Customer boundary. The existing transaction and reconciliation own writes and uncertain outcomes.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

- Create Customer 400 can carry explicitly allowlisted validation issues and provides inline field feedback.

### Canonical owners

- docs/domains/customers.md
- docs/architecture/api-contract.md
- docs/architecture/frontend.md
- docs/operations/testing.md

### Documentation verification

- Run `pnpm docs:check`, `pnpm preflight:check`, and `pnpm contracts:check`. Hosted Preflight binds the PR metadata.

## Evidence

| Claim                                        | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                  | Date       | Result |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Plan and baseline inspected                  | Reconciled current Customer source, Design System and recorded target decisions before production edits.                                                                                                                                                                                                                                                                                                                  | 2026-12-07 | PASS   |
| Historical host install rejected             | An initial runtime's `pnpm install` used pnpm 11.25.0, while the project requires 10.34.6. Exit 1 with `ERR_PNPM_UNSUPPORTED_ENGINE`. Original diagnostic is preserved at source `e1635ec3084a140962c56746dac914cea121573a` in this task's Documentation verification section.                                                                                                                                            | 2026-12-07 | FAIL   |
| V4 focused baseline                          | On `e1635ec3084a140962c56746dac914cea121573a`, Node 24.22.3 ran the focused Customer, Retail, shared controls and CI test selection. 119 passed, zero failed, 5.88 seconds shell wall time.                                                                                                                                                                                                                               | 2026-12-07 | PASS   |
| Native Create and Edit markup                | The baseline Create assertion failed on the missing create presentation. Both SSR tests passed after implementation.                                                                                                                                                                                                                                                                                                      | 2026-12-07 | PASS   |
| Production build and typecheck               | Node 24.22.3, pnpm 10.34.6. Repository build and typecheck ran against the feature with a loopback API origin. The built Web source is `6be1acfe06e34e49b578edf2db81853112a3674a`.                                                                                                                                                                                                                                        | 2026-12-07 | PASS   |
| Chromium responsive and form evidence        | Chromium 156 on the built Web source and a disposable HTTP fixture. Eight viewport measurements, real DOM submit events, POST counts, editable ISO and independent recipient payload checks, native invalid form and textarea Enter, keyboard focus return, pending dismissal guard and ambiguous POST reconciliation. Edit 540px, Add/Edit Address 520px and Delete confirmation 448px opened.                           | 2026-12-07 | PASS   |
| Computed control states                      | The existing Customer control harness ran with the scoped dark close variant. It verified focus, invalid and disabled states and computed emphasis, secondary and dark-close hover colors.                                                                                                                                                                                                                                | 2026-12-07 | PASS   |
| Visual self-review                           | Opened 1440×900 and 390×420 Chromium captures. The initial title inherited a global dark color, which the Create rule corrected. Re-opened both final captures and computed white title over navy.                                                                                                                                                                                                                        | 2026-12-07 | PASS   |
| Hosted initial checks                        | PR #81 source `6be1acfe06e34e49b578edf2db81853112a3674a`. [Preflight](https://github.com/dinhphuquy2k1/nexora/actions/runs/47814137032/job/146611849829) and [fast-static](https://github.com/dinhphuquy2k1/nexora/actions/runs/47814136841/job/146611849913) passed. This row covers those jobs only.                                                                                                                    | 2026-12-07 | PASS   |
| V4 focused tests                             | Node 24.22.3 and pinned pnpm 10.34.6. The same ten Node test files as the baseline passed 113 tests in a single 5.33-second wall-time sample.                                                                                                                                                                                                                                                                             | 2026-12-07 | PASS   |
| V4 focused Chromium probes                   | Chromium 156, built Web with a loopback HTTP fixture, and the current v4 Customer layout, controls and table geometry probes. Native validation, textarea Enter, both submitters, one POST per valid activation, focus/Tab, pending and read-only response-loss recovery, related drawers, and the Retail same-document round-trip plus copy action passed.                                                               | 2026-12-07 | PASS   |
| V4 screenshot self-review                    | Opened locally captured 1440×900 and 390×420 PNGs showing the navy header, fixed footer actions, and long input content. Test evidence from the loopback fixture and historical reference acceptance are tracked separately.                                                                                                                                                                                              | 2026-12-07 | PASS   |
| V5 test-first baseline                       | On v4 behavior, the new backend multi-phone validation and frontend field-mapping assertions failed for missing structured issues. The other 28 tests passed.                                                                                                                                                                                                                                                             | 2026-12-07 | FAIL   |
| V5 targeted behavior and contract generation | Node 24.22.3 and pnpm 10.34.6. The targeted Customer API/filter/aggregate, Web drawer/model/mutation and CDP suites passed 94 tests. `pnpm contracts:generate` regenerated the Create-only 400 DTO and SDK.                                                                                                                                                                                                               | 2026-12-07 | PASS   |
| V5 mobile validation and valid retry         | Chromium 156 and the built Web app exercised the existing Customer probe through a real Nest controller, OriginGuard, filter and canonical validators with a disposable in-memory port. The same request returned two issues, 390×420 focus and accessibility-tree descriptions passed, and the valid retry produced 201 and exactly one stored customer. The two captured inline error states were opened and inspected. | 2026-12-07 | PASS   |

## V5 verification checkpoint

The final local quality and hosted exact-source verification receipts are
recorded in PR #81. Independent review and assistive-device manual
verification are tracked separately from Chromium accessibility evidence.

## V4 decisions and measurement

| Issue                                     | Disposition        | Evidence or canonical owner                                                                                                                                                                                                                                    |
| ----------------------------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Retail CSS and presentation attributes | CHANGED            | SSR tracks accessible actions and customer identity. The existing Retail browser asserts actual density, clipping, clipboard and assignment.                                                                                                                   |
| 2. Customer table CSS/DOM formatting      | CHANGED            | SSR keeps loading/Retry, region, detail links and complete text. Browser keeps column alignment, content/skeleton containment and keyboard operation.                                                                                                          |
| 3. Shared UI owners and token overrides   | CHANGED            | Shared UI semantics, Web CSS/token policy and 36/40/48px contracts stay at their existing owners. Actual rendered Input, Button, and Select verify the override, a detached Select, and restoration. Two duplicate runtime-token test cases were consolidated. |
| 4. Create fields and native submission    | CHANGED            | Scoped SSR checks nine fields and native intent. Chromium and authenticated CDP observe the real submit events and POSTs. Existing mutation suites keep guards and recovery.                                                                                   |
| 5. Responsive evidence and browser phases | CHANGED            | Customer owns the width and narrow layout boundaries. Tests inspect three visible enabled actions, anchored header/footer and scrolling at eight viewports. CI capture stays on by default.                                                                    |
| 6. Retail cross-feature width             | CHANGED            | Retail covers same-document Customer access, operable Create, dismiss and return to the original workflow.                                                                                                                                                     |
| 7. Canonical testing governance           | CHANGED            | Project Rules, Frontend Architecture, Design System and Testing own the test-selection and visual-evidence rules.                                                                                                                                              |
| 8. Context and pinned toolchain           | CHANGED            | Document Router points to feature sections. Node and pnpm versions are checked before execution.                                                                                                                                                               |
| 9. Historical evidence hygiene            | CHANGED            | The earlier pnpm install failure retains its original source and failed result. Screenshots, assertions and reference review use separate provenance.                                                                                                          |
| 10. CI efficiency and mandatory gates     | KEPT WITH EVIDENCE | CI workflow, jobs, planner, cache, concurrency, timing and fail-closed source gate are unchanged. The before/after focused run uses an identical file selection.                                                                                               |

Across the nine changed test and harness files, TypeScript AST counts for
`assert(...)` and `assert.*(...)` calls measured 894 before and 837 after.
792 normalized calls matched, 102 old calls were removed or replaced, and
45 calls were new or rewritten. These are code sites, independent of loop
iterations and execution counts. One focused sample went from 119 to 113
tests and 5.88 to 5.33 seconds. Agent tokens and billing are UNAVAILABLE.

At 580/581/600/601px, measured widths were 580px and header inline padding
was 12/12/12/20px. At 375×360 and 390×420, the panel measured 375/390px and
the body scrolled 1064/939px in the long-content fixture, with stationary
header and footer. Header background was rgb(23,43,77), title 14px/600
with white text, and default controls measured 36px with 8px radius.

Exact-source canonical and hosted runs are recorded in the PR #81
verification checkpoint. Dedicated Create reference-image acceptance and
independent review remain VERIFICATION PENDING. Self-review has a separate
evidence entry.

## Reference comparison before implementation

The subsequently attached ZIP has SHA-256
`3bf264fd3234c874a6f3050a4659c7baef3006a4860df47c484f71195e701588`.
Its `src/components/customers/CreateCustomerDrawer.tsx` has SHA-256
`9995507a05d9ba332a493bd2ef80d70ab17aeeed613712c2a895f67c55d048c4`.
It uses 540px/580px breakpoints, a navy intrinsic header, independent body
scroll, 10–12px small text, 32px inputs, and a footer that hides the secondary
action at its smallest breakpoint. The secondary button calls its application
handler with the open intent; it does not use native form submission. The ZIP
also fills recipient fields from profile values and describes the initial
default address. v3 retains the target's distinct width rule, shared controls
and typography, native submit semantics, editable country and optional
independent recipient fallbacks. The governing target and scope are unchanged.
All 20 embedded PNG previews were examined. They show Customer list and
shipment interfaces. A separate Create Customer reference screenshot was not
available. The immutable v3 records what was available at the initial checkpoint.

## Local acceptance measurements

| Viewport                    | Panel width | Header height | Header inline padding |
| --------------------------- | ----------- | ------------- | --------------------- |
| 1440×900 / 1366×768         | 580px       | 78px          | 20px                  |
| 580×650 / 581×650 / 600×650 | 580px       | 70px          | 12px                  |
| 601×650                     | 580px       | 78px          | 20px                  |
| 375×360                     | 375px       | 91px          | 12px                  |
| 390×420                     | 390px       | 70px          | 12px                  |

The header rendered `rgb(23, 43, 77)` and its title rendered
`rgb(255, 255, 255)` at 14px/600. The name label rendered at 14px. The
default input and all three footer buttons were 36px with the shared 8px input
radius. On both low-height mobile sizes, the body could scroll and the
header/footer positions stayed fixed. Local captures were taken and opened at
1440×900 and 390×420. Screenshot bytes are not committed.

The shared emphasis token's white-on-orange text measured 2.46:1 in its
default state and 3.08:1 on hover. The Create drawer uses the existing token
and this check does not establish WCAG AA text contrast for that action.
The dark close control measured 9.50:1 at rest and 8.83:1 on hover.
Reference-image comparison, independent review and final hosted gates are
tracked separately from these automated and self-reviewed results.

## Hosted browser harness correction

Foundation run [47814605153](https://github.com/dinhphuquy2k1/nexora/actions/runs/47814605153)
on source `e872a84a1546c9afffc3e09129790727cf571d31` failed its release
runtime/browser smoke. Its archived Customer captures reached the Create and
initial-address panels. Chromium reproduced a test-driver issue locally:
the generic CDP key helper dispatched Enter keydown/up without the carriage
return text required for default native form activation. Adding the same
CDP Enter text used elsewhere in the repository restored one implicit submit
event and one POST. The revised probe extends the prior positive browser
run with native CDP activation. Production files and the v3 plan are unchanged.

Foundation [47816164982](https://github.com/dinhphuquy2k1/nexora/actions/runs/47816164982)
used source `66c7a769d3c165606a88c35cda32977681cd94d3` and merge checkout
`4e9c2775beb696e3867d432f385448d5454fbdd7`. The authenticated admin
Customer suite passed real API/UI CRUD, address default/delete, keyboard
and viewport checks. The
[Customer UI evidence](https://github.com/dinhphuquy2k1/nexora/actions/runs/47816164982/artifacts/16059480626)
contains the computed Create geometry. The 1440×900 and 390×844 captures
were opened and reviewed. Release smoke then failed the same-document
Retail → Customers → Retail regression because its Create assertion still
expected 540px and measured 580px. The expected Create width was updated
in that consumer test. Retail modal dimensions and assertions remain unchanged.
