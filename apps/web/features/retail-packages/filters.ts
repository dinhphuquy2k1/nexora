import { parseExactDecimal } from "@nexora/shared/numeric";
import {
  LogisticsStage,
  ShipmentSearchLimits,
  ShipmentSearchOperators,
  ShipmentSearchPresets,
  ShipmentWeightUnit,
  type LogisticsStageCode,
} from "@nexora/shared/shipment";
import { isUuid } from "@nexora/shared/validation";
import type { components } from "@nexora/sdk";

export type SavedConfiguration =
  components["schemas"]["FilterPreferenceDto"]["configuration"];
export type FilterCondition = NonNullable<
  components["schemas"]["ShipmentSearchDto"]["filters"]
>[number];
export type FilterField = keyof typeof ShipmentSearchOperators;
export type FilterOperator =
  (typeof ShipmentSearchOperators)[FilterField][number];
type DateField = Extract<FilterCondition, { operator: "preset" }>["field"];
type DatePreset = (typeof ShipmentSearchPresets)[number];
export const filterGroups = {
  package: "Thông tin kiện hàng",
  customer: "Khách hàng",
  time: "Thời gian",
  cost: "Cân nặng và chi phí",
} as const;
export type FilterGroup = keyof typeof filterGroups;
export const filterFields = {
  trackingCode: { label: "Mã vận đơn", group: "package" },
  productName: { label: "Tên sản phẩm", group: "package" },
  logisticsStage: { label: "Trạng thái vận chuyển", group: "package" },
  customerId: { label: "Khách hàng", group: "customer" },
  hasCustomer: { label: "Trạng thái liên kết khách hàng", group: "customer" },
  originReceivedAt: { label: "Ngày nhập kho gửi", group: "time" },
  originDispatchedAt: { label: "Ngày xuất kho gửi", group: "time" },
  destReceivedAt: { label: "Ngày nhập kho nhận", group: "time" },
  destDispatchedAt: { label: "Ngày xuất kho nhận", group: "time" },
  providerCreatedAt: {
    label: "Ngày tạo đơn tại hãng vận chuyển",
    group: "time",
  },
  lastSyncedAt: { label: "Ngày đồng bộ gần nhất", group: "time" },
  weightKg: { label: "Cân nặng", group: "cost" },
  freightUnitPrice: { label: "Đơn giá vận chuyển", group: "cost" },
} as const satisfies Record<FilterField, { label: string; group: FilterGroup }>;
export const getOperators = (field: FilterField): readonly FilterOperator[] =>
  ShipmentSearchOperators[field];
export const isDateField = (field: FilterField): field is DateField =>
  filterFields[field].group === "time";
export const isPresence = (operator: FilterOperator) =>
  operator === "isPresent" || operator === "isMissing";
export const isSet = (operator: FilterOperator) =>
  operator === "in" || operator === "notIn";
const operatorLabels = {
  contains: "Có chứa",
  notContains: "Không chứa",
  eq: "Bằng",
  neq: "Khác",
  startsWith: "Bắt đầu bằng",
  endsWith: "Kết thúc bằng",
  in: "Thuộc danh sách",
  notIn: "Không thuộc danh sách",
  before: "Trước ngày",
  after: "Sau ngày",
  from: "Từ ngày",
  until: "Đến hết ngày",
  between: "Trong khoảng",
  gt: "Lớn hơn",
  gte: "Lớn hơn hoặc bằng",
  lt: "Nhỏ hơn",
  lte: "Nhỏ hơn hoặc bằng",
  isPresent: "Có dữ liệu",
  isMissing: "Chưa có dữ liệu",
  preset: "Khoảng ngày nhanh",
} satisfies Record<FilterOperator, string>;
export function operatorLabel(field: FilterField, operator: FilterOperator) {
  if (field === "hasCustomer") return "Là";
  if (isDateField(field)) {
    if (operator === "eq") return "Đúng ngày";
    if (operator === "neq") return "Khác ngày";
    if (isPresence(operator)) return `${operatorLabels[operator]} ngày`;
  }
  if (field === "trackingCode" || field === "productName") {
    if (operator === "eq") return "Khớp chính xác";
    if (operator === "neq") return "Không khớp chính xác";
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
const dayMs = 86_400_000;
const dateValue = (iso: string) => new Date(`${iso}T00:00:00Z`);
export const displayDate = (value: string) =>
  value.split("-").reverse().join("/");
export function wireDate(input: string) {
  const parts = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(input.trim());
  if (!parts || parts[3] === "0000") return null;
  const iso = `${parts[3]}-${parts[2]}-${parts[1]}`;
  const date = dateValue(iso);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(iso)
    ? iso
    : null;
}
export function formatPresetRange(preset: DatePreset, now = new Date()) {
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
  const [start, end] = ranges[preset].map((day) =>
    displayDate(new Date(day).toISOString().slice(0, 10)),
  );
  return start === end ? start : `${start} – ${end}`;
}

const validText = (value: string) =>
  value.length > 0 &&
  value.length <= ShipmentSearchLimits.textLength &&
  !/[\0\uD800-\uDFFF]/u.test(value);
export function trackingBatch(input: string) {
  const raw = input
    .split(/[\n\r,\t]+/u)
    .map((value) => value.trim())
    .filter(Boolean);
  const distinct = new Map<string, string>();
  for (const value of raw) {
    const key = value.toLowerCase();
    if (!distinct.has(key)) distinct.set(key, value);
  }
  return { raw, values: [...distinct.values()] };
}
export function preserveTrackingBatch(
  condition: FilterCondition | undefined,
  operator: FilterOperator,
): { field: "trackingCode"; operator: "in" | "notIn"; value: string[] } | null {
  if (
    condition?.field !== "trackingCode" ||
    (operator !== "in" && operator !== "notIn") ||
    !Array.isArray(condition.value) ||
    !condition.value.some((value) => /[\n\r,\t]/u.test(value))
  )
    return null;
  return { field: "trackingCode", operator, value: condition.value };
}
function isStage(value: string): value is LogisticsStageCode {
  return Object.values(LogisticsStage).some((stage) => stage === value);
}
function isPreset(value: string): value is DatePreset {
  return ShipmentSearchPresets.some((preset) => preset === value);
}

export function createCondition(
  field: FilterField,
  operator: FilterOperator,
  first: string,
  last = "",
  selected: readonly string[] = [],
  currency = "",
): FilterCondition | null {
  if (!getOperators(field).includes(operator)) return null;
  if (operator === "isPresent" || operator === "isMissing") {
    if (field === "productName" && operator === "isPresent")
      return { field, operator };
    return isDateField(field) ||
      field === "weightKg" ||
      field === "freightUnitPrice"
      ? { field, operator }
      : null;
  }
  if (field === "hasCustomer")
    return first === "true" || first === "false"
      ? { field, operator: "eq", value: first === "true" }
      : null;
  if (operator === "in" || operator === "notIn") {
    if (field === "trackingCode") {
      const { raw, values } = trackingBatch(first);
      return raw.length &&
        raw.length <= ShipmentSearchLimits.totalValues &&
        values.length <= ShipmentSearchLimits.setValues &&
        raw.every(validText)
        ? { field, operator, value: values }
        : null;
    }
    const value = [...new Set(selected)];
    if (!value.length || value.length > ShipmentSearchLimits.setValues)
      return null;
    if (field === "customerId" && value.every(isUuid))
      return { field, operator, value: value.map((id) => id.toLowerCase()) };
    if (field === "logisticsStage" && value.every(isStage))
      return { field, operator, value };
    return null;
  }
  if (isDateField(field)) {
    if (operator === "preset")
      return isPreset(first) ? { field, operator, value: first } : null;
    const value = wireDate(first);
    if (!value) return null;
    if (operator === "between") {
      const end = wireDate(last);
      return end && end >= value
        ? { field, operator, value: [value, end] }
        : null;
    }
    if (
      operator === "eq" ||
      operator === "neq" ||
      operator === "before" ||
      operator === "after" ||
      operator === "from" ||
      operator === "until"
    )
      return { field, operator, value };
  }
  if (field === "trackingCode" || field === "productName") {
    const value = first.trim();
    if (
      (operator === "eq" ||
        operator === "neq" ||
        operator === "contains" ||
        operator === "notContains" ||
        operator === "startsWith" ||
        operator === "endsWith") &&
      validText(first) &&
      value
    )
      return { field, operator, value };
    return null;
  }
  if (
    (field !== "freightUnitPrice" && field !== "weightKg") ||
    (operator !== "eq" &&
      operator !== "neq" &&
      operator !== "gt" &&
      operator !== "gte" &&
      operator !== "lt" &&
      operator !== "lte" &&
      operator !== "between")
  )
    return null;
  const price = field === "freightUnitPrice";
  const value = first.trim();
  const max = last.trim();
  const amount = parseExactDecimal(value, price ? 18 : 10, price ? 2 : 3);
  const unit = ShipmentWeightUnit.KILOGRAM;
  if (
    amount === null ||
    amount.startsWith("-") ||
    (price && !/^[A-Z]{3}$/u.test(currency))
  )
    return null;
  if (operator === "between") {
    const end = parseExactDecimal(max, price ? 18 : 10, price ? 2 : 3);
    if (
      end === null ||
      end.startsWith("-") ||
      BigInt(end.replace(".", "")) < BigInt(amount.replace(".", ""))
    )
      return null;
    if (field === "weightKg") return { field, operator, value: [value, max] };
    return { field, operator, value: { min: value, max, currency, unit } };
  }
  if (field === "weightKg") return { field, operator, value };
  return { field, operator, value: { amount: value, currency, unit } };
}

function decimalKey(value: string, price: boolean) {
  return parseExactDecimal(value, price ? 18 : 10, price ? 2 : 3) ?? value;
}
export function filterIdentity(condition: FilterCondition): string {
  const { field, operator } = condition;
  if (!("value" in condition)) return JSON.stringify([field, operator]);
  return JSON.stringify([field, operator, filterOperandKey(condition)]);
}
function filterOperandKey(
  condition: Extract<FilterCondition, { value: unknown }>,
) {
  const { field, value } = condition;
  let key: unknown = value;
  if (field === "trackingCode")
    key = Array.isArray(value)
      ? [...new Set(value.map((item) => item.trim().toLowerCase()))].sort()
      : String(value).trim().toLowerCase();
  if (field === "productName" && typeof value === "string")
    key = value
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .replaceAll("đ", "d");
  if (
    (field === "customerId" || field === "logisticsStage") &&
    Array.isArray(value)
  )
    key = [...new Set(value.map((item) => item.toLowerCase()))].sort();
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

export function conditionsContradict(
  left: FilterCondition,
  right: FilterCondition,
): boolean {
  if (left.field !== right.field) return false;
  if (left.operator === "isMissing" || right.operator === "isMissing")
    return left.operator !== right.operator;
  if (!("value" in left) || !("value" in right)) return false;
  if (
    (left.operator === "eq" && right.operator === "neq") ||
    (left.operator === "neq" && right.operator === "eq")
  )
    return (
      JSON.stringify(filterOperandKey(left)) ===
      JSON.stringify(filterOperandKey(right))
    );

  if (
    left.operator === "in" &&
    right.operator === "in" &&
    Array.isArray(left.value) &&
    Array.isArray(right.value)
  ) {
    const rhs = new Set(right.value.map((value) => value.toLowerCase()));
    return left.value.every((value) => !rhs.has(value.toLowerCase()));
  }
  const included =
    left.operator === "in" ? left : right.operator === "in" ? right : null;
  const excluded =
    left.operator === "notIn"
      ? left
      : right.operator === "notIn"
        ? right
        : null;
  if (
    included &&
    excluded &&
    Array.isArray(included.value) &&
    Array.isArray(excluded.value)
  ) {
    const blocked = new Set(excluded.value.map((value) => value.toLowerCase()));
    return included.value.every((value) => blocked.has(value.toLowerCase()));
  }

  const lo =
    left.operator === "gt" || left.operator === "gte"
      ? left
      : right.operator === "gt" || right.operator === "gte"
        ? right
        : null;
  const hi =
    left.operator === "lt" || left.operator === "lte"
      ? left
      : right.operator === "lt" || right.operator === "lte"
        ? right
        : null;
  if (
    lo?.field === "weightKg" &&
    hi?.field === "weightKg" &&
    typeof lo.value === "string" &&
    typeof hi.value === "string"
  ) {
    const min = BigInt(decimalKey(lo.value, false).replace(".", ""));
    const max = BigInt(decimalKey(hi.value, false).replace(".", ""));
    return (
      min > max ||
      (min === max && (lo.operator === "gt" || hi.operator === "lt"))
    );
  }
  return false;
}
export function filterLimitsError(conditions: readonly FilterCondition[]) {
  if (conditions.length > ShipmentSearchLimits.conditions)
    return `Tối đa ${ShipmentSearchLimits.conditions} điều kiện lọc.`;
  const ids = new Set<string>();
  let operands = 0;
  for (const condition of conditions) {
    const id = filterIdentity(condition);
    if (ids.has(id)) return "Điều kiện này đã được áp dụng.";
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
    ? `Tối đa ${ShipmentSearchLimits.totalValues} giá trị cho tất cả điều kiện.`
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
  if (condition.operator === "preset") display = presetLabels[condition.value];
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
  return `${filterFields[field].label} · ${label} ${display}${field === "weightKg" ? " kg" : ""}`;
}
