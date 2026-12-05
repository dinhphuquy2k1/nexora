# NEXORA-079 — Task 04 final review fixes (v8)

Task ID: NEXORA-079
Classification: SIGNIFICANT
Plan revision: rev-2026-12-05-searchable-combobox-v8
Reviewed baseline: d678d42a87e1419e1cf934cf8022b6693d683c9f

This review follows [v7](./NEXORA-079-rev-2026-12-05-searchable-combobox-v7.md). The owner accepted the current compact selected and option presentation and the popup overlapping the modal action footer.

| Finding               | Reuse and plan                                                                                                                                                                                             | Verification                                                                                                                                                                 |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F01/F02 footer layout | Keep shared result and pagination rows. Use intrinsic flex wrapping and shared spacing tokens. Allow long counts and errors to wrap at the full row width. Preserve Shared Button size.                    | Chromium internal rectangles and computed typography/spacing at desktop, three field widths and two mobile widths.                                                           |
| F03/F04 popup actions | Reuse the existing local Tab bridge and one ref for the active Initial Retry, Load More or Retry Load More. Preserve native activation and browser tab order. Shared Overlay continues to own containment. | Real Tab/Shift+Tab across both form contexts, Enter/Space and pointer activation, callback counts, stable selection and form safety. Record focus after unmount for Task 05. |
| Reference evidence    | Retain state-only scenarios for presentation. Exercise actual opening, search, selection, blur via Tab and onward navigation separately.                                                                   | Targeted captures and structured Chromium evidence using the existing harness.                                                                                               |

Scope is limited to Task 04 review fixes. Keep all public props, positioner and portal configuration, Shared Overlay, observer and request lifecycle.

Documentation Impact: REQUIRED

Update the task record and reusable-component registry. Preserve historical snapshots.

### Keyboard reproduction

Outside Overlay, Shift+Tab from the input after returning from Initial Retry closed the popup but re-focused the input. Base UI's native focus-out listener can update open before React records the input blur. In that interval the closed-editing selection effect must check the input still owns DOM focus before calling native select. Keep the same selection behavior while the real input remains focused.

Inside native Overlay, forwarding Tab to the last DOM button in the popup caused the Overlay handler to process the same event and wrap focus to the previous form control. The browser trace recorded both focus moves. Stop propagation only after a Tab bridge explicitly moved focus in the dialog and canceled the native event. Forward Tab from a popup action still follows the browser's sequential focus order after resuming at the input.
