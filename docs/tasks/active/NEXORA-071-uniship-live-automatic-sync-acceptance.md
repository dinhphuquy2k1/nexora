# NEXORA-071 — Uniship Live Acceptance & Automatic Sync Activation

Status: PLANNED
Capability: IMPLEMENTED
Verification: NOT VERIFIED

## Origin and Scope

Follow-up external live acceptance and staged operational readiness transferred from closed
[NEXORA-070](../completed/NEXORA-070-uniship-automatic-sync-acceptance.md) under
[Task workflow §1.7](../../ai/TASK_WORKFLOW.md#17-closing-a-task-after-merge).

Scope covers capability verification and gated owner-runtime acceptance using existing
Sync, Carrier, Shipment, Reconciliation, and Uniship components without building a new Sync
Engine, scheduler, UI screen, or threshold model:

- Owner-confirmed business decisions retained verbatim: current Uniship test account only
  (primary account out of scope), maintain `MANUAL_ONLY` until Stage 5 gates and explicit
  authorization are met, intended `AUTO` interval `60` minutes, previously approved manual
  `SYNC_ENABLED=true`, `UNISHIP_LIVE_AUTHORIZED=true` within approved scope, current
  `UNISHIP_RECONCILIATION_POLICY_JSON` blank (`OFF`), approved operational thresholds
  `maxNewlyMissing=20` / `maxMissingRatioBps=500` / `maxObservedDropRatioBps=1000` (not
  implicit production defaults and no custom small-account threshold), retain test
  credentials/data, no backup/restore/export/clone without explicit owner request, and
  keep `PUBLIC_HTTPS` acceptance in
  [NEXORA-046](NEXORA-046-production-https-acceptance.md) and CI optimizations out of scope.
- Operational runbook ownership stays solely in
  [NEXORA-058](../evidence/NEXORA-058/external-gates-and-runbook.md). No provider request,
  runtime restart/upgrade, ENV edit, Reconciliation activation, live baseline mutation, or
  `AUTOMATIC` activation is authorized merely by task planning.

## Documentation Impact

Documentation Impact: REQUIRED

### Changed facts

- Close `NEXORA-070` into `docs/tasks/completed/` with PR #70 merge/CI provenance and fixed
  relative links (`NEXORA-069`, `NEXORA-058` runbook), transferring unresolved external
  acceptance to `PLANNED` `NEXORA-071`.

### Canonical owners

- `docs/tasks/completed/NEXORA-070-uniship-automatic-sync-acceptance.md`
- `docs/tasks/completed/NEXORA-069-uniship-reconciliation-acceptance.md`
- `docs/tasks/evidence/NEXORA-058/external-gates-and-runbook.md`
- `docs/tasks/active/NEXORA-071-uniship-live-automatic-sync-acceptance.md`

### Documentation verification

- `pnpm docs:check`

## Acceptance Criteria

- [ ] `AC01`–`AC02`: `NEXORA-070` closed cleanly; `NEXORA-071` read-only inspection, reuse
      audit matrix, and immutable design snapshot recorded.
- [ ] `AC03`–`AC04`: Owner runtime readiness and live Backend fee API (`GET /api/shipments`,
      `GET /api/shipments/:id`) acceptance completed read-only.
- [ ] `AC05`–`AC06`: Exactly one separately authorized repeated Manual `FULL` verified with
      stable canonical parcel identity and transition/history idempotency.
- [ ] `AC07`–`AC08`: External source completeness/cross-page/omission semantics and mandatory
      3-parcel warehouse milestone (`UTC+7 -> UTC -> Asia/Ho_Chi_Minh`) comparison passed.
- [ ] `AC09`–`AC10`: Separately authorized Stage 4 Reconciliation policy activation
      (`20/500/1000`) and qualified `FULL` trusted baseline establishment verified.
- [ ] `AC11`–`AC12`: Separately authorized Stage 5 `AUTOMATIC` scheduling activation and
      first naturally due `AUTO` job completion-based `next_run_at` observed.
- [ ] `AC13`–`AC16`: Stop/fencing evidence, canonical local/exact-source CI verification,
      independent read-only review, synchronized documentation, and zero unauthorized
      provider/runtime/data mutations confirmed.

## Evidence

| Claim                                        | Evidence                                                                                                                                                                | Date       | Result |
| :------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------- | :----- |
| Baseline verification and NEXORA-070 closure | Closed `NEXORA-070` via `git mv` with PR #70 (`7491e61f1064325d741185fd16146bf4a96f9608`) receipts and transferred unresolved live acceptance to `PLANNED` `NEXORA-071` | 2026-11-29 | PASS   |
