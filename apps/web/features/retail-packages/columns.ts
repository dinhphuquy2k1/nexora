/**
 * Retail Packages — column configuration and status tab definitions.
 *
 * These are presentation-layer constants. They define what columns exist and
 * which status tabs are available in the retail packages list view.
 * No persisted domain vocabulary is defined here.
 */

import type { ColumnConfig } from "./types.ts";

/** All available columns in the retail packages table. */
export const RETAIL_PACKAGE_COLUMNS: readonly ColumnConfig[] = [
  {
    id: "trackingCode",
    width: 184,
    basic: true,
    label: "MÃ VẬN ĐƠN",
    defaultVisible: true,
    required: true,
    align: "left",
  },
  {
    id: "actions",
    width: 76,
    basic: true,
    label: "THAO TÁC",
    defaultVisible: true,
    align: "center",
  },
  {
    id: "customer",
    width: 210,
    basic: true,
    label: "KHÁCH HÀNG",
    defaultVisible: true,
    align: "left",
  },
  {
    id: "carrier",
    width: 170,
    basic: true,
    label: "HÃNG VẬN CHUYỂN",
    defaultVisible: false,
    align: "left",
  },
  {
    id: "productName",
    width: 180,
    basic: true,
    label: "TÊN SẢN PHẨM",
    defaultVisible: true,
    align: "left",
  },
  {
    id: "originWarehouseDate",
    width: 110,
    basic: false,
    label: "NHẬP KHO GỬI",
    defaultVisible: true,
    align: "center",
  },
  {
    id: "originWarehouseExportDate",
    width: 110,
    basic: false,
    label: "XUẤT KHO GỬI",
    defaultVisible: true,
    align: "center",
  },
  {
    id: "destWarehouseDate",
    width: 132,
    basic: false,
    label: "NHẬP KHO NHẬN",
    defaultVisible: true,
    align: "center",
  },
  {
    id: "destWarehouseExportDate",
    width: 130,
    basic: false,
    label: "XUẤT KHO NHẬN",
    defaultVisible: true,
    align: "center",
  },
  {
    id: "weightKg",
    width: 125,
    basic: true,
    label: "CÂN NẶNG (KG)",
    defaultVisible: true,
    align: "right",
  },
  {
    id: "freightUnitPrice",
    width: 95,
    basic: false,
    label: "ĐƠN GIÁ",
    defaultVisible: true,
    align: "right",
  },
  {
    id: "domesticShipCNY",
    width: 100,
    basic: false,
    label: "SHIP NỘI ĐỊA",
    defaultVisible: true,
    align: "right",
  },
  {
    id: "valueCNY",
    width: 95,
    basic: false,
    label: "GIÁ TRỊ (¥)",
    defaultVisible: true,
    align: "right",
  },
  {
    id: "packageCount",
    width: 75,
    basic: false,
    label: "SỐ KIỆN",
    defaultVisible: true,
    align: "center",
  },
  {
    id: "itemCount",
    width: 70,
    basic: false,
    label: "SỐ SP",
    defaultVisible: true,
    align: "center",
  },
  {
    id: "hasInsurance",
    width: 80,
    basic: false,
    label: "BẢO HIỂM",
    defaultVisible: true,
    align: "center",
  },
  {
    id: "hasInspection",
    width: 80,
    basic: false,
    label: "KIỂM ĐẾM",
    defaultVisible: true,
    align: "center",
  },
  {
    id: "hasWoodenCrate",
    width: 80,
    basic: false,
    label: "ĐÓNG GỖ",
    defaultVisible: true,
    align: "center",
  },
  {
    id: "hasBubbleWrap",
    width: 80,
    basic: false,
    label: "BỌT KHÍ",
    defaultVisible: true,
    align: "center",
  },
  {
    id: "status",
    width: 150,
    basic: true,
    label: "TRẠNG THÁI",
    defaultVisible: true,
    align: "center",
  },
  {
    id: "totalAmountVND",
    width: 120,
    basic: true,
    label: "TỔNG TIỀN",
    defaultVisible: true,
    align: "right",
  },
] as const;

/** Default column visibility derived from column definitions. */
export const DEFAULT_COLUMN_VISIBILITY: Record<string, boolean> =
  Object.fromEntries(
    RETAIL_PACKAGE_COLUMNS.map((col) => [col.id, col.defaultVisible]),
  );

export { STATUS_TABS, STATUS_LABELS } from "./presentation.ts";

/** Default page size for the retail packages list (10). */
export const PAGE_SIZE = 10;

/** Page size choices supported by the pagination selector. */
export const PAGE_SIZE_OPTIONS = [5, 10, 20, 50, 100] as const;

export function columnPreset(
  preset: "all" | "basic" | "default",
): Record<string, boolean> {
  return Object.fromEntries(
    RETAIL_PACKAGE_COLUMNS.map((c) => [
      c.id,
      !!c.required ||
        preset === "all" ||
        (preset === "basic" ? !!c.basic : c.defaultVisible),
    ]),
  );
}
export function visibleColumns(visibility: Record<string, boolean>) {
  return RETAIL_PACKAGE_COLUMNS.filter(
    (c) => c.required || (visibility[c.id] ?? c.defaultVisible),
  );
}
export function searchColumns(search: string) {
  const q = search.trim().toLocaleLowerCase("vi");
  return RETAIL_PACKAGE_COLUMNS.filter((c) =>
    c.label.toLocaleLowerCase("vi").includes(q),
  );
}
