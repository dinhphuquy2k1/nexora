# NEXORA-082 · Workspace recovery and browser regression

## 1. Task metadata

Task ID: NEXORA-082
Classification: SIGNIFICANT
Plan revision: rev-2026-12-08-workspace-recovery-v5
Reviewed baseline: eced4de8a23e58b9e7ac13d5fbd6b7fd16ce88a7
Target: PR #82, `feat/nexora-082-workspace-http-transport`.
Documentation Impact: REQUIRED.

## 2. Requirements and material delta

[V3](NEXORA-082-rev-2026-12-08-workspace-http-transport-v3.md) froze CI and [V4](NEXORA-082-rev-2026-12-08-workspace-page-admission-v4.md) opened only shared Page admission. V5 opens Workspace alert UI, existing browser verification and its fixture/build provenance, Foundation host build and probe in two existing lanes, and canonical documentation. Preserve the server verifier, both admission wrappers and identity contracts, transport, API authorization, middleware, cross-tab behavior, mutation policies, triggers and Docker runtime gates. Data uses disposable fixtures.

## 3. Canonical owners

Frontend architecture owns admission, navigation and browser capabilities. Design System and Reusable Components own Button and list refresh. Testing Operations and Runtime Architecture own host prerequisites and Foundation evidence. Authentication and ADR-009 govern session behavior and the plan-first review.

## 4. Read-only inspection

Verified the matching open PR branch and clean checkout at the reviewed baseline. Read contributor workflow, the active task and prior design records, Web rules and the installed Next 16.3.8 App Router refresh/navigation guides. Searched Workspace Pages, shell and Web tests, SDK sources, browser runners, CI YAML and workflow contracts. Queries included `WorkspaceUnavailable`, `renderWorkspacePage`, `getWorkspaceSessionOrRedirect`, `RefreshButton`, `createRequestSignal`, `registerWorkspaceAuthBoundary`, `CHROME_BIN`, `readGitSourceIdentity`, `browser-shared`, and write reconciliation. The server guard redirects only unauthenticated attempts before invoking the feature callback. ShellClient owns expiry masking and navigation. AccountMenu takes user props. The existing Chromium probe disables viewport prefetch in its measurement context and the sequential lane already builds Shared on the host.

## 5. Reuse audit

| Component                              | Existing implementations                                                                                                                                                                                                                                          | Domain owner                         | Reuse alternatives                        | Selected approach                                                                                                                          | Rationale                                                                                             | Risks                                                                | Verification                                                                                                   |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Admission recovery                     | `apps/web/app/(workspace)/WorkspaceUnavailable.tsx`, `renderWorkspacePage.tsx`, `layout.tsx`, `apps/web/components/list/RefreshButton.tsx`, `packages/ui/src/index.tsx`                                                                                           | Web Workspace and UI                 | Reuse shared Button or reuse list refresh | Route-local client button in the existing Server Component, shared Button, transition wrapped refresh                                      | List refresh owns “Làm mới” and feature read semantics. Admission owns “Thử lại” and server re-render | Hydration, pending focus, duplicate clicks, Layout re-render         | Production Chromium keyboard, pending state, recovery and viewport checks                                      |
| Admission and freshness                | `apps/web/lib/auth/workspace-session.ts`, `apps/web/lib/api/session.ts`, `apps/web/components/app-shell/ShellClient.tsx`, `AccountMenu.tsx`                                                                                                                       | Web admission and expiry             | Existing verifier or click-wide checks    | Keep existing verifier and add isolated default Link/Back/Forward observation to existing runner                                           | Backend protects data while Next may reuse presentation                                               | Prefetch varies, cache reuse can show old presentation               | Observe navigation categories and denial after revocation, require fresh admission and retain measured oracles |
| Native cancellation and write outcomes | `packages/sdk/src/transport.ts`, `apps/web/lib/api/workspace-client.ts`, `workspace-auth.ts`, `apps/web/test/http-transport.test.mjs`, `apps/web/features/customers/useCustomerMutation.ts`, `apps/web/features/retail-packages/useShipmentCustomerAssignment.ts` | SDK, Web and existing feature owners | Native runtime or adapter                 | Exercise production SDK with browser HTTP fixtures and retain Customer and Retail reconciliation harnesses                                 | Keep actual native reasons/body cancellation and existing write settlement                            | Browser semantics differ; body clone failure must not expire session | Native browser headers/body/caller/401 assertions, no duplicate write and GET recovery                         |
| Browser lifecycle and source evidence  | `scripts/workspace-session-browser-checks.mjs`, `scripts/browser-startup-diagnostics.mjs`, `scripts/browser-teardown.mjs`, `scripts/customer-assignment-modal-checks.mjs`, `scripts/build-retail-fixture.mjs`                                                     | Testing operations                   | Extend probe or add separate runner       | Reuse CDP, process/profile helpers, fixture bundler and git identity/hash; record host build provenance around build and validate at probe | One set of oracles, identifiable fixture and build                                                    | Missing browser, stale output, startup failure, source drift         | CLI and failure-path checks, browser version, current build and saved evidence                                 |
| Foundation host gate                   | `.github/workflows/foundation.yml`, `.github/actions/ci-host-setup/action.yml`, `scripts/ci-run.mjs`, `scripts/helpers/ci-workflow-contract.mjs`                                                                                                                  | CI operations                        | Existing two lanes or new job             | Mandatory host build then head-only probe using stable IDs, tracked timing and existing upload convention                                  | Both lanes already install frozen host dependencies                                                   | Masked failure, missing launch prerequisite, wrong merge checkout    | Parse actual workflow and mutate missing/skipped/masked/misordered steps in both lanes                         |

## 6. Alternatives and trade-offs

Server refresh can re-run Layout and replace an inline alert with a full-screen alert. A client session endpoint or retry loop adds admission behavior and request volume. A navigation-wide verifier would change the count and caching contract. A browser adapter would expand runtime support scope. Next chooses default prefetch coverage, so explicit observation of absent prefetch and exercised history reuse is meaningful.

## 7. Design and domain alignment

Admission refresh uses `useTransition` and `router.refresh()` with no async success state. Current URL/query and server results drive navigation. Keep the layout and helper's wrappers. Shared Button owns control states; the route owns spacing. Shell unmount can discard local state. Customers and Retail retain their existing aggregates, commands, ports, reconciliation and persistence because this is presentation recovery and test infrastructure.

## 8. Security, concurrency and performance

Keep tri-state admission, Next redirect propagation, account identity props, authenticated-only feature callbacks, 30-second GET/HEAD and 5-second session deadlines, caller/body cancellation and native response clone/epoch/single-flight rules. HTTP 503, other ordinary errors and invalid 401 bodies remain distinct from expiry. Retry is user-driven and disabled pending. Verify no mutation replay or session polling. Backend authorization is required on each protected API call, including after history/cache reuse.

## 9. Compatibility and provenance

Keep API/schema/SDK contracts and data compatible. Document DOM/Fetch capability requirements and published compatibility separately from the browser actually exercised and any product support matrix. Head-only accepts no baseline; comparison keeps the positional baseline at `030094f8650f9386d608f3d43f4eade99b8eac23`. Record commit/tree/dirty source, tool versions, run identity, assertions/observations and partial diagnostics under ignored artifacts. Compare source around host build and probe, distinguish PR source SHA from tested merge checkout, keep 14-day upload and mandatory nonzero propagation.

## 10. Acceptance and verification

- A. First exercise the retry behavior against the prior production build. Cover authenticated full-screen and inline recovery, query/identity, 401 login without protected feature, stalled/503 and repeated recovery, keyboard, pending guard, geometry and no mutation.
- B. Preserve one bootstrap, zero browser AccountMenu, server 0/0/0/1/1 for fresh navigation and one direct verification for each identity Page. In a separate unmodified Link context record prefetch, fresh Flight, and history reuse. Revoke after visit, deny protected reads, mask once and redirect, verify a fresh server entry before feature creation and retain 503 unavailable.
- C. Verify actual native browser timeout before headers and during body, pre-aborted and mid-body caller cancellation/reason, caller isolation, independent request, invalid/held then valid 401, and read-only reconciliation after settled writes. Retain existing unit and workflow-specific runtime suites.
- D. Exercise head-only CLI and positive/negative CI contract tests first. Use pinned tools, frozen install, host Shared before host Web, matching disposable API origin, confirmed browser, and cleanup on failures. Retain old oracles and aggregate gates.
- E. Update Frontend and Testing Operations, bind task and PR metadata to the new digest, preserve historical receipts and FAIL rows. Run targeted Web and CI suites, lint fixtures, local quality, documentation and PR-body binding, and inspect hosted source/merge evidence after push. Use independent implementation review.

## 11. Governance

Plan review date: 2026-12-08. ADR-009 requires a recorded plan before editing. The first implementation revision requires independent review and executed acceptance evidence before readiness can be assessed.

## 12. PLAN ISSUES

None identified in the reviewed scope.
