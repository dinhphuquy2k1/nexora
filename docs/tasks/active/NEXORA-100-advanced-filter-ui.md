# NEXORA-100 · Retail Advanced Filter UI

Status: VERIFICATION PENDING
Capability: IMPLEMENTED
Verification: PARTIALLY VERIFIED

## Design Review & Reuse Decision

Task ID: NEXORA-100
Task Reference: docs/tasks/active/NEXORA-100-advanced-filter-ui.md
Classification: SIGNIFICANT
Plan revision: rev-2026-12-16-wp4-v2
Reviewed baseline: bca816e73d89df221b533736267dda04d8d6fe50
Design Snapshot: docs/tasks/design-reviews/NEXORA-100-rev-2026-12-16-wp4-v2.md
Design SHA-256: 78b449a8397989e1e7efdea299499bfc1c6f3d97738c17dd4849f58d82a83e90

The [WP4 design snapshot](../design-reviews/NEXORA-100-rev-2026-12-16-wp4-v2.md)
records the reuse and token matrices, scope, reference provenance and checks.
[WP3](../completed/NEXORA-098-saved-filter-preferences.md) established the saved
wire budget and recovery policy. [NEXORA-099](NEXORA-099-main-branch-enforcement.md)
retains the external owner gate. This task does not set a record quota.

### Reuse & Design Audit Matrix

| Component         | Existing implementations                                                | Domain owner                  | Reuse alternatives                               | Selected approach                                           | Rationale                                              | Risks                                       | Verification                                       |
| ----------------- | ----------------------------------------------------------------------- | ----------------------------- | ------------------------------------------------ | ----------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------- | -------------------------------------------------- |
| Filter surface    | `FilterPopoverShell`, `Button`, `SearchableCombobox`, `Overlay`         | Web application and shared UI | Native inputs, existing shell or copied portal   | Existing primitives with scoped anchored editor composition | One disclosure owner and shared interaction policy     | Nested focus and geometry                   | Browser focus, position and visual regions         |
| Search            | `useRetailQuery`, `shipmentListQuery`, `useShipmentRead`, Workspace SDK | Retail                        | URL only, duplicate loader or existing lifecycle | Memory criteria and full typed request reuse                | Preserve scoped navigation and current admission logic | Old responses and URL migration             | Native tests and authenticated HTTP                |
| Saved preferences | Filter Preferences v3 and Workspace SDK                                 | Retail                        | Mock store, generic settings or actual API       | On-demand CRUD with revision checks                         | Resource and query lifecycles are independent          | Stale edits and ambiguous mutation outcomes | HTTP cases, conflict controls and transport limits |

## Domain invariants and Tactical DDD boundaries

Shipment owns Search and the result population. Preferences owns saved wire
criteria and revision checking. The Retail UI owns draft/applied coordination
and display. Customer options provide labels and IDs under the existing owner
scope. Assignment and Sharing retain their settled-read authorization gates.

## Documentation Impact

Documentation Impact: REQUIRED

The Frontend architecture owns the Retail state and disclosure model. Testing
owns reproducible coverage and visual evidence. API Contract continues to own
Search and Preference wire semantics. Verify with `pnpm docs:check` and
`pnpm preflight:check`.

## Evidence

| Claim                  | Evidence                                                                                                                                                          | Date       | Result |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Baseline and reference | Verified latest main and PR94 merge at `bca816e73d89df221b533736267dda04d8d6fe50`. Both ZIP and SPEC raw digests match the owner inputs recorded in the snapshot. | 2026-12-16 | PASS   |
