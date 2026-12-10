import {
  useTable,
  type ColumnDef,
  type OnChangeFn,
  type RowSelectionState,
} from "@tanstack/react-table";
import { isUuid } from "@nexora/shared/validation";
import { listTableFeatures } from "../../components/list/table/table-features.ts";
import type { RetailRow } from "./types.ts";

const columns: ColumnDef<typeof listTableFeatures, RetailRow>[] = [];
export const emptyRetailRowSelection: RowSelectionState = {};

export function useRetailTable(
  rows: readonly RetailRow[],
  rowSelection: RowSelectionState,
  onRowSelectionChange: OnChangeFn<RowSelectionState> | undefined,
) {
  return useTable({
    features: listTableFeatures,
    columns,
    data: rows,
    getRowId: (row) => row.id,
    state: { rowSelection },
    onRowSelectionChange,
    enableRowSelection: (row) => isUuid(row.id),
    enableSubRowSelection: false,
    enableRowRangeSelection: false,
  });
}
