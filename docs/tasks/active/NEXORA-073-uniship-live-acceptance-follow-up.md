# NEXORA-073 — Uniship live acceptance follow-up

Status: PLANNED
Capability: IMPLEMENTED
Verification: NOT VERIFIED

## Scope and authorization

Named owner for unexecuted external acceptance transferred from merged
[NEXORA-071](../completed/NEXORA-071-uniship-live-automatic-sync-acceptance.md).
No new feature, gate, provider request or runtime action is authorized by transfer.
Historical observations/tests remain in071/070/069, not current owner-state evidence.

Retain test-account-only scope, MANUAL_ONLY, blank reconciliation, interval60 and
approved20/500/1000 settings until original gates and separate authorizations hold.
The only operational sequence remains
[NEXORA-058](../evidence/NEXORA-058/external-gates-and-runbook.md).
No primary account, backup/restore/export/clone or owner volume reset.

## Acceptance carried forward — none newly executed

- [ ] Current homogeneous owner runtime revision/configuration compatibility.
- [ ] Authenticated Backend fee list/detail readback.
- [ ] Exactly one separately authorized repeated Manual FULL and real identity/idempotency.
- [ ] External source completeness, cross-page and omission semantics.
- [ ] Mandatory three-parcel warehouse milestone comparison under existing timezone policy.
- [ ] Qualified FULL trusted reconciliation baseline and Stage4 authorized activation.
- [ ] Stage5 authorized AUTO60 and natural completion-based schedule observation.
- [ ] Owner stop/fencing acceptance within separately authorized scope.

## Design Review & Reuse Decision

Task ID: NEXORA-073
Classification: SIGNIFICANT
Plan revision: rev-2026-11-29-live-acceptance-follow-up-v1
Reviewed baseline: 6dbe5364b3ceee967c4701801c2464fcf1c28655

Planning-only transfer reuses071 v1's selected engine, scope and runbook. Before any
future implementation/operational execution, re-inspect current source/environment,
record applicable scoped plan/snapshot and obtain the separate action authorization.
No material implementation is begun here; prior snapshots stay immutable.

| Field                    | Decision                                                       |
| ------------------------ | -------------------------------------------------------------- |
| Component                | Existing Uniship acceptance checkpoints                        |
| Existing implementations | 071 task/snapshot,058 runbook, existing Sync/Shipment/Carrier  |
| Domain owner             | Operations/owner; existing domain boundaries                   |
| Reuse alternatives       | Reuse canonical058 versus duplicate operational sequence       |
| Selected approach        | Carry only original unexecuted criteria; no new runbook/engine |
| Rationale                | Preserve truthful acceptance and separate authorization        |
| Risks                    | Historical audit mistaken for current runtime verification     |
| Verification             | Future executed owner-scope evidence, separately authorized    |

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

Acceptance ownership transfer only; no activation or runtime fact changes.

### Canonical owners

This task, completed071 and canonical058 ownership link.

### Documentation verification

pnpm docs:check and preflight:check; future live verification remains unexecuted.

## Evidence

No new operational verification. Historical technical receipts remain in071;
no PASS is inferred for any transferred criterion.

| Claim                                    | Evidence                                                                                                                                                                                                                                                                     | Date       | Result |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Baseline and planning identity inspected | git fetch origin/main6dbe536, PR71 merge/API receipts verified, clean initial tree, no open PR, IDs072/073 absent from active/completed/snapshots; branch fix/retail-display-and-search-controls created from main. Planning/transfer evidence only, no UI/live verification | 2026-11-29 | PASS   |

## Domain Invariants and Tactical DDD boundaries

No new business domain, Aggregate, Value Object, repository or domain service is
introduced. Nexora Shipment ownership, exact transport/storage precision, API/SDK,
Sync fences and operational authorization remain unchanged. This task is presentation
or planning-only acceptance ownership; it cannot authorize provider/runtime mutation.
