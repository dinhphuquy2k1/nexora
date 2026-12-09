# Web table engine — Nexora

Status: Selected architecture. Production integration tracked by NEXORA-085.

## Decision

Nexora Web uses `@tanstack/react-table@9.3.1` as its headless table engine.
Use one engine for table row/column mechanics and no parallel legacy engine
implementation. The table engine is a Web concern, not an `@nexora/ui`
primitive and not a replacement for native semantic table markup.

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
- Retain Customer's native seven-track visual and accessibility contract.
- Retain Retail's feature-owned columns, presets, sticky geometry and mobile
  cards when its migration is separately scoped.
- Enable cross-page or all-matching selection, bulk actions, sorting and
  grouping only with separately reviewed feature/backend semantics.
- Verify the actual Web consumer with typecheck, build, SSR/hydration,
  browser geometry, authorization and existing regression suites.

## References

- [Frontend architecture](../architecture/frontend.md)
- [Testing operations](../operations/testing.md)
- [Base UI foundation](shared-ui-base-ui-foundation.md)
- [TanStack React Table](https://tanstack.com/table/latest/docs/framework/react/overview)
