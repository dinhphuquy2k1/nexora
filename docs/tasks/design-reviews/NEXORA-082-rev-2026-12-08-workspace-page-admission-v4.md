# NEXORA-082 · Workspace page admission refactor V4

Task ID: NEXORA-082
Classification: SIGNIFICANT
Plan revision: rev-2026-12-08-workspace-page-admission-v4
Reviewed baseline: 7cb8f20d651d7f664eae85d3d5380d7a6c4707a6
Documentation Impact: REQUIRED

## Scope and provenance

This bounded follow-up is part of the existing SIGNIFICANT PR #82 on `feat/nexora-082-workspace-http-transport`. The prior [V3 snapshot](NEXORA-082-rev-2026-12-08-workspace-http-transport-v3.md) retains the transport, authentication and domain contracts. This revision extends its production file scope with one route-local render helper. The only other production edits are the existing Customers and Retail Pages.

The clean checkout and remote PR both identified the reviewed baseline above. Read the pinned Next.js 16.3.8 guidance on Server Components, request-time APIs and thrown redirects. React 19.3.0, the verifier, Workspace Layout, AccountMenu, transport, browser 401 lifecycle, feature APIs and mutation policies retain their contracts.

## Reuse and design audit

Inspected Web source and existing tests for `getWorkspaceSessionOrRedirect`, `unavailableInline`, `WorkspaceUnavailable`, `SessionUser`, `ownerId`, `initialSearch`, and the existing TSX renderer and Chromium session probe. The two identity-dependent routes contain the same inline JSX branch. The shared card, CSS and verifier already supply the three required outcomes.

| Component                    | Existing implementations                                                                                                                                  | Domain owner                     | Reuse alternatives                                            | Selected approach                                                                                                | Rationale                                                                           | Risks                                                                                   | Verification                                                                                                                                                                     |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Verified Page render         | `app/(workspace)/customers/page.tsx`, `app/(workspace)/shipments/retail/page.tsx`, `lib/auth/workspace-session.ts`, `lib/api/session.ts` under `apps/web` | Web Workspace routes             | Keep inline branches or share only their render orchestration | Add `renderWorkspacePage.tsx` beside the Workspace Layout. Accept a server callback with existing `SessionUser`. | One inline admission path with each feature retaining its identity and search props | Eager content, swallowed redirect, callback crossing into the client, or an extra fetch | Run real TSX with a controlled verification result. Assert callback identity, element props/key and exact redirect propagation. Reuse Chromium for actual navigation and counts. |
| Bootstrap and unavailability | `apps/web/app/(workspace)/layout.tsx`, `WorkspaceUnavailable.tsx`, `workspace-layout.module.css`                                                          | Web Workspace shell and route UI | Reuse card and inline style with a separate bootstrap wrapper | Keep Layout and CSS intact. Reuse existing card and class from the route helper.                                 | Keep the existing full-screen and inline geometry                                   | Extra landmark, feature content on failure, lost accessibility                          | Assert accessible markup and rerun the compiled Chromium comparison at both viewports.                                                                                           |

## Interface and boundaries

`renderWorkspacePage(render: (user: SessionUser) => ReactNode): Promise<ReactNode>` awaits the existing verifier once. It returns the existing inline fallback for unavailable sessions and calls the callback only with authenticated identity. The transitive Next request APIs keep it server-side. Redirects escape unchanged. The callback is created and invoked on the server.

Customers retains `key`, `ownerId` and repeated search parameters. Retail retains `key` and its existing search parameters. Layout continues to own full-screen unavailability. Backend keeps data admission and authorization. This change adds no domain logic, dependencies, transport configuration, retry policy or deployment work.

## Verification and documentation

1. Adapt existing auth and list-refresh tests. Use the existing TSX test renderer to assert verified identity, keys, exact search serialization, inline fallback, callback admission and redirect propagation.
2. Run focused auth, HTTP transport and mutation tests, then the existing compiled Chromium comparison. Retain its request counts, redirects and geometry assertions.
3. Update the page-admission owner in Frontend Architecture. Run full local quality and exact-head hosted PR verification.
4. Review the scoped diff and update PR #82 with the plan and evidence.

No unresolved PLAN ISSUE at inspection.
