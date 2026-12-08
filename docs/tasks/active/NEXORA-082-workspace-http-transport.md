# NEXORA-082 · Shared HTTP transport and Workspace identity

Status: VERIFICATION PENDING
Capability: IMPLEMENTED
Verification: PARTIALLY VERIFIED

## Scope

Implement the approved V3 Workspace read policy and remove redundant authentication requests. Preserve Backend authorization and established session, mutation and public authentication behavior.

V5 adds Workspace admission recovery, default navigation and native browser evidence, and a mandatory head-only host probe in both applicable Foundation lanes.

## Design Review & Reuse Decision

Task ID: NEXORA-082
Classification: SIGNIFICANT
Plan revision: rev-2026-12-08-workspace-recovery-v5
Reviewed baseline: eced4de8a23e58b9e7ac13d5fbd6b7fd16ce88a7
Design Snapshot: docs/tasks/design-reviews/NEXORA-082-rev-2026-12-08-workspace-recovery-v5.md
Design SHA-256: 07cdc8501c8d922143ae643804c40238d860c5f820a15af844e8c91d34d7089f

The [V5 snapshot](../design-reviews/NEXORA-082-rev-2026-12-08-workspace-recovery-v5.md) records the material delta, read-only inspection, eight-field reuse audit and acceptance checklist. The [V4 snapshot](../design-reviews/NEXORA-082-rev-2026-12-08-workspace-page-admission-v4.md) remains the record of the preceding Page helper change.

The [V3 snapshot](../design-reviews/NEXORA-082-rev-2026-12-08-workspace-http-transport-v3.md) preserves the original review of `030094f8650f9386d608f3d43f4eade99b8eac23` and its transport and authentication invariants. The V4 revision records read-only inspection and reuse for the bounded PR follow-up. It adds one production file to the approved scope. Customers and Retail will share inline admission through a route-local server render helper. Workspace Layout retains the existing full-screen path and both Pages retain their search and identity contracts.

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

- V5-A through V5-E: retry recovery, default navigation and fresh identity admission, native browser cancellation, mandatory Foundation verification, and bound documentation/evidence as defined in the V5 snapshot.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

Workspace read and session verification budgets, authentication admission, request boundary exceptions, and runtime verification ownership. V4 moves ownership of the two inline admission branches to the shared Workspace route helper. Frontend Architecture owns that placement. V5 documents admission retry, fresh and reused navigation, and the native browser requirements. Testing Operations owns the two browser measurement groups, pinned host prerequisites, CI step and evidence policy.

### Canonical owners

- docs/architecture/frontend.md
- docs/operations/testing.md

### Documentation verification

- pnpm docs:check

## Evidence

| Claim                                                                                                                  | Evidence                                                                                                                                                                                                                                                                                                  | Date       | Result |
| ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Existing SDK and native Workspace transport satisfy AC01–AC07                                                          | `pnpm --filter @nexora/sdk typecheck` and `node --test --test-reporter=tap --test-timeout=8000 apps/web/test/{http-transport,auth-frontend,workspace-auth,customer-mutation-reconciliation,customer-picker,shipment-customer-assignment,carrier-sync-api}.test.mjs`, 76 passed at the transport milestone | 2026-12-08 | PASS   |
| Session admission and AccountMenu source contracts                                                                     | `node --test --test-reporter=tap apps/web/test/{auth-frontend,account-menu,workspace-auth}.test.mjs`, 36 passed; `pnpm --filter @nexora/web typecheck` passed at the admission milestone                                                                                                                  | 2026-12-08 | PASS   |
| Browser and upstream counts, fresh identity navigation, Login timeout, shell/card geometry and Customer reconciliation | `API_INTERNAL_URL=http://127.0.0.1:4012 node scripts/workspace-session-browser-checks.mjs /workspace/work/nexora-baseline` against the reviewed baseline and production Web sources from the implementation branch, with a disposable upstream                                                            | 2026-12-08 | PASS   |
| Retail reconciliation timeouts preserve confirmed, unknown and rejected writes                                         | `node scripts/shipment-customer-assignment-browser-checks.mjs --allow-dirty`, 33 Chromium scenarios including 10 native-HTTP scenarios and one POST per timed-out reconciliation scenario                                                                                                                 | 2026-12-08 | PASS   |
| Direct request guardrail and precise exceptions                                                                        | `node --test --test-reporter=tap scripts/eslint-rules/web-request-boundary.test.mjs`, both positive and negative fixture suites passed                                                                                                                                                                    | 2026-12-08 | PASS   |
| Customer initial URL, verified admission and refresh UI contracts                                                      | `node --test --test-reporter=tap apps/web/test/list-refresh.test.mjs`, 11 passed after moving the assertion to the shared admission path                                                                                                                                                                  | 2026-12-08 | PASS   |
| Local Docker development quality and release browser smoke                                                             | `sh scripts/quality-docker.sh` and `sh scripts/runtime-smoke.sh` with the documented build CA override. Rootless Docker VFS exhausted space during image build or disposable container creation. The serial no-build runtime retry failed at the same storage boundary.                                   | 2026-12-08 | FAIL   |
| First full local quality run reached the Customer SDK vocabulary compiler fixture                                      | `NODE_ENV=production API_INTERNAL_URL=http://api:4000 NEXT_TELEMETRY_DISABLED=1 pnpm quality` at `15485b8a7575db3fa59dd59d6ff8e3c644bfbda2`; the fixture's TypeScript host reported TS5097, resolved below                                                                                                | 2026-12-08 | FAIL   |
| The existing Customer SDK vocabulary fixture compiles and detects both negative mutations                              | `node --test --test-reporter=tap --test-name-pattern='shared labels and SDK agreement' apps/api/test/customer.test.cjs` after enabling the no-emit compiler option                                                                                                                                        | 2026-12-08 | PASS   |
| Original runtime smoke outage oracle at the preceding head                                                             | [Foundation release step 14](https://github.com/dinhphuquy2k1/nexora/actions/runs/47990463264/job/147221571436#step:14:1) at `70cddb029284f18851c7c05132427df6ec2735d8`, HTTP 200, assertion rejected static text in Flight scripts. Correction is documented below.                                      | 2026-12-08 | FAIL   |
| Compiled Next response distinguishes static Flight text from rendered and authenticated content                        | Disposable HTTP 503 against the baseline and compiled V3. Both returned the rendered unavailable card without Settings content or AppShell markup. Only the implementation carried the static Settings string in Flight scripts.                                                                          | 2026-12-08 | PASS   |
| V4 verified callback, inline fallback, redirect propagation, keys and repeatable query serialization                   | Focused Web Node suite recorded below at `9e6a30de5eaad68e0afbb99f071624de7b6f4ff3`. 86 passed.                                                                                                                                                                                                           | 2026-12-08 | PASS   |
| V4 full local quality and lint rules                                                                                   | `NODE_ENV=production API_INTERNAL_URL=http://127.0.0.1:4012 NEXT_TELEMETRY_DISABLED=1 pnpm quality` and `pnpm test:lint` at `9e6a30de5eaad68e0afbb99f071624de7b6f4ff3`. 471 Web, 325 API and 72 lint tests passed.                                                                                        | 2026-12-08 | PASS   |
| V4 Chromium request counts, redirects, fallback geometry and Customer write recovery                                   | `API_INTERNAL_URL=http://127.0.0.1:4012 node scripts/workspace-session-browser-checks.mjs /workspace/work/nexora-baseline` with the compiled baseline and `9e6a30de5eaad68e0afbb99f071624de7b6f4ff3`.                                                                                                     | 2026-12-08 | PASS   |

| V5 Local Docker development quality, first attempt | `sh scripts/quality-docker.sh` in disposable Compose project `nexora-v5-local-082` failed during image build while fetching pnpm from the npm registry with `SELF_SIGNED_CERT_IN_CHAIN`. Backend runtime was not exercised by this attempt. | 2026-12-08 | FAIL |
| V5 Retry RED against the prior production UI | Head-only behavior probe with V4 Web build at `eced4de8a23e58b9e7ac13d5fbd6b7fd16ce88a7` reached the alert and could not find retry. The harness changes were pending locally. | 2026-12-08 | FAIL |
| V5 First recorded native browser attempt | Head-only at clean `d6e85e2f3b62c4ffe23645b4ec065fcd7009e6fd` failed the header timeout reason assertion. The fixture now instruments a separate browser execution context. | 2026-12-08 | FAIL |
| V5 Focused Web, request boundary and workflow contracts | 90 Web tests across auth, account, refresh, transport and reconciliation, 72 lint fixtures via `pnpm test:lint`, 113 CI/CLI tests and 20 browser startup/teardown tests. CI mutations reject missing, skipped, masked and misordered Workspace steps in both lanes. | 2026-12-08 | PASS |
| V5 Local baseline comparison | Positional comparison at 18:33:40 ICT against clean `030094f8650f9386d608f3d43f4eade99b8eac23`; exploratory implementation worktree was dirty at `eced4de8a23e58b9e7ac13d5fbd6b7fd16ce88a7`, source digest `24b278fd4fbd7d77f576b911f2fed7e4f9e9fe35f0f6569a054375c2ff4c5327`. AccountMenu and presentation Pages measured 1 → 0; identity Pages stayed at one. | 2026-12-08 | PASS |
| V5 Production head-only Chromium probe | `pnpm --filter @nexora/shared build`, recorded Web build and `CI=true node scripts/workspace-session-browser-checks.mjs --head-only` at 18:39:37 ICT on clean `ed2c89fd20143818c340292eef41659b858ee22f`, tree `4b3d953018f15163626c359f1bfbd6428948d1d7`, with Node 24.19.0, pnpm 10.34.6 and Chromium 156.0.8078.79. The saved evidence JSON SHA-256 is `be5d4370851a34f1dad0c8e206c7b2ed2ea7c6cece78e4d69c7d364ce66d9b93`. | 2026-12-08 | PASS |

### Provenance and request counts

The reviewed baseline is `030094f8650f9386d608f3d43f4eade99b8eac23`. Transport targeted verification ran on its pending diff at 11:41 ICT and the admission suite at 11:42 ICT. The focused Chromium comparison completed at 11:50 ICT against the compiled production changes in `8a2fce3`, with the final comparison source recorded in `8b84331a2179c517dc6385809c7c665afc708b37`. The comparison JSON SHA-256 is `ecdf81f798a503d999398d3bb2483677d403172c67a638f9da93a0dfeaa0d9f5`. The Retail comparison completed at 11:49 ICT with the scoped browser changes recorded in `8b84331a2179c517dc6385809c7c665afc708b37`; the test's ignored JSON SHA-256 is `71637fe5cb4ae522279c58eca138a9c4ad6767acdc809e4c35696bdb471e6af4`. These were computed geometry and behavior assertions, without screenshot capture or manual visual review. The JSON and detailed logs are local verification output. The PR checks are the record of hosted checkout identity and outcomes.

| Scenario                      | Origin      | Baseline | Implemented | Delta |
| ----------------------------- | ----------- | -------: | ----------: | ----: |
| AccountMenu mount             | Browser     |        1 |           0 |    −1 |
| Home new soft navigation      | Next server |        1 |           0 |    −1 |
| Settings new soft navigation  | Next server |        1 |           0 |    −1 |
| System new soft navigation    | Next server |        1 |           0 |    −1 |
| Customers new soft navigation | Next server |        1 |           1 |     0 |
| Retail new soft navigation    | Next server |        1 |           1 |     0 |

Chromium observed one fresh Flight request for each navigation and verified the same document was retained. The fixture measured Workspace bootstrap separately at one server verification. Customers and Retail checked inline alert containment and unchanged Header and Sidebar bounds at 1280 × 850 and 390 × 844. Customer confirmed/unknown recovery produced one PATCH and two GETs in each case. Retail held real detail GETs after confirmed, unknown and rejected writes and observed one POST, one bounded GET and blocked recovery per case.

### Independent review

Independent reviewer found no P1 production issue. P2 requested direct timeout evidence in Customer and Retail reconciliation. P3 requested precise Setup/Logout lint selectors and before/after shell geometry assertions. The targeted browser and lint changes cover these findings. Exact-final-head required hosted checks are tracked on the PR.

### Resolved PLAN ISSUE

The first full local quality run reached `apps/api/test/customer.test.cjs` at the Customer SDK type-contract fixture. Its independent no-emit compiler reported TS5097 when resolving the SDK barrel's native TypeScript re-export. Added only `allowImportingTsExtensions` to that test compiler. The baseline zero-diagnostics assertion and both negative vocabulary-mutation assertions remain in place. Production API, domain, schema and generated SDK types are untouched.

### Resolved PLAN ISSUE — Workspace outage smoke oracle

Hosted Foundation run 47990463264 failed `WORKSPACE_OUTAGE_FAIL_CLOSED` at HTTP 200 because `scripts/auth-runtime-smoke.mjs` treated the string “Cài đặt” anywhere in the response as protected content. The compiled baseline and implementation both returned the unavailable alert and no AppShell markup during a disposable 503. On the implementation, Next.js also serialized the presentation-only Settings string inside Flight scripts. The compiled HTTP reproduction found zero rendered Settings markup in both revisions. The smoke now checks rendered markup for the alert and shell, and checks the raw response for authenticated identity. This adjustment keeps the approved V3 admission contract and Backend boundaries.

### Local verification remaining

The local Docker quality container, genuine Login/MFA/Logout browser flow and full Backend-integrated Customer/Retail workflow did not execute after the VFS storage failures. Their required acceptance remains subject to exact-head hosted Foundation evidence.

### V4 refactor verification provenance

At 16:20 ICT, `node --test --test-reporter=tap apps/web/test/{auth-frontend,list-refresh,workspace-auth,http-transport,customer-mutation-reconciliation,shipment-customer-assignment,carrier-sync-api}.test.mjs` passed 86 tests. The authored Page tests passed against the prior inline implementation before the helper was added, and the new helper test passed after implementation. Local full quality finished at 16:23:41 ICT. Independent review of the V4 diff found no open findings.

The compiled Chromium probe finished at 16:23:55 ICT. Its JSON SHA-256 is `c8c16d5be44296e311f189f08d1078b76f78f2664845adb05a06482cc75f56f3`. All six previously measured V3 counts were reproduced. Direct authenticated entry into each identity Page issued one server verification for Layout and Page together. Redirects, unavailable alerts, Header/Sidebar geometry, and Customer confirmed/unknown write recovery passed. Hosted receipts for the final V4 PR head are recorded on PR #82.

### V5 local verification and independent review

Fresh navigation measured one Workspace bootstrap, zero browser AccountMenu session calls, server counts 0/0/0/1/1 for Home, Settings, System, Customers and Retail, and one joint server check per direct identity entry. Default navigation observed prefetch traffic and Customers Back reuse with zero new Flight requests and zero session verifications. The protected 401 masked and redirected once without rendering the denied fixture row. A fresh identity request returned 307 after its own verification. A 503 stayed on the current page.

The browser verified keyboard retry, pending duplicate prevention, repeated 503 and timeout recovery, query and identity preservation, and a 401 retry before the Retail read. Native assertions checked header/body timeout, pre-dispatch and body cancellation, first reason propagation, caller isolation and malformed/stalled 401 handling. Customer confirmed and unknown reconciliation each sent one PATCH and two GETs.

Independent review identified the malformed 401 SDK error result, fixture loading before Shared was built, Customers reuse and redirect measurement, and stale evidence after a cleanup error. The V5 code addressed those findings and isolated native instrumentation from application traffic. The independent reviewer reported no open P1/P2/P3. The clean local browser receipt names code commit `ed2c89fd20143818c340292eef41659b858ee22f`. The subsequent task evidence commit changes only the task record. Final hosted receipts belong on PR #82 after check execution.

## Known limitations

The new deadlines cover Workspace reads and server session verification. Mutation and public authentication request budgets are unchanged. Middleware prefix matching and return URL query preservation are outside scope. Cross-tab session identity binding is unchanged. Router Cache may postpone verification, so presentation-only UI can remain visible until a verifying request. Browser suspension can pause the active-time deadline.
