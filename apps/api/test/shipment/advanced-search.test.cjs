const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  shipmentSearchInput,
} = require("../../dist/shipment/application/shipment-search-input");
const {
  ShipmentSearchOperators,
  ShipmentSearchPresets,
} = require("@nexora/shared/shipment");

const customer = "123e4567-e89b-12d3-a456-426614174000";
const other = "123e4567-e89b-12d3-a456-426614174001";
const now = new Date("2026-12-13T17:00:00.000Z");
const valid = (field, operator) => {
  if (operator === "isPresent" || operator === "isMissing")
    return { field, operator };
  if (operator === "preset") return { field, operator, value: "today" };
  const date = field.endsWith("At");
  const prices = field === "freightUnitPrice";
  let value = date ? "2024-02-29" : "2";
  if (prices) value = { amount: "2", currency: "VND", unit: "kg" };
  if (operator === "between")
    value = prices
      ? { min: "0", max: "2", currency: "VND", unit: "kg" }
      : date
        ? ["2024-02-28", "2024-02-29"]
        : ["0", "2"];
  if (operator === "in" || operator === "notIn")
    value =
      field === "customerId"
        ? [customer]
        : field === "logisticsStage"
          ? ["UNKNOWN"]
          : ["T%_"];
  if (field === "hasCustomer") value = false;
  return { field, operator, value };
};

// SPEC §3.2. These expectations intentionally do not depend on the registry.
const dateOperators = [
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
const numberOperators = [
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
const expectedOperators = {
  trackingCode: [
    "contains",
    "notContains",
    "eq",
    "neq",
    "startsWith",
    "endsWith",
    "in",
    "notIn",
  ],
  productName: [
    "contains",
    "notContains",
    "eq",
    "neq",
    "startsWith",
    "endsWith",
    "isPresent",
  ],
  logisticsStage: ["in", "notIn"],
  customerId: ["in", "notIn"],
  hasCustomer: ["eq"],
  originReceivedAt: dateOperators,
  originDispatchedAt: dateOperators,
  destReceivedAt: dateOperators,
  destDispatchedAt: dateOperators,
  providerCreatedAt: dateOperators,
  lastSyncedAt: dateOperators,
  weightKg: numberOperators,
  freightUnitPrice: numberOperators,
};

test("SPEC defines exactly 13 fields, 98 operators and eight presets", () => {
  assert.equal(Object.keys(expectedOperators).length, 13);
  assert.equal(Object.values(expectedOperators).flat().length, 98);
  const canonical = (matrix) =>
    Object.fromEntries(
      Object.entries(matrix).map(([field, operators]) => [
        field,
        [...operators].sort(),
      ]),
    );
  assert.deepEqual(
    canonical(ShipmentSearchOperators),
    canonical(expectedOperators),
  );
  assert.deepEqual(
    [...ShipmentSearchPresets].sort(),
    [
      "today",
      "yesterday",
      "last7Days",
      "last30Days",
      "thisWeek",
      "lastWeek",
      "thisMonth",
      "lastMonth",
    ].sort(),
  );
});

test("every supported field/operator normalizes, with exact stage, phone and scope", () => {
  for (const [field, operators] of Object.entries(expectedOperators)) {
    for (const operator of operators) {
      assert.equal(
        shipmentSearchInput({ filters: [valid(field, operator)] }, now).filters
          .length,
        1,
      );
    }
  }
  assert.equal(
    shipmentSearchInput({ q: " 0988123456 " }, now).searchPhone,
    "+84988123456",
  );
  assert.equal(
    shipmentSearchInput(
      { customerId: customer.toUpperCase(), shipmentQ: "Đồ" },
      now,
    ).customerId,
    customer,
  );
  assert.equal(
    shipmentSearchInput({ quickFilter: "unlinked" }, now).hasCustomer,
    false,
  );
  assert.equal(shipmentSearchInput({ q: " " }, now).q, undefined);
});

test("strict shape, limits, dates, ranges and canonical duplicate identities", () => {
  for (const value of [
    null,
    [],
    { page: "1" },
    { page: 2147483647, pageSize: 100 },
    { ownerId: customer },
    { q: "a\u0000b" },
    { shipmentQ: "literal" },
    { q: "broad", customerId: customer, shipmentQ: "narrow" },
    { customerId: "bad" },
    { filters: [{ field: "trackingCode", operator: "isMissing" }] },
    {
      filters: [{ field: "weightKg", operator: "between", value: ["10", "2"] }],
    },
    { filters: [{ field: "weightKg", operator: "eq", value: 2 }] },
    {
      filters: [
        { field: "originReceivedAt", operator: "eq", value: "2025-02-29" },
      ],
    },
    { filters: [{ field: "hasCustomer", operator: "eq", value: "false" }] },
    {
      filters: [
        { field: "originReceivedAt", operator: "isPresent", value: null },
      ],
    },
    {
      filters: [
        { field: "customerId", operator: "in", value: [customer, other] },
        {
          field: "customerId",
          operator: "in",
          value: [other, customer.toUpperCase(), other],
        },
      ],
    },
    {
      filters: [
        { field: "productName", operator: "eq", value: "Đồ Áo" },
        { field: "productName", operator: "eq", value: "Đồ Áo" },
      ],
    },
    { filters: [{ field: "trackingCode", operator: "in", value: [] }] },
    {
      filters: [
        {
          field: "customerId",
          operator: "in",
          value: Array.from(
            { length: 101 },
            (_, i) => customer.slice(0, -4) + String(i).padStart(4, "0"),
          ),
        },
      ],
    },
    {
      filters: [
        { field: "trackingCode", operator: "in", value: Array(301).fill("T") },
      ],
    },
  ])
    assert.throws(() => shipmentSearchInput(value, now), {
      code: "VALIDATION_ERROR",
    });
  const query = shipmentSearchInput(
    {
      filters: [
        { field: "weightKg", operator: "gt", value: "10" },
        { field: "weightKg", operator: "lt", value: "2" },
      ],
    },
    now,
  );
  assert.equal(query.filters.length, 2);
});

test("preset ranges use one UTC+7 calendar clock and date-only boundaries", () => {
  for (const [preset, start, end] of [
    ["today", "2026-12-13", "2026-12-14"],
    ["yesterday", "2026-12-12", "2026-12-13"],
    ["last7Days", "2026-12-07", "2026-12-14"],
    ["last30Days", "2026-11-14", "2026-12-14"],
    ["thisWeek", "2026-12-13", "2026-12-20"],
    ["lastWeek", "2026-12-06", "2026-12-13"],
    ["thisMonth", "2026-11-30", "2026-12-31"],
    ["lastMonth", "2026-10-31", "2026-11-30"],
  ]) {
    const [condition] = shipmentSearchInput(
      {
        filters: [
          { field: "originReceivedAt", operator: "preset", value: preset },
        ],
      },
      now,
    ).filters;
    assert.equal(condition.lower.toISOString(), start + "T17:00:00.000Z");
    assert.equal(condition.upper.toISOString(), end + "T17:00:00.000Z");
  }
});

test("explicit historical days use the IANA Ho Chi Minh calendar", () => {
  const [condition] = shipmentSearchInput(
    {
      filters: [{ field: "lastSyncedAt", operator: "eq", value: "1970-01-02" }],
    },
    now,
  ).filters;
  assert.equal(condition.lower.toISOString(), "1970-01-01T16:00:00.000Z");
  assert.equal(condition.upper.toISOString(), "1970-01-02T16:00:00.000Z");
});

test("Search keeps raw operand limits separate from distinct normalized values", () => {
  const price = { amount: "-0.00", currency: "VND", unit: "kg" };
  const filters = (count) => [
    { field: "trackingCode", operator: "in", value: Array(count).fill("T") },
    { field: "freightUnitPrice", operator: "eq", value: price },
  ];
  assert.equal(
    shipmentSearchInput({ filters: filters(297) }, now).filters.length,
    2,
  );
  assert.throws(() => shipmentSearchInput({ filters: filters(298) }, now), {
    code: "VALIDATION_ERROR",
  });
  const set = (count) => ({
    filters: Array.from({ length: count }, (_, i) => ({
      field: "weightKg",
      operator: "gt",
      value: String(i),
    })),
  });
  assert.equal(shipmentSearchInput(set(24), now).filters.length, 24);
  assert.throws(() => shipmentSearchInput(set(25), now), {
    code: "VALIDATION_ERROR",
  });
  const text = (count) => ({
    filters: [
      { field: "productName", operator: "eq", value: "😀".repeat(count) },
    ],
  });
  assert.equal(shipmentSearchInput(text(100), now).filters.length, 1);
  assert.throws(() => shipmentSearchInput(text(101), now), {
    code: "VALIDATION_ERROR",
  });
  for (const key of ["q", "shipmentQ"]) {
    const base = key === "shipmentQ" ? { customerId: customer } : {};
    assert.ok(
      shipmentSearchInput({ ...base, [key]: "😀".repeat(128) }, now)[key],
    );
    assert.throws(
      () => shipmentSearchInput({ ...base, [key]: "😀".repeat(129) }, now),
      { code: "VALIDATION_ERROR" },
    );
  }
});
