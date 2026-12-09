/** Customer's seven-track projection; page, query and writes stay feature-owned. */
import { useMemo } from "react";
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
  const start = table.getStartVisibleLeafColumns();
  const center = table.getCenterVisibleLeafColumns();
  const end = table.getEndVisibleLeafColumns();
  const columns = useMemo(
    () => [...start, ...center, ...end].map(({ id }) => customerColumnFor(id)),
    [start, center, end],
  );
  return { columns, rows: table.getRowModel().rows };
}
