"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { getCurrentSessionEpoch } from "../../lib/api/workspace-auth.ts";
import { shipmentError } from "./errors.ts";
import { shipmentListQuery } from "./presentation.ts";
import type { ShipmentPage, RetailQuery } from "./types.ts";
import type { ShipmentApi } from "./api.ts";
type State<T> = {
  key: string;
  api: ShipmentApi;
  revision: number;
  status: "loading" | "ready" | "error" | "idle";
  data?: T;
  error?: ReturnType<typeof shipmentError>;
  denied?: boolean;
};
/** Feature-only read lifecycle: same-key retention, abort and generation fencing. */
function useShipmentRead<T>(
  key: string,
  load: (signal: AbortSignal) => Promise<T>,
  enabled: boolean,
  api: ShipmentApi,
) {
  const latest = useRef(load);
  latest.current = load;
  const currentKey = useRef(key);
  currentKey.current = key;
  const generation = useRef(0);
  const [revision, setRevision] = useState(0);
  const nextRevision = useRef(0);
  const [state, setState] = useState<State<T>>({
    key,
    api,
    revision: 0,
    status: enabled ? "loading" : "idle",
  });
  const refresh = useCallback(() => {
    const next = ++nextRevision.current;
    setRevision(next);
    return next;
  }, []);
  useEffect(() => {
    const controller = new AbortController(),
      id = ++generation.current;
    setState((previous) => ({
      key,
      api,
      revision,
      status: enabled ? "loading" : "idle",
      data:
        enabled &&
        previous.key === key &&
        previous.api === api &&
        !previous.denied
          ? previous.data
          : undefined,
      denied: previous.denied,
    }));
    if (enabled)
      void latest
        .current(controller.signal)
        .then((data) => {
          if (
            !controller.signal.aborted &&
            id === generation.current &&
            key === currentKey.current
          )
            setState({ key, api, revision, status: "ready", data });
        })
        .catch((error) => {
          if (
            controller.signal.aborted ||
            id !== generation.current ||
            key !== currentKey.current
          )
            return;
          const safe = shipmentError(error);
          setState((previous) => ({
            key,
            api,
            revision,
            status: "error",
            error: safe,
            denied: safe.denied || previous.denied,
            data:
              safe.denied || safe.notFound || previous.denied
                ? undefined
                : previous.data,
          }));
        });
    return () => controller.abort();
  }, [key, revision, enabled, api]);
  const visible: State<T> =
    state.key === key && state.api === api && state.revision === revision
      ? state
      : {
          key,
          api,
          revision,
          data:
            enabled && state.key === key && state.api === api && !state.denied
              ? state.data
              : undefined,
          status: enabled ? ("loading" as const) : ("idle" as const),
        };
  return {
    ...visible,
    data: enabled ? visible.data : undefined,
    loading: enabled && visible.status === "loading",
    refresh,
  };
}
export function useShipmentList(
  query: RetailQuery,
  api: ShipmentApi,
  enabled = true,
) {
  const request = shipmentListQuery(query);
  const epoch = getCurrentSessionEpoch();
  const read = useShipmentRead(
    JSON.stringify([epoch, request]),
    (signal) => api.list(request!, signal),
    enabled && request !== null,
    api,
  );
  // Rows remain full-key-bound; only badge presentation can cross search while loading.
  const scope =
    enabled && request
      ? JSON.stringify([
          epoch,
          request.q ?? "",
          request.customerId,
          request.shipmentQ,
          request.quickFilter,
          request.filters,
        ])
      : null;
  const [statistics, setStatistics] = useState<{
    scope: string | null;
    epoch: number;
    api: ShipmentApi;
    stats: ShipmentPage["stats"];
  }>();
  useEffect(() => {
    if (scope === null || read.denied || read.error) {
      setStatistics(undefined);
      return;
    }
    if (read.status === "ready" && read.data) {
      setStatistics({ scope, epoch, api, stats: read.data.stats });
      return;
    }
    setStatistics((previous) => {
      if (!previous || previous.epoch !== epoch || previous.api !== api)
        return undefined;
      // Invalidation is permanent until a new accepted response, even on return to old q.
      if (previous.scope !== scope && previous.scope !== null)
        return { ...previous, scope: null };
      return previous;
    });
  }, [scope, epoch, api, read.status, read.data, read.denied, read.error]);
  const unavailable = scope === null || read.denied || Boolean(read.error);
  const retained =
    statistics?.epoch === epoch && statistics.api === api
      ? statistics
      : undefined;
  let stats: ShipmentPage["stats"] | undefined;
  let badgeStats: ShipmentPage["stats"] | undefined;
  if (!unavailable) {
    if (read.status === "ready") {
      stats = read.data?.stats;
      badgeStats = stats;
    } else if (read.status === "loading") {
      badgeStats = retained?.stats;
      if (retained?.scope === scope) stats = retained.stats;
    }
  }
  return { ...read, stats, badgeStats };
}
export function useShipmentDetail(id: string | null, api: ShipmentApi) {
  return useShipmentRead(
    "detail:" + JSON.stringify([getCurrentSessionEpoch(), id]),
    async (signal) => {
      // Denial or NOT_FOUND clears retained detail, even if its sibling failed first.
      let rejectDenial: (reason: unknown) => void;
      const denial = new Promise<never>((resolve, reject) => {
        void resolve;
        rejectDenial = reject;
      });
      const watch = <T>(request: Promise<T>) =>
        request.catch((error) => {
          const safe = shipmentError(error);
          if (safe.denied || safe.notFound) rejectDenial(error);
          throw error;
        });
      const settled = Promise.allSettled([
        watch(api.get(id!, signal)),
        watch(api.history(id!, { page: 1, pageSize: 100 }, signal)),
      ]).then(([shipment, history]) => {
        if (shipment.status === "rejected") throw shipment.reason;
        if (history.status === "rejected") throw history.reason;
        return { shipment: shipment.value, history: history.value };
      });
      return Promise.race([denial, settled]);
    },
    id !== null,
    api,
  );
}
