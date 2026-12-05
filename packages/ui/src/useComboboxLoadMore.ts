"use client";

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

export type LoadMorePaginationKind =
  | "complete"
  | "has-more"
  | "loading-more"
  | "load-more-error";

export interface LoadMoreIdentity {
  datasetKey: string;
  requestKey: string;
}

export interface LoadMoreGuard {
  setDataset: (datasetKey: string) => void;
  tryTrigger: (identity: LoadMoreIdentity, onLoadMore: () => void) => boolean;
}

/**
 * Identity-based synchronous emission gate preventing duplicate `onLoadMore()`
 * emissions for the same `(datasetKey, requestKey)` opportunity.
 */
export function createLoadMoreGuard(): LoadMoreGuard {
  let activeDatasetKey: string | undefined;
  const emittedRequestKeys = new Set<string>();

  return {
    setDataset(datasetKey: string): void {
      if (activeDatasetKey === datasetKey) {
        return;
      }
      activeDatasetKey = datasetKey;
      emittedRequestKeys.clear();
    },

    tryTrigger(identity: LoadMoreIdentity, onLoadMore: () => void): boolean {
      if (activeDatasetKey !== identity.datasetKey) {
        return false;
      }
      if (emittedRequestKeys.has(identity.requestKey)) {
        return false;
      }
      emittedRequestKeys.add(identity.requestKey);
      onLoadMore();
      return true;
    },
  };
}

export interface UseComboboxLoadMoreOptions {
  enabled: boolean;
  datasetKey: string;
  requestKey: string | undefined;
  onLoadMore: (() => void) | undefined;
  viewport: HTMLElement | null;
  sentinel: HTMLElement | null;
}

const useIsoLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

export function useComboboxLoadMore({
  enabled,
  datasetKey,
  requestKey,
  onLoadMore,
  viewport,
  sentinel,
}: UseComboboxLoadMoreOptions) {
  const guardRef = useRef<LoadMoreGuard | null>(null);
  if (!guardRef.current) {
    guardRef.current = createLoadMoreGuard();
  }

  const committedOptionsRef = useRef<UseComboboxLoadMoreOptions | null>(null);
  const observerGenerationRef = useRef(0);

  useIsoLayoutEffect(() => {
    committedOptionsRef.current = {
      enabled,
      datasetKey,
      requestKey,
      onLoadMore,
      viewport,
      sentinel,
    };
    guardRef.current?.setDataset(datasetKey);
  }, [enabled, datasetKey, requestKey, onLoadMore, viewport, sentinel]);

  useIsoLayoutEffect(() => {
    return () => {
      committedOptionsRef.current = null;
    };
  }, []);

  const triggerCurrentLoadMore = useCallback((): boolean => {
    const current = committedOptionsRef.current;
    if (
      !current?.enabled ||
      current.requestKey === undefined ||
      !current.onLoadMore
    ) {
      return false;
    }
    return (
      guardRef.current?.tryTrigger(
        {
          datasetKey: current.datasetKey,
          requestKey: current.requestKey,
        },
        current.onLoadMore,
      ) ?? false
    );
  }, []);

  useIsoLayoutEffect(() => {
    if (
      !enabled ||
      requestKey === undefined ||
      !viewport ||
      !sentinel ||
      typeof IntersectionObserver === "undefined"
    ) {
      return;
    }

    const generation = ++observerGenerationRef.current;
    let disposed = false;

    const observer = new IntersectionObserver(
      (entries) => {
        if (disposed || generation !== observerGenerationRef.current) {
          return;
        }
        const current = committedOptionsRef.current;
        if (
          !current?.enabled ||
          current.datasetKey !== datasetKey ||
          current.requestKey !== requestKey ||
          current.viewport !== viewport ||
          current.sentinel !== sentinel
        ) {
          return;
        }
        const intersects = entries.some(
          (entry) => entry.target === sentinel && entry.isIntersecting,
        );
        if (!intersects) {
          return;
        }
        triggerCurrentLoadMore();
      },
      {
        root: viewport,
        rootMargin: "0px 0px 80px 0px",
        threshold: 0,
      },
    );

    observer.observe(sentinel);
    return () => {
      disposed = true;
      if (observerGenerationRef.current === generation) {
        observerGenerationRef.current += 1;
      }
      observer.disconnect();
    };
  }, [
    enabled,
    datasetKey,
    requestKey,
    viewport,
    sentinel,
    triggerCurrentLoadMore,
  ]);

  return triggerCurrentLoadMore;
}
