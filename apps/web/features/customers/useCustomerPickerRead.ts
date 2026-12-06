"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { CustomerInputLimits, CustomerStatus } from "@nexora/shared";
import type { ComboboxPagination, SearchableComboboxStatus } from "@nexora/ui";
import { customerApi } from "./api.ts";
import { customerError } from "./errors.ts";
import type { CustomerPage, Query, Summary } from "./types.ts";

export const CUSTOMER_PICKER_PAGE_SIZE = 20;
export const CUSTOMER_PICKER_DEBOUNCE_MS = 300;

export type RequestIdentity = {
  readonly generation: number;
  readonly requestId: number;
};

export interface CustomerPickerReadResult {
  readonly customers: CustomerPage["customers"];
  readonly pagination: CustomerPage["pagination"];
}

export interface CustomerPickerReadApi {
  readonly list: (
    query: Query,
    signal?: AbortSignal,
  ) => Promise<CustomerPickerReadResult>;
}

export interface CustomerPickerReadState {
  readonly sessionId: number;
  readonly generation: number;
  readonly requestId: number;
  readonly active: boolean;
  readonly datasetQuery: string;
  readonly items: readonly Summary[];
  readonly total: number | undefined;
  readonly nextPage: number | null;
  readonly status: SearchableComboboxStatus;
  readonly appendKind: "idle" | "loading-more" | "load-more-error" | "complete";
  readonly appendErrorMessage: string | null;
  readonly appendAttempt: number;
}

const EMPTY_ITEMS: readonly Summary[] = [];

const useIsoLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

export function normalizeCustomerSearchQuery(raw: string): string {
  return raw.trim();
}

export function buildCustomerListQuery(
  normalizedQuery: string,
  page: number,
  pageSize = CUSTOMER_PICKER_PAGE_SIZE,
): Query {
  return normalizedQuery
    ? {
        q: normalizedQuery,
        status: CustomerStatus.ACTIVE,
        page,
        pageSize,
      }
    : {
        status: CustomerStatus.ACTIVE,
        page,
        pageSize,
      };
}

export function buildCustomerDatasetKey(
  sessionId: number,
  generation: number,
  normalizedQuery: string,
): string {
  return `customer-picker:${sessionId}:${generation}:${normalizedQuery}`;
}

export function dedupeCustomersById(
  existing: readonly Summary[],
  incoming: readonly Summary[],
): { items: Summary[]; addedCount: number } {
  const seen = new Set<string>(existing.map((item) => item.id));
  const merged = [...existing];
  let addedCount = 0;

  for (const item of incoming) {
    if (seen.has(item.id)) {
      continue;
    }
    seen.add(item.id);
    merged.push(item);
    addedCount += 1;
  }

  return { items: merged, addedCount };
}

export function applyInitialPageResult(
  previous: CustomerPickerReadState,
  result: CustomerPickerReadResult,
): CustomerPickerReadState {
  const { customers, pagination } = result;

  if (pagination.page !== 1) {
    return {
      ...previous,
      items: EMPTY_ITEMS,
      total: undefined,
      nextPage: null,
      status: {
        kind: "error",
        message: "Dữ liệu phân trang khách hàng không hợp lệ.",
      },
      appendKind: "idle",
      appendErrorMessage: null,
    };
  }

  const { items: uniqueItems } = dedupeCustomersById(EMPTY_ITEMS, customers);
  if (uniqueItems.length === 0) {
    if (pagination.total > 0 || pagination.totalPages > 0) {
      return {
        ...previous,
        items: EMPTY_ITEMS,
        total: undefined,
        nextPage: null,
        status: {
          kind: "error",
          message: "Dữ liệu phân trang khách hàng không đồng nhất.",
        },
        appendKind: "idle",
        appendErrorMessage: null,
      };
    }

    return {
      ...previous,
      items: EMPTY_ITEMS,
      total: 0,
      nextPage: null,
      status: {
        kind: "empty",
        message: previous.datasetQuery
          ? "Không tìm thấy khách hàng phù hợp."
          : "Chưa có khách hàng đang hoạt động.",
      },
      appendKind: "complete",
      appendErrorMessage: null,
    };
  }

  const hasMore =
    pagination.page < pagination.totalPages &&
    uniqueItems.length < pagination.total;

  return {
    ...previous,
    items: uniqueItems,
    total: pagination.total,
    nextPage: hasMore ? 2 : null,
    status: { kind: "ready" },
    appendKind: hasMore ? "idle" : "complete",
    appendErrorMessage: null,
    appendAttempt: hasMore ? 1 : 0,
  };
}

export function applyAppendPageResult(
  previous: CustomerPickerReadState,
  expectedPage: number,
  result: CustomerPickerReadResult,
): CustomerPickerReadState {
  const { customers, pagination } = result;
  const { items: merged, addedCount } = dedupeCustomersById(
    previous.items,
    customers,
  );

  const invalidPagination =
    pagination.page !== expectedPage || pagination.total < merged.length;
  const noProgress =
    (customers.length === 0 || addedCount === 0) &&
    pagination.page <= pagination.totalPages;

  if (invalidPagination || noProgress) {
    return {
      ...previous,
      items: merged.length > previous.items.length ? merged : previous.items,
      nextPage: expectedPage,
      appendKind: "load-more-error",
      appendErrorMessage:
        "Không có thêm dữ liệu mới hoặc thông tin phân trang đã thay đổi.",
      appendAttempt: previous.appendAttempt + 1,
    };
  }

  const hasMore =
    pagination.page < pagination.totalPages && merged.length < pagination.total;

  return {
    ...previous,
    items: merged,
    total: pagination.total,
    nextPage: hasMore ? expectedPage + 1 : null,
    appendKind: hasMore ? "idle" : "complete",
    appendErrorMessage: null,
    appendAttempt: hasMore
      ? previous.appendAttempt + 1
      : previous.appendAttempt,
  };
}

export function createIdlePickerState(
  sessionId = 0,
  generation = 0,
  datasetQuery = "",
  requestId = 0,
): CustomerPickerReadState {
  return {
    sessionId,
    generation,
    requestId,
    active: false,
    datasetQuery,
    items: EMPTY_ITEMS,
    total: undefined,
    nextPage: null,
    status: { kind: "idle" },
    appendKind: "idle",
    appendErrorMessage: null,
    appendAttempt: 0,
  };
}

export interface UseCustomerPickerReadOptions {
  readonly open: boolean;
  readonly disabled?: boolean;
  readonly searchValue: string;
  readonly sessionEpoch?: number | string;
  readonly pageSize?: number;
  readonly debounceMs?: number;
  readonly api?: CustomerPickerReadApi;
  readonly onUnauthenticated?: () => void;
}

export interface UseCustomerPickerReadReturn {
  readonly items: readonly Summary[];
  readonly status: SearchableComboboxStatus;
  readonly pagination: ComboboxPagination | undefined;
  readonly datasetKey: string;
  readonly requestIdentity: RequestIdentity;
}

interface RuntimeCoordinator {
  sessionId: number;
  generation: number;
  requestId: number;
  activeOwner: RequestIdentity | null;
  controller: AbortController | null;
  timer: ReturnType<typeof setTimeout> | null;
  hasDispatchedInOpenCycle: boolean;
  lastSessionEpoch: number | string | undefined;
  mounted: boolean;
}

export function useCustomerPickerRead({
  open,
  disabled = false,
  searchValue,
  sessionEpoch,
  pageSize = CUSTOMER_PICKER_PAGE_SIZE,
  debounceMs = CUSTOMER_PICKER_DEBOUNCE_MS,
  api = customerApi,
  onUnauthenticated,
}: UseCustomerPickerReadOptions): UseCustomerPickerReadReturn {
  const isActive = open && !disabled;
  const normalizedQuery = normalizeCustomerSearchQuery(searchValue);

  const [state, setState] = useState<CustomerPickerReadState>(() =>
    createIdlePickerState(0, 0, normalizedQuery),
  );

  const latestApiRef = useRef<CustomerPickerReadApi>(api);
  const latestStateRef = useRef<CustomerPickerReadState>(state);
  const runtimeRef = useRef<RuntimeCoordinator>({
    sessionId: 0,
    generation: 0,
    requestId: 0,
    activeOwner: null,
    controller: null,
    timer: null,
    hasDispatchedInOpenCycle: false,
    lastSessionEpoch: sessionEpoch,
    mounted: true,
  });

  useIsoLayoutEffect(() => {
    latestApiRef.current = api;
    latestStateRef.current = state;
  });

  const cancelPendingTransport = useCallback((runtime: RuntimeCoordinator) => {
    if (runtime.timer !== null) {
      clearTimeout(runtime.timer);
      runtime.timer = null;
    }
    runtime.controller?.abort();
    runtime.controller = null;
    runtime.activeOwner = null;
  }, []);

  const isCurrentOwner = useCallback(
    (runtime: RuntimeCoordinator, owner: RequestIdentity) =>
      runtime.mounted &&
      runtime.generation === owner.generation &&
      runtime.activeOwner?.generation === owner.generation &&
      runtime.activeOwner?.requestId === owner.requestId,
    [],
  );

  const dispatchInitialRequest = useCallback(
    (expectedGeneration: number, query: string) => {
      const runtime = runtimeRef.current;
      if (
        !runtime ||
        !runtime.mounted ||
        runtime.generation !== expectedGeneration
      ) {
        return;
      }

      if (query.length > CustomerInputLimits.QUERY_TEXT) {
        runtime.activeOwner = null;
        setState((prev) =>
          prev.generation !== expectedGeneration
            ? prev
            : {
                ...prev,
                items: EMPTY_ITEMS,
                total: undefined,
                nextPage: null,
                status: {
                  kind: "error",
                  message: `Từ khóa tìm kiếm tối đa ${CustomerInputLimits.QUERY_TEXT} ký tự.`,
                },
                appendKind: "idle",
                appendErrorMessage: null,
              },
        );
        return;
      }

      cancelPendingTransport(runtime);
      const owner: RequestIdentity = {
        generation: expectedGeneration,
        requestId: ++runtime.requestId,
      };
      const controller = new AbortController();
      runtime.activeOwner = owner;
      runtime.controller = controller;
      runtime.hasDispatchedInOpenCycle = true;
      setState((prev) =>
        prev.generation !== owner.generation
          ? prev
          : { ...prev, requestId: owner.requestId },
      );

      void latestApiRef.current
        .list(buildCustomerListQuery(query, 1, pageSize), controller.signal)
        .then((res) => {
          if (!isCurrentOwner(runtime, owner)) {
            return;
          }
          runtime.activeOwner = null;
          runtime.controller = null;
          setState((prev) =>
            prev.generation !== owner.generation
              ? prev
              : applyInitialPageResult(prev, res),
          );
        })
        .catch((err: unknown) => {
          if (!isCurrentOwner(runtime, owner)) {
            return;
          }
          runtime.activeOwner = null;
          runtime.controller = null;
          const mapped = customerError(err);
          if (mapped.unauthenticated) {
            onUnauthenticated?.();
          }
          setState((prev) =>
            prev.generation !== owner.generation
              ? prev
              : {
                  ...prev,
                  items: EMPTY_ITEMS,
                  total: undefined,
                  nextPage: null,
                  status: {
                    kind: "error",
                    message: mapped.message,
                  },
                  appendKind: "idle",
                  appendErrorMessage: null,
                },
          );
        });
    },
    [cancelPendingTransport, isCurrentOwner, onUnauthenticated, pageSize],
  );

  const retryInitial = useCallback(() => {
    const runtime = runtimeRef.current;
    if (!runtime || !isActive) {
      return;
    }
    const gen = runtime.generation;
    setState((prev) =>
      prev.generation !== gen
        ? prev
        : {
            ...prev,
            items: EMPTY_ITEMS,
            total: undefined,
            nextPage: null,
            status: { kind: "loading" },
            appendKind: "idle",
            appendErrorMessage: null,
          },
    );
    dispatchInitialRequest(gen, normalizedQuery);
  }, [dispatchInitialRequest, isActive, normalizedQuery]);

  const dispatchAppendRequest = useCallback(
    (isRetry: boolean) => {
      const runtime = runtimeRef.current;
      const current = latestStateRef.current;
      if (
        !runtime ||
        !runtime.mounted ||
        !isActive ||
        runtime.generation !== current.generation ||
        runtime.activeOwner !== null ||
        current.status.kind !== "ready" ||
        current.nextPage === null
      ) {
        return;
      }

      if (isRetry) {
        if (current.appendKind !== "load-more-error") return;
      } else if (current.appendKind !== "idle") {
        return;
      }

      const targetPage = current.nextPage;
      const owner: RequestIdentity = {
        generation: runtime.generation,
        requestId: ++runtime.requestId,
      };
      const controller = new AbortController();
      runtime.activeOwner = owner;
      runtime.controller = controller;

      setState((prev) =>
        prev.generation !== owner.generation
          ? prev
          : {
              ...prev,
              requestId: owner.requestId,
              appendKind: "loading-more",
              appendErrorMessage: null,
            },
      );

      void latestApiRef.current
        .list(
          buildCustomerListQuery(current.datasetQuery, targetPage, pageSize),
          controller.signal,
        )
        .then((res) => {
          if (!isCurrentOwner(runtime, owner)) {
            return;
          }
          runtime.activeOwner = null;
          runtime.controller = null;
          setState((prev) =>
            prev.generation !== owner.generation
              ? prev
              : applyAppendPageResult(prev, targetPage, res),
          );
        })
        .catch((err: unknown) => {
          if (!isCurrentOwner(runtime, owner)) {
            return;
          }
          runtime.activeOwner = null;
          runtime.controller = null;
          const mapped = customerError(err);
          if (mapped.unauthenticated) {
            onUnauthenticated?.();
          }
          setState((prev) =>
            prev.generation !== owner.generation
              ? prev
              : {
                  ...prev,
                  appendKind: "load-more-error",
                  appendErrorMessage: mapped.message,
                  appendAttempt: prev.appendAttempt + 1,
                },
          );
        });
    },
    [isActive, isCurrentOwner, onUnauthenticated, pageSize],
  );

  const handleLoadMore = useCallback(() => {
    dispatchAppendRequest(false);
  }, [dispatchAppendRequest]);

  const handleRetryLoadMore = useCallback(() => {
    dispatchAppendRequest(true);
  }, [dispatchAppendRequest]);

  useEffect(() => {
    const runtime = runtimeRef.current;
    runtime.mounted = true;

    const sessionChanged = runtime.lastSessionEpoch !== sessionEpoch;
    if (sessionChanged) {
      runtime.sessionId += 1;
      runtime.lastSessionEpoch = sessionEpoch;
      runtime.hasDispatchedInOpenCycle = false;
    }

    cancelPendingTransport(runtime);
    const nextGeneration = ++runtime.generation;

    if (!isActive) {
      runtime.hasDispatchedInOpenCycle = false;
      const latest = latestStateRef.current;
      if (
        latest.active ||
        latest.status.kind !== "idle" ||
        latest.sessionId !== runtime.sessionId ||
        latest.datasetQuery !== normalizedQuery
      ) {
        setState(
          createIdlePickerState(
            runtime.sessionId,
            nextGeneration,
            normalizedQuery,
            runtime.requestId,
          ),
        );
      }
      return () => {
        runtime.mounted = false;
        cancelPendingTransport(runtime);
      };
    }

    const activeSessionId = runtime.sessionId;
    setState({
      sessionId: activeSessionId,
      generation: nextGeneration,
      requestId: runtime.requestId,
      active: true,
      datasetQuery: normalizedQuery,
      items: EMPTY_ITEMS,
      total: undefined,
      nextPage: null,
      status: { kind: "loading" },
      appendKind: "idle",
      appendErrorMessage: null,
      appendAttempt: 0,
    });

    const delayMs = runtime.hasDispatchedInOpenCycle ? debounceMs : 0;
    runtime.timer = setTimeout(() => {
      runtime.timer = null;
      dispatchInitialRequest(nextGeneration, normalizedQuery);
    }, delayMs);

    return () => {
      runtime.mounted = false;
      cancelPendingTransport(runtime);
    };
  }, [
    isActive,
    normalizedQuery,
    sessionEpoch,
    pageSize,
    debounceMs,
    cancelPendingTransport,
    dispatchInitialRequest,
  ]);

  const effectiveActive =
    isActive && state.active && state.datasetQuery === normalizedQuery;

  const status: SearchableComboboxStatus = !isActive
    ? { kind: "idle" }
    : !effectiveActive
      ? { kind: "loading" }
      : state.status.kind === "error"
        ? {
            kind: "error",
            message: state.status.message,
            onRetry: retryInitial,
          }
        : state.status;

  let pagination: ComboboxPagination | undefined;
  if (effectiveActive && status.kind === "ready") {
    if (state.appendKind === "loading-more") {
      pagination = {
        kind: "loading-more",
        total: state.total,
      };
    } else if (state.appendKind === "load-more-error") {
      pagination = {
        kind: "load-more-error",
        total: state.total,
        message: state.appendErrorMessage ?? "Không thể tải thêm khách hàng.",
        onRetry: handleRetryLoadMore,
      };
    } else if (state.appendKind === "idle" && state.nextPage !== null) {
      pagination = {
        kind: "has-more",
        total: state.total,
        requestKey: `page:${state.nextPage}:attempt:${state.appendAttempt}`,
        onLoadMore: handleLoadMore,
      };
    } else {
      pagination = {
        kind: "complete",
        total: state.total,
      };
    }
  }

  return {
    items: effectiveActive ? state.items : EMPTY_ITEMS,
    status,
    pagination,
    datasetKey: buildCustomerDatasetKey(
      state.sessionId,
      state.generation,
      normalizedQuery,
    ),
    requestIdentity: {
      generation: state.generation,
      requestId: state.requestId,
    },
  };
}
