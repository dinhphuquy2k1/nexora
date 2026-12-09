import type { Dispatch, MouseEvent, SetStateAction, TouchEvent } from "react";
import { retailColumns } from "./registry";

export type Parcel = {
  id: string;
  tracking: string;
  eligible: boolean;
  values: Record<string, string>;
};
export type Selection = Record<string, true>;
export type SelectionInput = Record<string, boolean>;
export type SelectionUpdate =
  | SelectionInput
  | ((previous: Selection) => SelectionInput);
export type Update<T> = T | ((previous: T) => T);
export type Pin = "start" | "end";
export type Layout = {
  visibility: Record<string, boolean>;
  order: string[];
  sizing: Record<string, number>;
  pinning: Record<Pin, string[]>;
};
export type EngineOptions = {
  rows: Parcel[];
  selection: Selection;
  select: (update: SelectionUpdate) => void;
  selectionEnabled: boolean;
  pageIndex: number;
  layout: Layout;
  setLayout: Dispatch<SetStateAction<Layout>>;
};
export type Engine = {
  columns: { id: string; width: number; pin: Pin | false; offset: number }[];
  rows: {
    id: string;
    data: Parcel;
    checked: boolean;
    selectable: boolean;
    toggle: (event: unknown) => void;
  }[];
  rawAll: boolean;
  rawSome: boolean;
  selectedModelSize: number;
  rowCount: number;
  togglePage: (event: unknown) => void;
  hideTracking: () => void;
  resize: (event: MouseEvent<HTMLElement> | TouchEvent<HTMLElement>) => void;
};
export const PAGE_SIZE = 10;
export const TOTAL = 9007199254740000;
export const MIN_WIDTH = 120;
export const MAX_WIDTH = 350;
export const columns = [
  {
    id: "selection",
    width: 42,
    basic: true,
    label: "Chọn",
    defaultVisible: true,
    required: true,
  },
  ...retailColumns,
];
export const byId = Object.fromEntries(
  columns.map((column) => [column.id, column]),
);
export const preset = (key: "all" | "basic" | "default") =>
  Object.fromEntries(
    columns.map((column) => [
      column.id,
      ("required" in column && column.required) ||
        key === "all" ||
        (key === "basic" ? column.basic : column.defaultVisible),
    ]),
  );
export const defaultLayout = (): Layout => ({
  visibility: preset("default"),
  order: columns.map(({ id }) => id),
  sizing: {},
  pinning: { start: ["selection", "index", "trackingCode"], end: [] },
});

export function apply<T>(update: Update<T>, state: T): T {
  return typeof update === "function"
    ? (update as (previous: T) => T)(state)
    : update;
}
export function stateField<K extends keyof Layout>(
  setLayout: EngineOptions["setLayout"],
  key: K,
) {
  return (update: Update<Layout[K]>) =>
    setLayout((current) => ({
      ...current,
      [key]: apply(update, current[key]),
    }));
}

const products = [
  "Áo khoác mùa đông",
  "Robot hút bụi",
  "Giày thể thao",
  "Balo du lịch",
  "Bộ linh kiện điện tử",
];
const customers = [
  "Nguyễn Thị Lan",
  "Lê Minh Anh",
  "Chưa liên kết",
  "Trần Hoàng Long",
];
function makePage(page: number) {
  return Array.from({ length: PAGE_SIZE }, (_, index): Parcel => {
    const sequence = page * 1000 + index + 1;
    const tracking = `WP0-${sequence}`;
    return {
      id: `00000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`,
      tracking,
      eligible: index !== 1,
      values: {
        index: String(index + 1),
        trackingCode: tracking,
        customer: customers[index % customers.length],
        carrier: "Hãng thử nghiệm",
        productName: products[index % products.length],
        originWarehouseDate: "09/12/2026",
        originWarehouseExportDate: "10/12/2026",
        destWarehouseDate: "12/12/2026",
        weightKg: "9007199254740993.015",
        freightUnitPrice: "11.50",
        domesticShipCNY: "18.05",
        valueCNY: "52.10",
        packageCount: "1",
        itemCount: "2",
        totalAmountVND: "123456.78",
        status: "Đã về kho nhận",
      },
    };
  });
}
export const PAGES = [makePage(1), makePage(2)];
export const FILTERED = PAGES[0].slice(4);
export const EMPTY: Parcel[] = [];
