import { parsePagination } from "@nexora/shared/validation";
import {
  InvalidPhoneNumberError,
  PhoneNumber,
} from "../../common/value-objects/phone-number";
import { parseExactDecimal } from "@nexora/shared/numeric";
import {
  LogisticsStage,
  ShipmentSearchLimits,
  ShipmentSearchOperators,
  ShipmentSearchQuickFilters,
  ShipmentWeightUnit,
  type LogisticsStageCode,
} from "@nexora/shared/shipment";
import { ShipmentError, invalid, shipmentRecord } from "../domain/shipment";
import {
  nextSearchDay,
  searchDay,
  searchPreset,
  vietnamBoundary,
} from "./shipment-search-dates";
import { shipmentId } from "./shipment.input";
import type { ShipmentPageQuery } from "./shipment-read.port";

const dateFields = [
  "originReceivedAt",
  "originDispatchedAt",
  "destReceivedAt",
  "destDispatchedAt",
  "providerCreatedAt",
  "lastSyncedAt",
] as const;
export type ShipmentSearchDateField = (typeof dateFields)[number];
type SearchField = keyof typeof ShipmentSearchOperators;
type SearchOperator = (typeof ShipmentSearchOperators)[SearchField][number];
type Relation = "in" | "notIn";
type NumberOperator = "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "between";
type TextOperator =
  | "contains"
  | "notContains"
  | "eq"
  | "neq"
  | "startsWith"
  | "endsWith";
type NumericField = "weightKg" | "freightUnitPrice";

export type ShipmentSearchCondition =
  | { kind: "link"; linked: boolean }
  | {
      kind: "set";
      field: "trackingCode" | "logisticsStage" | "customerId";
      operator: Relation;
      values: string[];
    }
  | {
      kind: "presence";
      field: ShipmentSearchDateField | NumericField | "productName";
      present: boolean;
    }
  | {
      kind: "date";
      field: ShipmentSearchDateField;
      lower: Date | null;
      upper: Date | null;
      exclude: boolean;
    }
  | {
      kind: "text";
      field: "trackingCode" | "productName";
      operator: TextOperator;
      value: string;
    }
  | {
      kind: "numeric";
      field: NumericField;
      operator: NumberOperator;
      amount: string;
      upper?: string;
      currency?: string;
    };

export interface ShipmentSearchQuery extends ShipmentPageQuery {
  q?: string;
  hasCustomer?: boolean;
  customerId?: string;
  shipmentQ?: string;
  searchPhone?: string;
  stage?: LogisticsStageCode;
  filters: readonly ShipmentSearchCondition[];
}

function codeIdentity(value: string) {
  // Match the PostgreSQL simple lowercase mapping without contextual casing.
  return Array.from(value, (character) =>
    character === "İ" ? "i" : character.toLowerCase(),
  ).join("");
}

function nameIdentity(value: string) {
  return codeIdentity(value)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("đ", "d");
}

function text(input: unknown, max: number) {
  if (typeof input !== "string" || input.length > max || input.includes("\0"))
    invalid();
  return input.trim();
}

function textCondition(input: unknown, product: boolean) {
  const value = text(input, ShipmentSearchLimits.textLength);
  if (!value || (product && !nameIdentity(value))) invalid();
  return value;
}

function span(value: unknown): [unknown, unknown] {
  if (!Array.isArray(value) || value.length !== 2) invalid();
  return [value[0], value[1]];
}

function dateCondition(
  field: ShipmentSearchDateField,
  operator: SearchOperator,
  value: unknown,
): ShipmentSearchCondition {
  let lower: number | null = null;
  let upper: number | null = null;
  if (operator === "preset") invalid(); // Presets are resolved once from the request clock.
  if (operator === "between") {
    const [first, last] = span(value);
    lower = searchDay(first);
    const end = searchDay(last);
    if (lower > end) invalid();
    upper = nextSearchDay(end);
  } else {
    const day = searchDay(value);
    if (operator === "eq" || operator === "neq" || operator === "from")
      lower = day;
    if (operator === "after") lower = nextSearchDay(day);
    if (operator === "before") upper = day;
    if (operator === "eq" || operator === "neq" || operator === "until")
      upper = nextSearchDay(day);
  }
  return {
    kind: "date",
    field,
    exclude: operator === "neq",
    lower: lower === null ? null : vietnamBoundary(lower),
    upper: upper === null ? null : vietnamBoundary(upper),
  };
}

function numericCondition(
  field: NumericField,
  operator: NumberOperator,
  value: unknown,
): ShipmentSearchCondition {
  const price = field === "freightUnitPrice";
  let lower: unknown = value;
  let upper: unknown;
  let currency: string | undefined;
  if (price) {
    const raw = shipmentRecord(
      value,
      operator === "between"
        ? ["min", "max", "currency", "unit"]
        : ["amount", "currency", "unit"],
    );
    if (
      typeof raw.currency !== "string" ||
      !/^[A-Z]{3}$/.test(raw.currency) ||
      raw.unit !== ShipmentWeightUnit.KILOGRAM
    )
      invalid();
    currency = raw.currency;
    lower = operator === "between" ? raw.min : raw.amount;
    upper = raw.max;
  } else if (operator === "between") {
    [lower, upper] = span(value);
  }
  const precision = price ? 18 : 10;
  const scale = price ? 2 : 3;
  const amount = parseExactDecimal(lower, precision, scale);
  if (amount === null || amount.startsWith("-")) invalid();
  const condition = {
    kind: "numeric" as const,
    field,
    operator,
    amount,
    currency,
  };
  if (operator !== "between") return condition;
  const end = parseExactDecimal(upper, precision, scale);
  if (
    end === null ||
    end.startsWith("-") ||
    BigInt(amount.replace(".", "")) > BigInt(end.replace(".", ""))
  )
    invalid();
  return { ...condition, upper: end };
}

function normalizeCondition(
  raw: Record<string, unknown>,
  field: SearchField,
  operator: SearchOperator,
  now: Date,
): ShipmentSearchCondition {
  if (operator === "isPresent" || operator === "isMissing") {
    if (Object.hasOwn(raw, "value")) invalid();
    return {
      kind: "presence",
      field: field as ShipmentSearchDateField | NumericField | "productName",
      present: operator === "isPresent",
    };
  }
  const value = raw.value;
  if (field === "hasCustomer") {
    if (typeof value !== "boolean") invalid();
    return { kind: "link", linked: value };
  }
  if (operator === "in" || operator === "notIn") {
    if (
      !Array.isArray(value) ||
      !value.length ||
      (field !== "customerId" &&
        field !== "logisticsStage" &&
        field !== "trackingCode")
    )
      invalid();
    const values = new Map(
      value.map((item: unknown) => {
        if (field === "trackingCode") {
          const code = textCondition(item, false);
          return [codeIdentity(code), code] as const;
        }
        if (field === "customerId") {
          const id = shipmentId(item);
          return [id, id] as const;
        }
        if (!Object.values(LogisticsStage).includes(item as LogisticsStageCode))
          invalid();
        return [
          item as LogisticsStageCode,
          item as LogisticsStageCode,
        ] as const;
      }),
    );
    if (values.size > ShipmentSearchLimits.setValues) invalid();
    return { kind: "set", field, operator, values: [...values.values()] };
  }
  if (field === "trackingCode" || field === "productName")
    return {
      kind: "text",
      field,
      operator: operator as TextOperator,
      value: textCondition(value, field === "productName"),
    };
  if (field === "weightKg" || field === "freightUnitPrice")
    return numericCondition(field, operator as NumberOperator, value);
  if (dateFields.includes(field as ShipmentSearchDateField)) {
    const dateField = field as ShipmentSearchDateField;
    if (operator === "preset") {
      const [start, end] = searchPreset(value, now);
      return {
        kind: "date",
        field: dateField,
        lower: vietnamBoundary(start),
        upper: vietnamBoundary(end),
        exclude: false,
      };
    }
    return dateCondition(dateField, operator, value);
  }
  return invalid();
}

function conditionIdentity(
  condition: ShipmentSearchCondition,
  raw: Record<string, unknown>,
) {
  // Dynamic and fixed calendar inputs retain distinct meanings as reusable criteria.
  if (raw.operator === "preset")
    return JSON.stringify([raw.field, raw.operator, raw.value]);
  if (condition.kind === "text") {
    const normalize =
      condition.field === "productName" ? nameIdentity : codeIdentity;
    return JSON.stringify([
      raw.field,
      raw.operator,
      normalize(condition.value),
    ]);
  }
  if (condition.kind === "set") {
    const values =
      condition.field === "trackingCode"
        ? condition.values.map(codeIdentity)
        : [...condition.values];
    return JSON.stringify([raw.field, raw.operator, values.sort()]);
  }
  return JSON.stringify([raw.field, raw.operator, condition]);
}

function filters(input: unknown, now: Date) {
  if (input === undefined) return [];
  if (!Array.isArray(input) || input.length > ShipmentSearchLimits.conditions)
    invalid();
  let operands = 0;
  const identities = new Set<string>();
  return input.map((entry: unknown) => {
    const raw = shipmentRecord(entry, ["field", "operator", "value"]);
    if (
      typeof raw.field !== "string" ||
      !Object.hasOwn(ShipmentSearchOperators, raw.field) ||
      typeof raw.operator !== "string"
    )
      invalid();
    const field = raw.field as SearchField;
    const operator = raw.operator as SearchOperator;
    if (
      !(ShipmentSearchOperators[field] as readonly SearchOperator[]).includes(
        operator,
      )
    )
      invalid();
    const value = raw.value;
    if (Array.isArray(value)) operands += value.length;
    else if (Object.hasOwn(raw, "value")) {
      if (field === "freightUnitPrice")
        operands += operator === "between" ? 4 : 3;
      else ++operands;
    }
    if (operands > ShipmentSearchLimits.totalValues) invalid();
    const condition = normalizeCondition(raw, field, operator, now);
    const identity = conditionIdentity(condition, raw);
    if (identities.has(identity)) invalid();
    identities.add(identity);
    return condition;
  });
}

export function shipmentSearchInput(
  input: unknown,
  now = new Date(),
): ShipmentSearchQuery {
  const raw = shipmentRecord(input, [
    "page",
    "pageSize",
    "q",
    "stage",
    "quickFilter",
    "filters",
    "customerId",
    "shipmentQ",
    "claim",
  ]);
  const paginationWire = (key: "page" | "pageSize") => {
    if (!Object.hasOwn(raw, key)) return undefined;
    const value = raw[key];
    if (typeof value !== "number" || !Number.isSafeInteger(value)) invalid();
    return String(value);
  };
  const page = parsePagination(
    paginationWire("page"),
    paginationWire("pageSize"),
  );
  if (!page) invalid();
  const query: ShipmentSearchQuery = {
    page: page.page,
    pageSize: page.pageSize,
    filters: filters(raw.filters, now),
  };
  if (Object.hasOwn(raw, "customerId"))
    query.customerId = shipmentId(raw.customerId);
  if (Object.hasOwn(raw, "shipmentQ")) {
    if (!query.customerId || Object.hasOwn(raw, "q")) invalid();
    query.shipmentQ = text(raw.shipmentQ, 256) || undefined;
  }
  if (Object.hasOwn(raw, "q")) {
    const value = text(raw.q, 256);
    if (value) query.q = value;
    if (value.length <= 64 && /\d/.test(value)) {
      try {
        query.searchPhone = PhoneNumber.parse(value, "VN").value;
      } catch (error) {
        if (!(error instanceof InvalidPhoneNumberError)) throw error;
      }
    }
  }
  if (Object.hasOwn(raw, "quickFilter")) {
    if (
      !ShipmentSearchQuickFilters.some((filter) => filter === raw.quickFilter)
    )
      invalid();
    query.hasCustomer = raw.quickFilter === "linked";
  }
  if (Object.hasOwn(raw, "stage")) {
    if (
      !Object.values(LogisticsStage).includes(raw.stage as LogisticsStageCode)
    )
      invalid();
    query.stage = raw.stage as LogisticsStageCode;
  }
  if (Object.hasOwn(raw, "claim")) {
    if (raw.claim !== "open") invalid();
    throw new ShipmentError("CLAIM_FILTER_UNAVAILABLE");
  }
  return query;
}
