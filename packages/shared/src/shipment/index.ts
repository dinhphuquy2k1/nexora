/** Persisted Shipment codes shared with the approved read API contract. */
export const ShipmentKind = { RETAIL_PARCEL: "RETAIL_PARCEL" } as const;
export type ShipmentKindCode = (typeof ShipmentKind)[keyof typeof ShipmentKind];
export const LogisticsStage = {
  TO_ORIGIN_WAREHOUSE: "TO_ORIGIN_WAREHOUSE",
  AT_ORIGIN_WAREHOUSE: "AT_ORIGIN_WAREHOUSE",
  TO_DEST_WAREHOUSE: "TO_DEST_WAREHOUSE",
  AT_DEST_WAREHOUSE: "AT_DEST_WAREHOUSE",
  DELIVERED: "DELIVERED",
  UNKNOWN: "UNKNOWN",
} as const;
export type LogisticsStageCode =
  (typeof LogisticsStage)[keyof typeof LogisticsStage];
export const ShipmentChargeCode = {
  WEIGHT_FREIGHT: "WEIGHT_FREIGHT",
  UNIT_PRICE: "UNIT_PRICE",
  DOMESTIC_SHIPPING: "DOMESTIC_SHIPPING",
  INSURANCE: "INSURANCE",
  COUNTING: "COUNTING",
  WOOD_PACKING: "WOOD_PACKING",
  BUBBLE_WRAP: "BUBBLE_WRAP",
  OTHER: "OTHER",
} as const;
export type ShipmentChargeCodeValue =
  (typeof ShipmentChargeCode)[keyof typeof ShipmentChargeCode];

export const ShipmentMilestoneCode = {
  ORIGIN_RECEIVED: "ORIGIN_RECEIVED",
  ORIGIN_DISPATCHED: "ORIGIN_DISPATCHED",
  DEST_RECEIVED: "DEST_RECEIVED",
  DEST_DISPATCHED: "DEST_DISPATCHED",
} as const;
export type ShipmentMilestoneCodeValue =
  (typeof ShipmentMilestoneCode)[keyof typeof ShipmentMilestoneCode];

/** Independent optional-service facts; never inferred from monetary charges. */
export const ShipmentServiceCode = {
  INSURANCE: "INSURANCE",
  COUNTING: "COUNTING",
  FRAGILE_GOODS: "FRAGILE_GOODS",
  FOAM: "FOAM",
} as const;
export type ShipmentServiceCodeValue =
  (typeof ShipmentServiceCode)[keyof typeof ShipmentServiceCode];

/** Canonical Shipment weight and freight-price unit on the wire. */
export const ShipmentWeightUnit = { KILOGRAM: "kg" } as const;
export type ShipmentWeightUnitCode =
  (typeof ShipmentWeightUnit)[keyof typeof ShipmentWeightUnit];

/** Closed Search contract shared by API validation and browser callers. */
export const ShipmentSearchOperator = {
  CONTAINS: "contains",
  NOT_CONTAINS: "notContains",
  EQ: "eq",
  NEQ: "neq",
  STARTS_WITH: "startsWith",
  ENDS_WITH: "endsWith",
  IN: "in",
  NOT_IN: "notIn",
  BEFORE: "before",
  AFTER: "after",
  FROM: "from",
  UNTIL: "until",
  BETWEEN: "between",
  IS_PRESENT: "isPresent",
  IS_MISSING: "isMissing",
  PRESET: "preset",
  GT: "gt",
  GTE: "gte",
  LT: "lt",
  LTE: "lte",
} as const;
export type ShipmentSearchOperatorCode =
  (typeof ShipmentSearchOperator)[keyof typeof ShipmentSearchOperator];

const text = [
  ShipmentSearchOperator.CONTAINS,
  ShipmentSearchOperator.NOT_CONTAINS,
  ShipmentSearchOperator.EQ,
  ShipmentSearchOperator.NEQ,
  ShipmentSearchOperator.STARTS_WITH,
  ShipmentSearchOperator.ENDS_WITH,
] as const;
const dates = [
  ShipmentSearchOperator.EQ,
  ShipmentSearchOperator.NEQ,
  ShipmentSearchOperator.BEFORE,
  ShipmentSearchOperator.AFTER,
  ShipmentSearchOperator.FROM,
  ShipmentSearchOperator.UNTIL,
  ShipmentSearchOperator.BETWEEN,
  ShipmentSearchOperator.IS_PRESENT,
  ShipmentSearchOperator.IS_MISSING,
  ShipmentSearchOperator.PRESET,
] as const;
const numbers = [
  ShipmentSearchOperator.EQ,
  ShipmentSearchOperator.NEQ,
  ShipmentSearchOperator.GT,
  ShipmentSearchOperator.GTE,
  ShipmentSearchOperator.LT,
  ShipmentSearchOperator.LTE,
  ShipmentSearchOperator.BETWEEN,
  ShipmentSearchOperator.IS_PRESENT,
  ShipmentSearchOperator.IS_MISSING,
] as const;
const sets = [
  ShipmentSearchOperator.IN,
  ShipmentSearchOperator.NOT_IN,
] as const;

export const ShipmentSearchOperators = {
  trackingCode: [...text, ...sets],
  productName: [...text, ShipmentSearchOperator.IS_PRESENT],
  logisticsStage: sets,
  customerId: sets,
  hasCustomer: [ShipmentSearchOperator.EQ],
  originReceivedAt: dates,
  originDispatchedAt: dates,
  destReceivedAt: dates,
  destDispatchedAt: dates,
  providerCreatedAt: dates,
  lastSyncedAt: dates,
  weightKg: numbers,
  freightUnitPrice: numbers,
} as const;

export const ShipmentSearchQuickFilters = ["linked", "unlinked"] as const;
export const ShipmentSearchPresets = [
  "today",
  "yesterday",
  "last7Days",
  "last30Days",
  "thisWeek",
  "lastWeek",
  "thisMonth",
  "lastMonth",
] as const;
export const ShipmentSearchLimits = {
  conditions: 24,
  setValues: 100,
  totalValues: 300,
  textLength: 200,
} as const;
