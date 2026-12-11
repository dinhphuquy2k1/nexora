# NEXORA-093 · Shipment carrier account projection

Status: PLANNED
Capability: PLANNED
Verification: NOT VERIFIED

## Origin and scope

[NEXORA-092](NEXORA-092-retail-visual-fidelity-follow-up.md) deferred
carrier account labels because the Shipment list projects the provider and
does not project a Carrier Connection identity or display name.

Accountable owner: Shipment API and read-model maintainer. Carrier Connection
maintainers review the association and access boundary. The Product Owner
decides whether to prioritize the contract.

## Acceptance criteria

- The Shipment list can return an authoritative nullable display label from its
  persisted Carrier Connection association. The label is scoped to the
  authenticated owner. An absent, deleted or wrong-owner connection yields no
  label or account identifiers.
- Multiple accounts for the same provider display their own names. Renames,
  missing associations and legacy rows behave according to the agreed list
  contract. Provider-only rendering stays available.
- Verify an authorized association and a foreign-owner case through the actual
  list endpoint. Update the OpenAPI and SDK contracts together if approved.
  The list read avoids per-row or additional client requests.
- The UI displays the label when present, preserves tracking Copy and Detail,
  and keeps the full text accessible when the visual line truncates.

## Documentation Impact

Documentation Impact: NONE

### Reason

This record tracks deferred work. The data and UI contracts stay as recorded
until the owner accepts and implements a scoped plan.

## Evidence

| Claim                  | Evidence                                                                                                                                                                                                                  | Date       | Result |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Current contract audit | The Shipment summary DTO, read projection and generated SDK expose provider without account display metadata. The Prisma Shipment stores a nullable connection reference and the Carrier Connection DTO owns displayName. | 2026-12-11 | PASS   |
