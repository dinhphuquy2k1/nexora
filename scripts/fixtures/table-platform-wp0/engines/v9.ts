import {
  columnOrderingFeature,
  columnPinningFeature,
  columnResizingFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  tableFeatures,
  useTable,
  type ColumnDef,
} from "table-v9";
import {
  columns,
  MAX_WIDTH,
  MIN_WIDTH,
  PAGE_SIZE,
  TOTAL,
  stateField,
  type Engine,
  type EngineOptions,
  type Parcel,
} from "./model";

export const engineName = "v9";
const features = tableFeatures({
  columnVisibilityFeature,
  columnOrderingFeature,
  columnPinningFeature,
  columnSizingFeature,
  columnResizingFeature,
  rowSelectionFeature,
  rowPaginationFeature,
});
const definitions: ColumnDef<typeof features, Parcel>[] = columns.map(
  ({ id, width }) => ({
    id,
    size: width,
    enableHiding: id !== "trackingCode",
    ...(id === "trackingCode"
      ? { minSize: MIN_WIDTH, maxSize: MAX_WIDTH }
      : {}),
  }),
);

export function useEngine({
  rows,
  layout,
  selection,
  selectionEnabled,
  select,
  setLayout,
  pageIndex,
}: EngineOptions): Engine {
  const table = useTable({
    features,
    columns: definitions,
    data: rows,
    getRowId: (row) => row.id,
    enableRowSelection: (row) => selectionEnabled && row.original.eligible,
    enableSubRowSelection: false,
    enableRowRangeSelection: false,
    manualPagination: true,
    rowCount: TOTAL,
    columnResizeMode: "onEnd",
    state: {
      pagination: { pageSize: PAGE_SIZE, pageIndex },
      rowSelection: selection,
      columnVisibility: layout.visibility,
      columnOrder: layout.order,
      columnSizing: layout.sizing,
      columnPinning: layout.pinning,
    },
    onRowSelectionChange: select,
    onColumnVisibilityChange: stateField(setLayout, "visibility"),
    onColumnOrderChange: stateField(setLayout, "order"),
    onColumnSizingChange: stateField(setLayout, "sizing"),
    onColumnPinningChange: stateField(setLayout, "pinning"),
  });
  const visible = [
    ...table.getStartVisibleLeafColumns(),
    ...table.getCenterVisibleLeafColumns(),
    ...table.getEndVisibleLeafColumns(),
  ];
  const resize = table
    .getFlatHeaders()
    .find((header) => header.column.id === "trackingCode")
    ?.getResizeHandler();
  return {
    columns: visible.map((column) => {
      const pin = column.getIsPinned();
      let offset = 0;
      if (pin === "start") offset = column.getStart(pin);
      if (pin === "end") offset = column.getAfter(pin);
      return { id: column.id, width: column.getSize(), pin, offset };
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
