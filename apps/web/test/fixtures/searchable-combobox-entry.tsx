// Isolated actual-component browser fixture; never imported by product routes.
import {
  StrictMode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactElement,
} from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { MapPin } from "lucide-react";
import {
  Button,
  Overlay,
  SearchableCombobox,
  type ComboboxOptionState,
  type ComboboxPagination,
  type ControlSize,
  type SearchableComboboxStatus,
} from "@nexora/ui";
import "../../styles/globals.css";
import { SearchableComboboxReference } from "./searchable-combobox-reference";

interface FixtureEntity {
  id: string;
  name: string;
  code: string;
  phone: string;
  group: "alpha" | "beta";
  inactive?: boolean;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}

const TOTAL_RECORDS = 1000;
const PAGE_SIZE = 20;

const DATASET: FixtureEntity[] = Array.from(
  { length: TOTAL_RECORDS },
  (_, i) => {
    const num = String(i + 1).padStart(4, "0");
    if (i === 0) {
      return {
        id: "ent-0001",
        name: "Nguyễn Thị Lan",
        code: "ENT-0001",
        phone: "0988 123 456",
        group: "alpha",
      };
    }
    if (i === 1) {
      return {
        id: "ent-0002",
        name: "Nguyễn Thị Lan",
        code: "ENT-0002",
        phone: "0988 777 888",
        group: "alpha",
      };
    }
    if (i === 2) {
      return {
        id: "ent-0003",
        name: "Trần Hoàng Long (Ngừng)",
        code: "ENT-0003",
        phone: "0909 555 666",
        group: "alpha",
        inactive: true,
      };
    }
    if (i === 3) {
      return {
        id: "ent-0004",
        name: "Công ty TNHH Thương Mại & Dịch Vụ Quốc Tế Sao Việt Nam",
        code: "ENT-0004",
        phone: "024 3888 9999",
        group: "beta",
      };
    }
    return {
      id: `ent-${num}`,
      name: `Hồ sơ mẫu ${num}`,
      code: `ENT-${num}`,
      phone: `0912 ${num.slice(0, 3)} ${num.slice(1)}`,
      group: i % 3 === 0 ? "beta" : "alpha",
    };
  },
);

const OUTSIDE_ENTITY: FixtureEntity = {
  id: "ent-outside-9999",
  name: "Lê Minh Ngoài Trang",
  code: "EXT-9999",
  phone: "0977 999 000",
  group: "beta",
};

const useIsoLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

const EMPTY_FIXTURE_ITEMS: FixtureEntity[] = [];

type GroupFilter = "all" | "alpha" | "beta";

interface RequestEvent {
  generation: number;
  requestId: number;
  query: string;
  group: GroupFilter;
  offset: number;
  kind: "initial" | "append";
  phase: "started" | "completed" | "applied" | "discarded" | "cancelled";
}

interface DatasetIdentity {
  generation: number;
  datasetKey: string;
  query: string;
  group: GroupFilter;
  nonce: number;
}

interface DatasetIntent {
  query: string;
  group: GroupFilter;
  nonce: number;
}

function matchesDatasetIntent(
  identity: DatasetIdentity,
  intent: DatasetIntent,
): boolean {
  return (
    identity.query === intent.query &&
    identity.group === intent.group &&
    identity.nonce === intent.nonce
  );
}

interface RequestIdentity {
  generation: number;
  requestId: number;
}

interface DatasetCommitEvidence {
  query: string;
  group: GroupFilter;
  nonce: number;
  acceptedGeneration: number | null;
  activeGeneration: number | null;
  acceptedQuery: string | null;
  acceptedGroup: GroupFilter | null;
  acceptedNonce: number | null;
  exposedStatus: string;
  exposedItemCount: number;
  hasPagination: boolean;
}

type NoProgressMode = "off" | "duplicate" | "empty" | "same-offset";

interface AcceptedDataset {
  identity: DatasetIdentity;
  items: FixtureEntity[];
  total: number;
  nextOffset: number;
  hasMore: boolean;
  attempt: number;
  loadMoreState:
    | { kind: "idle" }
    | { kind: "loading" }
    | {
        kind: "error";
        message: string;
        failedOffset: number;
        retryAttempt: number;
      };
}

type InitialPhase =
  | { kind: "idle" }
  | { kind: "loading"; identity: DatasetIdentity }
  | { kind: "error"; identity: DatasetIdentity; message: string }
  | { kind: "ready"; identity: DatasetIdentity };

interface InflightEntry {
  timer: ReturnType<typeof setTimeout>;
  req: RequestIdentity;
  query: string;
  group: GroupFilter;
  offset: number;
  kind: "initial" | "append";
}

function RichComboboxHarness({
  idPrefix,
  initialSelected = null,
  autoFocus = false,
}: {
  idPrefix: string;
  initialSelected?: FixtureEntity | null;
  autoFocus?: boolean;
}) {
  const [selected, setSelected] = useState<FixtureEntity | null>(
    initialSelected,
  );
  const [open, setOpen] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const [groupFilter, setGroupFilter] = useState<GroupFilter>("all");
  const [disabled, setDisabled] = useState(false);
  const [clearable, setClearable] = useState(true);
  const [size, setSize] = useState<ControlSize>("default");
  const [optionLayout, setOptionLayout] = useState<
    "rich2" | "rich3" | "long" | "plain"
  >("rich2");
  const [failInitial, setFailInitial] = useState(false);
  const [failLoadMore, setFailLoadMore] = useState(false);
  const [delayMs] = useState(40);
  const [staleDelayOnFirst, setStaleDelayOnFirst] = useState(false);
  const [slowAppend, setSlowAppend] = useState(false);
  const [noProgressMode, setNoProgressMode] = useState<NoProgressMode>("off");
  const [queryNonce, setQueryNonce] = useState(0);
  const failInitialRef = useRef(false);
  const failLoadMoreRef = useRef(false);
  const staleDelayRef = useRef(false);
  const slowAppendRef = useRef(false);
  const noProgressModeRef = useRef<NoProgressMode>("off");

  const [activeIdentity, setActiveIdentity] = useState<DatasetIdentity | null>(
    null,
  );
  const [initialPhase, setInitialPhase] = useState<InitialPhase>({
    kind: "idle",
  });
  const [accepted, setAccepted] = useState<AcceptedDataset | null>(null);
  const [requestEvents, setRequestEvents] = useState<RequestEvent[]>([]);
  const [changeCount, setChangeCount] = useState(0);
  const [searchChangeCount, setSearchChangeCount] = useState(0);
  const [openChangeCount, setOpenChangeCount] = useState(0);
  const [loadMoreRequests, setLoadMoreRequests] = useState(0);
  const [pageRequests, setPageRequests] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const generationRef = useRef(0);
  const requestSequenceRef = useRef(0);
  const activeRequestIdentityRef = useRef<DatasetIdentity | null>(null);
  const initialRequestOwnerRef = useRef<RequestIdentity | null>(null);
  const loadMoreLockRef = useRef<RequestIdentity | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inflightMapRef = useRef<Map<number, InflightEntry>>(new Map());
  const mountedRef = useRef(true);
  const commitLogRef = useRef<DatasetCommitEvidence[]>([]);
  const commitOutputRef = useRef<HTMLOutputElement | null>(null);
  const prevCoordRef = useRef<{
    active: boolean;
    group: GroupFilter;
    nonce: number;
  }>({ active: false, group: "all", nonce: 0 });

  function recordEvent(event: RequestEvent) {
    if (!mountedRef.current) return;
    setRequestEvents((prev) => [...prev.slice(-49), event]);
  }

  function releaseInitialRequestOwner(request: RequestIdentity): void {
    const owner = initialRequestOwnerRef.current;
    if (
      owner?.generation === request.generation &&
      owner.requestId === request.requestId
    ) {
      initialRequestOwnerRef.current = null;
    }
  }

  function releaseLoadMoreLock(request: RequestIdentity): void {
    const owner = loadMoreLockRef.current;
    if (
      owner?.generation === request.generation &&
      owner.requestId === request.requestId
    ) {
      loadMoreLockRef.current = null;
    }
  }

  function clearDebounceTimer() {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }

  function cancelInflightTimers(forceAll: boolean) {
    for (const [reqId, entry] of inflightMapRef.current.entries()) {
      if (!forceAll && staleDelayRef.current) {
        continue;
      }
      clearTimeout(entry.timer);
      inflightMapRef.current.delete(reqId);
      if (entry.kind === "append") {
        releaseLoadMoreLock(entry.req);
      } else {
        releaseInitialRequestOwner(entry.req);
      }
      if (mountedRef.current) {
        recordEvent({
          generation: entry.req.generation,
          requestId: entry.req.requestId,
          query: entry.query,
          group: entry.group,
          offset: entry.offset,
          kind: entry.kind,
          phase: "cancelled",
        });
      }
    }
  }

  function querySource(query: string, group: GroupFilter) {
    const q = query.trim().toLowerCase();
    const compactQ = q.replace(/\s+/g, "");
    return DATASET.filter((row) => {
      if (group !== "all" && row.group !== group) return false;
      if (!q) return true;
      return (
        row.name.toLowerCase().includes(q) ||
        row.code.toLowerCase().includes(q) ||
        row.phone.toLowerCase().includes(q) ||
        row.phone.replace(/\s+/g, "").includes(compactQ)
      );
    });
  }

  function startRequest(
    identity: DatasetIdentity,
    offset: number,
    kind: "initial" | "append",
    attempt: number,
  ) {
    if (kind === "append") {
      const owner = loadMoreLockRef.current;
      if (owner?.generation === identity.generation) {
        return;
      }
    } else {
      const activeOwner = initialRequestOwnerRef.current;
      if (activeOwner?.generation === identity.generation) {
        return;
      }
    }

    const req: RequestIdentity = {
      generation: identity.generation,
      requestId: ++requestSequenceRef.current,
    };

    if (kind === "append") {
      loadMoreLockRef.current = req;
      setLoadMoreRequests((c) => c + 1);
      setAccepted((prev) =>
        prev?.identity.generation === identity.generation
          ? { ...prev, loadMoreState: { kind: "loading" } }
          : prev,
      );
    } else {
      initialRequestOwnerRef.current = req;
      setPageRequests((c) => c + 1);
    }

    recordEvent({
      generation: req.generation,
      requestId: req.requestId,
      query: identity.query,
      group: identity.group,
      offset,
      kind,
      phase: "started",
    });

    const isSlowInitial =
      staleDelayRef.current && kind === "initial" && identity.query === "99";
    const appendWait =
      slowAppendRef.current && kind === "append"
        ? identity.query === "ENT-0"
          ? 1100
          : 800
        : delayMs;
    const wait = isSlowInitial ? 450 : kind === "append" ? appendWait : delayMs;

    const timer = setTimeout(() => {
      inflightMapRef.current.delete(req.requestId);
      if (!mountedRef.current) return;

      recordEvent({
        generation: req.generation,
        requestId: req.requestId,
        query: identity.query,
        group: identity.group,
        offset,
        kind,
        phase: "completed",
      });

      const active = activeRequestIdentityRef.current;
      const isCurrent =
        active !== null &&
        active.generation === req.generation &&
        active.datasetKey === identity.datasetKey;

      if (!isCurrent) {
        if (kind === "append") {
          releaseLoadMoreLock(req);
        } else {
          releaseInitialRequestOwner(req);
        }
        recordEvent({
          generation: req.generation,
          requestId: req.requestId,
          query: identity.query,
          group: identity.group,
          offset,
          kind,
          phase: "discarded",
        });
        return;
      }

      if (kind === "initial") {
        const owner = initialRequestOwnerRef.current;
        if (
          owner === null ||
          owner.generation !== req.generation ||
          owner.requestId !== req.requestId
        ) {
          recordEvent({
            generation: req.generation,
            requestId: req.requestId,
            query: identity.query,
            group: identity.group,
            offset,
            kind,
            phase: "discarded",
          });
          return;
        }
        releaseInitialRequestOwner(req);
      }

      if (kind === "initial" && failInitialRef.current) {
        setInitialPhase({
          kind: "error",
          identity,
          message: "Không thể tải danh sách dữ liệu.",
        });
        recordEvent({
          generation: req.generation,
          requestId: req.requestId,
          query: identity.query,
          group: identity.group,
          offset,
          kind,
          phase: "applied",
        });
        return;
      }

      if (kind === "append" && failLoadMoreRef.current) {
        releaseLoadMoreLock(req);
        setAccepted((prev) =>
          prev?.identity.generation === identity.generation
            ? {
                ...prev,
                loadMoreState: {
                  kind: "error",
                  message: "Lỗi tải thêm dữ liệu",
                  failedOffset: offset,
                  retryAttempt: attempt,
                },
              }
            : prev,
        );
        recordEvent({
          generation: req.generation,
          requestId: req.requestId,
          query: identity.query,
          group: identity.group,
          offset,
          kind,
          phase: "applied",
        });
        return;
      }

      const matched = querySource(identity.query, identity.group);
      const rawSlice = matched.slice(offset, offset + PAGE_SIZE);
      let slice = rawSlice;
      let nextOff = offset + rawSlice.length;
      let rawHasMore = nextOff < matched.length;

      if (kind === "append" && noProgressModeRef.current !== "off") {
        const mode = noProgressModeRef.current;
        if (mode === "duplicate") {
          slice = matched.slice(Math.max(0, offset - PAGE_SIZE), offset);
          nextOff = offset + slice.length;
          rawHasMore = true;
        } else if (mode === "empty") {
          slice = [];
          nextOff = offset;
          rawHasMore = true;
        } else if (mode === "same-offset") {
          slice = rawSlice;
          nextOff = offset;
          rawHasMore = true;
        }
      }

      if (kind === "initial") {
        setAccepted({
          identity,
          items: slice,
          total: matched.length,
          nextOffset: nextOff,
          hasMore: rawHasMore,
          attempt: 1,
          loadMoreState: { kind: "idle" },
        });
        setInitialPhase({ kind: "ready", identity });
        recordEvent({
          generation: req.generation,
          requestId: req.requestId,
          query: identity.query,
          group: identity.group,
          offset,
          kind,
          phase: "applied",
        });
        return;
      }

      releaseLoadMoreLock(req);
      setAccepted((prev) => {
        if (prev?.identity.generation !== identity.generation) {
          return prev;
        }
        const seen = new Set(prev.items.map((x) => x.id));
        const appended = slice.filter((x) => !seen.has(x.id));
        const madeProgress = appended.length > 0 && nextOff > offset;

        if (!madeProgress) {
          if (rawHasMore || slice.length > 0) {
            return {
              ...prev,
              loadMoreState: {
                kind: "error",
                message: "Không có dữ liệu mới để tải thêm",
                failedOffset: offset,
                retryAttempt: attempt,
              },
            };
          }
          return {
            ...prev,
            hasMore: false,
            loadMoreState: { kind: "idle" },
          };
        }

        return {
          ...prev,
          items: [...prev.items, ...appended],
          total: matched.length,
          nextOffset: nextOff,
          hasMore: rawHasMore,
          attempt: prev.attempt + 1,
          loadMoreState: { kind: "idle" },
        };
      });
      recordEvent({
        generation: req.generation,
        requestId: req.requestId,
        query: identity.query,
        group: identity.group,
        offset,
        kind,
        phase: "applied",
      });
    }, wait);

    inflightMapRef.current.set(req.requestId, {
      timer,
      req,
      query: identity.query,
      group: identity.group,
      offset,
      kind,
    });
  }

  function handleRetryInitial(identity: DatasetIdentity) {
    const active = activeRequestIdentityRef.current;
    if (
      !open ||
      disabled ||
      active === null ||
      active.generation !== identity.generation ||
      active.datasetKey !== identity.datasetKey ||
      initialRequestOwnerRef.current?.generation === identity.generation
    ) {
      return;
    }
    failInitialRef.current = false;
    setFailInitial(false);
    setInitialPhase({ kind: "loading", identity });
    startRequest(identity, 0, "initial", 1);
  }

  function handleLoadMore(
    identity: DatasetIdentity,
    offset: number,
    attempt: number,
  ) {
    const active = activeRequestIdentityRef.current;
    if (
      !open ||
      disabled ||
      active === null ||
      active.generation !== identity.generation ||
      active.datasetKey !== identity.datasetKey
    ) {
      return;
    }
    startRequest(identity, offset, "append", attempt);
  }

  function handleRetryLoadMore(
    identity: DatasetIdentity,
    failedOffset: number,
    nextAttempt: number,
  ) {
    const active = activeRequestIdentityRef.current;
    if (
      !open ||
      disabled ||
      active === null ||
      active.generation !== identity.generation ||
      active.datasetKey !== identity.datasetKey
    ) {
      return;
    }
    failLoadMoreRef.current = false;
    setFailLoadMore(false);
    startRequest(identity, failedOffset, "append", nextAttempt);
  }

  // Single commit-phase initial-request coordinator: invalidate before cancel, establish identity cleanly.
  useIsoLayoutEffect(() => {
    const isActive = open && !disabled;
    clearDebounceTimer();

    if (!isActive) {
      generationRef.current += 1;
      activeRequestIdentityRef.current = null;
      cancelInflightTimers(false);
      prevCoordRef.current = {
        active: false,
        group: groupFilter,
        nonce: queryNonce,
      };
      setActiveIdentity(null);
      setInitialPhase({ kind: "idle" });
      return;
    }

    const prev = prevCoordRef.current;
    const immediate =
      !prev.active || prev.group !== groupFilter || prev.nonce !== queryNonce;
    prevCoordRef.current = {
      active: true,
      group: groupFilter,
      nonce: queryNonce,
    };

    activeRequestIdentityRef.current = null;
    generationRef.current += 1;
    cancelInflightTimers(false);

    const gen = ++generationRef.current;
    const nextIdentity: DatasetIdentity = {
      generation: gen,
      datasetKey: `${idPrefix}|q=${searchValue}|g=${groupFilter}|n=${queryNonce}|gen=${gen}`,
      query: searchValue,
      group: groupFilter,
      nonce: queryNonce,
    };
    activeRequestIdentityRef.current = nextIdentity;

    setActiveIdentity(nextIdentity);
    setInitialPhase({ kind: "loading", identity: nextIdentity });

    if (immediate) {
      startRequest(nextIdentity, 0, "initial", 1);
    } else {
      debounceTimerRef.current = setTimeout(() => {
        debounceTimerRef.current = null;
        const active = activeRequestIdentityRef.current;
        if (
          active === null ||
          active.generation !== nextIdentity.generation ||
          active.datasetKey !== nextIdentity.datasetKey
        ) {
          return;
        }
        startRequest(nextIdentity, 0, "initial", 1);
      }, 300);
    }

    return () => {
      clearDebounceTimer();
      const active = activeRequestIdentityRef.current;
      if (active?.generation === nextIdentity.generation) {
        activeRequestIdentityRef.current = null;
        generationRef.current += 1;
      }
      cancelInflightTimers(false);
    };
  }, [open, disabled, searchValue, groupFilter, queryNonce]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      activeRequestIdentityRef.current = null;
      clearDebounceTimer();
      cancelInflightTimers(true);
    };
  }, []);

  const currentIntent: DatasetIntent = {
    query: searchValue,
    group: groupFilter,
    nonce: queryNonce,
  };
  const canUseDataset = open && !disabled;
  const currentActiveIdentity =
    canUseDataset &&
    activeIdentity !== null &&
    matchesDatasetIntent(activeIdentity, currentIntent)
      ? activeIdentity
      : null;

  const currentAcceptedDataset =
    currentActiveIdentity !== null &&
    accepted !== null &&
    accepted.identity.generation === currentActiveIdentity.generation &&
    accepted.identity.datasetKey === currentActiveIdentity.datasetKey &&
    matchesDatasetIntent(accepted.identity, currentIntent)
      ? accepted
      : null;

  const currentPhaseMatches =
    currentActiveIdentity !== null &&
    initialPhase.kind !== "idle" &&
    initialPhase.identity.generation === currentActiveIdentity.generation &&
    initialPhase.identity.datasetKey === currentActiveIdentity.datasetKey &&
    matchesDatasetIntent(initialPhase.identity, currentIntent);

  let derivedStatus: SearchableComboboxStatus = { kind: "idle" };
  let derivedItems: FixtureEntity[] = EMPTY_FIXTURE_ITEMS;
  let derivedPagination: ComboboxPagination | undefined;

  if (canUseDataset) {
    if (currentActiveIdentity === null) {
      derivedStatus = { kind: "loading" };
    } else if (currentPhaseMatches && initialPhase.kind === "loading") {
      derivedStatus = { kind: "loading" };
    } else if (currentPhaseMatches && initialPhase.kind === "error") {
      const errorIdentity = initialPhase.identity;
      derivedStatus = {
        kind: "error",
        message: initialPhase.message,
        onRetry: () => handleRetryInitial(errorIdentity),
      };
    } else if (currentAcceptedDataset === null) {
      derivedStatus = { kind: "loading" };
    } else if (currentAcceptedDataset.items.length === 0) {
      derivedStatus = {
        kind: "empty",
        message: "Không tìm thấy bản ghi phù hợp",
      };
    } else {
      derivedStatus = { kind: "ready" };
      derivedItems = currentAcceptedDataset.items;
      if (currentAcceptedDataset.loadMoreState.kind === "loading") {
        derivedPagination = {
          kind: "loading-more",
          total: currentAcceptedDataset.total,
        };
      } else if (currentAcceptedDataset.loadMoreState.kind === "error") {
        const { message, failedOffset, retryAttempt } =
          currentAcceptedDataset.loadMoreState;
        const retryIdentity = currentAcceptedDataset.identity;
        derivedPagination = {
          kind: "load-more-error",
          total: currentAcceptedDataset.total,
          message,
          onRetry: () =>
            handleRetryLoadMore(retryIdentity, failedOffset, retryAttempt + 1),
        };
      } else if (currentAcceptedDataset.hasMore) {
        const loadMoreIdentity = currentAcceptedDataset.identity;
        const nextOff = currentAcceptedDataset.nextOffset;
        const nextAttempt = currentAcceptedDataset.attempt;
        derivedPagination = {
          kind: "has-more",
          total: currentAcceptedDataset.total,
          requestKey: `offset:${nextOff}:attempt:${nextAttempt}`,
          onLoadMore: () =>
            handleLoadMore(loadMoreIdentity, nextOff, nextAttempt),
        };
      } else {
        derivedPagination = {
          kind: "complete",
          total: currentAcceptedDataset.total,
        };
      }
    }
  }

  useIsoLayoutEffect(() => {
    commitLogRef.current.push({
      query: searchValue,
      group: groupFilter,
      nonce: queryNonce,
      acceptedGeneration: currentAcceptedDataset?.identity.generation ?? null,
      activeGeneration: currentActiveIdentity?.generation ?? null,
      acceptedQuery: currentAcceptedDataset?.identity.query ?? null,
      acceptedGroup: currentAcceptedDataset?.identity.group ?? null,
      acceptedNonce: currentAcceptedDataset?.identity.nonce ?? null,
      exposedStatus: derivedStatus.kind,
      exposedItemCount: derivedItems.length,
      hasPagination: derivedPagination !== undefined,
    });
    if (commitOutputRef.current) {
      commitOutputRef.current.textContent = JSON.stringify(
        commitLogRef.current.slice(-60),
      );
    }
  });

  return (
    <section
      data-harness={idPrefix}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 12,
        padding: 16,
        background: "#fff",
        border: "1px solid #e2e8f0",
        borderRadius: 12,
        maxWidth: 460,
      }}
    >
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        <button
          type="button"
          data-filter-btn={`${idPrefix}-all`}
          onClick={() => setGroupFilter("all")}
        >
          Filter: All ({groupFilter})
        </button>
        <button
          type="button"
          data-filter-btn={`${idPrefix}-beta`}
          onClick={() => setGroupFilter("beta")}
        >
          Filter: Beta
        </button>
        <button
          type="button"
          data-toggle-disabled={idPrefix}
          onClick={() => setDisabled((v) => !v)}
        >
          {disabled ? "Enable" : "Disable"}
        </button>
        <button
          type="button"
          data-toggle-fail-initial={idPrefix}
          onClick={() => {
            const next = !failInitialRef.current;
            failInitialRef.current = next;
            setFailInitial(next);
            if (open) setQueryNonce((n) => n + 1);
          }}
        >
          FailInitial:{String(failInitial)}
        </button>
        <button
          type="button"
          data-toggle-fail-more={idPrefix}
          onClick={() => {
            const next = !failLoadMoreRef.current;
            failLoadMoreRef.current = next;
            setFailLoadMore(next);
          }}
        >
          FailMore:{String(failLoadMore)}
        </button>
        <button
          type="button"
          data-toggle-stale={idPrefix}
          onClick={() => {
            const next = !staleDelayRef.current;
            staleDelayRef.current = next;
            setStaleDelayOnFirst(next);
          }}
        >
          StaleMode:{String(staleDelayOnFirst)}
        </button>
        <button
          type="button"
          data-toggle-slow-append={idPrefix}
          onClick={() => {
            const next = !slowAppendRef.current;
            slowAppendRef.current = next;
            setSlowAppend(next);
          }}
        >
          SlowAppend:{String(slowAppend)}
        </button>
        <button
          type="button"
          data-cycle-no-progress={idPrefix}
          onClick={() => {
            const order: NoProgressMode[] = [
              "off",
              "duplicate",
              "empty",
              "same-offset",
            ];
            const next =
              order[
                (order.indexOf(noProgressModeRef.current) + 1) % order.length
              ];
            noProgressModeRef.current = next;
            setNoProgressMode(next);
          }}
        >
          NoProgress:{noProgressMode}
        </button>
        <button
          type="button"
          data-clear-events={idPrefix}
          onClick={() => setRequestEvents([])}
        >
          ClearEvents
        </button>
        <button
          type="button"
          data-bump-nonce={idPrefix}
          onClick={() => setQueryNonce((n) => n + 1)}
        >
          Nonce:{queryNonce}
        </button>
        <button
          type="button"
          data-double-initial-retry={idPrefix}
          onClick={() => {
            if (derivedStatus.kind === "error" && derivedStatus.onRetry) {
              const fn = derivedStatus.onRetry;
              fn();
              fn();
            }
          }}
        >
          DoubleInitRetry
        </button>
        <button
          type="button"
          data-clear-commits={idPrefix}
          onClick={() => {
            commitLogRef.current = [];
            if (commitOutputRef.current) {
              commitOutputRef.current.textContent = "[]";
            }
          }}
        >
          ClearCommits
        </button>
        <button
          type="button"
          data-set-outside={idPrefix}
          onClick={() => setSelected(OUTSIDE_ENTITY)}
        >
          SetOutsideSelected
        </button>
        <button
          type="button"
          data-refresh-selected={idPrefix}
          onClick={() =>
            setSelected((item) =>
              item
                ? { ...item, name: "Hồ sơ đã cập nhật", inactive: true }
                : item,
            )
          }
        >
          RefreshSelected
        </button>
        <button
          type="button"
          data-reset-null={idPrefix}
          onClick={() => {
            setSelected(null);
            setSearchValue("");
          }}
        >
          ResetExternalNull
        </button>
        <button
          type="button"
          data-toggle-clearable={idPrefix}
          onClick={() => setClearable((c) => !c)}
        >
          Clearable:{String(clearable)}
        </button>
        <button
          type="button"
          data-focus-via-ref={idPrefix}
          onClick={() => inputRef.current?.focus()}
        >
          FocusViaRef
        </button>
        {(["default", "medium", "large"] as const).map((s) => (
          <button
            key={s}
            type="button"
            data-size-btn={`${idPrefix}-${s}`}
            onClick={() => setSize(s)}
          >
            {s}
          </button>
        ))}
        {(["rich2", "rich3", "long", "plain"] as const).map((m) => (
          <button
            key={m}
            type="button"
            data-layout-btn={`${idPrefix}-${m}`}
            onClick={() => setOptionLayout(m)}
          >
            {m}
          </button>
        ))}
      </div>

      <SearchableCombobox<FixtureEntity>
        id={`${idPrefix}-input`}
        name={`${idPrefix}-field`}
        inputRef={inputRef}
        autoFocus={autoFocus}
        aria-describedby={`${idPrefix}-help`}
        label={`Tìm kiếm mục (${idPrefix})`}
        placeholder="Tìm theo tên, mã hoặc số điện thoại..."
        items={derivedItems}
        value={selected}
        onChange={(next) => {
          setSelected(next);
          setChangeCount((c) => c + 1);
          setSearchValue("");
        }}
        searchValue={searchValue}
        onSearchChange={(q) => {
          setSearchValue(q);
          setSearchChangeCount((c) => c + 1);
        }}
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          setOpenChangeCount((c) => c + 1);
          if (!nextOpen) {
            setSearchValue("");
          }
        }}
        getItemKey={(item) => item.id}
        getItemLabel={(item) => item.name}
        isItemDisabled={(item) => Boolean(item.inactive)}
        status={derivedStatus}
        pagination={derivedPagination}
        datasetKey={currentActiveIdentity?.datasetKey ?? "init"}
        disabled={disabled}
        required
        clearable={clearable}
        size={size}
        renderSelected={(item) => (
          <div style={{ width: "100%", minWidth: 0 }}>
            <div
              data-selected-presentation={idPrefix}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                minWidth: 0,
                width: "100%",
              }}
            >
              <span
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: 9999,
                  background: "#172B4D",
                  color: "#fff",
                  fontSize: 9.5,
                  fontWeight: 700,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                {getInitials(item.name)}
              </span>
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: "#172B4D",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {item.name}
              </span>
              <span
                style={{
                  fontSize: 11,
                  fontFamily: "monospace",
                  color: "#64748B",
                  flexShrink: 0,
                }}
              >
                ({item.code})
              </span>
            </div>
            {optionLayout === "rich3" && (
              <div
                data-selected-details={idPrefix}
                style={{ lineHeight: "20px" }}
              >
                <div>{item.phone}</div>
                <div>
                  {item.inactive ? "Ngừng hoạt động" : "Đang hoạt động"}
                </div>
              </div>
            )}
          </div>
        )}
        renderItem={
          optionLayout === "plain"
            ? undefined
            : (item, state: ComboboxOptionState) => {
                if (optionLayout === "rich3") {
                  return (
                    <div
                      data-rich3-item={item.id}
                      data-option-state-id={item.id}
                      data-option-state={JSON.stringify(state)}
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 10,
                        minWidth: 0,
                      }}
                    >
                      <span
                        data-option-avatar={item.id}
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: 9999,
                          background: state.selected
                            ? "#F58A24"
                            : "var(--color-surface-subtle)",
                          color: state.selected ? "#fff" : "#172B4D",
                          fontSize: 11,
                          fontWeight: 700,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        {getInitials(item.name)}
                      </span>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                            minWidth: 0,
                          }}
                        >
                          <span
                            style={{
                              fontSize: 12,
                              fontWeight: 600,
                              color: state.selected ? "#F58A24" : "#172B4D",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {item.name}
                          </span>
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 600,
                              padding: "1px 6px",
                              borderRadius: 4,
                              background: "#F1F5F9",
                              color: "#475569",
                              flexShrink: 0,
                            }}
                          >
                            {item.inactive ? "Tạm khóa" : "Hoạt động"}
                          </span>
                        </div>
                        <div
                          style={{
                            fontSize: 11,
                            color: "#64748B",
                            fontFamily: "monospace",
                            marginTop: 2,
                          }}
                        >
                          {item.code} · {item.phone}
                        </div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 4,
                            fontSize: 11,
                            color: "#475569",
                            marginTop: 2,
                          }}
                        >
                          <MapPin size={12} aria-hidden="true" />
                          <span>
                            Khu vực nhận hàng nhóm {item.group} · Hà Nội
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                }

                if (optionLayout === "long") {
                  return (
                    <div
                      data-long-item={item.id}
                      data-option-state-id={item.id}
                      data-option-state={JSON.stringify(state)}
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: 10,
                        minWidth: 0,
                      }}
                    >
                      <span
                        data-option-avatar={item.id}
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: 9999,
                          background: state.selected
                            ? "#F58A24"
                            : "var(--color-surface-subtle)",
                          color: state.selected ? "#fff" : "#172B4D",
                          fontSize: 11,
                          fontWeight: 700,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        {getInitials(item.name)}
                      </span>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            fontSize: 12,
                            fontWeight: 600,
                            color: state.selected ? "#F58A24" : "#172B4D",
                            whiteSpace: "normal",
                            wordBreak: "break-word",
                          }}
                        >
                          {item.name} — Công ty TNHH Thương mại & Logistics Quốc
                          tế Mở rộng Nhiều Dòng Dài
                        </div>
                        <div
                          style={{
                            fontSize: 11,
                            color: "#64748B",
                            fontFamily: "monospace",
                            marginTop: 2,
                            whiteSpace: "normal",
                            wordBreak: "break-word",
                          }}
                        >
                          {item.code} · {item.phone} ·
                          chi-nhanh-mien-bac-kho-trung-chuyen-01
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    data-rich2-item={item.id}
                    data-option-state-id={item.id}
                    data-option-state={JSON.stringify(state)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      minWidth: 0,
                    }}
                  >
                    <span
                      data-option-avatar={item.id}
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: 9999,
                        background: state.selected
                          ? "#F58A24"
                          : "var(--color-surface-subtle)",
                        color: state.selected ? "#fff" : "#172B4D",
                        fontSize: 11,
                        fontWeight: 700,
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      {getInitials(item.name)}
                    </span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          minWidth: 0,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 12,
                            fontWeight: 600,
                            color: state.selected
                              ? "#F58A24"
                              : state.highlighted
                                ? "var(--color-primary-strong)"
                                : "#172B4D",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {item.name}
                        </span>
                        {item.inactive && (
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 500,
                              padding: "1px 6px",
                              borderRadius: 4,
                              background: "#F1F5F9",
                              color: "#475569",
                              border: "1px solid #E2E8F0",
                              flexShrink: 0,
                            }}
                          >
                            Ngừng HĐ
                          </span>
                        )}
                      </div>
                      <div
                        style={{
                          fontSize: 11,
                          color: "#64748B",
                          fontFamily: "monospace",
                        }}
                      >
                        {item.code} · {item.phone}
                      </div>
                    </div>
                  </div>
                );
              }
        }
      />

      <p
        id={`${idPrefix}-help`}
        style={{ margin: 0, fontSize: 12, color: "#64748B" }}
      >
        Mô tả trợ giúp chọn mục ({idPrefix})
      </p>

      <output
        data-state={idPrefix}
        style={{ fontSize: 11, wordBreak: "break-word", color: "#475569" }}
      >
        {JSON.stringify({
          selectedId: selected?.id ?? null,
          selectedName: selected?.name ?? null,
          searchValue,
          open,
          clearable,
          loadedCount: derivedItems.length,
          total: currentAcceptedDataset ? currentAcceptedDataset.total : 0,
          hasMore: currentAcceptedDataset
            ? currentAcceptedDataset.hasMore
            : false,
          statusKind: derivedStatus.kind,
          paginationKind: derivedPagination?.kind ?? null,
          requestKey:
            derivedPagination?.kind === "has-more"
              ? derivedPagination.requestKey
              : null,
          activeGeneration: currentActiveIdentity?.generation ?? null,
          acceptedGeneration:
            currentAcceptedDataset?.identity.generation ?? null,
          lockOwner: loadMoreLockRef.current,
          changeCount,
          searchChangeCount,
          openChangeCount,
          loadMoreRequests,
          pageRequests,
          events: requestEvents,
        })}
      </output>
      <output hidden ref={commitOutputRef} data-commit-log={idPrefix}>
        []
      </output>
    </section>
  );
}

function SimpleFormCombobox() {
  const [val, setVal] = useState<FixtureEntity | null>(null);
  const [changeCount, setChangeCount] = useState(0);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [plainSize, setPlainSize] = useState<ControlSize>("default");
  const [submits, setSubmits] = useState(0);
  const [lastFormValue, setLastFormValue] = useState<string | null>(null);

  const visible = DATASET.slice(0, 12).filter(
    (item) =>
      !search.trim() ||
      item.name.toLowerCase().includes(search.toLowerCase()) ||
      item.code.toLowerCase().includes(search.toLowerCase()),
  );

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setSubmits((s) => s + 1);
    setLastFormValue(String(fd.get("plainEntity") ?? ""));
  }

  return (
    <form
      data-form-harness
      onSubmit={handleSubmit}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 12,
        padding: 16,
        background: "#fff",
        border: "1px solid #e2e8f0",
        borderRadius: 12,
        maxWidth: 460,
      }}
    >
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {(["default", "medium", "large"] as const).map((s) => (
          <button
            key={s}
            type="button"
            data-plain-size-btn={s}
            onClick={() => setPlainSize(s)}
          >
            plain-{s}
          </button>
        ))}
      </div>
      <SearchableCombobox<FixtureEntity>
        id="plain-combobox-input"
        name="plainEntity"
        label="Combobox chuẩn trong Form"
        placeholder="Chọn hồ sơ..."
        items={visible}
        value={val}
        onChange={(next) => {
          setVal(next);
          setChangeCount((c) => c + 1);
          setSearch("");
        }}
        searchValue={search}
        onSearchChange={setSearch}
        open={open}
        onOpenChange={setOpen}
        getItemKey={(i) => i.id}
        getItemLabel={(i) => i.name}
        isItemDisabled={(i) => Boolean(i.inactive)}
        status={
          visible.length === 0
            ? { kind: "empty", message: "Trống" }
            : { kind: "ready" }
        }
        pagination={{ kind: "complete", total: visible.length }}
        datasetKey={`plain|${search}`}
        size={plainSize}
      />
      <Button type="submit" data-form-submit>
        Gửi Form
      </Button>
      <output data-form-state>
        {JSON.stringify({
          selectedId: val?.id ?? null,
          changeCount,
          search,
          submits,
          lastFormValue,
        })}
      </output>
    </form>
  );
}

function FlipComboboxHarness() {
  const [val, setVal] = useState<FixtureEntity | null>(null);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  return (
    <div
      data-flip-harness
      style={{
        marginTop: 520,
        maxWidth: 460,
        padding: 16,
        background: "#fff",
        border: "1px solid #e2e8f0",
        borderRadius: 12,
      }}
    >
      <SearchableCombobox<FixtureEntity>
        id="flip-combobox-input"
        label="Combobox kiểm tra Flip"
        placeholder="Mở gần cuối màn hình..."
        items={DATASET.slice(0, 10)}
        value={val}
        onChange={setVal}
        searchValue={search}
        onSearchChange={setSearch}
        open={open}
        onOpenChange={setOpen}
        getItemKey={(i) => i.id}
        getItemLabel={(i) => i.name}
        status={{ kind: "ready" }}
        pagination={{ kind: "complete", total: 10 }}
        datasetKey="flip"
      />
    </div>
  );
}

function App() {
  const [modalOpen, setModalOpen] = useState(false);
  return (
    <main style={{ display: "grid", gap: 20, maxWidth: 960, margin: "0 auto" }}>
      <h1>Shared SearchableCombobox Fixture</h1>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
        <RichComboboxHarness idPrefix="primary" />
        <SimpleFormCombobox />
      </div>

      <div>
        <Button data-open-overlay onClick={() => setModalOpen(true)}>
          Mở Shared Overlay
        </Button>
        <output data-overlay-open>{String(modalOpen)}</output>
      </div>

      <Overlay
        open={modalOpen}
        onDismiss={() => setModalOpen(false)}
        label="Modal kiểm tra SearchableCombobox"
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <h2 style={{ margin: 0 }}>Kiểm tra trong Shared Overlay</h2>
          <RichComboboxHarness idPrefix="modal" autoFocus />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Button
              variant="secondary"
              data-close-overlay
              onClick={() => setModalOpen(false)}
            >
              Đóng modal
            </Button>
          </div>
        </div>
      </Overlay>

      <FlipComboboxHarness />
    </main>
  );
}

function PopupActionHarness({ params }: { params: URLSearchParams }) {
  const scenario = params.get("scenario");
  const inOverlay = params.get("overlay") === "1";
  const autoExternal = params.get("autoExternal") === "1";
  const replaceTo = params.get("replaceTo");
  const [modalOpen, setModalOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<FixtureEntity | null>(
    OUTSIDE_ENTITY,
  );
  const [calls, setCalls] = useState(0);
  const [armedExternal, setArmedExternal] = useState(false);
  const [submits, setSubmits] = useState(0);
  const [selections, setSelections] = useState(0);
  const activate = () => setCalls((count) => count + 1);

  useEffect(() => {
    if (autoExternal && open) {
      setArmedExternal(true);
    }
  }, [autoExternal, open]);

  useEffect(() => {
    if (!armedExternal || calls > 0) return;
    const t = setTimeout(() => {
      setCalls((c) => c + 1);
    }, 500);
    return () => clearTimeout(t);
  }, [armedExternal, calls]);

  let status: SearchableComboboxStatus = { kind: "ready" };
  let pagination: ComboboxPagination | undefined;
  if (scenario === "initial") {
    status = calls
      ? { kind: "loading" }
      : {
          kind: "error",
          message: "Không thể tải danh sách",
          onRetry: activate,
        };
  } else if (scenario === "load" || scenario === "retry") {
    if (calls) {
      if (replaceTo === "error") {
        pagination = {
          kind: "load-more-error",
          message: "Lỗi thay thế trực tiếp",
          onRetry: activate,
        };
      } else if (replaceTo === "load") {
        pagination = {
          kind: "has-more",
          requestKey: "action-load:attempt:2",
          onLoadMore: activate,
        };
      } else {
        pagination = { kind: "loading-more" };
      }
    } else if (scenario === "load") {
      pagination = {
        kind: "has-more",
        requestKey: "action-load:attempt:1",
        onLoadMore: activate,
      };
    } else {
      pagination = {
        kind: "load-more-error",
        message: `Không thể tải thêm: ${"Dulieutamthoikhongkhaidung".repeat(4)}`,
        onRetry: activate,
      };
    }
  }

  const form = (
    <form
      data-popup-action-form
      style={{
        display: "grid",
        gap: 8,
        maxWidth: params.get("narrow") ? 240 : 380,
      }}
      onSubmit={(event) => {
        event.preventDefault();
        setSubmits((count) => count + 1);
      }}
    >
      <Button id="action-prev">Trường trước</Button>
      <SearchableCombobox
        id="action-input"
        name="choice"
        label="Hồ sơ"
        items={scenario === "initial" ? [] : DATASET.slice(0, 20)}
        value={selected}
        onChange={(next) => {
          setSelected(next);
          setSelections((count) => count + 1);
        }}
        searchValue={search}
        onSearchChange={setSearch}
        open={open}
        onOpenChange={setOpen}
        getItemKey={(item) => item.id}
        getItemLabel={(item) => item.name}
        status={status}
        pagination={pagination}
        datasetKey="action-review"
      />
      <Button id="action-next" type="submit">
        Gửi biểu mẫu
      </Button>
      <Button id="action-external-transition" type="button" onClick={activate}>
        Chuyển trạng thái ngoài
      </Button>
      <output hidden data-popup-action-state>
        {JSON.stringify({
          calls,
          submits,
          selections,
          value: selected?.id,
          open,
        })}
      </output>
    </form>
  );

  if (!inOverlay) return <main>{form}</main>;
  return (
    <>
      <Button id="action-launch" onClick={() => setModalOpen(true)}>
        Mở biểu mẫu
      </Button>
      <Overlay
        open={modalOpen}
        onDismiss={() => setModalOpen(false)}
        label="Kiểm tra thao tác"
      >
        {form}
      </Overlay>
    </>
  );
}

function ObserverProbeHarness({ params }: { params: URLSearchParams }) {
  const disableObserver = params.get("noObserver") === "1";
  if (disableObserver && typeof window !== "undefined") {
    // Test-only harness capability flag verifying manual fallback without IntersectionObserver.
    (window as { IntersectionObserver?: unknown }).IntersectionObserver =
      undefined;
  }

  const [mounted, setMounted] = useState(true);
  const [open, setOpen] = useState(true);
  const [pinnedOpen, setPinnedOpen] = useState(true);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<FixtureEntity | null>(null);
  const [datasetKey, setDatasetKey] = useState("probe-ds-1");
  const [requestKey, setRequestKey] = useState("req-1");
  const [cbVersion, setCbVersion] = useState(1);
  const [pagKind, setPagKind] = useState<"has-more" | "loading-more">(
    "has-more",
  );
  const [statusKind, setStatusKind] = useState<
    "ready" | "loading" | "error" | "idle" | "empty"
  >("ready");
  const [itemCount, setItemCount] = useState(20);
  const [initialRetryCalls, setInitialRetryCalls] = useState(0);
  const [callLog, setCallLog] = useState<
    Array<{ datasetKey: string; requestKey: string; cbVersion: number }>
  >([]);

  const onLoadMore = () => {
    setCallLog((prev) => [...prev, { datasetKey, requestKey, cbVersion }]);
    setPagKind("loading-more");
  };

  return (
    <main style={{ padding: 20, maxWidth: 460 }}>
      <div
        style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}
      >
        <input id="probe-outside-input" aria-label="Outside field" />
        <button
          type="button"
          data-probe-close
          onClick={() => {
            setPinnedOpen(false);
            setOpen(false);
          }}
        >
          CloseProbe
        </button>
        <button
          type="button"
          data-probe-open
          onClick={() => {
            setPinnedOpen(true);
            setOpen(true);
          }}
        >
          OpenProbe
        </button>
        <button
          type="button"
          data-probe-toggle-mount
          onClick={() => setMounted((m) => !m)}
        >
          ToggleMount
        </button>
        <button
          type="button"
          data-probe-next-req
          onClick={() => {
            setRequestKey("req-2");
            setPagKind("has-more");
            setItemCount(40);
          }}
        >
          NextRequest
        </button>
        <button
          type="button"
          data-probe-restore-same-req
          onClick={() => setPagKind("has-more")}
        >
          RestoreSameReq
        </button>
        <button
          type="button"
          data-probe-next-ds
          onClick={() => {
            setDatasetKey("probe-ds-2");
            setRequestKey("req-1");
            setPagKind("has-more");
            setItemCount(20);
          }}
        >
          NextDataset
        </button>
        <button
          type="button"
          data-probe-bump-cb
          onClick={() => setCbVersion((v) => v + 1)}
        >
          BumpCallback
        </button>
        <button
          type="button"
          data-probe-status-loading
          onClick={() => setStatusKind("loading")}
        >
          StatusLoading
        </button>
        <button
          type="button"
          data-probe-status-ready
          onClick={() => setStatusKind("ready")}
        >
          StatusReady
        </button>
        {(["idle", "loading", "error", "empty", "ready"] as const).map((st) => (
          <button
            key={st}
            type="button"
            data-probe-status-btn={st}
            onClick={() => setStatusKind(st)}
          >
            Status:{st}
          </button>
        ))}
        <button
          type="button"
          data-probe-select-outside
          onClick={() => setSelected(OUTSIDE_ENTITY)}
        >
          ProbeSelectOutside
        </button>
      </div>
      {mounted && (
        <SearchableCombobox
          id="probe-input"
          label="Observer Probe"
          items={DATASET.slice(0, itemCount)}
          value={selected}
          onChange={setSelected}
          searchValue={search}
          onSearchChange={setSearch}
          open={open}
          onOpenChange={(nextOpen) => {
            if (!nextOpen && pinnedOpen) return;
            setOpen(nextOpen);
          }}
          getItemKey={(i) => i.id}
          getItemLabel={(i) => i.name}
          status={
            statusKind === "error"
              ? {
                  kind: "error",
                  message: "Lỗi tải",
                  onRetry: () => setInitialRetryCalls((c) => c + 1),
                }
              : statusKind === "empty"
                ? { kind: "empty", message: "Không có dữ liệu phù hợp" }
                : { kind: statusKind }
          }
          pagination={
            pagKind === "has-more"
              ? {
                  kind: "has-more",
                  requestKey,
                  total: 100,
                  onLoadMore,
                }
              : { kind: "loading-more", total: 100 }
          }
          datasetKey={datasetKey}
        />
      )}
      <output data-probe-state>
        {JSON.stringify({
          mounted,
          open,
          datasetKey,
          requestKey,
          cbVersion,
          pagKind,
          statusKind,
          calls: callLog.length,
          initialRetryCalls,
          callLog,
          selectedId: selected?.id ?? null,
        })}
      </output>
    </main>
  );
}

function StrictModeProbe() {
  useEffect(() => {
    const win = window as {
      __strictProbe?: { setups: number; cleanups: number };
    };
    win.__strictProbe ??= { setups: 0, cleanups: 0 };
    win.__strictProbe.setups += 1;
    return () => {
      win.__strictProbe ??= { setups: 0, cleanups: 0 };
      win.__strictProbe.cleanups += 1;
    };
  }, []);
  return null;
}

function installWrongHostPortalObserver() {
  if (typeof window === "undefined") return;
  const win = window as {
    __portalWrongHostMutations?: Array<{
      tag: string;
      role: string | null;
      dataSide: string | null;
      parentTag: string | null;
    }>;
  };
  win.__portalWrongHostMutations = [];
  const inspectNode = (node: Node) => {
    if (!(node instanceof HTMLElement)) return;
    const targets: HTMLElement[] = [];
    if (
      node.getAttribute("role") === "listbox" ||
      node.hasAttribute("data-side")
    ) {
      targets.push(node);
    }
    node
      .querySelectorAll<HTMLElement>('[role="listbox"], [data-side]')
      .forEach((child) => targets.push(child));
    for (const target of targets) {
      if (!target.closest("dialog")) {
        win.__portalWrongHostMutations!.push({
          tag: target.tagName,
          role: target.getAttribute("role"),
          dataSide: target.getAttribute("data-side"),
          parentTag: target.parentElement?.tagName ?? null,
        });
      }
    }
  };
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      record.addedNodes.forEach(inspectNode);
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
}

function PortalProbeHarness({ params }: { params: URLSearchParams }) {
  const caseId = params.get("case") ?? "P01";
  const startsInOverlay = ["P03", "P04", "P05", "P06", "P07"].includes(caseId);
  const startsNativeDialog = caseId === "P08";
  const startsComboboxOpen = ["P02", "P04", "P08"].includes(caseId);

  const [modalOpen, setModalOpen] = useState(startsInOverlay);
  const [openA, setOpenA] = useState(startsComboboxOpen);
  const [openB, setOpenB] = useState(false);
  const [searchA, setSearchA] = useState("");
  const [searchB, setSearchB] = useState("");
  const [selectedA, setSelectedA] = useState<FixtureEntity | null>(null);
  const [selectedB, setSelectedB] = useState<FixtureEntity | null>(null);
  const nativeDlgRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (
      startsNativeDialog &&
      nativeDlgRef.current &&
      !nativeDlgRef.current.open
    ) {
      nativeDlgRef.current.showModal();
    }
  }, [startsNativeDialog]);

  const itemsA = DATASET.slice(0, 8).filter(
    (i) =>
      !searchA.trim() || i.name.toLowerCase().includes(searchA.toLowerCase()),
  );
  const itemsB = DATASET.slice(8, 16).filter(
    (i) =>
      !searchB.trim() || i.name.toLowerCase().includes(searchB.toLowerCase()),
  );

  const comboboxA = (
    <SearchableCombobox<FixtureEntity>
      id="portal-input-a"
      label="Portal Combobox A"
      placeholder="Chọn A..."
      items={itemsA}
      value={selectedA}
      onChange={(next) => {
        setSelectedA(next);
        setSearchA("");
      }}
      searchValue={searchA}
      onSearchChange={setSearchA}
      open={openA}
      onOpenChange={setOpenA}
      getItemKey={(i) => i.id}
      getItemLabel={(i) => i.name}
      status={{ kind: "ready" }}
      pagination={{ kind: "complete", total: itemsA.length }}
      datasetKey={`portal-a|${searchA}`}
    />
  );

  const comboboxB = (
    <SearchableCombobox<FixtureEntity>
      id="portal-input-b"
      label="Portal Combobox B"
      placeholder="Chọn B..."
      items={itemsB}
      value={selectedB}
      onChange={(next) => {
        setSelectedB(next);
        setSearchB("");
      }}
      searchValue={searchB}
      onSearchChange={setSearchB}
      open={openB}
      onOpenChange={setOpenB}
      getItemKey={(i) => i.id}
      getItemLabel={(i) => i.name}
      status={{ kind: "ready" }}
      pagination={{ kind: "complete", total: itemsB.length }}
      datasetKey={`portal-b|${searchB}`}
    />
  );

  return (
    <main style={{ padding: 16 }}>
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <button
          type="button"
          id="portal-reopen-modal"
          onClick={() => {
            setModalOpen(true);
            if (caseId === "P06") setOpenA(true);
          }}
        >
          Mở lại Modal
        </button>
      </div>
      {!startsInOverlay && !startsNativeDialog && comboboxA}
      {startsInOverlay && (
        <Overlay
          open={modalOpen}
          onDismiss={() => setModalOpen(false)}
          label={`Portal Probe ${caseId}`}
        >
          <div style={{ display: "grid", gap: 12, padding: 16 }}>
            <button
              type="button"
              id="portal-close-modal"
              onClick={() => setModalOpen(false)}
            >
              Đóng Modal
            </button>
            {comboboxA}
            {caseId === "P07" && comboboxB}
          </div>
        </Overlay>
      )}
      {startsNativeDialog && (
        <dialog ref={nativeDlgRef} aria-label="Plain Native Dialog">
          <div style={{ padding: 16, width: 420 }}>{comboboxA}</div>
        </dialog>
      )}
      <output
        data-portal-probe-state
        style={{
          display: "block",
          maxWidth: "100%",
          overflowWrap: "anywhere",
          wordBreak: "break-word",
        }}
      >
        {JSON.stringify({
          caseId,
          modalOpen,
          openA,
          openB,
          selectedA: selectedA?.id ?? null,
          selectedB: selectedB?.id ?? null,
        })}
      </output>
    </main>
  );
}

type HydrationScenario =
  | "closed"
  | "closed-selected"
  | "initial-open"
  | "initial-open-dialog"
  | "required-disabled";

function HydrationProbeApp({ scenario }: { scenario: HydrationScenario }) {
  const initialSelected = scenario === "closed-selected" ? DATASET[0] : null;
  const initialOpen =
    scenario === "initial-open" || scenario === "initial-open-dialog";
  const [selected, setSelected] = useState<FixtureEntity | null>(
    initialSelected,
  );
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(initialOpen);
  const [dialogOpen, setDialogOpen] = useState(
    scenario === "initial-open-dialog",
  );
  const [changeCalls, setChangeCalls] = useState(0);
  const [searchCalls, setSearchCalls] = useState(0);

  const filtered = DATASET.slice(0, 8).filter(
    (i) =>
      !search.trim() || i.name.toLowerCase().includes(search.toLowerCase()),
  );

  const control = (
    <SearchableCombobox<FixtureEntity>
      id="hydration-input"
      name="hydratedChoice"
      label="Hydration Combobox"
      placeholder="Tìm hồ sơ..."
      items={filtered}
      value={selected}
      onChange={(next) => {
        setSelected(next);
        setChangeCalls((c) => c + 1);
        setSearch("");
      }}
      searchValue={search}
      onSearchChange={(q) => {
        setSearch(q);
        setSearchCalls((c) => c + 1);
      }}
      open={open}
      onOpenChange={setOpen}
      getItemKey={(i) => i.id}
      getItemLabel={(i) => i.name}
      required={scenario === "required-disabled"}
      disabled={scenario === "required-disabled"}
      status={{ kind: "ready" }}
      pagination={{ kind: "complete", total: filtered.length }}
      datasetKey={`hydration|${scenario}|${search}`}
    />
  );

  return (
    <main style={{ padding: 16 }}>
      {scenario === "initial-open-dialog" ? (
        <Overlay
          open={dialogOpen}
          onDismiss={() => setDialogOpen(false)}
          label="Hydration Dialog"
        >
          <div style={{ padding: 16 }}>{control}</div>
        </Overlay>
      ) : (
        control
      )}
      <output data-hydration-state>
        {JSON.stringify({
          scenario,
          open,
          dialogOpen,
          selectedId: selected?.id ?? null,
          search,
          changeCalls,
          searchCalls,
        })}
      </output>
    </main>
  );
}

function FormMatrixHarness() {
  const formRef = useRef<HTMLFormElement>(null);
  const [required, setRequired] = useState(true);
  const [disabled, setDisabled] = useState(false);
  const [clearable, setClearable] = useState(true);
  const [inOverlay, setInOverlay] = useState(false);
  const [overlayOpen, setOverlayOpen] = useState(true);
  const [statusMode, setStatusMode] = useState<"ready" | "error">("ready");
  const [pagMode, setPagMode] = useState<
    "complete" | "has-more" | "load-more-error"
  >("complete");
  const [selected, setSelected] = useState<FixtureEntity | null>(null);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [submitCount, setSubmitCount] = useState(0);
  const [invalidCount, setInvalidCount] = useState(0);
  const [lastHasKey, setLastHasKey] = useState(false);
  const [lastValue, setLastValue] = useState<string | null>(null);
  const [validNow, setValidNow] = useState<boolean | null>(null);
  const [loadMoreCalls, setLoadMoreCalls] = useState(0);
  const [retryCalls, setRetryCalls] = useState(0);

  const visible = DATASET.slice(0, 20).filter(
    (i) =>
      !search.trim() || i.name.toLowerCase().includes(search.toLowerCase()),
  );

  const pagination: ComboboxPagination =
    pagMode === "complete"
      ? { kind: "complete", total: visible.length }
      : pagMode === "load-more-error"
        ? {
            kind: "load-more-error",
            message: "Lỗi tải thêm",
            total: 24,
            onRetry: () => setRetryCalls((c) => c + 1),
          }
        : {
            kind: "has-more",
            requestKey: `form:${loadMoreCalls}`,
            total: 24,
            onLoadMore: () => setLoadMoreCalls((c) => c + 1),
          };

  const formContent = (
    <form
      ref={formRef}
      data-form-matrix
      onInvalidCapture={() => setInvalidCount((c) => c + 1)}
      onSubmit={(event) => {
        event.preventDefault();
        const fd = new FormData(event.currentTarget);
        setSubmitCount((c) => c + 1);
        setLastHasKey(fd.has("choice"));
        setLastValue(fd.has("choice") ? String(fd.get("choice")) : null);
        setValidNow(event.currentTarget.checkValidity());
      }}
      style={{ display: "grid", gap: 10, maxWidth: 420 }}
    >
      <SearchableCombobox<FixtureEntity>
        id="matrix-input"
        name="choice"
        label="Biểu mẫu xác thực"
        placeholder="Chọn mục..."
        items={visible}
        value={selected}
        onChange={(next) => {
          setSelected(next);
          setSearch("");
        }}
        searchValue={search}
        onSearchChange={setSearch}
        open={open}
        onOpenChange={setOpen}
        getItemKey={(i) => i.id}
        getItemLabel={(i) => i.name}
        isItemDisabled={(i) => Boolean(i.inactive)}
        required={required}
        disabled={disabled}
        clearable={clearable}
        status={
          statusMode === "error"
            ? {
                kind: "error",
                message: "Lỗi tải ban đầu",
                onRetry: () => setRetryCalls((c) => c + 1),
              }
            : visible.length === 0
              ? { kind: "empty", message: "Không có dữ liệu" }
              : { kind: "ready" }
        }
        pagination={pagination}
        datasetKey={`form-matrix|${statusMode}|${search}`}
      />
      <div style={{ display: "flex", gap: 8 }}>
        <Button id="matrix-submit" type="submit">
          Xác nhận gửi
        </Button>
        <button
          id="matrix-check-validity"
          type="button"
          onClick={() => setValidNow(formRef.current?.checkValidity() ?? null)}
        >
          CheckValidity
        </button>
        <button
          id="matrix-request-submit"
          type="button"
          onClick={() => {
            setValidNow(formRef.current?.checkValidity() ?? null);
            formRef.current?.requestSubmit();
          }}
        >
          RequestSubmit
        </button>
      </div>
    </form>
  );

  return (
    <main style={{ padding: 16 }}>
      <div
        style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}
      >
        <button
          id="fm-toggle-required"
          type="button"
          onClick={() => setRequired((v) => !v)}
        >
          req:{String(required)}
        </button>
        <button
          id="fm-toggle-disabled"
          type="button"
          onClick={() => setDisabled((v) => !v)}
        >
          dis:{String(disabled)}
        </button>
        <button
          id="fm-toggle-clearable"
          type="button"
          onClick={() => setClearable((v) => !v)}
        >
          clr:{String(clearable)}
        </button>
        <button
          id="fm-toggle-overlay"
          type="button"
          onClick={() => {
            setInOverlay((v) => !v);
            setOverlayOpen(true);
          }}
        >
          ov:{String(inOverlay)}
        </button>
        <button
          id="fm-set-outside"
          type="button"
          onClick={() => setSelected(OUTSIDE_ENTITY)}
        >
          SetOutside
        </button>
        <button
          id="fm-reset-null"
          type="button"
          onClick={() => {
            setSelected(null);
            setSearch("");
            setOpen(false);
          }}
        >
          ResetNull
        </button>
        <button
          id="fm-status-ready"
          type="button"
          onClick={() => setStatusMode("ready")}
        >
          StatusReady
        </button>
        <button
          id="fm-status-error"
          type="button"
          onClick={() => setStatusMode("error")}
        >
          StatusError
        </button>
        <button
          id="fm-pag-more"
          type="button"
          onClick={() => setPagMode("has-more")}
        >
          PagMore
        </button>
        <button
          id="fm-pag-error"
          type="button"
          onClick={() => setPagMode("load-more-error")}
        >
          PagError
        </button>
      </div>
      {inOverlay ? (
        <Overlay
          open={overlayOpen}
          onDismiss={() => setOverlayOpen(false)}
          label="Form Matrix Overlay"
        >
          <div style={{ padding: 16 }}>{formContent}</div>
        </Overlay>
      ) : (
        formContent
      )}
      <output data-form-matrix-state>
        {JSON.stringify({
          selectedId: selected?.id ?? null,
          search,
          open,
          required,
          disabled,
          clearable,
          inOverlay,
          submitCount,
          invalidCount,
          lastHasKey,
          lastValue,
          validNow,
          loadMoreCalls,
          retryCalls,
        })}
      </output>
    </main>
  );
}

function OverlayMatrixHarness({ params }: { params: URLSearchParams }) {
  const side = params.get("side") === "1";
  const initialComboOpen = params.get("initialComboOpen") === "1";
  const withMore = params.get("withMore") === "1";
  const [modalOpen, setModalOpen] = useState(
    params.get("initialModalOpen") !== "0",
  );
  const [open, setOpen] = useState(initialComboOpen);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<FixtureEntity | null>(null);
  const [pageClicks, setPageClicks] = useState(0);

  const visible = DATASET.slice(0, 10).filter(
    (i) =>
      !search.trim() || i.name.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <main style={{ padding: 16 }}>
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <Button id="ov-open-btn" onClick={() => setModalOpen(true)}>
          Mở hộp thoại
        </Button>
        <Button id="ov-bg-btn" onClick={() => setPageClicks((c) => c + 1)}>
          Nút nền ngoài
        </Button>
      </div>
      <Overlay
        open={modalOpen}
        onDismiss={() => setModalOpen(false)}
        label={side ? "Side Drawer Combobox" : "Centered Dialog Combobox"}
        side={side}
      >
        <div style={{ display: "grid", gap: 12, padding: 16 }}>
          <Button id="ov-before">Trước</Button>
          <SearchableCombobox<FixtureEntity>
            id="ov-input"
            label="Đối tượng trong Overlay"
            placeholder="Tìm trong modal..."
            items={visible}
            value={selected}
            onChange={(next) => {
              setSelected(next);
              setSearch("");
            }}
            searchValue={search}
            onSearchChange={setSearch}
            open={open}
            onOpenChange={setOpen}
            getItemKey={(i) => i.id}
            getItemLabel={(i) => i.name}
            status={{ kind: "ready" }}
            pagination={
              withMore
                ? {
                    kind: "has-more",
                    requestKey: "ov-more-1",
                    total: 50,
                    onLoadMore: () => {},
                  }
                : { kind: "complete", total: visible.length }
            }
            datasetKey={`ov|${side}|${search}`}
          />
          <Button id="ov-after" onClick={() => setModalOpen(false)}>
            Đóng
          </Button>
        </div>
      </Overlay>
      <output data-overlay-matrix-state>
        {JSON.stringify({
          side,
          modalOpen,
          open,
          selectedId: selected?.id ?? null,
          pageClicks,
        })}
      </output>
    </main>
  );
}

function FilterTransitionHarness() {
  const [filter, setFilter] = useState<"alpha" | "beta">("alpha");
  const [open, setOpen] = useState(true);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<FixtureEntity | null>(DATASET[0]);

  const alphaPool = DATASET.filter((i) => i.group === "alpha").slice(0, 40);
  const betaPool = DATASET.filter((i) => i.group === "beta").slice(0, 10);

  const intent: DatasetIntent = {
    query: search,
    group: filter,
    nonce: 0,
  };

  const [activeIdentity, setActiveIdentity] = useState<DatasetIdentity | null>(
    null,
  );
  const [accepted, setAccepted] = useState<AcceptedDataset | null>(null);
  const [initialPhase, setInitialPhase] = useState<
    "idle" | "loading" | "ready" | "error"
  >("loading");
  const [events, setEvents] = useState<
    Array<{
      generation: number;
      filter: "alpha" | "beta";
      kind: "initial" | "append";
      phase: "started" | "completed" | "rejected_stale";
    }>
  >([]);
  const [commitSnapshots, setCommitSnapshots] = useState<
    Array<{
      generation: number;
      filter: "alpha" | "beta";
      acceptedFilter: string | null;
      staleCleared: boolean;
      open: boolean;
    }>
  >([]);

  const genRef = useRef(0);
  const activeIdentityRef = useRef<DatasetIdentity | null>(null);
  const pendingTimersRef = useRef<number[]>([]);
  const loadMoreLockRef = useRef<{
    datasetKey: string;
    generation: number;
  } | null>(null);

  const currentActive =
    activeIdentity && matchesDatasetIntent(activeIdentity, intent)
      ? activeIdentity
      : null;
  const currentAccepted =
    currentActive &&
    accepted &&
    accepted.identity.generation === currentActive.generation
      ? accepted
      : null;

  const datasetKey = currentActive
    ? currentActive.datasetKey
    : `ft:pending:${filter}`;

  useLayoutEffect(() => {
    const generation = genRef.current + 1;
    genRef.current = generation;
    const nextDatasetKey = `ft:${generation}:${filter}`;
    const identity: DatasetIdentity = {
      generation,
      datasetKey: nextDatasetKey,
      ...intent,
    };
    activeIdentityRef.current = identity;
    loadMoreLockRef.current = null;
    setActiveIdentity(identity);
    setInitialPhase("loading");
    setEvents((prev) => [
      ...prev,
      { generation, filter, kind: "initial", phase: "started" },
    ]);
    setCommitSnapshots((prev) => [
      ...prev,
      {
        generation,
        filter,
        acceptedFilter:
          accepted && accepted.identity.generation === generation
            ? accepted.identity.group
            : null,
        staleCleared:
          accepted === null || accepted.identity.generation !== generation,
        open,
      },
    ]);

    const timer = window.setTimeout(
      () => {
        const stillCurrent =
          activeIdentityRef.current?.generation === generation;
        if (!stillCurrent) {
          setEvents((prev) => [
            ...prev,
            { generation, filter, kind: "initial", phase: "rejected_stale" },
          ]);
          return;
        }
        const pool = filter === "alpha" ? alphaPool : betaPool;
        const pageItems = pool.slice(0, 12);
        setAccepted({
          identity,
          items: pageItems,
          total: pool.length,
          nextOffset: pageItems.length,
          hasMore: pool.length > 12,
          attempt: 1,
          loadMoreState: { kind: "idle" },
        });
        setInitialPhase("ready");
        setEvents((prev) => [
          ...prev,
          { generation, filter, kind: "initial", phase: "completed" },
        ]);
      },
      filter === "alpha" ? 180 : 40,
    );
    pendingTimersRef.current.push(timer);
    return () => {
      // Deliberately do not cancel slow alpha response so late arrival proves stale rejection.
    };
  }, [filter, search]);

  useEffect(() => {
    return () => {
      pendingTimersRef.current.forEach((id) => clearTimeout(id));
    };
  }, []);

  const visibleItems = currentAccepted ? currentAccepted.items : [];

  return (
    <main style={{ padding: 16 }}>
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <button
          id="ft-filter-alpha"
          type="button"
          onClick={() => setFilter("alpha")}
        >
          Alpha
        </button>
        <button
          id="ft-filter-beta"
          type="button"
          onClick={() => setFilter("beta")}
        >
          Beta
        </button>
      </div>
      <SearchableCombobox<FixtureEntity>
        id="ft-input"
        label="Chuyển bộ lọc ngoài"
        placeholder="Tìm..."
        items={visibleItems}
        value={selected}
        onChange={setSelected}
        searchValue={search}
        onSearchChange={setSearch}
        open={open}
        onOpenChange={setOpen}
        getItemKey={(i) => i.id}
        getItemLabel={(i) => i.name}
        status={
          initialPhase === "loading" ? { kind: "loading" } : { kind: "ready" }
        }
        pagination={
          currentAccepted && currentAccepted.hasMore
            ? {
                kind: "has-more",
                requestKey: `${datasetKey}:12`,
                total: currentAccepted.total,
                onLoadMore: () => {},
              }
            : currentAccepted
              ? { kind: "complete", total: currentAccepted.total }
              : undefined
        }
        datasetKey={datasetKey}
      />
      <output data-filter-transition-state>
        {JSON.stringify({
          filter,
          open,
          selectedId: selected?.id ?? null,
          visibleGroups: [...new Set(visibleItems.map((i) => i.group))],
          visibleCount: visibleItems.length,
          events,
          commitSnapshots,
        })}
      </output>
    </main>
  );
}

const el = document.getElementById("fixture-root");
if (el) {
  const params = new URLSearchParams(window.location.search);
  const mode = params.get("mode");
  const strict = params.get("strict") === "1";
  const wrapStrict = (node: ReactElement) =>
    strict ? (
      <StrictMode>
        <StrictModeProbe />
        {node}
      </StrictMode>
    ) : (
      node
    );

  if (mode === "hydration-probe") {
    const scenario =
      (params.get("scenario") as HydrationScenario | null) ?? "closed";
    const win = window as {
      __hydrationErrors?: string[];
      __hydrationMeta?: {
        scenario: HydrationScenario;
        ssrHasListbox: boolean;
        ssrLength: number;
      };
    };
    win.__hydrationErrors = [];
    const origError = console.error;
    console.error = (...args: unknown[]) => {
      const headline = String(args[0] ?? "").split("\n")[0] ?? "";
      if (/hydrat|mismatch|did not match|recoverable/i.test(headline)) {
        win.__hydrationErrors!.push(args.map(String).join(" "));
      }
      origError(...args);
    };
    if (scenario === "initial-open-dialog") {
      installWrongHostPortalObserver();
    }
    const appTree = wrapStrict(<HydrationProbeApp scenario={scenario} />);
    const ssrHtml = renderToString(appTree);
    el.innerHTML = ssrHtml;
    win.__hydrationMeta = {
      scenario,
      ssrHasListbox: ssrHtml.includes('role="listbox"'),
      ssrLength: ssrHtml.length,
    };
    hydrateRoot(el, appTree, {
      onRecoverableError(error) {
        win.__hydrationErrors!.push(String(error));
      },
    });
  } else {
    if (mode === "portal-probe") {
      installWrongHostPortalObserver();
    }
    const root = createRoot(el);
    if (mode === "reference")
      root.render(wrapStrict(<SearchableComboboxReference params={params} />));
    else if (mode === "popup-actions")
      root.render(wrapStrict(<PopupActionHarness params={params} />));
    else if (mode === "observer-probe")
      root.render(wrapStrict(<ObserverProbeHarness params={params} />));
    else if (mode === "portal-probe")
      root.render(wrapStrict(<PortalProbeHarness params={params} />));
    else if (mode === "form-matrix")
      root.render(wrapStrict(<FormMatrixHarness />));
    else if (mode === "overlay-matrix")
      root.render(wrapStrict(<OverlayMatrixHarness params={params} />));
    else if (mode === "filter-transition")
      root.render(wrapStrict(<FilterTransitionHarness />));
    else root.render(wrapStrict(<App />));
  }
}
