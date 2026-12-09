# NEXORA-087 · Script lifecycle and test ownership

Status: COMPLETED
Capability: IMPLEMENTED
Verification: VERIFIED

## Scope

Audit tracked script purpose, entrypoints and regression ownership after
PR #85 and PR #86. Consolidate demonstrated overlap in Customer SSR and
Retail settling. Standardize the reuse decision in the existing workflow.

## Design Review & Reuse Decision

Task ID: NEXORA-087
Classification: SIGNIFICANT
Plan revision: rev-2026-12-09-scripts-lifecycle-v1
Reviewed baseline: 5a1cc7dd02b52fdce3951aeb656f17cfda34937c
Design Snapshot: docs/tasks/design-reviews/NEXORA-087-rev-2026-12-09-scripts-lifecycle-v1.md
Design SHA-256: 8c98995548b5d81d72858dcd2a9efc468fe52ab9917c080ba9d7c3a3f3f68f95

### Reuse & Design Audit

| Component          | Existing implementations                          | Domain owner    | Reuse alternatives               | Selected approach                               | Rationale                                      | Risks                             | Verification                               |
| ------------------ | ------------------------------------------------- | --------------- | -------------------------------- | ----------------------------------------------- | ---------------------------------------------- | --------------------------------- | ------------------------------------------ |
| Customer rendering | Customer table SSR and shared list SSR            | Web             | Repeat fixtures or consolidate   | Preserve unique sticky wiring in the owner test | One render for columns and sticky hooks        | Missing accessibility or geometry | Before/after tests and mutation comparison |
| Retail settling    | Existing shared `listFrames` and duplicated waits | Browser tooling | Local helpers or existing helper | Share two-frame waits                           | Same native animation frames and no new module | Timing or transition differences  | Exact-hosted browser smoke                 |
| Script lifecycle   | Existing Implementation Workflow reuse audit      | Governance      | New registry or existing policy  | Extend existing procedure                       | Make lifecycle decisions reviewable            | Generic rules without consumers   | Docs and Preflight                         |

The [design and inventory decisions](../design-reviews/NEXORA-087-rev-2026-12-09-scripts-lifecycle-v1.md)
record the A–G outcomes, retained test owners and verification strategy.

## Domain invariants and Tactical DDD boundaries

Repository tooling owns these changes. Customer and Retail production behavior,
transport, persistence, and authorization stay outside the task.

## Acceptance

- Preserve Web SSR, Customer and Retail browser behavior, discovery and all
  existing integration, security and runtime gates.
- Exercise exact-hosted checks and record independent review.
- Record the owner-controlled branch protection and any remaining limits.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

- Script and harness reuse includes consumer, execution, expected lifetime and verification.
- The Customer SSR and Retail browser owners are documented with their existing verification paths.

### Canonical owners

- docs/ai/IMPLEMENTATION_WORKFLOW.md
- docs/operations/testing.md

### Documentation verification

- pnpm docs:check
- pnpm preflight:check
- pnpm format:check

## Evidence

| Claim                         | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Date       | Result |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- | ------ |
| Prerequisites and baseline    | GitHub merge status and Git ancestry confirm PR #85 at `257dace` and PR #86 at `5a1cc7d` in exact `origin/main`.                                                                                                                                                                                                                                                                                                                                                         | 2026-12-09 | PASS   |
| Focused coverage comparison   | Customer/shared-list SSR was 15/15 on the baseline and 14/14 after consolidation. Both detected five controlled sticky, width, edit, status and duplicate-link mutations with source bytes restored.                                                                                                                                                                                                                                                                     | 2026-12-09 | PASS   |
| Focused tooling and discovery | 73/73 across browser tooling syntax and geometry, discovery baseline membership and workflow contracts after the refactor.                                                                                                                                                                                                                                                                                                                                               | 2026-12-09 | PASS   |
| Exact sticky class RED        | Independent review reproduced a false pass on `8e01d1b` with a marker that merely contained the expected class name.                                                                                                                                                                                                                                                                                                                                                     | 2026-12-09 | FAIL   |
| Exact sticky class GREEN      | Whitespace-token matching rejects the same mutation with the expected sticky class assertion.                                                                                                                                                                                                                                                                                                                                                                            | 2026-12-09 | PASS   |
| Merge and hosted checks       | [PR #87](https://github.com/dinhphuquy2k1/nexora/pull/87) merged at `8d16e2b842d3277703098dcabefebf49c7a3895d`. The final PR Foundation and independent review passed as recorded on the PR. Later main Foundation [48336151172](https://github.com/dinhphuquy2k1/nexora/actions/runs/48336151172) passed release job `148417643444` with runtime browser and development job `148417644256` with HMR on descendant checkout `6d69e15f59a668783cbb023b0a0e1137297a082d`. | 2026-12-09 | PASS   |

## Audit disposition

The [recorded A–G decision](../design-reviews/NEXORA-087-rev-2026-12-09-scripts-lifecycle-v1.md)
accounts for 141 tracked script files. Keep all files. Retire the duplicate
SSR scenario after transferring its distinct hooks. Reuse the existing two
frame wait in 16 Retail call sites. The manual M1 P2 probe stays INVESTIGATE
pending genuine first-paint parity. No WP0 path or v8-only dependency remains.

NEXORA-085 is closed. NEXORA-086 remains in verification pending. Its
recorded external main-protection gate is still unmet, and its post-merge
Foundation release initially failed Chromium startup. Final exact-source
tests and independent review for NEXORA-087 are recorded on its PR.
