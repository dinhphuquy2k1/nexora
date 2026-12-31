import { isDecimalString, parseExactDecimal } from "@nexora/shared/numeric";
import {
  ShipmentSearchOperator as Op,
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
export type DatePreset = (typeof ShipmentSearchPresets)[number];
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
  operator === Op.IS_PRESENT || operator === Op.IS_MISSING;
export const isSet = (operator: FilterOperator) =>
  operator === Op.IN || operator === Op.NOT_IN;
export const isEqualityOperator = (operator: FilterOperator) =>
  operator === Op.EQ || operator === Op.NEQ;
export const dateValue = (iso: string) => new Date(`${iso}T00:00:00Z`);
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
export function trackingBatch(input: string) {
  const raw = input
    .split(/[\n\r,\t]+/u)
    .map((value) => value.trim())
    .filter(Boolean);
  const distinct = new Map<string, string>();
  for (const value of raw) {
    const key = trackingKey(value);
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
    !isSet(operator) ||
    !Array.isArray(condition.value) ||
    !condition.value.some((value) => /[\n\r,\t]/u.test(value))
  )
    return null;
  return { field: "trackingCode", operator, value: condition.value };
}
export function isStage(value: string): value is LogisticsStageCode {
  return Object.values(LogisticsStage).some((stage) => stage === value);
}
export function isPreset(value: string): value is DatePreset {
  return ShipmentSearchPresets.some((preset) => preset === value);
}

export const trackingKey = (value: string) => value.trim().toLowerCase();
export const productKey = (value: string) =>
  trackingKey(value)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("đ", "d");
export const decimalPolicy = {
  weightKg: { precision: 10, scale: 3 },
  freightUnitPrice: { precision: 18, scale: 2 },
} as const;
type NumericField = keyof typeof decimalPolicy;
export function filterDecimal(value: unknown, field: NumericField) {
  const { precision, scale } = decimalPolicy[field];
  return parseExactDecimal(value, precision, scale);
}
export function decimalKey(value: string, price: boolean) {
  return filterDecimal(value, price ? "freightUnitPrice" : "weightKg") ?? value;
}
export const units = (canonical: string) => BigInt(canonical.replace(".", ""));

export type IssueTarget =
  | "field"
  | "operator"
  | "first"
  | "last"
  | "selected"
  | "currency"
  | "form";
export type FilterIssue = {
  code:
    | "field"
    | "operator"
    | "required"
    | "invalidText"
    | "textLength"
    | "negative"
    | "precision"
    | "scale"
    | "decimal"
    | "currency"
    | "order"
    | "date"
    | "preset"
    | "boolean"
    | "uuid"
    | "stage"
    | "setLimit"
    | "pasteLimit"
    | "conditionLimit"
    | "duplicate"
    | "operandLimit"
    | "stale"
    | "linkage"
    | "budget";
  target: IssueTarget;
  max?: number;
  actual?: number;
  position?: number;
};
export type DraftResult =
  | { ok: true; condition: FilterCondition }
  | { ok: false; issues: FilterIssue[] };
function fail(
  code: FilterIssue["code"],
  target: IssueTarget,
  params: Pick<FilterIssue, "max" | "actual" | "position"> = {},
) {
  return { ok: false as const, issues: [{ code, target, ...params }] };
}
const valid = (condition: FilterCondition): DraftResult => ({
  ok: true,
  condition,
});
function textFailure(value: string, position?: number) {
  if (!value.trim()) return fail("required", "first", { position });
  if (/[\0\uD800-\uDFFF]/u.test(value))
    return fail("invalidText", "first", { position });
  const max = ShipmentSearchLimits.textLength;
  if (value.length > max)
    return fail("textLength", "first", { position, max, actual: value.length });
}
function numericValue(
  field: NumericField,
  input: string,
  target: "first" | "last",
) {
  const value = input.trim();
  if (!value) return fail("required", target);
  const { precision, scale } = decimalPolicy[field];
  const canonical = filterDecimal(value, field);
  if (canonical === null) {
    if (!isDecimalString(value)) return fail("decimal", target);
    const digits = value.split(".")[1]?.length ?? 0;
    if (digits > scale)
      return fail("scale", target, { max: scale, actual: digits });
    return fail("precision", target, {
      max: precision - scale,
      actual: value.replace(/^-/, "").split(".")[0]!.length,
    });
  }
  if (canonical.startsWith("-")) return fail("negative", target);
  return { ok: true as const, value, canonical };
}
export function validCurrency(value: string) {
  return /^[A-Z]{3}$/.test(value);
}
function numericDraft(
  field: NumericField,
  operator: FilterOperator,
  first: string,
  last: string,
  currency: string,
): DraftResult {
  const start = numericValue(field, first, "first");
  const unit = ShipmentWeightUnit.KILOGRAM;
  const end =
    operator === Op.BETWEEN ? numericValue(field, last, "last") : undefined;
  const issues: FilterIssue[] = [];
  if (!start.ok) issues.push(...start.issues);
  if (field === "freightUnitPrice" && !validCurrency(currency))
    issues.push({
      code: currency.trim() ? "currency" : "required",
      target: "currency",
    });
  if (end && !end.ok) issues.push(...end.issues);
  if (!start.ok || issues.length) return { ok: false, issues };
  if (operator === Op.BETWEEN && end?.ok) {
    if (units(end.canonical) < units(start.canonical))
      return fail("order", "last");
    if (field === "weightKg")
      return valid({ field, operator, value: [start.value, end.value] });
    return valid({
      field,
      operator,
      value: { min: start.value, max: end.value, currency, unit },
    });
  }
  if (
    !isEqualityOperator(operator) &&
    operator !== Op.GT &&
    operator !== Op.GTE &&
    operator !== Op.LT &&
    operator !== Op.LTE
  )
    return fail("operator", "operator");
  if (field === "weightKg")
    return valid({ field, operator, value: start.value });
  return valid({
    field,
    operator,
    value: { amount: start.value, currency, unit },
  });
}
function setDraft(
  field: FilterField,
  operator: "in" | "notIn",
  first: string,
  selected: readonly string[],
): DraftResult {
  const max = ShipmentSearchLimits.setValues;
  if (field === "trackingCode") {
    const { raw, values } = trackingBatch(first);
    if (!raw.length) return fail("required", "first");
    if (raw.length > ShipmentSearchLimits.totalValues)
      return fail("pasteLimit", "first", {
        max: ShipmentSearchLimits.totalValues,
        actual: raw.length,
      });
    for (const [i, item] of raw.entries()) {
      const failure = textFailure(item, i + 1);
      if (failure) return failure;
    }
    if (values.length > max)
      return fail("setLimit", "first", { max, actual: values.length });
    return valid({ field, operator, value: values });
  }
  if (!selected.length) return fail("required", "selected");
  if (field === "customerId" && !selected.every(isUuid))
    return fail("uuid", "selected");
  const value = [
    ...new Set(
      field === "customerId"
        ? selected.map((id) => id.toLowerCase())
        : selected,
    ),
  ];
  if (value.length > max)
    return fail("setLimit", "selected", { max, actual: value.length });
  if (field === "customerId") return valid({ field, operator, value });
  if (field === "logisticsStage" && value.every(isStage))
    return valid({ field, operator, value });
  return fail("stage", "selected");
}

export function validateDraft(
  field: FilterField,
  operator: FilterOperator,
  first: string,
  last = "",
  selected: readonly string[] = [],
  currency = "",
): DraftResult {
  if (!Object.hasOwn(ShipmentSearchOperators, field))
    return fail("field", "field");
  if (!getOperators(field).includes(operator))
    return fail("operator", "operator");
  if (isPresence(operator)) {
    if (field === "productName" && operator === Op.IS_PRESENT)
      return valid({ field, operator });
    if (
      isDateField(field) ||
      field === "weightKg" ||
      field === "freightUnitPrice"
    )
      return valid({ field, operator });
  }
  if (field === "hasCustomer") {
    if (first !== "true" && first !== "false") return fail("boolean", "first");
    return valid({ field, operator: Op.EQ, value: first === "true" });
  }
  if (isSet(operator)) return setDraft(field, operator, first, selected);
  if (isDateField(field)) {
    if (operator === Op.PRESET)
      return isPreset(first)
        ? valid({ field, operator, value: first })
        : fail("preset", "first");
    const value = wireDate(first);
    const end = operator === Op.BETWEEN ? wireDate(last) : undefined;
    const issues: FilterIssue[] = [];
    if (!value)
      issues.push({
        code: first.trim() ? "date" : "required",
        target: "first",
      });
    if (end === null)
      issues.push({ code: last.trim() ? "date" : "required", target: "last" });
    if (!value || issues.length) return { ok: false, issues };
    if (operator === Op.BETWEEN && end) {
      if (end < value) return fail("order", "last");
      return valid({ field, operator, value: [value, end] });
    }
    if (
      isEqualityOperator(operator) ||
      operator === Op.BEFORE ||
      operator === Op.AFTER ||
      operator === Op.FROM ||
      operator === Op.UNTIL
    )
      return valid({ field, operator, value });
  }
  if (field === "trackingCode" || field === "productName") {
    const failure = textFailure(first);
    if (failure) return failure;
    if (field === "productName" && !productKey(first))
      return fail("invalidText", "first");
    if (
      isEqualityOperator(operator) ||
      operator === Op.CONTAINS ||
      operator === Op.NOT_CONTAINS ||
      operator === Op.STARTS_WITH ||
      operator === Op.ENDS_WITH
    )
      return valid({ field, operator, value: first.trim() });
  }
  if (field === "weightKg" || field === "freightUnitPrice")
    return numericDraft(field, operator, first, last, currency);
  return fail("operator", "operator");
}

export function createCondition(
  ...args: Parameters<typeof validateDraft>
): FilterCondition | null {
  const result = validateDraft(...args);
  return result.ok ? result.condition : null;
}
