# Nexora Web table engine decision

Status: Accepted. The Customer list integrates the selected engine through NEXORA-085.

Nexora Web uses exact `@tanstack/react-table@9.3.1`. The Web registry
registers column visibility and row-selection eligibility. The Customer
adapter projects the full accepted server page with stable Customer UUIDs
and one visible leaf order. Native markup and controls follow
[ADR-012](shared-ui-base-ui-foundation.md). The feature keeps reads, query,
pagination, authorization and writes. CSS and the renderer own physical geometry.
See [Web Table Platform](../architecture/frontend.md#web-table-platform)
for the current ownership contract.

Customer selection remains disabled. Sorting, grouping, bulk actions,
persisted layout and interactive resizing, pinning or reorder require
separate integration and verification. Retail retains its own rendering and
table behavior. Customer Detail uses the feature-local badge independently
of the list renderer.

The [WP1 integration](https://github.com/dinhphuquy2k1/nexora/pull/85) records
production bundle and browser evidence. The [original feasibility decision](https://github.com/dinhphuquy2k1/nexora/pull/84)
preserves the historical study. Follow current
[Testing Operations](../operations/testing.md#nexora-085-web-table-consumer-acceptance)
for real-consumer checks.
