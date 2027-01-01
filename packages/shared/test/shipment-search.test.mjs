import assert from "node:assert/strict";
import test from "node:test";
import * as shipment from "@nexora/shared/shipment";

const text = ["contains", "notContains", "eq", "neq", "startsWith", "endsWith"];
const sets = ["in", "notIn"];
const date = [
  "eq",
  "neq",
  "before",
  "after",
  "from",
  "until",
  "between",
  "isPresent",
  "isMissing",
  "preset",
];
const number = [
  "eq",
  "neq",
  "gt",
  "gte",
  "lt",
  "lte",
  "between",
  "isPresent",
  "isMissing",
];
const expected = {
  trackingCode: [...text, ...sets],
  productName: [...text, "isPresent"],
  logisticsStage: sets,
  customerId: sets,
  hasCustomer: ["eq"],
  originReceivedAt: date,
  originDispatchedAt: date,
  destReceivedAt: date,
  destDispatchedAt: date,
  providerCreatedAt: date,
  lastSyncedAt: date,
  weightKg: number,
  freightUnitPrice: number,
};

test("Shipment Search preserves ordered fields, operator menus and request limits", () => {
  const matrix = shipment.ShipmentSearchOperators;
  assert.deepEqual(Object.keys(matrix), Object.keys(expected));
  assert.deepEqual(matrix, expected);
  assert.equal(Object.values(matrix).flat().length, 98);
  assert.deepEqual(shipment.ShipmentSearchQuickFilters, ["linked", "unlinked"]);
  assert.deepEqual(shipment.ShipmentSearchPresets, [
    "today",
    "yesterday",
    "last7Days",
    "last30Days",
    "thisWeek",
    "lastWeek",
    "thisMonth",
    "lastMonth",
  ]);
  assert.deepEqual(shipment.ShipmentSearchLimits, {
    conditions: 24,
    setValues: 100,
    totalValues: 300,
    textLength: 200,
  });
});
test("Shipment Search exposes one named code per wire operator and no unused codes", () => {
  const codes = shipment.ShipmentSearchOperator;
  assert.ok(codes);
  const values = Object.values(codes);
  assert.equal(values.length, 20);
  assert.deepEqual(new Set(values), new Set(Object.values(expected).flat()));
  for (const value of values) {
    const key = value.replace(/[A-Z]/g, (letter) => "_" + letter).toUpperCase();
    assert.equal(codes[key], value);
  }
});
