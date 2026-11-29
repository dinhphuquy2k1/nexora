# NEXORA-068 — F06 development restart recovery

## 1. Metadata

Task ID: NEXORA-068
Classification: SIGNIFICANT
Documentation Impact: REQUIRED
Plan revision: rev-2026-11-29-live-manual-sync-v3
Reviewed HEAD: 076972d614db9c6f3c1a9d541157cc10458cac57
Base main: f6219f2cbcc4d78de1cdc41825c2c5fcee0715e9
Branch: feat/uniship-live-manual-sync-acceptance
PR: 68

## 2. Scope

Only F06: preserve actual API restart while avoiding unintended dependency startup
in its recovery wait. F01–F05, Carrier UI/backend, Sync, mapping, public contracts,
Compose definitions, Turbo, workflow, timeouts and existing security assertions stay.
No owner runtime/configuration/data/credential operation, live request/job or backup.
No new task/branch/PR. Keep task PARTIALLY VERIFIED and warehouse acceptance NOT RUN.

## 3. Canonical owners

Read routed AI governance and ADR009; testing section NEXORA065, setup/configuration/
deployment and completed065/066 evidence. Existing testing documentation owns the
shared-dist/watcher rule and separate restart versus explicit-Origin recreate.
Active068 records evidence. Immutable v1/v2 remain unchanged; v3 binds raw bytes.

## 4. Read-only evidence and confidence

The13 specified runtime/orchestration files are byte-identical between mainf6219f2
and candidate076972d. Failed Foundation46162656341/job141033229315 attempt1 checks
merge8132deeb28323d0eb71260107865d9d9098529b8. At2026-11-28T16:18:06.288Z API restart
finished;16:18:07.726Z dependencies started while API was already running; it exited
16:18:19.728Z, followed by migrate/db-runtime. At16:19:48.844Z fixed diagnostic shows
API unhealthy/no listener, postgres/worker/web healthy. Failure precedes probe/MFA.

Historical base Foundation46150741263/job140996630176 PASS also starts dependencies
13:59:37.768Z–13:59:49.774Z after API restart13:59:36.334Z. This proves an unwanted
shared startup sequence predates the UI diff and is present even in a passing run;
it does not prove a deterministic failure or a specific watcher/file/process race.
Dev-entrypoint dependencies runs frozen install and API dependency builds with write
mounts to the same dist/dependency volumes as running watchers. Exact unhealthy
child-exit/file timing is unavailable. Fix the directly evidenced orchestration
defect; do not promote that mechanism hypothesis to a fully proven process cause.

## 5. Reuse audit

| Field                    | API-only recovery and evidence                                                                                                                                                     |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Component                | Local prerequisite function and restart-only wait                                                                                                                                  |
| Existing implementations | scripts/dev-smoke.sh explicit-Origin precheck/no-deps; scripts/smoke-checks.mjs verifyDevSmokeDependenciesReady; compose.dev.yml shared volumes; scripts/dev-entrypoint.sh rebuild |
| Domain owner             | Disposable development smoke infrastructure, not application behavior                                                                                                              |
| Reuse alternatives       | New readiness framework, disable health/MFA, retry/delay, reuse existing helper and no-deps pattern                                                                                |
| Selected approach        | Extract unchanged inline prerequisite check; call before restart and recreate; add --no-deps to restart wait; collect fixture-only ID/StartedAt markers before/after for proof     |
| Rationale                | Prevent rebuild writers during API-only recovery without touching production services or acceptance strength                                                                       |
| Risks                    | Missing prerequisites, accidental recreate, unproven Docker race claim, leaking runtime data                                                                                       |
| Verification             | Existing helper negative cases and phase-scoped structure tests; shell syntax; hosted real marker/probe/MFA/HMR/drift/data receipts                                                |

## 6. Alternatives

No force-recreate instead of restart, no timeout increase/retry, no continue-on-error,
no new smoke harness or service. No production entrypoint or provider change. Runtime
markers are assertions in this existing disposable script, not a readiness framework.

## 7. Selected design and interfaces

Extract verify_runtime_dependencies_ready using the unchanged existing Node helper
invocation. In RESTART_RECOVERY: precheck, capture selected container ID/StartedAt,
compose restart api, compose up -d --no-deps --no-build --wait --wait-timeout180 api,
compare markers, probe_runtime, unchanged post-restart MFA check. Recreate keeps
precheck, --no-deps --force-recreate, runtime probe and explicit-Origin assertions.

Markers cover api, postgres, sync-worker and all five one-shot prerequisite services.
Print only fixed DEV_SMOKE_RESTART_VERIFICATION booleans: API same container and new
StartedAt, unchanged prerequisite starts, postgres and Worker unchanged. Never print
raw inspect/ENV/process cmdlines or credentials. Temporary marker files are only
owned disposable diagnostics cleaned by the existing trap. No state backup/copy.

## 8. Security and concurrency

Precheck fails closed on missing/failed prerequisites. API remains real restart;
no dependency rebuild or other-service restart is permitted in that phase. Existing
Turbo child/listener/role/environment probes, session/enrollment preservation,
fresh TOTP/admin assurance, replay, Origin/Host, HMR/drift/data checks remain intact.
Keep180seconds. No healthcheck, key, ENV, grants or persistence mutation changes.

## 9. Compatibility and DDD

No business feature/aggregate/port/DTO or dependency. Existing isolated smoke fixture
retains synthetic configuration and cleanup behavior; do not execute in owner stack.
Only script, existing tests, testing docs, task and new snapshot change.

## 10. Verification-first plan

Baseline and candidate dynamic local Docker reproduction NOT RUN: daemon29.9.2 and
Compose2.40.3 available, only PG17.11 image,74MiB free versus required tooling/images/
disk. Do not build or fabricate a smoke PASS. Compare existing main PASS and failed
candidate logs as historical evidence, not a controlled local reproduction.

Before script edit, extend existing smoke-checks test for every missing/failed
prerequisite, exact phase order, precheck before restart, no-deps wait without
force-recreate, separate guarded recreate and retained probes/MFA. Capture structure
RED then GREEN; it proves orchestration structure, not elimination of a Docker race.
No helper algorithm change. Run requested smoke/probe/runtime tests, sh -n, pinned
static/contract/governance checks; local root build can remain constrained by known
disk, use required hosted canonical quality honestly. Final Foundation must execute
all phases through HMR/drift/data; raw fixed marker and security receipts required.

## 11. Governance and delivery

Format then hash v3; bind task/PR before tests/code. Preserve old FAIL rows including
Preflight46159270100, Foundation46159270149/46162656341 and ENOSPC. Independent
read-only review; final source/actual merge/run/job/attempt/step receipts in PR body,
no self-referential commit. No old-candidate blind rerun or optional stress suite.

## 12. Stop conditions

After three unresolved attempts, stop/replan. If final CI fails, record exact phase
and diagnostics, never weaken health/probe/MFA/timeout/assertions to force success.
Do not infer UI causality or fully proven watcher race from source/shared mounts or
one green run. Leave unsupported root-cause detail explicit. No merge.
