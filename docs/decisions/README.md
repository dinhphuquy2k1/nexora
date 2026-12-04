# Architecture Decision Records

This directory contains Architecture Decision Records (ADRs) for Nexora. Durable architectural decisions are documented here; task records and PR descriptions reference these decisions rather than restating them.

## Accepted decisions

| Decision                                       | Title                                                                       | Date       | Status   |
| :--------------------------------------------- | :-------------------------------------------------------------------------- | :--------- | :------- |
| [ADR-001](technology-baseline.md)              | Technology baseline & provenance                                            | 2026-10-09 | Accepted |
| [ADR-002](product-scope.md)                    | Product scope & domain boundaries                                           | 2026-10-09 | Accepted |
| [ADR-003](reference-architecture-policy.md)    | Reference architecture & engineering governance policy                      | 2026-10-10 | Accepted |
| [ADR-004](per-app-docker-architecture.md)      | Per-application Docker architecture & shared BuildKit dependency foundation | 2026-10-10 | Accepted |
| [ADR-006](scope-reduction-backup-restore.md)   | Removal of custom Backup/Restore subsystem & test simplification            | 2026-10-13 | Accepted |
| [ADR-007](multi-carrier-architecture.md)       | Multi-Carrier Management, Security Architecture & Independent Identity      | 2026-10-14 | Accepted |
| [ADR-008](tactical-ddd.md)                     | Tactical DDD for Nexora Business Domains                                    | 2026-10-21 | Accepted |
| [ADR-009](mandatory-pre-code-design-review.md) | Mandatory Pre-Code Design Review and Shared Validation Ownership            | 2026-10-21 | Accepted |
| [ADR-010](sync-worker-staging.md)              | PostgreSQL Sync Worker and Current-State Staging                            | 2026-11-02 | Accepted |
| [ADR-011](shipment-domain-data-ownership.md)   | Shipment domain and data ownership                                          | 2026-11-13 | Accepted |
| [ADR-012](shared-ui-base-ui-foundation.md)     | Shared UI architecture: Native-first with Base UI for complex primitives    | 2026-12-04 | Accepted |

## Foundational architectural topics

- [Authentication & session boundaries](authentication.md)
- [API contract ownership & OpenAPI generation](contract-ownership.md)
- [Docker runtime modes & execution topology](docker-modes.md)
- [Local file storage & catalog persistence](storage.md)

## Accepted future direction

- [Multi-carrier management](multi-carrier-architecture.md) — accepted 2026-10-14; supersedes experimental provider login from [unified identity](unified-identity.md). Implementation follows the 6-PR plan (PR 1–4, 6, 7).
- [Unified identity foundation](unified-identity.md) — accepted 2026-10-12; Phase 1 users/credentials merged. Phase 2 provider login is superseded by ADR-007 and removed in implemented Logical PR 2.
