# NEXORA-075 — Development startup generation v3

## Scope and evidence

Task ID: NEXORA-075
Classification: SIGNIFICANT
Plan revision: rev-2026-12-01-startup-generation-v3
Reviewed baseline: 59b0647dec76aa638f90aad0178e2f75e1f68466
Documentation Impact: REQUIRED

PR #74, existing branch
`fix/development-runtime-recovery`, reviewed HEAD `59b0647dec76aa638f90aad0178e2f75e1f68466`.
Historical v1 and passive observation v2 remain immutable. V2 raw SHA-256 was
verified as `70a91fef16bd29135812aadeb459a1c93ef784932177cc7a579f22b03e807a2e`.
This material revision targets the observed startup instability. The historical
MFA/Origin HTTP 500 boundary remains unconfirmed.

Independently supplied native-log observations for Foundation 46532980127,
Development job 142251478423, actual checkout
`944c8f55be81b99df6f0873b97c01c2807bdf7a5`, show API child 178 → 195 → 207 → 231
after recreate. Shared, database and API initial writes overlap API watch restarts
at 23:16:09.673, 23:16:11.854, 23:16:13.644 UTC, and Worker watch restarts at
23:16:09.671, 23:16:11.848, 23:16:13.667 UTC. The security assertions passed.
The existing Worker marker in `scripts/dev-smoke.sh` checks container ID and
StartedAt. A Worker application child can change while both values stay constant.

## Reuse audit

| Component            | Existing implementation                                                         | Domain owner        | Reuse alternatives                                               | Selected approach                                                                       | Rationale                                                                                  | Risks                                            | Verification                                                         |
| -------------------- | ------------------------------------------------------------------------------- | ------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------ | -------------------------------------------------------------------- |
| Compiler outputs     | Package tsconfigs and pinned TypeScript 5.9.3                                   | Development tooling | Incremental cache, separate build, or compiler system write hook | Reuse TypeScript watch hosts with exact byte comparison at emit                         | Prune only identical writes; preserve real edits and avoid stale persistent cache          | Output encoding, content changes, shared volumes | Real TypeScript CLI baseline and watched fixture                     |
| API startup          | `apps/api/package.json` concurrently and two watcher tasks in `compose.dev.yml` | Development tooling | Three-process handshake or one coordinator                       | One Turbo API task opens the three watch programs and then launches existing Node watch | Synchronous first compilation completion is authoritative, dependencies compile before API | Error handling, task visibility                  | Stale and invalid initial generations, true hot reload               |
| Worker lifecycle     | `scripts/sync-worker-entrypoint.sh`, Node watch and shared dist mounts          | Development tooling | Isolate compiler service or keep current ownership               | Keep existing supervisor and suppress identical writes                                  | No extra Compose service or credential sharing                                             | Changed inputs still reload Worker               | Compare actual child PID/start ticks before and after no-op recovery |
| Shutdown             | Node watch and existing API/Worker shutdown hooks                               | Runtime             | Custom supervisor or retain Node watch                           | Retain Node watch, close compiler handles and forward signals                           | Preserve existing application signal semantics                                             | Spawn error, signal/exit ordering                | Owned-child termination and listener release                         |
| Diagnostic ownership | `scripts/dev-runtime-correlation.mjs` and `dev-runtime-environment-probe.mjs`   | Smoke harness       | New workflow or existing smoke                                   | Reuse native collection and strict task environment checks                              | Preserve original runtime verification                                                     | Changed compiler task labels                     | Focused parser and existing canonical checks                         |

## Implementation and compatibility

The API development task owns the shared, database and API watch programs in
that order. Keep package tsconfigs and existing watch options. A successful
initial generation requires synchronous initial diagnostic completion for each
program. Fail startup on initial compiler errors. Source changes delivered while
initialization runs are processed by the existing watchers. Later compiler
errors retain prior output for the failing project when diagnostics prevent
emit. Byte-identical files retain their timestamps, and changed outputs are
written normally. Worker remains independently supervised and reloads on real
changes to its import graph. No production, auth, schema, SDK, HTTP readiness,
frozen dependency installation, storage or Compose custody changes.

Remove concurrent compiler task entrypoints from the project dev graph to
avoid duplicate writers. Retain canonical package build commands. The
coordinator is scoped to Development and uses no added dependencies or service.

## Verification and exit criteria

Use pinned Node and TypeScript, real watched API/Worker fixtures, and controlled
release of baseline compiler children after the listener starts. Confirm the
same generation invariant fails with old lifecycle and passes with the shipped
entrypoint. Verify changed-source hot reload, initial failure and termination.
Use existing Foundation for canonical Docker. The Cloud rootless VFS build
exhausted disk; local canonical Docker is NOT RUN. Up to three consecutive
unsuccessful hosted implementation attempts require re-plan. Independent code
review and exact-source Foundation govern merge readiness.
