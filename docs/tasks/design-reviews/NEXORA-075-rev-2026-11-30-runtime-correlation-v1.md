# NEXORA-075 — Development runtime correlation before causal fix

## 1. Task metadata and classification

Task ID: NEXORA-075
Classification: SIGNIFICANT
Plan revision: rev-2026-11-30-runtime-correlation-v1
Reviewed baseline: 7c2f3bc05e0754ea5ae067246b8892163ecca45d
Documentation Impact: REQUIRED

Branch fix/development-runtime-recovery from verified origin/main; same existing
first documentation-only072 closure da72a92 fast-forwarded, no UI production commits.
Owner explicitly authorizes separate runtime investigation/causal fix in latest
List Loading/Refresh directive.075 unused,073 reserved, no open hotfix PR. This v1
selects bounded diagnostic implementation only; causal implementation is an open
PLAN ISSUE until correlation identifies the cause, then record a causal revision.

## 2. Requirements and boundaries

Determine serving child generation/listener/compiler/output/HTTP correlation around
exact existing API-only restart/recreate. Keep existing security single assertions,
no-deps prerequisites, Worker/DB custody, HMR/drift/persistence and Foundation routing.
No UI code, authentication policy, contract/schema, external provider call, new
dependency, privilege, timeout/sleep/retry, owner data operation, backup/reset/prune
or merge. No causal fix inferred merely from a green run or temporal healthy status.

## 3. Governance and canonical owners

AGENTS/AI entry, ADR009 and repository review skills apply. Read current main runtime,
setup/config/testing, API package/tsconfig/main/health, Compose/Turbo/entrypoints,
process probe/tests, dev smoke/MFA/checks and Foundation. Existing074 investigation
on the UI branch and native four historical job logs are evidence, not causal proof.
Runtime/testing/setup own eventual lifecycle facts; task/PR own hypotheses/receipts.
Do not document unimplemented watcher architecture. New task stays active.

## 4. Inventory and actual baseline

API dev concurrently runs tsc-watch and node-watch over existing dist. Shared/database
watchers share output volumes. Dependency initializer builds before applications;
068 guards prevent prerequisite rebuild on API-only restart/recreate. Existing probe
excludes watch supervisors, owns socket/PID matching, post-environ re-verification,
strict ENV/role custody and bounded transient waiting. It returns booleans only,
not future generation stability. Dev smoke keeps private fixtures and sanitized
failure telemetry, withholding raw logs. Existing generic child teardown supports
bounded TERM/KILL cleanup. No reusable compiler/child correlation collector found.

## 5. Mandatory reuse audit matrix

| Component                   | Existing implementations                                                     | Domain owner                | Reuse alternatives                                                    | Selected approach                                                                                                                | Rationale                                                                      | Risks                                                              | Verification                                                                     |
| --------------------------- | ---------------------------------------------------------------------------- | --------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| Process observation         | scripts/dev-runtime-environment-probe.mjs /proc args/socket helpers          | Test runtime infrastructure | Duplicate scanner, debug endpoint, extend existing helper             | Add allowlisted observation export using existing socket/process predicates; read start ticks/cwd category, no environ           | One actual-child/socket owner implementation                                   | PID reuse, short transitions, permissions                          | Fake-proc tests and native bounded samples with no secret fields                 |
| Compiler/output correlation | dev-smoke existing private work area, Compose logs, API/shared/database dist | Test infrastructure         | Raw logs, permanent production supervisor, bounded filtered collector | Bounded private collector for fixed compiler/watch/app-start categories plus dist mtime/count transitions and process generation | Observe before choosing causal lifecycle change                                | Timing perturbation, unavailable exit signal, missing short events | Privacy/limits/parser tests, exact canonical smoke on existing Foundation runner |
| HTTP500 origin              | dev-mfa-http-smoke requests/checks, standard API envelope                    | Test infrastructure         | Raw response logging, auth retry, closed envelope classifier          | On failed500 only inspect bounded clone and emit fixed status/envelope classification; original response/assertion unchanged     | Distinguish API ErrorFilter from proxy transport without body/credentials      | Fake response shape, body limits                                   | Pure classification tests; native exact single assertion                         |
| Orchestration/cleanup       | dev-smoke phase functions/private temp/traps; browser-teardown helpers       | Test infrastructure         | New workflow/sidecar versus existing harness                          | Start/stop collectors around existing restart/recreate, before health wait where possible; bounded deadlines and owned cleanup   | Canonical isolated environment already authorized; no mandatory routing change | Orphans, partial trace after container replacement                 | Signal/limit/cleanup tests; native step outcomes and evidence                    |

## 6. Interfaces and selected diagnostic design

Observation fields are closed: observedAt, serving child PID/startTicks/listener bool,
watch supervisor identity, compiler category(API/shared/database)/identity, counts,
compiled JS/JSON file-change counts/latest mtime by category, availability/drop summary.
No raw paths/cmdlines/environment/file content escape. Sampling records transitions
with a bounded interval/deadline and event cap, not a readiness condition. Missing
observations/exit codes stay unavailable, not inferred. Reuse current probe predicates;
existing readiness verification behavior remains unchanged.

Filtered Docker log events admit only timestamps, fixed compiler start/success/failure,
watch restart/run failure and API started/startup_failed categories. Bound line length,
buffer/event counts and lifetime; no raw stdout/stderr retained. Collectors use
existing Compose arguments/override and own child processes; signal/exit cleanup
uses bounded existing teardown. No service/container topology changes.

Failure HTTP clone classification emits status, JSON-envelope booleans and closed
code category only; no message/requestId/header/cookie/body/URL. No request retry,
consumption of the original response body, changed status expectation or exception
masking. Root failure remains authoritative if collector is unavailable.

## 7. Temporal/evidence contract

Report observations as sampled/sequential, with explicit missing fields and dropped
counts. Match compiler completion/output writes/child transition/listener loss to
probe and original HTTP assertion times. Healthy is a prior observation, not a
promise. Do not call all four historic failures identical. Preserve native failures,
exact source/base/merge/run/job/attempt and raw fixed diagnostics (sanitized).

## 8. Alternatives and rationale

Reject another PID/port-only readiness probe, arbitrary stability sleep, repeated
successful health polls or security retries. Avoid writer/supervisor redesign until
cause proven. Bounded existing-harness diagnostics are the smallest prerequisite
in the current environment; a separate CI workflow or altered topology is unnecessary.
If initial emit is proven causal, a coherent completed-generation boundary needs
its own selected design before code, not tsc-plus-concurrently speculation.

## 9. Domain/security/persistence invariants

Pure technical test diagnostics: no new aggregate/use case, DB write, repository,
public DTO or runtime debug endpoint. Keep server/Worker restricted roles, key/ENV
custody and actual socket ownership. Collector never reads /proc/environ or secret
files; test private output mode0600/umask077. Diagnostics are not authentication or
readiness authority. Do not print private fixture, tokens, MFA material or addresses.

## 10. Verification-first and regression

Before causal code, unit tests validate observation filtering/start-tick identity,
line parsing/secret exclusion/drop bounds, HTTP clone classification and child cleanup.
Current process/environment/security suites remain. Existing full Foundation on a
separate PR runs actual disposable dev-smoke with exact sequence and diagnostics;
no local host smoke is substituted for Docker. Inspect allowlisted trace and decide
which hypotheses are supported, excluded or unconfirmed. At most three unsuccessful
investigation corrections before re-plan; no blind CI rerun. Then causal revision,
meaningful regression, canonical dev smoke/full quality/independent review as required.

## 11. Environment and ownership

Pinned Node24.19.0/pnpm10.34.6. Local Docker available but only postgres17.11 image;
root43MiB, memory~8GiB available/CPU3. Cannot build canonical tools image within that
disk. Worktree/test output in SHM, no owner asset deletion. Use existing authorized
Foundation runner for canonical reproduction. No backup, reset or sysctl/capability
change. Retain compact allowlisted text in task; media/raw logs stay outside Git.

## 12. Plan readiness and open issues

Diagnostic plan ready before source/tests. Root cause UNCONFIRMED, runtime causal
fix NOT IMPLEMENTED. Exact ten owner questions (child restart/generation, writer,
emit timing, listener/HTTP500 source, DB/storage/resources/isolation and clean-main
reproduction) must be answered from evidence before selecting fix. Missing short
transition or exit status requires an explicit limitation, not invented certainty.
Owner alone merges hotfix; UI PR73 later merges main and runs fresh complete CI.
