# NEXORA-090 · Customer date display contract

Status: PLANNED
Capability: PLANNED
Verification: NOT VERIFIED

## Origin and scope

Finding C from [NEXORA-089](NEXORA-089-customer-detail-edit-visual-migration.md)
identified device-dependent Customer and Address creation dates in Customer
Detail. Obtain the owner's decision for viewer-local, UTC or Vietnam
(Asia/Ho_Chi_Minh) display. Evaluate ordinary dates, day and year rollovers and
invalid values across host zones. Preserve the ISO timestamp, API serialization,
storage and other feature-specific display policies.

## Documentation Impact

Documentation Impact: NONE

### Reason

This record tracks a pending choice. The canonical Customer display contract
will be updated when the owner decides the policy.

## Evidence

| Claim         | Evidence                                                                                                                                                                                                                   | Date       | Result |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Display audit | The Customer API returns ISO8601 instants. The current formatter showed 26/10/2026 and 31/12/2026 under UTC, and 27/10/2026 and 1/1/2027 under Asia/Ho_Chi_Minh for the same instants. Customer display policy is pending. | 2026-12-10 | PASS   |
