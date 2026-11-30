# NEXORA-075 — Recovery correlation evidence

Baseline main: `7c2f3bc05e0754ea5ae067246b8892163ecca45d`.
Branch: `fix/development-runtime-recovery`. Shared documentation-only072 closure
`da72a9292d1941b1755158abb938d5c3c4ff2738`; no PR73 UI source commits.

## Local diagnostic verification (2026-11-30)

Node24.19.0 / pnpm10.34.6, frozen lockfile, independent worktree dependencies.
Offline install initially lacked a tarball; frozen online install into owned SHM
store succeeded. No dependency/lockfile changes. Initial compiler helper format
check was corrected with the worktree's pinned formatter. One existing Turbo
contract test was first invoked without pinned pnpm PATH and failed; correct pinned
PATH passed without source/assertion changes.

- `format:check`, `lint`, `docs:check`, `preflight:check`, `test:docs`,
  `test:preflight`: PASS (`/tmp/nexora075-*-4.log`).
- Related process/strict-Turbo/smoke/correlation tests:36 PASS,0 FAIL
  (`/tmp/nexora075-related7.log`). Discovery and shell syntax: PASS.
- New correlation tests:8 PASS (`/tmp/nexora075-newunit7.log`): closed compiler
  categories, HTTP clone privacy/bounds/original body, output generation counts,
  actual listener/child matching without environ, record limits, missing Docker
  cleanup, real sampler stop/final summary/exit, replacement attach before health.
- Read-only independent review: two initial P2 corrected (sampler phase stop and
  pre-readiness recreation coverage), subsequent advisory lookup guard corrected;
  final review no P1/P2/P3 and8/8 PASS on pinned Node.

The sampler stop regression first exposed that aborted host fetch can retain a
libuv DNS handle. Diagnostic proxy lookup now uses cancellable bounded c-ares DNS;
no IP is emitted. The standalone sampler exits only after final synchronous file
summary and awaited work. This corrects instrumentation, not product runtime.

## Canonical verification

Local Docker canonical dev-smoke/quality NOT RUN: missing required tools image and
root filesystem capacity. No image build, prune, persistence reset or user backup.
Existing authorized Foundation on a separate PR will supply isolated source-correct
Docker evidence. No workflow, label or campaign is added. Source/run/job/merge
checkout receipts will be recorded after that run; no blind retry to green.

## Causal decision

Root cause: UNCONFIRMED. Runtime causal fix: NOT IMPLEMENTED.
Verification: PENDING. Merge readiness: NOT READY.
Compiler/write/PID/listener/HTTP timeline and alternatives remain open until hosted
evidence is collected. Historical 500/unhealthy symptoms are not causal proof.

## First canonical result and next diagnostic source

Foundation46418024782 on0f2be8d PASS, including canonical dev-smoke and Docker
quality. Actual merge0e0942118ccff1adf3c4620bb29f716760bbc74e. Timeline and ten
required decisions: [first correlation](correlation-20261130-1237.md).

Initial-emission serving-generation instability is observed after direct ready200;
historical failed security request causality remains UNCONFIRMED. All proxy400
observations were caused by diagnostic Host rewriting and are invalid availability
evidence. Corrected probe reuses raw HTTP hostStatus with optional diagnostic-only
abort; existing security default/requests unchanged. Related37 tests PASS, including
new real HTTP Host/abort regression. This is an instrumentation correction, not a
runtime causal fix. Fresh exact-source Foundation is required for the correction.

## Second native result and observer-close control

Foundation46421355175 on3acadc7 FAIL at API unhealthy during RESTART_RECOVERY,
before restarted MFA assertions; release/static/quality/Pager PASS. Details and
original fixed diagnostic: [observer-close study](correlation-20261201-observer-close.md).
Correct Host observations now work, but persistent collector HTTP connections can
perturb shutdown. Local exact-version Nest and Node HTTP studies reproduce accepted
connections returning200 after listener close; they do not prove historical cause.

Diagnostics now close connections after each request. Held-request transport tests
RED on retained keep-alive, GREEN with close and child exit;39 related tests PASS.
No product shutdown/watcher change. Third bounded native control pending; if causal
proof still unavailable after it, stop edits/re-plan rather than launch more CI.
