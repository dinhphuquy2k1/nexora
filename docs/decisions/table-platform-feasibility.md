# Web Table Platform engine

Status: Selected architecture. Customer adoption is tracked by [PR #85](https://github.com/dinhphuquy2k1/nexora/pull/85).

## Decision

Select exact `@tanstack/react-table@9.3.1` as the sole headless row and column
engine for Web. Tier B owns the registration of shared table mechanics.
Native semantic table markup remains feature-owned.

`@nexora/ui` continues to own interaction primitives. Feature modules own
column meaning, visual rendering, local layout choices, authorized read
acceptance, committed URL query, selection eligibility and intent, actions
and mutation reconciliation. Server-side pagination, sorting, grouping and
aggregate computations remain backend contracts. Never sort or group only a
loaded server page while presenting it as the complete dataset.

## Integration constraints

- Pin the dependency exactly, with the root workspace frozen lock.
- Use stable domain UUIDs for row identity; do not select by row index.
- Keep feature server/query state authoritative; no duplicate table-owned
  fetcher or second selection state.
- The Customer pilot preserves the seven native tracks and the server's row
  order and keeps selection disabled. Bulk actions, sorting, grouping, resize
  and reorder interactions need their own feature scope.
- Retail keeps its existing feature-owned columns, presets, sticky geometry
  and mobile cards separately from this pilot.
- Verify the actual Web consumer with typecheck, build, SSR/hydration,
  browser geometry, authorization and existing regression suites.

## References

- [Frontend architecture](../architecture/frontend.md)
- [Testing operations](../operations/testing.md)
- [Base UI foundation](shared-ui-base-ui-foundation.md)
- [TanStack React Table](https://tanstack.com/table/latest/docs/framework/react/overview)
- [Original decision](https://github.com/dinhphuquy2k1/nexora/pull/84)
