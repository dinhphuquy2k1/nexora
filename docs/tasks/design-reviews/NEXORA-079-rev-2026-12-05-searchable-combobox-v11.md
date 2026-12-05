# NEXORA-079 — Task 05 Final Review Fixes (v11)

Task ID: NEXORA-079
Classification: SIGNIFICANT
Plan revision: rev-2026-12-05-searchable-combobox-v11
Reviewed baseline: 613d7c2181b0921e8dc0ee0ba6afd87e8a9382f7

Follow [v10](./NEXORA-079-rev-2026-12-05-searchable-combobox-v10.md) while keeping `packages/ui/src/SearchableCombobox.module.css`, `apps/web/test/fixtures/searchable-combobox-reference.module.css`, `apps/web/styles/tokens.css`, `Controls.*`, `Overlay.*`, `packages/ui/package.json`, `pnpm-lock.yaml`, `.github/workflows/foundation.yml`, and the entire `v9` visual contract frozen without change.

## Scope & Review Findings Addressed

Address the final Task 05 review findings (`R01`–`R07`, `R10`) while holding Task 06 items out of scope:

| Finding | File(s)                                                                   | Design decision                                                                                                                                                                                      | Verification                                                        |
| ------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| R01     | `apps/web/test/fixtures/searchable-combobox-entry.tsx`                    | Add `nonce` to `DatasetIdentity`, `DatasetIntent` & `matchesDatasetIntent` helper; gate `currentActiveIdentity`, `currentAcceptedDataset`, `initialPhase`, status, items, pagination at render time. | Commit-phase `DatasetCommitEvidence` snapshots (`AC-R01`–`AC-R04`)  |
| R02     | `apps/web/test/fixtures/searchable-combobox-entry.tsx`                    | Move initial-request coordinator from passive `useEffect` to `useIsoLayoutEffect` with `activeRequestIdentityRef`, invalidate-before-cancel order, owned cleanup, and completion fencing.            | `AC-R05`–`AC-R06`, `AC-R09`–`AC-R10`                                |
| R03     | `apps/web/test/fixtures/searchable-combobox-entry.tsx`                    | Add synchronous `initialRequestOwnerRef` gate + `releaseInitialRequestOwner` across initial fetch and `Initial Retry` sharing dataset generation with fresh `requestId`.                             | Synchronous duplicate `Initial Retry` trigger test (`AC-R07`–`R08`) |
| R04     | `packages/ui/src/SearchableCombobox.tsx`                                  | Track `PopupActionKind` + actual DOM element (`previousPopupActionRef`, `focusedPopupActionRef`) in `useIsoLayoutEffect` to restore input focus on action unmount or direct replacement.             | Load More ↔ Retry replacement & unmount checks (`AC-R11`–`AC-R14`) |
| R05     | `packages/ui/src/SearchableCombobox.tsx`                                  | Distinguish unmount from connected explicit `blur()` (`event.currentTarget.isConnected`), preserve `doc.hasFocus()` + `focusWasLost` + `preventScroll: true`; never steal focus.                     | Explicit blur, external control & modal safety (`AC-R15`–`AC-R19`)  |
| R06     | `scripts/searchable-combobox-browser-checks.mjs`                          | Assert strict ordered event indices by `(generation, requestId, kind, phase)` for both non-cancellable stale initial and stale append tests.                                                         | Ordered index assertions & event logs (`AC-R20`–`AC-R22`)           |
| R07     | `searchable-combobox-entry.tsx`, `searchable-combobox-browser-checks.mjs` | Parameterize `ObserverProbeHarness` non-ready matrix across `idle`, `loading`, `error`, and `empty` with stale `items` and stale `"has-more"` pagination.                                            | Parameterized CDP matrix + `aria-activedescendant` (`AC-R23`–`R28`) |
| R10     | `packages/ui/src/useComboboxLoadMore.ts`                                  | Remove unused `LoadMorePaginationKind` export verified via repository-wide search (`0` consumers).                                                                                                   | `@nexora/ui typecheck` & `@nexora/ui test` (`AC-R30`)               |

## Documentation Impact

Documentation Impact: REQUIRED

Update `docs/tasks/active/NEXORA-079-shared-searchable-combobox.md` (bind `rev-2026-12-05-searchable-combobox-v11` and append Task 05 final review verification evidence) and `docs/architecture/reusable-components.md` if needed while keeping all `v1`–`v10` historical snapshots intact.
