# NEXORA-095 design review · Sharing dismissal and unsaved Assignment

Task ID: NEXORA-095
Plan revision: rev-2026-12-13-sharing-v4
Reviewed baseline: 7e5d2da70b429c13d96c917470daa6575e0872e3
Classification: SIGNIFICANT (existing task, focused presentation revision)
Documentation Impact: REQUIRED

## Scope and owners

The owner approved a deliberate departure from the ZIP dismissal behavior in
PR #92. Temporary Sharing configuration dismisses directly from Retail and
Customer List. Only unsaved Customer choices in the Retail Assignment view
need discard confirmation. The confirmation stays visible independently of
scroll position. Other configuration and Assignment interactions retain the
v3 visual presentation and business rules.

The Shipment write contract, expected-null Assignment SDK, page-owned
recovery and Workspace session fences keep their existing ownership. The
plan adds no commands, storage, aggregate changes, authorization, API, SDK,
schema, global confirmation API or link capabilities. Relevant owners are
ADR-009, the frontend architecture and the testing guide. V1–v3 are immutable.

## Read-only inspection and reuse audit

Inspected `apps/web/features/shipment-sharing` for `dirty`, `confirm`, `back`,
`close`, `assignments` and `.body`, shared UI for `Overlay`, `Button`, `Toast`
and `inert`, and the existing Chromium and authenticated Retail runners.

| Component                 | Existing implementation                                                                             | Owner                              | Alternatives                                                                 | Selected design                                                                                                                                                                                       | Rationale                                                                                                                              | Risk                                                                                                                                  | Verification                                                                                  |
| ------------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Dismissal and draft       | `BulkShipmentShareDialog.tsx`, `ResolveShareAssignments.tsx`                                        | Shipment Sharing                   | Keep inline confirmation or use a single feature policy                      | Drop configuration dirty state. Keep distinct leave destinations and derive the count from the Assignment draft map                                                                                   | Both entries already share the controller. Confirmed and observed rows leave the map                                                   | Back can lead to Configure while full close must restore the caller. In-flight writes and the back-operation lock retain their guards | Strict close matrix, partial and unknown write recovery                                       |
| Confirmation UI           | `SharingDialogShell.tsx`, shared `Overlay.tsx`, `Button`, `ShareConfirmation`                       | Feature presentation and shared UI | Nested native dialog, inline scroll notice, or a layer in the existing shell | A centered accessible `alertdialog` presentation within the current native Overlay, outside the content scroller                                                                                      | A single top layer, body lock, native containment and toast registration. Keep `ShareConfirmation` for scope overwrite and reinclusion | Focus, backdrop click-through, short viewport, interactive modal toasts                                                               | Native Escape, Tab and Shift+Tab, backdrop, viewport fit, scroll measurements and screenshots |
| Focus                     | `SharingDialogShell.tsx` and view-transition heading/scroll restoration                             | Shipment Sharing                   | Additional trap or use native Overlay with an inert content subtree          | Temporarily make the Sharing content inert and hide its toast surface while showing the confirmation. Focus the safe action. Record the last valid local trigger and keep page return focus unchanged | Native Overlay already cycles available controls. Escape handled on the confirmation, backdrop dismissal ignored while pending         | Restoring disconnected or hidden controls, duplicate keyboard dismissal                                                               | Both entry triggers and heading fallback, Assignment keep/discard, actual focus and scroll    |
| Writes and test transport | `save-assignments.ts`, `useShipmentCustomerAssignment.ts`, existing fixture and authenticated smoke | Shipment Assignment                | Extend the controller or keep write ownership and characterize it            | Preserve mutation guards and write reconciliation. Extend the current browser suites                                                                                                                  | Existing closed-over epoch, recovery reservations and release checks are authoritative                                                 | A discarded draft must not be interpreted as a failed or rolled-back write                                                            | Write-in-flight, partial commit, unknown outcome, reopen and no POST replay                   |

## Implementation and acceptance

1. Bind the task and PR to this immutable revision. Add a failing browser
   assertion for ordinary dirty dismissal and for the visible, focusable
   Assignment confirmation. Remove the authenticated runner's permissive
   configuration-discard helper.
2. Keep one Sharing dismissal policy. Request Assignment confirmation from
   either Back action or from every full-dialog dismissal route. Continue
   clears only the confirmation and restores local focus without scrolling.
   Confirmed discard operates directly on the requested destination.
3. Style the centered panel with existing sizing, warning and surface tokens,
   including compact reflow at small viewports. Preserve Configure warnings,
   Assignment input state, native and page selection, and existing write guards.
4. Run focused browser and mutation regressions, authenticated acceptance,
   static checks, `pnpm quality` and the mandatory hosted gates. Review the
   exact diff and capture the popup while Assignment is scrolled to the end.
   Record actual evidence and the independent review disposition.
