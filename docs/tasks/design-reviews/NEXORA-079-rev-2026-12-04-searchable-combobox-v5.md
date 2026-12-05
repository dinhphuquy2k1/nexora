# NEXORA-079 — Task 03 verification and corrections (v5)

Task ID: NEXORA-079
Classification: SIGNIFICANT
Plan revision: rev-2026-12-04-searchable-combobox-v5
Reviewed baseline: b96487a6a38f123e2122de4ce8d346d79c819536

The PR already contains [snapshot v4](./NEXORA-079-rev-2026-12-04-searchable-combobox-v4.md) and the initial Task 03 code. Preserve that historical snapshot. This revision covers corrections within Task 03.

- Reuse Base UI 1.9.0 and its typed event details. Single-select editing sends `input-change` for the typed query and may send `input-clear` for the selected value. Handle the former for query edits and cancel the latter for selection. Library-driven query resets and the repeated `clear-press` input callbacks must not publish search events. Consumers retain ownership of controlled search state.
- Commit only non-null enabled items on `item-press` and allow `clear-press` to emit null only when the closed clear control is available. Keep stable-key deduplication and leave legitimate same-key presses free to close the popup.
- For typing into a focused, closed selected input, use inserted event text when present. This keeps surrounding label text out of server queries and preserves paste or an explicit replacement matching the selected label.
- Keep the single Base UI input and the decorative rich presentation. Preserve callback-ref cleanup on React 19, native dialog autofocus, and the installed Clear primitive’s focus handling.
- Extend existing browser assertions for exact search and selection counts, Ctrl+A/Delete, same-key reselection, and Enter during composition or with empty results. Reuse the existing CDP harness and native Overlay fixture. Re-run typechecks, unit and contract suites, browser checks including runtime token overrides, and governance gates.

Documentation Impact: REQUIRED

Update the reusable component registry and task evidence. Scope ends at Task 03.
