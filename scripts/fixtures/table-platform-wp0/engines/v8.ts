import { getCoreRowModel, useReactTable, type ColumnDef } from "table-v8";
import {
  columns,
  MAX_WIDTH,
  MIN_WIDTH,
  PAGE_SIZE,
  TOTAL,
  apply,
  stateField,
  type Engine,
  type EngineOptions,
  type Parcel,
  type Pin,
} from "./model";

export const engineName = "v8";
const definitions: ColumnDef<Parcel>[] = columns.map(({ id, width }) => ({
  id,
  size: width,
  enableHiding: id !== "trackingCode",
  ...(id === "trackingCode" ? { minSize: MIN_WIDTH, maxSize: MAX_WIDTH } : {}),
}));

export function useEngine({
  rows,
  layout,
  selection,
  selectionEnabled,
  select,
  setLayout,
  pageIndex,
}: EngineOptions): Engine {
  const table = useReactTable({
    columns: definitions,
    data: rows,
    getRowId: (row) => row.id,
    getCoreRowModel: getCoreRowModel(),
    enableRowSelection: (row) => selectionEnabled && row.original.eligible,
    enableSubRowSelection: false,
    manualPagination: true,
    rowCount: TOTAL,
    columnResizeMode: "onEnd",
    state: {
      pagination: { pageSize: PAGE_SIZE, pageIndex },
      rowSelection: selection,
      columnVisibility: layout.visibility,
      columnOrder: layout.order,
      columnSizing: layout.sizing,
      columnPinning: { left: layout.pinning.start, right: layout.pinning.end },
    },
    onRowSelectionChange: select,
    onColumnVisibilityChange: stateField(setLayout, "visibility"),
    onColumnOrderChange: stateField(setLayout, "order"),
    onColumnSizingChange: stateField(setLayout, "sizing"),
    onColumnPinningChange: (update) =>
      setLayout((current) => {
        const { left = [], right = [] } = apply(update, {
          left: current.pinning.start,
          right: current.pinning.end,
        });
        return { ...current, pinning: { start: left, end: right } };
      }),
  });
  const visible = [
    ...table.getLeftVisibleLeafColumns(),
    ...table.getCenterVisibleLeafColumns(),
    ...table.getRightVisibleLeafColumns(),
  ];
  const resize = table
    .getFlatHeaders()
    .find((header) => header.column.id === "trackingCode")
    ?.getResizeHandler();
  return {
    columns: visible.map((column) => {
      const position = column.getIsPinned();
      const pins: Record<string, Pin> = { left: "start", right: "end" };
      let offset = 0;
      if (position === "left") offset = column.getStart(position);
      if (position === "right") offset = column.getAfter(position);
      return {
        id: column.id,
        width: column.getSize(),
        pin: position ? pins[position] : false,
        offset,
      };
    }),
    rows: table.getRowModel().rows.map((row) => ({
      id: row.id,
      data: row.original,
      selectable: row.getCanSelect(),
      checked: row.getIsSelected(),
      toggle: row.getToggleSelectedHandler(),
    })),
    selectedModelSize: table.getSelectedRowModel().rows.length,
    rawAll: table.getIsAllPageRowsSelected(),
    rawSome: table.getIsSomePageRowsSelected(),
    togglePage: table.getToggleAllPageRowsSelectedHandler(),
    rowCount: table.getRowCount(),
    hideTracking: () =>
      table.getColumn("trackingCode")?.toggleVisibility(false),
    resize: (event) => resize?.(event),
  };
}
