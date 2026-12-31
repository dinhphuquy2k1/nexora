import {
  ShipmentSearchOperator as Op,
  ShipmentSearchLimits,
  ShipmentWeightUnit,
  type LogisticsStageCode,
} from "@nexora/shared/shipment";
import {
  filterFields,
  isDateField,
  isPresence,
  isSet,
  displayDate,
  dateValue,
  decimalKey,
  trackingKey,
  productKey,
  type DatePreset,
  type FilterCondition,
  type FilterField,
  type FilterOperator,
  type FilterIssue,
} from "./filter-values.ts";
export * from "./filter-values.ts";
const operatorLabels = {
  [Op.CONTAINS]: "Có chứa",
  [Op.NOT_CONTAINS]: "Không chứa",
  [Op.EQ]: "Bằng",
  [Op.NEQ]: "Khác",
  [Op.STARTS_WITH]: "Bắt đầu bằng",
  [Op.ENDS_WITH]: "Kết thúc bằng",
  [Op.IN]: "Thuộc danh sách",
  [Op.NOT_IN]: "Không thuộc danh sách",
  [Op.BEFORE]: "Trước ngày",
  [Op.AFTER]: "Sau ngày",
  [Op.FROM]: "Từ ngày",
  [Op.UNTIL]: "Đến hết ngày",
  [Op.BETWEEN]: "Trong khoảng",
  [Op.GT]: "Lớn hơn",
  [Op.GTE]: "Lớn hơn hoặc bằng",
  [Op.LT]: "Nhỏ hơn",
  [Op.LTE]: "Nhỏ hơn hoặc bằng",
  [Op.IS_PRESENT]: "Có dữ liệu",
  [Op.IS_MISSING]: "Chưa có dữ liệu",
  [Op.PRESET]: "Khoảng ngày nhanh",
} satisfies Record<FilterOperator, string>;
export function operatorLabel(field: FilterField, operator: FilterOperator) {
  if (field === "hasCustomer") return "Là";
  if (isDateField(field)) {
    if (operator === Op.EQ) return "Đúng ngày";
    if (operator === Op.NEQ) return "Khác ngày";
    if (isPresence(operator)) return `${operatorLabels[operator]} ngày`;
  }
  if (field === "trackingCode" || field === "productName") {
    if (operator === Op.EQ) return "Khớp chính xác";
    if (operator === Op.NEQ) return "Không khớp chính xác";
  }
  return operatorLabels[operator];
}
export const stageLabels = {
  TO_ORIGIN_WAREHOUSE: "Đang đến kho gửi",
  AT_ORIGIN_WAREHOUSE: "Đã về kho gửi",
  TO_DEST_WAREHOUSE: "Đang về kho nhận",
  AT_DEST_WAREHOUSE: "Đã về kho nhận",
  DELIVERED: "Đã giao hàng",
  UNKNOWN: "Chưa xác định",
} satisfies Record<LogisticsStageCode, string>;
export const presetLabels = {
  today: "Hôm nay",
  yesterday: "Hôm qua",
  last7Days: "7 ngày qua",
  last30Days: "30 ngày qua",
  thisWeek: "Tuần này",
  lastWeek: "Tuần trước",
  thisMonth: "Tháng này",
  lastMonth: "Tháng trước",
} satisfies Record<DatePreset, string>;

const vietnamDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export const dayMs = 86_400_000;
export function presetDays(preset: DatePreset, now: Date) {
  const today = dateValue(vietnamDate.format(now));
  const monday = today.getTime() - ((today.getUTCDay() + 6) % 7) * dayMs;
  const month = (delta: number) =>
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + delta, 1);
  const date = today.getTime();
  const ranges: Record<DatePreset, [number, number]> = {
    today: [date, date],
    yesterday: [date - dayMs, date - dayMs],
    last7Days: [date - 6 * dayMs, date],
    last30Days: [date - 29 * dayMs, date],
    thisWeek: [monday, monday + 6 * dayMs],
    lastWeek: [monday - 7 * dayMs, monday - dayMs],
    thisMonth: [month(0), month(1) - dayMs],
    lastMonth: [month(-1), month(0) - dayMs],
  };
  return ranges[preset];
}
export function formatPresetRange(preset: DatePreset, now: Date) {
  const [start, end] = presetDays(preset, now).map((day) =>
    displayDate(new Date(day).toISOString().slice(0, 10)),
  );
  return start === end ? start : `${start} – ${end}`;
}

export function filterIdentity(condition: FilterCondition): string {
  const { field, operator } = condition;
  if (!("value" in condition)) return JSON.stringify([field, operator]);
  return JSON.stringify([field, operator, filterOperandKey(condition)]);
}
// Count canonical members without splitting or rewriting stored literals.
export function filterSetKeys(field: FilterField, values: readonly string[]) {
  return new Set(
    values.map(
      field === "trackingCode" ? trackingKey : (item) => item.toLowerCase(),
    ),
  );
}
function filterOperandKey(
  condition: Extract<FilterCondition, { value: unknown }>,
) {
  const { field, value } = condition;
  let key: unknown = value;
  if (field === "trackingCode")
    key = Array.isArray(value)
      ? [...filterSetKeys(field, value)].sort()
      : trackingKey(String(value));
  if (field === "productName" && typeof value === "string")
    key = productKey(value);
  if (
    (field === "customerId" || field === "logisticsStage") &&
    Array.isArray(value)
  )
    key = [...filterSetKeys(field, value)].sort();
  if (field === "weightKg")
    key = Array.isArray(value)
      ? value.map((part) => decimalKey(part, false))
      : decimalKey(String(value), false);
  if (
    field === "freightUnitPrice" &&
    typeof value === "object" &&
    !Array.isArray(value)
  )
    key =
      "amount" in value
        ? [decimalKey(value.amount, true), value.currency, value.unit]
        : [
            decimalKey(value.min, true),
            decimalKey(value.max, true),
            value.currency,
            value.unit,
          ];
  return key;
}

export function filterLimitsError(
  conditions: readonly FilterCondition[],
): FilterIssue | undefined {
  if (conditions.length > ShipmentSearchLimits.conditions)
    return {
      code: "conditionLimit",
      target: "form",
      max: ShipmentSearchLimits.conditions,
      actual: conditions.length,
    };
  const ids = new Set<string>();
  let operands = 0;
  for (const condition of conditions) {
    const id = filterIdentity(condition);
    if (ids.has(id)) return { code: "duplicate", target: "form" };
    ids.add(id);
    if (!("value" in condition)) continue;
    const value = condition.value;
    operands += Array.isArray(value)
      ? value.length
      : typeof value === "object"
        ? Object.keys(value).length
        : 1;
  }
  return operands > ShipmentSearchLimits.totalValues
    ? {
        code: "operandLimit",
        target: "form",
        max: ShipmentSearchLimits.totalValues,
        actual: operands,
      }
    : undefined;
}

// Mirrors the documented API transport cap for client-side feedback before dispatch.
export function shipmentJsonFits(body: object) {
  return (
    new TextEncoder().encode(JSON.stringify(body)).byteLength <= 100 * 1024
  );
}
export function filterSummary(condition: FilterCondition): string {
  const { field, operator } = condition;
  const label = operatorLabel(field, operator);
  if (!("value" in condition)) return `${filterFields[field].label} · ${label}`;
  const value = condition.value;
  let display: string;
  if (condition.operator === Op.PRESET) display = presetLabels[condition.value];
  else if (Array.isArray(value) && isSet(operator))
    display = `${value.length} giá trị`;
  else if (Array.isArray(value))
    display = value
      .map((item) => (isDateField(field) ? displayDate(item) : item))
      .join(" – ");
  else if (typeof value === "object")
    display = `${"amount" in value ? value.amount : `${value.min} – ${value.max}`} ${value.currency}/${value.unit}`;
  else if (typeof value === "boolean")
    display = value ? "Đã liên kết" : "Chưa liên kết";
  else display = isDateField(field) ? displayDate(value) : value;
  return `${filterFields[field].label} · ${label} ${display}${field === "weightKg" ? " " + ShipmentWeightUnit.KILOGRAM : ""}`;
}
