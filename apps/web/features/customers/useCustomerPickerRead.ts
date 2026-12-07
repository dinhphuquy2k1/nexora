"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { CustomerInputLimits } from "@nexora/shared";
import type { ComboboxPagination, SearchableComboboxStatus } from "@nexora/ui";
import { customerApi } from "./api.ts";
import { customerError } from "./errors.ts";
import {
  CUSTOMER_PICKER_DEBOUNCE_MS,
  CUSTOMER_PICKER_PAGE_SIZE,
  EMPTY_ITEMS,
  PAGINATION_ERROR_MESSAGE,
  applyAppendPageResult,
  applyInitialPageResult,
  buildAppendIntentKey,
  buildCustomerDatasetKey,
  buildCustomerListQuery,
  buildInitialRetryIntentKey,
  canAcceptAppendIntent,
  canAcceptInitialRetryIntent,
  computeEffectivePickerActive,
  createAppendFailure,
  createIdlePickerState,
  createLoadingPickerState,
  createPickerCoordinator,
  isAuthorizedOwner,
  isCustomerQueryTooLong,
  normalizeCustomerSearchQuery,
  type AppendIntent,
  type CustomerPickerReadApi,
  type CustomerPickerReadState,
  type InitialRetryIntent,
  type RequestIdentity,
  type RuntimeCoordinator,
} from "./customer-picker-state.ts";
import type { Summary } from "./types.ts";

export {
  CUSTOMER_PICKER_DEBOUNCE_MS,
  CUSTOMER_PICKER_PAGE_SIZE,
  DATASET_CHANGED_ERROR_MESSAGE,
  applyAppendPageResult,
  applyInitialPageResult,
  buildCustomerDatasetKey,
  buildCustomerListQuery,
  createIdlePickerState,
  dedupeCustomersById,
  isCustomerQueryTooLong,
  normalizeCustomerSearchQuery,
  type AppendRecovery,
  type CustomerPickerReadApi,
  type CustomerPickerReadResult,
  type CustomerPickerReadState,
  type RequestIdentity,
} from "./customer-picker-state.ts";

const useIsoLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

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

function cancelPendingTransport(coordinator: RuntimeCoordinator): void {
  if (coordinator.timer !== null) {
    clearTimeout(coordinator.timer);
    coordinator.timer = null;
  }
  coordinator.controller?.abort();
  coordinator.controller = null;
  coordinator.activeOwner = null;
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
    createIdlePickerState(0, 0, sessionEpoch, normalizedQuery, 0),
  );

  const latestApiRef = useRef<CustomerPickerReadApi>(api);
  const latestOnUnauthenticatedRef = useRef(onUnauthenticated);
  const coordinatorRef = useRef<RuntimeCoordinator | null>(null);
  if (coordinatorRef.current === null) {
    coordinatorRef.current = createPickerCoordinator(
      sessionEpoch,
      normalizedQuery,
    );
  }

  useIsoLayoutEffect(() => {
    latestApiRef.current = api;
    latestOnUnauthenticatedRef.current = onUnauthenticated;
  });

  const dispatchInitialRequest = useCallback(
    (expectedGeneration: number, expectedDatasetKey: string, query: string) => {
      const coordinator = coordinatorRef.current;
      if (
        !coordinator ||
        !coordinator.mounted ||
        !coordinator.isActive ||
        coordinator.generation !== expectedGeneration ||
        coordinator.datasetKey !== expectedDatasetKey ||
        coordinator.datasetQuery !== query
      ) {
        return;
      }

      if (isCustomerQueryTooLong(query)) {
        coordinator.activeOwner = null;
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
                appendRecovery: null,
              },
        );
        return;
      }

      cancelPendingTransport(coordinator);
      const owner: RequestIdentity = {
        generation: expectedGeneration,
        requestId: ++coordinator.requestId,
      };
      const controller = new AbortController();
      coordinator.activeOwner = owner;
      coordinator.controller = controller;
      coordinator.hasActiveEntered = true;

      setState((prev) =>
        prev.generation !== owner.generation
          ? prev
          : {
              ...prev,
              requestId: owner.requestId,
              status: { kind: "loading" },
            },
      );

      void latestApiRef.current
        .list(buildCustomerListQuery(query, 1, pageSize), controller.signal)
        .then((res) => {
          if (!isAuthorizedOwner(coordinator, owner)) {
            return;
          }
          coordinator.activeOwner = null;
          coordinator.controller = null;
          setState((prev) =>
            prev.generation !== owner.generation
              ? prev
              : applyInitialPageResult(prev, res, pageSize),
          );
        })
        .catch((err: unknown) => {
          if (!isAuthorizedOwner(coordinator, owner)) {
            return;
          }
          coordinator.activeOwner = null;
          coordinator.controller = null;
          const mapped = customerError(err);
          if (mapped.unauthenticated) {
            latestOnUnauthenticatedRef.current?.();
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
                  appendRecovery: null,
                },
          );
        });
    },
    [pageSize],
  );

  // Pre-paint lifecycle fencing: synchronously invalidate prior generation/session/timers
  // before paint or scroll/DOM observers can interact with stale commitments.
  useIsoLayoutEffect(() => {
    const coordinator = coordinatorRef.current;
    if (!coordinator) return;
    coordinator.mounted = true;

    const sessionChanged = !Object.is(coordinator.sessionEpoch, sessionEpoch);
    const activeChanged = coordinator.isActive !== isActive;
    const queryChanged = coordinator.datasetQuery !== normalizedQuery;

    if (!sessionChanged && !activeChanged && !queryChanged) {
      return () => {
        coordinator.mounted = false;
        cancelPendingTransport(coordinator);
      };
    }

    cancelPendingTransport(coordinator);
    coordinator.generation += 1;
    coordinator.consumedIntents.clear();

    if (sessionChanged) {
      coordinator.sessionId += 1;
      coordinator.sessionEpoch = sessionEpoch;
      coordinator.hasActiveEntered = false;
    }

    coordinator.isActive = isActive;
    coordinator.datasetQuery = normalizedQuery;
    coordinator.datasetKey = buildCustomerDatasetKey(
      coordinator.sessionId,
      coordinator.generation,
      normalizedQuery,
    );

    if (!isActive) {
      coordinator.hasActiveEntered = false;
      coordinator.scheduledGeneration = -1;
      setState(
        createIdlePickerState(
          coordinator.sessionId,
          coordinator.generation,
          sessionEpoch,
          normalizedQuery,
          coordinator.requestId,
        ),
      );
      return () => {
        coordinator.mounted = false;
        cancelPendingTransport(coordinator);
      };
    }

    setState(
      createLoadingPickerState(
        coordinator.sessionId,
        coordinator.generation,
        sessionEpoch,
        normalizedQuery,
        coordinator.requestId,
      ),
    );

    return () => {
      coordinator.mounted = false;
      cancelPendingTransport(coordinator);
    };
  }, [isActive, sessionEpoch, normalizedQuery]);

  // Passive effect owns timer scheduling for initial / debounced fetches with StrictMode safety.
  useEffect(() => {
    const coordinator = coordinatorRef.current;
    if (!coordinator) return;
    coordinator.mounted = true;

    if (!isActive) {
      return () => {
        coordinator.mounted = false;
        cancelPendingTransport(coordinator);
      };
    }

    const targetGeneration = coordinator.generation;
    const targetDatasetKey = coordinator.datasetKey;
    const targetQuery = coordinator.datasetQuery;

    if (coordinator.scheduledGeneration === targetGeneration) {
      return () => {
        coordinator.mounted = false;
        cancelPendingTransport(coordinator);
      };
    }

    const delayMs = coordinator.hasActiveEntered ? debounceMs : 0;
    coordinator.timer = setTimeout(() => {
      coordinator.timer = null;
      coordinator.scheduledGeneration = targetGeneration;
      dispatchInitialRequest(targetGeneration, targetDatasetKey, targetQuery);
    }, delayMs);

    return () => {
      coordinator.mounted = false;
      cancelPendingTransport(coordinator);
    };
  }, [
    isActive,
    sessionEpoch,
    normalizedQuery,
    debounceMs,
    dispatchInitialRequest,
  ]);

  const effectiveActive = computeEffectivePickerActive({
    isActive,
    state,
    sessionEpoch,
    normalizedQuery,
  });

  const retryInitialForIntent = useCallback(
    (intent: InitialRetryIntent) => {
      const coordinator = coordinatorRef.current;
      if (
        !coordinator ||
        !canAcceptInitialRetryIntent(coordinator, state, isActive, intent)
      ) {
        return;
      }
      coordinator.consumedIntents.add(intent.intentKey);
      coordinator.scheduledGeneration = intent.generation;
      dispatchInitialRequest(
        intent.generation,
        intent.datasetKey,
        intent.datasetQuery,
      );
    },
    [dispatchInitialRequest, isActive, state],
  );

  const executeDatasetRefresh = useCallback(
    (coordinator: RuntimeCoordinator) => {
      // Explicit generation transition: invalidate old dataset callbacks/responses and reload page 1 immediately.
      cancelPendingTransport(coordinator);
      coordinator.generation += 1;
      coordinator.datasetKey = buildCustomerDatasetKey(
        coordinator.sessionId,
        coordinator.generation,
        coordinator.datasetQuery,
      );
      coordinator.consumedIntents.clear();
      coordinator.scheduledGeneration = coordinator.generation;
      setState(
        createLoadingPickerState(
          coordinator.sessionId,
          coordinator.generation,
          coordinator.sessionEpoch,
          coordinator.datasetQuery,
          coordinator.requestId,
        ),
      );
      dispatchInitialRequest(
        coordinator.generation,
        coordinator.datasetKey,
        coordinator.datasetQuery,
      );
    },
    [dispatchInitialRequest],
  );

  const dispatchAppendForIntent = useCallback(
    (intent: AppendIntent) => {
      const coordinator = coordinatorRef.current;
      if (
        !coordinator ||
        !canAcceptAppendIntent(coordinator, state, isActive, intent)
      ) {
        return;
      }

      coordinator.consumedIntents.add(intent.intentKey);

      if (intent.mode === "retry" && intent.recovery === "refresh-dataset") {
        executeDatasetRefresh(coordinator);
        return;
      }

      const owner: RequestIdentity = {
        generation: intent.generation,
        requestId: ++coordinator.requestId,
      };
      const controller = new AbortController();
      coordinator.activeOwner = owner;
      coordinator.controller = controller;

      setState((prev) =>
        prev.generation !== owner.generation
          ? prev
          : {
              ...prev,
              requestId: owner.requestId,
              appendKind: "loading-more",
              appendErrorMessage: null,
              appendRecovery: null,
            },
      );

      void latestApiRef.current
        .list(
          buildCustomerListQuery(
            intent.datasetQuery,
            intent.expectedPage,
            pageSize,
          ),
          controller.signal,
        )
        .then((res) => {
          if (!isAuthorizedOwner(coordinator, owner)) {
            return;
          }
          coordinator.activeOwner = null;
          coordinator.controller = null;
          setState((prev) =>
            prev.generation !== owner.generation
              ? prev
              : applyAppendPageResult(prev, intent.expectedPage, res, pageSize),
          );
        })
        .catch((err: unknown) => {
          if (!isAuthorizedOwner(coordinator, owner)) {
            return;
          }
          coordinator.activeOwner = null;
          coordinator.controller = null;
          const mapped = customerError(err);
          if (mapped.unauthenticated) {
            latestOnUnauthenticatedRef.current?.();
          }
          setState((prev) =>
            prev.generation !== owner.generation
              ? prev
              : createAppendFailure(prev, "retry-page", mapped.message),
          );
        });
    },
    [executeDatasetRefresh, isActive, pageSize, state],
  );

  const datasetKey = buildCustomerDatasetKey(
    state.sessionId,
    state.generation,
    state.datasetQuery,
  );

  const handleLoadMore = useMemo(() => {
    if (
      !effectiveActive ||
      state.status.kind !== "ready" ||
      state.nextPage === null ||
      (state.appendKind !== "idle" && state.appendKind !== "load-more-error")
    ) {
      return undefined;
    }
    const mode = state.appendKind === "load-more-error" ? "retry" : "load-more";
    const recovery = mode === "retry" ? state.appendRecovery : null;
    if (mode === "retry" && recovery === null) {
      return undefined;
    }
    const intent: AppendIntent = {
      sessionId: state.sessionId,
      generation: state.generation,
      datasetKey,
      datasetQuery: state.datasetQuery,
      expectedPage: state.nextPage,
      attempt: state.appendAttempt,
      mode,
      recovery,
      intentKey: buildAppendIntentKey(
        state.generation,
        state.nextPage,
        state.appendAttempt,
        mode,
        recovery,
      ),
    };
    return () => dispatchAppendForIntent(intent);
  }, [
    datasetKey,
    dispatchAppendForIntent,
    effectiveActive,
    state.appendAttempt,
    state.appendKind,
    state.appendRecovery,
    state.datasetQuery,
    state.generation,
    state.nextPage,
    state.sessionId,
    state.status.kind,
  ]);

  const hasInvalidLoadMoreRecovery =
    effectiveActive &&
    state.status.kind === "ready" &&
    state.appendKind === "load-more-error" &&
    !handleLoadMore;

  const handleInitialRetry = useMemo(() => {
    const canRetryError = state.status.kind === "error";
    if (
      !effectiveActive ||
      (!canRetryError && !hasInvalidLoadMoreRecovery) ||
      isCustomerQueryTooLong(normalizedQuery)
    ) {
      return undefined;
    }
    const intent: InitialRetryIntent = {
      sessionId: state.sessionId,
      generation: state.generation,
      datasetKey,
      datasetQuery: state.datasetQuery,
      requestId: state.requestId,
      intentKey: buildInitialRetryIntentKey(state.generation, state.requestId),
    };
    if (hasInvalidLoadMoreRecovery) {
      // Safe fallback to page-1 refresh if append error state ever lacked a valid page target.
      return () => {
        const coordinator = coordinatorRef.current;
        if (
          !coordinator ||
          !coordinator.mounted ||
          !isActive ||
          !coordinator.isActive ||
          coordinator.activeOwner !== null
        ) {
          return;
        }
        if (coordinator.generation !== intent.generation) return;
        executeDatasetRefresh(coordinator);
      };
    }
    return () => retryInitialForIntent(intent);
  }, [
    datasetKey,
    effectiveActive,
    executeDatasetRefresh,
    hasInvalidLoadMoreRecovery,
    isActive,
    normalizedQuery,
    retryInitialForIntent,
    state.datasetQuery,
    state.generation,
    state.requestId,
    state.sessionId,
    state.status.kind,
  ]);

  let status: SearchableComboboxStatus;
  if (!isActive) {
    status = { kind: "idle" };
  } else if (!effectiveActive) {
    status = { kind: "loading" };
  } else if (hasInvalidLoadMoreRecovery) {
    status = {
      kind: "error",
      message: state.appendErrorMessage ?? PAGINATION_ERROR_MESSAGE,
      onRetry: handleInitialRetry,
    };
  } else if (state.status.kind === "error") {
    status = {
      kind: "error",
      message: state.status.message,
      onRetry: handleInitialRetry,
    };
  } else {
    status = state.status;
  }

  let pagination: ComboboxPagination | undefined;
  if (effectiveActive && status.kind === "ready") {
    if (state.appendKind === "loading-more") {
      pagination = {
        kind: "loading-more",
        total: state.total,
      };
    } else if (state.appendKind === "load-more-error" && handleLoadMore) {
      pagination = {
        kind: "load-more-error",
        total: state.total,
        message: state.appendErrorMessage ?? PAGINATION_ERROR_MESSAGE,
        onRetry: handleLoadMore,
      };
    } else if (
      state.appendKind === "idle" &&
      state.nextPage !== null &&
      handleLoadMore
    ) {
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
    datasetKey,
    requestIdentity: {
      generation: state.generation,
      requestId: state.requestId,
    },
  };
}
