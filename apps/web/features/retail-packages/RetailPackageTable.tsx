"use client";
import { shouldShowListSkeleton } from "../../components/list/list-loading.ts";
import listTable from "../../components/list/ListTable.module.css";
import { Button, Checkbox, EmptyState } from "@nexora/ui";
import { ShipmentWeightUnit } from "@nexora/shared/shipment";
import {
  type ReactNode,
  type CSSProperties,
  useState,
  useRef,
  useLayoutEffect,
} from "react";
import { Copy, Check, Eye, AlertTriangle } from "lucide-react";
import { CustomerCell, type CustomerMenuAnchor } from "./CustomerCell.tsx";
import type { RetailRow, ColumnConfig } from "./types.ts";
import styles from "./retail-packages.module.css";
function getStickyColumnClass(id: ColumnConfig["id"]): string | undefined {
  if (id === "index") return styles.stickyIndex;
  if (id === "trackingCode") return styles.stickyTracking;
  return undefined;
}

function getStatusClass(status: string | null): string {
  switch (status) {
    case "to_origin":
      return styles.statusToOrigin ?? "";
    case "at_origin":
      return styles.statusAtOrigin ?? "";
    case "in_transit":
      return styles.statusInTransit ?? "";
    case "at_dest":
      return styles.statusAtDest ?? "";
    case "delivered":
      return styles.statusDelivered ?? "";
    case "disputed":
      return styles.statusDisputed ?? "";
    default:
      return styles.statusToOrigin ?? "";
  }
}

function CopyButton({ text }: { text: string }) {
  const [result, setResult] = useState<"idle" | "copied" | "failed">("idle");
  const request = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useLayoutEffect(() => {
    return () => {
      request.current++;
      if (timer.current !== null) clearTimeout(timer.current);
    };
  }, []);

  async function handleCopy() {
    const attempt = ++request.current;
    if (timer.current !== null) clearTimeout(timer.current);
    setResult("idle");
    let outcome: "copied" | "failed";
    try {
      await navigator.clipboard.writeText(text);
      outcome = "copied";
    } catch {
      outcome = "failed";
    }
    if (attempt !== request.current) return;
    setResult(outcome);
    timer.current = setTimeout(() => {
      setResult("idle");
      timer.current = null;
    }, 1500);
  }

  const copied = result === "copied";
  const failure = "Không thể sao chép mã vận đơn";
  return (
    <>
      <Button
        presentation="compact"
        compactSize="small"
        tone={copied ? "success" : "subtle"}
        onClick={() => void handleCopy()}
        aria-label={`Sao chép mã vận đơn ${text}`}
        title={
          copied
            ? "Đã sao chép"
            : result === "failed"
              ? failure
              : "Sao chép mã vận đơn"
        }
      >
        {copied ? (
          <Check aria-hidden="true" />
        ) : result === "failed" ? (
          <AlertTriangle aria-hidden="true" />
        ) : (
          <Copy aria-hidden="true" />
        )}
      </Button>
      <span role="status" className={styles.srOnly}>
        {copied ? "Đã sao chép mã vận đơn" : result === "failed" ? failure : ""}
      </span>
    </>
  );
}

function StatusBadge({
  status,
  label,
}: {
  status: string | null;
  label: string;
}) {
  return (
    <span className={`${styles.statusBadge} ${getStatusClass(status)}`}>
      {status === null ? (
        <AlertTriangle size={12} aria-hidden="true" />
      ) : (
        <span className={styles.statusDot} aria-hidden="true" />
      )}
      {label}
    </span>
  );
}

export function RetailPackageTable({
  paginated,
  visibleColumns,
  onDetail,
  customerMenuId,
  customerMenuAnchor,
  onOpenCustomerMenu,
  onAssignmentRequested,
  selection,
  unavailable,
  emptyMessage: message,
  emptyState,
  loading = false,
  manualRefreshing = false,
  failed = false,
  notice,
}: {
  paginated: readonly RetailRow[];
  visibleColumns: readonly ColumnConfig[];
  onDetail: (p: RetailRow) => void;
  customerMenuId: string;
  customerMenuAnchor: CustomerMenuAnchor | null;
  onOpenCustomerMenu: (anchor: CustomerMenuAnchor) => void;
  onAssignmentRequested?: (row: RetailRow, trigger: HTMLButtonElement) => void;
  selection?: {
    ids: ReadonlySet<string>;
    disabled: boolean;
    onToggle: (row: RetailRow, checked: boolean) => void;
    onPage: (checked: boolean) => void;
  };
  unavailable: boolean;
  emptyMessage?: string;
  emptyState?: ReactNode;
  loading?: boolean;
  manualRefreshing?: boolean;
  failed?: boolean;
  notice?: ReactNode;
}) {
  const selectedOnPage = paginated.filter((row) =>
    selection?.ids.has(row.id),
  ).length;
  const selectAll = selectedOnPage > 0 && selectedOnPage === paginated.length;
  const pickRow = (row: RetailRow) =>
    selection && (
      <Checkbox
        aria-label={`Chọn kiện ${row.trackingCode}`}
        checked={selection.ids.has(row.id)}
        disabled={selection.disabled}
        onClick={(event) => event.stopPropagation()}
        onChange={(event) => selection.onToggle(row, event.target.checked)}
      />
    );
  const renderCustomer = (row: RetailRow, mobile = false) => (
    <CustomerCell
      row={row}
      mobile={mobile}
      menuId={customerMenuId}
      onAssignmentRequested={onAssignmentRequested}
      assignmentDisabled={loading || failed}
      expanded={
        customerMenuAnchor?.shipmentId === row.id &&
        Boolean(
          customerMenuAnchor?.trigger.closest("[data-mobile-customer]"),
        ) === mobile
      }
      onOpen={onOpenCustomerMenu}
    />
  );
  const showCustomer = visibleColumns.some(({ id }) => id === "customer");
  const emptyMessage =
    message ??
    (unavailable
      ? "Dữ liệu kiện lẻ chưa khả dụng từ máy chủ."
      : "Chưa có kiện nào được đồng bộ.");
  const state = emptyState ?? <EmptyState title={emptyMessage} />;
  const busy = loading || manualRefreshing;
  const skeleton = shouldShowListSkeleton({
    loading,
    manualRefreshing,
    hasRows: paginated.length > 0,
  });
  const minTableWidth = visibleColumns.reduce(
    (n, c) => n + c.width,
    selection ? 52 : 0,
  );
  const columnCount = visibleColumns.length + Number(Boolean(selection));
  // Colgroup widths are exact in measured overflow states; expansion has natural flow.
  const configuredIndexWidth =
    visibleColumns.find((column) => column.id === "index")?.width ?? 0;
  return (
    <>
      {busy && (
        <span role="status" className={styles.srOnly}>
          Đang tải danh sách kiện lẻ…
        </span>
      )}
      {/* Desktop table */}
      <div className={styles.tableScroll}>
        <table
          style={
            {
              width: "100%",
              minWidth: minTableWidth,
              "--_retail-tracking-offset": `${configuredIndexWidth}px`,
            } as CSSProperties
          }
          className={`${listTable.table} ${styles.table} ${!skeleton && paginated.length === 0 ? styles.tableEmpty : ""}`}
          aria-label="Danh sách kiện lẻ TMĐT"
          aria-busy={busy}
          data-stale={paginated.length > 0 && (loading || failed)}
        >
          <colgroup>
            {selection && <col style={{ width: 52 }} />}
            {visibleColumns.map((col) => (
              <col key={col.id} style={{ width: col.width }} />
            ))}
          </colgroup>
          <thead className={styles.tableHead}>
            <tr>
              {selection && (
                <th scope="col" className={styles.alignCenter}>
                  <Checkbox
                    aria-label="Chọn tất cả kiện trên trang"
                    checked={selectAll}
                    disabled={selection.disabled || paginated.length === 0}
                    ref={(checkbox) => {
                      if (checkbox)
                        checkbox.indeterminate =
                          selectedOnPage > 0 && !selectAll;
                    }}
                    onChange={(event) => selection.onPage(event.target.checked)}
                  />
                </th>
              )}
              {visibleColumns.map((col) => (
                <th
                  key={col.id}
                  data-column={col.id}
                  scope="col"
                  className={[
                    getStickyColumnClass(col.id),
                    col.align === "right" ? styles.alignRight : undefined,
                    col.align === "center" ? styles.alignCenter : undefined,
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {notice && (
              <tr data-read-notice="true">
                <td colSpan={columnCount}>{notice}</td>
              </tr>
            )}
            {skeleton ? (
              Array.from({ length: 5 }, (_, index) => (
                <tr
                  key={index}
                  className={`${listTable.row} ${styles.tableRow} ${styles.skeletonRow}`}
                  data-skeleton="true"
                  aria-hidden="true"
                >
                  {selection && <td />}
                  {visibleColumns.map((col) => (
                    <td
                      key={col.id}
                      data-column={col.id}
                      data-align={col.align ?? "left"}
                      className={[
                        getStickyColumnClass(col.id),
                        col.id === "index" ? styles.indexCell : undefined,
                        col.align === "center" ? styles.alignCenter : undefined,
                        col.align === "right" ? styles.alignRight : undefined,
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      <span
                        className={`${listTable.skeleton} ${styles.skeletonCell}`}
                        data-placeholder={col.id}
                      />
                      {(col.id === "trackingCode" || col.id === "customer") && (
                        <span
                          className={`${listTable.skeleton} ${styles.skeletonCell} ${styles.skeletonMeta}`}
                        />
                      )}
                    </td>
                  ))}
                </tr>
              ))
            ) : paginated.length === 0 ? (
              <tr>
                <td colSpan={columnCount} className={styles.stateCell}>
                  <div className={styles.statePanel}>{state}</div>
                </td>
              </tr>
            ) : (
              paginated.map((pkg) => (
                <tr
                  key={pkg.id}
                  className={`${listTable.row} ${styles.tableRow}`}
                  data-package-id={pkg.id}
                  data-selected={selection?.ids.has(pkg.id) || undefined}
                >
                  {selection && (
                    <td className={styles.alignCenter}>{pickRow(pkg)}</td>
                  )}
                  {visibleColumns.map((col) => {
                    switch (col.id) {
                      case "index":
                        return (
                          <td
                            key={col.id}
                            data-column={col.id}
                            className={[
                              styles.indexCell,
                              styles.alignCenter,
                              getStickyColumnClass(col.id),
                            ]
                              .filter(Boolean)
                              .join(" ")}
                          >
                            <Button
                              presentation="compact"
                              tone="muted"
                              onClick={() => onDetail(pkg)}
                              aria-label={`Xem lộ trình: ${pkg.trackingCode}`}
                              title="Xem chi tiết kiện hàng"
                            >
                              <Eye aria-hidden="true" />
                            </Button>
                          </td>
                        );
                      case "trackingCode":
                        return (
                          <td
                            key={col.id}
                            data-column={col.id}
                            className={getStickyColumnClass(col.id)}
                          >
                            <div className={styles.trackingActions}>
                              <Button
                                presentation="inline"
                                tone="accent-strong"
                                className={styles.trackingAction}
                                onClick={() => onDetail(pkg)}
                                aria-label={`Xem lộ trình: ${pkg.trackingCode}`}
                              >
                                <span
                                  className={styles.trackingCode}
                                  title={pkg.trackingCode}
                                >
                                  {pkg.trackingCode}
                                </span>
                              </Button>
                              <CopyButton
                                key={pkg.trackingCode}
                                text={pkg.trackingCode}
                              />
                            </div>
                            <div className={styles.trackingMeta}>
                              {pkg.carrierLabel}
                            </div>
                          </td>
                        );
                      case "customer":
                        return (
                          <td key={col.id} data-column={col.id}>
                            {renderCustomer(pkg)}
                          </td>
                        );
                      case "carrier":
                        return (
                          <td key={col.id}>
                            <span
                              style={{
                                fontSize: "var(--font-size-xs)",
                                fontWeight: "var(--font-weight-semibold)",
                                color: "var(--color-primary)",
                              }}
                            >
                              {pkg.carrierLabel}
                            </span>{" "}
                            <span
                              style={{
                                fontSize: "var(--font-size-xs)",
                                color: "var(--color-text-muted)",
                              }}
                            ></span>
                          </td>
                        );
                      case "productName":
                        return (
                          <td
                            key={col.id}
                            className={styles.productName}
                            title={pkg.productName}
                          >
                            {pkg.productName}
                          </td>
                        );
                      case "originWarehouseDate":
                        return (
                          <td
                            key={col.id}
                            className={`${styles.dateCell} ${styles.alignCenter}`}
                          >
                            {pkg.originWarehouseDate ?? "—"}
                          </td>
                        );
                      case "originWarehouseExportDate":
                        return (
                          <td
                            key={col.id}
                            className={`${styles.dateCell} ${styles.alignCenter}`}
                          >
                            {pkg.originWarehouseExportDate ?? "—"}
                          </td>
                        );
                      case "destWarehouseDate":
                        return (
                          <td
                            key={col.id}
                            className={`${styles.dateCell} ${styles.alignCenter}`}
                          >
                            {pkg.destWarehouseDate ?? "—"}
                          </td>
                        );
                      case "destWarehouseExportDate":
                        return (
                          <td
                            key={col.id}
                            className={`${styles.dateCell} ${styles.alignCenter}`}
                          >
                            {pkg.destWarehouseExportDate ?? "—"}
                          </td>
                        );
                      case "weightKg":
                        return (
                          <td
                            key={col.id}
                            className={`${styles.numericCell} ${styles.alignRight}`}
                          >
                            {pkg.weightKg}
                          </td>
                        );
                      case "freightUnitPrice":
                        return (
                          <td
                            key={col.id}
                            className={`${styles.numericCell} ${styles.alignRight}`}
                          >
                            {pkg.freightUnitPrice}
                          </td>
                        );
                      case "domesticShipCNY":
                        return (
                          <td
                            key={col.id}
                            className={`${styles.numericCell} ${styles.alignRight}`}
                          >
                            {pkg.domesticShipCNY}
                          </td>
                        );
                      case "valueCNY":
                        return (
                          <td
                            key={col.id}
                            className={`${styles.numericCell} ${styles.alignRight}`}
                          >
                            {pkg.valueCNY}
                          </td>
                        );
                      case "packageCount":
                        return (
                          <td
                            key={col.id}
                            className={`${styles.numericCell} ${styles.alignCenter}`}
                          >
                            {pkg.packageCount}
                          </td>
                        );
                      case "itemCount":
                        return (
                          <td
                            key={col.id}
                            className={`${styles.numericCell} ${styles.alignCenter}`}
                          >
                            {pkg.itemCount}
                          </td>
                        );
                      case "hasInsurance":
                        return (
                          <td key={col.id} className={styles.alignCenter}>
                            {pkg.hasInsurance === null ? (
                              <span
                                className={styles.boolFalse}
                                aria-label="Chưa xác định bảo hiểm"
                              >
                                —
                              </span>
                            ) : pkg.hasInsurance ? (
                              <span
                                className={styles.boolTrue}
                                aria-label="Có bảo hiểm"
                              >
                                ✓
                              </span>
                            ) : (
                              <span
                                className={styles.boolFalse}
                                aria-label="Không bảo hiểm"
                              >
                                —
                              </span>
                            )}
                          </td>
                        );
                      case "hasInspection":
                        return (
                          <td key={col.id} className={styles.alignCenter}>
                            {pkg.hasInspection === null ? (
                              <span
                                className={styles.boolFalse}
                                aria-label="Chưa xác định kiểm đếm"
                              >
                                —
                              </span>
                            ) : pkg.hasInspection ? (
                              <span
                                className={styles.boolTrue}
                                aria-label="Có kiểm đếm"
                              >
                                ✓
                              </span>
                            ) : (
                              <span
                                className={styles.boolFalse}
                                aria-label="Không kiểm đếm"
                              >
                                —
                              </span>
                            )}
                          </td>
                        );
                      case "hasWoodenCrate":
                        return (
                          <td key={col.id} className={styles.alignCenter}>
                            {pkg.hasWoodenCrate === null ? (
                              <span
                                className={styles.boolFalse}
                                aria-label="Chưa xác định đóng gỗ"
                              >
                                —
                              </span>
                            ) : pkg.hasWoodenCrate ? (
                              <span
                                className={styles.boolTrue}
                                aria-label="Đóng gỗ"
                              >
                                ✓
                              </span>
                            ) : (
                              <span
                                className={styles.boolFalse}
                                aria-label="Không đóng gỗ"
                              >
                                —
                              </span>
                            )}
                          </td>
                        );
                      case "hasBubbleWrap":
                        return (
                          <td key={col.id} className={styles.alignCenter}>
                            {pkg.hasBubbleWrap === null ? (
                              <span
                                className={styles.boolFalse}
                                aria-label="Chưa xác định bọt khí"
                              >
                                —
                              </span>
                            ) : pkg.hasBubbleWrap ? (
                              <span
                                className={styles.boolTrue}
                                aria-label="Bọt khí"
                              >
                                ✓
                              </span>
                            ) : (
                              <span
                                className={styles.boolFalse}
                                aria-label="Không bọt khí"
                              >
                                —
                              </span>
                            )}
                          </td>
                        );
                      case "status":
                        return (
                          <td key={col.id} className={styles.alignCenter}>
                            <StatusBadge
                              status={pkg.status}
                              label={pkg.statusText}
                            />
                          </td>
                        );
                      case "totalAmountVND":
                        return (
                          <td
                            key={col.id}
                            className={`${styles.amountCell} ${styles.alignRight}`}
                          >
                            {pkg.totalAmountVND}
                          </td>
                        );
                      default:
                        return <td key={col.id}>—</td>;
                    }
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {/* Mobile cards */}
      <div
        className={styles.mobileCards}
        aria-label="Danh sách kiện lẻ TMĐT (thẻ)"
        aria-busy={busy}
        data-stale={paginated.length > 0 && (loading || failed)}
      >
        {notice}
        {skeleton ? (
          Array.from({ length: 5 }, (_, index) => (
            <div
              key={index}
              className={styles.mobileCard}
              data-skeleton-card="true"
              aria-hidden="true"
            >
              <div className={styles.mobileCardHeader}>
                <span
                  className={`${listTable.skeleton} ${styles.skeletonCell}`}
                  data-placeholder="trackingCode"
                />
                <span
                  className={`${listTable.skeleton} ${styles.skeletonCell}`}
                  data-placeholder="status"
                />
              </div>
              <p className={styles.mobileCardProduct}>
                <span
                  className={`${listTable.skeleton} ${styles.skeletonCell}`}
                  data-placeholder="productName"
                />
              </p>
              <div className={styles.mobileCardMeta}>
                <span
                  className={`${listTable.skeleton} ${styles.skeletonCell}`}
                  data-placeholder="carrier"
                />
                <span
                  className={`${listTable.skeleton} ${styles.skeletonCell}`}
                  data-placeholder="weightKg"
                />
                <span
                  className={`${listTable.skeleton} ${styles.skeletonCell}`}
                  data-placeholder="packageCount"
                />
              </div>
              {showCustomer && (
                <div data-mobile-customer>
                  <span
                    className={`${listTable.skeleton} ${styles.skeletonCell}`}
                    data-placeholder="customer"
                  />
                  <span
                    className={`${listTable.skeleton} ${styles.skeletonCell} ${styles.skeletonMeta}`}
                  />
                </div>
              )}
              <div className={styles.mobileCardAmount}>
                <span
                  className={`${listTable.skeleton} ${styles.skeletonCell}`}
                  data-placeholder="totalAmountVND"
                />
              </div>
            </div>
          ))
        ) : paginated.length === 0 ? (
          <div className={styles.mobileState}>{state}</div>
        ) : (
          paginated.map((pkg) => (
            <div
              key={pkg.id}
              className={styles.mobileCard}
              data-mobile-shipment
              data-selected={selection?.ids.has(pkg.id) || undefined}
              onClick={(event) => {
                if (
                  event.target instanceof Element &&
                  !event.target.closest("[data-mobile-customer],input,button,a")
                )
                  onDetail(pkg);
              }}
            >
              <div className={styles.mobileCardHeader}>
                {pickRow(pkg)}
                <button
                  type="button"
                  className={styles.mobileCardTracking}
                  aria-label={`Xem chi tiết kiện hàng ${pkg.trackingCode}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    onDetail(pkg);
                  }}
                >
                  {pkg.trackingCode}
                </button>
                <StatusBadge status={pkg.status} label={pkg.statusText} />
              </div>
              <p className={styles.mobileCardProduct}>{pkg.productName}</p>
              {showCustomer && (
                <div data-mobile-customer>{renderCustomer(pkg, true)}</div>
              )}
              <div className={styles.mobileCardMeta}>
                <span>{pkg.carrierLabel}</span>
                <span>
                  {pkg.weightKg !== "—"
                    ? `${pkg.weightKg} ${ShipmentWeightUnit.KILOGRAM}`
                    : "—"}
                </span>
                <span>
                  {pkg.packageCount !== "—" ? `${pkg.packageCount} kiện` : "—"}
                </span>
              </div>
              <div className={styles.mobileCardAmount}>
                {pkg.totalAmountVND}
              </div>
            </div>
          ))
        )}
      </div>
    </>
  );
}
