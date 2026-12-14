"use client";
import {
  useLocationSearch,
  notifyLocationSearchChanged,
} from "../../lib/navigation/useLocationSearch.ts";
import { ListCommandDeck } from "../../components/list/ListCommandDeck.tsx";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, useToast } from "@nexora/ui";
import {
  statisticsScope,
  captureStatistics,
  visibleStatistics,
  type StatisticsSnapshot,
} from "./list-statistics.ts";
import { CustomerPowerFlight } from "./power-flight.ts";
import { customerError, customerPowerFailure } from "./errors.ts";
import { useReadNotice } from "./useReadNotice.ts";
import { CustomerStatus, PaginationLimits } from "@nexora/shared";
import { parseCustomerQuery, customerQueryString } from "./query.ts";
import type { Query, Summary } from "./types.ts";
import { customerApi } from "./api.ts";
import { useCustomerRead } from "./useCustomerRead.ts";
import {
  isFreshCustomerRecoveryRead,
  verifyCustomerRecoveryById,
} from "./mutation-policy.ts";
import { Users, Plus, FileSpreadsheet } from "lucide-react";
import { CustomerPagination } from "./CustomerPagination.tsx";
import { CustomerStatsBar } from "./CustomerStatsBar.tsx";
import { CustomerFilters } from "./CustomerFilters.tsx";
import { CustomerTable } from "./CustomerTable.tsx";
import { CustomerDrawer } from "./CustomerDrawers.tsx";
import { getCurrentSessionEpoch } from "../../lib/api/workspace-auth.ts";
import { isUuid } from "@nexora/shared/validation";
import type { OnChangeFn, RowSelectionState } from "@tanstack/react-table";
import { BulkShipmentShareDialog } from "../shipment-sharing/BulkShipmentShareDialog.tsx";
import { createCustomerShareReads } from "../shipment-sharing/read-customer-share-source.ts";
import {
  ShareActionIcon,
  SharePreparationStatus,
} from "../shipment-sharing/ShareActionIcon.tsx";
import { useSharePreparation } from "../shipment-sharing/useSharePreparation.ts";
import { emptyCustomerSelection } from "./customer-table-model.ts";
import styles from "./customers.module.css";
export function CustomerListPage({
  ownerId,
  initialSearch,
}: {
  ownerId: string;
  initialSearch: string;
}) {
  const raw = useLocationSearch(initialSearch);
  const search = new URLSearchParams(raw).toString();
  let query: Query = {
      page: PaginationLimits.DEFAULT_PAGE,
      pageSize: PaginationLimits.DEFAULT_PAGE_SIZE,
    },
    invalid = false;
  try {
    query = parseCustomerQuery(new URLSearchParams(search));
  } catch {
    invalid = true;
  }
  const epoch = getCurrentSessionEpoch();
  const queryKey = invalid ? "invalid:" + search : customerQueryString(query);
  const key = JSON.stringify([ownerId, epoch, queryKey]);
  const read = useCustomerRead(
    key,
    (signal) => customerApi.list(query, signal),
    !invalid,
  );
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [draft, setDraft] = useState(query.q ?? "");
  const [manualReloadId, setManualReloadId] = useState<number | null>(null);
  const manualReloadLock = useRef(false);
  const [statistics, setStatistics] = useState<StatisticsSnapshot>();
  const committedScope = statisticsScope(ownerId, query);
  const displayScope = statisticsScope(ownerId, query, draft);
  useEffect(() => {
    if (read.denied || invalid) {
      setStatistics(undefined);
      return;
    }
    if (
      read.outcome === "success" &&
      read.key === key &&
      committedScope === displayScope
    )
      setStatistics((previous) =>
        captureStatistics(
          previous,
          read.data?.stats,
          committedScope,
          read.settledId,
        ),
      );
  }, [
    read.denied,
    read.outcome,
    read.data,
    read.key,
    read.settledId,
    key,
    invalid,
    committedScope,
    displayScope,
  ]);
  const compatible = !invalid && committedScope === displayScope;
  let stats = invalid
    ? undefined
    : visibleStatistics(statistics, displayScope, read.denied);
  if (read.outcome === "success" && compatible && !read.denied)
    stats = read.data?.stats ?? undefined;
  const rows = compatible && !read.denied ? read.data?.customers : undefined;
  useEffect(() => {
    if (
      manualReloadId !== null &&
      read.settledId >= manualReloadId &&
      !read.loading
    ) {
      manualReloadLock.current = false;
      setManualReloadId(null);
    }
  }, [manualReloadId, read.settledId, read.loading]);

  const [overlay, setOverlay] = useState<Summary | "create" | null>(null);
  const selectionScope =
    invalid || read.denied
      ? null
      : JSON.stringify([committedScope, query.status ?? "", epoch]);
  const [selection, setSelection] = useState<{
    scope: string | null;
    ids: RowSelectionState;
  }>({ scope: selectionScope, ids: emptyCustomerSelection });
  if (selection.scope !== selectionScope) {
    setSelection({ scope: selectionScope, ids: emptyCustomerSelection });
  }
  const selectionIds =
    selection.scope === selectionScope ? selection.ids : emptyCustomerSelection;
  const selectedIds = [
    ...new Set(
      Object.entries(selectionIds)
        .filter(([id, selected]) => selected && isUuid(id))
        .map(([id]) => id.toLowerCase()),
    ),
  ];
  const selectedHere =
    rows?.filter(({ id }) => selectionIds[id.toLowerCase()]).length ?? 0;
  const acceptedRead =
    selectionScope !== null &&
    compatible &&
    !overlay &&
    read.outcome === "success" &&
    read.key === key &&
    read.requestId === read.settledId &&
    !read.loading &&
    !read.error &&
    manualReloadId === null;

  function canCompleteShare() {
    if (
      !acceptedRead ||
      read.isDenied() ||
      manualReloadLock.current ||
      epoch !== getCurrentSessionEpoch()
    )
      return false;
    try {
      return (
        customerQueryString(
          parseCustomerQuery(new URLSearchParams(location.search)),
        ) === queryKey
      );
    } catch {
      return false;
    }
  }

  const shareAdmission = useMemo(
    () => (acceptedRead ? { key, settledId: read.settledId, selection } : null),
    [acceptedRead, key, read.settledId, selection],
  );
  const [sharingReads] = useState(createCustomerShareReads);
  const sharing = useSharePreparation({
    admission: shareAdmission,
    scope: selectionScope,
    readSource: sharingReads.readSource,
    canComplete: canCompleteShare,
  });
  const {
    pending: sharePending,
    session: share,
    isReserved: shareReserved,
  } = sharing;
  const selectionEnabled = acceptedRead && !sharePending && !share;
  const toolbarPreparing = Boolean(
    sharePending?.trigger.hasAttribute("data-customer-share"),
  );
  const preparingRowId =
    !toolbarPreparing && sharePending?.entry.mode === "customers"
      ? sharePending.entry.customerIds[0]
      : undefined;

  const changeSelection: OnChangeFn<RowSelectionState> = (update) => {
    if (!selectionEnabled || shareReserved() || !canCompleteShare()) return;
    setSelection((previous) =>
      previous.scope === selectionScope
        ? {
            ...previous,
            ids: typeof update === "function" ? update(previous.ids) : update,
          }
        : previous,
    );
  };

  function openSharing(ids: readonly string[], trigger: HTMLButtonElement) {
    if (!ids.every(isUuid) || !selectionEnabled || !canCompleteShare()) return;
    sharing.start({ mode: "customers", customerIds: ids }, trigger);
  }
  const [writeUnresolvedScope, setWriteUnresolvedScope] = useState<{
    key: string;
    settledId: number;
    customerId?: string;
  } | null>(null);
  const [recoveryPending, setRecoveryPending] = useState(false);
  const [recoveryError, setRecoveryError] = useState("");
  const recoveryLock = useRef(false);
  const writeUnresolved = writeUnresolvedScope !== null;
  const canAcknowledgeWrite = isFreshCustomerRecoveryRead(
    writeUnresolvedScope,
    read,
  );
  async function acknowledgeWrite() {
    const scope = writeUnresolvedScope;
    if (!scope || !canAcknowledgeWrite || overlay || recoveryLock.current)
      return;
    recoveryLock.current = true;
    setRecoveryPending(true);
    setRecoveryError("");
    try {
      // Pagination and status filters may omit the changed customer.
      if (scope.customerId) {
        await verifyCustomerRecoveryById(scope.customerId, customerApi.get);
      }
      setWriteUnresolvedScope((current) =>
        current === scope ? null : current,
      );
    } catch (error) {
      const safe = customerError(error);
      if (safe.unauthenticated) {
        read.deny();
      } else {
        setRecoveryError(
          "Không thể xác minh hồ sơ khách hàng. Hãy tải lại và thử tiếp.",
        );
      }
    } finally {
      recoveryLock.current = false;
      setRecoveryPending(false);
    }
  }
  const power = useRef(new CustomerPowerFlight());
  const powerInstance = useId();
  const mounted = useRef(true);
  const [powerState, setPowerState] = useState(power.current.snapshot());
  const toast = useToast();
  useEffect(() => {
    if (read.denied) {
      setOverlay(null);
      power.current.cancel();
      setPowerState(null);
      if (read.error?.unauthenticated || read.outcome === "idle") toast.clear();
    }
  }, [read.denied, read.error?.unauthenticated, read.outcome, toast]);
  const router = useRouter();
  useReadNotice(read);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      power.current.cancel();
    };
  }, []);
  useEffect(() => {
    if (power.current.observe(read, key))
      setPowerState(power.current.snapshot());
  }, [
    read.key,
    read.requestId,
    read.settledId,
    read.loading,
    read.outcome,
    key,
  ]);
  function cancel() {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }
  useEffect(() => {
    cancel();
    setDraft(new URLSearchParams(search).get("q") ?? "");
    const pop = () => {
      cancel();
      setDraft(new URLSearchParams(location.search).get("q") ?? "");
      manualReloadLock.current = false;
      setManualReloadId(null);
      let targetKey: string;
      try {
        targetKey = customerQueryString(
          parseCustomerQuery(new URLSearchParams(location.search)),
        );
      } catch {
        targetKey =
          "invalid:" + new URLSearchParams(location.search).toString();
      }
      if (targetKey === queryKey) read.refresh();
      else read.invalidate();
    };
    window.addEventListener("popstate", pop);
    return () => {
      cancel();
      window.removeEventListener("popstate", pop);
    };
  }, [search, queryKey, read.invalidate, read.refresh]);
  function change(patch: Partial<Query>, replace = false) {
    let current: Query;
    try {
      current = parseCustomerQuery(new URLSearchParams(location.search));
    } catch {
      current = {
        page: PaginationLimits.DEFAULT_PAGE,
        pageSize: PaginationLimits.DEFAULT_PAGE_SIZE,
      };
    }
    const next = { ...current, ...patch };
    const sameKey = customerQueryString(current) === customerQueryString(next);
    if (sameKey) return;
    if (manualReloadId !== null) {
      manualReloadLock.current = false;
      setManualReloadId(null);
    }
    cancel();
    const requestId = read.invalidate();
    const url = "/customers?" + customerQueryString(next);
    if (url !== location.pathname + location.search) {
      window.history[replace ? "replaceState" : "pushState"](null, "", url);
      notifyLocationSearchChanged();
    }
    return requestId;
  }
  function searchChange(q: string) {
    cancel();
    setDraft(q);
    timer.current = setTimeout(
      () => change({ q: q.trim() || undefined, page: 1 }, true),
      300,
    );
  }
  function handleReload() {
    if (manualReloadLock.current) return;
    manualReloadLock.current = true;
    cancel();
    const trimmedDraft = draft.trim();
    let current: Query;
    try {
      current = parseCustomerQuery(new URLSearchParams(location.search));
    } catch {
      current = {
        page: PaginationLimits.DEFAULT_PAGE,
        pageSize: PaginationLimits.DEFAULT_PAGE_SIZE,
      };
    }
    const currentQ = (current.q ?? "").trim();
    let requestId: number | undefined;
    if (trimmedDraft !== currentQ) {
      requestId = change(
        {
          q: trimmedDraft || undefined,
          page: 1,
        },
        true,
      );
    } else {
      if (draft !== trimmedDraft) {
        setDraft(trimmedDraft);
      }
      requestId = read.refresh();
    }
    if (requestId !== undefined) setManualReloadId(requestId);
    else manualReloadLock.current = false;
  }
  async function handleToggleStatus(c: Summary) {
    if (read.isDenied() || writeUnresolved) return;
    const token = power.current.begin(c.id);
    if (token === null) return;
    setPowerState(power.current.snapshot());
    const nextStatus =
      c.status === CustomerStatus.ACTIVE
        ? CustomerStatus.INACTIVE
        : CustomerStatus.ACTIVE;
    try {
      await customerApi.update(c.id, { status: nextStatus });
      if (!mounted.current || !power.current.matches(token)) return;
      if (read.isDenied()) {
        power.current.reject(token);
        setPowerState(null);
        return;
      }
      toast.enqueue({
        id: `${powerInstance}-power-${token}-success`,
        tone: "success",
        message: "Đã cập nhật trạng thái khách hàng.",
      });
      power.current.reconcile(token, read.refresh());
      setPowerState(power.current.snapshot());
    } catch (error) {
      if (!mounted.current || !power.current.matches(token)) return;
      const safe = customerError(error);
      if (safe.unauthenticated) {
        read.deny();
        toast.clear();
        setOverlay(null);
        setStatistics(undefined);
        power.current.reject(token);
      } else {
        const failure = customerPowerFailure(error);
        toast.enqueue({
          id: `${powerInstance}-power-${token}-error`,
          tone: "error",
          message: failure.message,
        });
        if (failure.reconcile) power.current.reconcile(token, read.refresh());
        else power.current.reject(token);
      }
      setPowerState(power.current.snapshot());
    }
  }
  const editUnavailable =
    read.denied ||
    read.outcome !== "success" ||
    read.loading ||
    !!read.error ||
    !compatible ||
    writeUnresolved ||
    !!powerState ||
    manualReloadId !== null;
  function handleEdit(customer: Summary) {
    if (
      read.isDenied() ||
      editUnavailable ||
      manualReloadLock.current ||
      shareReserved()
    )
      return;
    setOverlay(customer);
  }
  const clearFilters = () => {
    setDraft("");
    change({ q: undefined, status: undefined, phone: undefined, page: 1 });
  };
  return (
    <div className={styles.listPage}>
      <ListCommandDeck
        title="QUẢN LÝ KHÁCH HÀNG"
        titleId="customer-heading"
        icon={<Users size={18} />}
        ariaLabel="Command deck khách hàng"
        actions={
          <>
            <span className={styles.srOnly} role="status">
              {sharePending && "Đang chuẩn bị dữ liệu chia sẻ."}
            </span>
            {sharePending && (
              <SharePreparationStatus onCancel={sharing.cancel} />
            )}
            <span id="customer-share-description" className={styles.srOnly}>
              Chọn khách hàng để cấu hình chia sẻ.
            </span>
            <span id="customer-export-description" className={styles.srOnly}>
              Xuất danh sách khách hàng ra Excel chưa khả dụng.
            </span>
            <Button
              variant="secondary"
              data-customer-share
              aria-busy={toolbarPreparing}
              disabled={!selectionEnabled || !selectedIds.length}
              aria-describedby={
                selectedIds.length ? undefined : "customer-share-description"
              }
              onClick={(event) => openSharing(selectedIds, event.currentTarget)}
            >
              <ShareActionIcon preparing={toolbarPreparing} size={16} />
              {selectedIds.length
                ? `Chia sẻ (${selectedIds.length})`
                : "Chia sẻ theo dõi"}
            </Button>
            <Button
              variant="secondary"
              disabled
              aria-label="Xuất Excel (chưa khả dụng)"
              aria-describedby="customer-export-description"
              title="Xuất danh sách khách hàng ra Excel chưa khả dụng"
            >
              <FileSpreadsheet size={16} aria-hidden="true" />
              <span className={styles.unavailableActionLabel}>Xuất Excel</span>
            </Button>
            <Button
              variant="emphasis"
              onClick={() => {
                if (!shareReserved() && !overlay) setOverlay("create");
              }}
              disabled={editUnavailable || Boolean(sharePending || share)}
              aria-label="Thêm khách hàng"
            >
              <Plus size={16} aria-hidden="true" />
              <span>THÊM KHÁCH HÀNG</span>
            </Button>
          </>
        }
        tabs={
          <CustomerStatsBar
            stats={stats}
            stale={Boolean(
              stats &&
                (powerState?.phase === "revalidating" ||
                  powerState?.phase === "blocked" ||
                  (read.error && compatible)),
            )}
            loading={!stats && read.loading && compatible}
            error={Boolean(read.error && compatible)}
            status={query.status}
            onChange={(status) => change({ status, page: 1 })}
          />
        }
        toolbar={
          <CustomerFilters
            query={query}
            draft={draft}
            onSearch={searchChange}
            onClear={() => {
              setDraft("");
              change({ q: undefined, page: 1 });
            }}
            onClearFilters={clearFilters}
            onReload={handleReload}
            reloading={manualReloadId !== null}
            filteredTotal={
              compatible ? read.data?.pagination?.total : undefined
            }
            statsTotal={stats?.total}
          />
        }
      />
      {writeUnresolved && (
        <div role="status" className={styles.notice}>
          <p>
            Kết quả lưu chưa xác định. Hãy đối chiếu dữ liệu, không gửi lại thao
            tác cũ.
          </p>
          <div className={styles.actions}>
            <Button
              variant="secondary"
              disabled={read.loading}
              onClick={read.refresh}
            >
              Đối chiếu lại dữ liệu
            </Button>
            {canAcknowledgeWrite && !overlay && (
              <Button
                variant="secondary"
                disabled={recoveryPending}
                onClick={() => void acknowledgeWrite()}
              >
                Đã kiểm tra xong
              </Button>
            )}
          </div>
          {recoveryError && <p role="alert">{recoveryError}</p>}
        </div>
      )}
      {powerState?.phase === "blocked" && (
        <p className={styles.notice}>
          Thao tác đã kết thúc nhưng dữ liệu chưa đối chiếu được. Các nút trạng
          thái tạm khóa.
          <Button variant="secondary" onClick={handleReload}>
            Đối chiếu lại dữ liệu
          </Button>
        </p>
      )}
      {invalid ? (
        <section
          className={styles.dataCard}
          id="customer-results"
          role="tabpanel"
          aria-labelledby={`customer-tab-${query.status ?? "all"}`}
        >
          <div role="alert">
            <div className={styles.invalidPanel}>
              <h2>Bộ lọc URL không hợp lệ</h2>
              <p>Không gửi truy vấn mở rộng. Hãy đặt lại bộ lọc để tiếp tục.</p>
              <Button
                variant="secondary"
                onClick={() => {
                  cancel();
                  read.invalidate();
                  window.history.replaceState(null, "", "/customers");
                  manualReloadLock.current = false;
                  setManualReloadId(null);
                  notifyLocationSearchChanged();
                }}
              >
                Đặt lại bộ lọc
              </Button>
            </div>
          </div>
        </section>
      ) : (
        <section
          className={styles.dataCard}
          id="customer-results"
          data-read-settled-id={read.settledId}
          data-read-outcome={read.outcome}
          role="tabpanel"
          aria-labelledby={`customer-tab-${query.status ?? "all"}`}
        >
          <CustomerTable
            rows={rows ?? []}
            selection={selectionIds}
            onSelectionChange={changeSelection}
            selectionEnabled={selectionEnabled}
            onShare={(customer, trigger) => openSharing([customer.id], trigger)}
            preparingShareId={preparingRowId}
            loading={read.loading}
            manualRefreshing={manualReloadId !== null}
            pendingFilter={!compatible && !read.loading}
            error={
              read.error ??
              (read.denied
                ? {
                    message:
                      "Dữ liệu đã được khóa. Đang xác minh quyền truy cập.",
                  }
                : undefined)
            }
            filtered={!!(query.q || query.status || query.phone)}
            onEdit={handleEdit}
            onView={(id) => router.push(`/customers/${encodeURIComponent(id)}`)}
            editUnavailable={editUnavailable || Boolean(sharePending || share)}
            onToggleStatus={handleToggleStatus}
            togglingId={
              powerState && powerState.phase !== "blocked"
                ? powerState.id
                : null
            }
            powerUnavailable={
              !compatible ||
              !!powerState ||
              !!read.error ||
              read.loading ||
              writeUnresolved
            }
            onClear={clearFilters}
            onRetry={handleReload}
          />
          <CustomerPagination
            pagination={compatible ? read.data?.pagination : undefined}
            stats={stats}
            query={query}
            rowCount={rows?.length ?? 0}
            selected={selectedIds.length}
            selectedHere={read.outcome === "success" ? selectedHere : undefined}
            onClearSelection={() =>
              setSelection({
                scope: selectionScope,
                ids: emptyCustomerSelection,
              })
            }
            onQuery={(p) => change(p)}
            loading={read.loading}
          />
        </section>
      )}
      {share && !read.denied && (
        <BulkShipmentShareDialog
          entry={share.opening.entry}
          initialSource={share.source}
          originatingTrigger={share.opening.trigger}
          refreshSource={sharingReads.readSource}
          loadPreview={sharingReads.loadPreview}
          searchGroups={sharingReads.searchGroups}
          returnFocus={() => document.getElementById("customer-heading")}
          onClose={sharing.close}
        />
      )}
      {overlay && !read.denied && (
        <CustomerDrawer
          customer={overlay === "create" ? undefined : overlay}
          reconciling={read.loading || !!read.error}
          onClose={() => setOverlay(null)}
          refresh={read.refresh}
          settlement={read}
          writeBlocked={writeUnresolved}
          onUnresolved={() => {
            setRecoveryError("");
            setWriteUnresolvedScope({
              key,
              settledId: read.settledId,
              customerId:
                overlay !== "create" && overlay ? overlay.id : undefined,
            });
          }}
          onResolved={() => setWriteUnresolvedScope(null)}
          onDenied={() => {
            read.deny();
            setStatistics(undefined);
            setOverlay(null);
          }}
          onSaved={() => {
            setOverlay(null);
          }}
        />
      )}
    </div>
  );
}
