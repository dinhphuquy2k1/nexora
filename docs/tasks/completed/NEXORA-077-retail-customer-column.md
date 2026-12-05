# NEXORA-077 — Customer Column & Customer Actions Menu Migration

Status: COMPLETED
Capability: IMPLEMENTED
Verification: VERIFIED

## Design Review & Reuse Decision

Task ID: NEXORA-077
Classification: SIGNIFICANT
Plan revision: rev-2026-12-04-closeout-v6
Design Snapshot: docs/tasks/design-reviews/NEXORA-077-rev-2026-12-04-closeout-v6.md
Design SHA-256: 84964f8f75363c13b5974b1bd16c9734df6cdf0a2bc282fe68a11678d6fa5ab3
Reviewed baseline: b13798f60dc5098502467a25a117bfbd1a6de065

| Component       | Existing implementations                   | Domain owner  | Reuse alternatives                     | Selected approach                           | Rationale                                    | Risks                           | Verification                     |
| --------------- | ------------------------------------------ | ------------- | -------------------------------------- | ------------------------------------------- | -------------------------------------------- | ------------------------------- | -------------------------------- |
| Projection      | retail response.ts, SDK, shared validation | Shipment read | Reuse or add transport model           | Shared UUID and status in List/Detail guard | One wire contract                            | Missing and mismatched data     | Malformed response tests         |
| Column and cell | Retail picker/table, Button and Next Link  | Retail Web    | Reuse or replace table                 | Extend registry and render feature cell     | Maintain column geometry and route semantics | Dense layout                    | Desktop/mobile Chromium          |
| Disclosure      | Account disclosure and useDismissable      | Retail Web    | Reuse hook or duplicate event handlers | Single measured body portal                 | Preserve focus and escape clipping           | Stale anchor and viewport       | Lifecycle and positioning checks |
| Phone           | customerApi.get and workspace client       | Customer read | Eager reads or on demand               | Abortable menu-only request                 | Avoid per-row fetch and stale data           | Rapid switch and session expiry | Same-name and request checks     |

See the versioned snapshot for source fidelity, scope and PLAN ISSUEs.

## Domain Invariants and Tactical DDD boundaries

Shipment owns its nullable Customer link and projection. The Web receives the
complete pair and rejects malformed responses. Customer owns Detail and the
phone. The workspace server and APIs retain current authentication and owner
scope. Web presentation has no assignment command or sharing state.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

Retail presents the validated Customer projection and menu. The menu reads
Customer Detail only while it is open and preserves unavailable actions.

### Canonical owners

[Frontend architecture](../../architecture/frontend.md#retail-shipment-customer-column--nexora-077)
owns the UI composition. [API contract](../../architecture/api-contract.md)
continues to own the Shipment projection and Customer Detail contract.

### Documentation verification

Compare frontend ownership text with the production component and run
`pnpm docs:check` and `pnpm preflight:check`.

## Evidence

| Claim                              | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Date       | Result |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Prototype identity                 | `sha256sum` on the supplied ZIP, digest `4a24d731bad3cf38a8f072904ba91bdec32b517158fe16bf3c255762a5943d97`; inspected original CustomerCell, menu and parent view                                                                                                                                                                                                                                                                                                                       | 2026-12-03 | PASS   |
| Customer column and disclosure     | Local Chromium fixture, implementation commit `b8b4223d32f79881a43ddf4088862d5e0e7ea6d6`, receipt `RETAIL_CUSTOMER_COLUMN_AND_MENU` around 09:48 UTC. Measured 210px Customer, 150px tracking, 68px linked row (baseline 68px), 36px icon controls, 268px menu.                                                                                                                                                                                                                         | 2026-12-03 | PASS   |
| Reviewed-source Preflight          | [47079903447 / 144160800963](https://github.com/dinhphuquy2k1/nexora/actions/runs/47079903447/job/144160800963), reviewed HEAD `4f530e7e319939e39b7d4ab9fa625b75835451c7`                                                                                                                                                                                                                                                                                                               | 2026-12-03 | PASS   |
| Reviewed-source hosted Foundation  | [47079903439](https://github.com/dinhphuquy2k1/nexora/actions/runs/47079903439), checkout `12276e23f104099fae155ddc14ddb690f29d4f62`, Fast-static 144160800968, Development 144160800475, Release 144160800893 and gate 144171612906 (10:08:24 UTC). [Retail browser artifact](https://github.com/dinhphuquy2k1/nexora/actions/runs/47079903439/artifacts/15706971887).                                                                                                                 | 2026-12-03 | PASS   |
| F01 RED on reviewed implementation | Chromium at 13:10:14 UTC, fixture built from reviewed implementation `b8b4223d32f79881a43ddf4088862d5e0e7ea6d6` (same mobile card at reviewed HEAD `4f530e7`); Customer region has a `role=button` ancestor.                                                                                                                                                                                                                                                                            | 2026-12-03 | FAIL   |
| F03 RED on reviewed implementation | Chromium fixture at 13:15:09 UTC, same `b8b4223` build; HTTP 500 incorrectly renders the empty-phone label.                                                                                                                                                                                                                                                                                                                                                                             | 2026-12-03 | FAIL   |
| Remediation browser regression     | Local Chromium `verifyRetailBrowser` fixture at 13:17:18 UTC, implementation `f5fe8040b1b1616cc94bc9238825ae3032dcb257`. Native keyboard/pointer, focus return and dismissal, refresh anchor invalidation, phone errors, viewport flip and internal scroll passed. Reviewed/updated geometry matched 210px Customer, 150px tracking, 68px linked and 69.84375px unlinked rows.                                                                                                          | 2026-12-03 | PASS   |
| Remediation lint rules             | `pnpm test:lint` at 13:20 UTC on `f5fe8040b1b1616cc94bc9238825ae3032dcb257`, 70/70.                                                                                                                                                                                                                                                                                                                                                                                                     | 2026-12-03 | PASS   |
| Reviewed v2 hosted verification    | Reviewed HEAD `7179c548faa2407c3ab8fdd533830ce62646cd7d`, checkout `0a59b3778fa6dfc2e368697f568cc9e4268604f8`. [Preflight 47133516285](https://github.com/dinhphuquy2k1/nexora/actions/runs/47133516285) and [Foundation 47133516074](https://github.com/dinhphuquy2k1/nexora/actions/runs/47133516074), jobs 144349299316, 144349298925, 144349298663 and gate 144360290403. [Retail capture](https://github.com/dinhphuquy2k1/nexora/actions/runs/47133516074/artifacts/15740186521). | 2026-12-04 | PASS   |
| v3 semantic token RED              | `node --test test/retail-table-visual-fidelity.test.mjs` with the new assertion on reviewed implementation `7179c54`; computed roles were still declared as feature-local mixes.                                                                                                                                                                                                                                                                                                        | 2026-12-04 | FAIL   |
| v3 Retail browser regression       | Existing `verifyRetailBrowser` Chromium suite at 01:41:54 UTC against `e7a87ea35c25b479adb4a340e206e01235b97d82`. Matched 1280px fixture: tracking 150px, Customer 210px, index padding 4px, header 35px, linked/unlinked rows 53.5/52.94px, skeleton 52px and true column alignment, native focus/touch, clipboard error and stale completion.                                                                                                                                         | 2026-12-04 | PASS   |
| v3 initial hosted Release          | [Foundation 47245863766 / Release 144748863634](https://github.com/dinhphuquy2k1/nexora/actions/runs/47245863766/job/144748863634), source `131653918da11c91816f0416a581e77a6f1f18ec`, checkout `dd3dd6ffbe9adb18b6b9f3b54ec2e0e80f708db6`. At 01:49:21 UTC the old strict >1px ordinary displacement assertion failed in production synthetic presentation.                                                                                                                            | 2026-12-04 | FAIL   |
| v3 second hosted Release           | [Foundation 47247021953 / Release 144753169076](https://github.com/dinhphuquy2k1/nexora/actions/runs/47247021953/job/144753169076), source `37992f475d12f649129310b6b74c910485aae1ef`, checkout `8e99ece2b8c6a7d5b6ba491d8067198c10915738`. At 01:57:54 UTC the 1024px Basic preset recorded scrollLeft 189px while the expected value was recomputed as 154.5px from the later range.                                                                                                  | 2026-12-04 | FAIL   |

Hosted receipts and independent review are tracked in the PR. The recorded
geometry does not substitute for whole-workspace visual acceptance.

## Review remediation F01–F05

Reviewed HEAD `4f530e7e319939e39b7d4ab9fa625b75835451c7`.
The v1 scope and snapshot remain applicable. The mobile tracking display
becomes a native detail button in the existing card. Pointer handling remains
on the card's Shipment content and excludes the whole Customer region.
The body portal retains useDismissable. Tab leaves from the trigger's native
tab position, Shift+Tab returns to the trigger, and focus leaving both closes
the disclosure. The page uses the existing skeleton policy and validates the
anchor after commit. The existing Customer API supplies a discriminated phone
state. A blank phone is a read error because Customer Detail requires a phone.
The existing transport contracts and shared controls retain their scope. Verify through native browser input, geometry, deterministic Customer
responses and exact-revision quality/hosted receipts. Keep historical receipts
at their original revisions and place final hosted receipts in PR #77.

The existing `scripts/retail-loading-checks.mjs` card selector also changes
to measure the native card container. Its mobile skeleton geometry assertions
and tolerances stay intact.

## Final visual remediation

The [v3 plan](../design-reviews/NEXORA-077-rev-2026-12-04-retail-customer-column-v3.md) records F01–F09,
the shared header contract, and the scoped mobile targets. Historical v1 and
v2 remain in the design record. Exact final hosted receipts belong in PR #77.

The Release evidence exposed a hardware-independent geometry assertion that
required more than 1px of movement for every nonzero horizontal scroll range.
`scripts/retail-table-checks.mjs` now verifies the requested scroll offset and
the actual matching ordinary-cell displacement, including one-pixel ranges.
Existing sticky alignment and fixed-column assertions remain part of the test.

The one-pixel case was reproduced with the actual Basic Retail table at
1280px. Chromium measured scroll range 1px, `scrollLeft` 0→1px, and ordinary
cell left edge 207→206px. The old threshold rejects that observed result.

The production browser fixture also exposed a changing scroll range after
viewport resize. The test waits for finite AppShell animations, captures the
request when it writes scrollLeft and compares ordinary-cell travel relative
to the scrollport. This keeps assertions for movement and sticky offsets.

## Shared Button presentation migration

The [v4 plan](../design-reviews/NEXORA-077-rev-2026-12-04-shared-button-presentations-v4.md) records the public Button
contract and the six Retail consumers. The reviewed v3 Foundation receipt
[47248152564 / 144763846339](https://github.com/dinhphuquy2k1/nexora/actions/runs/47248152564/job/144763846339)
belongs to checkout `8fd94fcaac174973dcf6a36a9d69a44a8ab4f5d4` and source
`3b9e4fdef1543c6eb3158256a23797c22fbf2ec3`.

| Claim                             | Evidence                                                                                                                                                                                                                                                                                                | Date       | Result |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| v4 public props and Retail markup | Existing control-size compiler fixture rejected inline and compact on the reviewed baseline. Focused control-size and visual-contract suites passed after migration.                                                                                                                                    | 2026-12-04 | PASS   |
| v4 standard appearance            | Before/after Chromium PNG and computed style dump are byte-identical at 1280 × 800 for standard Buttons and representative form controls. Native standard Button click and Enter submit the form on both revisions.                                                                                     | 2026-12-04 | PASS   |
| v4 token geometry                 | Chromium measured standard targets 36/40/48px with 16/18/20px icons, compact 20/24/36px with 12/14/14px icons, and inline at content height with a 12px icon. A compact default override to 28px leaves standard/form controls unchanged. Setting canonical default to 39px resizes standard and touch. | 2026-12-04 | PASS   |

Hosted v4 acceptance and independent review are tracked on PR #77.

## Final review remediation v5

The v5 review uses the Shared Button contract at `1c798b6`. Compact hover
keeps the success foreground. The Retail table provides one description for
the two native-disabled assignment actions. Copy keeps its action name and
tracking code while the existing live region announces outcomes.

| Finding | Resolution or owner decision                                                                                                                                             |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F01     | BLOCKED — approved prototype unavailable. The supplied ZIP digest starts with `4a24d731`. The approved ZIP (3) digest starts with `e5c253fe`.                            |
| F02–F04 | Design System documents icon content and target ownership. Browser probes cover names, descriptions and dimensions in constrained flex.                                  |
| F05     | Desktop-width touch and mobile touch use native Chromium input. Retain table and card target sizes.                                                                      |
| F06     | Record resolved contrast by state in Retail browser evidence. Palette approval is deferred to the Design System owner.                                                   |
| F07     | Shared Button hover changes the background while preserving success foreground.                                                                                          |
| F08–F10 | The mobile tracking trigger remains native. Shared CSS sizes decorative icons inside migrated controls. Both desktop detail entry points retain the current workflow.    |
| F11     | The assignment and edit buttons share a description available to assistive technology. A new visible notice for sighted keyboard and touch users awaits visual approval. |
| F12     | Extend the existing TypeScript, shared Chromium and Retail Chromium harnesses.                                                                                           |

| Claim                  | Evidence                                                                                                                                     | Date       | Result |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| v5 success-hover RED   | Compiled Chromium fixture against v4 returned navy `rgb(23, 43, 77)` on genuine success hover instead of the resolved emerald success token. | 2026-12-04 | FAIL   |
| v5 success-hover GREEN | Shared compact fixture verified success hover and focus color, enabled and disabled states, native reset and runtime token overrides.        | 2026-12-04 | PASS   |

Final checkout and hosted results are recorded on PR #77. Source visual
acceptance and independent review of the final remediation remain open.

## Closeout v6

The closeout changes the Compact subtle semantic binding from Gray 400 to
Gray 500. Copy and More are the enabled consumers. The disabled Pencil
inherits the semantic foreground with its existing opacity. The existing
shared Button API and Retail action layout apply.

The shared Chromium fixture covers disabled Standard, Inline and Compact
inside a form. It tests direct DOM click, native pointer dispatch, skipped Tab
stops, accessibility-tree state and the absence of callback and submit events.

| Claim                                 | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Date       | Result |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- | ------ |
| v6 color regression RED               | The v5 Retail Chromium bundle renders Copy and More with `rgb(148, 163, 184)`. The new computed foreground assertion requires the resolved Gray 500 token.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | 2026-12-04 | FAIL   |
| v6 color and geometry                 | Chromium measured 4.76:1 for default Copy and More on white, 12.87:1 in hover and 3.44:1 for hovered success. Dense geometry, mobile targets and skeleton measurements matched v5.                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | 2026-12-04 | PASS   |
| v6 native disabled activation         | Pager/filter Chromium exercised disabled Standard, Inline and Compact with direct click and real pointer input. Sequential focus skipped all three, the AX tree exposed their disabled state, and callback and submit counters did not change.                                                                                                                                                                                                                                                                                                                                                                                                         | 2026-12-04 | PASS   |
| PR #77 merged and closed under Rule A | PR #77 (`https://github.com/dinhphuquy2k1/nexora/pull/77`, head `2feb6bd60fd7cb268391481a1dcc5926e77966d7`) merged into `main` at `8606a520cf443f9f68107924a239ea467cb25b3d` (`2026-12-04T09:49:08Z`). Post-merge `main` Foundation `47310077697` (`fast-static` `144962886538`, `development-quality` `144962885833`, `release-operations` `144962886260`, `docker-foundation` `144971059220`) and `Preflight` `47310077674` passed. Closed under TASK_WORKFLOW §1.7 in NEXORA-079; manual visual/source acceptance (F01 ZIP (3) source comparison) carried forward to `PLANNED` [NEXORA-047](../active/NEXORA-047-frontend-reference-acceptance.md). | 2026-12-04 | PASS   |

Source fidelity is BLOCKED. The approved ZIP (3) digest is
`e5c253fecd9ee0d9a97b6572d80cd9e704b226182f0466e8acaba3cb78369fe`.
The available archive hashes to
`4a24d731bad3cf38a8f072904ba91bdec32b517158fe16bf3c255762a5943d97`.
Owner visual acceptance is pending. The existing disabled description remains
available to assistive technology. Revisit a visible explanation if this PR
ships independently before assignment. The two existing detail entry points
remain in scope. Final commit, local and hosted evidence are recorded on PR #77.
