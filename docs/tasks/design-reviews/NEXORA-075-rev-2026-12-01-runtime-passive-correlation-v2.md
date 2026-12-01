# NEXORA-075 — Passive runtime correlation, revision 2

## 1. Task metadata

SIGNIFICANT. Documentation Impact REQUIRED. PR #74, branch
`fix/development-runtime-recovery`. Reviewed source
`59b0647dec76aa638f90aad0178e2f75e1f68466`, base
`7c2f3bc05e0754ea5ae067246b8892163ecca45d`. Date 2026-12-01 (Asia/Saigon).

## 2. Requirements and scope

Account for post-readiness listener loss on API-only restart and recreate.
Establish whether the first emit of any of the three compiler owners can replace
the serving child. Attribute any captured original request failure independently.
Keep Chromium work in PR #73. Exclude production shutdown changes unless an
independent transport failure supports them.

## 3. Canonical owners

ADR-009 governs evidence and review. Runtime and setup own Development lifecycle.
Testing owns smoke commands and trace contracts. The task and evidence records own
provenance, decisions and verification status.

## 4. Inspection and previous evidence

Searched Compose commands, package dev scripts, Turbo tasks, compiler/output
sampling, the actual child probe, request helpers and readiness/shutdown entrypoints.
Round 1 captured first emits after ready200, three watcher restarts and absent
listeners; diagnostic Host rewriting invalidated its proxy observations. Round 2
held a child with no listener and observed Docker unhealthy before MFA; persistent
diagnostic connections can perturb shutdown. Round 3 used connection close and
passed native Development, release, static and Foundation. It still sent extra
requests. Historical failing requests lack a same-request boundary attribution.

The three watch commands date to bootstrap 7497382. Commit 037986e added expanded
MFA/recovery assertions on 2026-11-27. PR #70 changed Foundation scheduling and
caching; its merge did not change those watch commands. PR #74 has the same
application and compiler source as main. CI/load as a trigger remains open.

## 5. Reuse audit

| Component           | Existing implementation                                                                                                                | Domain owner        | Reuse alternatives                                          | Selected approach                                                 | Rationale                                                    | Risks                                                         | Verification                                                                |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Runtime observation | `scripts/dev-runtime-environment-probe.mjs#observeDevelopmentRuntime`; `scripts/dev-runtime-correlation.mjs#observeDevelopmentOutputs` | Test infrastructure | Active sampler or process/output-only collector             | Reuse passive projections without synthetic HTTP                  | Remove extra HTTP connections from the experiment            | Sampling can miss brief transitions                           | Child identity, listener and output timeline with dropped-record accounting |
| Compiler lifecycle  | `compose.dev.yml`, `turbo.json`, three package dev scripts                                                                             | Development tooling | One-shot build, initial watch barrier or scoped coordinator | Leave startup unchanged in the comparison; select fix on evidence | Identify actual emitter before introducing a new owner       | TypeScript dependencies may compile against an old generation | Delayed real emit in each of API, shared and database                       |
| Process lifecycle   | Node watch in `apps/api/package.json`; `scripts/browser-teardown.mjs` fixture helpers                                                  | Development tooling | Retain Node watch or add coordinator                        | Retain Node watch for baseline; reuse fixture teardown            | Preserve serving and termination behavior during observation | Lost child exit data; orphaned collector                      | PID/start ticks and owner-scoped signal/exit tests                          |
| Original HTTP       | `scripts/dev-mfa-http-smoke.mjs#verifyDevelopmentMfa`, `verifyDevelopmentOriginHost`, `scripts/smoke-checks.mjs#hostStatus`            | Smoke harness       | Extra health requests or metadata on original requests      | Observe only original request boundaries                          | Preserve connection and assertion behavior                   | A status by itself cannot identify upstream origin            | Same-request status, timing and closed error category with privacy tests    |
| Shutdown            | `apps/api/src/http.ts` Nest bootstrap; Node server close                                                                               | API infrastructure  | Leave behavior or fix a proven boundary                     | Preserve while testing without added connections                  | Existing observation has a plausible observer effect         | In-flight requests and pooled upstream sockets                | Held-request bounded experiment only if trace implicates shutdown           |

## 6. Alternatives and stop conditions

Another connection-close sampling run cannot remove the observer's new traffic.
A one-shot prebuild followed by emitting watchers can recreate the same initial
writes. File existence, output age and fixed sleeps cannot establish compilation
success. Production force-close would alter request semantics.

Budget one isolated baseline comparison on main and one on PR #74 with the same
passive measurements, plus a focused delayed-emit characterization when feasible.
Stop on unavailable prerequisites, invalid traces or lack of discriminating
evidence. Open a causal design only when its boundary is established. Use the
existing Foundation workflow for a verified candidate source.

## 7. Selected observation design

Correlate bounded compiler status and per-owner output counts with child PID/start
ticks, listener ownership and original existing request outcomes. Use wall-clock
timestamps for correlation and monotonic durations for elapsed time. Distinguish
API envelope, proxy upstream failure, accepted-before-close and pooled-connection
cases only when observed metadata supports the distinction. Sample gaps and
incomplete traces remain unknown. No business-domain modeling applies.

## 8. Security and concurrency

Allowlist phase, status, timing, writer category, child identity, listener state
and bounded error classes. Exclude environment, addresses, headers, raw logs and
payloads. Preserve one-shot assertions and production trust boundaries. Use only
disposable project volumes and isolated ports, with frozen installation and
unchanged Worker/PostgreSQL/prerequisite identity across API recovery.

## 9. Compatibility

The observation requires no API, schema, SDK, persistence, Compose service
topology or security-policy changes. Any later lifecycle fix must preserve HMR,
frozen dependency drift, real ready checks and failure on invalid configuration.

## 10. Verification-first

Verify parser/privacy/ownership and no-request behavior before a canonical run.
A causal candidate requires RED on the original entrypoint for the specific
lifecycle invariant, GREEN with the same shipped entrypoint, and proof of failure
handling, post-start edits, restart/recreate and owned child cleanup. Then run
canonical Development and capture exact-source Foundation and independent review.

## 11. Governance

This revision does not inherit a prior design review outcome. The immutable v1
digest was verified. Record this revision's formatted raw-byte digest in the
task and PR metadata when publishing it.

## 12. Open plan issues

Historical MFA/Origin 500 boundary, independent shutdown, multiple writers versus
sequential initial emits, and CI resource sensitivity are unresolved. Browser
startup has separate evidence and acceptance in PR #73.
