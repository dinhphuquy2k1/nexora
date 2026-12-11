import { useRef } from "react";
import { ListPaginationFooter } from "../../components/list/ListPaginationFooter.tsx";
import listLayout from "../../components/list/ListLayout.module.css";
import { Button, Pager, Select } from "@nexora/ui";
import {
  ChevronsLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
} from "lucide-react";
import { pageWindow } from "../../lib/pagination.ts";
import { PAGE_SIZE_OPTIONS } from "./columns.ts";
import styles from "./retail-packages.module.css";
export function RetailPagination({
  page,
  pageSize,
  total,
  unavailable,
  onPage,
  onSize,
  selectedCount = 0,
  currentPageSelectedCount,
  onClearSelection,
}: {
  page: number;
  pageSize: number;
  total: number;
  unavailable: boolean;
  onPage: (page: number) => void;
  onSize: (size: number) => void;
  selectedCount?: number;
  currentPageSelectedCount?: number;
  onClearSelection?: () => void;
}) {
  const pageSizeRef = useRef<HTMLSelectElement>(null);
  const otherPagesSelectedCount =
    currentPageSelectedCount === undefined
      ? 0
      : selectedCount - currentPageSelectedCount;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);
  const rangeDisplay = unavailable || page > pages ? "—" : `${start}–${end}`;
  return (
    <ListPaginationFooter>
      <span
        className={styles.srOnly}
        role="status"
        aria-atomic="true"
        data-retail-selection-announcement
      >
        {selectedCount > 0
          ? `Đã chọn ${selectedCount} kiện`
          : "Chưa chọn kiện nào."}
      </span>
      <Pager
        page={page}
        pages={pageWindow(page, pages)}
        targets={{ first: 1, previous: page - 1, next: page + 1, last: pages }}
        disabled={{
          first: unavailable || page <= 1,
          previous: unavailable || page <= 1,
          numbers: unavailable,
          next: unavailable || page >= pages,
          last: unavailable || page >= pages,
        }}
        onPage={onPage}
        selectedVariant="emphasis"
        labels={{
          navigation: "Phân trang kiện lẻ",
          first: "Trang đầu",
          previous: "Trang trước",
          next: "Trang sau",
          last: "Trang cuối",
          page: (n) => `Trang ${n}`,
        }}
        icons={{
          first: <ChevronsLeft size={14} />,
          previous: <ChevronLeft size={14} />,
          next: <ChevronRight size={14} />,
          last: <ChevronsRight size={14} />,
        }}
        summaryClassName={listLayout.paginationInfo}
        summary={
          <>
            <div className={listLayout.paginationSummary}>
              <span>Hiển thị</span>{" "}
              <strong className={listLayout.paginationRange}>
                {rangeDisplay}
              </strong>{" "}
              <span>/</span>{" "}
              <span className={listLayout.paginationRange} data-retail-count>
                {unavailable ? "—" : `${total} kiện lẻ`}
              </span>
            </div>
          </>
        }
        pageSize={
          <>
            <span className={listLayout.paginationDivider} aria-hidden="true">
              |
            </span>
            <label className={listLayout.pageSizeLabel}>
              <span>Số dòng:</span>
              <Select
                ref={pageSizeRef}
                aria-label="Số dòng mỗi trang"
                value={pageSize}
                onChange={(e) => onSize(Number(e.target.value))}
              >
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <option key={size} value={size}>
                    {size} / trang
                  </option>
                ))}
              </Select>
            </label>
            {selectedCount > 0 && (
              <div className={styles.selectionSummary}>
                <span
                  className={listLayout.paginationDivider}
                  aria-hidden="true"
                >
                  |
                </span>
                <span data-retail-selected-count={selectedCount}>
                  Đã chọn <strong>{selectedCount}</strong> kiện
                </span>
                {otherPagesSelectedCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span
                      data-retail-off-page-selected={otherPagesSelectedCount}
                    >
                      {otherPagesSelectedCount} ở trang khác
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <Button
                  aria-label="Bỏ chọn tất cả"
                  presentation="inline"
                  tone="accent-strong"
                  onClick={() => {
                    onClearSelection?.();
                    pageSizeRef.current?.focus();
                  }}
                >
                  Bỏ chọn
                </Button>
              </div>
            )}
          </>
        }
      />
    </ListPaginationFooter>
  );
}
