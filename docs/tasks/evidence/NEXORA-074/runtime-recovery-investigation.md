# R01 — Development recovery read-only investigation

Date2026-11-30. Reviewed PR73 sourcece741e14ceb2aa46b582b97ef52498c1c2b601aa,
main7c2f3bc05e0754ea5ae067246b8892163ecca45d. No open hotfix PR at inspection.
No runtime implementation is authorized by this UI remediation directive; no hotfix
branch/task/PR was created.073 remains PLANNED. This is an open PLAN ISSUE, not a
claim that all historical failures share a root cause.

## Evidence

| Claim                                                    | Evidence                                                                                                                                                                                                                     | Date       | Result |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Main API restart HTTP failed after successful probes     | Run46258878016 attempt1/job141333722200, push source/actual checkout7491e61f1064325d741185fd16146bf4a96f9608; RESTART_EXISTING_MFA_SESSION expected200/actual500                                                             | 2026-11-29 | FAIL   |
| PR71 API restart health wait failed                      | Run46262172215 attempt1/job141344093904, source1eadd5068bdb3236d6239a7904350bedde491923, checkout02c82d20df14a23126e8e5d13b31e9a33e1e8b33 merge into7491e61; API unhealthy after restart, before post-restart HTTP assertion | 2026-11-29 | FAIL   |
| PR73 explicit Origin HTTP failed after successful probes | Run46338953275 attempt1/job141586144138, sourcece741e1, checkout5f41ad91acbffd7b6ef62e6b020e37a83302c921; EXPLICIT_ORIGIN_REPLACEMENT expected403/actual500                                                                  | 2026-11-30 | FAIL   |
| Existing process/environment regressions remain intact   | Pinned Node24.19.0: node --test scripts/dev-runtime-environment-probe.test.mjs scripts/runtime-environment.test.mjs; executed local2026-11-30, all passed; unit/contract evidence only                                       | 2026-11-30 | PASS   |

Run URLs: <https://github.com/dinhphuquy2k1/nexora/actions/runs/46258878016>,
<https://github.com/dinhphuquy2k1/nexora/actions/runs/46262172215>,
<https://github.com/dinhphuquy2k1/nexora/actions/runs/46338953275>.
Original job logs were read through GitHub; only allowlisted assertions/timestamps
are retained here. No raw service logs, addresses, credentials or auth bodies.

## Correlated historical observations (UTC)

| Sample          | Healthy      | API probe success | Worker probe success | HTTP assertion failure        | Later failure telemetry                                                                  |
| --------------- | ------------ | ----------------- | -------------------- | ----------------------------- | ---------------------------------------------------------------------------------------- |
| Main,2026-11-29 | 12:02:13.842 | 12:02:16.658,19ms | 12:02:16.892,1ms     | 12:02:17.106, expected200/500 | 12:02:18.485: running/healthy, listener false, live/ready500                             |
| PR71,2026-11-29 | Wait failed  | Not reached       | Not reached          | Not reached                   | 12:38:49.096: running/unhealthy, listener false, later live/ready200 and DB/storage true |
| PR73,2026-11-30 | 02:24:42.497 | 02:24:42.736,5ms  | 02:24:42.969,1ms     | 02:24:43.449, expected403/500 | 02:24:44.738: running/healthy, listener false, live/ready500                             |

Main restart verification emitted all six booleans true: same API container/new start,
unchanged prerequisites/PostgreSQL/Worker. PR73 also passed restart/session assurance
before its later recreate phase. Preserve these facts; the old prerequisite-rebuild
cause from task068 does not explain this new sequence by itself.

API-success to failed HTTP is about448ms on main and713ms on PR73. API-to-Worker
reported successes differ by234/233ms, including exec/collection overhead; Worker
probe itself reported1ms. No PID/start-tick, compiler emit, child exit or listener
transition timestamps were retained. Health/listener/HTTP are separate observations,
so PR71 listener false followed by HTTP200 is not a contradiction or atomic snapshot.

## Source audit and hypothesis limits

- `scripts/dev-smoke.sh:85` probes API then Worker; `:133` retains API-only restart
  followed by MFA; `:138` checks prerequisites before `:140` no-deps recreate,
  `:142` probes and `:143` asserts explicit Origin. No changed runtime file in this
  PR versus main. Do not remove no-deps or restart Worker/DB.
- `apps/api/package.json` dev starts tsc-watch and node-watch concurrently;
  `compose.dev.yml` mounts shared api/database/shared dist. The dependency initializer
  builds before runtime. API's own initial watch compilation can still emit after
  Node begins watching: plausible mechanism, not an observed causal sequence.
- `scripts/dev-runtime-environment-probe.mjs:53` excludes watch supervisor;
  `:169` rechecks cmdline/socket after environ; bounded waiter at`:341` rejects
  permanent ENV/role failures. It proves a serving child at observation time, not
  stability after returning. Copying a PID/socket/health check adds no missing proof.
- `compose.yml:148` polls HTTP ready every5s (timeout8s/retries20); healthy is a past
  observation. `apps/api/src/main.ts:20` binds after app init/public startup validation.
  Health ready checks DB/storage, not future watcher stability. Next rewrites `/api`
  to configured internal upstream. Listener loss is consistent with upstream500,
  but raw proxy/child-exit logs are unavailable to confirm the precise transport.
- A/B (compiler/generation race): not ruled out, not confirmed. C (Worker interval):
  timing gap measured, generation change unobserved. D (health temporal gap): verified
  distinct observations, does not identify why listener disappeared. E (resource
  contention): no correlated CPU/disk data. F (auth/origin): cannot isolate policy
  defect while listener is absent; no auth changes justified.

## Reproduction limitation and separate hotfix plan

Canonical disposable `sh scripts/dev-smoke.sh`: NOT RUN locally. Docker image inspect
for nexora-dev:0.1.0 returns No such image; only postgres17.11 is present and root has
44MiB free. Cannot prepare canonical dependencies/build volumes/images in that disk
budget. No owner asset cleanup, sysctl/capability change, volume reset or false host
substitute was used. Historical CI failures are not a new controlled reproduction.

Proposed separate hotfix scope, requiring owner authorization before implementation:

1. Verify current main, open hotfix status and unused task ID; new isolated branch,
   recorded reuse/design review, appropriate classification/snapshot before code.
2. In existing disposable dev-smoke lifecycle retain private temporary correlation
   around restart/recreate: initial tsc compile/emit boundaries (relative phase/category,
   no source text), Node supervisor/child generation (PID plus /proc start ticks),
   listener ownership transitions, probe completion, same-origin health and the
   single unchanged security assertion. No environment/credentials/raw HTTP body.
3. Reproduce original no-deps sequence without changing assertions or restarting
   unrelated services. Correlate child/emit/listener observations; distinguish slow
   startup, crash and new generation. Three unsuccessful attempts require re-plan.
4. Only if initial emit causes post-readiness restart, choose a coherent initial-build
   boundary in existing tsc/watch lifecycle. If another writer is responsible, correct
   that writer's coordination. If only diagnostics improve, leave defect open.
   Do not select arbitrary sleep, reordered probes or security-request retries.
5. Regression uses existing process harness plus canonical full dev smoke: listener
   absent/new generation/permanent ENV failure, retained MFA session/explicit Origin,
   unchanged Worker/DB/prerequisites, HMR/drift/persistence. Independent review and
   full exact-source Foundation; separate PR, no merge. After owner merges hotfix,
   merge current main into PR73 preserving history and verify fresh complete Foundation.

No confirmed runtime root cause or runtime fix is claimed by this investigation.
