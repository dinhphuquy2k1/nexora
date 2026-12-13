# NEXORA-095 · Round 6 prepare Sharing before opening

Task ID: NEXORA-095
Plan revision: rev-2026-12-13-sharing-v6
Reviewed baseline: dc6073c59fd1085ff950ad5bb1fd35aa4b286bd5
Classification: SIGNIFICANT
Documentation Impact: REQUIRED

## 1. Task and scope

Continue draft PR #92 on base `1daea7d00d3a5b9d144b638cefaad0c0adb369fe`. Preserve v1–v5 immutable snapshots. Retail toolbar, Customer toolbar and the Customer row action prepare accepted Sharing data before mounting the existing modal. Initial loading belongs only to the originating button. Preserve prepared and explicit partial states, v4 dismissal, v5 geometry and action behavior. Full single Sharing, link functionality, global controls, dependency changes and backend changes are outside this revision.

## 2. Existing code and cause

Searched `openShareSession`, `openSharing`, `renderShareSession`, `initialSource`, `readInShareBatches`, `observeSharingLinkage`, `returnFocus`, `aria-busy` and `RefreshButton` within both lists, Sharing, existing fixture/runners and shared lists. At the reviewed HEAD Retail mounts from `RetailPackageListPage.tsx:524`, Customer from `CustomerListPage.tsx:211`. Neither injects source. `BulkShipmentShareDialog.tsx:143` fetches on mount and its loading-only body changes the natural height. The established geometry is correct for prepared content.

## 3. Canonical owners

ADR-009 and the implementation workflow govern plan binding and verification. Frontend architecture owns the Sharing and list contracts. The design system and reusable components registry govern existing Button, Overlay, brief live feedback and loading patterns. Testing operations owns Chromium and disposable authenticated browser commands.

## 4. Contracts and reuse audit

| Concern         | Existing owner                                                                           | Alternatives                                     | Decision and rationale                                                                                                     | Risk and verification                                                                       |
| --------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Initial read    | Sharing `read-retail-share-source.ts`, `read-customer-share-source.ts`, `share-draft.ts` | Duplicate reader or change the API               | Use existing adapters, UUIDs, canonical draft readiness and bounded reads                                                  | Deferred response, partial, zero, unknown and exact API calls                               |
| Session state   | Retail list reservation, Customer settled read and Sharing session                       | Move page controller or duplicate async logic    | Feature-local preparation hook owns operation, cancel, settlement and open state. Pages keep eligibility                   | Initial and completion admission, stale fences, older completion cannot clear newer spinner |
| Trigger loading | Shared Button and List RefreshButton                                                     | Public loading API or separate page spinners     | One Sharing icon component and CSS, native disabled, aria-busy and polite feedback. Preserve dimensions and reduced motion | Actual before/pending/after sizes and other actions                                         |
| Failure         | Workspace 401 policy, `isShareAccessDenied`, existing Toast                              | Global error flow or modal placeholder           | Brief safe feedback for current non-401 failures outside the modal. Treat unresolved or failed data by usability           | None/partial data, retry, denied and aborted reads                                          |
| Focus           | SharingDialogShell native Overlay and heading fallback                                   | Change Overlay or infer focus after async        | Pass the actual originating trigger plus page-scoped heading fallback, retaining fixture fallback                          | Toolbar and row, disconnected and stale trigger, competing overlay                          |
| Assignment      | Retail page controller `observeSharingLinkage`, modal `refresh`                          | Duplicate reconciliation or move write lifecycle | Observe the accepted authoritative selected rows once before modal publication. Refresh paths retain current behavior      | Unknown-write outcomes, missing rows, source fences, zero POST replay                       |
| Test seam       | Retail `renderShareSession`, existing Chromium and authenticated runner                  | Separate fixture bypass path                     | Inject a fixture source reader through the same preparation lifecycle and pass its output to the renderer                  | Production route assertions first; focused isolated fixture supplements                     |

## 5. Alternatives and ownership

Fetching in the modal leaves the intermediate top layer and resize. Prefetch on checkbox uses unaccepted scope and extra requests. Fetch on accepted click once and mount with required `initialSource`. A sharing-specific hook owns request identity and reservation, without a generalized async overlay.

Shipment still owns linkage, Customer owns its read identity and eligible Shipment totals. This is a read-only presentation lifecycle change in existing bounded contexts. There are no new aggregate mutations, domain commands, transaction locks, data migrations, or ports. Existing expected-null Assignment and recovery remain authoritative.

## 6. Admission and state

Snapshot a normalized distinct UUID entry, trigger, Workspace epoch, route, page admission and loader. Synchronously reserve before invoking a reader. Page-specific pending admission includes accepted URL/query, settled read identity/revision, API and selection scope. Only the current operation with the same admission, current route, live trigger and epoch can commit. Preparation itself may disable its trigger without invalidating completion. Cancel when pending admission, session, route, or page ownership changes, and abort on unmount. A token-owned cleanup never clears a later reservation. Active prepared modals retain their existing scope, including a valid Retail refresh after Assignment. Lists and routing remain usable outside the temporary admission lock.

## 7. Usability and failure

Compute initial draft readiness from authoritative projections. A known-zero Customer or an unknown optional eligible total with valid identity can configure. A valid Retail unlinked selection can resolve Assignment. Usable partial data retains missing and read-failure semantics, unknown totals and issuance gating. If no usable group or Shipment remains, distinguish a failed read from unavailable records and leave selection available for another attempt. Use shared authorization classification and existing workspace 401 handling. Aborted or superseded results are silent. No automatic retries or new alerts inside an empty modal.

## 8. Concurrency and performance

Keep four concurrent operations and both read stages as they are. Do not search or load previews in preparation. No new cache, bulk endpoint or SLA. Do not observe stale, foreign or missing Shipment rows as evidence for Assignment. An accepted result is observed only for actual returned selected rows. Cancel only reads and retain all committed writes.

## 9. Compatibility

Required prepared source replaces the obsolete optional first load because all valid consumers can pass it, including the fixture. Keep explicit refresh/retry, v4 dismissal and v5 visual/control semantics. Existing SDK, API, data, shared controls, global tokens, packages and persistence contracts remain intact.

## 10. Verification

Record RED on reviewed HEAD with a deferred read from the real authenticated entries. Add deterministic loading, no duplicate, first frame, focus, stale response, error/retry, retention and lazy preview assertions in existing suites. Observe real request counts and durations for representative entries. Inspect before, pending, first visible and settled captures and dimensions. Run canonical local and hosted tests on recorded revisions.

## 11. Binding

Update the active task, frontend architecture, testing guide and PR preflight. Record exact evidence and preserve the draft PR for owner review. Report independent review if available, otherwise record the declared fallback. No new approval is required to begin code after this plan is bound.

## 12. Plan issues

None pending. A change to a public shared control, data contract or owner scope requires a different decision.
