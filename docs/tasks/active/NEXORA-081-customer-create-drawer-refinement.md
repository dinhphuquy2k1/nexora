# NEXORA-081 · Create Customer drawer refinement

Status: VERIFICATION PENDING
Capability: IMPLEMENTED
Verification: NOT VERIFIED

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
