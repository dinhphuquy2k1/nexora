# NEXORA-079 — Source-driven visual fidelity and result footer (v7)

Task ID: NEXORA-079
Classification: SIGNIFICANT
Plan revision: rev-2026-12-05-searchable-combobox-v7
Reviewed baseline: 19f82e322ec58d3d2ae978b9ae6a7abf35c99b44

Task 04 follows [v6](./NEXORA-079-rev-2026-12-05-searchable-combobox-v6.md). ZIP SHA-256: `3bf264fd3234c874a6f3050a4659c7baef3006a4860df47c484f71195e701588`.

## Source and reuse audit

| Source                                          | Nexora owner and decision                                                                                                                                                                                                             | Verification                                                                                   |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `CustomerSelector.tsx` 182–288                  | Reference selected renderer owns identity. Shared Combobox owns the editable field and Clear/Trigger primitives. Compose existing ghost icon Button styles through `buttonClassName`.                                                 | Measure compact and rich selected, hit targets, native focus and mobile widths.                |
| `CustomerSelector.tsx` 291–429                  | Shared Base UI positioner and popup own geometry, option state and indicator. Reference renderer owns avatar, name and metadata.                                                                                                      | Compare selected and selected-open captures, verify clipping and token overrides.              |
| `CustomerSelector.tsx` 423–429                  | Informational result footer is present on ready lists, independent of pagination. `formatResultCount({ loadedCount, total? }): string` changes wording alone. Pagination feedback is a separate sibling using existing Shared Button. | Count vocabulary, no fake total, loading/error retention, keyboard hint and footer visibility. |
| `CustomerAssignmentModal.tsx` 86–213 and footer | Reference fixture uses Shared Overlay and Button. Layout follows header, two-by-two shipment summary, selector and actions.                                                                                                           | Desktop 520 px, narrow field, modal scrolling, popup portal/flip and Escape.                   |
| `src/index.css` and mock customers              | Use semantic Nexora tokens and the 11 active mock records. Keep sample data and responsive identity layout within the reference fixture.                                                                                              | Compare paired captures and check no fixture logic reaches production.                         |

## Token mapping

| Role                              | ZIP                                        | Nexora decision                                                                   |
| --------------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------- |
| Height and radius                 | 36 px, 8 px                                | `--control-size-default`, `--control-radius`                                      |
| Input font and glyph              | 12 px, 14 px                               | Canonical `--control-font-size-default` (14 px), `--icon-control-default` (16 px) |
| Option/selected name and metadata | 12 px, 11 px                               | `--font-size-sm`, `--font-size-xs`                                                |
| Avatars                           | 20 px selected, 28 px option               | Fixture decorative geometry                                                       |
| Selected avatar                   | Navy and white                             | `--color-primary`, `--color-text-on-dark`                                         |
| Selected option avatar and label  | Orange avatar, white initials, orange name | `--color-accent` avatar with readable navy initials, `--color-accent-text` name   |
| Footer                            | 10.5 px, 6/12 px padding                   | `--font-size-xs`, `--space-1` / `--space-3`                                       |
| Viewport, gap and modal           | 224 px, 4 px, 520 px                       | Local 14 rem max, Base UI offset, Shared Overlay                                  |

Only optional formatter API is added. Keep option sizing, selection/editing, request lifecycle and native Overlay ownership. Use the existing functional fixture and acceptance harness alongside a separate query-param visual fixture. Commit Task 04 separately and stop for review.

Documentation Impact: REQUIRED

Update the task record and reusable-component registry. Preserve historical snapshots.

## Browser finding and focused scope revision

Base UI 1.9.0's out-of-popup input uses modal floating focus management with an untrapped typeable combobox. On the existing functional fixture, a browser Tab from the open input skipped the portalled Load More button and focused the first control in the next field. Keep the portal and Base UI selection/navigation. Add a local Tab handoff only when the current pagination action is present, with reverse Tab to the input and forward Tab continuing from the field. Verify with real browser key events. Initial Retry and broader portal readiness remain assigned to Task 06.
