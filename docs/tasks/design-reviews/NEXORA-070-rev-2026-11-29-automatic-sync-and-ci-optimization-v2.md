# NEXORA-070 — Automatic Sync and CI optimization v2

## 1. Metadata and classification

Task ID: NEXORA-070
Classification: SIGNIFICANT
Documentation Impact: REQUIRED
Plan revision: rev-2026-11-29-automatic-sync-and-ci-optimization-v2
Reviewed baseline: c82b22e0d903772426eb5dc2b33083378deb50d2
Branch: feat/uniship-automatic-sync-acceptance; existing PR70 only.

## 2. Requirements and boundary scope

Owner expands070 to measured CI optimization. Preserve every still-applicable v1
invariant: existing Worker scheduler, admission/execution separation, restricted
roles, min60, approved20/500/1000, unchanged identity/mapping/fee/business contracts.
No live Uniship operations, owner runtime changes, new PR, merge, dependency upgrades,
owner backup/restore or test weakening. Live fee/repeat/warehouse/source/baseline/AUTO
gates remain unverified and require existing separate authorization/access.

## 3. Canonical owners and reading route

AGENTS, AI README/context/rules/task/implementation/router, review skills/template,
ADR004/009, runtime/setup/testing/configuration/deployment and relevant backend,
database/frontend/reusable owners govern. Immutable v1 remains historical. This
revision supersedes only v1 CI scope exclusions explicitly expanded by owner.

## 4. Read-only inventory and baseline

Inspect foundation/preflight/sync-targeted/https-stress workflows; Compose base/dev/
public, canonical per-app Dockerfiles and manifest declarations; quality/runtime/
public/data/dev smoke, discovery, browser fixtures, signed DB/provision/cleanup and
runtime packaging helpers; package manifests/lock/workspace/Turbo graph. Search
foundation/workflow_call/artifact_suffix/check names/no-build/cache consumers.
Baseline successful run46223036515 job141221798487: 1263s elapsed,1261s runner;
quality524,Pager41,stop5,release343,HTTPS94,persistence55,development178 seconds.
Current ancestor run46226413100 job141232378220 failed development restart500;
1301s elapsed,1299s runner. Do not infer root cause or erase this failure.
Rulesets list empty; branch protection API403: preserve docker-foundation context,
report settings verification limitation, never change protection.

## 5. Reuse audit

| Field                    | Build and execution                                                                                                                                         | Governance and evidence                                                                                                                                   |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Component                | Compose graph, BuildKit layers, existing smoke commands                                                                                                     | Preflight, discovery, stress selector, fixed diagnostics                                                                                                  |
| Existing implementations | compose.yml/compose.dev.yml; docker/Dockerfile.tools; apps/api/Dockerfile; apps/web/Dockerfile; scripts/quality-docker.sh and runtime/public/data/dev smoke | .github/workflows/{preflight,sync-targeted,https-stress,foundation}.yml; scripts/check-test-discovery.mjs; public-https-stress-plan.mjs; smoke-checks.mjs |
| Domain owner             | CI infrastructure only; unchanged business aggregates/transactions/commands                                                                                 | CI reporting/governance; task records retain live gate ownership                                                                                          |
| Reuse alternatives       | Transfer images versus per-lane cache; generic orchestrator versus small helpers                                                                            | Existing fixed diagnostics versus raw logs; advisory versus selective execution                                                                           |
| Selected approach        | Two independent Compose-derived lanes; local BuildKit layer directories via pinned Actions cache, Buildx load; no image transfer                            | Native needs-result fail-closed gate; advisory plan; bounded timing/summary helpers; existing test discovery                                              |
| Rationale                | Canonical graph and tags; release built once per lane, no implicit cross-runner state                                                                       | Preserve full coverage and experiment semantics, keep Preflight independent                                                                               |
| Risks                    | Cache correctness/custody, named contexts, duplicate exports/tags, disk/cache cost                                                                          | Missing/skipped lane false green, caller concurrency collision, artifact collisions                                                                       |
| Verification             | Compose build --print then Bake --print graph parity; image IDs/source receipts; cache miss/invalidation policy tests and actual hosted receipts            | Table-driven planner/gate/report/concurrency/workflow regressions; actionlint; exact source hosted CI; independent review                                 |

## 6. Alternatives and trade-offs

Reject many micro-jobs/image save-load/registry publishing: extra setup/transfer and
custody complexity. Keep two main lanes plus lightweight static/advisory feedback.
Keep genuine signed Sync Targeted independently: host/Docker evidence differs.
Keep standalone pnpm quality, all unit/integration/migration/browser/security tests.
Duplicate invocations served by Turbo within a run are not claimed removed work.
Do not persist Turbo/Next outputs across runs: runtime/global ENV and side effects
need stronger custody proof; retain database build and all test cache=false.
Persist host pnpm store only, always frozen install. BuildKit content graph owns
source/schema/lock/args invalidation; lane/target/OS/architecture/toolchain recipe
and source keys isolate external local caches. Cache miss builds normally.

## 7. Selected design, execution graph and domain invariants

CI infrastructure introduces no business domain/Aggregate/VO/transaction boundary.
Ordinary Foundation: fast-static/advisory, development-quality and release-operations
start independently; docker-foundation native gate requires all three success and
matching actual checkout identity. Unknown/missing/cancelled/skipped mandatory
results fail closed. Preflight and Sync remain independent required contexts.
Development lane prepares dev/migration/tools through canonical Compose build graph,
then quality(no-build with verified images), Pager, stops owned dev stack, dev smoke.
Release lane prepares exact canonical release images, then runtime(no-build with
verified images), HTTPS, persistence. Each runner owns independent Docker engine,
fixed nexora-ci project and script-owned disposable namespaces; no image transfer.
Existing scripts retain local default behavior. Add coarse and inner quality timings
without altering assertion semantics or ENV propagation.
Reusable E3 uses a separate sequential mode retaining old quality→Pager→stop→runtime
→HTTPS→persistence→dev order on ONE runner; artifact_suffix remains unique and a
nonempty legacy suffix also selects sequential mode. Do not claim equivalence of
parallel lanes to E3. No stress experiment enabled/run by this work.

## 8. Security, concurrency, performance and failure handling

contents:read; Preflight pull-requests:read retained, no elevated PR trigger. Pin
new actions to verified upstream commits. Only public dependency/build layers cached;
never node_modules/volumes/ENV/credentials/keys/session/MFA/TLS/private logs. Cache
paths live outside build context; generated artifacts excluded from Docker context.
Build graph JSON may contain substituted environment: keep private runner temp, do
not print/upload it. Reports use allowlisted labels/identities/counts, never command
arguments/raw logs. Summaries derive real step/native outcomes, absent data NOT RUN.
Ordinary PR concurrency cancels superseded source per workflow+PR; main separate;
reusable trial groups include suffix and never cancel other trials/caller; manual
experiments remain independent. Keep optional stress independent.
Current restart500 needs actual category evidence, not assumed old race. Preserve
F06 isolation. Only evidenced defect gets RED/GREEN behavior fix; after three
unresolved attempts stop/re-plan. No blind retry, arbitrary sleep/timeout/assertion
change or generic production refactor.

## 9. Compatibility, artifacts and rollback

No API/DTO/SDK/schema/grant/dependency/toolchain/production Dockerfile changes.
Preserve tools/deps single manifest owner, named contexts, args and local tags.
M1 belongs release runtime; other browser producers and Pager stay with actual
producers (verify source before assigning ownership). Artifact names retain suffix
and14-day retention; HTTPS7-day failure/trial retention; toolchain stays Sync.
Existing missing-file policies unchanged; absent prerequisite evidence never faked.
Rollback workflow/helpers/docs commits normally without force push or data actions;
old snapshots/failures remain immutable. Required settings must be owner-verified
where API permission is unavailable; do not bypass full Foundation on docs-only.

## 10. Test-first and verification-first plan

Before implementation add failing tests for planner scopes/docs/frontend/backend/
shared/database/security/Turbo/Docker/workflow/lock/mixed/delete/rename/unknown/
missingbase/incompletegraph; native gate all result/source combinations; bounded
sanitized reports/timing; concurrency events/calls/matrix; actual workflow ownership
contracts. Verify Compose-derived Bake graph without builds locally first, then exact
source hosted cold cache. Observe warm cache only in necessary subsequent authorized
verification, not mass experiments or fake source mutations. No cached test results.
Pinned format/lint/testlint/typecheck/test/contracts/docs/preflight/docs/preflight
/build/boundaries; genuine signed PostgreSQL/integration/migrations and all smokes.
Local root build/service execution limited by72MiB and missing images: NOT RUN,
use required hosted evidence, no deletion of owner assets. actionlint if available
or verified pinned binary; YAML parsing alone is insufficient.

## 11. Evidence and measurement governance

Collect existing hosted step timing plus new stable phase timing and native source,
base/checkout/run/job/attempt/outcome/artifact/cache summaries. Distinguish wall-clock,
queue, runner sum, critical path and transfer/setup cost. Report individual samples,
no fabricated median/P90 or target claim. Historical1263s target10–14min is a goal,
not permission to reduce coverage. Keep testing doc canonical; runtime docs only
cache/build facts; setup only changed developer prerequisites. Task stays active,
verification pending while live/technical/performance gates remain unverified.
Record final CI receipts in PR description without self-referential evidence commit.

## 12. Plan readiness and unresolved issues

Plan recorded before code; no owner attestation required. Branch protection403 is
an explicit verification limitation; retain current check context. No unresolved
architecture decision prevents implementation. Independent read-only review audits
coverage, gate, cache, graph, concurrency, artifacts, cleanup, performance and custody.
