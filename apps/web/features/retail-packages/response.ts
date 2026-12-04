import { isCustomerStatus } from "@nexora/shared";
import { isDecimalString as decimal } from "@nexora/shared/numeric";
import {
  ShipmentWeightUnit,
  LogisticsStage as ShipmentLogisticsStage,
  ShipmentKind,
  ShipmentChargeCode,
  ShipmentMilestoneCode,
  ShipmentServiceCode,
} from "@nexora/shared/shipment";
import { isUuid } from "@nexora/shared/validation";
import type {
  AssignmentCommand,
  AssignmentResult,
  ShipmentSummary,
  ShipmentDetail,
  ShipmentPage,
  ShipmentHistoryPage,
} from "./types.ts";
const record = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);
const text = (x: unknown): x is string => typeof x === "string";
const nullableText = (x: unknown) => x === null || text(x);
const integer = (x: unknown): x is number =>
  typeof x === "number" && Number.isSafeInteger(x) && x >= 0;
const nullableInteger = (x: unknown) => x === null || integer(x);
const nullableDecimal = (x: unknown) => x === null || decimal(x);
const date = (x: unknown): x is string =>
  text(x) && /^\d{4}-\d{2}-\d{2}T/.test(x) && Number.isFinite(Date.parse(x));
const nullableDate = (x: unknown) => x === null || date(x);
const member = (x: unknown, values: readonly string[]) =>
  text(x) && values.includes(x);
const stage = (x: unknown) => member(x, Object.values(ShipmentLogisticsStage));
const fields = (
  x: Record<string, unknown>,
  keys: readonly string[],
  guard: (x: unknown) => boolean,
) => keys.every((key) => guard(x[key]));
function pagination(x: unknown): x is ShipmentPage["pagination"] {
  return (
    record(x) &&
    fields(x, ["page", "pageSize", "total", "totalPages"], integer) &&
    Number(x.page) >= 1 &&
    Number(x.pageSize) >= 1 &&
    Number(x.pageSize) <= 100
  );
}
function amount(x: unknown): boolean {
  if (!record(x)) return false;
  if (x.state === "SINGLE") return decimal(x.amount) && text(x.currency);
  return (
    (x.state === "NONE" || x.state === "MULTIPLE") &&
    x.amount === null &&
    x.currency === null
  );
}
function validCustomerPair(id: unknown, customer: unknown): boolean {
  if (id === null) return customer === null;
  return (
    isUuid(id) &&
    record(customer) &&
    customer.id === id &&
    text(customer.code) &&
    customer.code.trim().length > 0 &&
    text(customer.name) &&
    customer.name.trim().length > 0 &&
    isCustomerStatus(customer.status)
  );
}

function isSummary(x: unknown): x is ShipmentSummary {
  if (
    !record(x) ||
    !fields(x, ["id", "code", "trackingCode"], text) ||
    x.shipmentKind !== ShipmentKind.RETAIL_PARCEL ||
    !stage(x.logisticsStage) ||
    !validCustomerPair(x.customerId, x.customer) ||
    !(
      x.freightUnitPrice === null ||
      (record(x.freightUnitPrice) &&
        decimal(x.freightUnitPrice.amount) &&
        text(x.freightUnitPrice.currency) &&
        x.freightUnitPrice.unit === ShipmentWeightUnit.KILOGRAM)
    ) ||
    !fields(
      x,
      [
        "provider",
        "providerStatus",
        "providerClaimStatus",
        "originWarehouse",
        "destinationWarehouse",
        "totalCurrency",
        "declaredCurrency",
      ],
      nullableText,
    ) ||
    !fields(x, ["weightKg", "declaredValue", "totalAmount"], nullableDecimal) ||
    !fields(
      x,
      ["packageCount", "itemCount", "actualPackageCount"],
      nullableInteger,
    ) ||
    !fields(x, ["createdAt", "updatedAt"], date)
  )
    return false;
  const c = x.chargeSummary,
    m = x.milestoneSummary,
    i = x.itemSummary,
    service = x.serviceSummary;
  return (
    record(service) &&
    fields(
      service,
      ["insurance", "counting", "fragileGoods", "foam"],
      (value) => value === null || typeof value === "boolean",
    ) &&
    record(c) &&
    amount(c.unitPrice) &&
    amount(c.domesticShipping) &&
    fields(
      c,
      ["hasInsurance", "hasCounting", "hasWoodPacking", "hasBubbleWrap"],
      (x) => typeof x === "boolean",
    ) &&
    record(m) &&
    fields(
      m,
      [
        "originReceivedAt",
        "originDispatchedAt",
        "destReceivedAt",
        "destDispatchedAt",
      ],
      nullableDate,
    ) &&
    nullableText(m.destWarehouse) &&
    record(i) &&
    nullableText(i.firstName) &&
    integer(i.lineCount)
  );
}
export function readShipmentPage(x: unknown): ShipmentPage {
  if (
    !record(x) ||
    !Array.isArray(x.shipments) ||
    !x.shipments.every(isSummary) ||
    !pagination(x.pagination) ||
    x.claimFilterAvailable !== false ||
    !record(x.stats) ||
    !integer(x.stats.total) ||
    x.stats.claims !== null ||
    !record(x.stats.byStage) ||
    !Object.values(ShipmentLogisticsStage).every((key) =>
      integer(
        (x.stats as Record<string, Record<string, unknown>>).byStage[key],
      ),
    )
  )
    throw Error("MALFORMED_RESPONSE");
  return x as ShipmentPage;
}
const serviceSummaryFields = {
  [ShipmentServiceCode.INSURANCE]: "insurance",
  [ShipmentServiceCode.COUNTING]: "counting",
  [ShipmentServiceCode.FRAGILE_GOODS]: "fragileGoods",
  [ShipmentServiceCode.FOAM]: "foam",
} as const satisfies Record<
  (typeof ShipmentServiceCode)[keyof typeof ShipmentServiceCode],
  keyof ShipmentSummary["serviceSummary"]
>;
const serviceCodes = Object.values(ShipmentServiceCode);
function servicesMatchSummary(
  services: unknown,
  summary: ShipmentSummary["serviceSummary"],
): boolean {
  if (!Array.isArray(services) || services.length > serviceCodes.length)
    return false;
  const expected: ShipmentSummary["serviceSummary"] = {
    insurance: null,
    counting: null,
    fragileGoods: null,
    foam: null,
  };
  let previous = -1;
  for (const service of services) {
    if (
      !record(service) ||
      !isUuid(service.id) ||
      !member(service.serviceCode, serviceCodes) ||
      typeof service.enabled !== "boolean"
    )
      return false;
    const code = service.serviceCode as (typeof serviceCodes)[number];
    const index = serviceCodes.indexOf(code);
    // Strict increase rejects duplicates and out-of-order entries, while allowing subsets.
    if (index <= previous) return false;
    previous = index;
    expected[serviceSummaryFields[code]] = service.enabled;
  }
  return serviceCodes.every((code) => {
    const field = serviceSummaryFields[code];
    return expected[field] === summary[field];
  });
}
function isDetail(value: unknown): value is ShipmentDetail {
  if (!record(value)) return false;
  const x: Record<string, unknown> = value;
  if (
    !isSummary(value) ||
    !fields(
      x,
      [
        "serviceLevel",
        "assigneeUserId",
        "internalNote",
        "originWarehouseProviderId",
        "lastMileMethod",
      ],
      nullableText,
    ) ||
    !fields(
      x,
      ["providerPaidAmount", "providerRemainingAmount"],
      nullableDecimal,
    ) ||
    !nullableDecimal(x.exchangeRate) ||
    !fields(
      x,
      [
        "exchangeRateAt",
        "providerUpdatedAt",
        "lastSyncedAt",
        "providerPaidAt",
        "providerCreatedAt",
      ],
      nullableDate,
    )
  )
    return false;
  return (
    servicesMatchSummary(x.services, value.serviceSummary) &&
    Array.isArray(x.charges) &&
    x.charges.every(
      (c) =>
        record(c) &&
        text(c.id) &&
        integer(c.lineNo) &&
        c.lineNo >= 1 &&
        member(c.chargeCode, Object.values(ShipmentChargeCode)) &&
        decimal(c.amount) &&
        text(c.currency) &&
        nullableText(c.providerLabel),
    ) &&
    Array.isArray(x.milestones) &&
    x.milestones.every(
      (m) =>
        record(m) &&
        text(m.id) &&
        member(m.milestoneCode, Object.values(ShipmentMilestoneCode)) &&
        date(m.occurredAt) &&
        nullableText(m.locationName) &&
        nullableText(m.providerLabel),
    ) &&
    Array.isArray(x.items) &&
    x.items.every(
      (i) =>
        record(i) &&
        text(i.id) &&
        integer(i.lineNo) &&
        i.lineNo >= 1 &&
        text(i.name) &&
        nullableInteger(i.quantity) &&
        nullableDecimal(i.unitValue) &&
        nullableText(i.currency) &&
        (i.unitValue === null) === (i.currency === null),
    )
  );
}
export function readShipment(x: unknown): ShipmentDetail {
  if (!record(x) || !isDetail(x.shipment)) throw Error("MALFORMED_RESPONSE");
  return x.shipment;
}
export function readShipmentHistory(x: unknown): ShipmentHistoryPage {
  if (
    !record(x) ||
    !pagination(x.pagination) ||
    !Array.isArray(x.history) ||
    !x.history.every(
      (h) =>
        record(h) &&
        text(h.id) &&
        integer(h.sourceVersion) &&
        h.sourceVersion >= 1 &&
        integer(h.processorVersion) &&
        h.processorVersion >= 1 &&
        (h.fromStage === null || stage(h.fromStage)) &&
        stage(h.toStage) &&
        nullableText(h.providerStatus) &&
        nullableDate(h.providerChangedAt) &&
        date(h.observedAt),
    )
  )
    throw Error("MALFORMED_RESPONSE");
  return x as ShipmentHistoryPage;
}

export function readAssignmentResult(
  raw: unknown,
  command: AssignmentCommand,
): AssignmentResult {
  const invalid = () => Error("MALFORMED_RESPONSE");
  if (
    !record(raw) ||
    !record(raw.customer) ||
    raw.customer.status !== "ACTIVE" ||
    !validCustomerPair(command.customerId, raw.customer) ||
    !Array.isArray(raw.results) ||
    raw.results.length !== command.shipments.length ||
    raw.requestedCount !== command.shipments.length
  )
    throw invalid();
  const counts = { ASSIGNED: 0, REASSIGNED: 0, UNCHANGED: 0 };
  const seen = new Set<string>();
  const results = raw.results.map((item: unknown, index) => {
    const shipment = command.shipments[index]!;
    const action: AssignmentResult["results"][number]["action"] =
      shipment.expectedCustomerId === command.customerId
        ? "UNCHANGED"
        : shipment.expectedCustomerId === null
          ? "ASSIGNED"
          : "REASSIGNED";
    if (
      !record(item) ||
      item.shipmentId !== shipment.id ||
      !isUuid(item.shipmentId) ||
      item.action !== action ||
      seen.has(item.shipmentId)
    )
      throw invalid();
    seen.add(item.shipmentId);
    counts[action]++;
    return { shipmentId: item.shipmentId, action };
  });
  const updatedCount = counts.ASSIGNED + counts.REASSIGNED;
  if (
    raw.assignedCount !== counts.ASSIGNED ||
    raw.reassignedCount !== counts.REASSIGNED ||
    raw.unchangedCount !== counts.UNCHANGED ||
    raw.updatedCount !== updatedCount
  )
    throw invalid();
  const { code, name } = raw.customer;
  if (!text(code) || !text(name)) throw invalid();
  return {
    requestedCount: results.length,
    assignedCount: counts.ASSIGNED,
    reassignedCount: counts.REASSIGNED,
    unchangedCount: counts.UNCHANGED,
    updatedCount,
    customer: { id: command.customerId, code, name, status: "ACTIVE" },
    results,
  };
}
