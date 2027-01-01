# Testing

`sh scripts/quality-docker.sh` starts development mode, then runs frozen-installed formatting, architectural lint, typecheck, meaningful unit tests, contract drift, build and migrated PostgreSQL integration inside the separate profile-gated quality test runner in Docker. It pauses API/web watchers while build outputs are rewritten, restarts them on exit and does not delete volumes. Use the `run` mapped-user entrypoint for commands writing generated outputs rather than bypassing it with exec.

```sh
docker compose -f compose.yml -f compose.dev.yml run --rm --no-deps -T api sh /workspace/scripts/api-entrypoint.sh sh -c 'NODE_ENV=production API_INTERNAL_URL=http://api:4000 pnpm quality && NODE_ENV=test pnpm test:integration'
sh scripts/runtime-smoke.sh
sh scripts/data-smoke.sh
sh scripts/dev-smoke.sh
```

Runtime smoke creates its own disposable project and checks real proxy health/errors, non-root runtime, DB outage, repeated migration, and the complete authentication lifecycle (Host header filtering, untrusted Origin rejection, unauthenticated route rejection, safe malformed cookie parsing, login credential verification, session cookie issuance, session validation, and post-logout revocation). Data smoke stores a real catalog row + file, verifies down/up and service restart persistence in distinct disposable volumes, then removes ONLY those volumes. Dev smoke verifies HMR/shared propagation and frozen dependency failure without resetting DB. Stop unrelated web occupying port 3001 first.
Host `pnpm quality` is optional and needs working engine downloads; it is not a substitute for Docker runtime verification. Contracts can generate without DB or engine; built web consumes existing generated output.
CI `.github/workflows/foundation.yml` runs full verification on every PR and main
push. Ordinary runs use independent `fast-static`, `development-quality` and
`release-operations` runners; `docker-foundation` is the fail-closed aggregate.
A created workflow is NOT VERIFIED until a hosted run exists. See the task ledger
and exact-source PR receipts for actual commands, counts and limitations.

## Feature UI verification

Check `node --version` and `pnpm --version` before installing or running
checks. The pinned workspace uses Node >=24.19.0 <25 and pnpm 10.34.6.
CI uses `.github/actions/ci-host-setup` with frozen installation. Use the
pinned host tools or the canonical Docker path when tooling differs.

- For a feature change, run the affected SSR and behavior suite with
  `node --test apps/web/test/<suite>.test.mjs` after its package build prerequisites.
  For Create Customer, use the Create drawer, Customer payload/model and
  mutation-reconciliation suites together as needed.
  The authenticated Customer CDP phase checks the shared profile panel,
  collapsed native email validation, disclosed field errors, actual label
  choices and one Create submission. It holds the reconciliation GET to
  verify that the action stays absent until the drawer settles. Reference
  review records before/after captures and computed viewport checks separately
  from authenticated runtime results.
- For shared contracts, run the relevant `packages/ui` tests and Web
  `control-sizes.test.mjs` / `form-control-contracts.test.mjs`. Run the
  rendered Customer control probe for Web theme overrides and interactive
  states. For responsive issues, use the named Customer Create geometry probe
  or the owning Retail/Customer browser phase with the existing session.
- The authenticated runner retains its full behavior, accessibility,
  geometry and visual capture defaults in CI. Local runs may set
  `M2_SCREENSHOTS=0` with `M2_EVIDENCE_DIR` to skip Customer PNG writes
  while retaining executed layout assertions and geometry in the manifest.
  Missing captures provide no manual visual acceptance evidence.
- Read the first failing phase and its artifact rather than copying whole
  logs. Record SHA, command, outcome and short diagnostics, and keep generated
  screenshots/logs in existing artifacts. Compare timings via
  `artifacts/ci/timing.jsonl` and hosted source receipts with like-for-like
  commands. The changed-file plan stays advisory with `mandatoryFull: true`;
  final HEAD runs full Foundation and Preflight.
  The same authenticated harness checks Customer Detail identity and one edit
  entrypoint, 5:7 and stacked panel geometry, address actions by persisted ID,
  and native Edit radio keyboard selection in both directions. Profile edits
  verify that saved addresses remain unchanged. The existing recovery case
  still requires authoritative reads after response loss.

Cloud-only overrides may be supplied as `NEXORA_COMPOSE_OVERRIDE=/absolute/path/platform.yml`. Set `NEXORA_QUALITY_NO_BUILD=1` only when matching dev/migration images were already built and verified; the default builds images. Neither option skips quality or integration checks.

The authentication runtime smoke now provisions fresh operators through `dist/cli/user-create.js --password-stdin` via the runtime entrypoint, verifies duplicate rejection, and runs `scripts/provisioning-tty-smoke.py` against the same compiled non-root image. The pseudo-TTY harness uses Python standard-library PTY facilities, checks hidden password/confirmation, Enter, Backspace, Ctrl+C/Ctrl+D and both container/host terminal restoration without printing captured output.

`scripts/auth-runtime-smoke.mjs` exercises the actual Web proxy: exact/missing/wrong Origin, invalid JSON fields, fake/malformed/expired sessions, cookie attributes under forged forwarding headers, persistence across API restart, idempotent logout, safe logout failure and fail-closed workspace access during a disposable PostgreSQL outage followed by recovery. It additionally asserts standalone public `/login` rendering (no AppShell), unauthenticated/stale session redirection (`/login?from=...`), and valid session workspace access. `scripts/browser-login-smoke.mjs` uses Chromium DevTools with Node's built-in WebSocket to verify standalone Login layout (no AppShell headers/navigation), unauthenticated workspace redirection, typing and submitting the real Login form, observing the response, verifying HttpOnly session and authenticated AppShell presence on protected navigation, post-logout revoked session redirection, and in-page workspace session expiration (`IN_PAGE_WORKSPACE_SESSION_EXPIRATION`: authenticating an operator, loading `/customers?page=2`, revoking the session in PostgreSQL, triggering a protected reload click, observing the `role="alert"` masking notice, and verifying client-side single-flight redirect to `/login?from=%2Fcustomers%3Fpage%3D2` without reload loops or runtime exceptions). It adds no npm browser framework. Host smoke requires Node >=22, Python 3 and installed Chrome/Chromium (or CHROME_BIN); missing browser support fails instead of silently skipping. Existing foundation CI selects pinned host Node 24.19.0 and invokes these through runtime smoke. Credentials arrive by stdin and are never emitted in diagnostics.

`NEXORA_COMPOSE_OVERRIDE` also applies to runtime smoke, allowing the same cloud CA build-secret setup as quality. Run with a different loopback WEB_PORT to exercise port derivation without publishing API/database. All destructive expiry/outage/cleanup steps are limited to the disposable project's own data. Source changes and historical CI do not establish that these expanded checks passed; current evidence and gaps remain in NEXORA-009.

Authentication HTTP smoke uses stable diagnostic step IDs with only expected/actual status and sanitized failure categories; the public HTTPS harness additionally reports an allowlisted error type (or OTHER) and the failing step's elapsed milliseconds. The Host-negative check uses `node:http`, because Node 24 fetch rewrites Host and cannot establish that an untrusted Host reached middleware. No response payload, cookie/token, request body or raw assertion/driver exception is printed. `pnpm test:operations`, included in quality, exercises this transport and smoke check diagnostics behavior.

The database migration suite runs `pnpm --filter @nexora/database test:migrations` inside canonical quality. It creates only owned UUID-named databases, deploys authentic historical Prisma migrations, injects a failure into a temporary migration/config to verify rollback and Prisma recovery, then checks forward deployment, constraints, preservation, repeatability and drift. Historical provider-schema checks are upgrade fixtures; they do not imply provider login is supported.

Current integration uses `apps/api/integration/*.test.cjs` (including `integration.test.cjs`, `identity-concurrency.test.cjs`, `user-status-http.test.cjs` and `legacy-session-cutover.test.cjs`). Coverage includes local ADMIN/OPERATOR login, missing credentials, real SessionGuard status/expiry/revocation, atomic CLI provisioning, session-issuance hash/status races, token consume/reissue/disable races and last-admin serialization. Some generic session tests insert credentialless session rows directly as test fixtures; this is not an authentication issuance path or evidence that legacy provider sessions may survive cutover.

`user-status-http.test.cjs` starts real NestJS against its own migrated PostgreSQL database. It checks GET 401/403/200 and exact seven-field summaries; PATCH 401/403, missing/invalid Origin, invalid status and extra role/fields (400 VALIDATION_ERROR), missing user (404 NOT_FOUND), self/other-admin disable, last-admin 409, OPERATOR session/setup-token revocation, reactivation without resurrection and two simultaneous HTTP self-disable requests (one 200, one 409 LAST_ACTIVE_ADMIN). Assertions cover status, error code/envelope/request ID, summary fields and committed database effects. Existing adapter transaction races remain separate.

`legacy-session-cutover.test.cjs` uses genuine staged Prisma deployments and the real session adapter/service to reproduce the pre-PR2 provider-session gap, with local ADMIN/configured OPERATOR/DISABLED/file controls. The owner-approved sixth migration then deletes valid/expired credentialless OPERATOR sessions, preserves ADMIN/configured OPERATOR sessions and application data, rejects disabled users, and proves old tokens remain invalid after actual password setup while new local login succeeds. Repeated deploy preserves the fresh local session. The database package migration suite independently checks selective revocation, user/credential/file preservation and schema drift.

Carrier unit coverage is `apps/api/test/carrier-uniship.test.cjs`: independent Uniship client/parser URL/HTTPS, live-call gating, payload/userid validation with is_verified ignored, safe HTTP errors, timeout and redirect rejection using local mocks. Config tests retain environment normalization. There is no `provider-auth.test.cjs`, Identity provider-auth orchestration, provider registration SQL or Employee/Admin login-mode suite. Historical NEXORA-012 results remain in its task record only. The current browser harness tests one local Nexora form and fragment setup. No test calls live Uniship.

`node --test apps/web/test/launcher.test.mjs` is included in the Web package test command and canonical quality. It exercises the real dev/start entrypoints against a disposable Next CLI fixture, using randomly allocated ports. Coverage includes canonical host/Docker/custom port parsing and boundaries; malformed/empty PORT; command/argument/environment propagation; normal/nonzero/signal child exit codes; sanitized actual spawn failure; occupied-port refusal without fallback or damage to the existing listener; a real EADDRINUSE after preflight; and SIGINT/SIGTERM/SIGHUP forwarding, child exit and released ports. These focused process tests supplement real Next.js HMR/runtime/browser smoke rather than replacing it.

## Workspace HTTP and session boundary verification

The existing Web Node runner owns native transport and behavior checks. `http-transport.test.mjs` uses the production Workspace factory, actual OpenAPI client and disposable HTTP server. It verifies the requested 30,000 ms budgets, response body cancellation, caller cancellation, request metadata, independent signals and no retry or new mutation deadline. `auth-frontend.test.mjs` owns server session and route contracts. `workspace-auth.test.mjs` owns 401 body, epoch and single-flight behavior, including timeouts. The ESLint boundary fixtures run through `pnpm test:lint` with the production configuration.

The CDP probe starts production `next start` on the host with a disposable upstream. Use the pinned Node and pnpm with a frozen install and a fresh host Web build after Shared. A Docker image build does not produce the host `.next` directory. The recorded-build command runs the Web build and captures source and compiled output identities. Build and probe use the same internal API origin.

```sh
pnpm install --frozen-lockfile
pnpm --filter @nexora/shared build
API_INTERNAL_URL=http://127.0.0.1:4012 node scripts/workspace-session-browser-build.mjs
API_INTERNAL_URL=http://127.0.0.1:4012 node scripts/workspace-session-browser-checks.mjs --head-only
```

Head-only exercises the current checkout. Comparison takes a single positional checkout path, built separately against the same origin at `030094f8650f9386d608f3d43f4eade99b8eac23`. It adds the existing baseline count oracle. For exploratory local use, a plain `pnpm --filter @nexora/web build` can supply the host output when no recorded-build receipt exists. The report identifies a missing receipt and any dirty source. Set `CHROME_BIN` to use a specific Chrome or Chromium executable. The probe requires a working browser and records its version.

- **Fresh navigation** suppresses viewport prefetch in its own browser profile. The disposable upstream counts server session GETs, and CDP measures browser session GETs. The gate checks one Workspace bootstrap, zero AccountMenu browser calls, server verification counts of zero for Home, Settings and System and one each for Customers and Retail, and one joint Layout/Page check on direct identity entry. It also exercises retry, redirect, Login timeout, desktop and narrow alert geometry and confirmed/unknown Customer write recovery with GET only.
- **Default navigation** uses a new profile with production Link behavior. It records observed viewport/hover prefetch, fresh Flight, same-document history reuse and browser API activity. Dynamic route prefetch coverage depends on what Next actually requests. Back/Forward reuse and the denial after a visit have their own assertions, independent of the fresh count oracle. A revoked session still denies the protected read and masks and redirects once. A fresh server entry must redirect before the feature loads. A protected 503 leaves the user on the current page.
- **Native browser HTTP** runs the production Workspace client in the actual browser with a shortened native timeout and records the requested production budget. It checks timeout before headers and after headers, caller cancellation before dispatch and during the body, caller isolation, independent requests, and malformed/stalled and valid 401 handling. The separate Retail controller runner retains confirmed, unknown and rejected reconciliation checks with no duplicate POST. Browser evidence applies to the recorded Chromium version. Node tests cover a separate runtime, and Firefox, WebKit and Safari require their own executed evidence.

Foundation requires the recorded host Web build and head-only probe in `release-operations` and `sequential-foundation` after frozen host dependencies and Shared. The probe fails the lane on startup, missing browser, source drift or assertion failures. `workspace-session-browser-evidence` retains `artifacts/workspace-session` for 14 days with the existing suffix convention and partial results on failure. Match the build and probe source commit/tree to the tested checkout. Pull request jobs record the PR source HEAD separately from the tested merge checkout. Use the ordinary release lane receipt and record sequential execution only when that workflow-call lane ran. The genuine Backend login, MFA, logout and data/workflow smoke remain part of the existing Docker runtime suites.

## Logical PR 2 identity verification

`apps/api/integration/identity-concurrency.test.cjs` creates a new UUID-named PostgreSQL database, deploys real Prisma migrations and exercises both-role login, delayed-verification hash/status changes, token replay/expiry/non-overwrite, consume/consume, consume/reissue, consume/disable and last-two-admin races using independent connections. A trigger-induced revocation failure proves transaction rollback. HTTP checks cover RBAC, safe summaries, Origin and removed provider route. Only the owned test database is dropped. The migration suite separately preserves legacy user/credential/session/file snapshots, deploys the forward migration, checks token constraints and repeated-deploy drift. No fabricated Prisma history or schema push is used.

Browser smoke exercises one local form, actual fragment setup/URL clearing, no token in request URLs/Referer/SSR/browser storage or captured API/Web server logs, no auto-login and subsequent OPERATOR local login. Carrier transport/parser tests retain loopback mock safety coverage; no live Uniship call is authorized by tests. Canonical quality/runtime/data/dev scripts run in disposable Compose projects. Native engine-download restrictions must be reported separately from executed hosted CI evidence.

Canonical quality also runs `node scripts/dev-cleanup-smoke.mjs`, which executes the actual optional cleanup SQL through psql in an unpublished, disposable PostgreSQL container. It verifies default dry-run, environment/database/prefix/confirmation rejection and preservation of administrators and configured operators. Raw committed DDL in this maintenance-only harness is not Prisma migration metadata evidence.

## Logical PR 3 verification

API unit command includes carrier-crypto.test.cjs: authenticated roundtrip, nonce uniqueness, HKDF purpose separation, tampered ciphertext/tag/nonce/AAD, swapped context, wrong/missing key, old-version reads and strict lazy keyring validation. Integration adds carrier-foundation.test.cjs, a real Nest HTTP listener with owned UUID-named migrated PostgreSQL database: exact metadata, owner/ADMIN isolation, strict mutation input/Origin, PR4 route payload validation, CHECK/FK/uniqueness/cascades, encrypted writes, atomic disablement/trigger-induced rollback, real concurrent user-lock waiters, late-write refusal, reactivation, same-connection mutations and last-admin protection. Test values are runtime-only controlled fixtures, never fake provider verification.

The database migration suite deploys six authentic baseline migrations, snapshots users/credentials/sessions/setup tokens/files, then deploys PR3 migration and checks exact preservation and named indexes, repeated deploy and drift. Fresh HTTP integration deploys all seven migrations. Existing PR2 regressions and browser setup smoke remain required. Runtime smoke expects seven migrations. No live provider calls or user-volume resets are part of verification. Executed results belong to NEXORA-017; code presence alone is not PASS.

## Persisted vocabulary quality gate

`pnpm lint` retains the existing boundary checker and ESLint rules and enables the local error-level `nexora/no-domain-vocabulary-literals` AST rule (`scripts/eslint-rules/no-domain-vocabulary-literals.mjs`). Scope is `apps/api/src/{identity,carrier}/**/*.ts`, including infrastructure/application; `test`, `tests`, `__tests__` directories, `*.test.ts`, `*.spec.ts`, `*.d.ts` and globally ignored generated outputs are excluded. SQL migrations, JSON/OpenAPI, SDK generated files and Markdown are outside this guard. No new dependency or runtime registry is introduced.

It detects known persisted values only with status/role/provider/secretType/secret_type/eventType/event_type/outcome/reason context: object metadata/writes, nested Prisma in/notIn/equals/not filters, comparisons in either direction, variable/member assignments, array includes, conditional branches, TypeScript expression wrappers and static template strings. ERROR requires an explicit connection context (connection.status, direct connection object, or carrierConnection model operation); unrelated transport status ERROR and error codes remain valid. Canonical declaration keys differ from domain field names and are accepted without exempting entire domain files; an arbitrary as-const object containing status ACTIVE is still rejected. Arbitrary aliases, dynamic keys, type-only literals and embedded SQL text are not inferred; manually audit those against the canonical owner. This bounded syntax rule does not claim type-checker-level semantic coverage.

`pnpm test:lint` runs actual ESLint RuleTester with the TypeScript parser, real configuration scope/exclusion tests, a canonical-vocabulary coverage test reading owning declarations via TypeScript AST, and a real CLI probe. The probe creates only its own unique source fixture, requires CLI exit 1 plus this rule ID for a violation, replaces it with a canonical import and requires exit 0, then removes the fixture. It does not edit user files. Canonical `pnpm quality` executes `pnpm test`, which discovers and runs all root tooling suites matching `scripts/**/*.test.mjs` (including these ESLint rule tests in `scripts/eslint-rules/*.test.mjs`). Therefore, canonical quality includes lint-rule test coverage directly without a redundant second `pnpm test:lint` invocation, while `pnpm test:lint` remains available for focused manual debugging. No tests are removed or silently excluded, and no duplicate test execution is introduced within canonical quality. No boundary rule is replaced or disabled.

### PR4 backend checks

NEXORA-018 adds loopback-only token-verify/parser safety tests, deterministic admission/backoff/provider-adapter tests, pure lifecycle singleflight/stale-result tests and credential-boundary audit ordering/failure tests. Run `node --test apps/api/test/uniship-verify.test.cjs apps/api/test/carrier-budget.test.cjs apps/api/test/carrier-lifecycle.test.cjs apps/api/test/carrier-vault.test.cjs` after compiling the API. These tests consume emitted JavaScript; passing them does not imply a passing full TypeScript build, generated Prisma client, real database integration, durable PostgreSQL sink or operational readiness. The approved PostgreSQL sink and runtime lifecycle bindings are now implemented; use the separate real integration/migration suite for their evidence. All provider credentials are synthetic; external fetch is forbidden in the live-gate test.

carrier-lifecycle-integration.test.cjs adds owned UUID PostgreSQL databases and a real Nest listener with loopback provider: verified connect/reconnect, exact eight-field metadata, no plaintext database secrets, generic duplicate/auth failure mapping, owner/ADMIN/Origin isolation, concurrent uniqueness, trigger-forced secret/audit rollback, committed audit before decrypt, audit-failure no decrypt/provider, expired/revoked token singleflight, stale manual/recovery results, delete/disable/reactivate fencing, wrong key preservation and append-only SQL including TRUNCATE. The migration suite applies the genuine PR3 schema first, seeds controlled encrypted fixtures, upgrades without altering rows, repeats deployment and checks Prisma drift. All previous Identity/Carrier/crypto regressions remain required. Canonical scripts quality-docker.sh, runtime-smoke.sh, data-smoke.sh and dev-smoke.sh run on exact-head CI; task evidence distinguishes local engine-download failure from CI PASS.

## Runtime credential isolation verification — NEXORA-019

Canonical quality uses quality service, not API, for owned-database CREATE/DROP, migrations and privileged fixture injection. API has no admin volume or admin URL. Carrier foundation and lifecycle integration keep an explicitly administrative fixture client, but every business adapter and real Nest HTTP listener authenticates with the actual nexora_app password file. The shared runtime privilege assertions connect directly with pg/SCRAM (not SET ROLE), verify attributes/membership/ownership, audit INSERT RETURNING(id), reject audit mutation/TRUNCATE/TRIGGER/function/table DDL, SET ROLE, schema/database/role/TEMP creation and migration-history/audit-payload reads. Wrong-password authentication must fail28P01. Repeated provisioning compares complete application row snapshots. Targeted test `packages/database/test/provision-runtime.test.mjs` verifies concurrent runtime provisioning across parallel disposable databases, bounded transaction lock waiting (`lock_timeout='10s'`), failure recovery upon lock release, and exact error classification (`isRetryableProvisionError`) without credential leakage. Existing audit-failure tests still prove no decrypt/provider call.

scripts/database-runtime-smoke.mjs inspects both resolved Compose custody and actual mounts for API/Web/migrate/db-runtime; it checks actual runtime current_user/session_user, denied DDL, absent admin file, migration admin authority and repeat provisioning. Quality runs it in development; runtime-smoke runs it in release. data-smoke keeps owned fixture rows for identity/sessions/setup/Carrier ciphertext/audit plus a real source file, compares complete database snapshots and both secret-file hashes across restart/down-up, and verifies original bytes/catalog. Fixtures contain no usable provider or database password. All four canonical scripts remain required; only their disposable resources are cleaned up.

Host-only raw-SQL privilege probes do not establish Prisma migration history or drift. A blocked genuine engine download is reported separately; exact-head full Foundation CI must verify frozen install, quality, real migrations and all canonical Docker scripts before Task019 can claim PASS. Historical Task018 evidence predates this role separation and is not reused as proof of it.

## Non-destructive manual reconnect regressions — NEXORA-020

Targeted command after compiling API: node --test apps/api/test/carrier-lifecycle.test.cjs apps/api/test/carrier-budget.test.cjs apps/api/test/carrier-vault.test.cjs. Unit matrix covers candidate failures across CONNECTED/ERROR/REAUTH_REQUIRED, separate verified stored mismatch, unchanged recovery failure classification and late-result fencing. These emitted-JS tests do not establish a successful full Prisma build or database integration.

carrier-lifecycle-integration.test.cjs runs under the actual restricted runtime credential, with administrative fixture setup separate. It checks real HTTP wrong-password401 and timeout503, generic connect errors for candidate inconsistency, complete secret-row/verification-time/identity snapshots, old token reuse without password decrypt, failure audit, manual429/backoff, candidate verify rejection, both mismatch sources, all existing statuses, and late failed verified mismatch after newer success. A separate expired-token recovery matrix retains password/identity REAUTH_REQUIRED and timeout/5xx/429 ERROR behavior, no operation callback, durable pre-decrypt audit and ciphertext preservation. Existing audit-failure/no-decrypt, crypto failures, delete/disable/reactivate and stale recovery races remain required. Exact-head full canonical Docker CI, not historical Task018/019 or raw SQL probes, supplies integration/readiness evidence.

## Superseded recovery regression evidence — NEXORA-021

carrier-lifecycle.test.cjs adds deterministic promise barriers for expired token plus failed manual claim (one and20 callers), unknown-expiry rejected token, successful replacement reuse, shared-flight failure cleanup, repeated version churn, claim CAS loss, vault-entry supersession and revoked waiters. Baseline RED must show expired/rejected token reuse or incorrect bound; GREEN must demonstrate bounded rechecks, one password attempt and one operation retry. Local emitted-JS tests are not full Prisma build/integration evidence.

carrier-lifecycle-integration.test.cjs adds genuine migrated PostgreSQL, actual Nest-injected lifecycle service and restricted nexora_app credentials with loopback provider. Promise barriers pause recovery before its version read while independent failed/successful manual operations commit. Snapshots prove claim changes version without changing sealed revision, exact secrets or verification time; recovery then commits a new verified token with exactly one PASSWORD_DECRYPT audit and no login storm for20 callers. Unknown-expiry rejection, successful manual reuse without password audit, repeated churn and disable/delete/foreign ownership verify budget/security behavior. A stale acquisition losing to newer manual success now reuses the authorized newer token instead of assuming the stale response committed; the winner rows/secrets remain exact.

All existing manual policy, recovery classification, crypto/audit fail-closed and fencing regressions remain mandatory. Canonical full quality/migrations/runtime/browser/data/dev must pass on final HEAD. Record unchanged-source Chromium launch retries separately from implementation correctness; never weaken assertions, fake Prisma or reset user volumes.

Observed-expired token revisions remain unusable across recovery rechecks even if expiry metadata later becomes null or future-dated without changing the sealed artifact. NEXORA-021 pins this evidence alongside known provider rejection; metadata alone cannot establish replacement. A deterministic unit regression and the genuine PostgreSQL single-caller barrier cover the null-expiry supersession case.

## Mandatory ADMIN MFA verification — NEXORA-022

API unit command includes mfa-totp/mfa-crypto/mfa-auth/mfa-cli.test.cjs: six RFC6238 SHA1 vectors including leading-zero truncation, ±1 window/input validation, independent entropy/code hashes, Identity-only keyring/version/purpose/AAD/tamper failures, ADMIN challenge-only password result, enrollment-required denial, strict cookie/body/account limiting, database assurance versus spoofed client values, and CLI commit-before-code output/cancel/rollback. Test-first baseline RED and executed GREEN/limitations are recorded in Task022. Pure emitted-JS PASS does not establish a full genuine Prisma build.

mfa-integration.test.cjs creates an owned UUID database, applies actual migrations/provisions runtime role and authenticates business adapters/Nest with actual nexora_app credentials. It covers20-way same-challenge verification, distinct challenge recovery/TOTP replay, cross-user recovery substitution, enrollment-step replay/duplicate, trigger-injected session rollback, expiry/malformed tokens, restarted adapters, missing Identity keys and OPERATOR independence, password/status/role challenge-issuance races, disable/re-enable/Carrier revocation and enrollment hash races. Real HTTP checks cookie attributes/no session before MFA, Public+Origin, strict fields, replay, password-only ADMIN denial, proper MFA access, unenrolled handling/logout and a future Public admin controller inheriting global assurance. Legacy tests retain all earlier Carrier/Identity assertions with real MFA enrollment/recovery fixtures for administrators; no privileged password bypass or fake sessions are added.

The migration suite snapshots all nine baseline application tables after eight genuine migrations, applies the new MFA migration and preserves exact rows except sessions.auth_level default PASSWORD; checks new empty tables, invalid assurance CHECK, repeat deploy and drift. Existing historical migration rollback/cutover tests remain, using explicit historical session columns during stages before auth_level exists. Runtime privilege probes add positive column-level replay-update grants and negative secret/challenge/code mutation and deletion tests; audit denial/DDL/SET ROLE tests stay intact.

runtime-smoke.sh generates ephemeral Identity keys only for its owned disposable project; production init never does. Existing smoke_user one-step assertions use an explicitly converted OPERATOR fixture after real CLI provisioning. New mfa-enrollment-tty-smoke.py drives the compiled non-root enrollment command through real PTY, validates password secrecy/backspace/Enter/Ctrl+C/Ctrl+D/terminal restoration, injected enrollment rollback, no code output on failure,10 committed recovery codes and duplicate refusal. Captured synthetic setup/codes stay in mode0600 temporary files, not diagnostics, and are removed with the owned project. Browser harness consumes these test-only fixtures via stdin and exercises ADMIN pending/no navigation/no session, wrong-code/expired challenge/cancel/retry, recovery mode and actual TOTP success, then preserves prior fragment onboarding/OPERATOR/logout assertions. data-smoke snapshots user_mfa/challenges/recovery-code fixture rows as well as all existing identity/Carrier/audit/file rows and both DB credential-file hashes across restarts/down-up. No production secrets or user volumes are used.

Required evidence remains exact-final-HEAD full Foundation CI: pinned frozen installation, format/lint/preflight/docs/typecheck/tests/integration/contracts/build/boundaries plus quality-docker.sh/runtime-smoke.sh/data-smoke.sh/dev-smoke.sh. Host engine-download failures must be reported separately; no fake engines, fabricated history or checksum bypass.

Admission keys are explicitly namespaced as login:<username>, mfa:<user UUID> and setup:<token hash>. A valid username resembling an MFA key cannot collide with or clear another account's verification failures. NEXORA-022 test-first regression reproduces the collision and verifies the sixth bad MFA attempt remains429 after a successful password login with such a username.

The dev HMR smoke retains the freshly CLI-provisioned unenrolled ADMIN403 MFA_ENROLLMENT_REQUIRED/no-cookie assertion and later converts only that disposable fixture to OPERATOR for preserved HMR/workspace assertions. NEXORA-065 adds a separate CLI-provisioned/enrolled ADMIN before that conversion: actual Turbo HTTP TOTP, fresh-challenge replay and restart/assurance pass through Web proxy. This grants no administrative bypass; standard runtime/browser MFA coverage remains intact. Browser privacy checks cover MFA setup/recovery secrets in request URLs/Referer, login SSR, browser storage/location and captured server logs; pending/session cookies remain HttpOnly. No captured secret values are printed.

## Pending MFA lifecycle follow-up — NEXORA-023

Real PostgreSQL/runtime-role/Nest regressions cover targeted/idempotent cancellation, expired/cancelled tokens, six challenges retaining five, unrelated same-user and cross-user challenges, unchanged TOTP/recovery state, trigger-injected cancellation failure without cookie clearing and successful retry. Observed pg_stat_activity user-row waiters establish both verify-first and cancel-first serial orders; session/proof/challenge assertions prove committed outcomes. Existing ADMIN/OPERATOR logout and Origin assertions remain. Chromium uses native cookie selection and actual HTTP requests to distinguish pending scope from session logout, and exercises cancellation network failure, actual PostgreSQL DELETE failure, retained UI/cookie and retry. No manually fabricated Cookie header is browser evidence. Canonical CI runs these through quality-docker.sh/runtime-smoke.sh along with all prior migration/data/dev checks.

## Public HTTPS verification — NEXORA-024

Test-first public-profile, cookie set/clear and Host authority matrices reproduce missing validation before changes; canonical unit suites include public-profile/public-startup and public-host. Tests cover LOCAL/NODE_ENV compatibility, no public fallback, bad Host/Origin/port/CIDR, public Swagger closure, canonical setup URLs, profile-selected cookies despite forged headers, real Nest HTTP trusted/untrusted proxy attribution and actual guard registry/probes. Existing genuine PostgreSQL MFA suite additionally checks read-only runtime-role public enrollment readiness, wrong/missing keys, superuser rejection and session preservation. Emitted-JS host units are not a full generated-Prisma build.

`sh scripts/public-https-smoke.sh` is added to Foundation CI after existing runtime smoke. It creates only an owned nexora-https project, uses private CLI/TOTP enrollment, seeds original file/catalog and encrypted Carrier fixtures, moves the same volumes from LOCAL to approved public profile, rejects unenrolled ADMIN/bad-key startup and verifies real TLS through Nginx→Next→Nest→PostgreSQL. A disposable CA signs a short-lived SAN leaf; Node requests validate the CA/hostname normally and reject untrusted CA/wrong name. Chromium runs in an isolated profile with a narrowly scoped exception for that disposable leaf's SPKI, not global ignore-certificate-errors or NODE_TLS_REJECT_UNAUTHORIZED=0. This is test-only certificate trust and never production certificate validation.

Actual browser ADMIN password/recovery MFA checks Secure/HttpOnly/pending scope and no workspace/session before proof. Actual remote HTTPS OPERATOR fragment setup checks canonical URL, history/referrer/SSR/storage privacy, no auto-login, token replay rejection and password login. Forged Host/Origin/forwarding and canonical redirect tests, resolved container-network/no-Web/API/PG-port assertions and marked Nginx429 under changing forged XFF verify ingress behavior. Original file archive is extracted into an owned temporary target; a real pg_dump is restored into a separate owned database while writers are stopped. Enrollment/Carrier ciphertext and catalog/counts plus both credential hashes survive profile upgrade/restart, and a real CA-validated HTTPS session remains usable after API/Web/ingress restart. No live provider traffic or user-volume reset.

Run all previous canonical checks and quality/runtime/data/dev scripts as well as the new HTTPS harness. Record exact-head hosted evidence where genuine local Prisma generation is unavailable. Actual production FQDN/DNS/certificate renewal/firewall/NTP remain NOT VERIFIED until real host evidence exists. Historical backup/restore limitation text in fixture output is not an active production gate; owner2026-11-28 removed that requirement. `sh scripts/public-host-preflight.sh` must be executed on that actual host, not replaced with mocked timedatectl output.

The public-healthcheck regression uses a real local HTTP listener to prove the actual Host header and health path, rejection and outage behavior. It specifically guards Node24 fetch's Host rewriting; public health probes use raw node:http while LOCAL probes retain their previous contract.

The HTTPS harness also forces a CA-validated TLS1.2 request, verifies HTTP2, replaces the disposable leaf/key and checks the new served fingerprint plus the existing session after safe nginx -t/reload. This is not a Certbot/production renewal claim. File archiving stops Web/API/ingress first (including storage health writers); a network-disabled helper uses only the stopped API container's read-only volumes, then the file archive and logical database dump are restored to owned separate targets.

Operations tests execute the same portable authority helper sourced by the real Nginx entrypoint. They cover mixed-case operator FQDN/origin, explicit default443 normalization with bare/explicit443 Host aliases, exact alternate-port preservation and malformed/mismatched authority rejection. The helper is mounted read-only into the actual ingress, whose full HTTPS path remains mandatory in Foundation; these unit checks alone are not Nginx runtime or production readiness evidence.

Foundation pull_request runs use the pinned checkout action's default refs/pull/<number>/merge checkout. Evidence must record both the associated PR head and the actual checked-out merge commit/base from logs; do not call it a direct head checkout. Verify parents and tree equality when claiming the tested merge tree equals the head. Documentation-only commits still require a fresh complete Foundation run at the new PR head. Record the final SHA, actual checkout and successful run in the PR description after CI, rather than repeatedly committing a document to name its own future CI result. A skipped failure-only Diagnostics step does not mean mandatory tests were skipped; inspect each required job step and its executed logs.

Public HTTPS browser login waits for an observable client interaction before entering credentials: the existing password-visibility button must change the native input type and restore password masking. SSR input presence alone is insufficient before client hydration. The same helper gates the two existing ADMIN/OPERATOR login steps, retains the original per-condition deadlines and never retries password/MFA submission or a failed auth assertion. A real Chromium delayed-handler fixture reproduces the old readiness race; the full HTTPS/PG Foundation path remains required after the harness repair.

## Create Customer validation feedback — NEXORA-081 v5

The Customer API unit and genuine Nest/PostgreSQL integration suites
exercise the original two invalid phones, nonempty allowlisted issues,
request ID, stable envelope on other responses and zero Customer/address
writes on rejection. The existing authenticated CDP Customer probe uses
the same cases at 390×420, reads the field associations and summary,
verifies focus, retained draft and field-only clearing, then corrects the
numbers and checks one POST for the valid retry. Customer browser and
mutation tests retain both native submit intents, confirmed-rejection and
read-only unknown-write checks. Generate the dedicated response through
`pnpm contracts:generate` and validate it with `pnpm contracts:check`.

## Customer Backend V1 verification — NEXORA-027

Canonical API unit command includes customer.test.cjs; real integration includes customer-integration.test.cjs. `pnpm test` discovers Customer units after the canonical Turbo build prerequisites. The former feature-specific test:customer alias is removed; tsconfig.customer-tests.json remains because the compile-time exhaustiveness regression uses it, not as a separate test gate. It checks trusted phone metadata (VN/international/invalid/extensions), trimmed/null/strict fields, ISO country, status, owner resolver, pagination and safe service mapping/fallback. Test-first missing-module/migration REDs and actual outcomes belong to the active task.

`pnpm --filter @nexora/database test:customer:sql` and `test:provision:cluster` are executed via the trusted disposable cluster launcher `scripts/provision-cluster-smoke.mjs` (`pnpm --filter @nexora/database test:cluster`). It runs against an owned, ephemeral PostgreSQL 17.11 cluster on a dedicated test network. The native Customer SQL suite creates and drops its own unique UUID database, applies baseline and Customer migrations, verifies physical constraints, sequence generation, and customer address rules, and performs repeated runtime provisioning with synthetic credentials. Direct execution of `customer-sql.mjs` or `provision-cluster.mjs` outside of launcher environment fails closed (`DISPOSABLE_CLUSTER_REQUIRED`). Logs contain synthetic fixture data only; raw diagnostics must not expose passwords or connection secrets.

### PostgreSQL runtime provisioning test isolation and cluster ownership

PostgreSQL roles (`pg_roles`, `pg_authid`) and role passwords are cluster-global resources. Creating a disposable database on a shared PostgreSQL cluster does not isolate `ALTER ROLE` password mutations or catalog locks. Running tests that mutate role passwords against a development, staging, or production cluster alters credentials for all databases in that cluster and breaks running services.

To ensure absolute test isolation and clean CI reproducibility:

1. **Pure unit tests** (`packages/database/test/provision-runtime.test.mjs`) test error classification (`isRetryableProvisionError`), fail-closed option validation (`maxAttempts`, `lockTimeout`, `statementTimeout`), and static credential non-leakage in-memory without database access. These run in `pnpm test` and `pnpm quality`.
2. **Dedicated cluster integration launcher** (`scripts/provision-cluster-smoke.mjs`): Sequentially executes both the provisioning regression suite (`provision-cluster.mjs`) and native Customer SQL regression suite (`customer-sql.mjs`) against an owned disposable PostgreSQL 17.11 container (`postgres:17.11-bookworm`) connected to an ephemeral Docker bridge network.
3. **Clean CI execution path (Tooling container)**: Tests run inside the provisioned `nexora-dev:0.1.0` tooling container, eliminating any assumption of host Node.js or host `node_modules` during `scripts/quality-docker.sh` on clean CI runners prior to `actions/setup-node`.
4. **Dual ownership verification**: The launcher inspects the container ID, name, running state, image, and network before handing the database target to the test suites. The Node suites independently verify the cluster signature token (`COMMENT ON DATABASE nexora IS '<TOKEN>'`) via `pg_shdescription`. Unverified targets fail closed immediately.
5. **Deterministic concurrency & synthetic credentials**: Concurrent provisioners share identical synthetic 64-character hex runtime secrets, matching multi-container deployments and eliminating assumptions about `Promise.all` completion order. Retained application credentials or host environment files are never accessed.
6. **Hardened and verified cleanup**: Lock-holding transactions and clients are wrapped in `try / finally` blocks. On exit or signal, the launcher stops and removes its owned containers and networks by exact ID and verifies deletion via `docker inspect`. Cleanup failures are never suppressed.

The canonical migration suite now upgrades the existing nine-migration schema, preserves all prior tables, adds Customer migration10 and performs real repeat deploy/drift. customer-integration uses genuine generated Prisma, actual migrations, restricted runtime credentials, real Nest HTTP and existing real session/MFA helpers. It covers owner and ADMIN non-bypass, address parent binding, strict mass assignment, session expiry/revocation/disable, Origin/error/requestId/PII logs, search/pagination, normalized owner-phone/code races, atomic rollback on address failure, default races/idempotence/deletion and observed user-row lock waiters during disable. Existing runtime-privilege probes preserve denied audit/history/DDL and add denied customer DELETE/sequence setval. Identity/MFA/Carrier production behavior and assertions remain intact.

runtime-smoke expects ten migrations; data-smoke adds only its own synthetic Customer/Address rows and snapshots both tables and sequence state across restart/down-up/re-provision alongside existing secret/file/data assertions. No live Carrier, shared truncation, db push or user-volume reset. Run full canonical quality/runtime/public-HTTPS/data/dev suites on final source, plus generated contracts check. Engine destination denial must be reported as FAIL/NOT RUN, never bypassed or replaced by native SQL/partial compilation. Keep Task027 VERIFICATION PENDING until required genuine Prisma/Nest/runtime evidence exists.

### PR23 address invariants and legacy scope

Customer subset tests add required initial-address validation before port invocation, independent PATCH, recipient fallback, deletion LAST-before-DEFAULT priority and safe409 message mapping. Real Customer HTTP tests retain owner/duplicate/Origin/session/MFA/PII/rollback coverage while all otherwise-valid creates now provide initial addresses. Missing/null/empty/array/blank/forged isDefault addresses reject400. Each successful business mutation checks at least one address, exactly one default and parent binding; deletion tests cover404 priority, last/default conflicts, reassignment then secondary deletion, concurrent DELETEs, DELETE/PUT and POST/DELETE. Explicit raw-Prisma legacy fixtures exercise owner-directed Add Address/Set Default repair, not API creation without an address.

Native customer-sql fixtures intentionally create zero/no-default rows to test physical constraints/grants; those are not valid business API fixtures or Nest authorization evidence. Data-smoke already creates Customer plus initial default Address; its persistence assertions are retained. Migration SQL, schema and runtime privileges remain unchanged. Customer Operator Data Audit and its standalone SQL/runbook are outside V1 scope and are not a NEXORA-027 merge or mandatory deployment gate. Disposable fixtures do not certify operator data. Full genuine Prisma/Nest/migration/runtime/CI gates remain independent of subset/native-SQL checks.

### Customer verification blocker triage and handoff

Treat local prerequisite failures and hosted Actions failures as independent incidents. Before retrying, record source SHA/worktree, UTC start/end, actual command/exit, Node/pnpm/Prisma/client versions, Linux architecture, OpenSSL/engine target, Docker/Compose and actual PostgreSQL version. Keep proxy/CA trust enabled; never log credential values or test session/PII payloads.

For engine downloads, distinguish direct DNS `EAI_AGAIN`, proxy CONNECT denial, TLS validation errors and artifact HTTP responses. A proxy CONNECT403 means the HTTPS tunnel was denied before an artifact/checksum response; it does not prove the artifact server rejected authorization. Compare the observed enforced network policy with the exact official `binaries.prisma.sh/all_commits/<engine commit>/<target>/...` destination. No usable current-user engine cache means offline execution is unavailable, not permission to disable checksums or invent generated clients. Match any approved cache's engine commit, target and official checksum before use. If policy denies the destination, request its approval through the environment configuration workflow or use an authorized disposable Linux Docker environment; do not bypass proxy/TLS/checksum or alter dependency versions. Absence of generated database dist then explains a module-load failure, not a failed Customer HTTP assertion.

Database build deliberately runs `prisma generate && tsc`; Turbo build depends on dependency builds, and typecheck/test depend on build. Database build caching is explicitly disabled. Separate top-level checks may therefore generate repeatedly; this does not establish duplicate competing generators within one DAG or justify removing generation. Canonical Docker installs OpenSSL/CA trust and uses the Debian OpenSSL3 target. A failed download occurs before binary execution and cannot establish an ABI incompatibility or a successful full API compile.

For Actions, inspect run/event/head, job runner_id/name and steps, check-run output/annotations_count, available logs and artifacts before attributing cause. A created run with runner_id0, blank runner name and no steps supplies no evidence that checkout or quality executed. Capture the actual check annotation if authorized. If the connector rejects annotations/policy endpoints or the CLI returns Forbidden, report that access limitation explicitly; no logs/artifacts does not prove billing/quota failure. A repository administrator should inspect the run's annotation and Actions/billing/quota, policy/permissions and runner allocation diagnostics, fix the confirmed cause, then rerun once. Do not spend budget, repeatedly rerun, weaken workflow gates or claim the declared PR merge checkout happened without executed checkout logs.

A single Customer HTTP scenario currently shares state across CRUD, default-address, privilege and disable assertions: the first thrown assertion prevents its later assertions running. Report the actual failure phase and remaining assertions as NOT RUN. This structural limitation alone is not evidence of intermittent failures; without successful genuine runs, defer splitting or changing pg_stat_activity polling deadlines. Any later restructuring must retain fixture isolation, all assertions and lock-wait observation rather than fixed sleeps. Test setup must reach the final PostgreSQL TCP server before a host connection: the official entrypoint briefly exposes a temporary Unix-socket server, so socket-only pg_isready is insufficient for an external fixture launcher. Preserve the existing Compose health/wait contracts unless a repository failure is reproduced.

PR gates remain genuine generate/full API build, migrated Nest restricted-role ownership/security tests, Prisma upgrade/repeat/drift, canonical Docker quality, mandatory runtime/public/data/dev smoke and final-head Foundation. The owner withdrew the premature Customer operator-data audit requirement on2026-10-22; it is not a merge gate or a replacement deployment gate. Future auditing needs a separate concrete dataset and requirement. Independent code review or required owner review, plus applicable branch protection, remain required. No production dataset, domain, public listener or live Carrier call is required or authorized by these disposable tests.

### Disposable cluster TCP readiness and verified teardown

The cluster launcher verifies fresh PostgreSQL identity/network, then requires SELECT1 over TCP to its Docker hostname using the container's synthetic password, with a30-second monotonic deadline and bounded200ms polling. SQL stdin is explicitly forwarded with docker exec -i. The temporary Unix-socket initialization server cannot satisfy this check. Only then is the ownership signature stamped. Each existing Node suite first repeats authenticated SELECT1 from its own tooling container on the same network; no host Node, published PG port or separate polling container is needed.

Exact container/network IDs remain tracked until removal plus inspection confirms absence (or absence is already positively verified). A Docker inspect permission/daemon/timeout/parse error is not absence. Failed cleanup reports CLEANUP_FAILED and makes the launcher fail, even after SQL assertions pass; original suite exit/category and safe SQLSTATE diagnostics are preserved alongside cleanup errors, without dumping SQL, credentials or assertion payloads. The final launcher PASS appears only after all owned resources are confirmed removed. A signal requests nonzero termination through one finally cleanup path; creation completes ID bookkeeping before interruption is acted on, and suite attach is interruptible. Repeated cleanup is idempotent and never uses prefix matching/prune or deletes an unowned name match.

Run node --test scripts/provision-cluster-smoke.test.mjs for controlled CLI/readiness/cleanup/signal regressions (standard library only). Canonical quality executes these before the existing real cluster launcher. These fixtures are not PostgreSQL evidence: separately run test:provision:cluster, test:customer:sql and test:cluster against fresh isolated clusters/tooling containers. Preserve ownership-negative, genuine SQL/concurrency, migration and runtime gates; sanitize any diagnostics before sharing. No source fault-injection environment flags are introduced.

### Customer Tactical DDD verification

Customer targeted tests include customer-aggregate.test.cjs alongside all existing customer.test.cjs assertions. They test strict draft creation, pending identity, selected immutable Value Objects, copied profile/address/identity/Date snapshots, transitions, membership/LAST/DEFAULT priority, idempotence and zero/no-default legacy recovery, plus pure persistence hydration and all eight service calls. Application parsing tests retain existing inputs/outputs; canonical shared vocabulary is re-exported by domain/customer.ts; the exhaustive HTTP error map remains in application/customer-error.ts. Domain-purity/controller-adapter negative AST tests run in pnpm lint; they do not prove transaction behavior.

The genuine Customer HTTP suite is retained: it must exercise the new adapter's locked hydration/transition persistence, all prior owner/session/Origin/PII/rollback/code/phone/default/deletion races and legacy repair. Native SQL proves physical constraints only. Preserve zero unapproved contract drift (the dated owner amendment adds statusLabel only) and unchanged schema/migrations/grants. Aggregate units or a prior pre-DDD PASS cannot replace current genuine Prisma/Nest/SQL concurrency, canonical quality, runtime/public/data/dev and hosted Foundation verification. Report unavailable prerequisites as FAIL/NOT RUN, keep task VERIFICATION PENDING and do not alter user data.

### Shared Customer status/label and strictness amendment

Build shared before host contract/Customer compilation: pnpm --filter @nexora/shared build. Then run shared typecheck, SDK typecheck, Web typecheck/build with the documented API_INTERNAL_URL and pnpm test. The targeted config remains a compile-time fixture for Customer presentation and the exact Identity/Carrier HTTP mapping consumers mechanically using the common message. Existing identity-error-mapping tests and Carrier unit regressions verify unchanged texts/statuses; no genuine Prisma integration is implied.

Customer tests cover status VO immutable/initial/equality and corrupt hydration, mixed valid+forbidden runtime commands, copied state, narrow profile policy parity and all4 Customer controller label handlers. An in-memory TypeScript negative compilation adds an unmapped shared status to prove missing labels and stale SDK status unions fail. Web's targeted contract tests compare runtime ESM/CommonJS codes/labels with OpenAPI, ensure requests exclude labels and bundle real shared exports through Next's webpack target:web into a VM without Node globals. Boundary guards test pure code imports vs forbidden Domain label barrels, shared app/server dependencies and shared graph cycles; vocabulary catalog discovery follows packages/shared/src/customer-status.ts. No frontend page is built by these fixtures.

Regenerate contracts deliberately, inspect only statusLabel additions in Summary/Detail, commit generated files, then contracts:check verifies reproducibility. Genuine Customer HTTP asserts labels/no-owner leakage across responses, rejected statusLabel requests, unchanged primitive database status and no label storage. A genuine Prisma query extension observes profile PATCH: actor+parent raw locks, status-only findFirst, scoped updateMany, then one full Detail projection; no pre-write child hydration. Existing ownership/legacy/default/concurrency/rollback assertions remain. These assertions must actually execute before runtime acceptance; units/static guards/native SQL cannot certify them.

### Preflight policy, design governance & duplication screening

`scripts/preflight-policy-check.mjs` enforces design governance, PR-to-task-plan binding, Agent Skill portability, and Tier 1 duplication screening:

- **Local / Static execution** (`pnpm preflight:check`, `pnpm test:preflight`):
  Runs deterministic static checks offline: Tier 1 duplicate regex/import guards (`apps/api/src`), backend Copilot instructions `applyTo` frontmatter, Agent Skill relative links in `.github/skills/`, skill effectiveness specification fixtures (10 scenarios, reported as behavioral evaluation `NOT RUN`), and structural active task review validation. In structural mode, all three design decision statuses (`APPROVED`, `PENDING_REVIEW`, `REVISION_REQUIRED`) are structurally valid. Local static PASS validates schema and structural conformance only; it explicitly reports `approvalVerified: false` and never claims authenticated GitHub approval.
- **GitHub Pull Request CI** (`.github/workflows/preflight.yml`):
  Evaluated in `pull_request` context in implementation mode. Demands valid GitHub event payload, trusted repository match, PR number, non-empty PR description, canonical active task binding (`docs/tasks/active/...` without traversal or URL schemes), exact Task ID / Plan revision / snapshot path / recomputed digest equality across PR description, task file, and design record, and markdown task status `APPROVED`. Authenticated GitHub API approval provenance is verified against authorized repository logins (`dinhphuquy2k1`) via an `APPROVED` review or owner comment with mandatory header `NEXORA DESIGN APPROVAL`. Missing tokens, malformed payloads, unapproved designs, bot approvals, or API errors fail closed.
- **GitHub Push CI (`main`)**:
  Executes static duplication screening, skill portability, copilot instructions, and structural active task checks without requiring PR-specific event metadata.
- **Negative Regression Test Suite**:
  `pnpm test:preflight` executes comprehensive unit test fixtures covering: unauthorized logins, role names as usernames, bot rejection, non-APPROVED review states (`COMMENTED`, `CHANGES_REQUESTED`, `DISMISSED`, `PENDING`), mandatory decision block header, duplicate/conflicting fields, code block and standalone quote/fence rejection, PR body ellipses handling, path traversal in task references, chronological supersession, and fail-closed CI error handling.

### Immutable design integrity and file provenance

The owner-attestation behavior described in this historical section is
superseded by [ADR-009](../decisions/mandatory-pre-code-design-review.md).
Current Preflight binds PR metadata, the active task, and the immutable
snapshot digest under the plan-first workflow.

pnpm test:preflight runs pure parser/authenticated API fixture tests and owned temporary task/snapshot roots: raw-byte SHA-256, altered snapshot at unchanged revision, evidence-only task changes, wrong/missing/uppercase digests, old/wrong-revision decisions, strict five-line grammar, symlinked files/intermediate directories, regular-file/physical containment, edited revocations, timestamp ties and bounded pagination fail-closed. No real task is changed/deleted for symlink tests; API fixtures are not actual owner approvals.

pnpm preflight:check validates local structure and recomputes any declared snapshot digest; pending tasks may omit a snapshot/digest pair. It never verifies GitHub provenance. PR implementation CI requires matching PR/task/snapshot/computed digest and independently authenticated authorized review/comment decision. Old comments without digest cannot approve migrated plans. GitHub review state must actually be APPROVED for a positive review, while owner comments need no review state. Only matching formal design decisions supersede; edited comments use updated_at. Missing API evidence is not a PASS or proof of billing restrictions.

To inspect a snapshot digest without changing it: import computeDesignDigest from scripts/preflight-policy-check.mjs and pass readFileSync(snapshotPath) bytes. Normal evidence updates are outside the immutable snapshot; a new material design needs a new revision/artifact/attestation. Governance unit/static PASS does not waive original Customer genuine Prisma/PostgreSQL/Docker/runtime/hosted gates or certify an operator dataset.

## Automatic ordinary test discovery — NEXORA-028

`pnpm test` runs root tooling tests then Turbo workspace tests. Ordinary tests use recursive suffix patterns: API `test/**/*.test.cjs`, Web/Database/UI `test/**/*.test.mjs`, root `scripts/**/*.test.mjs`. Package scripts use double quotes so Node, not the shell, expands patterns on POSIX and Windows CMD. A small discovery precheck rejects zero matches, overlapping patterns and any matched non-suite path before native Node Test Runner runs; native Node alone would accept an unmatched glob with zero tests.

All26 baseline API ordinary files (including test/infrastructure/identity.test.cjs),9 Web,2 database,1 UI and6 original root-tooling files remain covered. Eight API infrastructure suites live under `apps/api/integration/`, discovered only by `pnpm test:integration`. Baseline membership is a regression fixture, not a runtime allowlist: new matching ordinary/nested files are automatic and do not require edits to package scripts or baseline fixture. Helpers use no .test suffix; compile-only TypeScript fixtures, migration/native SQL scripts and real Docker/browser/TTY executables are not ordinary suites. Do not name a helper with a test suffix.

Ordinary means no externally provisioned database/provider or Docker required by assertions; frozen dependencies, genuine Prisma/shared/API build artifacts and Web API_INTERNAL_URL build configuration remain prerequisites. Loopback mock servers and owned temporary fixtures remain allowed. Turbo retains test dependsOn build and test caching disabled. API test:customer alias is removed; tsconfig.customer-tests.json stays for existing type-negative regression. Native SQL selectors remain explicit because they require an owned disposable cluster.

Package-local suites own their rendering and behavior. Shared browser and
runtime probes join the existing Foundation lane through its current launcher.
The manual `scripts/m1-p2-regression.mjs` probe covers first-paint geometry and
layout shifts on an already running development fixture. The public host
preflight runs against the target host per [Deployment](deployment.md).
Both sit outside ordinary test discovery.

Quality invokes ordinary tests once through pnpm test; static preflight/docs/lint/contracts remain separate enforcement commands. Focused test:lint/test:preflight/test:docs/test:operations aliases remain for debugging, not additional quality passes. The separate hosted Preflight workflow intentionally reruns governance tests as an independent least-privilege approval gate.

Node orchestration replaces non-PTY Python for custody, guarded cleanup, isolated cluster lifecycle and controlled Docker regressions. Genuine SQL suites and assertions stay unchanged. Python3 remains a POSIX host prerequisite only for provisioning-tty-smoke.py and mfa-enrollment-tty-smoke.py: real PTY, hidden echo, Ctrl+C/EOF/backspace, terminal restoration and MFA commit/rollback behavior are not replaced with pipes. No native addon or additional dependency is introduced. Full quality-docker, runtime, HTTPS, persistence and development suites remain mandatory; controlled CLI tests are never genuine PostgreSQL evidence.

Development smoke stops API/Web watchers before its repeated frozen dependency build, then requires fresh Compose health before provisioning and the one-shot ADMIN MFA denial assertion. This follows quality-docker's shared-output ordering and avoids rebuild-triggered API restarts racing that assertion; HMR, drift rejection and persistence checks remain mandatory.

## NEXORA-030 Customer statistics verification

The ordinary automatically discovered customer-stats-contract.test.cjs verifies required integer/minimum0 OpenAPI/SDK fields and eight operations. It loads the actual SDK entry with native Node24 type stripping against an owned loopback HTTP server to characterize old/new transport combinations: additive fields are retained and old-server stats remain absent, never fake0. This is transport compatibility, not frontend deployment acceptance. customer.test.cjs verifies trusted owner/query delegation and unchanged presenter stats/pagination/labels/dates/nulls.

customer-integration.test.cjs extends the existing genuine migrated restricted PostgreSQL/Nest fixture with empty/all/mixed groups, page/pageSize/status independence, shared keyword/exact/searchPhone predicates, literal percent/underscore/backslash, same-phone owner isolation including ADMIN, invalid query/auth/revocation/disable, committed refresh, large bounded projection and exact lock/count/page/group query shape. Reversed/unknown-group fault injection transforms a genuine query result and restores the client in finally; it never disables the database CHECK. Real independent connections and pg_stat_activity establish writer-first/read-waits and read-first/writer-waits serial orders, different-owner independence and disable fencing. No live/shared database or volume reset is authorized.

Before: actor lock plus filtered count and bounded page. After: same lock plus count/page/one status groupBy; no address hydration. Existing indexes remain unchanged; no unmeasured latency/index-plan claims. Run full build/genuine Prisma generation prerequisites, API unit/integration, contracts:generate/check, canonical quality, quality-docker and runtime/public-HTTPS/data/dev smokes on final source; read actual final-head hosted logs. Record infrastructure failures separately from behavioral RED. Current execution evidence and remaining gates are in [NEXORA-030](../tasks/completed/NEXORA-030-customer-statistics-api.md); test presence alone is not a PASS claim.

## NEXORA-031 M1 foundation checks

Existing discovered Web tests include m1-foundation/m1-shell and remember-username tests: geometry/local font/provenance, neutral consumers/no client auth guard, username-only persistence/removal and denied storage. The generated Next font custom property is validated against its actual root-layout declaration instead of pretending generated CSS exists in source. UI boolean StatusBadge tests stay unchanged.

With M1_EVIDENCE_DIR set, browser-login-smoke.mjs extends its existing real authenticated CDP session through m1-visual-checks.mjs (no parallel runner): standalone Login, ADMIN MFA and protected shell across1440x900,1280x800,1024x768,768x1024,390x844,375x812. It asserts56px header/240–72px desktop geometry, mobile native-modal forward Tab and reverse Shift+Tab/Escape/backdrop/focus behavior, scroll-lock restoration/resize while open, help-overlay unmount during the real password-to-MFA transition, input labels, honest notification/document and dialog overflow and actual custom Inter rendering of Vietnamese via CSS.getPlatformFontsForNode. The unmount case is a controlled lifecycle race using the existing submit operation. The nonsecret font probe is placed inside the viewport and waits for paint before mandatory platform-font inspection. Viewport capture uses captureBeyondViewport:false, requires rounded-pixel shell geometry and exact aria-state/viewport/dialog count to remain unchanged before/after capture, preserves state/geometry checks around desktop toggles and never intentionally enlarges the page for a full-page image. PNG capture rejects nonempty password/proof inputs, writes hashes/viewport metadata and resets emulation. Controlled helper guard tests are not genuine browser evidence. Unset artifact directory leaves non-M1 callers unchanged.

Foundation stores PNG/JSON as the pinned upload-artifact m1-browser-evidence artifact, including partial evidence on failure. Source SHA/actual job logs determine validity; artifact presence alone is not PASS. Keep the existing real auth/MFA/session/setup/Origin/cookie/TTY, runtime/HTTPS/persistence/dev checks and owned cleanup. No production/shared database, live Carrier or user-volume reset. Current task/PR record actual command failures separately from genuine runtime PASS and preserve old browser-startup failures.

Browser startup diagnostics collect at most16,384 characters of stderr during the existing DevTools-port polling only, then stop collection and clear the buffer. Failure output contains fixed-vocabulary hints, numeric exit status, an allowlisted signal and retained byte count; raw stderr, environment, credentials and browser payloads are never emitted. The diagnostic is not proof of a cause when hints are empty. Existing binary selection, flags, timeout, assertions and owned profile/process cleanup remain authoritative. Record bounded rerun attempts separately; a later PASS does not rewrite the earlier FAIL.

The M1 Overlay keeps native modal inert/close behavior and explicitly wraps first/last enabled visible tab stops for both Tab and Shift+Tab, retaining positive-tabindex order where present. The real CDP mobile checks exercise12 forward and12 reverse steps, including reverse from the first stop. Focus diagnostics emit only tag/boolean/index, never field values or page text. This is keyboard acceptance coverage, not a claim that every accessibility criterion has been audited.

The OPERATOR account-menu smoke waits for a genuine interactive toggle and enabled logout action, rather than treating SSR button markup as hydrated. It probes only the harmless menu toggle within the existing100×100ms readiness budget; logout itself is clicked once and still must navigate to Login and return401 for the old session. No credential/logout submission retries or relaxed status assertions.

Before native auth typing, browser harnesses activate the real tab with Page.bringToFront and interactive Login readiness requires document.hasFocus(). No focus emulation is used. HTTPS native typing additionally checks the exact field value through a boolean comparison without logging it. Pending-MFA failure diagnostics expose only focus/field-presence/alert booleans plus the existing allowlisted HTTP statuses. Credential submissions are not retried; TLS pin/CA/Host/Origin/cookie/timeout gates remain unchanged.

### Design Token and Form Control Contract Verification Strategy

Testing avoids rigid implementation syntax locking (such as asserting exact implementation strings like `assert.match(css, /height:\s*var\(--control-height,\s*44px\)/)` or hardcoding fixed RGB arrays and pixel values). Instead, tests in `apps/web/test/form-control-contracts.test.mjs`, `apps/web/test/shared-ui.test.mjs`, and `scripts/m1-p2-regression.mjs` are organized into five behavioral verification domains:

1. **Token Contract & Architectural Graph**:
   - Asserts mandatory design tokens are declared in `apps/web/styles/tokens.css` (canonical form controls, semantic text/surface/accent tokens, typography scale, dark-surface context, elevation shadows, spacing, radius).
   - Validates the token reference graph via DFS cycle detection to ensure no circular token references exist.
   - Comprehensive Discovery & Deterministic Parsing: CSS policy checks scan all production CSS in `apps/web/**/*.css`, `packages/ui/**/*.css`, and future `apps/web/features/**/*.css`, deliberately excluding build and vendor artifacts. Parsing is executed by a character-level deterministic state machine (`parseCssDeclarations`) rather than loose regex: it accurately detects declarations bounded by semicolons (`;`) or closing block braces (`}`), preserves escaped quotes, handles nested parenthesis depths (`calc()`, `var()`, `url()`), and respects block hierarchies across `@media`, `@supports`, and `@keyframes` without confusing pseudo-classes/pseudo-elements (`:hover`, `::backdrop`) with property names. Comment markers (`/* ... */`) are parsed strictly inside the state machine outside string literals; comment stripping preserves token boundaries with whitespace, and string literals containing isolated `/*` or `*/` markers (e.g. `.a { content: "/*"; color: #ff00ff; } .b { content: "*/"; }`) never drop declarations or mangle selectors.
   - Enforces Literal-Color Policy & Strict Exception Registry: `analyzeCssPolicy` strictly detects raw colors (`#hex`, `rgb()`, `rgba()`, `hsl()`, `hsla()`, and named colors) across color, background/gradient, border, outline, and shadow properties. Permitted exceptions are strictly audited and scoped:
     - Canonical token palette: strictly in `apps/web/styles/tokens.css` and only custom properties (`--token: value`). Non-token component declarations inside `tokens.css` or files named `tokens.css` in feature folders are rejected.
     - Documented monogram micro-shadows: audited exact selectors and values (`.logoMonogram` in Sidebar/Login, `.collapsedLogo` in Header). Selector lists are parsed with syntax-safe `splitSelectorList` (respecting functions like `:is()`, `:not()`, attributes, and quotes); all selectors in a declaration must match the approved contract (`selectors.every(...)`). Substring matches (`.collapsedLogoExtra`), contaminated lists (`.collapsedLogo, .card`), arbitrary card shadows, pseudo-class extensions (`.logoMonogram:is(...)`), or altered opacities fail closed. Production analyzers contain zero fixture exceptions.
     - Documented native overlay backdrop: strictly in `packages/ui/src/Overlay.module.css` where all selectors in the list match `::backdrop` or `.overlay::backdrop`, properties `background`/`background-color`, and documented color `rgb(15 23 42 / 55%)` or `rgba(15, 23, 42, 0.55)`. Declarations containing additional colors or non-backdrop selectors (`.overlay::backdrop, .card`) fail closed.
     - Documented standalone fallbacks: permitted strictly within audited components with documented standalone consumer contracts (`Panel.module.css`, `StatusBadge.module.css`). Raw colors outside `var()` and nested fallbacks remain forbidden.
     - Negative unit tests prove that final declarations without semicolons, semantic misuse without semicolons, feature `tokens.css` bypasses, arbitrary card shadows (e.g. 0.9 opacity), unapproved UI component fallbacks (`NewControl.module.css`), contaminated/unscoped backdrop declarations, comment markers inside string literals, isolated `/*` or `*/`, escaped quotes with comments, generic `.brandMonogram` in feature paths, near-match selectors (`.collapsedLogoExtra`), contaminated selector lists (`.collapsedLogo, .card`, `.overlay::backdrop, .card`), and pseudo-class function comma selectors (`.logoMonogram:is(:hover, :focus)`) all fail closed. Positive tests verify canonical tokens, documented micro-shadows, contextual constants, documented fallbacks, documented backdrops, safe comments/URLs/strings, strings containing comment markers without raw colors, comments between tokens preserving token boundaries, complex URLs/strings with semicolons and parens, and Windows/POSIX path normalization.
   - Enforces the Fallback Policy: zero unnecessary `var()` fallbacks in `apps/web/**/*.css` (where tokens are guaranteed by root theme) and direct token consumption in `packages/ui/**/*.css` without deeply nested fallback chains (e.g. `var(--a, var(--b, c))`) or repeated raw values duplicating theme defaults.
   - Enforces Semantic Ownership: strictly forbids role mismatches across all token properties (text color, surface/background, border, outline/focus ring, and elevation/box-shadow). Negative unit tests prove violations in standard paths and future `features/` modules are detected.

2. **Component Consistency & Computed-Style Parity**:
   - Asserts shared primitives (`TextInput`, `Textarea`, `Button`, `Checkbox`) bind sizing, typography, and states to canonical contract tokens (`--control-size-default/medium/large`, `--control-radius`, `--control-font-size`) without hardcoding implementation constants.
   - Verifies geometric and typography parity: `inputHeight === buttonHeight`, `inputRadius === buttonRadius`, and `inputFontSize === buttonFontSize` across shared controls.
   - Verifies state parity: `TextInput` and `Textarea` share identical border, focus, disabled, readonly, and invalid (`aria-invalid="true"`) semantics.
   - Enforces CSS specificity rules: hover states must not override active focus states (`:not(:focus)`).
   - Verifies zero `!important` overrides in form controls and ensures `@nexora/ui` primitives are reused across `LoginForm` and `SetupForm`.
   - Runtime Adaptability: Overriding a selected public size token, font token, line-height token, icon token, or control radius updates actual consumers; probes compare the override and restore its exact value/priority. Base 36/40/48 acceptance is an explicit approved contract (updated from 32/40/48 in `NEXORA-064`), so an unapproved base-size change must fail rather than silently update expectations.

3. **Canonical Palette and Token Fidelity Testing**:
   - Evaluates rendered colors dynamically using real rendered computed styles from `getComputedStyle()` (foreground `color` and composited `background-color`) in both default and real `:hover` states.
   - In unit contract tests (`apps/web/test/form-control-contracts.test.mjs`), verifies that public semantic tokens resolve to their canonical foundation palette values without circular references or invalid fallbacks.
   - Replaces mandatory WCAG AA contrast gates with canonical palette token fidelity verification per authorized owner decision. Normal text on `#F58A24` background with `#FFFFFF` foreground is verified for exact token conformance across all states, logging diagnostic contrast ratios without blocking on contrast thresholds.
   - In browser CDP suite (`scripts/m1-p2-regression.mjs` and `scripts/customer-control-checks.mjs`), renders actual shared controls, dispatches genuine CDP pointer moves (`Input.dispatchMouseEvent` with `type: 'mouseMoved'`), confirms genuine `:hover` matching, awaits CSS transition completion (0.15s), and verifies rendered colors match canonical tokens across states.
   - Button foreground text consumes the semantic token `--color-text-on-accent: var(--color-white)` on `--color-accent` background (`#F58A24`). On real hover (`--color-accent-hover`: `#E07716`), text consumes `--color-text-on-accent-hover` (`#FFFFFF`).
   - Distinct Foreground Token Regression: Overrides `--color-text-on-accent` and `--color-text-on-accent-hover` to distinct contrasting values (e.g. dark navy `#102a43` vs dark red `#610404`), moves the real CDP pointer over the real Button, asserts computed styles transition to the distinct hover foreground token, and asserts clean restoration in `finally`.
   - Negative Accessibility Regression: Deliberately makes the real hovered Button inaccessible (matching foreground to hover background, yielding 1:1 contrast) and proves the minimum discernibility check fails closed, without hardcoding theme assumptions.

4. **Runtime Token Override**:
   - Verifies that form controls bind dynamically to root CSS custom properties rather than fixed values.
   - Automated browser CDP regression suite (`scripts/m1-p2-regression.mjs`) navigates to rendered form controls, reads initial computed styles via `window.getComputedStyle()`, dynamically modifies `--control-size-default: 52px`, `--control-radius: 6px`, and `--control-font-size: 16px` at `document.documentElement`, verifies that both `TextInput` and `Button` update computed styles synchronously in lockstep, and restores original values.

5. **Pre/Post-Hydration First-Paint Accessibility**:
   - At compact desktop viewports (901–1100px), Header renders a CSS-first responsive button triad (`.desktopExpandedToggle`, `.desktopCompactToggle`, `.mobileToggle`).
   - Pre-Hydration Parity: On initial server paint before React hydration completes, the visible toggle button in the accessibility tree reports `aria-expanded="false"` and `aria-label="Mở rộng thanh điều hướng"`, matching the CSS-collapsed 72px Sidebar with zero visual layout shift (shift < 0.05, typically 0.00) and zero React hydration warnings.
   - Post-Hydration Interaction: Verified via CDP that clicking the visible toggle expands the sidebar to 240px (`aria-expanded="true"`, "Thu gọn thanh điều hướng") and a second click collapses it back to 72px (`aria-expanded="false"`).
   - Mobile Viewports: Verified drawer open/closed states across 768px, 390px, and 375px viewports with correct accessible labels, focus restoration, and zero horizontal overflow (`scrollWidth === viewportWidth`).

6. **Legitimate Invariant Exact-Value Boundaries**:
   - Exact-value assertions are permitted only where an absolute dimension or threshold is an explicit, justified acceptance invariant (e.g. 0 layout shifts, WCAG AA thresholds, brand monogram visibility, maximum 420px login card width, 0 horizontal scroll overflow) rather than a configurable theme default.

## NEXORA-031 M2 Customer UI verification

Automatically discovered customer-ui-model.test.mjs covers query bounds/blank/repeated values, payload allowlists/nulls/fallback/exact text limits, stats contract, generation fencing and sequential default deletion. customer-ui-api.test.mjs executes the actual generated SDK against an owned loopback HTTP server for all eight method/path/body contracts, including old-server missing stats; this is controlled transport, not PostgreSQL evidence. Existing customer-integration.test.cjs remains the genuine migrated Nest/PostgreSQL authority for owner/ADMIN non-bypass, stats population/filter independence, Origin/session, defaults/concurrency and legacy data.

M2_EVIDENCE_DIR extends the existing authenticated browser-login-smoke session via customer-browser-checks.mjs for real ADMIN/fresh OPERATOR same-phone ownership, foreign404, list/create/profile/detail/add/edit/default/explicit replacement-delete, history/clear and keyboard/focus. PNG/JSON capture uses task-owned synthetic Customer fixtures only, blank secret-field guard, hash/viewport/tested-merge lineage and six M1 viewport sizes. Foundation retains customer-ui-evidence with pinned upload action. No second launcher/framework/new Python; existing process/profile/disposable Compose cleanup remains mandatory. The helper's presence is not PASS, and partial artifacts do not certify every assertion. Read actual final-head logs and compare reference hierarchy; native Select/runtime token parity and deliberate race/fault cases require executed browser acceptance. Customer menu (/customers) is activated to available upon genuine route acceptance and contract test synchronization.

### Customer visual fidelity acceptance

Before correction, task031 records pinned reference section→component→gap→fix→exception for command deck, segmented counts, bounded search/advanced phone, persistent navy table/state body, attached pagination,5/7 detail and fixed-footer drawers/centered confirmation. Capture actual empty/populated/filtered-empty/loading/error/stats-unavailable and list/detail/Create/Edit/Address/Delete at the six canonical viewports; open representative images across all regions/sizes, verify hashes and actual source/merge lineage. Source-based hierarchy comparison is used where a safe reference screenshot is unavailable; overflow/unit PASS alone is not visual fidelity or pixel-perfect proof.

Browser selectors follow accessible action names and stable heading identity rather than copy/PII. Native input resolves the open dialog scope before global page fields, respects inherited :disabled, verifies focus/value with booleans/lengths only. Expected-error readiness requires an alert; successful readiness still forbids one. Actual empty-list baseline captures precede form entry; capture-only manifests/partial PNGs never certify the flow. Preserve the pre300ms reload-draft, same-key/history/stale/finally/reconciliation regressions. Token override verifies each actual Input/Button/Select differs from baseline and equals its override, then restores exact values/priorities and checks computed baseline; detached-consumer negative test remains.

User interaction tests prioritize genuine CDP pointer (`Input.dispatchMouseEvent`) and keyboard events on actual rendered, visible, and enabled controls. When an intentional helper uses programmatic focus + click, it must explicitly verify trigger visibility, enabled state, and activeElement focus before opening the dialog. Dialog dismissal via Escape verifies that focus is restored to the exact trigger element identity and accessible name without relying on fixed sleeps; if the trigger was removed from the DOM, focus reliably falls back to the live page heading (`main h1`). Modal Tab and Shift+Tab navigation strictly enforce focus containment within the open dialog.

Customer Detail coverage checks contextual Edit, Delete and Set Default names
against persisted address cards, duplicate/unnamed labels and last-address
guards. The Edit flow uses ArrowLeft/ArrowRight and a real CDP pointer to verify
the deactivation draft, revert, no early PATCH, blocked recovery and an
unchanged saved-address list after the profile write.

Post-mutation UI verification adheres to a strict settled contract: backend confirmation (e.g. via direct API GET) does not guarantee that the page's separate asynchronous refresh and React reconciliation have rendered. Assertions require awaiting an explicit UI settled condition: correct route pathname, dialog closure, clearance of loading and pending reconciliation indicators (`[role=status]`), absence of error alerts, exact remaining card cardinality matching stable DOM identity (`data-address-id`), correct default status, and disabled single-card delete action. Independent assertions on committed backend state and UI DOM properties are evaluated strictly after the settled condition passes.

### v3 shared control size contract migration

Public --control-size-default/medium/large replace --control-height; verify exact approved 36/40/48 and omission, plus dynamic variant-isolated overrides and restoration. Existing m1-p2-regression and customer browser probes target the new authoritative default token, retaining detached-consumer/contrast/security assertions. control-sizes.test.mjs executes real compiled React controls through SSR and checks native attrs/rows plus in-memory TypeScript ref/size compatibility; it is not browser geometry evidence. The existing declaration parser now checks component-owned private mappings and rejects future feature shadows/retired height aliases, with negative cases. Native Login/MFA/shell action migrations require genuine final-head CDP, not only unit PASS.

### v3 read/Toast/Power regression contracts

customer-read-state tests exercise actual generic keyed policies, owner/q/phone snapshot compatibility and sticky explicit denial across failed refresh; toast-power tests cover real queue bounds/dedupe/copies and synchronous write/read gate, plus actual SSR safe text/roles/dismiss action. They are not substitutes for React/browser timing. Extend existing CDP with same-tick two-row writes, denied mutation resets, true mutation success plus failed reconciliation, modal Toast registration/dismissal and error/success distinction. Surface readiness tests query data-customer-error as well as non-Toast alerts, and API-error readiness additionally requires an actual Toast alert; this preserves error assertions while avoiding obsolete global-alert assumptions about persistent dismissible notifications.

### Approved v3 acceptance extensions

The existing CDP session now covers ten widths:1920,1440,1280,1100,1024,901,900,
768,390,375. Workspace measurements assert both Header/main inner edges, gutter,
Header height, standard max-width/wide fill and body overflow; Customer captures
assert matching registry, colgroup, header and body boundaries. Negative Node tests reject wrong
edges/gutters/max-width/overflow. Captures store these measurements with hashes.
The NEXORA-064 v3 checks additionally require rendered standard segmented buttons, all three compact presets, column picker input typography/accessory isolation, Textarea rows 1/2/3/6 across variants and line-height overrides, independent heading typography, and Customer loading/data row parity at the same desktop viewport.

Actual modal Input/Button/Select exercise 36/40/48 and isolated public size/font overrides, restoring exact attributes/token values/priorities in finally; Textarea remains multiline (`>= 78px` 3-line minimum at default size) and native Checkbox labels are preserved. These scripts require genuine browser execution; static syntax PASS does not certify their assertions.

Exact-phone URL filtering (/customers?phone=...) renders an accessible filter badge
with inline clear action and truthful counts. Missing pagination shows unavailable markers rather
than invented zero totals. Persistent Toast errors remain dismissible across reads;
essential errors use data-customer-error and actual API-error readiness also requires
an active Toast alert. Do not restore obsolete global-alert assumptions.

### Workspace layout and main focus regression checks

`workspace-geometry-checks.mjs` verifies that the workspace frame maintains exact Header/Main alignment, gutter dimensions, sticky header height (56px), and zero horizontal document overflow. Additionally, `verifyMainFocusOutlineContract` validates that the `<main>` container (`#workspace-content`) retains `tabIndex={-1}`, accepts programmatic focus without JavaScript errors, displays no unintended visual outline (`outlineStyle === 'none' || outlineWidth === 0`), and has zero top/left border width, while interactive child controls retain their keyboard focus indications.

### Customer table skeleton and computed layout geometry regression checks

`workspace-geometry-checks.mjs` (`verifyCustomerTableGeometry`) checks the
seven columns in the native colgroup, header, loaded and skeleton rows. It
requires the expected rows to exist before checking order, cell boundaries,
stacked text, and content containment. Five skeleton rows use the same tracks
and closely match the loaded row height with the shared 36px controls and 8px
block gutters. The viewport contains horizontal overflow from the 944px minimum.
The empty state spans the same seven tracks.

The existing GET-only Customer presentation fixture drives the actual
`/customers` route. It checks loaded, skeleton and empty geometry, verifies real
vertical and horizontal scroll before asserting sticky positions and opaque
backgrounds, and checks disabled controls and detail-link semantics. Its scoped
1400×778 capture supplements the existing viewport matrix. The authenticated
Customer smoke opens Detail through the native identity link and continues
through the existing real-write and recovery checks. Status contrast samples the
status cell of each loaded Customer row. The late-read probe finds the grouped
identity link by its Customer ID and checks the code line and row geometry.

### Customer recovery and Chromium readiness evidence (2026-10-28)

The existing authenticated CDP Customer smoke uses real server writes with response-stage failure injection (completed PATCH/PUT response loss) to verify a GET-only reconciliation and explicit user recovery; it must never treat synthetic request-stage HTTP 500 as proof that a genuine write committed. The default-address delete negative-path browser fixture requires acknowledgement and a fresh editor before retrying after an ambiguous 500 response. Login browser startup retains the required Chromium/DevTools gate with a bounded 20-second cold-runner startup window; a missing DevTools port remains an explicit failure with safe diagnostic categories, not a skipped test.

## Retail Shipment browser verification — NEXORA-052

Canonical Docker quality compiles actual Retail TSX/CSS into
`artifacts/retail-fixture/`. The test-only entry supplies synthetic SDK-shaped
list/detail/history DTOs through a fake read API; production never imports it.
The adapter handles q, stage, page and pageSize, records cancellation and supplies
UNKNOWN/null/MULTIPLE/many-item/unsafe-integer cases plus error, empty, malformed
and slow modes. Legacy reference records remain an independent cell-value oracle.
No test route, auth bypass, persistence or live provider registration is added.

`browser-login-smoke.mjs` reuses its authenticated Chromium/CDP session through
`retail-browser-checks.mjs`: ADMIN and OPERATOR first verify the real protected
route, settled API reads, empty counts, AppShell and disabled writes. Only the three
Shipment GET endpoints are allowed; claim/filter parameters and writes fail checks.
ADMIN then exercises the isolated loopback DTO fixture, enabled stage tabs/history,
search, inert legacy chips, column presets/sticky cells, server pagination, native
dialog keyboard/focus behavior and truthful read states. Removing legacy filters
on page2 must preserve page2 and issue no additional list request. Denied-detail
response ordering is covered separately by hook tests.

D10 browser deltas are recorded in task052: disabled advanced/Create/disputed,
provider-only labels, missing-value dashes, UNKNOWN warnings, MULTIPLE fees and
API-driven drawer/state content. Geometry, CSS values, viewport sizes and tolerances
remain unchanged. Canonical Column Picker assertions are unchanged. Reload-to-detail checks require
settled page2/pageSize5 data before focus and a fresh-node click. On timeout,
state/count/request-method-only diagnostics identify list/detail/native dialog
state; failure JSON/screenshots are captured only for the isolated fixture,
separately from acceptance captures and without extending the condition deadline.

Foundation uploads manifests/screens under `M3_EVIDENCE_DIR=artifacts/m3`.
Viewports 1440×900/1280×800/1024×768/768×1024/390×844/375×812 retain overflow,
36px controls (updated from 32px in NEXORA-064), seven tabs and dialog-fit checks. The six-record reference path
checks corresponding cell values; missing carrier-account data is never fabricated.
Local fixture-only browser execution verifies actual components, not authenticated
full-stack behavior or direct ZIP pixel parity. Canonical hosted evidence is separate.

### Retail Column Picker M3 v6 computed evidence

The existing Retail CDP session imports `scripts/retail-column-picker-checks.mjs`
for actual DOM/computed-style assertions, not a second browser framework. Color
expectations resolve root semantic tokens through computed CSS. Scoped finite CSS
animations are awaited through their finished promises; no fixed delay or synthetic
inline hover/focus styling is used. Existing screenshot manifests include the
computed picker measurements for each captured viewport/state.

Exercise default19/basic7/all20, search focused/unfocused/clear, required tracking,
and actual wheel scrolling to the bottom. Clear uses real pointer then Tab/Enter;
check empty search,20 restored options, unchanged selection, input focus return and
keyboard exit without a trap. Preset hover uses real CDP pointer movement; assert
colors, transparent selection versus hover surface, zero raised border/shadow,
noninteractive separators, checkbox geometry, panel spacing/radius and footer.
Actual fixture TSX/CSS, original production Auth/Customer/Retail checks and full
Foundation remain required. Mark direct same-state ZIP comparison NOT RUN if its
specified archive is unavailable; screenshots against the written contract cannot
be reported as a direct ZIP comparison.

## Account Menu ZIP parity — NEXORA-032

Existing browser-login-smoke calls account-menu-browser-checks in the same real
ADMIN+MFA and OPERATOR Chromium sessions before the original logout steps. Those
steps still POST real logout, wait for Login and verify session401; interception
never substitutes for successful server revocation. Account-only synthetic loading/
failure/retry uses narrowly matched Fetch interception on POST/api/auth/logout,
checks single-flight/disabled feedback and no redirect, then fails/fulfills every
paused request and disables interception in finally. Real session must remain200
after synthetic503 and ConnectionFailed transport errors; retry remains enabled.
Then the original genuine logout checks run unchanged.

ACCOUNT_EVIDENCE_DIR enables six-size closed/open/focus/hover/loading/error PNGs and
source-SHA/hash/geometry manifests. Validate256px panel, radius12, avatar32/40,
Header56, typed trigger40/rows32, icons16, fonts and semantic colors,3 native entries,
planned disabled/no href, keyboard/outside/route dismissal, no body overflow and
no overlay clipping. Actual Customer/Retail/AppShell/MFA and public/runtime/data/
development regressions remain mandatory in final-head Foundation.

The isolated account-entry test bundle is never imported by production. Reuse
build-retail-fixture with optional third argument pointing to the test entry;
default Retail compilation remains unchanged. The adapter uses pinned Next CSS
loaders and its actual client define-env factory for Next hooks rather than fake
navigation globals. Local synthetic session/error fixtures do not prove real auth.
Historical reference captures came from the hash-verified ZIP Account JSX subtree
rendered alone with no ZIP scripts/App/provider services. They were removed from
the final Git tree by the retention correction; evidence/NEXORA-032 retains only
text provenance/measurements, not images or a current browser manifest. Runtime
Account captures remain separate14-day CI artifacts. Compare the requested subset and record intentional exclusions, planned
state, real-username and shared-control sizing differences; no pixel-equality claim.

## Evidence storage and retention

Git owns source/test specifications, task/plans/reuse audits, immutable design
snapshots, source hashes, necessary geometry contracts, compact verification
summaries and CI references. Generated screenshots, image comparisons, videos,
detailed logs and browser/runtime manifests go under ignored local artifacts/ or
GitHub Actions artifacts. They are not required to be committed for acceptance.
Text source/provenance JSON is distinct from generated browser manifests; do not
blanket-ignore JSON or task/design Markdown. Production public assets are unchanged.

Default artifact retention is14 days. Foundation's existing pinned uploads for
M1, Customer, Retail and Account keep that limit for both success/failure; no
external storage service or unbounded retention is introduced. Record exact run,
HEAD and tested merge SHA, execution timestamp/result/assertion summary and
artifact ID/hash when checked in the mutable task/PR. Historical links may expire:
then say the images are unavailable, not that reviewers can still open them.
Artifact existence is not PASS; partial artifacts do not certify remaining steps.

For future capture plans distinguish (1) assertions executed, (2) screenshots
captured, (3) screenshots retained and (4) manual visual review. Successful runs
should retain manifests/results and justified representative images; failure plans
should retain sufficient expected/actual, viewport, safe step ID, source SHA and
diagnostics. Never skip assertions to reduce saved frames. Current collectors run
some geometry/color assertions inside snapshot functions; changing retention can
change verification. PR30 therefore preserves every collector/assertion/capture/
manifest/upload and existing14-day behavior. Reducing successful-run image counts
is a separate follow-up requiring an assertion-preserving plan and regression proof.

No passwords/cookies/tokens/Carrier credentials/MFA secrets or real Customer PII
in artifacts/logs. Use owned synthetic data/redaction, preserve existing blank-field
and privacy checks, and do not dump secrets to diagnose an evidence failure.

Long-term source-design images require a task-recorded necessity, no reliable
alternative source, controlled byte budget and privacy review under Project Rules.
Store reviewed references outside generated task paths (e.g. docs/architecture/assets),
not as a blanket per-task exception. No binary exception is retained for NEXORA-032.
Source ZIPs supplied only as attachments have no guaranteed durable URL; record
that limitation and exact raw/source hashes. Hashes do not provide missing bytes.

The narrow ignore rules cover task media/logs and root artifacts/. Existing docs:check
also inspects git ls-files --cached -z: forced additions fail; staged deletions pass;
source Markdown/JSON, immutable snapshots and production/design source assets are
not blocked. Failure to read the Git index fails the command rather than silently
bypassing the guard. It is a known-path policy, not arbitrary binary detection.
Host tooling needs Git on PATH; the existing Docker dev/test target installs it
without adding Git to release images. Use node --test scripts/docs-check.test.mjs
for actual Git/CLI regressions; they do not skip when Git/index access is missing.

Deleting a tracked file cleans the final tree, not historical Git objects. For an
unmerged PR with intermediate evidence binaries, recommend owner-controlled squash
merge when supported; merge/rebase may import those intermediate trees into main.
Never promise remote-object purging/clone-size reduction or rewrite/force-push
without explicit authorization and a non-destructive assessed change plan. Backup/restore is not a prerequisite; the explicit-owner policy applies.

### Git metadata for Docker quality

The evidence guard requires both the Git CLI and readable real index metadata;
it fails closed with a safe diagnostic if either is unavailable. Canonical CI
uses an ordinary checkout with its .git directory inside the source bind. A host
linked worktree instead has a .git pointer; mounting only its files at /workspace
does not expose metadata outside that bind. No automatic metadata mount is added.

Before running canonical quality from a linked worktree, inspect non-secret paths
with git rev-parse --absolute-git-dir and git rev-parse --path-format=absolute
--git-common-dir. Use the already supported NEXORA_COMPOSE_OVERRIDE to add a
quality-service-only read-only bind of the common Git directory to the same
absolute path referenced by the pointer. For standard git worktrees the per-worktree
Git directory is inside that common directory. If separate metadata paths are used,
all referenced metadata must be readable at the expected paths. Example shape:

```yaml
services:
  quality:
    volumes:
      - /absolute/repository/.git:/absolute/repository/.git:ro
```

Use actual resolved paths; do not copy this placeholder blindly, mount credentials
or Docker sockets, or bypass the guard. Alternatively use an ordinary checkout.
The genuine Git fixture tests accessible/unreachable linked-worktree metadata;
that is not a claim that local Docker ran with a particular override. Exact-head
hosted Docker verification remains mandatory. No Git history write is needed by
ls-files; the metadata bind stays read-only.

## Carrier Connections UI-only verification — NEXORA-033

Fast checks use `pnpm --filter @nexora/web test` (includes pure Carrier model,
validation, production SSR/source guards, navigation and Account regression tests).
The existing TSX/CSS fixture compiler also accepts the Carrier isolated entry:
`node scripts/build-retail-fixture.mjs artifacts/carrier-fixture apps/web/test/fixtures/carrier-entry.tsx`.
Canonical Docker quality builds both Retail and Carrier fixtures before runtime.

`carrier-browser-checks.mjs` extends the existing authenticated Chromium/CDP session
in browser-login-smoke for both roles. It checks guest rejection, the real guarded
route, Account Link, production empty/unknown/unavailable presentation, no Carrier
API requests, and populated fixture filtering, drafts, dialogs and three sync tabs.
Fixtures are served by a temporary loopback server, which is closed in nested
finally even if CDP navigation fails. Production never imports these fixtures.

Six viewport assertions/captures cover1440×900,1280×800,1024×768,768×1024,
390×844 and375×812. The manifest records geometry and PNG SHA-256; screenshots
require blank password fields. Actual pointer events exercise native nested-dialog
close behavior rather than synthetic DOM click activation. Foundation uploads
`carrier-ui-browser-evidence` from CARRIER_EVIDENCE_DIR with14-day retention; no
binary evidence is committed. Source ZIP comparisons are external/read-only and
must be reported separately from hosted runtime results. CI presence is not PASS;
executed head-specific outcomes belong to task033 and its PR.

Full-document navigation is not a hydration signal. Account/Carrier checks reuse
`waitForInteractiveAccount` from browser-login-ready: observe an actual harmless
menu disclosure before testing one-click/native keyboard behavior. Never retry
logout, credentials or a backend mutation as a readiness probe. Retail preset
pointer checks wait viewport frames before measuring and await the unchanged
expected20-column state after one click; stale SSR/layout reads must not replace
actual client interaction evidence.

### Carrier v2 source-backed correction acceptance

NEXORA-033 v2 replaces obsolete direct-provider/status-select/no-divider/demo-sync
assertions with the original ZIP hierarchy. The native Carrier tests protect
combined presentation statuses, AND/not/contains/duplicate filters, unknown
environment, local validation, safe timestamps, dirty schedule comparison and
strict history date ranges. Browser checks use the same compiled production TSX
and genuine pointer/native keyboard behavior, with a separate27-row stress fixture
and an exact three-account/eight-stream/twelve-history-entry reference fixture.

The compact carrier-zip-geometry.json is source-derived test specification: six
normalized workspace bounds and14 principal surfaces from the verified ZIP
6912f4917756a1c3393e48b34f63f350464cb068351a377c2efb9d5cde6d5a52. It records
reference deck/columns/rows/overlay widths, not a candidate-generated baseline.
CI must assert expected surface membership and geometry; candidate screenshots
alone do not establish parity. Native 36px targets (updated from 32px in NEXORA-064) account for the documented
action-width/footer delta from ZIP 28/30px targets. Missing capture/state or failed
assertion is a failure, never a skipped green. Keep actual default/hover/focus/
selected/disabled inspection distinct from source read-only initial-state capture.

External ZIP rendering changes only initial state/DOM markers and mandatory
font/workspace normalization, without invoking its simulated export/save/jobs.
Pair all14 principal surfaces at1440×900,1280×800,1024×768,768×1024,390×844,375×812;
compare identical per-account stream states, not one running stream on every row.
Generated paired PNGs/manifests remain ignored/14-day artifacts; source hashes and
compact geometry remain text. Historical v1 SUCCESS is not v2 acceptance evidence.

### Carrier status/menu/history regression checks

carrier-consistency-checks.mjs extends the existing CDP fixture session and compiler,
not a new launcher. Six status/environment combinations run at all six required
viewports with real computed colors, badge geometry and runtime semantic-token
binding/restoration on actual controls. Manifests retain badge style measurements.
Nested table wheel scrolling must close the portaled menu. DOMDebugger listener
counts check registration/cleanup after repeated keyboard closes, resize, actions
and row unmount; native pointer readiness waits scroll frames before clicking.

Stress history includes required timezone-qualified ISO timestamps and four actual
raw types, including Vietnamese labels. Model/component tests cover invalid calendar
rollover/timezone, early years, UTC/+07 and inclusive VN day boundaries. Browser
checks combine type/state/date, reset last-page selection and inspect the matching
entry. Existing Retail/shared TabBar geometry, Auth/MFA, no-network/storage/password
and short-height/long-content assertions remain mandatory. Final-head hosted
Foundation supplies genuine Docker/PostgreSQL integration/runtime evidence.

## Sync V1 verification — NEXORA-034

Native discovery includes `apps/api/test/sync/**/*.test.cjs` and
apps/api/integration/sync-integration.test.cjs. The latter creates its own migrated
UUID database and removes only that database. It covers20-way admission,10000→10005
current sources with30 new items, cross-page version coalescing,99 existing Customer
links/1 review, retry outcomes, rollback, lease fences, disable/delete, retention,
processor version and separate provider-budget clients. These are synthetic provider
and processor fixtures against real PG, not live synchronization or Shipment
creation. Cluster-global role mutations remain restricted to the existing owned
cluster launcher; ordinary tests must not mutate shared role passwords.

The focused Sync workflow uses an ephemeral PostgreSQL Docker service and genuine
Prisma/API prerequisite build. Public Prisma engine artifact retention14days supports
offline toolchain verification; no credentials/data are uploaded. Foundation's
canonical Docker quality, LOCAL/TTY/MFA/browser/HTTPS/data/dev smoke remains required.
Passing unit/source checks never establishes actual runtime or provider readiness.

### Production processor outcome contract

Every production SyncDomainProcessor must have an ordinary automatically discovered
`apps/api/test/sync/**/*.test.cjs` suite using that actual implementation and its
domain-specific fixtures. Build prerequisites and genuine PostgreSQL integration
remain required for fenced persistence/outcome/watermark behavior. The first such
PR must execute the following classification cases; a generic fake processor or
placeholder passing test is not conformance evidence:

| Domain-specific input                                                | Expected outcome |
| -------------------------------------------------------------------- | ---------------- |
| Stable identity with missing required payload field                  | REJECTED_SOURCE  |
| Stable identity with wrong payload type                              | REJECTED_SOURCE  |
| Stable identity with empty required string                           | REJECTED_SOURCE  |
| Valid data with ambiguous Domain matching                            | NEEDS_REVIEW     |
| Transient database/dependency failure under an explicit retry policy | RETRYABLE_ERROR  |
| Valid successful Domain operation                                    | APPLIED          |

Also verify invalid identity fails safely under the existing ingestion policy,
technical exhaustion remains FAILED without success watermark, and only APPLIED
advances applied version. Domain writes stay in the fenced session without network
I/O. There is no production processor now; S1 production conformance is PENDING.
No shared helper or placeholder suite is introduced until a real consumer exists.

The Sync executor renews its lease while a page/batch is active and bounds a page
to20seconds, forwarding cancellation to the provider port. Delayed-page PostgreSQL
coverage proves renewal; unit coverage proves no checkpoint after timeout.
`carrier-sync-lifecycle.test.mjs` executes actual component closures for denied
mutation/read races and partial schedule readback/Cancel. These controlled tests
complement genuine Nest/SDK HTTP tests and browser evidence; they do not certify
production provider authorization. The staged legacy migration harness must append
Sync after Customers and preserve previous rows before its final schema-drift check.

### Six Sync review regressions

Sync PostgreSQL integration checks physical xmin/timestamps for100 unchanged
identities/payloads,5changed versions, forward/null/stale order, retry reset only for
new source/processor versions, future PENDING/RETRYABLE deadlines without repeated
claims and101due lanes with concurrent/manual admission. Budget tests hold both
slots beyond30seconds, force loss/successor races and expire a fast operation
before the heartbeat to test terminal ownership, failure/reset and token release.
Real loopback auth/verify transport cancellation is separate from PG quota evidence.

The signed owned-cluster provision suite proves direct SELECT-only FOR SHARE fails
42501 on PostgreSQL, then verifies the fixed read-lock functions with nexora_sync,
ordinary status-update blocking and denied generation/updated_at writes. It checks
function security configuration and API execution denial. Current legacy migration
verification includes the function migration and exact row preservation as well as
Prisma drift; functions are additionally checked because Prisma models omit them.
No cluster-global role/password mutation may run against shared databases.

Native Job Detail tests execute the existing generated SDK and actual Inspection/
Drawer closures for empty/review/paging,401/403/404, abort/unmount/job-switch fences
and retained schedule/tab/history state. The current Carrier CDP fixture has an
explicit syncIssues mode backed by an owned GET-only synthetic HTTP server, never a
product route or live Provider. It exercises the actual TSX/CSS/SDK, nested modal
focus, issue pagination, privacy, late responses, parent state and narrow viewport
geometry. Default Carrier fixtures keep their previous behavior. Synthetic extra
payload/token fields must never render. Captures live in ignored/14-day artifact
output; their existence alone does not prove assertions or manual visual review.

### Final Sync ordering and presentation regressions

The existing real PostgreSQL Sync suite additionally checks missing/equal changed
order conflicts, unchanged physical tuples, stale/newer/unordered records and
identical-hash duplicate order retention. Mixed pages must rollback every source,
staging/item write, job counter/checkpoint/target and completed watermark when one
row is ambiguous. F1 still proves exactly five physical identity writes by giving
only its five changed rows a valid newer order.

Carrier native panel/Drawer/live-closure tests check Backend-confirmed Next Run in
Vietnam time, null/invalid timestamps, row-local saved/draft matching, confirmed
PATCH/readback, Cancel and unrelated draft/tab retention. History icon/label tests
cover canonical SHIPMENT/CUSTOMER, legacy preview aliases and unknown fallback;
raw filter values and server pagination remain unchanged. Browser checks extend
the existing Carrier fixture rather than adding a launcher or production flag.

### Sync runtime reliability corrections

The genuine PostgreSQL Sync suite adds invalid/capability-filtered scheduler
admission,100/200 trigger-induced lock failures, bounded keyset continuation across
millisecond/UUID ties, no due-date writes, and concurrent lane uniqueness. Expired
RUNNING recovery tests attempts2→3, terminal4→5, trigger-induced atomic completion
rollback, stale-worker denial, exact completion scheduling and real executor resume
from page8 after committed page7. Technical record exhaustion stays FAILED with
honest issue metadata and no successful watermark; a new source version can later
resolve to genuine business NEEDS_REVIEW.

Actual API repository transactions prove shared-read overlap and mutation/disable/
delete writer barriers, ownership denial and unchanged metadata. Existing worker
read-lock/denied-write tests remain. Signed disposable role tests exercise API
staging SELECT/INSERT/UPDATE, DELETE42501, repeat provisioning of a legacy DELETE
ACL and worker retention deletion. Index catalog plus fresh/staged/repeated Prisma
deploy/drift preserve legacy and populated Sync rows across the additive index DDL.

Worker native tests use actual Prisma errors, closed Node/SQL codes, unknown/non-
Error/hostile-getter and secret-bearing code/message inputs. Actual compiled worker
processes cover configuration startup failure, database cycle failure, redaction
and graceful shutdown. No regex-only safe-code claim or fake PostgreSQL substitute.
M4 shared pool is DEFERRED, and the existing composed/decomposed Unicode source-key
regression remains unchanged because normalization m3 was withdrawn.

### Sync Job status/database contract gate

The existing sync-integration.test.cjs invokes its API-local fixture
`integration/fixtures/sync-status-contract.cjs` against the same migrated owned
UUID database. This preserves dependency direction: database has no API import,
and no shared active-lane policy is invented for tests. The helper is not an
ordinary independently discovered suite; its eight real PostgreSQL cases execute
in both existing targeted and Foundation workflows after genuine API/database/
shared build prerequisites. Missing infrastructure fails, never skips.

Assertions cover Prisma schema String/default, actual generated-client and native
INSERT defaults, validated CHECK membership, exact unique-index keys and predicate,
all active-status pair conflicts (23505 from uq_sync_jobs_active), invalid status
CHECK identity, terminal history, different types, named prepared ON CONFLICT,
actual repository return-existing and participant owner/connection/lease scoping.
Catalog membership accepts only PostgreSQL's normalized status-ANY-array shape,
compares sets instead of migration formatting and rejects additional clauses.
Transaction-rollback DDL mutations add/remove a valid code, bypass CHECK, alter
an active predicate or change default and must make the gate fail; originals are
rechecked after rollback. Test-only native pg resolves from its existing database
package owner; no new dependency or framework. Synthetic rows/actors and the
native client are cleaned in finally, then the enclosing suite drops its own DB.

### Public HTTPS pre-auth readiness diagnostics

The existing HTTPS browser harness enables Runtime events and records bounded
counts of script responses/HTTP failures, script/document load failures, known
certificate failures, runtime exceptions, context clearing, navigation/load events
and evaluation/protocol failures. A test-only native event/MutationObserver records
only password-visibility click/type-transition counts and a capped closed-category
sequence. It never reads input values or changes DOM/React state. Observation is
stopped before credentials are entered; authentication submits are not retried.
Failure diagnostics contain no raw CDP payloads, URLs, exception text, headers,
request bodies, cookies or tokens. Failed script loads are also classified into a closed reason set (ABORTED, BLOCKED, CERTIFICATE, CONNECTION_CLOSED, CONNECTION_RESET, EMPTY_RESPONSE, HTTP2_PROTOCOL_ERROR, TIMED_OUT, OTHER) with a canceled count, from Chromium's fixed net error codes only; see issue #44. Privacy/shape regressions are in
scripts/login-readiness-diagnostics.test.mjs. Counters diagnose a failed precondition;
they do not prove hydration, identify a cause by themselves or replace actual
Login/MFA/HTTPS security assertions. The real visibility transition remains the
readiness requirement with its existing deadline.

The Chromium DevTools launch gate and post-login browser conditions in scripts/public-https-browser.mjs poll for up to 20 s (200 × 100 ms), matching the launch gate in scripts/browser-login-smoke.mjs and scripts/pager-filter-browser-checks.mjs via the shared `waitForBrowserDevTools` helper in `scripts/browser-startup-diagnostics.mjs` (reusing `isProcessExited` and `browserStartupSummary`); login readiness (waitForInteractiveLogin) keeps its original 100 × 100 ms deadline. Empty, incomplete, or non-`1..65535` `DevToolsActivePort` files no longer break polling early; early Chromium exit fails immediately without waiting out the 20 s budget and captures bounded startup stderr hints (`BROWSER_STARTUP_DIAGNOSTIC`) while `/json` or `/json/list` discovery validates a `page` WebSocket target under a bounded abort timeout. CDP command timeouts are reported as REQUEST_TIMEOUT. Failure output adds `Error type` (AbortError, AssertionError, Error, RangeError, SyntaxError, TimeoutError, TypeError or OTHER) and `Step elapsed ms`; no message text is printed. A failure close to the 20 s budget indicates runner slowness; a short elapsed time indicates a functional failure. Deterministic 8-case regression coverage lives in `scripts/browser-startup-diagnostics.test.mjs`.

## Sync Phase A extension verification — NEXORA-042

Ordinary Sync tests include test/sync/capability.test.cjs: exact provider/type/version,
duplicate/unsupported/disabled registrations, empty common production declarations,
fetch dispatch, strategy/abort and safe provider-failure classification. Native
recursive discovery includes the new suite without adding filename lists.

The existing migrated integration/sync-integration.test.cjs also invokes
fixtures/sync-extension.cjs. Two synthetic capabilities use current SHIPMENT/CUSTOMER
vocabulary, MANUAL/AUTO admission and the unchanged scheduler/worker. Genuine
PostgreSQL checks FULL pages, INCREMENTAL cursor/watermark restart, neutral APPLIED
with no Customer linkage, non-APPLIED no-write, missing proposal, invalid outcome,
owner/processor version/source-scope isolation and actual exception/lease rollback.
An owned test-only transactional table supplies Domain write evidence; no production
business table/grant is added and processor sees no SQL/Prisma.

fixtures/sync-capabilities.cjs adapts prior direct provider/processor fixture injection
to explicit immutable registries. Legacy tests retain real repository transactions,
assertions and lock modes; any temporary repository is closed. All previous Sync
and Customer-link regressions remain. Fixtures are never production registrations.
Run the existing targeted and Foundation gates; local or historical tests alone do
not certify a production handler, changed head or skipped runtime gate.

Carrier CDP fixture navigation requires a fresh complete document at the exact
fixture URL, followed by font readiness and two layout frames before interactions
and geometry comparisons. The prior-document marker cannot satisfy readiness;
navigation errors fail closed. This synchronization does not relax geometry
assertions, tolerances, timeout budgets or production UI behavior.

## Pager and filter disclosure acceptance

Canonical Docker quality also compiles the isolated actual-component Pager/filter fixture
using the existing pinned Next webpack compiler. Foundation runs
`node scripts/pager-filter-browser-checks.mjs artifacts artifacts/pager-filter --acceptance` after
Docker quality; it reuses the generated Retail/Carrier screen fixtures and an
installed Chromium/Chrome (`CHROME_BIN` may select it). No browser npm package is
required. The pager-filter-browser-evidence artifact has14-day retention.

For local visual comparison, compile components, Retail and Carrier into separate
`components`, `retail`, `carrier` subdirectories of a scratch bundle root using
`scripts/build-retail-fixture.mjs` and the Pager/filter, Retail and Carrier fixture entries.
Run `node scripts/pager-filter-browser-checks.mjs <bundle-root> <baseline-output>` before
production edits, then rerun with candidate bundles and a third `<baseline-output>`
argument. Comparison checks actual geometry/styles/DOM at desktop/mobile sizes;
captures and manifests remain ignored/untracked, not committed evidence assets.
Baseline bundle hashes distinguish retained source bytes from a later re-render.

Acceptance covers all four page control groups and summaries, unknown/empty/single
states, page-size reset, history window policy, actual pointer/keyboard focus and
hover, both filters' field/default/error/duplicate/max behavior, focus restoration,
outside target focus, aria-controls absent while closed, a matching open trigger/dialog link with a stable id on reopen, and enabled/disabled environment options.
Isolated component/screens exercise real TSX/CSS but do not certify authenticated
full-stack runtime, API ownership or backend concurrency; existing Foundation
runtime/browser suites remain separate mandatory gates.

The Pager/filter harness Chromium launch gate polls200 ×100 ms (up to20 s),
matching browser-login-smoke.mjs and its cold-runner rationale; it stops early if
the child exits. A bounded startup stderr tail is drained and summarized only as
BROWSER_STARTUP_DIAGNOSTIC fixed hints/status via browserStartupSummary, never raw
stderr or a browser-output artifact. Collection stops after startup while the pipe
continues draining. All other browser assertions, viewports and tolerances remain
unchanged except the deliberate open-only aria-controls acceptance contract.

## Shipment core verification — NEXORA-050

Build @nexora/shared and @nexora/database, then compile API before native Domain tests:
node --test apps/api/test/shipment/\*.test.cjs. Genuine integration:
pnpm --filter @nexora/api test:integration includes shipment-integration.test.cjs,
which creates/migrates/drops only its own database, exercises actual SyncRepository
transactions/final fence and real authenticated Nest HTTP reads. Canonical Docker
provides /runtime-config/postgres_app_password; host-owned development clusters may
set API_TEST_RUNTIME_PASSWORD_FILE to a private synthetic password file.
Never use that fixture against a user/production cluster or rotate shared credentials.

node scripts/provision-cluster-smoke.mjs --suite=shipment-sql reuses the signed owned
cluster launcher, migrates all SQL, provisions real nexora_sync/nexora_app roles,
checks actual allowed operations/permission denials and repeat column provisioning.
It is included in the launcher's default suites, therefore canonical quality.
The forward Prisma migration harness also preserves existing Customer/Sync rows and
checks repeat/drift after Shipment migration. No reset of actual user volumes.
Run canonical sh scripts/quality-docker.sh plus contracts:generate/check, format,
lint/test:lint, docs/preflight and fresh hosted final-head gates. Test specifications
are not execution evidence; keep actual RED/GREEN/FAIL/CI provenance in task records.

The signed launcher also runs --suite=shipment-worker. This compiles the existing
packages and runs the same genuine integration suite with authenticated nexora_sync
for every engine operation. Its private synthetic password comes from the launcher;
cluster signature and URL must agree before worker role provisioning. Ordinary
integration uses no worker credential rotation. Native role probes and actual ORM/
SQL binding execution are separate evidence; both are required. Root creation uses
explicit provider columns because Prisma otherwise supplies created_at, which the
least-privilege worker deliberately cannot insert. Do not expand grants to mask it.

The Shipment worker suite mounts current API sources/integration/MFA helpers,
Shared sources/manifest and Database sources/compiler inputs read-only. Its
compiled outputs stay inside the owned test container. The tooling image supplies
the pinned installed dependencies (build it from the current lockfile); cached
application source is not accepted as current-HEAD evidence. Launcher regression
checks assert these mounts and normal ownership/cleanup behavior.

## Shipment list data verification — NEXORA-051

Build @nexora/shared, @nexora/database (including Prisma generation) and @nexora/api
before direct unit tests. Shipment Domain tests cover complete/absent/empty snapshots,
key identity, atomic validation and exact per-item value/currency rules. The schema
oracle checks exact validated vocabulary/constraint columns and definitions, rejects
real catalog mutations and invalid writes, and verifies child indexes/FKs/cascades.
The migration harness stages the previous 14 migrations with existing Shipment,
charges and history, applies migration 15, checks preservation, repeats deploy and
checks Prisma drift. Runtime smoke expects 15 completed migrations.

Signed disposable PostgreSQL shipment-sql and shipment-worker suites verify restricted
worker column grants and API SELECT-only authority, child reconciliation/no-op xmin,
price add/change/clear, rollback, real authenticated HTTP exact strings and summaries.
Separate real connections with explicit barriers and bounded pg_blocking_pids polling
verify both API/worker exclusion directions and parallel worker SHARE locks; no fixed
sleep is used. Instrumenting the real transaction verifies six list queries for one
or two rows and three for an empty page. These checks do not change the existing
actor transaction, Sync privileges or isolation level. Hosted Foundation remains the
canonical full integration/runtime gate.

### Retail loading and header acceptance — NEXORA-052 v2

Retail UI SSR and actual hook-scheduler tests cover five decorative loading rows,
visible-column order/count, mobile cards, hidden status/busy/stale semantics, retained
same-query rows, unavailable versus zero and scope-compatible count retention.
The existing Chromium harness additionally imports retail-loading-checks.mjs and
uses test-only held responses in retail-entry.tsx for deterministic initial/tab/back
geometry measurements at the same six approved viewports. It compares command deck,
tabs, toolbar, card, header and footer rectangles, tests reduced motion, sticky
header/body styles at scroll zero/nonzero, known count retention and actual badge
widths for em dash/0/1/10/100 and an unclipped larger count. Mobile card rectangles and structural heights are compared separately from genuine
product/meta text wrapping. Overall content height may change with actual result
count; top anchors and horizontal bounds stay fixed.
Existing keyboard/overflow and unchanged Column Picker assertions still run.
Browser assertions, captured screenshots, manual review and hosted CI remain
separate evidence; local native-socket denial is not browser acceptance.

Retail fixture compilation uses webpack resourcePath as TypeScript fileName to
distinguish .ts generic arrows from .tsx JSX and rejects error diagnostics. Nested
scripts/fixtures/retail/typescript-loader.test.mjs is discovered by the existing
root `scripts/**/*.test.mjs` glob and pnpm test; it covers callable generic arrows,
JSX emission and filename-bearing syntax diagnostics. Retail UI tests additionally
cover bare missing values and same-query failed reload versus denied-read notices.

## Shipment child batching and capacity — NEXORA-053

Shipment domain tests cover exact incoming50-charge/500-item/4-milestone bounds,
one-over rejection and legacy persisted line numbers above incoming limits.
The test-only integration/fixtures/shipment-child-batch.cjs is reused by genuine
Shipment and Sync PostgreSQL suites, including Sync Targeted and Foundation.
It forwards actual binding writes to PostgreSQL while counting upsert/delete calls
per child table, compares IDs and xmin for unchanged/one-middle-row updates,
checks nullable parallel-array fields, empty/absent semantics and mixed valid/
oversized page outcomes. Existing forced SQL/final-fence rollback tests still run.

The separately named “full page at child limits applies within half of the
transaction timeout” subtest owns an independent synthetic owner/connection/source
namespace and applies100 shipments at exact50/500/4 bounds through real
SyncRepository.apply. Only apply() is timed; staging, snapshots and final evidence
queries are outside the timer. It logs one SHIPMENT_CHILD_BATCH_TIMING JSON line
with first/changed/identical milliseconds, row limits, child write counts,
PostgreSQL version and machine CPU/platform. First creation must be≤7500ms of the
unchanged15000ms transaction timeout. Identical payloads create no job items or
physical child writes; a changed root with identical children separately forces
the conditional upsert path and proves unchanged IDs/xmin. This synthetic capacity
test never enables provider capabilities. Retain failed measurements and machine
provenance; do not increase timeouts or weaken the acceptance bound.

## Uniship customer-portal contract fixtures — NEXORA-054

apps/api/test/fixtures/uniship contains owner-redacted DevTools captures from
2026-11-15, not live test calls. transition-page.json and china-stores.json are
byte-preserved owner uploads; README records endpoints, capture time, redactions,
warehouse-field minimization and SHA-256. Captured numbers stay JSON numbers with
raw0.0 spellings; nulls, key order, envelopes and warehouse-name whitespace remain.
A local formatter override preserves four-space indentation only for those two
captured files. transition-statuses.json is explicitly synthetic, derived for
1/2/3/4/5/13(OldStatus4)/0/99 with separately derived summary metadata.

`node --test apps/api/test/uniship-fixtures.test.cjs` joins existing native
`test/**/*.test.cjs` discovery and pnpm test. It recursively checks every fixture
file (including README/configuration) for credential/analytics/old-account markers,
phone-shaped digits and exact private contact keys; no raw offending value is
printed on failure. It checks source byte hashes and derived-case field/type
preservation. UNISHIP_FIXTURE_DIRECTORY can select an isolated temporary copy for
negative verification: append the documented test auth marker there, require a
nonzero exit, then delete the copy and rerun clean fixtures. Original captures
never change for this negative test. Tokens/cookies, owner personal endpoints,
provider credentials and live network access are excluded.

[Portal API contract](../integrations/uniship-portal-api.md) owns confirmed/assumed/
unknown mappings. ADR007 records the owner authorization amendment; the production
external-request hard-close remains intact. NEXORA-058 adds conditional shared runtime composition; the default Shipment registry remains empty.
Fixture PASS does not certify live API conformance or open an activation gate.

NEXORA-054 review correction strengthens that same scanner with explicit
credential-property names after case and underscore/hyphen/whitespace normalization.
Access/refresh tokens, password/client secret/API key, authorization/cookie and
common session/authentication secret keys are forbidden even when null or empty;
no captured fixture requires an exception. Preserved FakeCustomerName/Address/Phone
wire fields accept null only. Exact contact keys remain forbidden. These are
JSON-property-aware rules, not blanket README word bans or a replacement for the
unchanged raw marker checks. Ordinary tokenCount, passwordPolicy, pagination-token
and status metadata do not match the explicit credential names.

Regression cases A–E use generated temporary nested JSON trees, never captured
JSON mutation: access token; cookie/auth headers; nested refresh token; grouped and
isolated personal fields; allowed null-only fields. Further cases cover key casing/
separators, null/empty credential values, nested arrays/decoded keys and legacy
markers. Rejected-data diagnostics contain only a relative fixture path, category
and canonical known field identifier; tests verify injected values are absent.
Temporary trees are removed through native test cleanup even after a failure.
The fixture README distinguishes authorized unchanged public record metadata from
redacted personal values; the scanner does not anonymize IDs or timestamps.

The explicit auth_header_value credential alias is covered by a test-first
regression for populated/null/empty values, case/separator spellings and nested/
decoded JSON keys. Existing tokenCount, nextPageToken, passwordPolicy,
authorizationStatus and sessionStatus positive cases remain. The scanner does not
claim general secret/PII detection: unknown aliases, opaque encodings and embedded
JSON strings still require manual provenance/redaction review. No raw source JSON
is rewritten. Claim lifecycle captures and future adapter verification are separate
from these offline fixture hygiene assertions.

## Shipment service foundation verification — NEXORA-055

Domain service tests cover strict complete snapshots, unknown versus false,
immutability, IDs and fee independence. Real PostgreSQL shipment-schema checks
validated vocabulary (including rollback-only catalog mutations), nullability,
uniqueness, FK/cascade and indexes. The migration harness upgrades existing
root/charge/milestone/item rows without backfill and checks repeat/drift. Signed
disposable-cluster shipment-sql originally tested exact Worker column grants and
API read-only permissions. See [Shipment Customer assignment verification](#shipment-customer-assignment-verification--nexora-076)
for the current role and HTTP coverage.
No shared/user volumes are reset. Service failures and stale leases must roll back
all children/root rather than become REJECTED_SOURCE.

Child batch acceptance includes 100 shipments × 50 charges / 500 items / 4 milestones
and 4 services. First apply remains <=7500 ms with unchanged 15000 ms transaction
and LIMIT100; unchanged rows retain IDs/xmin. Read tests require four page-scoped
child queries, zero on empty pages, inside the actor lock. OpenAPI/SDK tests and
Retail guards verify tri-state facts and independent legacy fee flags. Canonical
Docker quality and exact-head hosted gates remain required; native PostgreSQL
results are recorded separately and never presented as Docker acceptance.

### Service fee read projection regressions — NEXORA-069 v2

`apps/api/test/shipment/read.test.cjs`, `services-read.test.cjs`, and `contracts.test.cjs`
verify the additive `insurance`, `counting`, `woodPacking`, and `bubbleWrap` amount summaries
on `ShipmentChargeSummary` / `ShipmentChargeSummaryDto` (`NONE` null/null, explicit `"0.00"`
`SINGLE`, nonzero `SINGLE`, `MULTIPLE` null/null without summing, list/detail parity, zero N+1
using the existing `7` list / `6` detail query counts and empty-page zero child queries, owner/visibility
guards, preserved legacy `has*` booleans, independent `serviceSummary` `true`/`false`/`null` states,
and regenerated `openapi.json`/`@nexora/sdk`). Synthetic test-only fixture `apps/web/test/fixtures/retail-packages.ts`
populates the four required properties consistently with its synthetic `charges` lines without
modifying Web application source or UI.

### Detail service response contract regressions — NEXORA-055

`node --test apps/web/test/retail-service-response.test.mjs` executes actual
readShipment/readShipmentPage against complete synthetic Shipment DTO fixtures.
Coverage includes all four service/summary correspondences, true/false/null and
missing-row contradictions, fee independence, matching mixed/empty facts, UUID
format/uppercase/no-trimming, every canonical subset, duplicates/unknown codes and
unordered full/partial collections. API common-validation.test.cjs retains the
existing UUID predicate contract through its compatible common facade. The Shared
implementation is browser-safe and has no API/framework dependency. Existing
Retail tests/fixture build/CDP and real API/Sync PostgreSQL gates remain required;
parser tests are not server transaction or runtime acceptance evidence.

## Default Sync schedules and global control — NEXORA-056

carrier-default-sync.test.cjs validates deeply immutable provider defaults, frozen
empty fallback for unknown/empty/invalid and `constructor`/`toString`/`__proto__` keys,
no CUSTOMER default and unique types. Carrier lifecycle's genuine migrated PostgreSQL/
local mock HTTP suite verifies one default, exact SQL created_at+60minute equality,
NULL history/no job, scoped GET availability, duplicate/reconnect independence and
cascade. Separate config-insert and late success-audit triggers prove atomic
rollback and the existing safe503 error envelope. No live Uniship request is used.

Sync policy/capability unit tests require only global SYNC_ENABLED plus exact static
registration. The real Sync PostgreSQL suite covers future/due/overdue schedules,
global/registry rejection, concurrent single-lane admission, manual with a disabled
schedule and older unsupported jobs excluded before claim. Existing source, lease,
retry/fence/concurrency and Shipment capacity suites remain mandatory.

For supported host-driven integration tooling, API_TEST_RUNTIME_PASSWORD_FILE may
point to a task-owned0600 synthetic runtime password file for Carrier lifecycle,
Carrier foundation, Customer, MFA and Shipment integration tests and the Shipment
worker test launcher; otherwise the canonical Docker
/runtime-config/postgres_app_password mount is unchanged. These are test-only
fixture paths, never new runtime flags or production credentials. Use only an
isolated owned PostgreSQL cluster; canonical Docker quality and final-head hosted
runtime/HTTPS/persistence/development evidence remain required.

### Sync SQL readability regression — NEXORA-056

The existing migrated PostgreSQL Sync suite explicitly checks due/future QUEUED
and WAITING jobs, live/expired RUNNING leases, two concurrent worker claims and
SKIP LOCKED selection while another transaction holds the oldest row. Fixtures
use actual repository transactions and row-lock barriers, not mocked SQL. Existing
retry exhaustion, authorization/capability rejection, scheduler keyset/bounded
failures, active-lane uniqueness and completion-based timing remain mandatory.
Whitespace-only SQL refactors retain predicates, parameter order, clock_timestamp
calls and partial-index conflict inference; they do not authorize new capabilities.

### Public HTTPS login request lifecycle diagnostics

The disposable HTTPS browser harness records at most four requests per fixed
same-origin endpoint (LOGIN, OPERATOR_CREATE, OPERATOR_SETUP_LINK; twelve total)
using existing CDP events: dispatch, response headers/
status, protocol, loopback/fixture-port match, validated API request ID, loading
failure/cancellation/block reason and finish. Network errors and block reasons
use closed allowlists; unknown strings become OTHER. Opaque CDP IDs, raw URLs
with query/fragment, request/response bodies, cookies and arbitrary headers are
never emitted or retained in diagnostic summaries. Browser product and proxy-environment presence (not values) help
compare execution environments. Summaries appear on success and failure; they do
not retry authentication, alter deadlines, or replace any acceptance assertion.

`originHeaderMatches` reports only the Origin available in the observed CDP event:
`true` means an observed string matched the expected origin exactly; `false` means
an observed string mismatched; `null` means no usable string Origin was available.
Header names are case-insensitive, but observed values are never normalized or
emitted. `null` is not evidence that the browser omitted the actual HTTP Origin
header. This observation does not replace API Origin enforcement or establish the
cause of historical intermittent HTTPS/MFA failures. Resume causal investigation
only on a genuine recurrence captured by bounded diagnostics, or a separately
planned targeted reproducer with a concrete hypothesis and observable discriminant.

The existing private Public HTTPS Compose overlay mounts a temporary copy of the
Nginx template with conditional fixed LOGIN/operator POST access metadata
(status/upstream status, timing, protocol/TLS and generated ingress request ID).
Production template/access logging is unchanged. Existing API request IDs can be
matched to safe browser response IDs; ingress timing/status distinguishes arrival
and upstream forwarding when those observations exist. Container health, absence
of an access log, a UI network-error label or a previous green HEAD alone does not
establish the failing layer or a transient root cause. Capture actual per-request
lifecycle evidence before selecting a functional fix. No raw auth/network dump or
general TLS/proxy bypass is introduced; strict CA/name and disposable leaf-SPKI
assertions and the original login/MFA/Origin/cookie checks remain mandatory.

If hydration fails before LOGIN dispatch, the same disposable diagnostic also
retains up to four failed same-origin Next static-script transport summaries
(from at most sixteen privately tracked requests). These contain only failure UTC/elapsed
time and fixed network/CORS/block categories, never script URLs or payloads.
An earlier HTTP login redirect probe is not evidence of browser HTTPS login
arrival; distinguish its HTTP/308 ingress row from the browser request lifecycle.

### Public HTTPS environment actor investigation (NEXORA-059 Phase1)

The disposable harness uses the reviewed PR56 operator/transport diagnostic
extensions without depending on Uniship changes. LOGIN, OPERATOR_CREATE and
OPERATOR_SETUP_LINK outcomes distinguish response/JSON/shape errors from
headerless browser transport failures. One strict Node readiness GET on failure
is observation only; it does not establish health at an earlier failing instant.

During the whole step8 fixture, read-only `ip monitor` and `docker events` run as
owned, deadline-bounded child processes and stop on cleanup/signals. Network events
retain only LINK/ADDR/ROUTE, UTC/elapsed time and interfaceGroup from
lo/eth/docker0/bridge/veth/other. Docker events retain Type, closed Action,
allowlisted Compose service (otherwise other) and UTC only. No raw addresses,
MACs, complete interface names, container IDs, arbitrary labels, route contents,
headers, bodies, credentials or environment values are recorded. The private
network and Docker rolling buffers each retain at most200 events; dropped counts
and unavailable observers are explicit. Browser-local correlation retains32 events.

Failure emits `PUBLIC_HTTPS_ENVIRONMENT_DIAGNOSTIC` with the failed auth-request
interval plus/minus5s, falling back to failed Script time or an explicitly labeled
failure timestamp. A diagnostic-only wait collects the remaining future window
after the original check already failed; it changes no assertion or readiness
deadline and never retries authentication or mutations. Correlation identifies
candidate actors, not causality by itself. Script reasons additionally distinguish
NETWORK_CHANGED and INTERNET_DISCONNECTED. Each request start resets smoke status
to NOT_OBSERVED so a headerless failure cannot inherit a previous201 response.

Optional `.github/workflows/https-stress.yml` runs only on workflow_dispatch or a
labeled/synchronized PR carrying `https-stress`. Its15 matrix jobs use independent
ubuntu24.04 runners, build release prerequisites and execute only Foundation step8;
there is no required-check addition or automatic rerun. Build/setup failures are
not successful browser trials. Apply the label after opening a draft PR; remove it
when the experiment finishes to prevent accidental synchronize runs. Fixture
command ordering, production Compose/Nginx, TLS/name/SPKI, Origin, MFA, cookies and
all existing HTTP assertions remain unchanged in Phase1.

Each trial uploads only projected environment/failure JSON, closed failure-status
lines, source/merge SHA, trial number and exit status under public-https-trial-N
for7days. Raw work directories, certificates, fixture/session JSON and server logs
must never be uploaded. A successful trial is coverage evidence, not a causal fix.
After15 outcomes, report each failure's interface group and co-occurring Docker
service/actions; stop for owner review before Phase2. Issue44 remains open until
script failures are causally explained and an approved correction is verified.

### Phase1 comparison experiments — NEXORA-059 v2

The optional HTTPS workflow uses one closed selector. Dispatch input mode selects
step8-only (15 independent jobs) or runtime-then-https (10 independent jobs). For
pull requests, https-stress arms execution; adding https-stress-runtime selects
only the runtime variant. The runtime label alone schedules no trial. Remove
trigger labels before pushing and after completion; add the mode label before
arming to avoid an unintended HTTPS-only batch. No failed trial is rerun/replaced.

Each runtime variant job builds the existing release prerequisites, executes
`sh scripts/runtime-smoke.sh` then `sh scripts/public-https-smoke.sh` without an
intermediate repair/sleep/cleanup. Existing commands and internal deadlines remain
unchanged. Runtime failure makes HTTPS NOT RUN; it is not browser PASS. Separate
build/runtime/HTTPS exit files and source/checkout/mode/trial metadata accompany
only projected HTTPS diagnostics. Artifact names include mode/trial, retention7days.
No raw runtime logs, certificates or credential/session fixtures are uploaded.

E0 inventories a fixed30day UTC Foundation window, paginating all runs and attempts
without triggering CI. Keep unique-run and attempt totals separate. Step8 rates
use attempts actually reaching the named Public HTTPS step, excluding skipped/
not-reached outcomes; unavailable metadata stays unknown. Preserve earlier failed
attempts even if a later rerun passed. Group main/PR56/other/unknown using verified
metadata and retain exact run/attempt/source/checkout/UTC/log references.

E1 uses a temporary PR56-plus-harness merge, never merged into PR57/main; if
dispatch is unavailable use a temporary draft PR, then unlabel/close it. E2 runs
on the PR57 harness checkpoint. They share the same harness version. Final compact
Markdown under docs/tasks/evidence/NEXORA-059 contains all trial outcomes,
observer status/dropped/coverage and permitted verbatim environment failure lines.
Whole-step rolling buffers after cleanup are not complete failure-window evidence.
Branch association/correlation is not causal proof; Phase2 requires owner review.

The collector emits endpoint labels rather than URLs or operator IDs. Operator
creation and UUID-scoped setup-link POSTs share existing closed transport categories;
GETs to those admin paths are not traced. Operator response observation retains only
response/status, JSON-parse and string-field presence/origin-match booleans (at most4),
never user IDs, setup URLs, fragments, tokens or payloads. It returns the same data or
exception to the original201/200/setup-token assertions, without retrying mutations.

Around real Chromium execution, a read-only Linux `ip monitor` observer records only
LINK/ADDR/ROUTE counts (capped10000) and at most32 observation timestamps, with a bounded
private input buffer. It receives no fixture secrets in its environment and discards
all raw interface/address/route/stderr output. Unsupported/startup/early-exit states
report UNAVAILABLE; finally uses existing bounded child teardown. Cleanup status is
reported separately. Request/event interval overlap is co-occurrence only: no interface
identity is retained, dropped/capped events limit conclusions, and an unrelated Docker
interface event does not establish causation.

After a browser failure, one non-mutating Node HTTPS GET /api/health/ready uses the
existing strict CA/hostname-verifying request helper with a3s diagnostic-only deadline.
Only attempted/succeeded/status/elapsed/safe-category are emitted; no body, cookies or
credentials. It neither retries authentication nor replaces the original failure, even
if the probe or logger fails. Original assertion diagnostics are emitted first, and
request/network snapshots freeze before probe I/O; existing authentication/readiness/
CDP default deadlines are unchanged. Operator shape snapshots have a separate1s
observation deadline. The temporary ingress map logs LOGIN/OPERATOR_CREATE/UUID setup
labels with status/upstream timing/protocol/TLS/request ID only; production Nginx remains
byte-identical with access_log off. No raw URI, arbitrary header or response payload
is logged. Unit/fault coverage is `node --test scripts/public-https-diagnostics.test.mjs`
plus existing login-readiness and smoke-check suites; real canonical HTTPS remains a
separate required gate. Node200 with Chrome error/499 directs investigation toward
browser/host transport, not an automatic diagnosis. A green run alone is not repair.

### Fixture-backed Uniship Shipment adapter — NEXORA-057

After frozen install, build emitted-JS dependencies with
`npx --yes pnpm@10.34.6 --filter @nexora/api... build`. Run
`node --test apps/api/test/uniship/*.test.cjs` plus existing Carrier/Shipment/Sync
units. New tests preserve both captured JSON SHA-256 values, exercise exact numeric
lexemes/ID, known/unknown/claim mappings, incomplete collection omission, namespace
separation, FULL pages/envelopes/duplicates, mock GET/token/URL/live/redirect/byte/
abort/status contracts and bounded safe warning codes. Test-derived100-row metadata
is never presented as an owner capture; actual captured rowsPerPage remains15.

`apps/api/integration/uniship-shipment-integration.test.cjs` uses an owned UUID
PostgreSQL database and loopback HTTP fixture with actual encrypted Carrier vault,
lifecycle/audit and Sync→Shipment transactions. It verifies immutable previous-stage
projection, synthetic claim/history, identity/hash/source versions, repeat/changed
payload, complete true/false/empty children versus omitted collections and stable
IDs/xmin, malformed sibling rejection/page no-progress,101-record retry, SQL rollback,
owner/account scope, generation/cancel/lease/processor fences and real audited token
recovery invalidating old job versions. No external provider calls or user-volume
reset. Existing Shipment/Sync/capacity/fencing/Carrier suites remain mandatory.

Canonical Docker quality discovers this new integration test through the existing
integration glob. Host genuine PostgreSQL can use the existing
API_TEST_RUNTIME_PASSWORD_FILE fallback; a signed owned-cluster token additionally
allows restricted nexora_sync provisioning under the existing fixture pattern.
Native PostgreSQL and hosted Docker outcomes are recorded separately. No assertion
or acceptance gate is skipped; an unavailable local Docker run is NOT RUN.
Fixture/mock PASS never verifies live Uniship semantics or production activation.
Host integration that initializes the actual Nest AppModule also requires a canonical
absolute, writable, task-owned STORAGE_ROOT. Validate loadConfig/loadSyncConfig and
storage readiness before executing tests; the database URL alone is insufficient.
Use disposable synthetic storage and ownership-checked cleanup, never user storage.

Sync Targeted also runs the existing Sync suites and two separately named Uniship
steps sequentially after its shared API build:
`node --test apps/api/test/uniship/normalizer.test.cjs apps/api/test/uniship/provider.test.cjs`
and, from apps/api,
`node --test integration/uniship-shipment-integration.test.cjs`.
Its narrow pull-request filters include Uniship source/tests/helper/captured fixtures,
Shipment Sync processor/session/binding/domain and shared Shipment vocabulary; unrelated
UI-only changes do not trigger this workflow. Existing Sync commands remain unchanged.

The targeted Uniship integration step uses only its disposable PostgreSQL17.11 service.
A runner-owned mktemp directory below RUNNER_TEMP holds an exclusively created mode0600
API_TEST_RUNTIME_PASSWORD_FILE containing32 cryptographically random bytes encoded as
64 lowercase hexadecimal characters. The value is never printed or uploaded. EXIT
cleanup removes the file/directory on success or failure; handled termination signals
also exit through cleanup. A run/attempt-scoped database marker and matching
DISPOSABLE_CLUSTER_ADMIN_URL/TOKEN reuse the existing owned-cluster protocol, enabling
actual restricted nexora_sync checks alongside nexora_app Carrier vault provisioning.
The suite creates, migrates and drops its own UUID-named database; workflow service
teardown removes remaining test-only cluster roles. No production/shared cluster,
Compose credential or repository secret is used. The existing15-minute job timeout,
pinned build, permissions and public-toolchain artifact retention are unchanged.

Uniship provider.test.cjs also verifies the pure canonical uniship-routes module:
the complete four endpoint values match independent literals; the runtime GET
guard accepts only Shipment/warehouse reads and rejects authentication, verification,
unknown/malformed/absolute paths and non-string values. A fetch spy confirms GET
rejects POST authentication paths before any HTTP request. Existing mock-server
expectations retain independent literal URLs/methods/payloads, avoiding circular
constant-based expectations. Auth and read route types are separately derived from
the same constants; private POST accepts only auth routes. Sync Targeted includes
an exact path filter for carrier/infrastructure/uniship/uniship-routes.ts, so a
route-only change runs existing Sync/Uniship unit and genuine PostgreSQL coverage.
The external endpoint/method contract and all transport/live security gates are unchanged.

### Full Foundation E3 and retained HTTPS diagnostics — NEXORA-059 v3

Foundation now sets PUBLIC_HTTPS_DIAGNOSTICS_DIR=artifacts/public-https for every
job. The new pinned upload immediately after Pager preservation uploads
public-https-diagnostics on ordinary failure, ignoring absence if HTTPS never
started; retention7days. Ordinary success uploads no HTTPS artifact. The six
existing artifact names/retention stay unchanged for ordinary push/PR runs.

workflow_call accepts optional artifact_suffix (empty default). Optional stress
mode foundation or PR label https-stress-full selects15 independent full reusable
Foundation calls with fail-fast false; each supplies -e3-N. All seven artifact
names receive that suffix to prevent collisions within one workflow run. E1/E2
selection and commands remain; full mode excludes those jobs even if legacy
labels are present. No required checks are added. Remove trigger labels before
pushes and after the batch; do not rerun/replace trials or add a second batch.

Before constructing the HTTPS fixture, a read-only bounded docker ps diagnostic
writes preexisting-containers.json when the diagnostics directory is set. At
most100 rows retain exactly com.docker.compose.project,
com.docker.compose.service, State and Status. Known nexora-ci/nexora-smoke-PID/
nexora-https-PID project names, repository service labels and Docker lifecycle/
human-status grammar are retained; other values become other and absent labels
are null. No IDs, full container names, ports, image digests, mounts, network
identities, arbitrary labels or environment values are stored. Failed command/
parsing emits status UNAVAILABLE without failing the smoke check. Raw command
output stays private in memory; the3second diagnostic command bound changes no
existing test timeout.

Retained environment/failure JSON uses existing closed projections and observer
caps; an artifact is not proof of sufficient event coverage. Copy named failure
lines verbatim into compact per-trial Markdown, summarize preexisting project/
service/state for PASS and failure, and record missing/unavailable artifacts.
Do not assume a nexora-ci stack exists merely from a global environment variable;
actual runtime scripts may select their own owned project. E2 is invalid due to
missing Foundation4 fixture prerequisites; its separate BROWSER_LAUNCH observation
remains unexplained and is not investigated by E3. E3 makes no causal correction
and never changes existing Foundation commands/order/permissions/timeouts.

### Network settle intervention — NEXORA-059 v4

Owner authorizes an intervention experiment, not a proven IPv6/DAD attribution.
After the initial public ingress up/wait, public-https-smoke runs the settle CLI
before any Chromium launch. It reuses the existing whole-step observer snapshot:
5 continuous seconds without ADDR/ROUTE on any interface group,30seconds maximum.
New activity resets quiet time. Timeout fails with
PUBLIC_HTTPS_NETWORK_SETTLE_TIMEOUT and group counts/waited time. UNAVAILABLE
(including missing/stale snapshot or unsupported/missing ip) records fallback and
waits5seconds; it cannot exceed the overall30second deadline. No request retry,
existing auth timeout/assertion, runner sysctl or production Compose change.
Later fixture starts/restarts precede Node HTTPS probes, not Chromium, so no
additional browser gate is added there.

settle.json records Docker ingress start timestamp (null if not retained), gate
start/end/status, actual wait, fallback flag and ADDR/ROUTE counts by closed group.
Counters are cumulative in the reused observer, independent of rolling eviction.
browser-start-window.json records the first10seconds from Chromium launch:
up to64projected ADDR/ROUTE events and first200requests with closed resource type,
start/end and ok/closed Chrome error/pending outcome. Dropped counts, capture-enable
time, actual captured-through time, complete flag and observer status/reason are
explicit. CDP connection happens after process launch: pre-CDP requests are not
observed; pending at window end means incomplete, not successful. No URLs, raw
request IDs, headers, cookie/body/token/IP/MAC or raw interface names retained.
When diagnostics are enabled, keep the already-launched browser/observer alive
through window end (at most10s from launch) after acceptance checks finish;
this is diagnostic capture, not a request retry or assertion deadline extension.
Files are written on PASS and FAIL in PUBLIC_HTTPS_DIAGNOSTICS_DIR. Existing
Foundation HTTPS artifact upload retains these on ordinary failure and every E3
call with nonempty suffix;7day retention unchanged.

Run exactly15full Foundation E3 calls for this intervention. Report each gate
wait/counts and10s window events/ERR_NETWORK_CHANGED. Owner criterion is0step8
failures plus no postgate ADDR/ROUTE in complete observed windows; missing,
UNAVAILABLE, capped or incomplete coverage cannot establish absence. Historical
trial3 CHECK_FAILED without failed transport may represent a separate mechanism.
Do not rerun failures/add more trials. Evidence and issue44 closure recommendation
require actual hosted results, not a predeclared causal conclusion.

## NEXORA-060 mapping regression

New owner-discussion fixture lives under apps/api/test/fixtures/uniship/mapping-v2/;
its README distinguishes owner-supplied facts from synthetic envelope. It is not a
new live capture. Historical captured fixtures/digests remain untouched.

Run Shipment partial-mapping and Uniship mapping-v2 unit tests after the API build;
run Retail tests with node --test apps/web/test/retail-\*.test.mjs. Real PostgreSQL
checks use packages/database/test/shipment-sql.mjs and test/migration.mjs under the
existing signed disposable-cluster protocol. API shipment-integration and
uniship-shipment-integration suites cover migrated persistence, stable children,
rollback, isolation and processor-version compatibility. Never point these tests
at a live database or reset shared user volumes. Record executed quality/CI evidence
separately from fixture acceptance and NEXORA-058 production enablement.

## NEXORA-060 shared numeric regression

`pnpm --filter @nexora/shared test` runs test discovery and the built numeric subpath
suite. Turbo test depends on build, so root `pnpm test` discovers this suite too.
The static parity fixture records outputs from baseline f48c80b before extraction;
it covers count bounds/exponents/negative zero, strict integer text/safe range,
lexical decimal acceptance and exact precision/scale/padding. API Domain and Retail
response regression tests consume the same vectors against real consumers.

The genuine PostgreSQL mapping integration uses one repository/default processor1:
minimal observation sourceVersion1, richer observation2, identical repeat2. It asserts
stable identity/code/Nexora fields/child rows/history and absent historical facts.
Generic processor-upgrade, stale/mismatch/final-fence tests remain independent.
Run the full `pnpm test:integration` against an explicitly owned disposable cluster;
never reset user data or substitute mocks for PostgreSQL evidence.

## FULL scan observation verification — NEXORA-061

After API/database/shared build, ordinary discovery includes
`apps/api/test/sync/full-scan-observation.test.cjs` and genuine
`apps/api/integration/sync-observation-integration.test.cjs`. The latter owns a
migrated UUID database; functional tests cover100/205/101/0 scans, new/unchanged/
rejected/SoftDeleted identities, duplicate and total drift, gap/count/scope/terminal
checks, rollback injections, lease/replay/takeover/concurrent page, lifecycle fences,
retention-off old active pages, terminal/cascade/idempotent/racing cleanup and legacy
provider500-record compatibility. Existing Uniship duplicate-page success assertions
remain and additionally assert UNTRUSTED metadata with no extra Shipment.

New physical schema tests bind PK/FK/CHECK catalog columns, validated exact code
sets, rollback DDL mutation sensitivity, actual valid/invalid writes, array constraints
and a single PK index. Real nexora_sync/nexora_app credentials verify permitted
SELECT/INSERT/DELETE, denied UPDATE/TRUNCATE/DDL and API table access, including repeat
provisioning after obsolete ACLs. Role mutation requires the existing signed owned
cluster protocol. Unsigned ordinary context reports restricted-role verification
NOT RUN; the signed targeted/approved shipment-worker contexts execute it explicitly.
Never treat unsigned privileged functional execution as restricted-role proof.

Sync Targeted retains previous steps and runs the observation integration together
with Uniship integration under its existing private password/signature fixture;
its relevant path filters include new test/fixtures and provisioning inputs.
The approved signed `shipment-worker` launcher suite also executes observation
integration after Shipment integration; no native role script is invoked outside
the launcher. Fresh/staged/repeat/drift checks live in the existing migration suite,
including exact060 rows preserved and historical scan columns NULL. Runtime smoke
expects18 real migrations and still requires stored_files=0.

The genuine observation integration emits compact SYNC_OBSERVATION_BENCHMARK lines
for1k/10k/100k identities(10/100/1000 pages): actual two-statement observation helper
latency, aggregate validation, EXPLAIN resolver and job read, logical/physical bytes and bounded
cleanup. This is SQL microbenchmarking, not provider latency/end-to-end throughput
or snapshot-isolation evidence. No speculative index or latency threshold is added.
Store only curated provenance/results, not raw SQL/logs/URLs/credentials.

Run targeted Sync/Uniship tests, API integration, database test:migrations,
contracts:check, docs:check/preflight:check and quality; canonical
`sh scripts/quality-docker.sh` also exercises approved launcher suites and runtime
smokes in Foundation. Use only owned disposable infrastructure. Missing local tooling/
capacity is NOT RUN with a reason, never a substitute PASS; hosted results must bind
exact source HEAD, actual merge checkout, run/job/attempt and executed steps.

### Query-bound scope and resolver plans —061 review v3

Scope unit regressions keep an independent literal wire-contract assertion, mutate
filter value/condition/additional clause, q/ecommerce/endpoint/pageSize/scheme/strategy,
prove page invariance and defensive freezing, and retain Unicode byte-bound tests.
Genuine PostgreSQL changes query semantics after a committed first page: the next
page must fail SOURCE_INVALID without changing identities, seen-pages, staging or
checkpoint, then the originally admitted contract can resume under the same fence.

The benchmark shares the exact parameterized production resolver SQL expression
with recordScanPage and executes EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) through the
worker role. Each1k/10k/100k target has100 inputs/page; an extra100k case includes
30k identical-key noise split across other owner/account/scheme scopes. It records
global population and existing index columns, analyzes both tables, warms up5 and
samples30 rollback transactions. Curated output includes server execution/planning,
node estimates/actuals/loops, index use, hits/reads/filter removals, helper and driver
p50/p95, and transaction-minus-helper overhead. Server EXPLAIN is an instrumented
sample, not driver latency; warm-cache synthetic timings are not a production SLA.
No raw predicates/URLs/credentials are exported and no timing threshold weakens CI.
Keep previous measurements as historical; new evidence states HEAD/method/environment.

## Uniship admission and execution regression — NEXORA-070

`apps/api/test/uniship-runtime-config.test.cjs` directly exercises the existing
runtime policy with synthetic transaction results. Disabled/future scheduling facts
block AUTO admission but do not cancel already admitted execution; mode and scope
are still rechecked at execution. This unit test makes no provider calls and does
not replace signed lease/integration coverage or actual automatic-sync acceptance.

## FULL missing reconciliation verification — NEXORA-062

Ordinary policy tests are `apps/api/test/shipment/reconciliation.test.cjs` and runtime
configuration parsing tests are `apps/api/test/uniship-runtime-config.test.cjs`. For
`NEXORA-069` (2026-11-29), `reconciliation.test.cjs` additionally exercises the synthetic
test fixture `{ maxNewlyMissing: 20, maxMissingRatioBps: 500, maxObservedDropRatioBps: 1000 }`
across all seven required boundary scenarios (`400->400/399/380/379/200`, `observed=0`
`ZERO_RESULT_ANOMALY`, and `2->1` small-account protection), independent single-guard
isolation (each guard breached individually while the other two pass, exact equality vs
smallest +1 overshoot, and `currentlyVisible` vs `baseline.observed` denominators), and
zero partial visibility counts on `SKIPPED`; `uniship-runtime-config.test.cjs` confirms
parsing/freezing that exact JSON while blank remains `undefined`. These remain technical
unit assertions on policy/config logic and do not certify live provider snapshot semantics,
Stage 3 warehouse milestones, or live Stage 4 activation. Genuine
observation integration reuses its owned migrated DB, exact source identities,
fenced repos and approved signed roles, loading sync-observation-reconciliation
fixtures. Existing discovery/Sync Targeted/signed shipment-worker paths include them;
no native privileged suite is called outside the approved launcher protocol.

Tests cover bootstrap/legacy admission, missing/unchanged/rejected restore, repeated
scope narrow/wide skips, configuration/zero/mass/overflow gates, source/reconnect
isolation, children/local ownership preservation, failures at summary/terminal/
cleanup/lease, concurrent finalizers/takeover and terminal cleanup. Physical validated
CHECKs bind conkey and exact vocabulary with mutation sensitivity/native writes.
Actual worker/API passwords prove narrow column writes and repeat provisioning
removes obsolete broad ACLs. Unsigned contexts do not certify restricted roles.
Shipment HTTP tests exercise list/search/stats/paging/detail/history hiding/restoring;
Retail hook regressions exercise sibling404 races/session fencing and actual refresh.
Retail page-effect regressions cover current successful totalPages recovery5→4/1/empty
and reject valid-page/loading/error/idle/invalid/pending-search/old-page/size/no-data
snapshots. SSR verifies toolbar state and unavailable out-of-range versus0–0 empty.
The existing Retail CDP session imports scripts/retail-refresh-checks.mjs, using
retail-entry.tsx fixtureMode=refresh with a mutable synthetic100-row population.
Actual pointer/Enter toolbar activation and retry verify rows/stats/totals, exactly
one replacement-page read, replaceState, stage/search/inert-filter/size preservation,
loading/error retention, debounce and Back/Forward. Open native-modal drawer refresh
uses the real toolbar DOM click (background pointer intentionally blocked by modal)
and verifies fresh detail/history404 clears old content. No live provider requests
or SyncJob writes are made. This extends the same launcher/session and introduces
no testing framework. Build with node scripts/build-retail-fixture.mjs; canonical
Foundation runtime smoke invokes the existing Retail browser checks.

SHIPMENT_RECONCILIATION_BENCHMARK uses owned synthetic1k/10k/100k datasets and shared
production SQL builders: candidate facts/locks and mutation plus diagnostic anti-join/
restore projections. EXPLAIN(ANALYZE,BUFFERS,FORMAT JSON) mutations roll back before
actual fenced apply; a blocked policy's mutation plan is hypothetical, not an actual
production update. Real finalization includes all fences, policy, summaries and
cleanup, retaining15s timeout. Nine scenarios per size plus99999-missing/100000-restore
extremes at100k measure counts, timings, buffers, indexes, driver statements and cleanup.
All-seen ACTIVE case checks0 UPDATEs and unchanged xmin. Controlled concurrent API
read verifies pg_stat_activity lock waiting, then committed counts, with its deliberate
barrier time labeled separately. Warm-data single measurements are not a production SLA.

Migration harness stages exact061→062 and checks original values/children retained,
ACTIVE defaults, historical admission/summaryNULL, repeat deploy/drift; runtime smoke
expected19 migrations at the062 baseline;058 advances runtime smoke to20. Quality/contracts/full integration, canonical Docker/signed
launcher and exact-final-HEAD hosted Preflight/Sync/Foundation remain required.
Store curated plans/results/provenance, no raw SQL predicates, credentials or media.

The reconciliation benchmark's concurrent reader receives an explicit owned-database
URL from the parent fixture. Signed context uses nexora_app; ordinary unsigned mode
uses its owned privileged fixture DB and labels that limitation. Never fall back to
the ambient base DATABASE_URL: its absent fixture owner produces UNAUTHORIZED.
Sync Targeted explicitly watches the new policy/adapter/test paths and runs their
policy units alongside all prior Sync units; no package discovery list is replaced.

## NEXORA-058 controlled runtime verification

uniship-runtime-integration.test.cjs uses disposable migrated PostgreSQL with signed
cluster ownership and actual nexora_app/nexora_sync passwords. It covers fixed ACLs,
private helpers and CHECKs, repeat provisioning, actual scoped credential recovery,
epoch/disable/delete/lease/takeover races, bounded lock waits and audit-before-decrypt.
Real loopback HTTP measures cross-instance dispatch spacing, pending auth/verify,
abort and429. Actual Nest API and Worker run the existing manual endpoint/loop with
FULL100, no-policy ingestion, synthetic-policy baseline/hide/restore, midpage401 and
expiry recovery/stale cancellation, new job identity preservation, manual-only old
AUTO suppression and separately configured synthetic AUTOMATIC completion scheduling.
No live provider or production thresholds are used. Signed uniship-runtime (using the existing signed wrapper) and Sync
Targeted discovery include the new suite; native migration verification covers19→20,
repeat/drift and existing data. Readiness checks include task-owned STORAGE_ROOT,
origins, keyring, generated/build artifacts, signed database and fixed closed live gate.
Keep command failures and historical evidence distinct from final current-HEAD CI.

## Raw SQL Lint & Parity Verification — NEXORA-063

- **ESLint Raw SQL guards**: `pnpm test:lint` (and `pnpm test`) executes `scripts/eslint-rules/no-unsafe-raw-sql.test.mjs` and `scripts/eslint-rules/readable-raw-sql.test.mjs` alongside `no-domain-vocabulary-literals.test.mjs` and `no-nested-ternary.test.mjs`, verifying both RuleTester cases and real ESLint config scoping on `apps/*/src` and `packages/*/src`.
- **SQL parity evidence**: Formatting and query-builder extraction must preserve the exact normalized SQL sent to PostgreSQL (clauses, identifiers, casts, parameter order, locks, and `clock_timestamp()`); parity comparisons are recorded under `docs/tasks/evidence/NEXORA-063/`.

The signed launcher keeps the original shipment-worker two-file sequence and180s
per-suite budget.058 runtime tests run as separate uniship-runtime entry through the
same wrapper/source mounts, also180s, with a precreated owned storage root. This
preserves the existing capacity/observation budget and adds bounded new coverage.

## NEXORA-058 hardening verification v3

Credential separation tests use the same behavioral assertions against reviewed
baseline02c2d05 and candidate: token-only reads, claim-required password, audit
commit/revalidation/cancellation and failure prevention. Signed real nexora_sync
tests verify proof fields, role negatives, removed combined capability, stale
lease/generation/delete races and unchanged successor jobs. API Prisma query
instrumentation checks purpose projections without exposing artifacts. Reconnect
tests compare lifecycle/generation/credential digests/job scope before and after
policy denial, plus manual status and CAS races.

Root environment tests parse actual Turbo dry-run JSON in strict mode using
synthetic values, without printing it. Host database-runtime-smoke resolves
standard/dev/release/public Compose with an isolated env-file and minimal synthetic
process environment; no Docker socket enters quality containers. Defaults, empty,
explicit and invalid forwarding remain distinct; parser tests reject invalid tuning.
Existing dev-smoke supplies synthetic runtime settings with the live gate false
and probes actual HTTP-listener/Worker child PID environments via /proc through
the existing dev-entrypoint UID mapping, emitting boolean assertions only. Container
exec root may lack ptrace authority over the mapped service owner; do not grant
SYS_PTRACE or weaken PID/environment assertions. Container exec ENV alone is not process propagation proof.
It retains ADMIN enrollment denial, OPERATOR login, HMR, frozen dependency drift,
persistence and cleanup assertions. Existing signed Nest loopback tests prove actual
capability behavior separately. Original signed suite discovery and180000ms budgets
remain unchanged, including the separate uniship-runtime entry.

Record baseline/candidate/harness/source/merge revisions and exact commands, times,
role/environment, run/job/attempt and sanitized assertions. Historical CI is never
new candidate proof. Canonical task table uses PASS/FAIL; unexecuted checks and
external live gates remain adjacent limitations with concrete prerequisites.

## Runtime environment and development MFA regression — NEXORA-065

`scripts/runtime-environment.test.mjs` replaces the provider-only named root test,
using JSON.parse plus actual pinned Turbo dry JSON. It checks exact17 API-dev
names, the single API compiler task, strict mode/global/task/cache settings and custody.
The independent expected constants live only in
`scripts/helpers/runtime-environment-contract.mjs`; implementation never imports
this test module. Existing root suffix discovery runs it through pnpm test/quality.

`scripts/runtime-compose-contract.mjs` replaces the earlier provider-only verifier;
`database-runtime-smoke.mjs` calls verifyRuntimeComposeEnvironment on the host.
Isolated env-file/minimal parent fixtures separately cover LOCAL and public:
default/empty/custom Host/Origin, nonempty independent Identity/Carrier values,
unchanged four Sync cases, no keyrings in tooling/Web/build, exact dev Turbo
command, and required public fields failing closed. Release templates are config
proof only; no images are pulled/built/published to claim released runtime proof.

`dev-runtime-environment-probe.mjs` keeps /proc socket-inode/PID/watch-supervisor
selection and mapped-owner dev-entrypoint execution, now comparing17 API ENV names
and the unchanged eleven Worker shared names, verifying post-`/environ` PID/listener
consistency across snapshots (`verifyDevelopmentEnvironment`) and boundedly waiting
for transient watch-restart gaps (`waitForDevelopmentEnvironment`) while failing closed
immediately (`attempts === 1`) on `DEV_ENV_PROPAGATION_MISMATCH`, worker identity
exposure, missing API identity, or wrong database role. Persistent `0`/`>1` candidates
emit sanitized `DEV_ENV_PROBE_DIAGNOSTIC` telemetry (counts, listeners, phase, elapsedMs,
deadlineReached) with no raw cmdlines, URLs, keys, or ENV values; 12-case mock-`/proc`
regression coverage lives in `scripts/dev-runtime-environment-probe.test.mjs`. It verifies
actual restricted DB role and Worker Identity absence; only field names, booleans and
fixed categories escape. No production debug endpoint or SYS_PTRACE capability is used.

`dev-smoke.sh` supplies independent CSPRNG Identity keys under umask077, owns an
allocated nondefault loopback browser port, stops `sync-worker` alongside `api web` before
rebuilding `dependencies`, verifies `postgres`/`dependencies`/`migrate`/`db-runtime`
readiness via `verifyDevSmokeDependenciesReady` (`scripts/smoke-checks.mjs`) before running
both API restart recovery and explicit-Origin recreation. Restart keeps actual
`compose restart api` then API-only `compose up -d --no-deps --no-build --wait
--wait-timeout 180 api`; recreate separately keeps `--no-deps --force-recreate`.
This prevents the restart wait from launching dependency rebuild writers against
shared dist while watchers run. The unchanged prerequisite helper is called through
one local shell function before either action. Fixture-only ID/StartedAt comparisons
emit `DEV_SMOKE_RESTART_VERIFICATION` booleans: same API container/new start,
unchanged dependency/PostgreSQL/Worker starts; no raw IDs, ENV or credentials logged.
Source-order regressions and synthetic marker tests prove orchestration/verification
logic, not elimination of every possible watcher race. Actual Docker evidence is
required separately. The script uses `waitForDevelopmentEnvironment` in
`probe_runtime`, emits sanitized `DEV_SMOKE_DIAGNOSTIC` failure telemetry (`formatDevSmokeFailure` /
`summarizeComposeServices`) without raw logs or fixtures, and retains every058 Uniship/Sync/Carrier
assertion. `mfa-enrollment-tty-smoke.py --development <private-fixture>` selects only
the fixed dev Compose/mapped entrypoint/compiled CLI path; the standard invocation
and full PTY password/backspace/cancel/EOF/rollback/commit-before-codes/duplicate/
restoration cases remain. Fixture mode0600 is set at initial exclusive open.

The single independent JS TOTP implementation is extracted from browser smoke to
`scripts/helpers/totp.mjs`; original offset behavior and standard browser checks
remain. `dev-mfa-http-smoke.mjs` uses private fixture files and existing safe HTTP
checks, never secret argv or output. It reads last_used_step and polls boundedly
for a later current step; no fixed30s guess, replay-state write, recovery fallback,
clock change or enrollment reset. Actual password challenge/cookie/no session/admin
denial precede TOTP success, consumed pending challenge and persisted ADMIN+MFA.
Replay uses a fresh valid pending challenge and the same successful code still in
window, verifies no new session and unchanged replay state. API restart retains
keys/enrollment and checks old session plus fresh TOTP/admin assurance; API ENV is
re-probed. Explicit Origin changes recreate API and re-probe, rather than assuming
restart imports changed ENV. Raw Host transport reuses smoke-checks hostStatus.

Derived custom-port Origin and explicit replacement are separate from MFA causal
A/B, which uses a baseline-valid Origin. Unknown/missing/null/malformed/default-old/
internal-port origins and unlisted Host remain denied by existing guards. Existing
unenrolled ADMIN, OPERATOR/HMR/shared/frozen-drift/data/restoration/cleanup coverage
stays. Failure paths withhold raw service/PTY/HTTP/ENV dumps and show safe checks and
container states; private fixtures are removed on success/failure/signals.

A/B distinguishes static/resolved, actual host process, host-native real CLI/PTY/
Web-proxy evidence, canonical Docker, hosted source/merge/attempt and production
acceptance. Missing prerequisites never count as causal RED. Local lack of Docker
application images/disk remains NOT RUN, not simulated canonical PASS. Existing
Foundation runs the expanded dev smoke without workflow or suite-budget changes.

## Explicit-owner no-backup policy — 2026-11-28

[Project rules](../ai/PROJECT_RULES.md#explicit-owner-authorization-for-backup-and-restore) supersede previous operational backup/restore requirements. Do not introduce new backup verification, clones, drills, acceptance gates or follow-up tasks. Existing automated disposable fixture tests are retained exactly as explicitly directed by the owner; their execution/results do not impose a backup prerequisite on any real environment. No business hide/restore, token/Worker recovery or MFA recovery-code behavior changes.

## NEXORA-067 scoped Carrier regressions

Existing runtime-composition suite captures real HTTP-client constructor options and
verifies `activationConfigured`, `UNISHIP_LIVE_AUTHORIZED`, and `https://kh.uniship.vn`
across both API and Worker independently of `SYNC_ENABLED`. Actual `auth`, `verify`,
`/client/api/transition/`, and `/client/api/chinaStores/` external paths use intercepted
`globalThis.fetch` through existing `PostgresHttpAdmission` / `UnishipHttpAdmission`
boundaries and require zero dispatch for missing policy, disabled opt-in, or
unapproved origins.

Existing scope hooks exercise wrong owner/login/optional connection and candidate
identity mismatches before encryption/persistence, plus Postman-observed `HTTP 400`
`{"non_field_errors":["Error decoding signature."]}` -> `TOKEN_REJECTED` verify normalization
without provider-body leakage. Signed activation fixtures add both loopback and external
(`https://kh.uniship.vn`, `SYNC_ENABLED=false`) initial-connect and manual-reconnect
PostgreSQL persistence cases (`CarrierConnection`, `CarrierConnectionSecret`, `SyncConfig`,
`capabilities.resolve(...) === null`) and compare denied reconnect state. Existing Worker
security, fencing, and lifecycle suites remain required.

Final activation verification (2026-11-28, `NEXORA-067` v2): executed test-first
**RED** (`10/13` pass, `3` external-positive failures with `UNISHIP_LIVE_CONTRACT_VERIFIED=false`),
gate-open **GREEN** (`UNISHIP_LIVE_CONTRACT_VERIFIED=true`, `61/61` targeted and `304/304`
`@nexora/api test`), and isolated missing-policy mutation **RED -> GREEN** (temporarily dropping
`!this.activationConfigured` caused `4/13` expected missing-policy test failures, restored
cleanly with production diff limited to `UNISHIP_LIVE_CONTRACT_VERIFIED = true`). Mock
`globalThis.fetch` and PostgreSQL fixtures remain mock/fixture verification and do not
execute real network requests to `https://kh.uniship.vn`.

## NEXORA-068 Carrier Lifecycle UI Verification

`apps/web/test/carrier-sync-api.test.mjs` and
`apps/web/test/carrier-connections.test.mjs` cover live Carrier lifecycle SDK
transport (`connect`, `reconnect`, `rename`, `remove`) with code-aware safe
error extraction, optional callback activation versus callback-less draft-only
parity, trimmed metadata with raw password submission and post-success clearing,
concurrent submit fencing, and tolerant `CarrierConnectionsLive` `syncByConnection`
hydration using synthetic `"88001"` / `"synthetic"` fixtures (zero private
owner identifiers).

PR68 review v2 executes actual Live/Page/Drawer callbacks with synthetic generated-SDK
responses via the existing componentHarness (optional named-export selection only).
The prior ad-hoc Drawer test now uses that same helper. Coverage includes actual
POST payload and refresh/close admission; Rename-only, Reconnect-only and ordered
combined edit; Reconnect rejection forbidding Rename; confirmed Reconnect plus
failed Rename clearing password before a second submit; unknown503/network/malformed
and committed-but-response-lost outcomes; GET-only recovery after failed read;
authoritative selected-row baseline; explicit session401 versus credential400;
new-password opt-in; create/edit/disconnect double-submit; stale unmounted reads;
and callback-less draft behavior. Assertions inspect password/name/open state and
actual SDK call counts/order, not just error text or callback presence.

Causal RED and GREEN, complete Web and project-gate results are recorded in task068
and exact-source hosted receipts in PR68. All new I/O is synthetic; no real Carrier
Connect/Reconnect/Disconnect, provider calls, extra Sync Job or owner-runtime changes.

## Foundation execution and cache contract — NEXORA-070 v3

Ordinary PR/main runs keep full coverage. Fast static checks (format, lint/boundaries,
lint tests, docs and docs/preflight tests) start independently. The advisory plan
uses the complete merge-base-to-PR-head diff, both rename paths and workspace
consumer closure; missing history, invalid graph or unknown input selects full.
It never skips mandatory Foundation, including documentation-only PRs. No merge
queue or selective-verification permission is assumed.

| Obligation                                                                  | Execution owner and prerequisites                                                                                                      |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Standalone quality, typecheck, unit/discovery/contracts/build               | Development lane; canonical `package.json` quality sequence, timed by `ci-quality.mjs`                                                 |
| Genuine integration, restricted roles, migration upgrade/repeat/drift       | Development lane, unchanged quality/provision/cleanup and signed fixture launchers                                                     |
| Retail/Carrier/Pager fixture build and Pager browser acceptance             | Development lane; all three fixtures built before Pager                                                                                |
| Development HMR, Turbo ENV, dependency drift, ADMIN MFA/Origin/Host/restart | Development lane, after stopping its owned quality stack; original assertions/isolation retained                                       |
| Release image build, packaged CLI, TTY, login/MFA/browser                   | Release lane; canonical base graph and independent frozen host Retail/Carrier fixture preparation (shared prerequisite compiled first) |
| HTTPS/ingress, projected diagnostics and disposable persistence fixture     | Release lane, reusing its verified release images                                                                                      |
| DB/storage restart/down-up persistence                                      | Release lane, unchanged owned disposable project                                                                                       |
| Fast signed Sync/Shipment/Uniship PostgreSQL and public Prisma toolchain    | Separate Sync Targeted workflow; audited install/build/suite dependency path closure                                                   |
| Governance and design binding                                               | Independent lightweight Preflight, plus normal quality checks                                                                          |
| Full sequential HTTPS experiment E3                                         | Optional workflow_call with `sequential: true`; same-runner quality → Pager → down → runtime → HTTPS → data → development              |

`docker-foundation` uses actual native `needs` conclusions, not uploaded summaries.
Every selected mandatory lane must succeed and emit the current actual checkout
SHA. Failure, cancellation, mandatory skip, missing/unknown result or stale source
cannot pass. Non-selected sequential/parallel jobs may skip. Preflight and Sync are
separate contexts, not implicitly aggregated cross-workflow. Branch protection API
access was403 during implementation; preserve the check name and have owner verify
settings before merge. This is not authorization to change repository rules.

### Build and cache ownership

`ci-images.mjs` derives Bake JSON from **Compose build --print**, retaining canonical
Dockerfiles, target/context links, args and local image tags. Buildx `--load` puts
results into that runner's Docker engine. No runner depends on another runner's
images or files. Before no-build quality/runtime, a private receipt checks current
checkout and image IDs. Local smoke defaults remain unchanged. Release images are
built once per lane, then runtime/HTTPS/data reuse them; development's intentional
HMR/dependency rebuilds remain. Independent fixture compilation in both runners is
required isolation work, not claimed eliminated duplication.

Pinned public pnpm store caching uses OS/architecture/Node24.19.0/pnpm10.34.6 and
resolution-input hashes; every hit and miss still runs frozen install. BuildKit
local input/output directories are separate per lane/target outside checkout, with
pinned Actions cache transport and toolchain/recipe/source keys. A miss is a normal
full build. Content graph dependencies invalidate source, Prisma schema, shared
packages and build args. Raw Compose/Bake JSON can include substituted environment:
keep it private in runner temp, never upload it. Generated artifacts are excluded
from Docker context. Credentials, volumes, ENV/key/session/MFA/TLS files, owner data
and node_modules are not cache payloads.

Turbo retains existing within-run behavior, global/pass-through ENV, uncached test
and database build. Cross-run Turbo/Next output persistence is deliberately not
enabled: runtime-sensitive ENV/output custody needs stronger evidence. A restored
build layer is never evidence that a test executed. Sync Targeted's separate host
PostgreSQL purpose and standalone `pnpm quality` remain intact.

### Concurrency, timing and diagnostics

Ordinary PR updates cancel obsolete runs within each workflow/PR, without cancelling
main or another PR. Foundation trial suffix plus run ID isolates reusable/matrix
experiments; no stress label/dispatch is enabled by this refactor. Existing
`artifact_suffix` callers also select sequential mode for backwards compatibility.
E3 does not silently become the parallel experiment.

`ci-run.mjs` records stable phase label/start/elapsed/exit/result without command
arguments. Inner quality phases retain the canonical command order. Lane Job
Summaries report exact source/base/checkout/run/attempt, native outcomes, actual
observed cache state and timings. Missing phase/test counts stay unavailable;
artifact presence is not PASS. CI timing/advisory JSON uses lane-unique14-day
artifacts. Runtime owns M1/Customer/Retail/Account/Carrier evidence, development owns
Pager, release owns HTTPS7-day failure diagnostics, Sync owns public Prisma toolchain.
Existing missing-file policies and browser14-day retention remain unchanged.

Do not upload raw ENV, fixtures, private logs or Docker graph metadata. Existing
fixed sanitized failure diagnostics remain authoritative. A current restart500
requires actual categorization; do not assume a historical cause, retry security
assertions, weaken timeout/isolation or blind-rerun. After three unresolved attempts,
stop and re-plan under the implementation workflow.

For benchmarks compare exact source/merge/run/job/attempt, runner/toolchain, scope,
cache hit/miss, queue, wall-clock, sum of job execution times and critical path.
Use native step durations and CI phase JSON to separate install/build/quality/
integration/migration/runtime/browser/cache/upload/cleanup. Historical samples are
baselines, never final-source proof; do not infer percentile or10–14-minute target
without adequate hosted samples. Coverage always takes priority over latency.

When the existing HMR propagation assertion fails,
`DEV_HMR_PROPAGATION_DIAGNOSTIC` reports bounded login/workspace attempt counts,
HTTP statuses and cookie/shared-marker/page-marker/transport-error booleans only.
It does not retain page text, URLs, headers, credentials or raw errors. This is
failure observation, not additional retry or relaxed HMR acceptance. Existing
iteration/deadline/security and F06 isolation semantics are unchanged.

### Review hardening contract — NEXORA-070 v3

Sync Targeted reads the actual frozen workspace installation and API filtered build
inputs: root resolution files, all workspace manifests, optional `.npmrc`, host setup
composite, API/database/shared sources and tsconfigs, database Prisma configuration,
SDK sources imported by integration tests, and integration fixture helpers. Existing
selected test and provisioning triggers remain. `.nvmrc` and `turbo.json` do not drive
this lane (pinned setup-node and direct filtered package builds); Web CSS, unrelated
UI sources and docs stay outside its triggers. The legacy shipment-worker test path
remains a trigger, without claiming that the selected Sync suites execute it.

The advisory planner separates directly touched scopes from affected workspace
packages. Reverse consumer closure also contributes selected suites: API→backend,
Web/UI→frontend, database→database, SDK→contracts, shared→full. Security scope adds
backend, frontend, release-operations and development-runtime owners. It validates
all dependency/devDependency/peerDependency/optionalDependency edges, missing or
duplicate names, cycles and malformed diff records. Uncertainty selects full;
`advisory` and `mandatoryFull` stay true. This output never controls mandatory jobs.

Ordinary lane steps have stable IDs, including checkout, dependencies, Buildx,
images, cleanup and uploads. Summaries consume native job status and step outcomes:
failure/cancellation cannot become success because a failed step has no timing
record; unknown status is unavailable, and contradictory success/failure is explicit.
Actual checkout requires successful checkout plus approved provenance or captured
Git HEAD; the expected GitHub SHA alone is insufficient. A summary is a snapshot
at generation time, before later uploads and action post steps. GitHub's final
conclusion and native aggregate gate remain authoritative. Missing/malformed timing
or step records are unavailable; raw payloads and arbitrary outcomes are not printed.

Tests use root-pinned, test-only js-yaml4.3.2 to parse actual workflow maps under
YAML1.2 CORE semantics. Limited path matching supports literals, segment `*` and
whole-segment `**`; unsupported grammar fails explicitly. Approved condition and
concurrency expressions have finite event-matrix checks, not a general Actions
expression engine. Mutation tests reject removed/disabled/masked mandatory tests,
changed gate needs/command, E3 order/suffix loss, advisory job skipping and missing
composite trigger coverage. Actionlint and hosted native execution remain independent
checks. The production planner and aggregate gate have no YAML dependency.

Image failures emit `CI_IMAGES_FAILED` JSON with fixed category, operation, mode
and optional numeric exitStatus. Boundaries distinguish request/source/worktree,
Compose graph, cache preparation/promotion, BuildKit, image inspection, receipt
read/write, provenance/ID mismatch and cleanup; unrecognized errors are UNCLASSIFIED.
Captured output, exception messages, command arguments and filesystem paths are not
reported. Native BuildKit progress remains streamed. Secondary private-temp cleanup
failure cannot replace the primary failure. No build, cache, receipt or native
nonzero-exit check is relaxed by diagnostic classification.

## Retail numeric/search/sticky regression — NEXORA-072

retail-shipment-model tests cover lexical exact/integer matrices, unsafe-sized digits,
negative zero, currencies/null/unit and immutable source rows. UI SearchInput tests
cover native props/events/ref and clear eligibility; existing control-size tests cover
public types, tokens and consumer migrations. Sticky SSR tests cover optional index,
configured offset, header/body/skeleton parity and empty/notice colspans.

Existing Chromium/CDP runners import search-input-checks and retail-table-checks; no
new launcher or generic framework is introduced. They measure actual compiled CSS
under direct/client navigation, replay the actual shared input rule late, override
icon tokens and restore exact inline value/priority. All size/density cases retain
native keyboard/ref/clear coverage. Sticky checks cover presets, visibility, sidebar
where the shell exists, horizontal/vertical scroll, real pointer hover, header layers,
Eye/tracking detail and clipboard. Loading checks inspect actual skeleton geometry.

The protected production Retail runner first retains genuine auth/empty-read proof,
then intercepts shipment GET responses with existing synthetic DTO fixtures solely
for presentation geometry; it never writes records or substitutes authorization.
Interception is removed in finally and genuine empty reads are checked again. A
fractional synthetic row compares integer list/mobile to exact detail. Local loopback
API inspection is synthetic presentation evidence, never live/auth acceptance. Hosted
canonical Foundation remains mandatory for genuine Nest/PostgreSQL/runtime proof.

## Customer and Retail list standardization — NEXORA-074

Retail hook scheduler tests cover a single snapshot with scoped stats versus loading-
only badgeStats, including q/clear/rapid/return-to-old-q, late/abort/latest, zero,
API/epoch/disabled/invalid/denied/malformed/error/retry and request counts. Scoped
UNKNOWN assertions remain. Existing Customer q/phone statistics and mutation tests
remain unchanged. Neutral slot/SSR/type tests cover list composition, EmptyState,
shared badge opt-in and native links/actions/header/body/five-skeleton identities.
The actual Customer layout effect is executed with a fake observer: initial/resize,
hidden-zero protection, disconnect and unavailable fallback are verified.

Existing Retail held-response fixture/browser now uses actual input and committed
URL q changes/clear. It verifies five skeletons/no incompatible rows/scoped notice,
stable badge text/color/opacity/no icon, geometry and changed counts30→1→0→30 with
one list request per effective query. Finite tab transitions are awaited before
sampling colors; infinite skeleton animation is excluded, not disabled or timed out.
Stable data-tab-count-badge and shared list structural attributes replace obsolete
feature-class/last-child selectors. Assertions/tolerances are preserved or stronger.

list-presentation-checks reads actual compiled styles across both production routes:
title/toolbar/table/badges/actions/footer ownership, native state and token overrides
with exact value/priority restoration. It measures EmptyState center against the
visible client viewport at scroll start/middle/end and rejects inflated empty headers.
Customer production browser retains genuine CRUD/auth/read-race/Power/navigation tests,
then adds a GET-only synthetic40-row presentation phase through CDP. This does not
replace authorization or write evidence. The phase proves skeleton/data sticky widths,
real scrollLeft/scrollTop>0, ordinary-cell movement, hover/opaque/header layers, native
focus, manual Arrow/Home/End versus Enter/Space selection and request/page-reset/no-op
semantics. Filtered/error states exercise real Clear/Retry; finally removes interception,
dismisses controlled errors and restores genuine reads. No product test route/API is
added. Retail072's former no-op vertical check now requires actual positive overflow
and movement. Sufficient synthetic rows are mandatory, not a conditional skipped check.

Existing six viewport/short-height/sidebar, protected production, four-consumer
Pager/filter and Carrier browser gates remain. Carrier default badges keep baseline
geometry through the shared reservation opt-in. Generated screenshots/manifests/logs
stay in ignored output or14-day artifacts; tasks retain compact command/source/run/
assertion summaries. Capture, assertions and manual image review are separate facts.
No new framework/dependency, test route, API, auth bypass or CI gate reduction.

### NEXORA-074 review remediation: dynamic tabs and large page controls

The existing Pager/filter fixture and Chromium runner also cover actual React TabBar
with constant items and state-driven badges under StrictMode. Dynamic expansion and
shrink are separate assertions without a resize/scroll trigger for count expansion.
No-controls outer capacity is compared with intrinsic content; actual track still
owns scroll reachability. Cases cover growth at the end, shrink/clamping, bounded
frame stability and observer delivery counts, manual focus/activation, disabled tabs,
focused arrow disable/removal, external focus, and unmount disconnect/listener cleanup.
Native ResizeObserver remains active; test instrumentation records lifecycle counts,
loop/uncaught error categories and fetch count, never substitutes geometry. Carrier
keeps default20px minimum/selected bold; Customer/Retail retain reserveDigits3.

The same existing large-total case at390/375 inspects every Customer/Retail navigation,
number and page-size control: native bounds, clipping ancestors, text range, actual
AX accessible name and elementFromPoint interior hit. Real CDP pointers navigate
Last then First; hidden fixture state observes actual feature callbacks. Expected
last is independently ceil(fixture total/current page size), not the rendered target.
Full large labels/aria-current/endpoint disabled states and valid footer wrapping are
asserted. All four existing Pager consumers/filter/SearchInput cases remain. No new
browser launcher or production route, compact number policy or pagination model.

Development recovery R01 is tracked in NEXORA-074's investigation evidence and
[NEXORA-075](../tasks/completed/NEXORA-075-development-runtime-recovery.md).
PR #74 corrected the confirmed initial compiler generation instability.
Historical MFA/Origin HTTP 500 attribution remains unconfirmed. The runtime
verification sections below track the remaining diagnostic limits and coverage.

### NEXORA-074 v2 list loading and refresh verification

list-refresh tests execute actual tables for populated/empty and pre-loading manual
intent, five skeleton rows/Retail cards, hidden real rows and busy state; neutral
boolean matrix preserves background retention. Shared RefreshButton SSR/CSS checks
retain name/text/secondary/disabled and reduced motion. Existing hook scheduler
checks monotonic revision before effects, accepted snapshot retention and late/error
fences; existing Customer request/mutation/statistics suites remain. Location-search
tests exercise real subscription code, repeated server params, synchronous native
cancellation before queued notification, custom notification once and cleanup.

Existing Retail refresh browser fixture holds list responses during actual toolbar
clicks at desktop/mobile, asserting skeletons/no cards or old empty panel, icon-only
animation/busy/disabled/36px, unchanged badges, duplicate suppression, reduced motion
and settlement. Controlled transport/ordinary/denied/malformed reads preserve safe
Retry and correct snapshot retention. Existing page5→4/1/empty request/history counts
remain, with a mutation observer rejecting manual-cycle settlement before corrected
page completion; list/detail/history refresh counts stay separate.

Customer's existing authenticated compiled-route browser helper intercepts only
owned list GET payloads for presentation: initial direct/query/hard reload/client
navigation pending layout, invalid/repeated params, native Back/Forward and same-key
reread, pending draft refresh, supersession and errors. A new-document DOM observer
records any visible text-only filter fallback, rather than relying on final captures.
Held responses prove populated/empty manual skeleton and shared control lifecycle;
existing genuine auth/CRUD/Power/reconciliation tests are retained. Local loopback
API execution remains synthetic presentation evidence; canonical hosted auth/runtime
is required. Source/component captures and actual assertions/manual review are
reported separately. Scope audit permits only the requested four visual deltas,
retains token/viewport/sticky tests and original R02/R03/Pager coverage.

### Development recovery correlation (NEXORA-075)

The existing disposable `scripts/dev-smoke.sh` restart/recreate phases collect
advisory, bounded diagnostics. They do not gate readiness, retry authentication,
change assertion timeouts, or establish a runtime fix. `DEV_RUNTIME_CORRELATION`
records closed compiler lifecycle categories, compiled-output modification counts,
serving process PID/start ticks and listener ownership, and direct/proxy readiness
status. `DEV_RUNTIME_HTTP_FAILURE` classifies a bounded clone of an existing 5xx
response without emitting body, URL, headers, cookie, credentials or request ID.

Compiler observers stop with the phase and use the shared bounded child teardown;
process sampling ends after 45 seconds or owned-container teardown. Each collector
retains at most 200 records plus a summary. Partial/unavailable observations are
explicit and never replace the original smoke outcome. Only allowlisted fields
are reserialized into CI logs; raw service logs and private fixtures stay withheld.
Correlation is diagnostic evidence, not proof of a root cause by itself.

Recovery collectors close each diagnostic HTTP connection after its request, using
Connection:close (and an isolated raw HTTP agent for the synthetic Host proxy).
This avoids retaining accepted sockets during HTTP shutdown. Existing security
requests retain their own connection policy and unchanged assertions/timeouts.
A ready200 on an accepted/reused connection must not be equated with a current
listening socket; PID/listener samples and HTTP results are distinct observations.

### Development initial compilation and Worker child generation

`node --test scripts/dev-api.test.mjs` exercises the API package's shipped dev
command on Linux with pinned Node and TypeScript, a real listening API fixture
and a separate Worker Node-watch supervisor. Prebuilt fixture outputs measure
byte and mtime stability across unchanged startup and API-only restart. The
Worker assertion compares application PID and Linux start ticks. Real edits
must reload both consumers, changed initial dependencies must be visible at the
first listener, and initial compiler errors must prevent serving. The canonical
Compose smoke still verifies Worker/PostgreSQL/prerequisite container identity,
as well as the existing MFA, Origin, HMR, dependency drift and persistence checks.

The historical MFA/Origin HTTP 500 boundary remains unconfirmed. If it recurs,
capture the original failing request boundary and correlate it with process and
listener identity. Targeted post-start compiler error/recovery and broader
SIGINT, SIGHUP and spawn-failure coverage remain advisory follow-ups.

## Uniship Real-Response Replay & 303-Record Acceptance — NEXORA-073 v3

- **Sanitized derivative fixture**: `apps/api/test/fixtures/uniship/acceptance-v3/captured-page-15.json` (`15` captured-derived rows with lossless numeric spelling, shifted timestamps, and redacted IDs/PII/URLs) and `README.md`. Scanned by `apps/api/test/uniship-fixtures.test.cjs`.
- **Unit & loopback provider replay**: `apps/api/test/uniship/acceptance-v3.test.cjs` verifies `parseUnishipPage()` page-15 contract (`total: 303`), `FULL100` size-mismatch rejection, `65` charge lines, `46` UTC+7→UTC milestones across 3+ parcels, and derived `303`-record `FULL100` 4-page pagination (`100/100/100/3`).
- **Signed PostgreSQL replay**: The `NEXORA-073 captured-response replay` subtest of `apps/api/integration/uniship-runtime-integration.test.cjs` uses `fixtures/uniship-runtime-acceptance-v3.cjs` inside the existing composed Nest API and SyncWorkerModule lifecycle. Use `node scripts/provision-cluster-smoke.mjs --suite=uniship-runtime` or the signed Sync Targeted lane. Ordinary integration runs do not execute the signed replay. The subtest covers authenticated readback, idempotency, FULL100 and disposable reconciliation policy 20/500/1000. A replay result requires the named signed subtest to execute and pass.

## Shipment Customer assignment verification — NEXORA-076

The existing Shipment integration parent runs authenticated HTTP with
`nexora_app` on a disposable migrated database. Review regressions cover
100/101 Shipment boundaries, rollback on a fixture-scoped PostgreSQL AFTER
UPDATE failure, exact search/stage/link pagination, literal matching and
unchanged stats. It also verifies that the production read and write ports
share the initialized adapter and client. The focused Nest lifecycle test
checks alias shutdown and unused-client laziness.

Canonical signed `shipment-sql` verifies the API's exact three Shipment root
UPDATE columns and existing Worker authority. `shipment-worker` runs the
Shipment integration parent with signed restricted Worker authority.
Native host PostgreSQL is supplemental. Hosted Foundation records canonical
Docker and signed permissions against the exact candidate source.

## Shared SearchableCombobox verification — NEXORA-079

- **Design System & Boundary Contracts**: `apps/web/test/form-control-contracts.test.mjs` and `apps/web/test/shared-ui.test.mjs` enforce pure token usage, zero raw colors/`!important`, scope Base UI runtime CSS variables (`--anchor-width`, `--available-width`, `--available-height`) exclusively to `packages/ui/src/SearchableCombobox.module.css`, and validate via `parseCssDeclarations` that `.option` and `.option[data-size="medium"|"large"]` bind to `--control-size-default|medium|large` without hardcoded `48px`, fixed `height`/`max-height`, or `--_control-*` leaks.
- **Unit & SSR Suites**: `pnpm --filter @nexora/ui test` (`packages/ui/test/searchable-combobox.test.mjs`) verifies `@nexora/ui` exports without `@base-ui/react`, `PortalTarget`, or Shipment/Customer coupling, option token bindings, `data-size` propagation to `Combobox.Item`, single `role="combobox"`, `getItemKey` duplicate-label identity, hidden `<form>` field serialization, disabled suppression, open/closed/required/disabled SSR states (confirming zero un-targeted or wrong-host portal HTML across initially open page and nested `<dialog>` renders), Clear Search vs Clear Selection mutual exclusion (`clearable=false` semantics), `aria-hidden` rich selected overlay with preserved `getItemLabel(value)` on the closed input, `aria-describedby` / `autoFocus` forwarding, explicit `(datasetKey, requestKey)` emission guard contracts (`AC-05-01`–`AC-05-09`), and `status=idle|loading|error|empty` out-of-window selection preservation without legacy inference exports. `pnpm --filter @nexora/ui typecheck`, `$env:API_INTERNAL_URL="http://127.0.0.1:4000"; pnpm --filter @nexora/web typecheck` (or equivalent env on POSIX), `pnpm preflight:check`, `pnpm docs:check`, `node --test scripts/ci-workflow.test.mjs scripts/ci-verification.test.mjs`, and `pnpm lint` verify workspace and CI boundaries.
- **Docker Fixture Build & Chromium Browser Acceptance Harness**: Built cleanly inside `scripts/quality-docker.sh` (`combobox-fixture`) and locally via `node scripts/build-retail-fixture.mjs artifacts/searchable-combobox-fixture apps/web/test/fixtures/searchable-combobox-entry.tsx apps/web/test/fixtures/searchable-combobox-ssr-entry.tsx`, then executed in `.github/workflows/foundation.yml` (`development-quality` and `sequential-foundation` uploading `searchable-combobox-browser-evidence`) via `node scripts/searchable-combobox-browser-checks.mjs artifacts/searchable-combobox-fixture artifacts/searchable-combobox` (delegating Task 06 acceptance modules to `scripts/searchable-combobox-task06-checks.mjs`). Covers desktop sizing (`36/40/48px`), plain vs rich/long-wrapping option expansion, runtime CSS custom-property overrides (`36→42`, `40→46`, `48→54`), committed selection protection and Clear actions, Chromium AX tree verification, `inputRef`/`autoFocus`, active Vietnamese IME composition safety, controlled `IntersectionObserver` fencing (`?mode=observer-probe`), commit-phase `DatasetCommitEvidence` snapshots, ordered stale initial/append logs, popup action focus lifecycle, explicit `PortalTarget` readiness matrix (`?mode=portal-probe`: `P01`–`P08` with pre-mount `MutationObserver` checking mutation insertion parents against the expected document or dialog host, including direct and transient insertion controls), Node `renderToString()` artifacts with SHA-256 verification and real Chromium `hydrateRoot()` (`hydration-*.html?mode=hydration-probe`: `closed`, `closed-selected`, `initial-open`, `initial-open-dialog`, `required-disabled` with commit markers, retained server input nodes and zero hydration errors or spurious callbacks), React `<StrictMode>` (`?strict=1`: portal, hydration, observer attach/disconnect, popup action, external filter transition), real `<form>` constraint validation (`?mode=form-matrix`: `FORM01`–`FORM15` without `noValidate`), native `Overlay` (`centered`, `side={true}`, initially open, 1st/2nd `Escape`, `Tab`/`Shift+Tab` trap containment, close/reopen), mid-flight external filter transition (`Alpha -> Beta` while popup remains open), upward flip (`data-side="top"`), responsive viewports (`1440x900`, `1280x800`, `390x844`, `375x812`, plus low-height `390x420` & `375x360`), and zero runtime exceptions. Physical mobile virtual keyboards and manual screen-reader sessions (`NVDA`/`VoiceOver`/`TalkBack`) remain outside headless Chromium automation (`NOT TESTED`).

## Shipment Customer Assignment Modal presentation verification — NEXORA-080 (Task 01)

- **Shared UI, Provenance & Runner Unit Tests**: `packages/ui/test/controls-ghost-on-dark.test.mjs` verifies `"ghost-on-dark"` at `36/40/48 px` stays inside `Controls.module.css` using `--color-text-on-dark-muted`, `--color-surface-on-dark-hover`, `--color-text-on-dark`, and `--focus-ring-on-dark` without altering `primary`/`secondary`/`ghost`/`emphasis` or `0.65` disabled opacity. `packages/ui/test/searchable-combobox.test.mjs` includes `V2-F01` regression coverage proving native `<label htmlFor={inputId}>` binds explicitly and via `useId()` without `<Combobox.Label>` trigger misuse. `scripts/customer-assignment-modal-checks.test.mjs` verifies canonical runner clean-worktree enforcement and safe suite-bounded cleanup (`V3-F01`), strict `FINAL_DELIVERY` provenance schema/digest/git validation rejecting missing, malformed, dirty, or mismatched `bundle.js`/`index.html`/`InterVariable.woff2` inputs before browser launch (`V3-F02`), and non-overwrite duplicate acceptance recording (`V3-F05`). `apps/web/test/form-control-contracts.test.mjs`, `apps/web/test/control-sizes.test.mjs`, `apps/web/test/shared-ui.test.mjs`, and `apps/web/test/retail-packages.test.mjs` enforce zero raw colors/`!important` (with the approved v9 `#eef2f6` / `--color-border-subtle` metadata-dot presentation alias scoped strictly to `apps/web/test/fixtures/customer-assignment-modal-entry.module.css` alongside `searchable-combobox-reference.module.css`), `.packageOverlayCompact` (`520 px`) vs unchanged `.packageOverlay` (`860 px`), `AssignmentConfirmation` identity (`F01`), three-case inconsistent projection blocking (`F02`), `CustomerStatus.ACTIVE` guard, and busy dismissal safeguards.
- **Canonical Reproducible Runner & Chromium Browser Suite**: Executed from a clean working tree via `node scripts/run-customer-assignment-modal-checks.mjs` (reusing `scripts/build-retail-fixture.mjs` without manual provenance commands), writing `artifacts/customer-assignment-modal/build-provenance.json` (`schemaVersion: 1`, `verificationMode: "FINAL_DELIVERY"`, `dirtyWorktree: false`, git commit/tree, build timestamps, and SHA-256 digests of `bundle.js`, `index.html`, and `InterVariable.woff2`), running `node scripts/customer-assignment-modal-checks.mjs artifacts/customer-assignment-modal-fixture artifacts/customer-assignment-modal`, re-verifying clean git identity before/during/after build and browser checks, producing `evidence.json` and `acceptance-matrix.md` (`22/22` required browser evidence entries `PASS`, `21` PNGs), and packaging `artifacts/customer-assignment-modal-task01-evidence.zip` (`evidence.json`, `build-provenance.json`, `acceptance-matrix.md`, `screenshots/*.png`). Covers `V2-F01` native label click-to-focus/AX name and zero console errors (`Runtime.consoleAPICalled` fail-closed across both combobox and assignment suites), `ghost-on-dark` `36/40/48 px` + live `--control-size-*` overrides + disabled pointer interaction, `v9` option/selected presentation and 12-case responsive matrix (`1440x900`, `390x844`, `375x812` enforcing full code bounds clear of Clear/Trigger controls, `20×20` avatar, `36 px` input group height, `@container` hiding `<= 340 px`, and paired `assign-selected-long-name` screenshots at `390px` and `375px`), selected-option hover preserving `--color-accent-light`, `--color-accent-text`, and visible `Combobox.ItemIndicator` (`V2-F02`/`V3-F03`), 3 independent `Tab`/`Shift+Tab` dialog traversals plus actual `Space` Checkbox toggle (`V2-F04`), `390x420` fixed footer bounds + `elementFromPoint` hit-testing + Submit/Cancel actions (`V2-F05`), inconsistent projection invalidation and restore reset (`V2-F06`), `navigationSequence` fresh-navigation tracking including consecutive `assign-open` calls (`V2-F07`), `"Đang tải dữ liệu..."` loading / `empty` query recovery / `error` retry, `ArrowDown -> Enter` selection, independent 2-step `Escape`, `860 px` `PackageDetailDrawer` regression, and duplicate-free `REQUIRED_BROWSER_EVIDENCE` validation (`V3-F05`).
- **Task 02 Maintainability Principle (`V3-F07`)**: Keep `scripts/customer-assignment-modal-checks.mjs` cohesive for Task 01 closure without splitting ad-hoc files; when Task 02 adds `CustomerPicker` / mutation flows, decompose shared CDP helpers and scenario assertions before expanding browser coverage further. The runner reports fixture assertions and archive creation. Foundation runs it during Task 05. GitHub Actions records the hosted job result and artifact upload. Physical mobile virtual keyboards, screen-reader sessions and owner visual acceptance are tracked separately.

## Production CustomerPicker verification — NEXORA-080 (Task 02 v7)

- **Boundary, SDK HTTP, CSS Ownership & SSR Tests**: `apps/web/test/customer-picker.test.mjs` verifies zero Shipment/RetailPackage or Base UI coupling in `apps/web/features/customers/{CustomerPicker.tsx,CustomerPicker.module.css,useCustomerPickerRead.ts,customer-picker-state.ts}`, narrowed `CustomerPickerProps` without caller-overridable transport/timing/open overrides (`FIX-07`), neutral `formatCustomerResultCount` formatting including disabled-row and `vi-VN` thousands formatting (`FIX-11`), `normalizeCustomerSearchQuery` and `buildCustomerListQuery` (`status=ACTIVE`, `pageSize=20`, empty `q` omitted, Vietnamese diacritics preserved across real `createCustomerApi` + `createNexoraClient` HTTP requests), the full `PG01`–`PG16` initial + append validate-before-commit pagination matrix rejecting wrong `page`, `pageSize`, `totalPages`, `total < merged`, initial/append short terminal pages (`items.length !== total`), and empty/duplicate-only pages without leaking incoming rows (`FIX-03`/`FIX-04`/`V7-F02`), `AppendRecovery` (`"retry-page"` vs `"refresh-dataset"`) and `DATASET_CHANGED_ERROR_MESSAGE` discrimination (`V7-F01`), query-length coordinator guard (`isCustomerQueryTooLong` & `canAcceptInitialRetryIntent`, `V7-F03`), static source contract verifying `hasInvalidLoadMoreRecovery` presence and absence of any no-op `onRetry: () => {}` fallback (`V7-F06`), synchronous intent ownership and `sessionEpoch` render isolation (`CB01`–`CB09`), duplicate Vietnamese names (`Nguyễn Thị Lan`), omitted metadata bullet when `phone === ""`, `CustomerStatus.ACTIVE` eligibility, and SSR under `ToastProvider`. `apps/web/test/workspace-auth.test.mjs` re-verifies central HTTP `401 UNAUTHORIZED` auth epoch fencing and malformed payload handling (`FIX-08`). `apps/web/test/form-control-contracts.test.mjs` verifies the `#eef2f6` / `--color-border-subtle` metadata dot exception scoped to `apps/web/features/customers/CustomerPicker.module.css`.
- **Production Component & React 19 StrictMode Hook Lifecycle Chromium Acceptance**: Builds and verifies clean-source artifacts via `node scripts/customer-picker-browser-checks.mjs` (`?mode=production` inside compact native `RetailPackageDialog` under `<StrictMode>` + `ToastProvider` calling real `customerApi` over HTTP, plus `?mode=hook-harness` driving `useCustomerPickerRead` under `<StrictMode>` with non-cancellable deferred promises, `?initialOpen=1`/`?initialQuery=Lan` active-on-mount parameters, retained callback references, and `onUnauthenticated` spy counter; zero `runtimeErrors` and zero `consoleErrors`): covers closed-mount 0-fetch, StrictMode active-on-mount single initial fetches (`V7-F04`), native `<dialog>` portal containment, `CustomerStatus.INACTIVE` row disablement, separated clean 45-item complete vs `overlap-dedupe` (`39 / 60`) vs `terminal-short` (`44 < 45` `refresh-dataset`) datasets (`V7-F02`), `shrink-drift` explicit page-1 dataset refresh with `scrollTop = 0` reset and selected customer preservation without auto-polling (`V7-F01`), invalid oversized query (`> 200` chars) suppressing `"Thử lại"` then recovering on valid input (`V7-F03`), `IntersectionObserver` scroll append and manual `"Tải thêm"`, Page 3 append retry, browser wrong-page rejection without partial commit (`FIX-03`), no-progress stop, `300 ms` Vietnamese search debounce, duplicate-name selection, selected persistence across empty search and query clear, initial error retry, identical-query `sessionEpoch` reset with stale gate rejection and continuing session-2 pagination (`FIX-09`), production HTTP `401` clearing active Toast DOM (`FIX-08`), retained-callback matrices (`CB01`–`CB09` and `RC01`–`RC16` including settlement-before-commit microtask gating and mid-refresh query/close invalidation), `V7-F06` non-empty `hasAppendRetry`, `FIX-05` mid-debounce/in-flight disable/close/unmount/re-enable lifecycle, and `FIX-08` current vs stale initial/append `401` suppression. Task 01 visual parity continues to be verified via `node scripts/run-customer-assignment-modal-checks.mjs`. Foundation release and sequential run this command for Task 05 (`FIX-10`).

## Shipment Customer Assignment mutation & Retail integration verification — NEXORA-080 Tasks 03–04

Build shared exports with `pnpm --filter @nexora/shared build`, then run
`node --test apps/web/test/shipment-customer-assignment.test.mjs` for loopback SDK
transport, response validation, admission, confirmation, and error policy, plus
`node --test apps/web/test/retail-packages.test.mjs apps/web/test/retail-shipment-ui.test.mjs apps/web/test/retail-shipment-api.test.mjs apps/web/test/retail-pagination-recovery.test.mjs apps/web/test/retail-table-visual-fidelity.test.mjs apps/web/test/retail-sticky-contract.test.mjs apps/web/test/list-refresh.test.mjs`
for enabled/disabled `CustomerCell` & `RetailPackageTable` triggers, three-state
inconsistent projection suppression, nullable/recovery `CustomerAssignmentModal`
contracts, and SSR `ToastProvider` composition.

Run `node scripts/shipment-customer-assignment-browser-checks.mjs` from a clean
checkout. The runner builds the fixture, executes the production hook under React
Strict Mode with deferred POST and GET operations, then verifies source identity
and the bundle digest. The evidence JSON under
`artifacts/shipment-customer-assignment/` records case traces, payloads, settlements,
and console/runtime errors. `--allow-dirty` is for iteration and marks evidence
as non-exact. Run the existing CustomerPicker (`scripts/customer-picker-browser-checks.mjs`)
and modal (`scripts/run-customer-assignment-modal-checks.mjs`) runners for prior coverage.

Task 04 (`v10`) Retail table integration extends `apps/web/test/fixtures/retail-entry.tsx`
with isolated `fixtureMode=assignment` (wrapped in `<StrictMode>` with a
mounted `<ToastProvider>` and a same-instance workspace epoch control) plus `RETAIL_ASSIGNMENT_INTEGRATION` (`INT01`–`INT12`) inside
`scripts/retail-browser-checks.mjs` and `scripts/retail-table-checks.mjs`, exercising
production `GET /api/customers` over loopback HTTP alongside synthetic assignment
outcomes without modifying the production Shipment read/write APIs. The
[Task 05 runtime](#nexora-080-real-shipment-assignment-acceptance) verifies the
actual shipment writes and runs the existing browser suites in Foundation.

NEXORA-094 extends the controller and Retail runners with same-target completion,
original-linkage protection, automatic target-observed settlement, fresh
confirmation after a different linkage, and two independently parked Shipment
operations. Loopback HTTP distinguishes a correlated Nexora 500 followed by
an original observation from an uncorrelated 500 with the same observation.
Assert one GET per attempt, one completion notice, no POST replay
and no unrelated modal dismissal. The browser fixture verifies the row-local
recovery trigger and absence of a list-wide recovery banner. PostgreSQL
`shipment-customer-assignment.cjs` exercises a worker-ingested root with two
same-target requests and concurrent provider refresh, then checks that a fresh
same-target command preserves the entire row. The rollback fixture checks a
genuine PostgreSQL failure, safe correlated HTTP 500 and unchanged rows. The
canonical SQL suite owns the permission assertions. The centralized HTTP filter test verifies
allowlisted error codes, SQLSTATE and request ID correlation without private
exception data.

Task 04 v11 extends the existing Retail integration check with held list denial
recovery, same-instance Workspace replacement, late synthetic shipment POST,
exact payloads and receipt-to-refresh counts. The pagination Node test executes
the actual page against controlled snapshots through layout effects, before
passive effects, to cover the first denied-to-loading projection and a retained
row action during refresh. Chromium exercises the real composition with synthetic
shipment adapter calls and real loopback CustomerPicker GETs. Task 05 covers
the real Backend and PostgreSQL.

### Retail receipt integration (NEXORA-080 v12 follow-up)

`verifyRetailBrowser` runs INT13 and INT14 within the existing Chromium fixture.
Both use the real React page, controller, modal and toast provider with synthetic
shipment calls. A public Profiler callback in the development React fixture
observes the committed reconciled editor. INT13 uses that callback for a one-shot
workspace replacement before the page can consume the old receipt. A fixture
sibling's passive checkpoint gives the old commit's effects a turn before the
host renders the new epoch. The trace distinguishes the new workspace's initial
read from any old refresh and separates old focus from the intentional reopen.
The unchanged-epoch control checks one receipt refresh and confirmed focus return.
The controlled Node page-effect suite separately covers a declined exact receipt.
INT14 returns a validated assignment to B, supplies C in the reconciliation
read, fails the first list refresh, and recovers C through a read retry.
The Retail M3 JSON records commit, request, focus and toast traces. The Task 05
runtime below supplies actual Shipment HTTP and PostgreSQL evidence.

### Retail overlay cascade regression (NEXORA-080 V10-F08)

The [Task 01 modal runner](../../scripts/run-customer-assignment-modal-checks.mjs) checks the outer shell for compact assign/reassign and detail, using both orders of the compiled Shared Overlay and Retail rules. The [authenticated Retail smoke](../../scripts/retail-browser-checks.mjs) checks the actual Customers → Retail sidebar sequence in the same Next.js document, including drawer and dialog geometry. Shipment GET fixtures supply rows without submitting a customer or shipment mutation. Record the fixture and authenticated route results separately.

### NEXORA-080 real shipment assignment acceptance

Run `sh scripts/runtime-smoke.sh` with Docker, Chrome or Chromium, and the existing Retail and Carrier browser fixtures. Foundation release passes `NEXORA_SMOKE_NO_BUILD=1` after verifying its release images. The harness rejects pre-existing project resources, external storage, unsafe mounts and runtime topology overrides before starting Compose. The existing build-only CA secret override is supported. It checks container, volume, loopback endpoint and database ownership at startup and before assignment fixtures. Synchronization and live Uniship authorization are forced off.

The browser resolves both existing authenticated actors through `GET /api/auth/session`. After the empty and read-only Retail checks, it creates four synthetic customers and five Retail shipments. It allows only each declared single-row assignment POST and removes the exact fixture IDs before the later auth smoke.

| Journey  | Real verification                                                                                                                                                                                                                                                                        |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E2E01–02 | Production mouse activation, CustomerPicker reads, assign/reassign responses, persisted linkage and actor audit fields, and full reload.                                                                                                                                                 |
| E2E03–04 | A competing real assignment makes an editor stale. A database fixture transition makes a selected customer inactive. Rejected writes preserve linkage and audit fields.                                                                                                                  |
| E2E05    | Exact searches exclude foreign-owner fixtures. A controlled owner-scoped API request returns 404 and both shipments retain their linkage.                                                                                                                                                |
| E2E06    | Chromium interrupts delivery of the genuine HTTP 200 after an independent PostgreSQL read proves the write committed. The UI observes the target with one detail GET, closes the mobile editor and refreshes the list once.                                                              |
| E2E07    | Selecting the current ACTIVE Customer sends a fresh snapshot without reassignment confirmation. The genuine HTTP response is UNCHANGED with updatedCount zero. The editor closes and the entire stored row and URL query are preserved.                                                  |
| E2E08    | A fixture-row PostgreSQL constraint triggers a real safe HTTP 500 with matching request ID. The editor keeps the selected customer and shows a short error. After cleanup, one deliberate retry commits the linkage, closes the modal and refreshes the list. Other editors stay usable. |

Tasks 01–04 cover modal presentation, picker reads, controller behavior and Retail composition in their existing browser suites. Backend integration owns transaction locking, atomicity and the full authorization matrix.

Foundation release runs Tasks 01–03 using the existing frozen host install. Sequential builds Shared once on the host and uses the Retail and Carrier bundles from Docker quality. The Task 02 command, `node scripts/customer-picker-browser-checks.mjs`, builds once from clean source and verifies source and artifact digests through browser execution. Foundation preserves the modal archive, picker evidence and provenance, controller evidence and `artifacts/m3/retail-assignment-e2e.json` in `shipment-assignment-browser-evidence`. The Retail artifact retains Task 04 coverage. Both paths publish timings under the existing artifact retention and suffix conventions. The active task tracks actual timings and outstanding checks.

Reverting the Task 05 smoke and workflow changes restores the earlier verification path. Reverting Frontend code does not undo customer assignments already committed to PostgreSQL. Use authorized reads to identify affected shipments and apply corrective assignments through the existing business policy.

## NEXORA-085 Web table consumer acceptance

Run `node --test apps/web/test/customer-table.test.mjs apps/web/test/list-ui.test.mjs`,
Web typecheck, `pnpm quality` and the authenticated Customer smoke in Foundation.
Customer SSR owns the seven-column and sticky markup, identity and named
actions, v9 model IDs, accepted page ordering and denied selection. The
shared list suite retains shared layout and the isolated ResizeObserver
test. Browser checks verify the actual scroll and sticky geometry using the
existing authenticated session.

The canonical Customer presentation browser uses the seven shared tracks and
a held GET to check real horizontal scroll and the same absolute header/body
boundaries through loading and settled states. It verifies UUID order after
pager changes and a single list GET per page, and targets the disabled
checkbox label when exercising the row navigation guard. Foundation also
exercises authenticated reads, denied data, stale results and real write
recovery. The paired production-route size measurement uses matching loopback
fixture replies with a cold browser. Check emitted browser chunks and direct
load resources to verify the list engine boundary, including Customer Detail.
Keep those measurements and the dev replay receipt separate from authenticated
runtime evidence.

Run authenticated Retail regressions in Foundation for affected shared layout or
controller paths. Keep real horizontal/vertical scroll, skeleton/loaded/error
alignment, and direct versus post-navigation route checks in the browser evidence.

For a production Customer WP1 rollback, use the scoped adapter and renderer
rollback from the [WP1 closure](../tasks/completed/NEXORA-085-table-platform-wp1.md).
The WP0 comparison source and completed SPIKE evidence have retired from the
current checkout. The [original experiment](https://github.com/dinhphuquy2k1/nexora/pull/84)
remains in Git history for investigation. Production rollback preserves Customer
data and volumes and does not require reintroducing or running the experiment.

## NEXORA-091 Retail row selection acceptance

The existing Retail browser fixture exercises native mixed state, isolated
UUID identity and selection across real server-style pages. It checks pending
page controls, page-size changes, current-page select/deselect, clear-all,
search debounce and commit, status, denied/error handling, manual refresh,
session/API changes and touch/keyboard propagation to the mobile detail card.
The table CDP geometry oracle keeps the system track pinned when Actions is
hidden. Existing authenticated Release Operations scenarios retain ownership
of shipment reads and Customer Assignment/recovery verification.

The review regression toggles a fourth row after restoring committed search,
including same-value and batched input delivery. It checks legacy filter chip
removal, invalid queries, off-page retry and explicit refresh independently.
The Retail runner checks the disabled Share AX description, hover treatment
and Tab sequence. Its scale fixture uses 100 rows per page, reaches 1,000
selected UUIDs and logs interaction elapsed time and post-GC heap samples.
These measurements describe the tested browser and fixture.

The final NEXORA-091 regression invokes the actual assignment handler with
same-value and batched revert inputs. It checks retained callbacks against
draft edits, URL changes, detached and disabled controls, pending and denied
reads, and workspace/API or overlay replacement. The Retail Chromium runner
opens both assign and reassign editors after a search revert and verifies zero
shipment writes during this read-only interaction. Its Share probe dispatches
a touch event on the desktop table button. The card layout keeps its existing
action set. Physical-device and manual screen-reader evidence is tracked
separately.

### NEXORA-092 Retail visual follow-up

The shared Retail Chromium fixture checks dark and light checkbox geometry,
native mixed state, checked and mixed mark colors, disabled and focus
presentation, and the selected sticky surfaces. It checks the unlinked dot
in desktop and mobile Customer cells, and the disabled header labels against
the global selection total through the 1,000-ID case. The footer asserts
off-page counts on accepted pages, withheld breakdowns during pending and
failed reads, retry, and Clear All focus. The nine-viewport sweep checks
header and footer fit. Existing tracking, Copy, Detail, Column Picker,
touch, keyboard and authenticated Customer Assignment checks remain in
their existing runners and artifact locations.

The strict NEXORA-092 review adds distinct-ID and false-entry coverage to
the page harness. The CDP viewport sweep includes 320 CSS px and checks
reflow with 1,000 selections while keeping the pager reachable and
leaving enough room in Search for the fixture tracking code. The checkbox
assertions measure the rendered enabled boundary and white mark
contrast, keeping decorative probes separate from native state and
keyboard checks. Carrier truncation keeps the full DOM label and title.
Chromium's accessibility tree documents native states and semantics.
Manual assistive-technology verification is separate.

### NEXORA-095 Unified Shipment Sharing

Build the isolated fixture and run the Chromium acceptance:

```sh
node scripts/build-retail-fixture.mjs artifacts/shipment-sharing-fixture apps/web/test/fixtures/shipment-sharing-entry.tsx
node scripts/shipment-sharing-browser-checks.mjs
```

The fixture bundles the canonical Sharing workflow with deterministic data.
Retail uses cross-page selection and 6/63/29 counts. The Customer fixture
uses ten customers with 47 shipments, including customers with zero. The
runner checks the shared orange checkbox, outlined expiry, three-column
setting and aligned search, both entry modes, draft, preview, expiry,
isolated result/clipboard and native zoom. Its screenshots are under
`artifacts/shipment-sharing-browser`.

The dismissal regression exercises immediate configuration close from both
entries and confirms that no mutation is sent. Retail Assignment checks both
Back controls, Close, Escape and backdrop, with and without unsaved choices.
The focus and scroll checks open the confirmation at the end of the Assignment
scroller, verify the safe action and Tab order, and exercise continue and the
two discard destinations. The fixture captures the short desktop viewport,
mobile and native 200% and 400% zoom.

Round 5 uses real pointer events across the compact row and both independent
control areas. It verifies native Enter and Space disclosure, UUID-bound
expansion for duplicate names, matched header and row geometry, and search
thresholds against the unfiltered group or shipment set. The focused
fixture exercises collapsed and expanded scope confirmations, stale
context invalidation, zero, unknown and empty-fixed counts, link states
and separate effective and filtered totals. Capture ZIP comparisons from
the executable source with equivalent data, viewport and fixture clock.

Round 6 gates initial source reads at all three authenticated entry points.
The browser observes a busy originating button with unchanged bounds and
no native Sharing dialog while the request is paused. A MutationObserver
records the first visible configured modal, including its header and
footer metrics. Compare those with the settled frame, and count scoped
requests to detect a duplicate initial fetch or unintended preview.
The isolated fixture settles a cancelled reader late to verify reservation
ownership, trigger fallback, and Workspace epoch fencing. The authenticated
runner also exercises failures outside the modal, an explicit retry,
known zero, partial source, focus restoration and Assignment recovery.

Round 7 tests preparation deadline and cancellation with a deterministic clock
and a reader that can settle after cancellation. The Sharing unit suite checks
the four-GET coordinator, queued cancellation, slot release, authoritative
count reconciliation and literal Shipment search. For performance observations,
use a disposable authenticated account and the same build, browser, viewport and
network profile for the full selection matrix. Record total and distinct Sharing
GETs, peak outstanding GETs, click-to-first-configured-frame time, and any
deadline outcomes. Customer requires two GETs per customer. Retail requires one
per selected Shipment and two per distinct linked customer. Compare local and
delayed samples with the reviewed source and record the candidate SHA. These
observations are not an SLA.

The review-gate regression relinks a selected Retail Shipment during an
explicit refresh. Chromium verifies that the old configuration is cleared,
the dialog announces the changed relationship, and the original list
selection and trigger focus survive dismissal. The Sharing unit suite
checks that a temporarily missing Shipment row keeps its last accepted
linkage and that only the confirmed Assignment target advances an unlinked
row in the same draft.

The final V8 fixture revisits A after a pending B for group search and lazy
preview. It verifies that the previous A rows and group-selection action
stay unavailable until the new A settles, and that late B is ignored. A
conflicting unfiltered count removes a pending global scope confirmation.
The focused Sharing suite covers an incomplete scoped read, authoritative
zero, POST and reconciliation GET 429, unsent draft batches, and existing
unknown-outcome reservations.

The authenticated application check runs in the existing disposable release
smoke with pinned tooling:

```sh
M3_EVIDENCE_DIR="$PWD/artifacts/retail-m3" WEB_PORT=127.0.0.1:3001 sh scripts/runtime-smoke.sh
```

The authenticated run exercises Retail fixed, all and mixed scope, both
Customer entry points, cross-page selection, zero and authoritative counts,
shared preview/settings, focus restoration, missing/denied data and
session expiry. Existing Assignment checks cover expected-null writes,
partial commits and retained uncertain results. The authenticated browser
holds one disposable Assignment POST to check in-flight dismissal refusal,
then verifies that discarding a remaining draft preserves a confirmed write
and the existing unknown-outcome guard. Foundation publishes the
application screenshots in `retail-sharing-application/` within the Retail
M3 artifact. The restricted-role PostgreSQL integration uses real HTTP and
checks exact Customer filters, hidden/foreign exclusion, pagination, count
semantics and literal search. Inventory, reuse and result actions use
synthetic fixture evidence.

## Advanced Shipment Search verification

Build the API, then run the Shipment integration suite with the existing
disposable PostgreSQL setup and separately provisioned runtime role. The suite
checks actual HTTP status, exact Shipment IDs, hidden and foreign isolation,
stats, provider parser parity, date boundaries, and the retired GET route.
The authenticated Chromium checks in `scripts/retail-browser-checks.mjs`
exercise the POST request body, the Retail list, and the Sharing configuration
entry points on Retail and Customers with genuine scoped data.

Set `NEXORA_097_SEARCH_BENCHMARK=1` when running the Shipment integration suite
against a disposable database. The fixture seeds 10,000 Shipment roots per
synthetic owner, with four owners for identical single-request, same-owner
and mixed-owner workloads. Every 100th root is hidden. The data includes
skewed stages, inactive Customers, NULL weight, legacy charges, typed
provider attributes and two item names per root. The benchmark records the
first wave separately and warm p50/p95 over 20 waves per workload. It reports
adapter query counts and phase durations separately from HTTP latency,
`EXPLAIN (ANALYZE, BUFFERS)` for grouped counts, observed actor-lock wait,
and the expected timeout and recovery. For a paired GET comparison, pin and
build the base revision in an isolated checkout and set
`NEXORA_097_SEARCH_BASELINE_API` to its absolute `apps/api` path. The fixture
runs both revisions on the same synthetic database and asserts equal IDs,
pagination and stats for equivalent workloads. Candidate p95 budgets are
engineering thresholds, with no owner-approved SLA.

## Saved Filter Preferences verification

The authenticated `shipment-integration.test.cjs` suite includes the saved
preference fixture on the signed disposable PostgreSQL runtime. It checks
exact owner selection, revisions, held owner locks, session invalidation,
strict wire round trip to Search and stored data failures. DB-dependent text
validation runs against the same PostgreSQL expressions as Search. The suite
uses the existing restricted-role launcher. The migration suite verifies a
forward upgrade with authentic prior migrations. Provisioning tests repeat
grants, check denied writes and exercise worker denial. The disposable data
smoke includes a preference with a dynamic preset across restart/down-up.

For the Retail editor use `apps/web/test/retail-advanced-filter.test.mjs` for
the registry, typed values, synchronization and UTF-8 envelope boundaries.
The existing Pager and Retail Chromium runners cover drafts, field selection,
validation, focus, query commits and the behavior of old navigation links.
The shared SearchableCombobox acceptance runner verifies the other consumers
when the editor changes nested popup or Escape handling. Keep authenticated
API checks separate from browser fixture checks and the prototype captures.
Record comparison conditions, measurements and acceptance results in the
[WP4 task](../tasks/active/NEXORA-100-advanced-filter-ui.md).

Round 13 extends `scripts/retail-saved-filter-checks.mjs` for operator picker
support, exclusive linkage radios and a CNY shortcut before free ISO input.
Check the open picker with keyboard and pointer at narrow and desktop widths.
Compare selected, hover and focus states. In forced colors verify the native
fallback. Draft edits must not issue Search. Keep date entry and multi-select
checks separate from the operator presentation.

For Round 1, build Shared with `pnpm --filter @nexora/shared build`, then
run `node --test test/retail-advanced-filter.test.mjs test/retail-saved-filter.test.mjs`
from apps/web. The native suite covers ordered semantic comparison B01–B04,
navigation projection and injected SDK response, revision and byte guards.
Build the current TSX with `node scripts/build-retail-fixture.mjs` from root.
The existing Retail phase of browser-login-smoke runs
`scripts/retail-saved-filter-checks.mjs` inside its loopback fixture.
A01–A04 check identity and request counts. C01–C05 simulate concurrent
changes, unavailable records, lost replies and read failures. D01–D05
exercise draft isolation, navigation, budget, linkage and generation fences.
Only the fixture intercepts Preference fetches. Shipment list calls use
the existing synthetic adapter. The active, rename and uncertain-result
captures use the Retail evidence directory. Treat this evidence separately
from authenticated browser writes against disposable PostgreSQL.

For Round 2 build Shared as above. From apps/web run the same native cases
under both host time zones with fixed clocks in the date tests.

```sh
for zone in UTC Asia/Ho_Chi_Minh
do
  TZ="$zone" node --test test/retail-advanced-filter.test.mjs test/retail-filter-contradictions.test.mjs test/retail-filter-validation.test.mjs test/retail-saved-filter.test.mjs || exit 1
done
```

W01–W12 exercise exact ranges, excluded points, Vietnam presets, set
intersections, missing values and product opposites. VLD01–VLD12 cover
typed errors, edit replacements, stale intents, distinct values versus
wire operands and the 102400/102401 byte Search envelope. Registry
enumeration checks 13 fields and 98 operator combinations at model level.
M01–M03 check deterministic execution with frozen inputs, reuse of identity
and bounded work at 24 conditions and 300 operands. Inspect the module
imports and production call sites alongside the native suite.

Rebuild the Retail fixture and run the same Retail browser phase as Round 1.
UI01–UI04 check input-specific alerts, calendar focus, form submission,
warning removal, request counts and editing at capacity. UI05 uses D02
and D04 for stage, linkage, cancellation and confirmation. UI06 applies a
dynamic saved preset. Count Preference List and Detail separately from
Shipment Search and verify that edits send no preference write. Capture
`retail-filter-error` and `retail-filter-warning` in the M3 evidence
directory with the existing viewport matrix. These fixture checks exercise
the mounted editor. Report authenticated HTTP, PostgreSQL and visual
acceptance separately.

Round 3 uses the same four native files in both time zones and the same
Retail browser phase. Run the rebuilt fixture through
`verifyRetailBrowser` in `scripts/browser-login-smoke.mjs`. The fixture
build alone does not exercise the editor. In the saved-filter checks:

- M07–M08 use synthetic paginated Customer List responses, delayed successes
  and errors, mixed UUID casing, a session switch, removal on the last page
  and two rejected page selections at the limit. Hold the response until
  checking that old rows are unavailable. Inspect the native indeterminate
  property as well as the selected count.
- M09 and E05 verify original indexes, keyboard inspection, hidden warnings
  and the 24-condition boundary. Include repeated saved literals in the
  native formatter tests. The 98 registry pairs are model cases.
- M10–M12 check real textarea input, preserved codes, date clear focus,
  a controlled Vietnam midnight, and exact price strings. E01 and E03 cover
  linkage and composite saved data. E02 uses D02. E04 combines the stale
  editor, late lookup and D05 Search cases. E06 covers keyboard and outside
  dismissal, linked errors and console exceptions.
- Count Search separately from Customer List and Preference List, Detail
  and writes. Draft-only interactions issue zero Search or preference writes.
  A changed valid query issues one Search. Count explicit saves separately.

Compare the same synthetic states in the reference and application using
Chromium with Inter at 1440×900 and 390×844, DPR 1. Record zoom or reflow
checks separately. Keep reference differences, authenticated HTTP evidence
and fixture results distinct.

Round 4 runs in the same fixture and native suite. Rebuild with
`node scripts/build-retail-fixture.mjs` before the browser phase.

- K01–06 check the native focus target after paint, first input, Tab,
  Enter, composition, dismissal, chip replacement and linkage confirmation.
  Run the Pager and Filter acceptance and SearchableCombobox checks as well.
  The Retail editor starts at tracking input. Carrier keeps its select.
- S01–05 combine native Vietnamese label and group matching with mouse,
  keyboard and composition in the real combobox.
- P01–06 require separate V01–20 reference and actual evidence. P04 also
  drives the narrow Customer picker with a long synthetic name.
  R01–03 and R05–06 cover edge placement, breakpoint and landscape changes,
  hit tests, 24 conditions and refresh. Allow one CSS pixel for rounding.
  For R04 use browser zoom at 100, 125, 150 and 200 percent. Record outer
  and inner widths and visual viewport scale. Tab through Customer, date,
  batch and a modal. Record physical keyboard testing separately from resize.
- U01–06 and L01–07 use the existing Retail harness. Hold List, Detail and
  Customer reads, check duplicate names by ID, dialog targets and focus,
  and fail page three after two successes. Click retry twice and assert
  List pages 1, 2, 3, 3 with no duplicate records. Check Shipment timeout,
  service unavailability, retained criteria and disabled bulk actions.
  Rerun C01–05 and D01–05 for revision, reconciliation, epoch and stale
  result coverage. Separate fixture fault injection from HTTP verification.

Round 5 adds characterization checks to the same WP4 commands. Run
`node --test apps/web/test/retail-shipment-api.test.mjs apps/web/test/retail-pagination-recovery.test.mjs`
for deferred A1 → B → A2 publication across API and session changes and
the page VM. In both native time zones, VLD01 restores valid drafts for
all 98 supported pairs. A5 checks defaults and operator transitions. D5.4
checks frozen inputs, Map entries and a fixed clock. VLD12 and C05 measure
Search, Create and Replace envelopes with injected transport.

Run the rebuilt Retail phase of `scripts/browser-login-smoke.mjs`.
The following steps in `scripts/retail-saved-filter-checks.mjs` use
`verifyRetailBrowser` and its loopback synthetic data. Count dispatches
after initial load and distinguish these from authenticated HTTP.

- RETAIL_A5_G01_G04 checks blur priority, caret continuity, cancellation,
  Apply, retired URL filters, history and reload.
- RETAIL_B5_STALE_CONFIRMATION and RETAIL_B5_LABEL_ADMISSION check stale
  intent, duplicate edits, shared IDs and metadata isolation.
- RETAIL_C5_DETAIL_LIFETIME and RETAIL_E5_LIST_DETAIL hold concurrent reads,
  release the stale Detail first and check ambiguous Delete reconciliation.
- RETAIL_E5_BOUNDED_EDIT mounts 24 clauses and 300 operands and rejects a
  301st operand without dispatch. RETAIL_C5_DRAFT_G06 checks a modal draft
  across page navigation and applies independently sized Unicode requests
  at the Search byte boundary through the live query guard.

For final acceptance, RETAIL_C5_DETAIL_LIFETIME releases both success
and 503 from an obsolete Detail while the replacement is pending. Check
the busy state, absence of alerts and which record initiates Search.
RETAIL_SAVED_D05 checks the complete dispatch sequence after the workspace
change, including a new quick filter and browser Back and Forward. In the
Shipment hook tests, Badge retention fences also changes the quick filter
or advanced criteria alone. Only badges may retain old statistics during
that load. Verify timeout, same-request retry and authoritative zero.
Separate Preference status mapping from Workspace UNAUTHORIZED handling.

Round 12 covers all six stages, labels and tab mappings in the Retail
advanced filter tests. Run the Saved API tests against List, Detail, Create
and Replace. Pair malformed stage, Customer UUID and preset values with valid
controls using the same envelopes. Keep separate literal tracking values,
decimal spelling, revision, metadata and HTTP status checks.
RETAIL_R12_OPTIONS compares both Customer status presentations and the six
stage choices, including UNKNOWN with both set operators. RETAIL_R12_READ
verifies whole-response rejection, user retry and a late malformed Detail.
RETAIL_R12_WRITE corrupts only a successful fixture response after the write.
Check failed inspection, successful readback and no automatic replay or Search.
Separate those synthetic failures from authenticated Search and revision
conflicts. Compare immediate and delayed 409 focus and both directions of
Saved result filtering after load separately from typing during loading.

For Round 11 build Shared before testing its shipment subpath.
`packages/shared/test/shipment-search.test.mjs` checks the independent
ordered 13-field, 98-pair matrix, 20 named operators, presets, quick filters
and limits. Compare field and menu order as well as API normalization.
Run the Retail tests in UTC and Asia/Ho_Chi_Minh. Check exact intersections
separately from substring opposites, warning indexes, inclusion versus
exclusion under unlinked, draft transitions, currency and legacy Saved
round trips. RETAIL_R9_COUNTER also checks rejection of an embedded NUL.
Keep trim and code point counting separate from Search UTF-16 lengths
and the serialized UTF-8 envelope. Run contracts:check for SDK parity.

Round 10 adds RETAIL_R10_REMOVE_FOCUS for keyboard removal with a hidden
successor, expanded tail, middle, first and sole clause. Check the actual
focused button and one Search per deletion. RETAIL_R10_EMPTY applies a
contradictory saved query with FIXTURE-EMPTY and checks the guidance
before and after a pointer removal. The fixture keyword supplies zero.
Verify the real intersection separately with the authenticated sequence
below. retail-list-state.test.mjs covers warning precedence and recovery.
RETAIL_R9_LIST also checks initial and retry success with a single match
while typing. Compare input position, focus, query and caret and type
another character after the response.

Round 9 extends the same Retail browser fixture. RETAIL_R9_CUSTOMER
checks compact and full Customer names, keyboard and pointer access,
mixed page selection, Pager hit testing and unchanged Search counts.
RETAIL_R9_JOINS checks visible conjunctions with keyword and quick
criteria through 24 clauses. RETAIL_R9_LIST holds and releases page
one to check the search position, caret and retry. RETAIL_R9_FREIGHT
checks range previews without coercion. RETAIL_R9_COUNTER checks a
single-line count, Unicode boundaries and Enter submission.

Measure initial Saved responses within the same opening, keeping the
viewport fixed. Check the last Customer page after scrolling at 768.
Compare the 24 states against the Round 8 captures at both sizes.
Capture authenticated Search rows and totals for 10–15 kg, adding
a lower bound above 20 kg, removing that clause and then intersecting with 12–18 kg.
Read back identical and trimmed Rename PUTs separately from two-session
revision conflicts. Never treat fixture totals or a simulated keyboard
as authenticated results or physical phone evidence.

For Round 8, RETAIL_R8_WARNING_SCOPE checks a single impossible bound
and isolation of the linkage footer. RETAIL_R8_PRESENTATION checks
narrow toolbar alignment,
native keyword clearing with linkage, literal tracking limits, decimal
feedback, partial page selection, keyboard access to the inner Pager,
cancel safety, name length, repeated rename conflicts and stale revision
reads across a session change. S01, M08–M12,
UI02–04 and Saved C01–03 also assert field navigation, linked range
labels, clause separators, warning semantics and confirmation intent.
Compare the ZIP, before and candidate pairs for all 24 states at 1440
and 390. Add 375 before and after the revision read. Stress the right
edge separately from initial focus. Check real browser zoom through 200%.
Record authenticated Search payload, returned total and displayed count
for incompatible and overlapping ranges. Verify persisted revisions by
readback. Keep physical IME results separate from Chromium emulation.

Keep the earlier WP4 checks. Compare screenshots at matching data, Inter,
DPR and viewport, recording browser zoom independently from emulation.

Use `node scripts/provision-cluster-smoke.mjs --suite=shipment-worker` for
the signed Shipment and observation suites. The Shipment suite runs
`node --test integration/shipment-integration.test.cjs` from `apps/api` with
the built API, a disposable database and real runtime-role authentication.
Replay tests measure compact UTF-8 serialization at 102,400 and 102,401
bytes, send valid UTF-8 and UTF-16LE bodies over HTTP, and compare Search
results at the same evaluation time. They check validation and transport
responses, unchanged rows after failed writes, and fail-closed Detail/List
with explicit revision-based recovery. The recovery matrix also covers
unsupported versions, invalid metadata and unaffected pages.

The lock tests observe blocker PIDs in PostgreSQL for same-owner Preference,
Search, Assignment and logout requests, and complete different-owner Search
while an exclusive Preference table lock is held. Hold the actual user-row
lock through the logout timeout to verify the safe error, intact sessions and
cookie, exact-session retry, and best-effort expired-session cleanup.

Run `NEXORA_098_PREFERENCE_BENCHMARK=1 node scripts/provision-cluster-smoke.mjs --suite=shipment-worker`
to measure representative pages, maximum operands and
conditions, mixed and near-budget Unicode pages, and four concurrent List
requests. The runner reports client HTTP latency through JSON decoding,
response bytes, adapter statement counts and elapsed SQL calls including
driver work, normalization, transaction time, owner-lock query/hold time and
Node RSS sampled every 10 ms in the combined API and test process. Lock wait
includes execution and driver time for the lock statement. Correctness and
database snapshots run outside the timed samples. The same flag measures
first, final and out-of-range pages at 100, 1,000 and 10,000 scoped rows and
records storage and representative `EXPLAIN (ANALYZE, BUFFERS)` plans for
count and ordered reads.
