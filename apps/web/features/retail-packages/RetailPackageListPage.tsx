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
  Plus,
  FileSpreadsheet,
  X,
  Layers,
  Truck,
  Building2,
  Plane,
  Warehouse,
  CheckCircle2,
  AlertTriangle,
  Filter,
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
import type { ColumnVisibility, RetailTabKey } from "./types.ts";
import {
  STATUS_TABS,
  DEFAULT_COLUMN_VISIBILITY,
  visibleColumns,
} from "./columns.ts";
import { shipmentApi, type ShipmentApi } from "./api.ts";
import { useShipmentList } from "./useShipmentRead.ts";
import { toRetailRow } from "./row.ts";
import { retailListState } from "./list-state.ts";
import { tabToStage } from "./presentation.ts";
import { useRetailQuery } from "./useRetailQuery.ts";
import { RetailColumnPicker } from "./RetailColumnPicker.tsx";
import type { CustomerMenuAnchor } from "./CustomerCell.tsx";
import { CustomerActionsMenu } from "./CustomerActionsMenu.tsx";
import { RetailPackageTable } from "./RetailPackageTable.tsx";
import { RetailPagination } from "./RetailPagination.tsx";
import { PackageDetailDrawer } from "./PackageDetailDrawer.tsx";
import styles from "./retail-packages.module.css";
export interface RetailPackageListPageProps {
  api?: ShipmentApi;
  initialSearch?: string;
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
}: RetailPackageListPageProps) {
  const { query, invalid, change, navigationError } =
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

  const [searchDraft, setSearchDraft] = useState(query.search);
  const refresh = read.refresh;
  const handleRefresh = useCallback(() => {
    refresh();
    setDetailRevision((revision) => revision + 1);
  }, [refresh]);

  const identity = JSON.stringify([getCurrentSessionEpoch(), query]);
  const customerMenuId = useId();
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
    const revision = refresh();
    setManualIntent({ identity, api, revision });
    setDetailRevision((n) => n + 1);
  }, [invalid, read.loading, read.status, refresh, identity, api]);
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
  useEffect(() => {
    setSearchDraft(query.search);
  }, [query.search]);

  // Cancel pending debounce timer on popstate or unmount
  useEffect(() => {
    const handlePopState = () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      isSearchSessionActive.current = false;
    };
    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, []);

  const commitSearch = useCallback(
    (nextSearch: string) => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      const clean = nextSearch.slice(0, 200);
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
    const val = value.slice(0, 200);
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
  const rows = useMemo(
    () =>
      data?.shipments.map((shipment) => toRetailRow(shipment, "integer")) ?? [],
    [data],
  );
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
  const empty = retailListState({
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
      <Button variant="secondary" onClick={() => change({}, true)}>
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
              variant="emphasis"
              disabled
              aria-label="Tạo kiện lẻ mới"
              title="Chưa hỗ trợ"
            >
              <Plus size={16} />
              TẠO MỚI KIỆN HÀNG
            </Button>
          </>
        }
        tabs={
          <TabBar
            items={RETAIL_TAB_ITEMS}
            value={query.status}
            onValueChange={(status) => {
              change({ status, page: 1 });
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
            start={
              <div className={styles.searchGroup}>
                <div className={styles.popoverAnchor}>
                  <Button
                    variant="secondary"
                    disabled
                    aria-label="Bộ lọc nâng cao"
                    title="Đang phát triển"
                  >
                    <Filter size={16} aria-hidden="true" /> Thêm điều kiện lọc{" "}
                    {query.filters.length > 0 && (
                      <span>{query.filters.length}</span>
                    )}
                  </Button>
                </div>

                <SearchInput
                  wrapperClassName={styles.searchWrapper}
                  leadingIcon={<Search />}
                  type="search"
                  placeholder="Tìm mã vận đơn, tên sản phẩm…"
                  aria-label="Tìm kiếm kiện lẻ"
                  maxLength={200}
                  value={searchDraft}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  onBlur={handleSearchBlur}
                />
              </div>
            }
            end={
              <>
                <RetailColumnPicker
                  visibility={visibility}
                  onChange={(next) => {
                    closeCustomerMenu();
                    setVisibility(next);
                  }}
                />

                <RefreshButton
                  refreshing={manualRefreshing}
                  disabled={invalid || read.loading || read.status === "idle"}
                  onClick={handleManualRefresh}
                  ariaLabel="Làm mới dữ liệu"
                />
              </>
            }
          />
        }
        filters={
          query.filters.length > 0 && (
            <div
              className={styles.filterChips}
              role="group"
              aria-label="Bộ lọc đang áp dụng"
            >
              {query.filters.map((f) => (
                <span className={styles.filterChip} key={f.id}>
                  {f.displayLabel}
                  <Button
                    icon
                    variant="ghost"
                    aria-label={`Xóa bộ lọc: ${f.displayLabel}`}
                    onClick={() =>
                      change({
                        filters: query.filters.filter(
                          (other) => other.id !== f.id,
                        ),
                      })
                    }
                  >
                    <X size={12} />
                  </Button>
                </span>
              ))}
              <Button variant="ghost" onClick={() => change({ filters: [] })}>
                Xóa tất cả
              </Button>
            </div>
          )
        }
      />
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
        {query.status === "disputed" && (
          <span className={styles.srOnly} role="status">
            Khiếu nại: Chưa hỗ trợ.
          </span>
        )}
        <RetailPackageTable
          paginated={rows}
          visibleColumns={visibleColumns(visibility)}
          onDetail={(row) => setDetail(row.id)}
          customerMenuId={customerMenuId}
          customerMenuAnchor={activeMenu}
          onOpenCustomerMenu={openCustomerMenu}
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
