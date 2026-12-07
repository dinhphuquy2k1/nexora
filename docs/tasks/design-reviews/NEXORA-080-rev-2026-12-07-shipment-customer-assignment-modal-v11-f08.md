# NEXORA-080 — Task 04 v11 design delta for V10-F08

Task ID: NEXORA-080
Classification: SIGNIFICANT
Plan revision: rev-2026-12-07-shipment-customer-assignment-modal-v11-f08
Reviewed baseline: 0ef1e32ab4fac215e0a77ae84cbbf35d37912b7c
Documentation Impact: REQUIRED

[Design snapshot v11](NEXORA-080-rev-2026-12-07-shipment-customer-assignment-modal-v11.md) remains the review record for F01–F07. This delta covers only F08.

| Component           | Existing implementations                                                                 | Domain owner        | Reuse alternatives                                                | Selected approach                                                                          | Rationale                                                                                            | Risks                                                                 | Verification                                                                                                                    |
| ------------------- | ---------------------------------------------------------------------------------------- | ------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Retail dialog shell | Shared Overlay, Retail detail and compact overrides, Customer overlay `[open]` selectors | Retail presentation | Change shared defaults, adjust imports, or scope Retail selectors | Require `[open]` on the two Retail rules and compose the compact selector                  | Preserve default tokens and native dialog behavior while giving each Retail override stable priority | Shared source order can override padding, overflow, width, and border | Compare production CSS rules in both orders on the existing fixture, and verify actual authenticated navigation where available |
| Dialog regression   | Task 01 modal geometry runner and Retail browser smoke                                   | Web verification    | New runner or extend existing scenarios                           | Extend assign, reassign, detail and responsive geometry checks and capture both CSS orders | Width alone cannot detect an inset header                                                            | Fixture evidence may be mistaken for actual Next.js route coverage    | Record fixture and same-document route status separately, preserving visual and interaction checks                              |

Only the Retail stylesheet owns production changes. Preserve Task 01–04 checks and the Task 04 owner-review checkpoint.
