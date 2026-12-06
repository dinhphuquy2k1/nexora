// Isolated React 19 StrictMode browser fixture for NEXORA-080 Task 02 acceptance; never imported in production routes.
import { StrictMode, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Button, ToastProvider, useToast } from "@nexora/ui";
import "../../styles/globals.css";
import { CustomerPicker } from "../../features/customers/CustomerPicker";
import { CustomerApiError } from "../../features/customers/errors";
import {
  useCustomerPickerRead,
  type CustomerPickerReadApi,
  type CustomerPickerReadResult,
} from "../../features/customers/useCustomerPickerRead";
import type { Summary } from "../../features/customers/types";
import { RetailPackageDialog } from "../../features/retail-packages/RetailPackageDialog";

function CustomerPickerProductionHarness() {
  const initialParams = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return {
      dialogOpen: params.get("dialogOpen") !== "0",
      autoFocus: params.get("autoFocus") === "1",
      disabled: params.get("disabled") === "1",
    };
  }, []);

  const toast = useToast();
  const [dialogOpen, setDialogOpen] = useState(initialParams.dialogOpen);
  const [disabled, setDisabled] = useState(initialParams.disabled);
  const [sessionEpoch, setSessionEpoch] = useState(1);
  const [selected, setSelected] = useState<Summary | null>(null);
  const [changeLog, setChangeLog] = useState<string[]>([]);
  const [submitCount, setSubmitCount] = useState(0);

  useEffect(() => {
    const handleBumpSession = () => setSessionEpoch((prev) => prev + 1);
    const handleEnqueueToast = () =>
      toast.enqueue({
        id: "picker-401-toast",
        tone: "info",
        message: "TOAST_ACTIVE_BEFORE_401",
      });
    window.addEventListener("nexora-bump-session", handleBumpSession);
    window.addEventListener("nexora-enqueue-toast", handleEnqueueToast);
    return () => {
      window.removeEventListener("nexora-bump-session", handleBumpSession);
      window.removeEventListener("nexora-enqueue-toast", handleEnqueueToast);
    };
  }, [toast]);

  function handleSelect(next: Summary | null) {
    setSelected(next);
    setChangeLog((prev) => [...prev, next?.id ?? "null"]);
  }

  return (
    <main>
      {!dialogOpen && (
        <Button
          type="button"
          data-picker-open-dialog
          onClick={() => setDialogOpen(true)}
        >
          Mở modal
        </Button>
      )}

      {dialogOpen && (
        <RetailPackageDialog
          label="Gắn khách hàng"
          size="compact"
          onClose={() => setDialogOpen(false)}
        >
          <div>
            <Button
              type="button"
              data-picker-toggle-dialog
              onClick={() => setDialogOpen(false)}
            >
              Đóng modal
            </Button>
            <Button
              type="button"
              data-picker-reopen-session
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                setSessionEpoch((prev) => prev + 1);
                setDialogOpen(true);
              }}
            >
              Mở phiên mới
            </Button>
            <Button
              type="button"
              data-picker-toggle-disabled
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => setDisabled((prev) => !prev)}
            >
              {disabled ? "Mở khóa chọn" : "Khóa chọn"}
            </Button>
            <Button
              type="button"
              data-picker-clear-selection
              onClick={() => handleSelect(null)}
            >
              Xóa lựa chọn
            </Button>
            <Button
              type="button"
              data-picker-enqueue-toast
              onMouseDown={(event) => event.preventDefault()}
              onClick={() =>
                toast.enqueue({
                  id: "picker-401-toast",
                  tone: "info",
                  message: "TOAST_ACTIVE_BEFORE_401",
                })
              }
            >
              Tạo toast thử
            </Button>
          </div>
          <form
            data-picker-form
            onSubmit={(event) => {
              event.preventDefault();
              setSubmitCount((prev) => prev + 1);
            }}
          >
            <CustomerPicker
              id="prod-customer-picker"
              name="customerId"
              label="Khách hàng cần liên kết"
              value={selected}
              onChange={handleSelect}
              disabled={disabled}
              required
              autoFocus={initialParams.autoFocus}
              sessionEpoch={sessionEpoch}
            />
            <Button type="submit" data-picker-submit>
              Xác nhận
            </Button>
          </form>
        </RetailPackageDialog>
      )}

      <pre data-picker-fixture-state>
        {JSON.stringify({
          dialogOpen,
          disabled,
          sessionEpoch,
          selectedId: selected?.id ?? null,
          selectedCode: selected?.code ?? null,
          selectedName: selected?.name ?? null,
          changeLog,
          submitCount,
        })}
      </pre>
    </main>
  );
}

interface DeferredRequest {
  seq: number;
  q: string | null;
  page: number;
  pageSize: number;
  resolve: (result: CustomerPickerReadResult) => void;
  reject: (err: unknown) => void;
}

interface HookHarnessApi {
  setProps: (next: {
    open?: boolean;
    disabled?: boolean;
    searchValue?: string;
    sessionEpoch?: number | string;
    mounted?: boolean;
  }) => void;
  getSnapshot: () => {
    mounted: boolean;
    itemsCount: number;
    itemIds: string[];
    statusKind: string;
    statusMessage: string | null;
    hasInitialRetry: boolean;
    paginationKind: string | null;
    hasLoadMore: boolean;
    hasAppendRetry: boolean;
    requestKey: string | null;
    datasetKey: string;
    requestIdentity: { generation: number; requestId: number };
    unauthCount: number;
    pendingRequests: Array<{ seq: number; q: string | null; page: number }>;
    requestLog: Array<{
      seq: number;
      q: string | null;
      page: number;
      aborted: boolean;
    }>;
  };
  captureLoadMore: () => string;
  captureAppendRetry: () => string;
  captureInitialRetry: () => string;
  callCaptured: (id: string) => void;
  resolveRequest: (
    seq: number,
    result: CustomerPickerReadResult,
    capturedAfterSettleId?: string,
  ) => void;
  rejectRequest: (
    seq: number,
    options: { status: number; code?: string; message?: string },
  ) => void;
}

declare global {
  interface Window {
    __pickerHookHarness?: HookHarnessApi;
  }
}

function HookReadProbe({
  open,
  disabled,
  searchValue,
  sessionEpoch,
  api,
  onUnauthenticated,
  onSnapshot,
  capturedRef,
}: {
  open: boolean;
  disabled: boolean;
  searchValue: string;
  sessionEpoch: number | string;
  api: CustomerPickerReadApi;
  onUnauthenticated: () => void;
  onSnapshot: (snap: {
    itemsCount: number;
    itemIds: string[];
    statusKind: string;
    statusMessage: string | null;
    hasInitialRetry: boolean;
    paginationKind: string | null;
    hasLoadMore: boolean;
    hasAppendRetry: boolean;
    requestKey: string | null;
    datasetKey: string;
    requestIdentity: { generation: number; requestId: number };
  }) => void;
  capturedRef: React.MutableRefObject<{
    loadMore?: () => void;
    appendRetry?: () => void;
    initialRetry?: () => void;
    saved: Map<string, () => void>;
    nextId: number;
  }>;
}) {
  const read = useCustomerPickerRead({
    open,
    disabled,
    searchValue,
    sessionEpoch,
    pageSize: 20,
    debounceMs: 120,
    api,
    onUnauthenticated,
  });

  useEffect(() => {
    capturedRef.current.loadMore =
      read.pagination?.kind === "has-more"
        ? read.pagination.onLoadMore
        : undefined;
    capturedRef.current.appendRetry =
      read.pagination?.kind === "load-more-error"
        ? read.pagination.onRetry
        : undefined;
    capturedRef.current.initialRetry =
      read.status.kind === "error" ? read.status.onRetry : undefined;
    onSnapshot({
      itemsCount: read.items.length,
      itemIds: read.items.map((item) => item.id),
      statusKind: read.status.kind,
      statusMessage:
        read.status.kind === "error" || read.status.kind === "empty"
          ? (read.status.message ?? null)
          : read.pagination?.kind === "load-more-error"
            ? read.pagination.message
            : null,
      hasInitialRetry:
        read.status.kind === "error" &&
        typeof read.status.onRetry === "function",
      paginationKind: read.pagination?.kind ?? null,
      hasLoadMore:
        read.pagination?.kind === "has-more" &&
        typeof read.pagination.onLoadMore === "function",
      hasAppendRetry:
        read.pagination?.kind === "load-more-error" &&
        typeof read.pagination.onRetry === "function",
      requestKey:
        read.pagination?.kind === "has-more"
          ? read.pagination.requestKey
          : null,
      datasetKey: read.datasetKey,
      requestIdentity: read.requestIdentity,
    });
  });

  return (
    <div data-hook-probe-state>
      {JSON.stringify({
        itemsCount: read.items.length,
        statusKind: read.status.kind,
        paginationKind: read.pagination?.kind ?? null,
        datasetKey: read.datasetKey,
      })}
    </div>
  );
}

function HookLifecycleHarness() {
  const initialConfig = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return {
      initialOpen: params.get("initialOpen") === "1",
      initialQuery: params.get("initialQuery") ?? "",
    };
  }, []);

  const [open, setOpen] = useState(initialConfig.initialOpen);
  const [disabled, setDisabled] = useState(false);
  const [searchValue, setSearchValue] = useState(initialConfig.initialQuery);
  const [sessionEpoch, setSessionEpoch] = useState<number | string>(1);
  const [mounted, setMounted] = useState(true);
  const [unauthCount, setUnauthCount] = useState(0);

  const pendingRef = useRef<DeferredRequest[]>([]);
  const logRef = useRef<
    Array<{ seq: number; q: string | null; page: number; aborted: boolean }>
  >([]);
  const seqRef = useRef(0);
  const snapshotRef = useRef({
    itemsCount: 0,
    itemIds: [] as string[],
    statusKind: "idle",
    statusMessage: null as string | null,
    hasInitialRetry: false,
    paginationKind: null as string | null,
    hasLoadMore: false,
    hasAppendRetry: false,
    requestKey: null as string | null,
    datasetKey: "",
    requestIdentity: { generation: 0, requestId: 0 },
  });
  const unauthRef = useRef(0);
  const capturedRef = useRef<{
    loadMore?: () => void;
    appendRetry?: () => void;
    initialRetry?: () => void;
    saved: Map<string, () => void>;
    nextId: number;
  }>({ saved: new Map(), nextId: 1 });

  const nonCancellableApi = useMemo<CustomerPickerReadApi>(
    () => ({
      list(query, signal) {
        const seq = ++seqRef.current;
        const entry = {
          seq,
          q: query.q ?? null,
          page: query.page,
          aborted: false,
        };
        logRef.current.push(entry);
        signal?.addEventListener("abort", () => {
          entry.aborted = true;
        });
        return new Promise<CustomerPickerReadResult>((resolve, reject) => {
          // Deliberately keep handle so test harness can settle even after abort (non-cancellable proof).
          pendingRef.current.push({
            seq,
            q: query.q ?? null,
            page: query.page,
            pageSize: query.pageSize,
            resolve,
            reject,
          });
        });
      },
    }),
    [],
  );

  useEffect(() => {
    window.__pickerHookHarness = {
      setProps(next) {
        if (next.mounted !== undefined) setMounted(next.mounted);
        if (next.open !== undefined) setOpen(next.open);
        if (next.disabled !== undefined) setDisabled(next.disabled);
        if (next.searchValue !== undefined) setSearchValue(next.searchValue);
        if (next.sessionEpoch !== undefined) setSessionEpoch(next.sessionEpoch);
      },
      getSnapshot() {
        return {
          mounted,
          ...snapshotRef.current,
          unauthCount: unauthRef.current,
          pendingRequests: pendingRef.current.map(({ seq, q, page }) => ({
            seq,
            q,
            page,
          })),
          requestLog: [...logRef.current],
        };
      },
      captureLoadMore() {
        const fn = capturedRef.current.loadMore;
        if (!fn) throw Error("No active loadMore callback to capture");
        const id = `cb-${capturedRef.current.nextId++}`;
        capturedRef.current.saved.set(id, fn);
        return id;
      },
      captureAppendRetry() {
        const fn = capturedRef.current.appendRetry;
        if (!fn) throw Error("No active appendRetry callback to capture");
        const id = `cb-${capturedRef.current.nextId++}`;
        capturedRef.current.saved.set(id, fn);
        return id;
      },
      captureInitialRetry() {
        const fn = capturedRef.current.initialRetry;
        if (!fn) throw Error("No active initialRetry callback to capture");
        const id = `cb-${capturedRef.current.nextId++}`;
        capturedRef.current.saved.set(id, fn);
        return id;
      },
      callCaptured(id) {
        const fn = capturedRef.current.saved.get(id);
        if (!fn) throw Error(`Missing captured callback ${id}`);
        fn();
      },
      resolveRequest(seq, result, capturedAfterSettleId) {
        const idx = pendingRef.current.findIndex((r) => r.seq === seq);
        if (idx === -1) throw Error(`Missing pending request ${seq}`);
        const [req] = pendingRef.current.splice(idx, 1);
        req.resolve(result);
        if (capturedAfterSettleId) {
          queueMicrotask(() => {
            // Execute right after `.then()` settlement before React commits the resulting state update.
            capturedRef.current.saved.get(capturedAfterSettleId)?.();
          });
        }
      },
      rejectRequest(seq, options) {
        const idx = pendingRef.current.findIndex((r) => r.seq === seq);
        if (idx === -1) throw Error(`Missing pending request ${seq}`);
        const [req] = pendingRef.current.splice(idx, 1);
        req.reject(
          new CustomerApiError(options.status, {
            code: options.code ?? "",
            message: options.message ?? "Error",
          }),
        );
      },
    };
  }, [mounted]);

  return (
    <main data-hook-harness-mounted={mounted ? "1" : "0"}>
      {mounted && (
        <HookReadProbe
          open={open}
          disabled={disabled}
          searchValue={searchValue}
          sessionEpoch={sessionEpoch}
          api={nonCancellableApi}
          onUnauthenticated={() => {
            unauthRef.current += 1;
            setUnauthCount(unauthRef.current);
          }}
          onSnapshot={(snap) => {
            snapshotRef.current = snap;
          }}
          capturedRef={capturedRef}
        />
      )}
      <pre data-hook-unauth-count>{unauthCount}</pre>
    </main>
  );
}

const mode = new URLSearchParams(window.location.search).get("mode");

createRoot(document.getElementById("fixture-root")!).render(
  <StrictMode>
    <ToastProvider>
      {mode === "hook-harness" ? (
        <HookLifecycleHarness />
      ) : (
        <CustomerPickerProductionHarness />
      )}
    </ToastProvider>
  </StrictMode>,
);
