# NEXORA-077 — Retail Package Table Visual Fidelity Remediation

Task ID: NEXORA-077
Classification: SIGNIFICANT

Plan revision: rev-2026-12-03-retail-customer-column-v2

Reviewed baseline: a1687d6463e7fcdd48cde293b6927efc6527317c

Prototype ZIP (3) SHA-256: e5c253fecd9ee0d9a97b6572d80cd9e704b226182f0466e8acaba3cb78369fe

## Scope and reuse decision

| Defect / Capability                         | Existing owner                                                          | Selected design and verification                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F01: Retail table vertical column borders   | `retail-packages.module.css` (`ListTable.module.css` untouched)         | Add feature-local `border-right` dividers (`rgba(255,255,255,0.1)` on `th`, `0.15` on sticky tracking `th`, `--color-border` on `td`). Keep `ListTable.module.css` horizontal-only for other lists.                                                                                                                              |
| F02–F05: `MÃ VẬN ĐƠN` cell & carrier meta   | `RetailPackageTable.tsx`, `retail-packages.module.css`                  | Replace centered `36px` `Button` with left-aligned inline native `<button>` (`padding: 0`), `12px` bold monospace `--amber-700` dotted-underline code, adjacent `20px` `CopyButton`, and honest `pkg.carrierLabel` (`10.5px`, semibold `--gray-700`, no hardcoded account name).                                                 |
| F06–F09: `CustomerCell` & dense row height  | `CustomerCell.tsx`, `CustomerCell.module.css`, `RetailPackageTable.tsx` | Document scoped Retail dense-table action exception (`20px`–`24px` icon / inline text native `<button>`s) in `design-system.md` while keeping shared `Button` (`36/40/48px`) unchanged. Render flush-left `"Gắn khách hàng"` + `"Chưa liên kết"`, `24px` `Pencil`/`MoreHorizontal`/`Eye` buttons, and ~`52px`–`54px` row height. |
| F10–F12: Header, columns, skeleton & states | `retail-packages.module.css`, `RetailPackageTable.tsx`                  | Align `th` typography (`11px`, `10px 12px` padding, `tracking-tight`), body cell padding (`8px 12px`), sticky tracking shadow, `52px` skeleton rows, empty/error/mobile card parity.                                                                                                                                             |
| F13: Visual & DOM geometry verification     | `apps/web/test/**`, `scripts/retail-*.mjs`, Chromium                    | Write failing tests first (RED -> GREEN), run headless Chromium geometry + screenshot comparison against prototype ZIP (3), inspect screenshots, and run full repo quality gates.                                                                                                                                                |

## Out of scope

- Sidebar, Header, Breadcrumb, AppShell, Toolbar, TabBar, Search input, `Chưa liên kết` quick filter/counter, row selection checkboxes, bulk actions, sharing icons/modals, `CustomerSelector`, backend/API/DB/migrations, CI/ENV changes.
- Global `ListTable.module.css`, `Controls.tsx`, `Controls.module.css`, and `tokens.css` remain unmodified unless a strict token gap requires a semantic addition.

## Documentation impact

`REQUIRED`: Update `docs/architecture/design-system.md` to document the Retail dense-table action exception and Retail vertical column gridlines, and update `docs/tasks/active/NEXORA-077-retail-customer-column.md` with v2 plan binding and verification evidence.
