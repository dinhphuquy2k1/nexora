# Web table engine feasibility for Nexora

Status: Selected Web table engine. NEXORA-084 completed feasibility. NEXORA-085
implements the first production integration in the Customer list.

## Decision

Select `@tanstack/react-table@9.3.1` for the Web adapter. Native Nexora
primitives remain authoritative for interaction and presentation under
[ADR-012](shared-ui-base-ui-foundation.md). The WP0 fixture compared optional
column visibility, ordering, logical pinning, sizing, resizing, row selection
and pagination. Those comparisons describe fixture capabilities.

The tested fallback is v8.21.3. It had a smaller comparison bundle. Moving
between engine versions would require review of the feature and logical-region
contracts. The [WP1 evidence](../tasks/active/NEXORA-085-table-platform-wp1.md#staff-review-remediation)
records the production cost and the actual registered mechanics.

## Measured comparison

Same statically prerendered Next 16.3.8 route, React/DOM 19.3.0, TypeScript
5.9.3, Node 24.19.0, pnpm 10.34.6 and Chromium 156.0.8078.79. All builds
use the same native checkbox/tokens, literal Retail registry, renderer and
two synthetic pages. No server query comes from an engine. v8 and v9 are
MIT. V8 resolves table-core 8.21.3 and peers with React/DOM >=16.8.
V9 resolves table-core 9.3.1, React Store 0.11.4 and Store 0.11.3; its React
peer is >=18. The fixture lock pins the resolved versions and integrity.

| Variant | Decoded route JS | Transfer bytes | webpack build |
| ------- | ---------------: | -------------: | ------------: |
| native  |        458,493 B |      137,904 B |        36.2 s |
| v8      |        508,099 B |      150,734 B |        33.8 s |
| v9      |        516,950 B |      153,849 B |        36.0 s |

The v9 increment versus v8 is +3,115 transferred bytes and +8,851 decoded bytes. The benchmark records the browser's
decoded and transferred JS for the initial route, inclusive of Next/React.
The comparison provides one local observation per engine. The interaction
measurement includes CDP calls and two frames. The modest transferred
delta is acceptable for the opt-in API, typed logical regions and verified
selection contract. Retest a real consumer and production bundle in WP1.

Both engines pass the common native renderer, SSR, hydration, development
StrictMode replay, row/pagination and scroll/layout assertions. v9 represents
selected entries as `true` only. `getIsSomePageRowsSelected()` stays true
when all eligible rows are selected in v9 and returns false in v8. Keep the
mixed state derived from `some && !all`. Explicitly disable Shift range
selection in v9. Normalize incoming v8 false entries when comparing snapshots.
V9's start/end and separate sizing/resizing features differ from v8's
left/right and integrated resizing. The fixture exercises actual header page
toggling while preserving selected off-page UUIDs.

## Ownership and limitations

The feature controllers continue to own committed query, accepted read,
selection eligibility, owner/epoch, mutation settlement and server totals.
The selected row model represents loaded rows. A feature derives selected
IDs from truthy controlled entries and reports absent IDs as outside the
current visible page or not displayed. Server membership is a separate
query. A future allMatching, sorting or grouping request needs its own
authorized backend contract.

The renderer stays native HTML and feature-owned mobile cards. One visible
leaf layout drives colgroup, header, loaded and skeleton cells. WP0 exercised indeterminate selection using the
existing native Checkbox ref. Any production selection policy belongs to the
feature. The compatibility fixture exercises synthetic data. A production adoption
review needs separate evidence for authorization, data fetching, mutations,
RTL, assistive technology and actual provider formats.

Rollback in WP1 would remove the adapter and exact Web dependency and restore
the established native projection while retaining feature query/read and
write handlers. WP0 adds a comparison fixture outside the pnpm workspace and
a separate lock. WP0 did not alter the production dependency graph.

## References

- [NEXORA-084 versioned plan](../tasks/design-reviews/NEXORA-084-rev-2026-12-08-table-platform-wp0-v2.md)
- [TanStack v9 announcement](https://tanstack.com/blog/announcing-tanstack-table-v9)
- [React migration guide](https://tanstack.com/table/latest/docs/framework/react/guide/migrating)
- [React controlled table state](https://tanstack.com/table/latest/docs/framework/react/guide/table-state)
- [Row selection](https://tanstack.com/table/latest/docs/framework/react/guide/row-selection)
- [Column pinning](https://tanstack.com/table/latest/docs/guide/column-pinning)
- [Manual pagination](https://tanstack.com/table/latest/docs/framework/react/guide/pagination)

## WP1 production adoption (NEXORA-085)

WP1 pins exact v9.3.1 for the Web workspace and integrates it into the native
Customer list. The registration provides column visibility and row-selection
eligibility. Customer explicitly denies selection. The core row model
preserves accepted server order and the full page. Customer owns server paging
and authorization, and CSS owns the rendered widths and sticky positions.
The [NEXORA-085 evidence](../tasks/active/NEXORA-085-table-platform-wp1.md#staff-review-remediation)
records cold production-route measurements and acceptance. This integration
section describes code scope and leaves rollout status to the task and PR.
