"use client";

import { useEffect, useRef } from "react";

export type LoadMorePaginationKind =
  | "complete"
  | "has-more"
  | "loading-more"
  | "load-more-error";

export interface LoadMoreGuardTriggerParams {
  open: boolean;
  disabled: boolean;
  kind: LoadMorePaginationKind | undefined;
  datasetKey: string;
  itemCount: number;
  onLoadMore?: () => void;
}

export interface LoadMoreGuardSyncParams {
  open: boolean;
  kind: LoadMorePaginationKind | undefined;
  datasetKey: string;
  itemCount: number;
}

export interface LoadMoreGuard {
  tryTrigger: (params: LoadMoreGuardTriggerParams) => boolean;
  syncState: (params: LoadMoreGuardSyncParams) => void;
}

/**
 * Synchronous emission gate preventing duplicate `onLoadMore()` calls before
 * React re-renders `pagination.kind` to `"loading-more"`.
 */
export function createLoadMoreGuard(): LoadMoreGuard {
  let inFlight = false;
  let lastDatasetKey = "";
  let lastKind: LoadMorePaginationKind | undefined;
  let lastItemCount = 0;

  return {
    syncState({ open, kind, datasetKey, itemCount }) {
      if (!open) {
        inFlight = false;
      }
      if (datasetKey !== lastDatasetKey) {
        inFlight = false;
        lastDatasetKey = datasetKey;
      } else if (kind !== "has-more") {
        inFlight = kind === "loading-more";
      } else if (lastKind === "loading-more" || itemCount > lastItemCount) {
        inFlight = false;
      }
      lastKind = kind;
      lastItemCount = itemCount;
    },
    tryTrigger({ open, disabled, kind, datasetKey, itemCount, onLoadMore }) {
      if (!open || disabled || kind !== "has-more" || !onLoadMore) {
        return false;
      }
      if (inFlight && datasetKey === lastDatasetKey) {
        return false;
      }
      inFlight = true;
      lastDatasetKey = datasetKey;
      lastKind = kind;
      lastItemCount = itemCount;
      onLoadMore();
      return true;
    },
  };
}

export interface UseComboboxLoadMoreOptions {
  open: boolean;
  disabled: boolean;
  kind: LoadMorePaginationKind | undefined;
  datasetKey: string;
  itemCount: number;
  onLoadMore?: () => void;
  viewport: HTMLElement | null;
  sentinel: HTMLElement | null;
}

export function useComboboxLoadMore(options: UseComboboxLoadMoreOptions) {
  const guardRef = useRef<LoadMoreGuard | null>(null);
  if (!guardRef.current) {
    guardRef.current = createLoadMoreGuard();
  }

  const latestRef = useRef(options);
  latestRef.current = options;

  guardRef.current.syncState({
    open: options.open,
    kind: options.kind,
    datasetKey: options.datasetKey,
    itemCount: options.itemCount,
  });

  useEffect(() => {
    const { open, disabled, kind, viewport, sentinel } = options;
    if (!open || disabled || kind !== "has-more" || !viewport || !sentinel) {
      return;
    }
    if (typeof IntersectionObserver === "undefined") {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const isIntersecting = entries.some((entry) => entry.isIntersecting);
        if (!isIntersecting) return;
        const current = latestRef.current;
        guardRef.current?.tryTrigger({
          open: current.open,
          disabled: current.disabled,
          kind: current.kind,
          datasetKey: current.datasetKey,
          itemCount: current.itemCount,
          onLoadMore: current.onLoadMore,
        });
      },
      {
        root: viewport,
        rootMargin: "0px 0px 80px 0px",
        threshold: 0,
      },
    );

    observer.observe(sentinel);
    return () => {
      observer.disconnect();
    };
  }, [
    options.open,
    options.disabled,
    options.kind,
    options.datasetKey,
    options.viewport,
    options.sentinel,
  ]);

  return () => {
    const current = latestRef.current;
    return (
      guardRef.current?.tryTrigger({
        open: current.open,
        disabled: current.disabled,
        kind: current.kind,
        datasetKey: current.datasetKey,
        itemCount: current.itemCount,
        onLoadMore: current.onLoadMore,
      }) ?? false
    );
  };
}
