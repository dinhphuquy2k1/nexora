# NEXORA-088 · Customer Create and Edit reference migration

Task ID: NEXORA-088
Classification: SIGNIFICANT
Plan revision: rev-2026-12-09-customer-drawer-reference-v2
Reviewed baseline: 8d16e2b842d3277703098dcabefebf49c7a3895d
Documentation Impact: REQUIRED

## 1. Identity and reference

PR #87 is merged at the exact inspected `origin/main`. Task IDs were checked
against tracked active/completed/design records and GitHub titles. Branch
`feat/customer-drawer-reference-migration` started from the clean merged tree.
The supplied ZIP digest is
`2ea787f28e83ebbc05e2733ed9470dbf84d7d598b9670769e3b45dd682dc0084`.
Inspected its five named Customer components and both supplied screenshots.
The overview image establishes the main hierarchy and the scrolled crop shows
optional fields. The owner explicitly requests initially collapsed disclosure.
The ZIP uses simulated persistence and its own modal. Production contracts
come from Nexora.

## 2. Scope and acceptance

Create and Edit share right-aligned full-height shell, 580px max width, navy
header, orange icon, two-action footer and independently scrolling body.
Keep Overlay native semantics, focus return, all Customer payload and
settlement guarantees, original Edit status/addresses, and independent address
and confirmation UI. Add no fields outside the owner's list. Create succeeds
with one POST and offers an explicit View Profile link only after the
existing in-scope read. Unknown outcomes retain their existing recovery path.

## 3. Sources and ownership

Read the required AI sequence, ADR-009 and review template/skills, Design
System/reuse/frontend, Customer domain, Testing Operations and NEXORA-081
plans/active record. Inspected `CustomerDrawers`, `CustomerProfileFields`,
`AddressForm`, `CustomerFieldFeedback`, `customers.module.css`, list/detail
mounts, `payload`, `errors`, `api`, `mutation-policy`, `useCustomerMutation`,
`Overlay` and `Toast`. Read pinned Next Server/Client Component guidance.
Tier B Customer owns drawer composition and its field order. Tier A owns
native overlay, standard controls and Toast. Server DTOs/domain remain
authoritative for normalization, recipient fallback, uniqueness and status.

## 4. Field contract before JSX

| Field / DOM name                 | Nexora current                                                                           | ZIP display/behavior                       | Selected contract                                                                                                         |
| -------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| Name `name`                      | Text, required, max 200. Trim and bound, Create/PATCH                                    | 120, `Nguyễn Thị Lan` placeholder          | 200 and same native/payload rules, adopt placeholder                                                                      |
| Phone `phone`                    | Text, required, raw max 64, server canonicalizes, checks owner uniqueness                | 20, local duplicate search, `0988 123 456` | 64, server validation/409, adopt placeholder                                                                              |
| Email `email`                    | Email optional, 254, trimmed, empty omitted on Create/null on PATCH                      | 120 and `ten@example.com`                  | 254, native email constraint, disclose/focus invalid                                                                      |
| Note `note`                      | Textarea optional, 5000, empty omitted on Create/null on PATCH                           | 500                                        | Shared Textarea 5000, scoped optional copy                                                                                |
| Status `status`                  | Edit native Select ACTIVE/INACTIVE, diff only PATCH                                      | ZIP status buttons and confirmation        | Existing Select and enums, shown in Edit only                                                                             |
| Label `label`                    | Optional TextInput 100, preset strings, blank omitted on Create                          | Presets plus Khác, custom 50               | Create chips, optional shared TextInput 100; each choice changes actual draft. Legacy address editor stays as is.         |
| Recipient name `recipientName`   | Text 200, optional on Create, independently falls back on backend; edit Address required | 120, placeholder sample                    | 200, same independent omission/fallback, adopt sample                                                                     |
| Recipient phone `recipientPhone` | Text 64 raw, optional on Create; validates independently; edit Address required          | 20, placeholder sample                     | 64 and server phone rule, adopt sample                                                                                    |
| Country `countryCode`            | Required ISO field max 2, initial draft VN, part of payload                              | Hidden VN                                  | Hidden immutable VN for Create UI, retain draft and payload, no hidden focus. Standalone address retains visible control. |
| Address `addressText`            | Required shared Textarea 2000, trimmed and bounded                                       | 300, address example                       | 2000, native required and newline, approved placeholder                                                                   |

All values remain controlled. Existing DOM names and payload mapping survive.
Keep Create structured error allowlist and `CustomerFieldFeedback` field IDs,
`aria-invalid`/`aria-describedby`, edit-safe generic feedback and 409 phone
association. Country server feedback remains visible inline without focusing a
hidden control. Optional display moves existing fields without changing API typing.

## 5. Visual token mapping before CSS

| Visual element         | Reference intent                                            | Selected Nexora contract                                                              |
| ---------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Side panel             | 580px desktop / full width if narrower                      | Existing side Overlay plus profile-only layout                                        |
| Header                 | Navy, white title, muted white subtitle                     | `--color-primary`, `--color-text-on-dark`, `--color-text-on-dark-muted`               |
| Icon / section symbols | Orange icon square, orange pin and navy dot                 | `--color-accent`, `--color-text-on-accent`, `--color-primary`; existing lucide family |
| Controls               | 36px, 14px, 8px, placeholder/focus                          | Native shared TextInput, Textarea, Select and Button; canonical control tokens        |
| Spacing                | 20px desktop/16px mobile, 8/12/16/24px rhythm               | `--space-5`, `--space-4`, `--space-2`, `--space-3`, `--space-6`                       |
| Card and footer        | Thin pale border, light neutral header/footer, surface body | `--color-border`, `--color-surface-muted`, `--color-surface`, `--radius-md`           |
| Labels/help            | 14px/12px, red required marker                              | `--type-label-size`, `--type-small-size`, `--color-status-error-text`                 |
| Backdrop               | Existing dark tint plus slight blur                         | Native backdrop tint and scoped profile blur                                          |

Shared three-row Textarea remains authoritative. The reference card header is a
native disclosure interaction with a two-line layout and shared focus token.
No global overrides, tokens or focus trap. Shared footer controls retain all
standard states.

## 6. Mandatory Reuse & Design Audit

| Field                    | Form and shell                                                                                                                                   | Success action and evidence                                                                                                                                                                                  |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Component                | Existing Customer drawer, fields, scoped layout and disclosure                                                                                   | Existing Customer mutation and shared Toast                                                                                                                                                                  |
| Existing implementations | `CustomerDrawers.tsx` → DrawerFrame → `packages/ui/src/Overlay.tsx`; `CustomerProfileFields.tsx`, `AddressForm.tsx`, `CustomerFieldFeedback.tsx` | `useCustomerMutation.ts` gates on authoritative read; `Toast.tsx` owns live status/dismissal; `scripts/customer-browser-checks.mjs` owns authenticated tests                                                 |
| Domain owner             | Customer UI and shared Tier A controls                                                                                                           | Customer owns returned ID and settlement, shared UI owns notification presentation                                                                                                                           |
| Reuse alternatives       | Use current frame and field renderers or copy ZIP's custom modal                                                                                 | Page-local banner or minimal optional Toast action                                                                                                                                                           |
| Selected approach        | Share one scoped profile frame; separate required/optional field sections through current owners; isolated initial-address display mode          | One optional Toast action slot, native Next link supplied by Customer, persistent while actionable. Create suppresses default early success toast and enqueues one only when existing success callback runs. |
| Rationale                | One set of field semantics and local CSS ownership                                                                                               | Keeps explicit navigation and the canonical live region with no duplicate notice                                                                                                                             |
| Risks                    | Hidden invalid native input, hidden error focus, disabled dismiss, legacy address leakage                                                        | Stale read, unknown commit without ID, premature action, changed default Toast behavior                                                                                                                      |
| Verification             | Real Chromium responsive, errors, keyboard and standalone address/confirmation                                                                   | Exact POST/PATCH counts, read-held and unknown outcomes, shared Toast test and authenticated runtime                                                                                                         |

## 7. Interaction design and PLAN ISSUE

PLAN ISSUE: Current generic hook enqueues success immediately after a confirmed
write, before read reconciliation. The approved actionable Create notice cannot
reuse that timing. Add an opt-out to the existing mutation success notification
only for Create. Feed the existing settled callback to notification delivery;
no retry, write outcome, lock, authoritative read or blocked logic changes.
The action uses the real returned ID, never for an unknown write. Other
mutations keep their existing success notifications. Only action toasts persist
past the ordinary timeout so keyboard users can reliably find them.

Keep optional controls mounted in a hidden content element. Native invalid
capture reveals and re-reports the first invalid optional control after it can
be focused, while an earlier visible invalid control retains native priority.
Structured optional errors open the card before existing focus/scroll logic.
Custom label mode changes the current value explicitly. Keep density hooks and
details only in the profile class, preserving unrelated address drawers.

## 8. Compatibility, safety and rollback

No changes to Customer API, SDK, DB, authorization, uniqueness, fallback,
transaction boundaries, production route/controller structure or dependencies.
No manual backup or user-volume action. Roll back the scoped UI/test/docs
commits through Git. Customer mutations already performed remain in the backend.

## 9. Test and evidence plan

Start with changed SSR expectations and preserve native submit regression
checks. Extend the existing authenticated Customer harness for viewport cases,
explicit disclosure interaction, hidden invalid email and real reconciled view
link. Use existing compiled Next/CDP and synthetic fixture locally for
before/after screenshots, computed geometry and interaction, separate from
real backend smoke. Capture/match 1440x900, 1366x768, 601/600/580x650,
390x844, 375x667 and 390x420. Review real outputs side-by-side. Test
API phone/recipient errors, bounded pending recovery, one Create POST and Edit
PATCH, address regression, and focus return in the canonical browser suite.
Run focused, full quality and exact hosted Foundation with independent review.
Generated media stays out of Git.

## 10. Lifecycle and files

NEXORA-087 merged, with a failing initial main Foundation run. NEXORA-081 retains
its historical pending visual/independent acceptance. Keep unresolved inherited
gates visible and do not rewrite historical snapshots. This task records the
new visual verification separately.

Allowed additions: this plan and the active task. Edit Customer drawer/profile
fields/address form/style/mutation success presentation, optional Toast slot/
styles and existing tests/harness, Frontend/Testing/Reuse documentation for the
changed contract. No file deletions or workflow changes. If material scope
changes, amend the documented plan before implementation.

## 11. Independent review remediation before code

This revision supersedes the implementation decisions in [v1](NEXORA-088-rev-2026-12-09-customer-drawer-reference-v1.md) where described below. The immutable v1 snapshot and original baseline stay valid historical records. The independently reviewed candidate was `c159e1b77a42765f1cc359cd413bf3d3d640b267`.

- **P1, Toast viewport ownership.** An earlier Create receipt can currently move into a later modal. Its focusable link could bypass the later mutation's dismissal/settlement guard. Limit any toast carrying an action to the workspace viewport. The notification stays queued until the modal closes. Existing message-only notifications retain their active-modal viewport, order, styling and timer behavior. Implement this in the existing Toast viewport without changing Overlay or adding another notification channel. Use the existing Chromium harness to seed a real Create receipt, open a second Customer drawer, hold its request, and prove that the old action is absent during the write and available again after safe dismissal. Verify ordinary modal notifications remain available.
- **P2, optional label correction.** A server label error can expose an input over an unset/preset label. Enter custom label mode on the first edit of that input so clearing structured feedback never removes the correction control. Other field and preset contracts remain authoritative. In Chromium inject one controlled structured 400 for the already existing Create endpoint, focus and type into the automatically revealed control with no explicit custom selection and verify the edited value survives continuation. This exercises existing error projection and does not change validation authority.

The shared component audit remains Tier A Toast viewport and Tier B Customer composition. Re-run the full quality suite and exact-head hosted verification with fresh review after both corrections.
