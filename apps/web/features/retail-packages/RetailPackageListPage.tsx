"use client";
import { shouldShowListSkeleton } from "../../components/list/list-loading.ts";
import { ListCommandDeck } from "../../components/list/ListCommandDeck.tsx";
import { RefreshButton } from "../../components/list/RefreshButton.tsx";
import { getCurrentSessionEpoch } from "../../lib/api/workspace-auth.ts";
import { ListToolbar } from "../../components/list/ListToolbar.tsx";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Package,
  Search,
  Link2,
  FileSpreadsheet,
  Layers,
  Truck,
  Building2,
  Plane,
  Warehouse,
  CheckCircle2,
  AlertTriangle,
  Link2Off,
} from "lucide-react";
import {
  Button,
  EmptyState,
  SearchInput,
  TabBar,
  TabCountBadge,
  type TabBarItem,
  type CssTokenReference,
} from "@nexora/ui";
import type { OnChangeFn, RowSelectionState } from "@tanstack/react-table";
import { emptyRetailRowSelection } from "./retail-table-model.ts";
import type { ColumnVisibility, RetailRow, RetailTabKey } from "./types.ts";
import {
  STATUS_TABS,
  DEFAULT_COLUMN_VISIBILITY,
  visibleColumns,
} from "./columns.ts";
import { shipmentApi, type ShipmentApi } from "./api.ts";
import { isUuid } from "@nexora/shared/validation";
import { BulkShipmentShareDialog } from "../shipment-sharing/BulkShipmentShareDialog.tsx";
import { createCustomerShareReads } from "../shipment-sharing/read-customer-share-source.ts";
import { readRetailShareSource } from "../shipment-sharing/read-retail-share-source.ts";
import { useSharePreparation } from "../shipment-sharing/useSharePreparation.ts";
import {
  ShareActionIcon,
  SharePreparationStatus,
} from "../shipment-sharing/ShareActionIcon.tsx";
import type {
  ShareEntry,
  ShareSource,
} from "../shipment-sharing/share-draft.ts";
import { useShipmentList } from "./useShipmentRead.ts";
import { toRetailRow } from "./row.ts";
import { detectContradictions } from "./filter-contradictions.ts";
import { retailListState } from "./list-state.ts";
import { shipmentListQuery, tabToStage } from "./presentation.ts";
import { RETAIL_SEARCH_LENGTH, tryRetailQueryString } from "./query.ts";
import { RetailFilterPopover } from "./RetailFilterPopover.tsx";
import {
  RetailAppliedFilters,
  RetailLinkageConfirmation,
} from "./RetailAppliedFilters.tsx";
import { useRetailFilters } from "./useRetailFilters.ts";
import { RetailSavedFilters } from "./RetailSavedFilters.tsx";
import type { RetailQuery } from "./types.ts";
import { useRetailQuery } from "./useRetailQuery.ts";
import { RetailColumnPicker } from "./RetailColumnPicker.tsx";
import type { CustomerMenuAnchor } from "./CustomerCell.tsx";
import { CustomerActionsMenu } from "./CustomerActionsMenu.tsx";
import { RetailPackageTable } from "./RetailPackageTable.tsx";
import { RetailPagination } from "./RetailPagination.tsx";
import { PackageDetailDrawer } from "./PackageDetailDrawer.tsx";
import { CustomerAssignmentModal } from "./CustomerAssignmentModal.tsx";
import { useShipmentCustomerAssignment } from "./useShipmentCustomerAssignment.ts";
import {
  hasValidAssignmentProjection,
  sameAssignmentUuid,
} from "./shipment-assignment-policy.ts";
import { CustomerPicker } from "../customers/CustomerPicker.tsx";
import styles from "./retail-packages.module.css";
export interface RetailPackageListPageProps {
  api?: ShipmentApi;
  initialSearch?: string;
  /** The isolated reference fixture can supply additional sharing capabilities. */
  prepareShareSource?: (
    ids: readonly string[],
    signal: AbortSignal,
  ) => Promise<ShareSource>;
  renderShareSession?: (selection: {
    entry: ShareEntry;
    source: ShareSource;
    trigger: HTMLButtonElement;
    onClose: () => void;
    onAssignmentsSettled: () => void;
  }) => React.ReactNode;
}

const TAB_ICONS: Record<RetailTabKey, React.ReactNode> = {
  all: <Layers size={16} />,
  to_origin: <Truck size={16} />,
  at_origin: <Building2 size={16} />,
  in_transit: <Plane size={16} />,
  at_dest: <Warehouse size={16} />,
  delivered: <CheckCircle2 size={16} />,
  disputed: <AlertTriangle size={16} />,
};

const TAB_ACTIVE_ICON_COLORS: Record<RetailTabKey, CssTokenReference> = {
  all: "var(--color-retail-tab-all-icon)",
  to_origin: "var(--color-retail-tab-to-origin-icon)",
  at_origin: "var(--color-retail-tab-at-origin-icon)",
  in_transit: "var(--color-retail-tab-in-transit-icon)",
  at_dest: "var(--color-retail-tab-at-dest-icon)",
  delivered: "var(--color-retail-tab-delivered-icon)",
  disputed: "var(--color-retail-tab-disputed-icon)",
};

const RETAIL_TAB_ITEMS: readonly TabBarItem<RetailTabKey>[] = STATUS_TABS.map(
  (t) => ({
    id: t.key,
    title: t.label,
    icon: TAB_ICONS[t.key],
    activeIconColor: TAB_ACTIVE_ICON_COLORS[t.key],
    disabled: t.key === "disputed",
    tooltip: t.key === "disputed" ? "Chưa hỗ trợ" : undefined,
  }),
);

export function RetailPackageListPage({
  api = shipmentApi,
  initialSearch = "",
  renderShareSession,
  prepareShareSource,
}: RetailPackageListPageProps) {
  const { query, invalid, change, navigationError, getLiveQuery } =
    useRetailQuery(initialSearch);
  const read = useShipmentList(query, api, !invalid);
  const data = read.data;
  const unavailable = !data;
  const stats = read.stats;
  const badgeStats = read.badgeStats;
  const [visibility, setVisibility] = useState<ColumnVisibility>(
      DEFAULT_COLUMN_VISIBILITY,
    ),
    [detail, setDetail] = useState<string | null>(null),
    [detailRevision, setDetailRevision] = useState(0);

  const assignment = useShipmentCustomerAssignment({ api });
  const requiredReadRevision = useRef(0);
  const selectionAdmissionRef = useRef<object | null>(null);
  const overlayReservationRef = useRef<"assignment" | "detail" | null>(null);
  const committedAdmissionRef = useRef<{
    workspaceEpoch: number;
    queryCanonical: string | null;
    readKey: string;
    revision: number;
    api: ShipmentApi;
    rows: readonly RetailRow[];
    allowed: boolean;
  } | null>(null);
  const returnFocusRef = useRef<{
    mode: "trigger" | "heading";
    element: HTMLButtonElement | null;
    epoch: number;
  } | null>(null);
  const lastEpochRef = useRef(0);
  const listAccessRef = useRef<{
    workspaceEpoch: number;
    api: ShipmentApi;
    denied: boolean;
  } | null>(null);

  const [searchDraft, setSearchDraft] = useState(query.search);
  const latestSearchDraft = useRef(query.search);
  const refresh = read.refresh;
  const handleRefresh = useCallback(() => {
    committedAdmissionRef.current = null;
    selectionAdmissionRef.current = null;
    const revision = refresh();
    requiredReadRevision.current = revision;
    setDetailRevision((c) => c + 1);
    return revision;
  }, [refresh]);

  const currentEpoch = getCurrentSessionEpoch();
  const identity = JSON.stringify([currentEpoch, query]);
  const customerMenuId = useId();
  const bulkUnavailableId = useId();
  const [menu, setMenu] = useState<
    (CustomerMenuAnchor & { identity: string }) | null
  >(null);
  const closeCustomerMenu = useCallback(() => setMenu(null), []);
  const openCustomerMenu = (anchor: CustomerMenuAnchor) =>
    setMenu((current) =>
      current?.trigger === anchor.trigger ? null : { ...anchor, identity },
    );
  const [manualIntent, setManualIntent] = useState<{
    identity: string;
    api: ShipmentApi;
    revision: number;
  } | null>(null);
  const [selection, setSelection] = useState<{
    scope: string | null;
    api: ShipmentApi;
    ids: RowSelectionState;
  }>({ scope: null, api, ids: emptyRetailRowSelection });
  const clearSelection = useCallback(() => {
    setSelection((current) => ({ ...current, ids: emptyRetailRowSelection }));
  }, []);
  const manualLock = useRef(false);
  const manualRefreshing =
    manualIntent !== null &&
    manualIntent.identity === identity &&
    manualIntent.api === api &&
    manualIntent.revision === read.revision &&
    !invalid &&
    read.status !== "idle";
  const needsCorrection =
    !invalid &&
    read.status === "ready" &&
    data !== undefined &&
    searchDraft === query.search &&
    data.pagination.page === query.page &&
    data.pagination.pageSize === query.pageSize &&
    query.page > Math.max(1, data.pagination.totalPages);
  const handleManualRefresh = useCallback(() => {
    if (manualLock.current || invalid || read.loading || read.status === "idle")
      return;
    manualLock.current = true;
    clearSelection();
    const revision = handleRefresh();
    setManualIntent({ identity, api, revision });
  }, [
    invalid,
    read.loading,
    read.status,
    handleRefresh,
    identity,
    api,
    clearSelection,
  ]);
  useEffect(() => {
    if (!manualIntent) return;
    if (
      !manualRefreshing ||
      read.status === "error" ||
      (read.status === "ready" && !needsCorrection)
    ) {
      manualLock.current = false;
      setManualIntent(null);
    }
  }, [manualIntent, manualRefreshing, read.status, needsCorrection]);
  useEffect(
    () => () => {
      manualLock.current = false;
    },
    [],
  );
  // Keep the same manual cycle across the existing corrected-page read.
  useEffect(() => {
    if (!needsCorrection || !data) return;
    const page = Math.max(1, data.pagination.totalPages);
    if (manualRefreshing)
      setManualIntent((current) =>
        current
          ? {
              ...current,
              identity: JSON.stringify([
                getCurrentSessionEpoch(),
                { ...query, page },
              ]),
            }
          : null,
      );
    change({ page }, { replace: true });
  }, [needsCorrection, data, query, change, manualRefreshing]);

  const isSearchSessionActive = useRef(false);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sync searchDraft when query.search changes externally (popstate, direct URL changes)
  useLayoutEffect(() => {
    latestSearchDraft.current = query.search;
    setSearchDraft(query.search);
  }, [query.search, currentEpoch]);

  // Cancel pending debounce on session change, popstate or unmount.
  const cancelPendingSearch = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    isSearchSessionActive.current = false;
  }, []);
  useLayoutEffect(
    () => cancelPendingSearch,
    [currentEpoch, cancelPendingSearch],
  );
  useEffect(() => {
    window.addEventListener("popstate", cancelPendingSearch);
    return () => window.removeEventListener("popstate", cancelPendingSearch);
  }, []);

  const commitSearch = useCallback(
    (nextSearch: string) => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      const clean = nextSearch.slice(0, RETAIL_SEARCH_LENGTH);
      if (clean === query.search) {
        return;
      }
      const shouldReplace = isSearchSessionActive.current;
      change({ search: clean, page: 1 }, { replace: shouldReplace });
      isSearchSessionActive.current = true;
    },
    [query.search, change],
  );

  const handleSearchChange = (value: string) => {
    const val = value.slice(0, RETAIL_SEARCH_LENGTH);
    latestSearchDraft.current = val;
    setSearchDraft(val);
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (val === "") {
      commitSearch("");
      isSearchSessionActive.current = false;
      return;
    }
    debounceTimerRef.current = setTimeout(() => {
      if (currentEpoch !== getCurrentSessionEpoch()) return;
      const shouldReplace = isSearchSessionActive.current;
      change({ search: val, page: 1 }, { replace: shouldReplace });
      isSearchSessionActive.current = true;
    }, 300);
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      commitSearch(searchDraft);
      isSearchSessionActive.current = false;
    }
  };

  const handleSearchBlur = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    commitSearch(searchDraft);
    isSearchSessionActive.current = false;
  };
  function applyRetailFilters(next: RetailQuery) {
    if (!change(next)) return false;
    cancelPendingSearch();
    latestSearchDraft.current = next.search;
    setSearchDraft(next.search);
    return true;
  }
  const filterTriggerIcon = useRef<SVGSVGElement>(null);
  const filters = useRetailFilters(
    query,
    () => getLiveQuery().query,
    applyRetailFilters,
  );
  const rows = useMemo(
    () =>
      data?.shipments.map((shipment) => toRetailRow(shipment, "integer")) ?? [],
    [data],
  );
  const rawListAccessDenied = Boolean(read.denied || read.error?.denied);
  const canonicalQuery = useMemo(
    () => (tryRetailQueryString(query) === null ? null : JSON.stringify(query)),
    [query],
  );
  const hasAuthorizedReadyRead =
    !invalid &&
    canonicalQuery !== null &&
    read.status === "ready" &&
    read.api === api &&
    read.key === JSON.stringify([currentEpoch, shipmentListQuery(query)]) &&
    !read.error &&
    !rawListAccessDenied &&
    data !== undefined &&
    data.pagination.page === query.page &&
    data.pagination.pageSize === query.pageSize &&
    query.page <= Math.max(1, data.pagination.totalPages) &&
    read.revision >= requiredReadRevision.current;
  const priorAccess = listAccessRef.current;
  const listAccessDenied =
    rawListAccessDenied ||
    (priorAccess?.workspaceEpoch === currentEpoch &&
      priorAccess.api === api &&
      priorAccess.denied &&
      !hasAuthorizedReadyRead);

  useLayoutEffect(() => {
    listAccessRef.current = {
      workspaceEpoch: currentEpoch,
      api,
      denied: listAccessDenied,
    };
  }, [currentEpoch, api, listAccessDenied]);

  // Server page and size belong to read identity, not to selection scope.
  const selectionScope =
    invalid || listAccessDenied
      ? null
      : JSON.stringify([
          currentEpoch,
          query.status,
          query.search,
          query.quickFilter,
          query.filters,
          query.customerId,
          query.shipmentQ,
        ]);
  const sameSelectionScope =
    selection.scope === selectionScope && selection.api === api;
  if (!sameSelectionScope) {
    setSelection({ scope: selectionScope, api, ids: emptyRetailRowSelection });
  }
  const selectionVisible =
    sameSelectionScope &&
    selectionScope !== null &&
    !navigationError &&
    searchDraft === query.search;
  const rowSelection = selectionVisible
    ? selection.ids
    : emptyRetailRowSelection;
  const selectionEnabled =
    selectionVisible && hasAuthorizedReadyRead && !manualRefreshing;
  const totalSelectedCount = Object.values(rowSelection).filter(Boolean).length;
  const currentPageSelectedCount = selectionEnabled
    ? new Set(
        rows
          .filter((row) => rowSelection[row.id] === true)
          .map((row) => row.id),
      ).size
    : undefined;
  const selectionAdmission = useMemo(
    () =>
      selectionEnabled ? { key: read.key, revision: read.revision } : null,
    [selectionEnabled, read.key, read.revision],
  );
  useLayoutEffect(() => {
    selectionAdmissionRef.current = selectionAdmission;
    return () => {
      selectionAdmissionRef.current = null;
    };
  }, [selectionAdmission]);
  const changeSelection: OnChangeFn<RowSelectionState> = (updater) => {
    if (
      !selectionAdmission ||
      shareReserved() ||
      latestSearchDraft.current !== query.search ||
      selectionAdmissionRef.current !== selectionAdmission ||
      selectionAdmission.revision < requiredReadRevision.current ||
      currentEpoch !== getCurrentSessionEpoch()
    ) {
      return;
    }
    setSelection((current) => {
      if (current.scope !== selectionScope || current.api !== api)
        return current;
      const ids =
        typeof updater === "function" ? updater(current.ids) : updater;
      return { ...current, ids };
    });
  };

  const canRequestAssignment = useCallback(() => {
    const access = listAccessRef.current;
    return (
      getCurrentSessionEpoch() === currentEpoch &&
      access?.workspaceEpoch === currentEpoch &&
      access.api === api &&
      !access.denied
    );
  }, [currentEpoch, api]);

  const selectedShareIds = [
    ...new Set(
      Object.entries(rowSelection)
        .filter(([id, selected]) => selected && isUuid(id))
        .map(([id]) => id.toLowerCase()),
    ),
  ];
  const sharingReads = useMemo(() => createCustomerShareReads(api), [api]);
  const loadRetailShare = useCallback(
    (ids: readonly string[], signal: AbortSignal) =>
      readRetailShareSource(
        ids,
        api,
        signal,
        sharingReads.readSource,
        sharingReads.schedule,
      ),
    [api, sharingReads],
  );
  const readShare = prepareShareSource ?? loadRetailShare;
  const shareScope = useMemo(
    () => (listAccessDenied ? null : { api, epoch: currentEpoch }),
    [api, currentEpoch, listAccessDenied],
  );
  const shareAdmission = useMemo(
    () =>
      selectionAdmission &&
      !filters.overlayOpen &&
      !assignment.isOpen &&
      !assignment.completion &&
      !detail
        ? { selectionAdmission, selection, readShare, shareScope }
        : null,
    [
      assignment.isOpen,
      assignment.completion,
      detail,
      filters.overlayOpen,
      readShare,
      selection,
      selectionAdmission,
      shareScope,
    ],
  );
  function canCompleteShare() {
    if (
      !selectionAdmission ||
      filters.overlayOpen ||
      selectionAdmissionRef.current !== selectionAdmission ||
      latestSearchDraft.current !== query.search ||
      selectionAdmission.revision < requiredReadRevision.current ||
      !canRequestAssignment() ||
      manualLock.current ||
      overlayReservationRef.current !== null
    )
      return false;
    try {
      const live = getLiveQuery();
      return !live.invalid && JSON.stringify(live.query) === canonicalQuery;
    } catch {
      return false;
    }
  }

  const sharing = useSharePreparation({
    admission: shareAdmission,
    scope: shareScope,
    readSource: readShare,
    canComplete: canCompleteShare,
    onPrepared: (source, epoch) =>
      assignment.observeSharingLinkage(epoch, source.selected),
  });
  const {
    pending: sharePending,
    session: shareSession,
    isReserved: shareReserved,
  } = sharing;
  const canAcceptShare =
    selectedShareIds.length > 0 &&
    shareAdmission !== null &&
    sharePending === null &&
    shareSession === null;

  function openShareSession(trigger: HTMLButtonElement) {
    if (!canAcceptShare || shareReserved() || !canCompleteShare()) return;
    committedAdmissionRef.current = null;
    closeCustomerMenu();
    sharing.start(
      { mode: "shipments", shipmentIds: selectedShareIds },
      trigger,
    );
  }

  const canAcceptNewAssignment =
    !navigationError &&
    !filters.overlayOpen &&
    hasAuthorizedReadyRead &&
    !listAccessDenied &&
    searchDraft === query.search &&
    visibility.customer !== false &&
    !assignment.isOpen &&
    detail === null &&
    sharePending === null &&
    shareSession === null &&
    !assignment.blocked &&
    assignment.completion === null;

  const renderAdmission = useMemo(
    () => ({
      workspaceEpoch: currentEpoch,
      queryCanonical: canonicalQuery,
      readKey: read.key,
      revision: read.revision,
      api,
      rows,
      allowed: canAcceptNewAssignment,
    }),
    [
      currentEpoch,
      canonicalQuery,
      read.key,
      read.revision,
      api,
      rows,
      canAcceptNewAssignment,
    ],
  );

  useLayoutEffect(() => {
    const liveEpoch = getCurrentSessionEpoch();
    if (lastEpochRef.current !== liveEpoch) {
      lastEpochRef.current = liveEpoch;
      overlayReservationRef.current = null;
      returnFocusRef.current = null;
    } else if (assignment.isOpen || detail !== null) {
      overlayReservationRef.current = null;
    }
    committedAdmissionRef.current = renderAdmission.allowed
      ? renderAdmission
      : null;
  }, [renderAdmission, assignment.isOpen, detail]);

  let assignmentDisabledReason: string | undefined;
  if (!canAcceptNewAssignment) {
    if (
      assignment.accessBlock === "authentication-required" ||
      listAccessDenied
    ) {
      assignmentDisabledReason =
        "Cần xác thực lại hoặc kiểm tra quyền truy cập trước khi thay đổi khách hàng.";
    } else if (assignment.accessBlock === "write-forbidden") {
      assignmentDisabledReason = "Không có quyền thay đổi khách hàng liên kết.";
    } else if (
      assignment.completion !== null ||
      read.loading ||
      manualRefreshing ||
      searchDraft !== query.search
    ) {
      assignmentDisabledReason = "Đang đồng bộ dữ liệu danh sách kiện hàng.";
    } else if (detail !== null || assignment.isOpen) {
      assignmentDisabledReason =
        "Vui lòng đóng cửa sổ đang mở trước khi thay đổi khách hàng.";
    } else {
      assignmentDisabledReason =
        "Chưa thể thực hiện gắn hoặc thay đổi khách hàng ở trạng thái hiện tại.";
    }
  }

  const openSession = assignment.openSession;
  const handleAssignCustomer = useCallback(
    (clickedRow: RetailRow, trigger: HTMLButtonElement) => {
      if (
        !renderAdmission.allowed ||
        latestSearchDraft.current !== query.search
      )
        return;
      if (getCurrentSessionEpoch() !== renderAdmission.workspaceEpoch) return;
      if (committedAdmissionRef.current !== renderAdmission) return;
      if (typeof window !== "undefined") {
        try {
          const live = getLiveQuery();
          if (
            live.invalid ||
            JSON.stringify(live.query) !== renderAdmission.queryCanonical
          )
            return;
        } catch {
          return;
        }
      }
      if (renderAdmission.revision < requiredReadRevision.current) return;
      if (
        overlayReservationRef.current !== null ||
        shareReserved() ||
        assignment.isOpen ||
        detail
      )
        return;
      if (
        !trigger.isConnected ||
        trigger.disabled ||
        !trigger.getClientRects().length ||
        trigger.closest("[inert], [aria-hidden='true']") ||
        (typeof document !== "undefined" &&
          Boolean(document.querySelector("dialog[open]")))
      ) {
        return;
      }
      const currentRow = renderAdmission.rows.find((candidate) =>
        sameAssignmentUuid(candidate.id, clickedRow.id),
      );
      if (!currentRow || !hasValidAssignmentProjection(currentRow)) return;
      const sameLinkage =
        (clickedRow.customerId === null && currentRow.customerId === null) ||
        sameAssignmentUuid(clickedRow.customerId, currentRow.customerId);
      if (!sameLinkage) return;
      committedAdmissionRef.current = null;
      overlayReservationRef.current = "assignment";
      const opened = openSession(currentRow);
      if (!opened) {
        overlayReservationRef.current = null;
        return;
      }
      returnFocusRef.current = {
        mode: "trigger",
        element: trigger,
        epoch: renderAdmission.workspaceEpoch,
      };
      closeCustomerMenu();
    },
    [
      renderAdmission,
      getLiveQuery,
      query.search,
      assignment.isOpen,
      detail,
      openSession,
      closeCustomerMenu,
      shareReserved,
    ],
  );

  const handleOpenDetail = useCallback(
    (row: RetailRow) => {
      if (
        assignment.isOpen ||
        shareReserved() ||
        overlayReservationRef.current !== null
      ) {
        return;
      }
      committedAdmissionRef.current = null;
      overlayReservationRef.current = "detail";
      setDetail(row.id);
    },
    [assignment.isOpen, shareReserved],
  );

  const closeAssignment = assignment.closeSession;
  const handleCloseAssignment = useCallback(() => {
    closeAssignment();
  }, [closeAssignment]);

  const resolveAssignmentReturnFocus = useCallback(() => {
    const target = returnFocusRef.current;
    const liveEpoch = getCurrentSessionEpoch();
    if (!target || target.epoch !== liveEpoch) return null;
    if (target.mode === "heading") return undefined;
    return target.element ?? undefined;
  }, []);

  const receipt = assignment.completion;
  const acknowledgeCompletion = assignment.acknowledgeCompletion;
  const isAssignmentOpen = assignment.isOpen;
  const activeAssignmentModalSessionId = assignment.modalSessionId;
  const activeAssignmentShipmentId = assignment.shipment?.id;
  useEffect(() => {
    if (!receipt) return;
    if (receipt.workspaceEpoch !== getCurrentSessionEpoch()) return;
    committedAdmissionRef.current = null;
    const accepted = acknowledgeCompletion({
      workspaceEpoch: receipt.workspaceEpoch,
      operationId: receipt.operationId,
    });
    if (!accepted) return;
    handleRefresh();
    if (
      (receipt.writeOutcome === "confirmed" ||
        (receipt.writeOutcome === "unknown" &&
          receipt.observation === "target-observed")) &&
      activeAssignmentShipmentId === receipt.shipmentId &&
      isAssignmentOpen &&
      activeAssignmentModalSessionId === receipt.presentationSessionId &&
      receipt.workspaceEpoch === getCurrentSessionEpoch()
    ) {
      returnFocusRef.current = {
        mode: "heading",
        element: null,
        epoch: receipt.workspaceEpoch,
      };
      closeAssignment();
    }
  }, [
    receipt,
    acknowledgeCompletion,
    closeAssignment,
    handleRefresh,
    isAssignmentOpen,
    activeAssignmentModalSessionId,
    activeAssignmentShipmentId,
  ]);

  let assignmentRecoveryAction:
    | { readonly label: string; readonly onClick: () => void }
    | undefined;
  if (!listAccessDenied) {
    if (assignment.canRetryReconciliation) {
      assignmentRecoveryAction = {
        label: "Tải lại dữ liệu",
        onClick: () => {
          if (canRequestAssignment()) assignment.retryReconciliation();
        },
      };
    }
  }
  const modalShipment = listAccessDenied ? null : assignment.shipment;
  const modalSelectedCustomer = listAccessDenied
    ? null
    : assignment.selectedCustomer;
  const modalErrorMessage = listAccessDenied
    ? "Chưa thể xác minh quyền truy cập. Vui lòng kiểm tra quyền hoặc xác thực lại."
    : assignment.errorMessage;
  const menuCustomer =
    menu && rows.find((row) => row.id === menu.shipmentId)?.customer;
  const skeleton = shouldShowListSkeleton({
    loading: read.loading,
    manualRefreshing,
    hasRows: rows.length > 0,
  });
  const activeMenu =
    menu &&
    menu.identity === identity &&
    !invalid &&
    !read.error &&
    visibility.customer !== false &&
    !skeleton &&
    menuCustomer?.id === menu.customer.id &&
    menuCustomer.name === menu.customer.name &&
    menuCustomer.code === menu.customer.code &&
    menuCustomer.status === menu.customer.status
      ? menu
      : null;
  useLayoutEffect(() => {
    if (
      menu &&
      (!activeMenu ||
        !menu.trigger.isConnected ||
        !menu.trigger.getClientRects().length)
    ) {
      closeCustomerMenu();
    }
  });
  const page = data?.pagination.page ?? query.page;
  const counts = Object.fromEntries(
    STATUS_TABS.map((tab) => {
      if (!badgeStats || tab.key === "disputed") return [tab.key, undefined];
      if (tab.key === "all") return [tab.key, badgeStats.total];
      const stage = tabToStage(tab.key);
      return [tab.key, stage ? badgeStats.byStage[stage] : undefined];
    }),
  ) as Record<RetailTabKey, number | undefined>;
  const warnings = detectContradictions(query.filters, new Date());
  const empty = retailListState({
    hasContradictions: warnings.length > 0,
    query,
    invalid,
    status: read.status,
    data,
    error: read.error?.message,
  });
  let emptyAction;
  if (empty.action === "clearSearch")
    emptyAction = (
      <Button variant="secondary" onClick={() => handleSearchChange("")}>
        Xóa từ khóa tìm kiếm
      </Button>
    );
  else if (empty.action === "retry")
    emptyAction = (
      <Button variant="secondary" onClick={handleRefresh}>
        Thử lại
      </Button>
    );
  else if (empty.action === "reset")
    emptyAction = (
      <Button
        variant="secondary"
        onClick={invalid ? () => change({}, true) : filters.reset}
      >
        Đặt lại bộ lọc
      </Button>
    );
  const emptyPresentation = (
    <EmptyState
      icon={
        empty.kind === "error" || empty.kind === "invalid" ? (
          <AlertTriangle size={22} />
        ) : (
          <Search size={22} />
        )
      }
      title={empty.title}
      description={empty.description}
      action={emptyAction}
    />
  );
  const shareLabel = selectedShareIds.length
    ? `Chia sẻ (${selectedShareIds.length})`
    : "Chia sẻ kiện hàng";
  const bulkCustomerLabel = totalSelectedCount
    ? `Cập nhật khách hàng hàng loạt (${totalSelectedCount})`
    : "Cập nhật khách hàng hàng loạt";
  return (
    <div
      className={styles.listPage}
      id="retail-packages-list-page"
      data-availability={unavailable ? "unavailable" : "available"}
      data-read-state={read.status}
    >
      <ListCommandDeck
        title="QUẢN LÝ KIỆN HÀNG TMĐT"
        titleId="retail-packages-heading"
        icon={<Package size={18} />}
        ariaLabel="Command deck kiện lẻ TMĐT"
        actions={
          <>
            <Button
              variant="secondary"
              disabled
              aria-label="Xuất Excel (chưa khả dụng)"
              title="Máy chủ chưa hỗ trợ xuất kiện lẻ."
            >
              <FileSpreadsheet size={16} />
              <span className={styles.exportLabel}>Xuất Excel</span>
            </Button>
            <Button
              variant="secondary"
              className={styles.sharePlaceholder}
              disabled={!canAcceptShare}
              data-retail-bulk-action="share"
              aria-busy={Boolean(sharePending)}
              aria-describedby={
                canAcceptShare || sharePending
                  ? undefined
                  : `${bulkUnavailableId}-share`
              }
              title={
                selectedShareIds.length === 0
                  ? "Chọn kiện hàng để cấu hình chia sẻ"
                  : undefined
              }
              onClick={(event) => openShareSession(event.currentTarget)}
            >
              <ShareActionIcon preparing={Boolean(sharePending)} />
              {shareLabel}
            </Button>
            <Button
              variant="emphasis"
              className={styles.bulkCustomerPlaceholder}
              disabled
              data-retail-bulk-action="customer"
              aria-describedby={bulkUnavailableId}
              title="Cập nhật khách hàng hàng loạt chưa khả dụng"
            >
              <Link2 aria-hidden="true" />
              <span>{bulkCustomerLabel}</span>
            </Button>
            <span className={styles.srOnly} role="status">
              {sharePending && "Đang chuẩn bị dữ liệu chia sẻ."}
            </span>
            {sharePending && (
              <SharePreparationStatus onCancel={sharing.cancel} />
            )}
            <span className={styles.srOnly} id={`${bulkUnavailableId}-share`}>
              {selectedShareIds.length === 0
                ? "Chọn kiện hàng để cấu hình chia sẻ."
                : "Danh sách kiện hàng chưa sẵn sàng."}
            </span>
            <span className={styles.srOnly} id={bulkUnavailableId}>
              Tính năng hàng loạt chưa khả dụng.
            </span>
          </>
        }
        tabs={
          <TabBar
            items={RETAIL_TAB_ITEMS}
            value={query.status}
            onValueChange={(status) => {
              change({
                status,
                page: 1,
                filters:
                  status === "all"
                    ? query.filters
                    : query.filters.filter(
                        ({ field }) => field !== "logisticsStage",
                      ),
              });
            }}
            renderTrailing={(item, { active }) => (
              <TabCountBadge
                reserveDigits={3}
                value={counts[item.id]}
                active={active}
                title={
                  item.id === "disputed"
                    ? "Chưa hỗ trợ"
                    : !badgeStats
                      ? "Chưa có dữ liệu"
                      : undefined
                }
                srText={
                  item.id === "disputed"
                    ? "Chưa hỗ trợ"
                    : !badgeStats
                      ? "chưa có dữ liệu"
                      : undefined
                }
              />
            )}
            idPrefix="retail-tab"
            panelId="retail-packages-results"
            ariaLabel="Trạng thái kiện hàng"
          />
        }
        toolbar={
          <ListToolbar
            className={styles.retailToolbar}
            start={
              <div className={styles.searchGroup}>
                <RetailFilterPopover
                  triggerIconRef={filterTriggerIcon}
                  intent={filters.editor}
                  labels={filters.labels}
                  onIntent={filters.setEditor}
                  count={
                    query.filters.length + Number(Boolean(query.quickFilter))
                  }
                  onSubmit={filters.commitCondition}
                  validate={filters.validateCondition}
                />
                <Button
                  variant={
                    query.quickFilter === "unlinked" ? "primary" : "secondary"
                  }
                  aria-pressed={query.quickFilter === "unlinked"}
                  onClick={filters.toggleUnlinked}
                >
                  <Link2Off size={15} aria-hidden="true" /> Chưa liên kết
                </Button>

                <SearchInput
                  wrapperClassName={styles.searchWrapper}
                  leadingIcon={<Search />}
                  type="search"
                  placeholder="Tìm mã vận đơn, sản phẩm, khách hàng…"
                  aria-label="Tìm kiếm kiện lẻ"
                  maxLength={RETAIL_SEARCH_LENGTH}
                  value={searchDraft}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  onBlur={handleSearchBlur}
                />
              </div>
            }
            end={
              <div className={styles.toolbarActions}>
                <RetailSavedFilters
                  key={currentEpoch}
                  configuration={filters.configuration}
                  active={filters.activeSaved}
                  dirty={filters.dirty}
                  onApply={filters.onApply}
                  onSaved={filters.onSaved}
                  onRemoved={filters.onRemoved}
                  intent={filters.saved}
                  setIntent={filters.setSaved}
                  onDisclosure={filters.setSavedOpen}
                />
                <RetailColumnPicker
                  visibility={visibility}
                  onChange={(next) => {
                    closeCustomerMenu();
                    setVisibility(next);
                  }}
                />

                <RefreshButton
                  className={styles.toolbarRefresh}
                  refreshing={manualRefreshing}
                  disabled={invalid || read.loading || read.status === "idle"}
                  onClick={handleManualRefresh}
                  ariaLabel="Làm mới dữ liệu"
                />
              </div>
            }
          />
        }
        filters={
          <RetailAppliedFilters
            query={query}
            controls={filters}
            warnings={warnings}
            focusFilter={() =>
              filterTriggerIcon.current?.closest("button")?.focus()
            }
            feedback={{
              count:
                read.status === "ready" ? data?.pagination.total : undefined,
              loading: read.loading,
              failed: read.status === "error",
            }}
          />
        }
      />
      <RetailLinkageConfirmation controls={filters} />
      {navigationError && <p role="alert">{navigationError}</p>}
      {(invalid || (read.error && rows.length === 0)) && (
        <p className={styles.srOnly} role="alert">
          {empty.description}
        </p>
      )}
      <section
        className={styles.dataCard}
        id="retail-packages-results"
        role="tabpanel"
        aria-labelledby={`retail-tab-${query.status}`}
      >
        {read.error && rows.length > 0 && (
          <p className={styles.availabilityNotice} role="alert">
            {read.error.message}{" "}
            {rows.length > 0 && "Đang hiển thị dữ liệu của lần tải trước. "}
            <Button variant="secondary" onClick={handleRefresh}>
              Thử lại
            </Button>
          </p>
        )}
        {!assignment.isOpen &&
          assignment.accessBlock === "authentication-required" && (
            <p
              className={styles.availabilityNotice}
              role="status"
              data-assignment-notice="auth"
            >
              Cần xác thực lại trước khi tiếp tục thay đổi khách hàng.
            </p>
          )}
        {!assignment.isOpen && assignment.accessBlock === "write-forbidden" && (
          <p
            className={styles.availabilityNotice}
            role="status"
            data-assignment-notice="forbidden"
          >
            {assignment.errorMessage ??
              "Bạn không có quyền thay đổi khách hàng liên kết."}
          </p>
        )}
        {query.status === "disputed" && (
          <span className={styles.srOnly} role="status">
            Khiếu nại: Chưa hỗ trợ.
          </span>
        )}
        <RetailPackageTable
          paginated={rows}
          rowSelection={rowSelection}
          onRowSelectionChange={changeSelection}
          selectionEnabled={selectionEnabled && !sharePending && !shareSession}
          visibleColumns={visibleColumns(visibility)}
          onDetail={handleOpenDetail}
          customerMenuId={customerMenuId}
          customerMenuAnchor={activeMenu}
          onOpenCustomerMenu={openCustomerMenu}
          assignmentDisabled={!canAcceptNewAssignment}
          assignmentDisabledReason={assignmentDisabledReason}
          pendingAssignmentIds={assignment.pendingShipmentIds}
          onAssignCustomer={handleAssignCustomer}
          unavailable={unavailable}
          notice={
            !!stats?.byStage.UNKNOWN && (
              <p className={styles.availabilityNotice}>
                <AlertTriangle size={14} aria-hidden="true" />{" "}
                {stats.byStage.UNKNOWN} kiện có trạng thái chưa xác định từ
                hãng.
              </p>
            )
          }
          loading={read.loading}
          manualRefreshing={manualRefreshing}
          failed={!!read.error}
          emptyState={emptyPresentation}
        />
        <RetailPagination
          page={page}
          pageSize={data?.pagination.pageSize ?? query.pageSize}
          total={data?.pagination.total ?? 0}
          unavailable={unavailable}
          onPage={(page) => change({ page })}
          onSize={(pageSize) => change({ pageSize, page: 1 })}
          selectedCount={totalSelectedCount}
          currentPageSelectedCount={currentPageSelectedCount}
          onClearSelection={clearSelection}
        />
      </section>
      {activeMenu && (
        <CustomerActionsMenu
          key={activeMenu.shipmentId}
          anchor={activeMenu}
          id={customerMenuId}
          onClose={closeCustomerMenu}
        />
      )}
      {assignment.isOpen && (
        <CustomerAssignmentModal
          shipment={modalShipment}
          selectedCustomer={modalSelectedCustomer}
          confirmation={listAccessDenied ? null : assignment.confirmation}
          onConfirmationChange={assignment.setConfirmation}
          busy={assignment.busy}
          blocked={assignment.blocked || listAccessDenied}
          submitAllowed={assignment.canSubmit && !listAccessDenied}
          errorMessage={modalErrorMessage}
          recoveryAction={assignmentRecoveryAction}
          returnFocusTarget={resolveAssignmentReturnFocus}
          picker={
            modalShipment !== null ? (
              <CustomerPicker
                value={modalSelectedCustomer}
                onChange={assignment.selectCustomer}
                sessionEpoch={assignment.modalSessionId}
                label={
                  modalShipment.customerId === null
                    ? "Khách hàng cần liên kết"
                    : "Khách hàng mới"
                }
                disabled={
                  assignment.busy || assignment.blocked || listAccessDenied
                }
                required
                autoFocus
              />
            ) : null
          }
          onClose={handleCloseAssignment}
          onSubmit={() => {
            if (canRequestAssignment()) return assignment.submit();
            return false;
          }}
        />
      )}
      {shareSession &&
        (renderShareSession ? (
          renderShareSession({
            entry: shareSession.opening.entry,
            source: shareSession.source,
            trigger: shareSession.opening.trigger,
            onClose: sharing.close,
            onAssignmentsSettled: handleRefresh,
          })
        ) : (
          <BulkShipmentShareDialog
            entry={shareSession.opening.entry}
            initialSource={shareSession.source}
            originatingTrigger={shareSession.opening.trigger}
            loadPreview={sharingReads.loadPreview}
            searchGroups={sharingReads.searchGroups}
            returnFocus={() =>
              document.getElementById("retail-packages-heading")
            }
            refreshSource={loadRetailShare}
            assignmentApi={api}
            assignmentGuard={assignment}
            onClose={sharing.close}
            onAssignmentsSettled={handleRefresh}
          />
        ))}
      {detail && (
        <PackageDetailDrawer
          key={`${detail}:${detailRevision}`}
          id={detail}
          api={api}
          onClose={() => setDetail(null)}
        />
      )}{" "}
    </div>
  );
}
