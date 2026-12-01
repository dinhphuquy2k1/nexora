# NEXORA-075 — Unhealthy restart and observer effect

Recorded2026-12-01 Asia/Ho_Chi_Minh; CI timeline below2026-11-30 UTC.
Source `3acadc780d1b4ac2d029bb83ec55c18c27ae24fb`, base7c2f3bc,
actual checkout `fdc860ac368d897d8ff5c7d41be33daa9833080c`.
[Foundation46421355175 attempt1](https://github.com/dinhphuquy2k1/nexora/actions/runs/46421355175): FAIL.
Development141857064089 FAIL in RESTART_RECOVERY before restart MFA assertions;
release141857064525/static141857064464 PASS. Preflight46421355131 PASS.
Docker quality/migrated integration and Pager/filter browser PASS. No rerun.

## Correlated timeline

| UTC                 | Observed fact                                                                                 |
| ------------------- | --------------------------------------------------------------------------------------------- |
| 12:57:07.945        | Restart sampler begins before existing readiness wait                                         |
| 12:57:09.308        | Serving PID174/startTicks141281; supervisor162; compiler writers database113/shared139/API156 |
| 12:57:10.752–10.992 | API started; PID174 owns listener                                                             |
| 12:57:11.264        | Shared compile success after14 output writes                                                  |
| 12:57:11.473        | Native Node-watch reports API restart                                                         |
| 12:57:11.793        | Direct/proxy ready200; database/storage true                                                  |
| 12:57:12.047        | Same PID174/startTicks, listener no longer present                                            |
| 12:57:13.542–15.337 | Database/API compile success; no later API started or new serving PID                         |
| 12:57:12.398–52.191 | Direct/proxy probe repeatedly200; same PID remains without listener                           |
| 12:57:52            | Bounded45-second sampler ends;57 records,0 dropped, complete summary                          |
| 12:58:49.550        | Docker marks API unhealthy; restart MFA not executed                                          |
| 12:58:50.451        | Sequential cleanup: listenerfalse, proxylive/ready200, DB/storage true                        |

Proxy Host fix is validated (normal200/500 responses rather than universal400).
A200 on an accepted HTTP connection is not proof of a current listening socket.
Docker API health runs a fresh Node process per check (compose.yml:148), interval5s,
20 retries; this differs from a persistent observer HTTP pool. Child exit/signal
and exact shutdown-hook entry were not recorded. Recreate never began.

## Controlled local transport study — not canonical acceptance

Node24.19.0 and actual Nest11.2.7 dependencies. Owned synthetic module holds one
HTTP request, sends SIGTERM with enableShutdownHooks, waits until HTTP server.close
has made listening false, then completes the already accepted request. No auth,
provider, database, owner assets or live services involved.

- Default forceCloseConnections:false: held request completes200; four subsequent
  fetches on kept connections return200; child has not exited.
- forceCloseConnections:true: accepted connection closes, subsequent fetches fail
  transport, child exits SIGTERM. Both owned fixtures cleaned with shared teardown.
- Node HTTP-only fixture reproduces the same close/accepted-connection distinction.

Study scripts/logs are owned temporary files outside Git:
/tmp/nexora075-nest-shutdown-study.mjs and .log;
/tmp/nexora075-shutdown-study.mjs. These are mechanism experiments, not a production
runtime fix or a claim that all historical failures have one cause.

Nest ExpressAdapter.close waits for httpServer.close; its socket destruction is
opt-in. Nest calls onApplicationShutdown (including DB disconnect) after HTTP
adapter disposal. Source: apps/api/src/http.ts shutdown hook; locked
@nestjs/platform-express11.2.7 express-adapter.js:117/323;
@nestjs/core11.2.7 nest-application-context.js:198–205.

## Observer perturbation and required control

Collector direct fetch and raw proxy requests previously reused connections every
second. They can keep an accepted connection active at shutdown, so this unhealthy
sample MUST NOT be treated as unambiguous pre-existing historical-cause proof.
Existing Web upstream pools may also contribute; their socket ownership was not
observed. No production force-close option has been implemented.

Correction only to diagnostics: Connection:close on direct requests; raw Host probe
uses connectionClose:true/agent:false. Security callers retain unchanged defaults,
timeouts, headers and one-shot assertions. A fresh proxy frontend connection does
not itself prove ownership/freshness of the Web proxy's upstream socket.

Meaningful RED: actual direct/proxy diagnostic transport sends keep-alive in held-
request shutdown tests. GREEN: both send close, finish the accepted request once,
child exits without forced termination, next connection fails. Related39 tests PASS
(11 diagnostics). No new import/setup failure counted as RED.

The next existing Foundation run validates this diagnostic correction and is the
third bounded native investigation round (initial Host-invalid round, Host-correct
round with possible connection effect, close-after-probe control). No new workflow,
label, timeout change, fixture reordering or security retry. If this still cannot
establish a causal model, stop editing and re-plan; do not launch another campaign.

## Root-cause decision remains conditional

Initial emits after serving start are directly observed. HTTP close/keepalive hang
is reproduced locally and compatible with this unhealthy trace, but observer impact
and historical failed MFA/Origin association remain unresolved. Questions1–4/9
have partial evidence;5–8/10 need the nonpersistent control or explicit limitations.

Root cause: UNCONFIRMED for historical security failures.
Runtime causal fix: NOT IMPLEMENTED. Verification: PENDING. Merge readiness: NOT READY.

## Selected original fixed diagnostics

```text
2026-11-30T12:58:49.9429118Z DEV_RUNTIME_CORRELATION {"event":"process_snapshot","observedAt":"2026-11-30T12:57:10.992Z","serving":[{"pid":174,"startTicks":"141281","listener":true}],"supervisors":[{"pid":162,"startTicks":"141275"}],"writers":[{"pid":113,"startTicks":"141247","category":"database"},{"pid":139,"startTicks":"141260","category":"shared"},{"pid":156,"startTicks":"141274","category":"api"}],"listenerCount":1,"unavailable":0,"dropped":0}
2026-11-30T12:58:49.9434054Z DEV_RUNTIME_CORRELATION {"event":"process_snapshot","observedAt":"2026-11-30T12:57:12.047Z","serving":[{"pid":174,"startTicks":"141281","listener":false}],"supervisors":[{"pid":162,"startTicks":"141275"}],"writers":[{"pid":113,"startTicks":"141247","category":"database"},{"pid":139,"startTicks":"141260","category":"shared"},{"pid":156,"startTicks":"141274","category":"api"}],"listenerCount":0,"unavailable":0,"dropped":0}
2026-11-30T12:58:49.9490163Z DEV_RUNTIME_CORRELATION {"event":"health_snapshot","observedAt":"2026-11-30T12:57:52.191Z","results":[{"target":"direct","status":200,"database":true,"storage":true},{"target":"proxy","status":200,"database":null,"storage":null}]}
2026-11-30T12:58:49.9908383Z DEV_RUNTIME_CORRELATION {"event":"node_watch_restart","observedAt":"2026-11-30T12:57:11.473Z","category":"api","timestamp":"2026-11-30T12:57:11.473319863Z"}
2026-11-30T12:58:50.4505813Z DEV_SMOKE_DIAGNOSTIC {"phase":"RESTART_RECOVERY","phaseElapsedMs":108000,"services":[{"service":"api","state":"running","health":"unhealthy","exitCode":0},{"service":"builder","state":"exited","health":"unknown","exitCode":0},{"service":"db-runtime","state":"exited","health":"unknown","exitCode":0},{"service":"dependencies","state":"exited","health":"unknown","exitCode":0},{"service":"init","state":"exited","health":"unknown","exitCode":0},{"service":"migrate","state":"exited","health":"unknown","exitCode":0},{"service":"postgres","state":"running","health":"healthy","exitCode":0},{"service":"sync-worker","state":"running","health":"healthy","exitCode":0},{"service":"web","state":"running","health":"healthy","exitCode":0}],"apiListenerPresent":false,"liveStatus":200,"readyStatus":200,"databaseReady":true,"storageReady":true}
```
