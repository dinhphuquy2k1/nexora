# NEXORA-081 · Create Customer drawer refinement

Status: VERIFICATION PENDING
Capability: IMPLEMENTED
Verification: PARTIALLY VERIFIED

## Scope

Refine only the Create Customer drawer presentation and its native submit controls.

## Design Review & Reuse Decision

Task ID: NEXORA-081
Classification: BOUNDED
Plan revision: rev-2026-12-07-customer-create-drawer-v3
Reviewed baseline: 6b27d65811139f5229f1410f0e8c544fea340ceb
Design Snapshot: docs/tasks/design-reviews/NEXORA-081-rev-2026-12-07-customer-create-drawer-v3.md
Design SHA-256: 3320a1e079e4392e6fb868b796dde0e560d005bd4348c889b15fb8afc272bd61

Reuse shared Overlay and Controls and the existing Customer fields, submit handler, API, mutation and recovery. Keep both other drawer variants and the Delete confirmation at their current presentation. The v3 plan uses current source, prior repository reference records and the user's recorded decisions. Original v1/v2 bytes, ZIP and screenshots were unavailable for direct comparison.

| Component           | Existing implementations                                                 | Domain owner | Reuse alternatives                               | Selected approach                                   | Rationale                                    | Risks                              | Verification                                 |
| ------------------- | ------------------------------------------------------------------------ | ------------ | ------------------------------------------------ | --------------------------------------------------- | -------------------------------------------- | ---------------------------------- | -------------------------------------------- |
| Create form         | CustomerDrawers, CustomerProfileFields, AddressForm, useCustomerMutation | Customer Web | Separate controller or create-scoped composition | Keep existing controller and fields                 | Preserve submit, payload and recovery        | Regression in other drawers        | Form and browser assertions                  |
| Drawer and controls | Shared Overlay and Controls                                              | Shared UI    | Custom primitives or native reuse                | Use existing dialog and controls with Create styles | Preserve token, focus and dismissal behavior | Cascade and responsive interaction | Computed geometry and native keyboard checks |

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

- Create Customer presentation and native submit behavior.

### Canonical owners

- docs/architecture/frontend.md

### Documentation verification

- [ERR_PNPM_UNSUPPORTED_ENGINE] Unsupported environment (bad pnpm and/or Node.js version)

Your pnpm version is incompatible with "/workspace/nexora-create-drawer".

Expected version: 10.34.6
Got: 11.25.0

This is happening because the package's manifest has an engines.pnpm field specified.
To fix this issue, install the required pnpm version globally.

To install the latest version of pnpm, run "pnpm i -g pnpm".
To check your pnpm version, run "pnpm -v".
[ERROR] Command failed with exit code 1: /opt/codex/runtimes/codex-primary-runtime/dependencies/node/bin/node /opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/pnpm/bin/pnpm.mjs install

pnpm: Command failed with exit code 1: /opt/codex/runtimes/codex-primary-runtime/dependencies/node/bin/node /opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/pnpm/bin/pnpm.mjs install
at getFinalError (file:///opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/pnpm/dist/pnpm.mjs:89986:14)
at makeError (file:///opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/pnpm/dist/pnpm.mjs:92293:21)
at getSyncResult (file:///opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/pnpm/dist/pnpm.mjs:94137:10)
at spawnSubprocessSync (file:///opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/pnpm/dist/pnpm.mjs:94097:14)
at execaCoreSync (file:///opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/pnpm/dist/pnpm.mjs:94027:23)
at callBoundExeca (file:///opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/pnpm/dist/pnpm.mjs:96555:23)
at boundExeca (file:///opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/pnpm/dist/pnpm.mjs:96532:49)
at sync2 (file:///opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/pnpm/dist/pnpm.mjs:96691:10)
at runPnpmCli (file:///opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/pnpm/dist/pnpm.mjs:276904:5)
at runDepsStatusCheck (file:///opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/pnpm/dist/pnpm.mjs:278122:7)

## Evidence

| Claim                       | Evidence                                                                                                 | Date       | Result |
| --------------------------- | -------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Plan and baseline inspected | Reconciled current Customer source, Design System and recorded target decisions before production edits. | 2026-12-07 | PASS   |

| Native Create and Edit markup | The baseline Create assertion failed on the missing create presentation. Both SSR tests passed after implementation. | 2026-12-07 | PASS |
| Production build and typecheck | Node 24.22.3, pnpm 10.34.6. Repository build and typecheck ran against the feature with a loopback API origin. The built Web source is `6be1acfe06e34e49b578edf2db81853112a3674a`. | 2026-12-07 | PASS |
| Chromium responsive and form evidence | Chromium 156 on the built Web source and a disposable HTTP fixture. Eight viewport measurements, real DOM submit events, POST counts, editable ISO and independent recipient payload checks, native invalid form and textarea Enter, keyboard focus return, pending dismissal guard and ambiguous POST reconciliation. Edit 540px, Add/Edit Address 520px and Delete confirmation 448px opened. | 2026-12-07 | PASS |
| Computed control states | The existing Customer control harness ran with the scoped dark close variant. It verified focus, invalid and disabled states and computed emphasis, secondary and dark-close hover colors. | 2026-12-07 | PASS |
| Visual self-review | Opened 1440×900 and 390×420 Chromium captures. The initial title inherited a global dark color, which the Create rule corrected. Re-opened both final captures and computed white title over navy. | 2026-12-07 | PASS |
| Hosted initial checks | PR #81 source `6be1acfe06e34e49b578edf2db81853112a3674a`. [Preflight](https://github.com/dinhphuquy2k1/nexora/actions/runs/47814137032/job/146611849829) and [fast-static](https://github.com/dinhphuquy2k1/nexora/actions/runs/47814136841/job/146611849913) passed. This row covers those jobs only. | 2026-12-07 | PASS |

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
