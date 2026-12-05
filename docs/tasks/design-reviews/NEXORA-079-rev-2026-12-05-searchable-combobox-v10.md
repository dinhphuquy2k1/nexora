# NEXORA-079 — Task 05 Infinite Scroll & Async Lifecycle Hardening (v10)

Task ID: NEXORA-079
Classification: SIGNIFICANT
Plan revision: rev-2026-12-05-searchable-combobox-v10
Reviewed baseline: 5a9c30fbc70eb6409dc073a5141d62ba0ea0b28a

Follow [v9](./NEXORA-079-rev-2026-12-05-searchable-combobox-v9.md) while freezing all v9 styling, layout, typography, hit targets, option slots, portal positioning, and Shared Overlay visual contracts.

## Scope

Harden `SearchableCombobox` infinite scroll emission gating, observer lifecycle fencing, selectable collection isolation, scroll reset ordering, popup action unmount focus restoration, and consumer async lifecycle coordination (`F01`–`F09`) strictly inside `packages/ui`, fixture harnesses, unit/browser verification, and canonical docs. Production Customer/Shipment features, backend, SDK, and Task 06 hosted/Docker acceptance remain out of scope.

## Plan and reuse

| Concern                     | Owner & reuse                                                                                    | Target design                                                                                                                                                                    | Verification                                                   |
| --------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Pagination request identity | `@nexora/ui` (`SearchableCombobox.tsx`)                                                          | Require `requestKey: string` on `ComboboxPagination` `kind: "has-more"` without adding cursor/page/abort/fetch state to shared props.                                            | `@nexora/ui typecheck` & consumer fixture compilation          |
| Load-more emission guard    | `@nexora/ui` (`useComboboxLoadMore.ts`)                                                          | Replace `inFlight`/`lastKind`/`lastItemCount`/`syncState` inference with `(datasetKey, emittedRequestKeys)` explicit identity guard (`setDataset`, `tryTrigger`).                | Unit tests `AC-05-01`–`AC-05-09`                               |
| Observer fencing & commit   | `@nexora/ui` (`useComboboxLoadMore.ts`)                                                          | Move committed options & `setDataset` into `useIsoLayoutEffect`; remove render-phase mutations; share one `triggerCurrentLoadMore`; fence callbacks via `observerGenerationRef`. | Unit observer tests `AC-05-10`–`AC-05-18`                      |
| Selectable collection gate  | `@nexora/ui` (`SearchableCombobox.tsx`)                                                          | Derive `selectableItems` (`status.kind === "ready" ? uniqueItems : EMPTY_ITEMS`), `knownItems`, `canLoadMore`, and ready-only `"item-press"` validation.                         | Unit & CDP tests `AC-05-19`–`AC-05-27`                         |
| Scroll lifecycle            | `@nexora/ui` (`SearchableCombobox.tsx`)                                                          | Track `{ datasetKey, viewport }` in `lastScrollResetRef`; run `viewportEl.scrollTop = 0` in `useIsoLayoutEffect` strictly before observer setup.                                 | CDP scroll measurements `AC-05-39`–`AC-05-43`                  |
| Popup action focus return   | `@nexora/ui` (`SearchableCombobox.tsx`)                                                          | Add `activatePopupAction` for Initial Retry / Load More / Retry Load More + layout-phase focus recovery when focused popup action unmounts while popup stays open.               | CDP Enter/Space/mouse/touch & external unmount `AC-05-44`–`50` |
| Consumer async coordination | Fixture (`searchable-combobox-entry.tsx`, `searchable-combobox-reference.tsx`)                   | Replace distributed query triggers, `closedEditQueryRef`, and boolean `loadMoreLockRef` with one committed coordinator, `AcceptedDataset`, owned `RequestIdentity`, no-progress  | CDP structured request event logs & stale-lock `AC-05-28`–`38` |
| Visual & CSS freeze         | `SearchableCombobox.module.css`, `tokens.css`, `Controls.*`, `Overlay.*`, `reference.module.css` | Unchanged (`v9` visual contract frozen verbatim).                                                                                                                                | `form-control-contracts`, `shared-ui`, visual smoke assertions |

## Documentation Impact

Documentation Impact: REQUIRED

Update `docs/architecture/reusable-components.md` (document explicit `datasetKey` / `requestKey` contract, Shared UI vs consumer ownership, retry/cancellation/no-progress policies, and `renderItem`/`renderSelected` non-interactive slot contract) and `docs/tasks/active/NEXORA-079-shared-searchable-combobox.md` while preserving historical snapshots `v1`–`v9`.
