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
    enableRowSelection: false,
    enableSubRowSelection: false,
    enableRowRangeSelection: false,
  });
  const visible = table.getVisibleLeafColumns();
  const columns = useMemo(
    () => visible.map(({ id }) => customerColumnFor(id)),
    [visible],
  );
  // The controller supplies an accepted server page in API order.
  return { columns, rows: table.getCoreRowModel().rows };
}
