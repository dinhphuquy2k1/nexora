# NEXORA-082 · Shared HTTP transport and Workspace identity V3

## 1. Task identification

Task ID: NEXORA-082
Classification: SIGNIFICANT
Plan revision: rev-2026-12-08-workspace-http-transport-v3
Reviewed baseline: 030094f8650f9386d608f3d43f4eade99b8eac23
Documentation Impact: REQUIRED

Base is `main`, verified against the remote and the clean checkout. Deliver a single PR from `feat/nexora-082-workspace-http-transport`.

## 2. Requirements and scope

Apply a 30,000 ms budget to Workspace GET and HEAD and a 5,000 ms budget to server session verification. Preserve native errors, caller cancellation, response-body cancellation, SDK defaults and write semantics. Use the existing Workspace Layout for bootstrap and remove the four independent consumers in AccountMenu, Home, Settings and System. Preserve authenticated identity on Customers and Retail and provide explicit redirect or unavailable outcomes when a new server render performs verification.

Scope is the approved V3 production allowlist, the SDK-local `noEmit` extension setting needed for native Node imports, targeted existing test and runner surfaces, this record, and the two canonical documentation owners. Ingress, session coordination, public authentication request paths, feature API/controller code, backend, schema, generated contracts, dependencies and CI definitions remain frozen.

## 3. Canonical owners

ADR-009 and the task workflow govern implementation. Frontend Architecture owns Workspace admission and the request boundary. API Contract owns HTTP outcomes. Testing owns the verification method. Relevant precedent includes NEXORA-012, NEXORA-029, NEXORA-032, NEXORA-035, NEXORA-080 and NEXORA-081.

## 4. Existing code and search

Inspected Web app routes, components, feature APIs, `apps/web/lib/{api,auth}`, SDK source, the reusable components registry and tests. Searched for `createNexoraClient`, `openapi-fetch`, `fetch`, `AbortSignal`, `getCachedServerSession`, `ownerId`, `assignmentFailure`, and reconciliation and settlement owners. Read the pinned Next.js guidance on layout reuse, navigation, cookies, headers and redirect. Checked how openapi-fetch builds the native Request, selects fetch, runs middleware and parses response bodies.

## 5. Reuse and design audit

| Component             | Existing implementations                                                                                                                     | Domain owner                      | Reuse alternatives                                                      | Selected approach                                                                                                  | Rationale                                        | Risks                                                              | Verification                                                     |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------ | ------------------------------------------------------------------ | ---------------------------------------------------------------- |
| Transport             | `packages/sdk/src/index.ts`, openapi-fetch 0.17.0 and native Fetch. `CarrierLiveSyncDrawer.tsx` already composes feature cancellation.       | SDK mechanism, Web policy         | Global SDK default or injection at the existing factory                 | Add `createRequestSignal` and optional factory fetch; configure GET/HEAD in `apps/web/lib/api/workspace-client.ts` | Central policy with no feature configuration     | Caller signal precedence, body abort, per-request override         | Native HTTP and SDK tests with independent requests              |
| Workspace expiry      | `apps/web/lib/api/workspace-client.ts`, `workspace-auth.ts` and `components/app-shell/ShellClient.tsx`                                       | Workspace                         | Preserve middleware or duplicate detection in transport                 | Keep existing middleware and coordinator                                                                           | Preserve fencing and response cloning            | Unreadable 401 body, late or concurrent 401s                       | Existing epoch/401 tests and timeout regressions                 |
| Server verification   | `apps/web/lib/api/session.ts` and `apps/web/lib/auth/sanitize.ts`                                                                            | Web server                        | Share admission or duplicate the cookie, redirect and validation logic  | Reuse React cache and extract the Layout admission path to `lib/auth/workspace-session.ts`                         | One safe redirect and tri-state validation path  | Shared-layout reuse, cached navigation, config or upstream failure | Real server timeout, source contracts and authenticated Chromium |
| Identity and feedback | Workspace Layout and AccountMenu props; Customers owner/key and Retail key; Layout error styles                                              | Workspace and feature composition | Reuse supplied identity and card or duplicate identity and full-page UI | Use identity props and extract the card with full and inline wrappers                                              | Keeps identity boundaries and page geometry      | Shell on soft navigation; empty or overflowing content             | Browser counts, geometry, supplied identity and logout           |
| Write settlement      | `apps/web/features/customers/useCustomerMutation.ts`, `mutation-policy.ts`, Retail `useShipmentCustomerAssignment.ts`, Carrier `sync-api.ts` | Customer, Retail and Carrier      | Keep behavior or modify controllers for transport                       | Retain existing reconciliation and domain errors                                                                   | Write outcome follows the existing feature owner | A failed GET must not clear or alter a write outcome               | Existing controller, feature and native transport checks         |
| Conventions           | `eslint.config.mjs`, `scripts/boundaries.mjs` and `scripts/eslint-rules/*.test.mjs`                                                          | Web architecture                  | Flat rules or a new static analyzer                                     | Reuse existing lint rules and apply the five exact exceptions                                                      | Detect direct bypasses with existing lint        | Excess exemptions or rejecting types/signals                       | Positive and negative lint fixtures                              |

## 6. Design trade-offs

V3 selects a factory-scoped read policy, the existing Workspace boundary and the independent server verifier. Polling, a global SDK timeout, retries, new auth framework and a middleware migration remain outside the approved design. Public auth, setup, logout and Workspace mutations retain their current request handling.

## 7. Ownership and Tactical DDD

This is a transport and Web presentation change. There are no new domain commands, value objects, aggregates or persistence ports. Backend session admission and authorization remain authoritative. Customer ownership and mutation reconciliation, Retail assignment admission and Carrier credential handling are unchanged feature contracts.

## 8. Security, concurrency and performance

Create a fresh native timeout signal per read and compose it with the caller's signal. Keep existing strict 401 body checks and session epoch fencing. React cache shares verification within one RSC render when consumers use the same cookie. Session counts will be measured in Chromium and at a disposable upstream, excluding oracle requests. Browser active-time suspension, Router Cache and cross-tab identity binding constrain detection.

## 9. Compatibility

Keep both existing factory signatures, generated types and HTTP contracts. Forward the server cookie with `cache: "no-store"`. Preserve request metadata and native rejection values. Preserve pathname-only return URLs, existing layout configuration, Customers owner/key and Retail key, and the Login/MFA, Setup and Logout contracts.

## 10. Test-first implementation and verification

1. Add native HTTP transport, server verification, 401 and feature-read/reconciliation assertions. Verify RED and GREEN, then commit the transport milestone.
2. Add session-boundary, supplied identity and browser assertions. Extract admission and the unavailable card, remove four consumers, then run the targeted checks and commit.
3. Add ESLint positive and negative cases. Verify RED and GREEN, then commit the lint policy.
4. Update Frontend Architecture and Testing. Run targeted checks, full quality, canonical Docker/browser smoke and exact-head hosted Preflight/Foundation. Compare baseline/head browser and upstream counts. Obtain independent review of the full diff and stop at owner review.

## 11. Governance and provenance

The task inventory ends at NEXORA-081 and there was no open PR using NEXORA-082 at inspection. This snapshot pins the approved V3 scope and is immutable. Mutable evidence and later issues belong in the active task record.

## 12. Unresolved PLAN ISSUES

None identified in read-only inspection. A reconciliation invariant failure or another conflict with a frozen boundary requires a recorded PLAN ISSUE with behavior and evidence before changing the affected part.
