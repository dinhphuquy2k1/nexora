# NEXORA-075 — Development runtime recovery

Status: COMPLETED
Capability: IMPLEMENTED
Verification: VERIFIED

## Scope

Owner latest List Loading/Refresh directive authorizes independent runtime recovery
investigation and causal fix from main. Diagnostic correlation first; no speculative
watcher/auth/readiness change. No UI changes, provider/live operation, schema/API/SDK,
new dependency, security retry/relaxation, owner backup/reset/prune or merge.

## Design Review & Reuse Decision

Task ID: NEXORA-075
Classification: SIGNIFICANT
Plan revision: rev-2026-12-01-startup-generation-v3
Reviewed baseline: 7c2f3bc05e0754ea5ae067246b8892163ecca45d
Design Snapshot: docs/tasks/design-reviews/NEXORA-075-rev-2026-12-01-startup-generation-v3.md
Design SHA-256: f2b5598b4093afb49a6399be19fdef67d3f0db2ba1eb37e90e3b9682625b6ae5

Revision 3 records the current reuse audit. The single Development Turbo API
task owns the TypeScript Compiler API watch hosts. Shared, database and API
initial compilation complete in that order before Node watch starts. Exact-byte
comparison suppresses identical output writes and preserves the live Worker
child in no-op recovery. Changed output retains hot reload. The existing Node
watch supervisor receives forwarded signals and the compiler handles close on exit.

| Component            | Existing implementations                                                        | Domain owner        | Reuse alternatives                                               | Selected approach                                                                       | Rationale                                                                                  | Risks                                            | Verification                                                         |
| -------------------- | ------------------------------------------------------------------------------- | ------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------ | -------------------------------------------------------------------- |
| Compiler outputs     | Package tsconfigs and pinned TypeScript 5.9.3                                   | Development tooling | Incremental cache, separate build, or compiler system write hook | Reuse TypeScript watch hosts with exact byte comparison at emit                         | Prune only identical writes; preserve real edits and avoid stale persistent cache          | Output encoding, content changes, shared volumes | Real TypeScript CLI baseline and watched fixture                     |
| API startup          | `apps/api/package.json` concurrently and two watcher tasks in `compose.dev.yml` | Development tooling | Three-process handshake or one coordinator                       | One Turbo API task opens the three watch programs and then launches existing Node watch | Synchronous first compilation completion is authoritative, dependencies compile before API | Error handling, task visibility                  | Stale and invalid initial generations, true hot reload               |
| Worker lifecycle     | `scripts/sync-worker-entrypoint.sh`, Node watch and shared dist mounts          | Development tooling | Isolate compiler service or keep current ownership               | Keep existing supervisor and suppress identical writes                                  | No extra Compose service or credential sharing                                             | Changed inputs still reload Worker               | Compare actual child PID/start ticks before and after no-op recovery |
| Shutdown             | Node watch and existing API/Worker shutdown hooks                               | Runtime             | Custom supervisor or retain Node watch                           | Retain Node watch, close compiler handles and forward signals                           | Preserve existing application signal semantics                                             | Spawn error, signal/exit ordering                | Owned-child termination and listener release                         |
| Diagnostic ownership | `scripts/dev-runtime-correlation.mjs` and `dev-runtime-environment-probe.mjs`   | Smoke harness       | New workflow or existing smoke                                   | Reuse native collection and strict task environment checks                              | Preserve original runtime verification                                                     | Changed compiler task labels                     | Focused parser and existing canonical checks                         |

## Passive investigation revision

- Prior plan revision: rev-2026-12-01-runtime-passive-correlation-v2
- Reviewed source: 59b0647dec76aa638f90aad0178e2f75e1f68466
- Design Snapshot: docs/tasks/design-reviews/NEXORA-075-rev-2026-12-01-runtime-passive-correlation-v2.md
- Design SHA-256: 70a91fef16bd29135812aadeb459a1c93ef784932177cc7a579f22b03e807a2e

The original v1 snapshot retains the historical design. Revision 2 removes the
observer's HTTP traffic from the planned comparison. The Docker image build
reached the Development COPY layer after adding the session CA to the existing
build secret, then failed with ResourceExhausted (no space left on device) on
the Cloud VFS driver. Local canonical comparison is blocked before bootstrap.
The hosted round-3 Development, release, static and Foundation jobs passed;
this is evidence for the existing diagnostic source. Historical MFA/Origin
failure attribution and causal runtime verification remain open.

## Domain Invariants and Tactical DDD boundaries

Development compiler lifecycle and test diagnostics: no business Domain feature, Aggregate, command,
transaction, repository, schema or API/SDK contract. Preserve actual process ENV/role
custody, API-only no-deps restart, Worker/PostgreSQL/prerequisites, single security
assertions and data persistence. Diagnostics are never auth/readiness authority;
no secret/environment/body/file content escapes. Revision 3 addresses the observed startup instability.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

The API Development task now coordinates all three first compilations and avoids
byte-identical writes. Worker remains independently supervised and reloads on
changed runtime outputs. The original correlation records remain historical evidence.

### Canonical owners

Testing owns instrumentation/commands. Runtime/setup updated only for an actual
causal lifecycle change. Configuration/auth ownership remains unchanged.

### Documentation verification

Pinned formatting, docs/preflight/static and existing process tests; canonical
Foundation from fresh source, independent runtime review. No new workflow.

## Evidence

| Claim                                                 | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Date       | Result |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- | ------ |
| Clean-main historical recovery failed                 | Foundation46258878016 attempt1/job141333722200 checkout7491e61f1064325d741185fd16146bf4a96f9608; expected200/500 existing MFA session after probes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | 2026-11-29 | FAIL   |
| Latest UI source recovery failed                      | Foundation46382279420 attempt1/job141723979247 sourcee7c26ce/checkout522476e2be2826fe8ba4f8d2c65d3cd087efb050; RESTART_PASSWORD_CHALLENGE_NO_SESSION expected200/500, API probe success then listener absent/later health200                                                                                                                                                                                                                                                                                                                                                                                                                                 | 2026-11-30 | FAIL   |
| Baseline rewrites byte-identical JS after API listens | Controlled compiler release on prebuilt fixture with Node 24.19.0 and TypeScript 5.9.3. All three JS byte comparisons passed, then all three mtime invariants failed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | 2026-12-01 | FAIL   |
| Startup generation and Worker child lifecycle         | Shipped API dev command preserves unchanged output and actual Worker PID/start ticks across API-only restart. Real shared edits reload both processes, stale initial dependencies are replaced before serving, compiler errors prevent startup, and SIGTERM releases the listener                                                                                                                                                                                                                                                                                                                                                                            | 2026-12-01 | PASS   |
| Targeted host verification                            | 42 runtime generation, correlation, ENV, Turbo and smoke tests; format, lint, boundaries, docs, preflight, API dependency builds and contracts                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | 2026-12-01 | PASS   |
| Reviewed startup correction merged                    | PR #74 merged as `ba2e8679119d18c0c198a4101be089b598320b98`. Same parents and tree `f641aa80d6a8f1a14065d66c05b0aa687276532f` as tested checkout `1b83aebe0144bd5cb2e5f32498384b9b066094eb`. Foundation 46555699614, Development job 142330073607 and gate 142335844406 passed; post-merge Foundation 46592105007 and Preflight 46592104927 passed                                                                                                                                                                                                                                                                                                           | 2026-12-01 | PASS   |
| PR #74 closed in NEXORA-073                           | PR #74 (`https://github.com/dinhphuquy2k1/nexora/pull/74`, reviewed source `d1c1be937779cb49724f95ec9e6962435f1b04de`, parents `7c2f3bc05e0754ea5ae067246b8892163ecca45d` and `d1c1be937779cb49724f95ec9e6962435f1b04de`, merged `ba2e8679119d18c0c198a4101be089b598320b98`) closed under TASK_WORKFLOW §1.7. Startup generation correction, real Worker lifecycle regression, and canonical Development smoke verified (`46555699614`, post-merge `main` Foundation `46592105007` and Preflight `46592104927` PASS). Historical MFA/Origin HTTP 500 attribution remains `UNCONFIRMED`; advisory follow-ups F01/F02 tracked in `docs/operations/testing.md`. | 2026-12-01 | PASS   |

## Historical plan and acceptance ledger (v1)

1. Verify main/task ID/branch, preserve closure/history and075 governance before code.
2. Diagnostic unit/verification-first and additive bounded collection in existing
   exact dev-smoke restart/recreate; no request/assertion behavior changes.
3. Commit/push separate PR for existing canonical Foundation; collect safe evidence.
4. Answer owner root-cause questions; select and freeze causal revision if confirmed.
5. Relevant causal regression, minimal fix, full canonical smoke/quality and independent
   review. No green-by-rerun claim. At three unsuccessful corrections re-plan.
6. Owner merge only; PR73 integration remains blocked until hotfix merge/fresh CI.

Root cause: UNCONFIRMED. Runtime causal fix: NOT IMPLEMENTED. Canonical local Docker
NOT RUN: missing tools image/root43MiB; host-only tests are not canonical proof.
Diagnostics, causal regression, actual recovery/HMR/drift/persistence, exact-source
Foundation and independent review are pending.073 remains PLANNED.

Diagnostic implementation checkpoint: bounded allowlisted compiler/output/PID/
listener/HTTP observations added; no causal fix. Related tests36PASS, static/docs/
preflight checks PASS; independent review no remaining P1/P2/P3. Details and initial
instrumentation failures/corrections: evidence/NEXORA-075/README.md.

| Claim                               | Evidence                                                                               | Date       | Result |
| ----------------------------------- | -------------------------------------------------------------------------------------- | ---------- | ------ |
| Diagnostic unit/static verification | 36related tests;format/lint/docs/preflight/docs-tests/preflight-tests; evidence README | 2026-11-30 | PASS   |

Canonical exact-source CI and causal verification remain pending. Task remains
IN PROGRESS, capability PLANNED for the causal recovery fix, not a completed fix.

## First canonical correlation

| Claim                         | Evidence                                                                                                                                                                         | Date       | Result |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Canonical diagnostic baseline | Foundation46418024782 attempt1, source0f2be8d / checkout0e0942118ccff1adf3c4620bb29f716760bbc74e; dev141845625944, release141845626243, static141845626272; Preflight46418024731 | 2026-11-30 | PASS   |

See evidence/NEXORA-075/correlation-20261130-1237.md for original fixed diagnostics,
initial compile/output/PID timeline, limitations and all ten root-cause decisions.
Initial generation instability after direct ready200 is observed; a failed security
assertion in that same correlated interval is not. Causal root remains UNCONFIRMED.
Proxy400 diagnostic samples invalid because fetch rewrites Host; corrected using
existing raw HTTP helper with optional diagnostic-only abort.37related tests PASS;
no original security default/request/assertion change. Corrected-source CI pending.

## Observer-close control — 2026-12-01

| Claim                         | Evidence                                                                                                                                                                                              | Date       | Result |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Correct-Host native baseline  | Foundation46421355175 attempt1/source3acadc7/checkoutfdc860ac368d897d8ff5c7d41be33daa9833080c; dev141857064089 API unhealthy before MFA; release/static/quality/Pager PASS; Preflight46421355131 PASS | 2026-11-30 | FAIL   |
| Observer transport regression | Actual direct/proxy held-request tests RED keep-alive versus close, GREEN child exits; related39PASS, including11diagnostics; evidence observer-close study                                           | 2026-12-01 | PASS   |

Evidence/NEXORA-075/correlation-20261201-observer-close.md separates native facts,
exact-version local transport reproduction and possible observer perturbation.
Only diagnostics corrected (close-after-request); existing security defaults and
assertions unchanged. No product HTTP shutdown/watcher or causal fix implemented.
Third bounded native control is pending; absent causal confirmation, stop/re-plan.

## Startup generation correction

The round-three Worker and API restarts are independently supplied native-log
observations from Foundation 46532980127, Development 142251478423. Revision 3
records the checkout and timestamps. Historical MFA/Origin HTTP 500 attribution
remains unconfirmed. The canonical smoke Worker marker records container
identity. The targeted regression compares the application child PID and Linux
start ticks in a separate real Node-watch supervisor.

Local canonical Docker remains NOT RUN because rootless VFS exhausted disk
while building the dev image. Hosted Foundation from the candidate source and
independent owner review are required for merge readiness.

## Closure handoff

PR #74 merged on 2026-12-01. The owner reports an independent read-only review
of `d1c1be9` with no P1/P2 findings and three P3 observations. The review record
was supplied as an owner summary and is not a GitHub approval. The reuse audit
above addresses F03. F01 and F02 are advisory coverage follow-ups tracked in
[Testing](../../operations/testing.md#development-initial-compilation-and-worker-child-generation),
along with unresolved historical MFA/Origin HTTP 500 attribution.

Defer the task move to the first commit of the next eligible task PR under
[TASK_WORKFLOW §1.7](../../ai/TASK_WORKFLOW.md#17-closing-a-task-after-merge).
PR #73 predates the runtime merge and already starts with the NEXORA-072 closure.
