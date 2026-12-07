# NEXORA-081 · Create Customer drawer refinement

Status: IN PROGRESS
Capability: IMPLEMENTED
Verification: NOT VERIFIED

## Scope

Refine only the Create Customer drawer presentation and its native submit controls.

## Design Review & Reuse Decision

Task ID: NEXORA-081
Classification: SIGNIFICANT
Plan revision: rev-2026-12-07-ui-test-efficiency-v4
Reviewed baseline: e1635ec3084a140962c56746dac914cea121573a
Design Snapshot: docs/tasks/design-reviews/NEXORA-081-rev-2026-12-07-ui-test-efficiency-v4.md
Design SHA-256: 91a0c3f96e5be73043aabd512856892cb26c7ba5d96bad9f335bd6f4975dc5b8

Owner-directed v4 expands PR #81 to test ownership, verification efficiency and governance. The completed v3 implementation and its prior evidence remain historical. The v4 snapshot records pre-code alternatives, coverage, and risks.

| Component                         | Existing implementations                                                       | Domain owner                                     | Reuse alternatives                              | Selected approach                                                              | Rationale                                       | Risks                                            | Verification                                    |
| --------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------ | ----------------------------------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------- | ------------------------------------------------ | ----------------------------------------------- |
| UI and browser verification       | Customer and Retail SSR, existing CDP geometry, snapshots and controls harness | Customer and Retail Web, Shared UI and Web theme | New framework or existing probes                | Preserve actual behavior and consolidate duplicated source/presentation checks | Reduce brittle coupled assertions               | Lost accessibility, transport or visual evidence | Acceptance matrix and exact-head CI             |
| Governance and developer workflow | Project Rules, Document Router, Testing, CI verifier and receipts              | Repository governance                            | New tooling or existing gates and documentation | Refine policy and retain mandatory full verification                           | Preserve fail-closed source and security checks | Drift between task, snapshot and PR              | Docs, preflight and existing CI contract suites |

## Domain Invariants and Tactical DDD Boundaries

Customer and Shipment retain current domain ownership, owner-scoped reads, strict commands, atomic initial address, and existing reconciliation and transaction rules. v4 changes tests and governance, with no application, domain, infrastructure, API or database change.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

- Feature-first UI verification, shared ownership, focused local commands, and capture/evidence practices.

### Canonical owners

- docs/ai/PROJECT_RULES.md
- docs/ai/DOCUMENT_ROUTER.md
- docs/architecture/frontend.md
- docs/architecture/design-system.md
- docs/operations/testing.md

### Documentation verification

- `pnpm docs:check` and `pnpm preflight:check` validate links, task structure, policy and immutable snapshot digest. Hosted Preflight also binds PR metadata.

## Evidence

| Claim                                 | Evidence                                                                                                                                                                                                                                                                                                                                                                                        | Date       | Result |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Plan and baseline inspected           | Reconciled current Customer source, Design System and recorded target decisions before production edits.                                                                                                                                                                                                                                                                                        | 2026-12-07 | PASS   |
| Historical host install rejected      | An initial runtime's `pnpm install` used pnpm 11.25.0, while the project requires 10.34.6. Exit 1 with `ERR_PNPM_UNSUPPORTED_ENGINE`. Original diagnostic is preserved at source `e1635ec3084a140962c56746dac914cea121573a` in this task's Documentation verification section.                                                                                                                  | 2026-12-07 | FAIL   |
| V4 focused baseline                   | On `e1635ec3084a140962c56746dac914cea121573a`, Node 24.22.3 ran the focused Customer, Retail, shared controls and CI test selection. 119 passed, zero failed, 5.88 seconds shell wall time.                                                                                                                                                                                                     | 2026-12-07 | PASS   |
| Native Create and Edit markup         | The baseline Create assertion failed on the missing create presentation. Both SSR tests passed after implementation.                                                                                                                                                                                                                                                                            | 2026-12-07 | PASS   |
| Production build and typecheck        | Node 24.22.3, pnpm 10.34.6. Repository build and typecheck ran against the feature with a loopback API origin. The built Web source is `6be1acfe06e34e49b578edf2db81853112a3674a`.                                                                                                                                                                                                              | 2026-12-07 | PASS   |
| Chromium responsive and form evidence | Chromium 156 on the built Web source and a disposable HTTP fixture. Eight viewport measurements, real DOM submit events, POST counts, editable ISO and independent recipient payload checks, native invalid form and textarea Enter, keyboard focus return, pending dismissal guard and ambiguous POST reconciliation. Edit 540px, Add/Edit Address 520px and Delete confirmation 448px opened. | 2026-12-07 | PASS   |
| Computed control states               | The existing Customer control harness ran with the scoped dark close variant. It verified focus, invalid and disabled states and computed emphasis, secondary and dark-close hover colors.                                                                                                                                                                                                      | 2026-12-07 | PASS   |
| Visual self-review                    | Opened 1440×900 and 390×420 Chromium captures. The initial title inherited a global dark color, which the Create rule corrected. Re-opened both final captures and computed white title over navy.                                                                                                                                                                                              | 2026-12-07 | PASS   |
| Hosted initial checks                 | PR #81 source `6be1acfe06e34e49b578edf2db81853112a3674a`. [Preflight](https://github.com/dinhphuquy2k1/nexora/actions/runs/47814137032/job/146611849829) and [fast-static](https://github.com/dinhphuquy2k1/nexora/actions/runs/47814136841/job/146611849913) passed. This row covers those jobs only.                                                                                          | 2026-12-07 | PASS   |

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
