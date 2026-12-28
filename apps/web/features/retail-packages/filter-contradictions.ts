import { ShipmentWeightUnit } from "@nexora/shared/shipment";
import {
  dateValue,
  dayMs,
  decimalPolicy,
  filterDecimal,
  isPreset,
  isDateField,
  presetDays,
  productKey,
  trackingKey,
  units,
  type FilterField,
  type FilterCondition,
} from "./filters.ts";

type Entry = { condition: FilterCondition; index: number };
export type FilterWarning = {
  code: "missing" | "currency" | "range" | "dates" | "set" | "opposite";
  field: FilterField;
  conditionIndexes: number[];
  preview: boolean;
};

// Numeric ticks and calendar days are discrete. Only inspect the supplied
// exclusions, even if the remaining interval is very large.
class Interval {
  lower?: bigint;
  upper?: bigint;
  excluded = new Set<bigint>();
  from(x: bigint) {
    if (this.lower === undefined || x > this.lower) this.lower = x;
  }
  until(x: bigint) {
    if (this.upper === undefined || x < this.upper) this.upper = x;
  }
  intersect(op: string, x: bigint, end = x) {
    switch (op) {
      case "neq":
        this.excluded.add(x);
        break;
      case "gt":
      case "after":
        this.from(x + 1n);
        break;
      case "gte":
      case "from":
        this.from(x);
        break;
      case "lt":
      case "before":
        this.until(x - 1n);
        break;
      case "lte":
      case "until":
        this.until(x);
        break;
      case "eq":
      case "between":
      case "preset":
        this.from(x);
        this.until(end);
        break;
    }
  }
  empty() {
    const { lower, upper } = this;
    if (lower === undefined || upper === undefined) return false;
    let left = upper - lower + 1n;
    for (const point of this.excluded)
      if (point >= lower && point <= upper) left--;
    return left <= 0n;
  }
}
function numeric(
  entries: Entry[],
  field: "weightKg" | "freightUnitPrice",
): FilterWarning["code"] | undefined {
  const range = new Interval();
  range.from(0n);
  range.until(10n ** BigInt(decimalPolicy[field].precision) - 1n);

  let currency: string | undefined;
  for (const { condition: c } of entries) {
    if (!("value" in c)) continue;
    let start: unknown;
    let end: unknown;
    if (c.field === "freightUnitPrice") {
      const v = c.value;
      if (v.unit !== ShipmentWeightUnit.KILOGRAM) return;
      if (currency && currency !== v.currency) return "currency";
      currency = v.currency;
      if (c.operator === "between") {
        start = c.value.min;
        end = c.value.max;
      } else start = c.value.amount;
    } else if (c.field === "weightKg") {
      if (c.operator === "between") [start, end] = c.value;
      else start = c.value;
    }
    // Historical data may have passed only structural checks. Avoid
    // treating the identity fallback for malformed numbers as exact ticks.
    const left = filterDecimal(start, field);
    const right = c.operator === "between" ? filterDecimal(end, field) : left;
    if (!left || !right || left.startsWith("-") || right.startsWith("-"))
      return;
    range.intersect(c.operator, units(left), units(right));
  }
  if (range.empty()) return "range";
}
function dates(entries: Entry[], now: Date) {
  const range = new Interval();
  const day = (ms: number) => BigInt(ms / dayMs);
  for (const { condition: c } of entries) {
    if (c.operator === "preset") {
      if (!isPreset(c.value)) return false;
      const [start, end] = presetDays(c.value, now);
      range.intersect(c.operator, day(start), day(end));
    } else if ("value" in c) {
      const [start, end = start] = Array.isArray(c.value) ? c.value : [c.value];
      if (typeof start !== "string" || typeof end !== "string") return false;
      const first = dateValue(start).getTime(),
        last = dateValue(end).getTime();
      if (!Number.isFinite(first) || !Number.isFinite(last)) return false;
      range.intersect(c.operator, day(first), day(last));
    }
  }
  return range.empty();
}

// PostgreSQL lower and JavaScript case conversion can differ for some
// scripts (e.g. contextual sigma). Do not infer an empty set in that case.
function supported(value: string) {
  return (
    value.toLowerCase().length === value.length &&
    /^[\p{ASCII}Đđ\p{M}]*$/u.test(value.normalize("NFD"))
  );
}
function emptySet(entries: Entry[]) {
  let allowed: Set<string> | undefined;
  const blocked = new Set<string>();
  for (const { condition: c } of entries) {
    if (!("value" in c)) continue;
    if (
      c.operator !== "eq" &&
      c.operator !== "neq" &&
      c.operator !== "in" &&
      c.operator !== "notIn"
    )
      continue;
    const raw = Array.isArray(c.value) ? c.value : [c.value];
    const keys = new Set<string>();
    for (const value of raw) {
      if (
        typeof value !== "string" ||
        (c.field === "trackingCode" && !supported(value))
      )
        return false;
      if (c.field === "trackingCode") keys.add(trackingKey(value));
      else keys.add(c.field === "customerId" ? value.toLowerCase() : value);
    }
    if (c.operator === "neq" || c.operator === "notIn") {
      for (const key of keys) blocked.add(key);
    } else if (!allowed) allowed = keys;
    else for (const key of allowed) if (!keys.has(key)) allowed.delete(key);
  }
  if (!allowed) return false;
  for (const key of allowed) if (!blocked.has(key)) return false;
  return true;
}
function opposites(entries: Entry[]) {
  const seen = new Map<string, Entry>();
  for (const entry of entries) {
    const c = entry.condition;
    if (!("value" in c) || typeof c.value !== "string" || !supported(c.value))
      continue;
    const { operator } = c;
    if (
      operator !== "eq" &&
      operator !== "neq" &&
      operator !== "contains" &&
      operator !== "notContains"
    )
      continue;
    const value =
      c.field === "productName" ? productKey(c.value) : trackingKey(c.value);
    const key =
      (operator === "eq" || operator === "neq" ? "exact:" : "part:") + value;
    const other = seen.get(key);
    if (other && other.condition.operator !== operator) return [other, entry];
    seen.set(key, entry);
  }
}
function evaluateGroup(
  field: FilterField,
  entries: Entry[],
  now: Date,
): FilterWarning | undefined {
  const warning = (
    code: FilterWarning["code"],
    cause: Entry[],
    preview = false,
  ) => ({ field, code, conditionIndexes: cause.map((e) => e.index), preview });
  const missing = entries.find((e) => e.condition.operator === "isMissing");
  const real = entries.find((e) => e.condition.operator !== "isMissing");
  if (missing && real)
    return warning(
      "missing",
      entries.filter((e) => e === missing || e === real),
    );
  const comparisons = entries.filter((e) => "value" in e.condition);
  if (!comparisons.length) return;
  if (field === "weightKg" || field === "freightUnitPrice") {
    const code = numeric(comparisons, field);
    if (code) return warning(code, comparisons);
  } else if (isDateField(field)) {
    const fixed = comparisons.filter((e) => e.condition.operator !== "preset");
    if (dates(fixed, now)) return warning("dates", fixed);
    if (fixed.length !== comparisons.length && dates(comparisons, now))
      return warning("dates", comparisons, true);
  } else {
    if (field === "trackingCode" || field === "productName") {
      const pair = opposites(comparisons);
      if (pair) return warning("opposite", pair);
    }
    if (
      field === "customerId" ||
      field === "logisticsStage" ||
      field === "trackingCode"
    ) {
      const exact = comparisons.filter((e) =>
        ["eq", "neq", "in", "notIn"].includes(e.condition.operator),
      );
      if (emptySet(exact)) return warning("set", exact);
    }
  }
}
export function detectContradictions(
  filters: readonly FilterCondition[],
  now: Date,
): FilterWarning[] {
  const groups = new Map<FilterField, Entry[]>();
  filters.forEach((condition, index) => {
    const entries = groups.get(condition.field) ?? [];
    entries.push({ condition, index });
    groups.set(condition.field, entries);
  });
  const warnings: FilterWarning[] = [];
  for (const [field, entries] of groups) {
    const warning = evaluateGroup(field, entries, now);
    if (warning) warnings.push(warning);
  }
  return warnings;
}
