# NEXORA-079 — Task 04 source visual alignment (v9)

Task ID: NEXORA-079
Classification: SIGNIFICANT
Plan revision: rev-2026-12-05-searchable-combobox-v9
Reviewed baseline: b081ceb59bab228783171ea49120ce0b9e37591d

Follow [v8](./NEXORA-079-rev-2026-12-05-searchable-combobox-v8.md). Source ZIP SHA-256 `3bf264fd3234c874a6f3050a4659c7baef3006a4860df47c484f71195e701588`. The owner accepted the existing dropdown positioning and overlap with the modal action footer.

## Plan and reuse

| Concern              | Owner and reuse                                                                                                                                                                                                                             | Risk and verification                                                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Option states        | Base UI 1.9.0 reports the active item using `onItemHighlighted`. Store only the keyboard presentation key and dataset. Keep the existing item renderer, option state, indicator and navigation.                                             | Real pointer and keyboard transitions, disabled items, close/reopen and external query dataset changes.                                |
| Geometry and palette | Shared CSS owns option gap, row divider, list padding and keyboard ring. The existing reference CSS owns avatar color, identity spacing and metadata.                                                                                       | Capture both existing and revised styles with computed properties, geometry and raw PNGs. Check short fields, touch and scroll-to-end. |
| CSS policy           | The owner-approved `#eef2f6` is a single fixture-only declaration scoped to `.optionIdentity`. Bind the two shared option aliases to their exact owner, selector and values in the existing policy test. Keep production color enforcement. | Check the real fixture and reject lookalike or out-of-owner aliases.                                                                   |
| Scope                | Keep public API, sizing, footer, focus handoff, pagination, portal and Overlay contracts.                                                                                                                                                   | Run the complete existing acceptance harness and local quality gates.                                                                  |

## Pre-implementation comparison

Chromium at 1440×900 and device scale 1. Source and Next fixture use Inter with different fallback stacks. The source opens with its first row already highlighted. Measurements below are from live elements, and targets are recorded separately from verified results.

| CSS role                                | Source ZIP                                              | Baseline computed                                                                                         | Target                                                                |
| --------------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Avatar background / foreground          | `#EEF2F6 / #172B4D` default; `#F58A24 / white` selected | `#F1F5F9 / #172B4D` default; `#F58A24 / #172B4D` selected                                                 | Source colors in reference renderer only                              |
| Avatar width/height/font/weight         | 28×28 px, 11 px / 700                                   | 28×28 px, 11 px / 700                                                                                     | Keep                                                                  |
| Row default / hover                     | White / `#F8FAFC`                                       | White / `#F1F5F9`                                                                                         | Surface / surface muted                                               |
| Selected background                     | Translucent orange-50                                   | `#FFF7ED`                                                                                                 | Accent light                                                          |
| Selected pointer / keyboard treatment   | No left shadow                                          | Selected pointer has a 2 px inset left shadow. The baseline selected-highlight rule uses the same shadow. | Pointer has no shadow. Keyboard-only has full inset focus-ring token. |
| Selected name                           | `#F58A24`                                               | `#C2410C`                                                                                                 | Keep readable accent text                                             |
| Option padding                          | 8 px / 12 px                                            | 8 px / 12 px                                                                                              | Keep                                                                  |
| Avatar-content / content-indicator gap  | 10 / 10 px                                              | 8 / 8 px                                                                                                  | 10 / 10 px                                                            |
| Metadata gap / primary-to-secondary gap | 6 / 2 px                                                | 4 / 2 px                                                                                                  | 6 / 2 px                                                              |
| Row divider                             | `#F1F5F9`, 1 px                                         | `#E2E8F0`, 1 px                                                                                           | Surface subtle, 1 px                                                  |
| Code                                    | Monospace, 11 px / 500, `#334155`                       | Monospace, 11 px / 500, `#1F2937`                                                                         | Keep semantic text                                                    |
| Phone                                   | Monospace, 11 px / 400, `#64748B`                       | Monospace, 11 px / 400, `#64748B`                                                                         | Explicit muted text and normal weight                                 |
| Metadata dot                            | `#CBD5E1`                                               | `#64748B`                                                                                                 | Border subtle                                                         |
| Username                                | Inter, 11 px / 400, `#94A3B8`                           | Inter, 11 px / 400, `#64748B`                                                                             | Explicit muted sans-serif text                                        |
| List inset / maximum                    | 4 px vertical / 224 px                                  | 0 px / 224 px                                                                                             | 4 px / 224 px                                                         |
| Footer inset                            | 6 px / 12 px                                            | 4 px / 12 px                                                                                              | Keep v8                                                               |
| Popup width                             | 478 px                                                  | 478 px                                                                                                    | Keep                                                                  |

White on orange is an owner-directed visual exception for aria-hidden decorative initials. The meaningful selected name retains the contrast of the darker text token. Record actual after measurements in the task evidence.

Documentation Impact: REQUIRED

Update the task record, design-system and reusable-component guidance as relevant. Preserve historical snapshots. Stop at Task 04 for owner review.

The CSS policy treats a border variable used as visible text as a semantic misuse. The v9 reference deliberately uses the requested border-subtle token on the aria-hidden metadata dot, which has the role of a separator. Validate this exact fixture declaration and continue rejecting the token for labels and production text.

The 240 px selected option has a 144 px metadata lane after the scroll gutter, avatar and Check. Code, two 6 px gaps, separator and phone occupy 148 px even with the username hidden. Allow the option phone to ellipsize in that lane after hiding the username and its separator. The selected-control phone policy and full DOM/accessible phone text remain intact.
