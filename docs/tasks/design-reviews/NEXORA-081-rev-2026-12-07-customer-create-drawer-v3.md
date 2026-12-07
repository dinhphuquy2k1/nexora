# NEXORA-081 · Create Customer drawer refinement

Task ID: NEXORA-081
Plan revision: rev-2026-12-07-customer-create-drawer-v3

## 1. Task metadata

- Classification BOUNDED.
- Documentation Impact REQUIRED.
- Branch `feat/nexora-081-create-customer-drawer`. No PR at planning time.
- Reviewed application baseline `6b27d65811139f5229f1410f0e8c544fea340ceb` on origin/main. The branch adds closure-only commit `281b4fe21176e5e9e548d6c878c75780b5f05b2b`.
- SHA-256 is recorded in the active task after formatting this snapshot.

## 2. Scope and provenance

Refresh only the Create Customer drawer presentation. Source, recorded user decisions, and repository records of the ZIP inform this reconstructed revision. The original v1/v2 bytes, the ZIP `remix-nexora-logistics-management.zip`, and reference image bytes were absent from the accessible workspace at review time. [NEXORA-031 M2](NEXORA-031-rev-2026-10-24-customer-ui-m2-v2.md) records the reference `CreateCustomerDrawer.tsx` source identity. The 10–12px typography and 32px controls come from the user's comparison notes. Direct ZIP and image comparison remain open. v3 is a new plan, with no claim of reproducing either lost snapshot or recovering its exact copy table.

The user's dimensions, keyboard model, field list and business rules are binding. Keep unchanged source text where the conversation provides no exact replacement, with the small v3 proposals listed below. Edit Customer, Add/Edit Address, Delete confirmation, list, API, schema and shared UI APIs are outside presentation scope.

## 3. Canonical owners

[Design System](../../architecture/design-system.md), [Frontend](../../architecture/frontend.md), [Reusable Components](../../architecture/reusable-components.md), [Customers](../../domains/customers.md) and [Testing](../../operations/testing.md). [ADR-009](../../decisions/mandatory-pre-code-design-review.md) governs plan and review. Customer Domain continues to own validation, owner access, atomic creation with an initial default address and normalization. This presentation change introduces no aggregate, value object, use case, port, infrastructure mapping or persistence work.

## 4. Component inventory and search

Reviewed `apps/web/features/customers` for `DrawerFrame`, `CustomerDrawer`, `AddressForm`, `CustomerProfileFields`, `createCustomerPayload`, `useCustomerMutation`, `ReconcileNotice` and callers. Reviewed `packages/ui/src/{Overlay,Controls}.tsx`, feature styles, root tokens, and `scripts/customer-browser-checks.mjs` for native form, busy and recovery behavior. Existing form's primary create is second in visual hierarchy but first in submit order. Current right drawer is 540px, address drawer 520px and confirmation min(28rem, viewport minus existing gutters).

## 5. Reuse audit

| Component / current owner                      | Alternatives                               | Selected approach and rationale                                                                                         | Risk and verification                                                     |
| ---------------------------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Shared native Overlay and Customer DrawerFrame | New overlay versus explicit create variant | Keep native dialog, dismissal/restore flow and frame; compose create-only CSS and dark close variant                    | Measure focus and other overlay geometries                                |
| CustomerProfileFields and AddressForm          | Duplicate field tree versus reuse          | Preserve labels, options, names, requirements, limits and controlled drafts. Style only through scoped ancestor/classes | Compare nine controls and error association with baseline                 |
| CustomerDrawer submit and useCustomerMutation  | Separate controller versus reuse           | Keep submit callback, create/update, recovery and single-flight authority. Change only Create footer composition        | Count events and requests, test native invalid/Enter and dropped response |
| Shared Button and semantic tokens              | Custom controls versus built-in            | Existing secondary/emphasis/ghost-on-dark, native hidden submitter after default                                        | Check sizes, focus, tab sequence, and hidden submitter validity           |

## 6. Source to target and layout specification

| Part          | Current Nexora / reference record                   | v3 target                                                                                                                   | Tokens / reason                                                                                        |
| ------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Overlay       | Existing right drawer 540px                         | Right edge pinned, width min(580px, 100vw), full width through 580px, 100dvh                                                | Width is requested geometry; existing surface/elevation and native inerting                            |
| Header        | Light content-height header                         | Navy, title/subtitle and close visible, intrinsic height, normal-case title                                                 | Primary surface, text-on-dark, text-on-dark-muted, card heading/body roles, shared ghost-on-dark close |
| Body          | Form body already owns scrolling                    | Independent flex scroll; long content wraps; grouped profile and initial address                                            | 20px default and 16px narrow padding; existing field and text tokens                                   |
| Sections      | Numbered groups with divider                        | Existing two sections with section-heading typography; keep numbers and address/default context                             | Section heading 16/600, body 14, spacing tokens                                                        |
| Fields        | Shared size and label role; reference 32px per user | Shared 36px default input/button, 8px control radius, 14px semantic labels; natural textarea                                | Existing control sizing, focus, hover and disabled                                                     |
| Footer        | Hủy, Lưu khách hàng, Lưu và mở hồ sơ                | Hủy, Tạo và xem hồ sơ, Tạo khách hàng. No actions lost at narrow widths                                                     | Shared secondary and emphasis, existing surface/border, 8px gaps, wrapping                             |
| Narrow layout | Existing Customer styles at 600px                   | Create narrow layout at ≤600px, body 16px and header 12px, single-column recipient pair, footer uses two rows when required | Width and narrow layout are independent thresholds; 581–600 remains 580px wide                         |
| Low viewport  | Drawer body already scrolls                         | Header/footer remain visible while long content scrolls inside body                                                         | Flex min-height zero; no fixed 56px header                                                             |

Source/target deviations explicitly retain Nexora semantic typography and 36px controls over reported ZIP 10–12px and 32px, editable ISO country and initial-default behavior from current source, and native focus and scrolling. Direct visual parity is outside the claim.

## 7. Fields and copy

| Field          | Vietnamese label      | Required/default     | Unchanged validation or semantics               |
| -------------- | --------------------- | -------------------- | ----------------------------------------------- |
| name           | Họ và tên             | Required             | 200                                             |
| phone          | Số điện thoại         | Required             | 64 raw, parsed server-side                      |
| email          | Email                 | Optional             | Email type, max 254                             |
| note           | Ghi chú               | Optional             | Textarea, max 5000                              |
| label          | Nhãn địa chỉ          | Optional             | 100, retain existing four presets               |
| recipientName  | Tên người nhận        | Optional             | 200, independently falls back to customer name  |
| recipientPhone | Điện thoại người nhận | Optional             | 64, independently falls back to customer phone  |
| countryCode    | Mã quốc gia ISO (VN)  | Required, initial VN | Editable two characters, current ISO validation |
| addressText    | Địa chỉ nhận hàng     | Required             | Textarea, max 2000                              |

Keep title “Thêm khách hàng”, subtitle “Tạo hồ sơ và địa chỉ nhận hàng đầu tiên.”, and both source section headings, initial default/address notices, mutation errors, recovery copy and accessible close label. The conversation specifies the three footer labels. v3 proposes “Đang tạo…” on the primary while writing, and separate explicit fallback help (“Bỏ trống tên hoặc điện thoại người nhận để dùng thông tin tương ứng của khách hàng.”). These copy choices derive from current behavior and are not historical v2 approvals.

## 8. Actions and concurrency

| Action                     | Keyboard / submitter                                                                                     | Expected                                                                                                  |
| -------------------------- | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Hủy and close              | Existing button, Escape and guarded dismissal                                                            | No submit, focus returns to trigger                                                                       |
| Tạo và xem hồ sơ           | Visible type button in tab order calls requestSubmit with the same form's hidden submitter after default | One valid submit with open intent, one POST, navigate after read settles                                  |
| Tạo khách hàng             | Visible first type submit                                                                                | One valid submit, one POST, close after read settles                                                      |
| Enter in single-line field | Browser's default submitter                                                                              | Same as Tạo khách hàng                                                                                    |
| Enter in textarea          | Native newline                                                                                           | No submit or POST                                                                                         |
| Invalid, pending, blocked  | Native validation and existing mutation guard                                                            | Invalid activation emits no submit or POST; busy blocks repeat; recovery reads only until explicit choice |

The secondary submitter uses a hidden native button; the shared visible button remains focusable. Existing locks and identities own concurrent/pending behavior. No special key interception or transport change.

## 9. Compatibility and consumer regression

Edit Customer retains 540px and its current header, drawer fields, native submit and PATCH. Add/Edit Address retains 520px and its UI/API. Delete confirmation retains centered sizing and default-address/recovery behavior. List-only and profile callers preserve callbacks. No new API/SDK, DB, authorization, component dependency or migration.

## 10. Planned files and verification

Production: Customer feature `CustomerDrawers.tsx`, its CSS module or create-scoped CSS module, and shared-field consumers only where needed to distinguish create-only help text. Tests: existing Customer drawer/mutation tests and browser harness selectors, plus a focused create browser regression if existing coverage cannot prove request/event counts. Canonical documentation: Frontend Architecture and this active task.

| Acceptance          | Evidence expected                                                                                                                                                                                                    |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TDD                 | Fail a scoped form/render assertion on baseline, then run green; preserve API/payload/reconciliation suites                                                                                                          |
| Geometry            | 1440/1366 desktop, 580/581/600/601, 375/390 mobile and short height; measure resolved width, header/footer position, scroll, colors, font roles, radius, control height; capture and open representative screenshots |
| Native form         | Tab order, primary/secondary mouse and keyboard, implicit Enter, textarea Enter, invalid, pending repeat, dropped response and explicit read recovery; instrument submit events and POSTs                            |
| Consumer regression | Open Edit Customer, Add/Edit Address and Delete, compare geometry and copy; existing tests cover write semantics                                                                                                     |
| Quality             | format, lint/boundaries, docs, preflight, contracts, typecheck/build and relevant tests; exact source SHA and hosted workflow result if available                                                                    |
| Review              | Read-only implementation review against scope, source and checks; record findings and distinguish unavailable reference/manual acceptance                                                                            |

## 11. Readiness and open issues

Review date 2026-12-07. Plan starts PLANNED / NOT VERIFIED. No approval dependency. Missing raw ZIP/image prevent direct reference comparison, while the recorded target and current source support implementation. Material plan changes require a new prospective revision. No other plan issue identified.
