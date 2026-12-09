/** Customer's seven-track projection; page, query and writes stay feature-owned. */
import { useTable, type ColumnDef } from "@tanstack/react-table";
import { listTableFeatures } from "../../components/list/table/table-features.ts";
import { customerColumns } from "./columns.ts";
import type { Summary } from "./types.ts";

type CustomerColumn = (typeof customerColumns)[number];
export type CustomerColumnKey = CustomerColumn["key"];

const definitions: ColumnDef<typeof listTableFeatures, Summary>[] =
  customerColumns.map((column) => ({
    id: column.key,
    size: column.width,
    enableHiding: false,
  }));

function customerColumnFor(id: string): CustomerColumn {
  const column = customerColumns.find((entry) => entry.key === id);
  if (!column) throw Error(`Unknown Customer column: ${id}`);
  return column;
}

export function useCustomerTable(rows: Summary[]) {
  const table = useTable({
    features: listTableFeatures,
    columns: definitions,
    data: rows,
    getRowId: (row) => row.id,
    manualPagination: true,
    enableRowSelection: false,
    enableSubRowSelection: false,
    enableRowRangeSelection: false,
  });
  const columns = [
    ...table.getStartVisibleLeafColumns(),
    ...table.getCenterVisibleLeafColumns(),
    ...table.getEndVisibleLeafColumns(),
  ].map((column) => customerColumnFor(column.id));
  return { columns, rows: table.getRowModel().rows };
}
