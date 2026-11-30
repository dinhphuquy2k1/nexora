/** Presentation only; accepted snapshots and request authority remain feature-owned. */
export function shouldShowListSkeleton({
  loading,
  manualRefreshing,
  hasRows,
}: {
  loading: boolean;
  manualRefreshing: boolean;
  hasRows: boolean;
}): boolean {
  return manualRefreshing || (loading && !hasRows);
}
