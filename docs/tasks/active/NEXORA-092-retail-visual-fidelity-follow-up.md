# NEXORA-092 · Retail visual fidelity follow-up

Status: PLANNED
Capability: PLANNED
Verification: NOT VERIFIED

## Scope

Align the Retail selection controls, Customer unlinked hint, header actions
and footer with the supplied PO references. The Shipment list continues to
show provider-only tracking metadata.

## Design Review & Reuse Decision

Task ID: NEXORA-092
Classification: SIGNIFICANT
Plan revision: rev-2026-12-11-retail-visual-follow-up-v1
Reviewed baseline: ff547f0b8f4d4360ca4c6e8f3fd5fe7bc7b38546
Design Snapshot: docs/tasks/design-reviews/NEXORA-092-rev-2026-12-11-retail-visual-follow-up-v1.md
Design SHA-256: 21d84d77d9b5352f38f9c228877a7d1359722667ea6faad2a092ed030dde3799

The [visual comparison and reuse audit](../design-reviews/NEXORA-092-rev-2026-12-11-retail-visual-follow-up-v1.md)
records scope, invariants, risks and the verification plan.

## Documentation Impact

Documentation Impact: REQUIRED

The frontend architecture owns selection counts, placeholder semantics and
the carrier projection boundary. The design system owns the scoped control
treatment. Testing documentation records the Retail browser assertions.

Verification uses `pnpm docs:check` and `pnpm preflight:check`.

## Evidence

| Claim                | Evidence                                                                                                  | Date       | Result |
| -------------------- | --------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Reference provenance | Verified the supplied ZIP SHA-256 and compared the two PO images to rendered baseline desktop and mobile. | 2026-12-11 | PASS   |
| Baseline Retail Node | Five existing Retail suites passed 91/91 on a source tree identical to ff547f0.                           | 2026-12-11 | PASS   |
