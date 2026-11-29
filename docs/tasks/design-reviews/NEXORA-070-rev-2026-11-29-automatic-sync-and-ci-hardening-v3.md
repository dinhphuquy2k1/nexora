# NEXORA-070 — CI review findings hardening v3

## 1. Metadata and classification

Task ID: NEXORA-070
Classification: SIGNIFICANT
Documentation Impact: REQUIRED
Plan revision: rev-2026-11-29-automatic-sync-and-ci-hardening-v3
Reviewed baseline: 291f6830a423e44052322ec485207c43088a9e7f
Existing branch: feat/uniship-automatic-sync-acceptance; PR70 only.

## 2. Scope and invariant preservation

Resolve exactly five reviewed findings: Sync trigger closure, native summary accuracy,
downstream suite selection, semantic mutation-sensitive workflow tests and fixed image
failure categories. Preserve v1/v2 live Uniship boundaries, all mandatory coverage,
independent Foundation lanes/native gate, original sequential E3, canonical Docker
ownership, cache/no-build receipts, ENV, custody, schedule/admission/fees/identity and
restricted roles. No production API/SDK/schema/grant/business/default/UI changes,
new CI topology/cache backend, selective CI, live calls/AUTO/FULL/owner mutations,
backup/restore, stress/warm campaign, branch-rule changes or merge.

## 3. Canonical owners and material revision rationale

AGENTS and AI README/context/rules/task/implementation/router, review skills/template,
ADR004/009, runtime/setup/testing and current task/v1/v2/evidence govern. v1/v2 bytes
and historical PASS/FAIL remain immutable. v3 is warranted by a direct test-only YAML
parser dependency and executable semantic workflow validation contract; it is not a
new CI architecture. Runtime architecture/setup facts do not change; testing docs and
task own correction behavior and receipts. No owner attestation required.

## 4. Read-only inventory and dependency assessment

Inspected all four workflows/composite, ci-verification/run/images/quality and tests,
quality/discovery/preflight/smoke helpers, root/workspace manifests/lock/TS/Turbo inputs,
current PR description/commits/checks and both earlier plans. Search all helper
consumers before interface changes. Current reviewed291f683 required checks PASS;
these are historical baseline only for the new source. Branch settings403 remains a
limitation, not permission to change required contexts.

Sync frozen installation depends on all workspace manifests, lock/workspace/npm
resolution settings. API prerequisite compiles all API source and database/shared
closure, inherited TS configs and Prisma generation inputs. Signed suites consume
integration fixtures, database test/provision launchers and shared source; Sync also
dynamically imports SDK source. Keep filters scoped to these actual dependencies,
not unrelated Web CSS/docs. nvmrc is not read by explicit pinned setup-node here;
verify any additional indirect script dependencies during closure audit.

## 5. Reuse audit

| Field                    | Runtime CI helpers                                                                             | Workflow verification                                                                                                                                             |
| ------------------------ | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Component                | Existing planner, summary and image preparation                                                | Actual YAML trigger/step/job/concurrency contracts                                                                                                                |
| Existing implementations | scripts/ci-verification.mjs; ci-run.mjs; ci-images.mjs and tests                               | ci-verification.test.mjs; four workflows; composite; actionlint1.7.7                                                                                              |
| Domain owner             | CI infrastructure only, no business Aggregate/transaction/command                              | Test-only CI contract guards                                                                                                                                      |
| Reuse alternatives       | Extend existing functions versus parallel planners/error framework                             | String guards versus handwritten YAML parser versus direct pinned existing parser                                                                                 |
| Selected approach        | Preserve entrypoints, add scoped mapping/native status/fixed diagnostic boundaries             | Promote already-locked js-yaml4.3.2 to direct root devDependency, one narrow test helper, semantic/mutation fixtures                                              |
| Rationale                | One owner for each algorithm, fail-closed results and private error handling                   | No transitive dependency reliance or general YAML/expression/glob interpreter                                                                                     |
| Risks                    | Unknown inputs/cleanup masking, source mislabel, job snapshot incomplete                       | Parser dependency/cache invalidation, overbroad filters, false semantic certainty                                                                                 |
| Verification             | Subprocess status/stub-command boundaries, malformed graph/rename tests, hosted genuine builds | Parse actual YAML positions; restricted documented glob grammar; exact approved expression contracts/finite cases; mutation tests + actionlint + hosted execution |

## 6. Alternatives and selected contracts

Do not handwrite YAML or a generic Actions interpreter. Existing parsers are only
transitive; use direct pinned js-yaml4.3.2 already in lock/store, test-only. Production
planner/gate/image code stays Node-only so bare gate/preflight jobs need no install.
Use YAML1.2 core schema with duplicate-key rejection; actual configuration maps are
validated, not merely marker presence. Limited trigger matcher supports only current
literal/slash/\*/\*\* grammar and rejects unsupported patterns. GitHub expression checks
are deliberately approved-contract/finite-scenario validation, never a claim of full
engine equivalence. Keep structural guards where useful, but mutations must fail.

## 7. Planner ownership and domain invariants

Maintain direct scopes, downstream affected package closure and selected suites as
separate sets. Canonical mapping: api→backend; web/ui→frontend; database→database and
backend via consumer closure; sdk→contracts and downstream frontend; shared remains
conservative full. Security scopes retain backend/frontend/release/development
obligations using existing group vocabulary, not new duplicate suite names.
Manifest discovery covers actual apps/_,packages/_ layout and all internal dependency
sections, validates names/duplicates/missing refs/cycles. Unknown/malformed input,
rename omissions, incomplete diff or unmapped package yields deterministic full
fallback. CLI expected classification uncertainty is advisory, never a reason to
skip full mandatory lanes. No new business domain/Aggregate/VO/persistence boundary.

## 8. Summary and image failure contracts

Add stable IDs to important ordinary-lane steps only; preserve sequential E3 execution.
Summaries receive native job.status and steps outcomes separately; failure without
known step stays FAILURE/unidentified, cancellation CANCELLED, unknown unavailable;
success with failed outcome explicitly inconsistent. Wording states status at summary
generation, not final conclusion (later upload/post steps can still fail). Actual
checkout comes from successful provenance or actual Git read, never expected SHA;
checkout failure is UNAVAILABLE. No arbitrary step outputs, raw args/errors or ENV.

Image preparation retains command/build/cache/provenance logic and nonzero failure.
Classify explicit source/Compose/graph/cache/build/inspect/receipt/provenance/promotion/
cleanup boundaries with a small feature-local vocabulary. Fixed JSON contains only
category, normalized operation/mode and optional bounded exit status. Unknown errors
UNCLASSIFIED; never infer from raw messages. Cleanup secondary failure is reported
safely without replacing primary failure. Native BuildKit streaming is not expanded.

## 9. Compatibility and security

No API/DTO/SDK/schema/grant/toolchain upgrades or production Docker changes. Root
parser version pinned to existing lock resolution; graph update followed by frozen
installation. No credentials in tests/fixtures/cache/diagnostics. Stubbed git/docker
unit processes operate solely in owned temp dirs, never stand in for genuine hosted
image/Prisma/PostgreSQL tests. Retain image IDs/checkout receipts, strict runner cache
paths/entitlements, source-bound native needs gate, artifact ownership/suffix/retention
and ordinary/main/reusable concurrency contracts. No required-check policy change.

## 10. Test-first verification

RED for actual missing trigger input, native failure summary false negative,
downstream missing suite, disabled mandatory YAML mutation and generic image category.
GREEN after minimal fixes. Semantic mutations cover removed quality, if:false HMR,
continue-on-error runtime, missing gate need/always-success gate, reordered E3, lost
trial suffix, advisory skip and lost composite trigger. Tests validate parsed maps and
specific conditions; helpers do not pretend to execute arbitrary GitHub semantics.
Summary matrix covers native success/failure/cancel/unknown/inconsistent, missing
checkout/timing/malformed timing and output-secret filtering. Image subprocess stubs
cover each feasible explicit boundary, private marker filtering, nonzero exit and
primary/secondary cleanup preservation. Existing CI tests/discovery/gate cases remain.

## 11. Execution, documentation and measurement

Pinned Node24.19.0/pnpm10.34.6; targeted ci-\*.test, format/lint/testlint/docs/preflight/
docs/preflight/contracts/diff and pinned actionlint. Local disk/images limitations
NOT RUN where appropriate; use exact-source Preflight/Sync/Foundation for genuine
quality/typecheck/test/build/DB/migration/CLI/TTY/MFA/browser/HTTPS/persistence/HMR.
No extra stress or warm-cache campaign. Compare final native wall/lane/static/runner
timings with reviewed830/849s, stating cache state and single-sample limits. Read
actual failures, never blind retry/timeout/assertion weakening; after three unresolved
attempts stop/re-plan. Testing docs/task retain RED/GREEN and all historical evidence;
final run receipts in PR description without self-referential commit.

## 12. Plan readiness and delivery

Snapshot formatted then raw SHA256 bound to task/PR before tests/implementation.
Independent read-only review required; no fake approval. Same existing branch/PR,
normal commits/push, no main/force/new PR/merge. Task stays active verification pending
while external gates remain. No unresolved architectural plan issue; settings403 is
reported. Rollback through normal source revert only, never owner data operations.
