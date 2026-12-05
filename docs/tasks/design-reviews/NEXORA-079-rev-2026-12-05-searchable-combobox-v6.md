# NEXORA-079 — Input and selection hardening (v6)

Task ID: NEXORA-079
Classification: SIGNIFICANT
Plan revision: rev-2026-12-05-searchable-combobox-v6
Reviewed baseline: 68fc590001e7593849cae15d20ac7239fee4ae5d

## Task 03B scope

This revision follows [v5](./NEXORA-079-rev-2026-12-04-searchable-combobox-v5.md). Task 04 starts after owner acceptance of Task 03B.

| Concern                | Existing owner and reuse decision                                                                                                                                                                                                           | Risk and verification                                                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Input edits and focus  | Keep the existing Base UI 1.9.0 outside input. Use its full typed `input-change` value and deduplicate controlled open requests by native event identity. Track input focus and select the closed label only when entering focused editing. | Verify full value on ordinary edits, paste and IME. Check opening on deletion and repeated edits when the consumer declines an open request. |
| Selection and keyboard | Keep stable-key equality and cancellation in the existing Root. Opt the installed Clear primitive into the tab sequence and keep its activation and focus behavior. Base UI continues to own item navigation, trigger and popup.            | Verify Enter and Space, focus, form safety, native Overlay, metadata refresh and disabled selection.                                         |
| Sizing                 | Reuse public height, icon, padding and typography tokens through field-local aliases. Keep the portal option rules bound directly to public tokens.                                                                                         | Verify minimum height, expansion, clipping, and runtime overrides at all three sizes.                                                        |
| Verification           | Extend the existing Chromium CDP fixture, SSR tests and owned CSS token policy.                                                                                                                                                             | Exercise native clipboard and CDP IME. Report OS-level IME and owner visual review separately.                                               |

The public prop and selection contracts stay stable. A focused closed input shows the selected label as editable text. Blur restores decorative rich content. Document the consumer's responsibility to provide a distinguishable `getItemLabel` and non-interactive `renderSelected` content. Shared Button, Overlay, footer, observer and pagination retain their current implementation.

Documentation Impact: REQUIRED

Update the task record and reusable-component registry. Preserve historical snapshots.
