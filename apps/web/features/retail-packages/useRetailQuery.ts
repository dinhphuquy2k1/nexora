"use client";
import {
  notifyLocationSearchChanged,
  subscribeLocationSearch,
} from "../../lib/navigation/useLocationSearch.ts";
import { getCurrentSessionEpoch } from "../../lib/api/workspace-auth.ts";
import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import {
  DEFAULT_RETAIL_QUERY,
  parseRetailQuery,
  tryRetailQueryString,
} from "./query.ts";
import { shipmentListQuery } from "./presentation.ts";
import { shipmentJsonFits } from "./filters.ts";
import type { RetailQuery } from "./types.ts";
export type RetailQueryChangeOptions =
  | { reset?: boolean; replace?: boolean }
  | boolean;

type MemoryCriteria = Pick<RetailQuery, "filters" | "quickFilter">;
function snapshot(raw: string, memory: MemoryCriteria) {
  try {
    const navigation = parseRetailQuery(new URLSearchParams(raw));
    const filters =
      navigation.status === "all"
        ? memory.filters
        : memory.filters.filter(({ field }) => field !== "logisticsStage");
    return {
      query: { ...navigation, quickFilter: memory.quickFilter, filters },
      invalid: false,
    };
  } catch {
    return { query: DEFAULT_RETAIL_QUERY, invalid: true };
  }
}

export function useRetailQuery(initialSearch: string) {
  const [navigationError, setNavigationError] = useState("");
  const [serverState] = useState(() =>
    snapshot(initialSearch, DEFAULT_RETAIL_QUERY),
  );
  const memory = useRef<{ epoch: number; criteria: MemoryCriteria }>({
    epoch: 0,
    criteria: DEFAULT_RETAIL_QUERY,
  });
  const cache = useRef<{
    raw: string;
    criteria: MemoryCriteria;
    value: ReturnType<typeof snapshot>;
  } | null>(null);
  const getSnapshot = useCallback(() => {
    const raw = window.location.search;
    const criteria =
      memory.current.epoch === getCurrentSessionEpoch()
        ? memory.current.criteria
        : DEFAULT_RETAIL_QUERY;
    const current = cache.current;
    if (current?.raw === raw && current.criteria === criteria)
      return current.value;
    const value = snapshot(raw, criteria);
    cache.current = { raw, criteria, value };
    return value;
  }, []);
  const state = useSyncExternalStore(
    subscribeLocationSearch,
    getSnapshot,
    () => serverState,
  );
  const change = useCallback(
    (patch: Partial<RetailQuery>, options?: RetailQueryChangeOptions) => {
      const reset =
        typeof options === "boolean" ? options : Boolean(options?.reset);
      const replace = typeof options === "object" && options?.replace;
      const { query } = getSnapshot();
      const next = reset
        ? { ...DEFAULT_RETAIL_QUERY, ...patch }
        : { ...query, ...patch };
      const request = shipmentListQuery(next);
      const qs = tryRetailQueryString(next);
      if (qs === null || (request !== null && !shipmentJsonFits(request))) {
        setNavigationError(
          qs === null
            ? "Trạng thái điều hướng không hợp lệ."
            : "Bộ lọc vượt quá giới hạn dữ liệu tìm kiếm. Hãy bớt điều kiện hoặc giá trị và thử lại.",
        );
        return false;
      }
      setNavigationError("");
      const nextSearch = `?${qs}`;
      if (
        window.location.search === nextSearch &&
        query.filters === next.filters &&
        query.quickFilter === next.quickFilter
      )
        return true;
      if (window.location.search !== nextSearch) {
        const nextUrl = window.location.pathname + nextSearch;
        if (replace) window.history.replaceState(null, "", nextUrl);
        else window.history.pushState(null, "", nextUrl);
      }
      memory.current = {
        epoch: getCurrentSessionEpoch(),
        criteria: { filters: next.filters, quickFilter: next.quickFilter },
      };
      notifyLocationSearchChanged();
      return true;
    },
    [getSnapshot],
  );
  return { ...state, change, navigationError, getLiveQuery: getSnapshot };
}
