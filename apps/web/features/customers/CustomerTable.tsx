import { shouldShowListSkeleton } from "../../components/list/list-loading.ts";
import {
  useCallback,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react";
import listTable from "../../components/list/ListTable.module.css";
import Link from "next/link";
import { Button, Checkbox, EmptyState } from "@nexora/ui";
import {
  Package,
  Edit3,
  Power,
  MapPin,
  Search,
  Users,
  AlertCircle,
} from "lucide-react";
import { CustomerStatus } from "@nexora/shared";
import type { OnChangeFn, RowSelectionState } from "@tanstack/react-table";
import type { Summary } from "./types.ts";
import type { customerError } from "./errors.ts";
import { customerColumns, customerTableMinWidth } from "./columns.ts";
import {
  useCustomerTable,
  type CustomerColumnKey,
} from "./customer-table-model.ts";
import { CustomerBadge } from "./CustomerBadge.tsx";
import { Feedback } from "./Feedback.tsx";
import { ShareActionIcon } from "../shipment-sharing/ShareActionIcon.tsx";
import styles from "./customers.module.css";
const columnClass: Partial<Record<CustomerColumnKey, string>> = {
  selection: `${styles.stickySelection} ${styles.centeredColumn}`,
  customer: styles.stickyCustomer,
  packages: styles.centeredColumn,
  addresses: styles.centeredColumn,
  status: styles.centeredColumn,
  actions: styles.centeredColumn,
};

function UnavailableCount({
  icon,
  description,
}: {
  icon: ReactNode;
  description: string;
}) {
  return (
    <span className={styles.countMarker}>
      {icon}
      <span aria-hidden="true">—</span>
      <span className={styles.srOnly}>{description}</span>
    </span>
  );
}

function SkeletonCell({ column }: { column: CustomerColumnKey }) {
  if (column === "actions")
    return (
      <div className={styles.actionGroup}>
        {[0, 1, 2].map((id) => (
          <span
            key={id}
            className={`${listTable.skeleton} ${styles.skeletonActionBtn}`}
          />
        ))}
      </div>
    );
  if (column === "customer" || column === "contact")
    return (
      <div className={styles.cellStack}>
        <span className={`${listTable.skeleton} ${styles.skeletonPrimary}`} />
        <span className={`${listTable.skeleton} ${styles.skeletonSecondary}`} />
      </div>
    );
  return (
    <span className={`${listTable.skeleton} ${styles[`skeleton_${column}`]}`} />
  );
}

export function CustomerTable({
  rows,
  onEdit,
  onView,
  editUnavailable = false,
  selection,
  onSelectionChange,
  selectionEnabled = false,
  onShare,
  preparingShareId,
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
  selection?: RowSelectionState;
  onSelectionChange?: OnChangeFn<RowSelectionState>;
  selectionEnabled?: boolean;
  onShare?: (customer: Summary, trigger: HTMLButtonElement) => void;
  preparingShareId?: string;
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
  const tableModel = useCustomerTable(rows, selection, onSelectionChange);
  const allSelected = tableModel.table.getIsAllPageRowsSelected();
  const someSelected = tableModel.table.getIsSomePageRowsSelected();
  const pageCheckbox = useCallback(
    (input: HTMLInputElement | null) => {
      if (input) input.indeterminate = someSelected && !allSelected;
    },
    [someSelected, allSelected],
  );
  const visibleColumns = tableModel.columns;
  const tableRef = useRef<HTMLTableElement>(null);
  const selectionWidth = customerColumns[0].width;
  useLayoutEffect(() => {
    const table = tableRef.current;
    const cell = table?.querySelector<HTMLTableCellElement>(
      'th[data-column="selection"]',
    );
    if (!table || !cell) return;
    // Sticky offsets follow the actual first-column boundary at each zoom and width.
    const update = () => {
      const width = cell.getBoundingClientRect().width;
      if (width > 0)
        table.style.setProperty("--_customer-selection-width", `${width}px`);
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
            "--_customer-selection-width": `${selectionWidth}px`,
          } as CSSProperties
        }
        data-stale={rows.length > 0 && (loading || !!error)}
        className={`${listTable.table} ${styles.table} ${empty ? styles.tableEmpty : ""}`}
        aria-busy={busy}
      >
        <caption className={styles.srOnly}>Danh sách khách hàng</caption>
        <colgroup>
          {visibleColumns.map((column) => (
            <col
              key={column.key}
              data-column={column.key}
              style={"flexible" in column ? undefined : { width: column.width }}
            />
          ))}
        </colgroup>
        <thead>
          <tr>
            {visibleColumns.map(({ key, label }) => (
              <th
                key={key}
                scope="col"
                data-column={key}
                className={columnClass[key]}
              >
                {key === "selection" ? (
                  <Checkbox
                    className={styles.tableCheckbox}
                    appearance="accent"
                    ref={pageCheckbox}
                    checked={allSelected}
                    disabled={
                      !selectionEnabled ||
                      !tableModel.rows.some((row) => row.getCanSelect())
                    }
                    aria-label="Chọn tất cả khách hàng trên trang này"
                    onChange={(event) =>
                      tableModel.table.toggleAllPageRowsSelected(
                        event.currentTarget.checked,
                      )
                    }
                  />
                ) : (
                  label
                )}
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
                {visibleColumns.map(({ key }) => (
                  <td key={key} data-column={key} className={columnClass[key]}>
                    <SkeletonCell column={key} />
                  </td>
                ))}
              </tr>
            ))
          ) : empty ? (
            <tr>
              <td colSpan={visibleColumns.length} className={styles.stateCell}>
                <div className={styles.statePanel}>{state}</div>
              </td>
            </tr>
          ) : (
            tableModel.rows.map((tableRow) => {
              const customer = tableRow.original;
              const active = customer.status === CustomerStatus.ACTIVE;
              const toggling = togglingId === customer.id;
              const cells: Record<CustomerColumnKey, ReactNode> = {
                selection: (
                  <Checkbox
                    className={styles.tableCheckbox}
                    appearance="accent"
                    checked={tableRow.getIsSelected()}
                    disabled={!selectionEnabled || !tableRow.getCanSelect()}
                    aria-label={`Chọn khách hàng ${customer.code}`}
                    onChange={(event) =>
                      tableRow.toggleSelected(event.currentTarget.checked)
                    }
                  />
                ),
                customer: (
                  <Link
                    href={`/customers/${encodeURIComponent(customer.id)}`}
                    className={styles.identityLink}
                  >
                    <span className={styles.customerName}>{customer.name}</span>
                    <span className={styles.customerCode}>{customer.code}</span>
                  </Link>
                ),
                contact: (
                  <div className={styles.cellStack}>
                    <span className={styles.phoneText}>{customer.phone}</span>
                    {customer.email ? (
                      <span className={styles.emailText}>{customer.email}</span>
                    ) : (
                      <span className={styles.emailText}>
                        <span aria-hidden="true">—</span>
                        <span className={styles.srOnly}>Chưa có email</span>
                      </span>
                    )}
                  </div>
                ),
                packages: (
                  <UnavailableCount
                    icon={<Package size={12} aria-hidden="true" />}
                    description="Số kiện hàng chưa khả dụng"
                  />
                ),
                addresses: (
                  <UnavailableCount
                    icon={
                      <MapPin
                        size={12}
                        className={styles.addressCountIcon}
                        aria-hidden="true"
                      />
                    }
                    description="Số địa chỉ chưa khả dụng"
                  />
                ),
                status: (
                  <CustomerBadge
                    status={customer.status}
                    statusLabel={customer.statusLabel}
                  />
                ),
                actions: (
                  <div className={styles.actionGroup}>
                    <Button
                      icon
                      variant="ghost"
                      disabled={
                        !selectionEnabled ||
                        !tableRow.getCanSelect() ||
                        !onShare
                      }
                      aria-label={`Chia sẻ theo dõi ${customer.code}`}
                      aria-busy={
                        preparingShareId === customer.id.toLowerCase() ||
                        undefined
                      }
                      onClick={(event) =>
                        onShare?.(customer, event.currentTarget)
                      }
                    >
                      <ShareActionIcon
                        preparing={
                          preparingShareId === customer.id.toLowerCase()
                        }
                        size={14}
                      />
                    </Button>
                    <Button
                      icon
                      variant="ghost"
                      onClick={() => onEdit(customer)}
                      disabled={editUnavailable}
                      aria-label={`Sửa ${customer.code}`}
                      title="Chỉnh sửa thông tin khách hàng"
                    >
                      <Edit3 size={15} aria-hidden="true" />
                    </Button>
                    <Button
                      icon
                      variant="ghost"
                      className={
                        active ? styles.powerDeactivate : styles.powerActivate
                      }
                      onClick={() => onToggleStatus?.(customer)}
                      disabled={powerUnavailable}
                      aria-busy={toggling}
                      aria-label={
                        active
                          ? `Tạm ngừng hoạt động ${customer.code}`
                          : `Kích hoạt lại ${customer.code}`
                      }
                      title={
                        active
                          ? "Tạm ngừng hoạt động"
                          : "Kích hoạt lại tài khoản"
                      }
                    >
                      <Power
                        size={14}
                        className={toggling ? styles.spin : undefined}
                        aria-hidden="true"
                      />
                    </Button>
                  </div>
                ),
              };
              return (
                <tr
                  key={tableRow.id}
                  data-customer-id={customer.id}
                  data-selected={tableRow.getIsSelected()}
                  className={`${listTable.row} ${styles.tableRow}`}
                  onClick={(event) => {
                    if (
                      (event.target as HTMLElement).closest(
                        "a, button, input, select, textarea, [data-no-row-click]",
                      )
                    )
                      return;
                    onView?.(customer.id);
                  }}
                >
                  {visibleColumns.map(({ key }) => (
                    <td
                      key={key}
                      data-column={key}
                      data-no-row-click={
                        key === "selection" ||
                        key === "contact" ||
                        key === "actions" ||
                        undefined
                      }
                      className={columnClass[key]}
                    >
                      {cells[key]}
                    </td>
                  ))}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
