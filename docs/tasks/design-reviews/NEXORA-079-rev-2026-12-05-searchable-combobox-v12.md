# NEXORA-079 — Task 06 Final Acceptance, Runtime Hardening & CI Integration (v12)

Task ID: NEXORA-079
Classification: SIGNIFICANT
Plan revision: rev-2026-12-05-searchable-combobox-v12
Reviewed baseline: 778818994f46dfdea809db3ce928e34713f2574a

Follow [v11](./NEXORA-079-rev-2026-12-05-searchable-combobox-v11.md) while keeping `packages/ui/src/SearchableCombobox.module.css`, `apps/web/test/fixtures/searchable-combobox-reference.module.css`, `apps/web/styles/tokens.css`, `Controls.*`, `Overlay.*`, `packages/ui/package.json`, `pnpm-lock.yaml`, and the entire `v9` visual and `v11` async/focus contracts frozen without change. Do not create a new PR or auto-merge, and keep production Customer Picker routes, backend APIs, SDK, and DB untouched.

## Scope & Task 06 Deliverables

Complete runtime hardening, native host/form/dialog acceptance, SSR/hydration/StrictMode verification, CI fixture & Chromium acceptance integration, and documentation sync:

| Item    | File(s)                                                                          | Design decision                                                                                                                                                                                | Verification                                                           |
| ------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Impl 01 | `packages/ui/src/SearchableCombobox.tsx`                                         | Replace nullable `portalContainer` state with internal discriminated `PortalTarget` (`unresolved` \| `document` \| `dialog`); resolve synchronously via `useIsoLayoutEffect`; gate `Portal`.   | Unit, SSR, `?mode=portal-probe` (`P01`–`P08`), `typecheck`             |
| Impl 02 | `apps/web/test/fixtures/searchable-combobox-entry.tsx`, browser checks           | Add `?mode=portal-probe` matrix (`P01`–`P08`) with pre-mount `MutationObserver` proving zero transient `document.body` portal mounts for initial-open outside/inside dialogs & multi-select.   | Headless Chromium CDP `P01`–`P08`                                      |
| Impl 03 | `packages/ui/test/searchable-combobox.test.mjs`, fixture, browser checks         | Verify real SSR HTML (closed, closed+selected, initially open, nested `<dialog>`, `required`, `disabled`, no exported `PortalTarget`) and real Chromium `hydrateRoot()` (`?mode=hydration`).   | Node SSR tests + Chromium CDP `hydrateRoot()` with zero warnings       |
| Impl 04 | `apps/web/test/fixtures/searchable-combobox-entry.tsx`, browser checks           | Support `?strict=1` wrapping fixture modes in `<StrictMode>` with effect setup/cleanup counters; verify mount, initial-open portal, Overlay, search debounce, stale reject, retry, load-more.  | Headless Chromium CDP `?strict=1` across fixture & probe modes         |
| Impl 05 | `apps/web/test/fixtures/searchable-combobox-entry.tsx`, browser checks           | Verify native `<form>` validation (`FORM01`–`FORM15`) without `noValidate`: `checkValidity()`, `requestSubmit()`, submit click, `invalid`/`submit` events, `FormData`, Enter, Retry, LoadMore. | Headless Chromium CDP `FORM01`–`FORM15`                                |
| Impl 06 | `apps/web/test/fixtures/searchable-combobox-entry.tsx`, browser checks           | Complete native `Overlay` acceptance: centered & `side={true}`, initially open, close/reopen, 1st/2nd `Escape`, real keyboard `Tab`/`Shift+Tab` trap containment across input/popup/modal.     | Headless Chromium CDP native `Overlay` matrix                          |
| Impl 07 | `apps/web/test/fixtures/searchable-combobox-entry.tsx`, browser checks           | Verify external controlled filter transitions (`Alpha` -> `Beta`) while popup stays open (`open: true`), preserving commit snapshots, generation fencing, and strict ordered stale event logs. | Headless Chromium CDP filter transition + race stability               |
| Impl 08 | `scripts/searchable-combobox-browser-checks.mjs`                                 | Add low-height responsive viewports (`390x420`, `375x360`), Chromium AX tree / ARIA assertions, Vietnamese IME safety; honestly mark physical mobile keyboard & screen-reader `NOT TESTED`.    | Headless Chromium CDP responsive + AX + IME                            |
| Impl 09 | `scripts/quality-docker.sh`, `scripts/searchable-combobox-browser-checks.mjs`    | Build `artifacts/searchable-combobox-fixture` in canonical Docker `quality` step alongside existing isolated UI fixtures; support `--acceptance` flag compatibility for CI harness invocation. | Canonical `sh scripts/quality-docker.sh` without resetting Postgres    |
| Impl 10 | `.github/workflows/foundation.yml`, `docs/operations/testing.md`, task/arch docs | Add Combobox Chromium acceptance & artifact upload to Foundation `development-quality` & `sequential-foundation`; keep CI fixture-isolated with zero production route dependencies.            | `pnpm docs:check`, `pnpm preflight:check`, hosted Foundation CI checks |

## Documentation Impact

Documentation Impact: REQUIRED

Update `docs/tasks/active/NEXORA-079-shared-searchable-combobox.md`, `docs/architecture/reusable-components.md`, and `docs/operations/testing.md` with the `v12` snapshot binding, `PortalTarget` readiness contract, SSR/hydration/StrictMode/Form/Overlay matrix, and Foundation CI integration while keeping `v1`–`v11` snapshots untouched.
