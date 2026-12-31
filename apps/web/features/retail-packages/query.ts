import { ShipmentSearchOperator as Op } from "@nexora/shared/shipment";
import { isUuid, parsePagination } from "@nexora/shared/validation";
import { PAGE_SIZE, PAGE_SIZE_OPTIONS, STATUS_TABS } from "./columns.ts";
import {
  filterIdentity,
  type FilterCondition,
  type SavedConfiguration,
} from "./filters.ts";
import type { RetailQuery } from "./types.ts";
export const DEFAULT_RETAIL_QUERY: RetailQuery = {
  status: "all",
  search: "",
  page: 1,
  pageSize: PAGE_SIZE,
  filters: [],
};
const keys = [
  "status",
  "search",
  "page",
  "pageSize",
  "customerId",
  "shipmentQ",
  "filters",
];
export const RETAIL_SEARCH_LENGTH = 256;
export function parseRetailQuery(params: URLSearchParams): RetailQuery {
  if (params.toString().length > 4096) throw Error("INVALID_RETAIL_QUERY");
  for (const key of params.keys()) {
    if (!keys.includes(key) || params.getAll(key).length !== 1)
      throw Error("INVALID_RETAIL_QUERY");
  }
  const pagination = parsePagination(
    params.get("page") ?? undefined,
    params.get("pageSize") ?? String(PAGE_SIZE),
  );
  const status = STATUS_TABS.find(
    (tab) => tab.key === (params.get("status") ?? "all"),
  )?.key;
  const search = params.get("search") ?? "";
  const customerId = params.get("customerId") ?? undefined;
  const shipmentQ = params.get("shipmentQ") ?? undefined;
  if (
    !pagination ||
    !PAGE_SIZE_OPTIONS.some((n) => n === pagination.pageSize) ||
    !status ||
    search.length > RETAIL_SEARCH_LENGTH ||
    (customerId !== undefined && !isUuid(customerId)) ||
    (shipmentQ !== undefined &&
      (!customerId || shipmentQ.length > RETAIL_SEARCH_LENGTH))
  )
    throw Error("INVALID_RETAIL_QUERY");
  // WP3 never applied URL `filters` to Search. Keep navigation and retire that parameter on write.
  return { status, search, ...pagination, customerId, shipmentQ, filters: [] };
}
export function retailQueryString(query: RetailQuery): string {
  const p = new URLSearchParams({
    status: query.status,
    page: String(query.page),
    pageSize: String(query.pageSize),
  });
  if (query.search) p.set("search", query.search);
  if (query.customerId) p.set("customerId", query.customerId);
  if (query.shipmentQ) p.set("shipmentQ", query.shipmentQ);
  parseRetailQuery(p);
  return p.toString();
}
export function tryRetailQueryString(query: RetailQuery): string | null {
  try {
    return retailQueryString(query);
  } catch {
    return null;
  }
}

export function setLinkage(
  query: RetailQuery,
  quickFilter: RetailQuery["quickFilter"],
  removeCustomers = false,
): RetailQuery {
  return {
    ...query,
    page: 1,
    quickFilter,
    filters: removeCustomers
      ? query.filters.filter(({ field }) => field !== "customerId")
      : query.filters,
  };
}
export function applyFilter(
  query: RetailQuery,
  condition: FilterCondition,
  editIndex?: number,
  removeCustomers = false,
): RetailQuery {
  const next = {
    ...query,
    page: 1,
    filters: query.filters.filter((_, index) => index !== editIndex),
  };
  if (condition.field === "hasCustomer")
    return setLinkage(
      next,
      condition.value ? "linked" : "unlinked",
      removeCustomers,
    );
  const filters = [...next.filters];
  filters.splice(editIndex ?? filters.length, 0, condition);
  return {
    ...next,
    filters,
    status: condition.field === "logisticsStage" ? "all" : next.status,
    quickFilter:
      condition.field === "customerId" &&
      condition.operator === Op.IN &&
      query.quickFilter === "unlinked"
        ? undefined
        : query.quickFilter,
  };
}
export function applySavedFilters(
  query: RetailQuery,
  configuration: SavedConfiguration,
): RetailQuery | null {
  let quickFilter = configuration.quickFilter;
  const filters: FilterCondition[] = [];
  for (const condition of configuration.filters ?? []) {
    if (condition.field !== "hasCustomer") {
      filters.push(condition);
      continue;
    }
    const linkage = condition.value ? "linked" : "unlinked";
    if (quickFilter && quickFilter !== linkage) return null;
    quickFilter = linkage;
  }
  if (
    quickFilter === "unlinked" &&
    filters.some(({ field }) => field === "customerId")
  )
    return null;
  return {
    ...query,
    search: configuration.q ?? "",
    quickFilter,
    filters,
    page: 1,
    status: filters.some(({ field }) => field === "logisticsStage")
      ? "all"
      : query.status,
  };
}
export function savedConfiguration(query: RetailQuery): SavedConfiguration {
  return {
    ...(query.search ? { q: query.search } : {}),
    ...(query.quickFilter ? { quickFilter: query.quickFilter } : {}),
    ...(query.filters.length ? { filters: [...query.filters] } : {}),
  };
}

export function areSavedConfigurationsEqual(
  left: SavedConfiguration,
  right: SavedConfiguration,
): boolean {
  const a = applySavedFilters(DEFAULT_RETAIL_QUERY, left);
  const b = applySavedFilters(DEFAULT_RETAIL_QUERY, right);
  return (
    a !== null &&
    b !== null &&
    a.search.trim() === b.search.trim() &&
    a.quickFilter === b.quickFilter &&
    a.filters.length === b.filters.length &&
    a.filters.every(
      (filter, index) =>
        filterIdentity(filter) === filterIdentity(b.filters[index]!),
    )
  );
}
