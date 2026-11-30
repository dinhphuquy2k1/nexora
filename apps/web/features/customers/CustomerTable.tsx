import { shouldShowListSkeleton } from "../../components/list/list-loading.ts";
import { useLayoutEffect, useRef, type CSSProperties } from "react";
import listTable from "../../components/list/ListTable.module.css";
import Link from "next/link";
import { Button, StatusBadge, EmptyState, buttonClassName } from "@nexora/ui";
import {
  Eye,
  Edit3,
  Power,
  MapPin,
  Search,
  Users,
  AlertCircle,
} from "lucide-react";
import { CustomerStatus, type CustomerStatusCode } from "@nexora/shared";
import type { Summary } from "./types.ts";
import type { customerError } from "./errors.ts";
import { customerColumns, customerTableMinWidth } from "./columns.ts";
import { Feedback } from "./Feedback.tsx";
import styles from "./customers.module.css";
type CustomerColumnKey = (typeof customerColumns)[number]["key"];
function getStickyColumnClass(key: CustomerColumnKey): string | undefined {
  if (key === "detail") return styles.stickyDetail;
  if (key === "code") return styles.stickyCode;
  return undefined;
}
const tones = {
  [CustomerStatus.ACTIVE]: true,
  [CustomerStatus.INACTIVE]: false,
} satisfies Record<CustomerStatusCode, boolean>;
export function CustomerBadge({
  status,
  statusLabel,
}: {
  status: Summary["status"];
  statusLabel: Summary["statusLabel"];
}) {
  const active = status === CustomerStatus.ACTIVE;
  return (
    <StatusBadge
      ok={tones[status]}
      className={`${styles.statusChip} ${active ? styles.statusChipActive : styles.statusChipInactive}`}
    >
      <span
        className={`${styles.chipDot} ${active ? styles.chipDotActive : styles.chipDotInactive}`}
        aria-hidden="true"
      />
      <span>{statusLabel}</span>
    </StatusBadge>
  );
}
export function customerDate(value: string) {
  const d = new Date(value);
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString("vi-VN") : "—";
}
export function CustomerTable({
  rows,
  onEdit,
  onView,
  editUnavailable = false,
  onToggleStatus,
  togglingId,
  powerUnavailable = false,
  loading,
  manualRefreshing = false,
  pendingFilter = false,
  error,
  filtered,
  onClear,
  onRetry,
}: {
  rows: Summary[];
  onEdit: (c: Summary) => void;
  onView?: (id: string) => void;
  editUnavailable?: boolean;
  onToggleStatus?: (c: Summary) => void;
  togglingId?: string | null;
  powerUnavailable?: boolean;
  loading: boolean;
  manualRefreshing?: boolean;
  pendingFilter?: boolean;
  error?: ReturnType<typeof customerError>;
  filtered: boolean;
  onClear: () => void;
  onRetry: () => void;
}) {
  let state;
  if (pendingFilter)
    state = (
      <EmptyState
        title="Đang cập nhật tìm kiếm"
        description="Danh sách sẽ tự cập nhật theo từ khóa tìm kiếm vừa nhập."
      />
    );
  else if (error)
    state = (
      <EmptyState
        icon={<AlertCircle size={22} />}
        title="Chưa tải được danh sách"
        description={<Feedback live={false} error={error} />}
        action={
          <Button variant="secondary" onClick={onRetry}>
            Thử tải lại
          </Button>
        }
      />
    );
  else if (filtered)
    state = (
      <EmptyState
        icon={<Search size={22} />}
        title="Không tìm thấy khách hàng phù hợp"
        description="Không có hồ sơ nào trùng khớp với từ khóa tìm kiếm hoặc bộ lọc trạng thái hiện tại."
        action={
          <Button variant="secondary" onClick={onClear}>
            Xóa bộ lọc tìm kiếm
          </Button>
        }
      />
    );
  else
    state = (
      <EmptyState
        icon={<Users size={22} />}
        title="Chưa có khách hàng"
        description="Thêm khách hàng đầu tiên để quản lý hồ sơ và địa chỉ nhận hàng."
      />
    );
  const tableRef = useRef<HTMLTableElement>(null);
  const detailWidth =
    customerColumns.find((column) => column.key === "detail")?.width ?? 0;
  useLayoutEffect(() => {
    const table = tableRef.current;
    const cell = table?.querySelector<HTMLTableCellElement>(
      'th[data-column="detail"]',
    );
    if (!table || !cell) return;
    // The rounded min-width distributes spare pixels; sticky offset must use rendered width.
    const update = () => {
      const width = cell.getBoundingClientRect().width;
      if (width > 0)
        table.style.setProperty("--_customer-code-offset", `${width}px`);
    };
    update();
    const observer =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(update);
    observer?.observe(cell);
    return () => observer?.disconnect();
  }, []);
  const busy = loading || manualRefreshing;
  const skeleton = shouldShowListSkeleton({
    loading,
    manualRefreshing,
    hasRows: rows.length > 0,
  });
  const empty = !busy && !rows.length;
  return (
    <div
      className={styles.tableViewport}
      tabIndex={0}
      role="region"
      aria-label="Bảng khách hàng có thể cuộn"
    >
      {(busy || pendingFilter) && (
        <span role="status" className={styles.srOnly}>
          Đang tải khách hàng…
        </span>
      )}
      {error && rows.length > 0 && (
        <div className={styles.staleFeedback}>
          <Feedback live={false} error={error} />
          <Button variant="secondary" onClick={onRetry}>
            Thử tải lại
          </Button>
        </div>
      )}
      <table
        ref={tableRef}
        style={
          {
            minWidth: customerTableMinWidth,
            "--_customer-code-offset": `${detailWidth}px`,
          } as CSSProperties
        }
        data-stale={rows.length > 0 && (loading || !!error)}
        className={`${listTable.table} ${styles.table} ${empty ? styles.tableEmpty : ""}`}
        aria-busy={busy}
      >
        <caption className={styles.srOnly}>Danh sách khách hàng</caption>
        <colgroup>
          {customerColumns.map((column) => (
            <col key={column.key} style={{ width: column.width }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {customerColumns.map((column) => (
              <th
                key={column.key}
                scope="col"
                data-column={column.key}
                className={getStickyColumnClass(column.key)}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {skeleton ? (
            Array.from({ length: 5 }, (_, index) => (
              <tr
                key={index}
                className={listTable.row}
                data-skeleton="true"
                aria-hidden="true"
              >
                {customerColumns.map((column) => {
                  let cellClass = styles[`${column.key}Cell`];
                  if (column.key === "name") cellClass = styles.customerName;
                  else if (column.key === "created")
                    cellClass = styles.dateCell;
                  else if (column.key === "addresses")
                    cellClass = styles.addressCountCell;
                  else if (column.key === "actions")
                    cellClass = styles.actionCell;

                  return (
                    <td
                      key={column.key}
                      className={[cellClass, getStickyColumnClass(column.key)]
                        .filter(Boolean)
                        .join(" ")}
                      data-column={column.key}
                    >
                      {column.key === "actions" ? (
                        <div className={styles.actionGroup}>
                          <span
                            className={`${listTable.skeleton} ${styles.skeletonCell} ${styles.skeletonActionBtn}`}
                          />
                          <span
                            className={`${listTable.skeleton} ${styles.skeletonCell} ${styles.skeletonActionBtn}`}
                          />
                        </div>
                      ) : (
                        <span
                          className={`${listTable.skeleton} ${styles.skeletonCell} ${styles[`skeleton_${column.key}`]}`}
                        />
                      )}
                    </td>
                  );
                })}
              </tr>
            ))
          ) : empty ? (
            <tr>
              <td colSpan={9} className={styles.stateCell}>
                <div className={styles.statePanel}>{state}</div>
              </td>
            </tr>
          ) : (
            rows.map((c) => (
              <tr
                key={c.id}
                className={`${listTable.row} ${styles.tableRow}`}
                onClick={(e) => {
                  const target = e.target as HTMLElement;
                  if (
                    target.closest(
                      "a, button, input, select, textarea, [data-no-row-click]",
                    )
                  ) {
                    return;
                  }
                  onView?.(c.id);
                }}
              >
                <td
                  data-column="detail"
                  className={`${styles.detailCell} ${getStickyColumnClass("detail")}`}
                >
                  <Link
                    data-size="default"
                    className={buttonClassName(
                      "ghost",
                      true,
                      styles.detailLink,
                    )}
                    href={`/customers/${encodeURIComponent(c.id)}`}
                    aria-label={`Xem ${c.code}`}
                    title="Xem chi tiết hồ sơ & quản lý địa chỉ"
                  >
                    <Eye size={15} />
                  </Link>
                </td>
                <td
                  data-column="code"
                  className={`${styles.codeCell} ${getStickyColumnClass("code")}`}
                >
                  <Link
                    className={styles.codeLink}
                    href={`/customers/${encodeURIComponent(c.id)}`}
                  >
                    {c.code}
                  </Link>
                </td>
                <td className={styles.customerName}>{c.name}</td>
                <td className={styles.phoneCell}>{c.phone}</td>
                <td className={styles.emailCell}>{c.email ?? "—"}</td>
                <td className={styles.addressCountCell}>
                  <span
                    className={styles.addressCountBadge}
                    title="Số địa chỉ khả dụng trong chi tiết hồ sơ"
                  >
                    <MapPin
                      size={12}
                      className={styles.addressCountIcon}
                      aria-hidden="true"
                    />
                    <span>—</span>
                  </span>
                </td>
                <td className={styles.statusCell}>
                  <CustomerBadge
                    status={c.status}
                    statusLabel={c.statusLabel}
                  />
                </td>
                <td className={styles.dateCell}>{customerDate(c.createdAt)}</td>
                <td
                  className={styles.actionCell}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className={styles.actionGroup}>
                    <Button
                      icon
                      variant="ghost"
                      onClick={() => onEdit(c)}
                      disabled={editUnavailable}
                      aria-label={`Sửa ${c.code}`}
                      title="Chỉnh sửa thông tin khách hàng"
                    >
                      <Edit3 size={15} />
                    </Button>
                    <Button
                      icon
                      variant="ghost"
                      className={
                        c.status === CustomerStatus.ACTIVE
                          ? styles.powerDeactivate
                          : styles.powerActivate
                      }
                      onClick={() => onToggleStatus?.(c)}
                      disabled={powerUnavailable}
                      aria-busy={togglingId === c.id}
                      aria-label={
                        c.status === CustomerStatus.ACTIVE
                          ? `Tạm ngừng hoạt động ${c.code}`
                          : `Kích hoạt lại ${c.code}`
                      }
                      title={
                        c.status === CustomerStatus.ACTIVE
                          ? "Tạm ngừng hoạt động"
                          : "Kích hoạt lại tài khoản"
                      }
                    >
                      <Power
                        size={14}
                        className={
                          togglingId === c.id ? styles.spin : undefined
                        }
                      />
                    </Button>
                  </div>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
