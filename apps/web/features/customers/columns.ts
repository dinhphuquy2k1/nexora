/** Table tracks shared by the header, loaded rows and skeleton. */
export const customerColumns = [
  { key: "selection", label: "CHỌN", width: 44 },
  { key: "customer", label: "KHÁCH HÀNG", width: 216, flexible: true },
  { key: "contact", label: "LIÊN HỆ", width: 216, flexible: true },
  { key: "packages", label: "KIỆN HÀNG", width: 112 },
  { key: "addresses", label: "ĐỊA CHỈ", width: 96 },
  { key: "status", label: "TRẠNG THÁI", width: 144 },
  { key: "actions", label: "THAO TÁC", width: 116 },
] as const;

export const customerTableMinWidth = customerColumns.reduce(
  (total, column) => total + column.width,
  0,
);
