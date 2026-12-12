import { ListPaginationFooter } from "../../components/list/ListPaginationFooter.tsx";
import listLayout from "../../components/list/ListLayout.module.css";
import { Button, Pager, Select } from "@nexora/ui";
import {
  ChevronsLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
} from "lucide-react";
import type { CustomerPage, Query, Stats } from "./types.ts";
import { derivePaginationModel } from "./pagination.ts";

export function CustomerPagination({
  pagination,
  stats,
  query,
  rowCount,
  selected = 0,
  selectedHere,
  onClearSelection,
  onQuery,
  loading,
}: {
  pagination?: CustomerPage["pagination"];
  stats?: Stats;
  query: Query;
  rowCount: number;
  selected?: number;
  selectedHere?: number;
  onClearSelection?: () => void;
  onQuery: (patch: Partial<Query>) => void;
  loading: boolean;
}) {
  const model = derivePaginationModel({
    query,
    pagination,
    stats,
    rowCount,
    loading,
  });

  return (
    <ListPaginationFooter>
      <Pager
        page={model.page}
        pages={model.pages}
        targets={{
          first: 1,
          previous: Math.max(1, model.page - 1),
          next: model.page + 1,
          last: model.totalPages,
        }}
        disabled={{
          first: !model.canFirst,
          previous: !model.canPrev,
          numbers: loading || !model.isAuthoritative,
          next: !model.canNext,
          last: !model.canLast,
        }}
        onPage={(page) => onQuery({ page })}
        labels={{
          navigation: "Phân trang khách hàng",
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
              <span>Hiển thị</span>
              <strong className={listLayout.paginationRange}>
                {model.summaryRange}
              </strong>
              <span>/</span>
              <strong className={listLayout.paginationRange}>
                {model.summaryTotal}
              </strong>
              <span>khách hàng</span>
            </div>
            {selected > 0 && (
              <div className={listLayout.paginationSummary}>
                <span data-customer-selected-count={selected}>
                  Đã chọn {selected} khách hàng
                </span>
                {selectedHere !== undefined && selected > selectedHere && (
                  <small>{selected - selectedHere} ngoài trang này</small>
                )}
                <Button presentation="inline" onClick={onClearSelection}>
                  Bỏ chọn
                </Button>
              </div>
            )}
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
                aria-label="Số dòng mỗi trang"
                value={model.pageSize}
                onChange={(e) =>
                  onQuery({ pageSize: Number(e.target.value), page: 1 })
                }
              >
                {[5, 10, 20, 50, 100].map((n) => (
                  <option key={n} value={n}>
                    {n} / trang
                  </option>
                ))}
              </Select>
            </label>
          </>
        }
      />
    </ListPaginationFooter>
  );
}
