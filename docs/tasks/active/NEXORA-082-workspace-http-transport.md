# NEXORA-082 · Shared HTTP transport and Workspace identity

Status: IN PROGRESS
Capability: PLANNED
Verification: NOT VERIFIED

## Scope

Implement the approved V3 Workspace read policy and remove redundant authentication requests. Preserve Backend authorization and established session, mutation and public authentication behavior.

## Design Review & Reuse Decision

Task ID: NEXORA-082
Classification: SIGNIFICANT
Plan revision: rev-2026-12-08-workspace-http-transport-v3
Reviewed baseline: 030094f8650f9386d608f3d43f4eade99b8eac23
Design Snapshot: docs/tasks/design-reviews/NEXORA-082-rev-2026-12-08-workspace-http-transport-v3.md
Design SHA-256: e0bdd9450f9209d2dae3d47d67a8329a5efe547e1a683efff62249496b76de06

The snapshot contains the read-only inspection, contracts and versioned verification plan.

| Component             | Existing implementations                                                                                                                     | Domain owner                      | Reuse alternatives                                                      | Selected approach                                                                                                  | Rationale                                        | Risks                                                              | Verification                                                     |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------ | ------------------------------------------------------------------ | ---------------------------------------------------------------- |
| Transport             | `packages/sdk/src/index.ts`, openapi-fetch 0.17.0 and native Fetch. `CarrierLiveSyncDrawer.tsx` already composes feature cancellation.       | SDK mechanism, Web policy         | Global SDK default or injection at the existing factory                 | Add `createRequestSignal` and optional factory fetch; configure GET/HEAD in `apps/web/lib/api/workspace-client.ts` | Central policy with no feature configuration     | Caller signal precedence, body abort, per-request override         | Native HTTP and SDK tests with independent requests              |
| Workspace expiry      | `apps/web/lib/api/workspace-client.ts`, `workspace-auth.ts` and `components/app-shell/ShellClient.tsx`                                       | Workspace                         | Preserve middleware or duplicate detection in transport                 | Keep existing middleware and coordinator                                                                           | Preserve fencing and response cloning            | Unreadable 401 body, late or concurrent 401s                       | Existing epoch/401 tests and timeout regressions                 |
| Server verification   | `apps/web/lib/api/session.ts` and `apps/web/lib/auth/sanitize.ts`                                                                            | Web server                        | Share admission or duplicate the cookie, redirect and validation logic  | Reuse React cache and extract the Layout admission path to `lib/auth/workspace-session.ts`                         | One safe redirect and tri-state validation path  | Shared-layout reuse, cached navigation, config or upstream failure | Real server timeout, source contracts and authenticated Chromium |
| Identity and feedback | Workspace Layout and AccountMenu props; Customers owner/key and Retail key; Layout error styles                                              | Workspace and feature composition | Reuse supplied identity and card or duplicate identity and full-page UI | Use identity props and extract the card with full and inline wrappers                                              | Keeps identity boundaries and page geometry      | Shell on soft navigation; empty or overflowing content             | Browser counts, geometry, supplied identity and logout           |
| Write settlement      | `apps/web/features/customers/useCustomerMutation.ts`, `mutation-policy.ts`, Retail `useShipmentCustomerAssignment.ts`, Carrier `sync-api.ts` | Customer, Retail and Carrier      | Keep behavior or modify controllers for transport                       | Retain existing reconciliation and domain errors                                                                   | Write outcome follows the existing feature owner | A failed GET must not clear or alter a write outcome               | Existing controller, feature and native transport checks         |
| Conventions           | `eslint.config.mjs`, `scripts/boundaries.mjs` and `scripts/eslint-rules/*.test.mjs`                                                          | Web architecture                  | Flat rules or a new static analyzer                                     | Reuse existing lint rules and apply the five exact exceptions                                                      | Detect direct bypasses with existing lint        | Excess exemptions or rejecting types/signals                       | Positive and negative lint fixtures                              |

### Tactical DDD boundaries

The backend retains authentication, authorization, Customer ownership, Retail assignment consistency and Carrier credential handling. This change introduces no business commands, aggregates or persistence operations.

## Acceptance Criteria

- AC01–AC07: backward-compatible SDK injection, Workspace GET/HEAD 30s, server session 5s, native and caller/body cancellation, mutation/public auth contracts, centralized 401 and epoch behavior.
- AC08–AC13: AccountMenu consumes supplied identity; presentation pages skip page-level verification; Customers/Retail preserve verified identity and render redirect or unavailable states; Login/MFA/Setup/Logout retain current behavior.
- AC14–AC18: read timeout preserves known write outcomes; lint rejects direct bypasses; measured browser/upstream counts; frozen boundaries preserved; docs, build, tests and exact-head CI verified.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

Workspace read and session verification budgets, authentication admission, request boundary exceptions, and runtime verification ownership.

### Canonical owners

- docs/architecture/frontend.md
- docs/operations/testing.md

### Documentation verification

- pnpm docs:check

## Evidence

| Claim | Evidence | Date | Result |
| ----- | -------- | ---- | ------ |

## Known limitations

The new deadlines cover Workspace reads and server session verification. Mutation and public authentication request budgets are unchanged. Middleware prefix matching and return URL query preservation are outside scope. Cross-tab session identity binding is unchanged. Router Cache may postpone verification, so presentation-only UI can remain visible until a verifying request. Browser suspension can pause the active-time deadline.
