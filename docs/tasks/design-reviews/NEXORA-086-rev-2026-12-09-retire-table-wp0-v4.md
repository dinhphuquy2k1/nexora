# NEXORA-086 · Final evidence integrity hardening v4

Task ID: NEXORA-086
Classification: SIGNIFICANT
Plan revision: rev-2026-12-09-retire-table-wp0-v4
Reviewed baseline: 257dacec087ceab315ac620b79e61b41a9d84006
Reviewed PR head: 0044b951b22f2969d2759eb0abaa39905e36970b
Documentation Impact: REQUIRED

## 1. Baseline and scope

PR #85 is merged. PR #86 is open, ready for review and mergeable. The 65-case and hosted PASS receipts apply to the reviewed head, whose synthetic checkout is `622c73c`. The project entry route, workflow, ADR-009, governance/test owners, task histories and actual diff establish that only documentation, evidence and CI checking are in scope. No production, dependency, application tests, previous snapshot bytes, historical outcomes or existing retirement decisions change.

| Finding                  | Classification                                                                    | Selected response                                                                                                                          |
| ------------------------ | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| P1-01 Main protection    | Confirmed governance gap and external owner action                                | Record live protection, exact check names, administrator ruleset steps and required revalidation. Push detection remains defense in depth. |
| P1-02 Completed Evidence | Confirmed defect                                                                  | Extend the existing Git delta to retain the visible canonical Evidence row multiset in completed modifications and closure.                |
| P2-01 Receipt provenance | Confirmed governance gap in design; reproduce against both event modes before fix | Bind the unchanged four-column receipt to the exact deleted paths in the cleanup task's own checksummed design snapshot.                   |
| P2-02 Historical links   | Documented lifecycle distinction; test suspected path/metadata gaps               | Retain only same-task closure resolution, add missing negative tests and change the resolver only for demonstrated defects.                |
| P3-01 Rollback           | Historical wording, no production defect                                          | Clarify current rollback in Testing Operations and retain historical text/evidence.                                                        |
| P3-02 Review state       | Independent review and submitted GitHub approval are distinct                     | Request separate exact-head engineering review and report actual GitHub review state.                                                      |

## 2. Mandatory reuse audit

| Component            | Existing implementations                                          | Domain owner     | Reuse alternatives                                        | Selected approach                                                                                    | Rationale                                                                    | Risks                                                 | Verification                                                                    |
| -------------------- | ----------------------------------------------------------------- | ---------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------- |
| Evidence row history | `scripts/preflight-policy-check.mjs` visible rows and Git closure | Governance       | File freeze, new checker, existing closure guard          | Reuse row extraction and counter for closure and completed edits                                     | Allows corrections outside historical outcomes and new schema-valid evidence | Hidden, detached or duplicate rows                    | Actual Git negative and positive fixtures                                       |
| Evidence schema      | `scripts/docs-check-lib.mjs` Evidence validation                  | Docs             | Duplicate schema or reuse                                 | Reuse shared validator for changed governed evidence                                                 | One schema authority                                                         | Legacy completed records without canonical evidence   | Validate tracked canonical history and new tables; preserve grandfathered prose |
| Cleanup provenance   | Existing PR binder, snapshot SHA and retirement receipt           | Governance       | New receipt schema, remote API, immutable plan scope      | Retain four columns and require matching explicit file scope from the task's Git-backed own snapshot | Valid owner-bound scope works in both modes, with no extra service           | A writer can propose a new plan or change the checker | Real Git PR/push fixture and actual candidate                                   |
| Closed-task links    | `resolvesClosedTaskLink` and docs tests                           | Docs             | Rewrite historical link, placeholder, existing resolution | Keep same-task completed resolution and reject malformed source or filesystem aliases                | Preserve original snapshot bytes                                             | GitHub current renderer has no lifecycle routing      | Legitimate and broken/other-ID/malformed/symlink/traversal links                |
| Branch prevention    | GitHub Rulesets and existing Foundation jobs                      | Repository owner | New workflow or managed main protection                   | Administrator configuration outside this PR                                                          | Pre-update enforcement lives on GitHub                                       | Unknown actors and reviewer approval                  | Effective rules and status contexts after owner action                          |

## 3. Completed Evidence integrity

For complete records changed in place, use Git base and HEAD regular Markdown and preserve the established identity and completed status. Use the existing visible canonical table and match exact cells and count. Formatting whitespace, ordering and additions are permitted while all prior rows must remain visible in the canonical contiguous table. Apply the same multiset to closure. Candidate Evidence tables are validated using the existing schema, including result and date. A legacy record with no canonical table and no new Evidence section is outside the row-audit schema. Block missing Git objects and type changes through the established checks.

## 4. Retirement provenance and prevention boundary

Require a valid versioned task/snapshot identity and raw SHA-256 for every receipt supplier. `## SPIKE retirement scope` lists exact repository paths in the immutable cleanup snapshot. The PR supplier is its single active bound task. Push suppliers come from the existing changed-task receipt scan, must remain bound to their own Git-backed snapshot, and still cannot reuse an old receipt by moving it. The snapshot must explicitly name the prior completed record and each deleted file for that retirement. Git can verify this recorded scope, while a reviewer verifies actual authorization, eligibility, open PRs, and protection obligations. A direct writer may modify repository-controlled code. Effective branch rules and restricted bypass actors are an external requirement. No repository settings change is authorized here.

## 5. Historical compatibility, verification and rollback

Current links use the completed path. Original WP1 snapshot bytes and old path are preserved at their original Git revision. The current GitHub renderer does not apply local lifecycle resolution. Existing application rollback concerns only production adapter and behavior and never requires a WP0 fixture or volume reset.

NEW this plan only. EDIT existing preflight and tests, docs-link checker/tests only for proven defects, Task Workflow, Testing Operations, NEXORA-086 active task and PR description. DELETE no additional files. Preserve previous v1–v3, WP1 snapshots and prior FAIL rows. Before implementation reproduce completed history loss and unrelated receipt under actual Git PR/push events. Rerun existing tests plus new positives and negatives, frozen install, targeted and full quality, exact hosted Preflight/Foundation and independent review. Revert the new governance commits normally if needed. Owner configures and verifies branch protection and decides whether to merge.

## SPIKE retirement scope

- `docs/tasks/completed/NEXORA-084-table-platform-wp0.md`
- `docs/tasks/design-reviews/NEXORA-084-rev-2026-12-08-table-platform-wp0-v1.md`
- `docs/tasks/design-reviews/NEXORA-084-rev-2026-12-08-table-platform-wp0-v2.md`
