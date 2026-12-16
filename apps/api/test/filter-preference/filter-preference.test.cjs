const assert = require("node:assert/strict");
const { test } = require("node:test");
const path = require("node:path");
const fs = require("node:fs");
const {
  configurationOfSize,
} = require("../helpers/filter-preference-fixture.cjs");
const {
  filterPreferenceConfiguration,
  filterPreferencePage,
  deleteFilterPreferenceInput,
} = require("../../dist/filter-preference/application/filter-preference-input");
const {
  checkPreferenceRevision,
} = require("../../dist/filter-preference/domain/filter-preference");
const {
  shipmentSearchInput,
} = require("../../dist/shipment/application/shipment-search-input");

const criteria = [
  { field: "trackingCode", operator: "notIn", value: ["Probe-1", "PROBE-01"] },
  { field: "productName", operator: "contains", value: "Áo khoác" },
  { field: "logisticsStage", operator: "in", value: ["DELIVERED", "UNKNOWN"] },
  {
    field: "customerId",
    operator: "in",
    value: ["51e6f927-802f-435e-9378-f956a4297b62"],
  },
  { field: "hasCustomer", operator: "eq", value: true },
  { field: "originReceivedAt", operator: "preset", value: "today" },
  { field: "originDispatchedAt", operator: "eq", value: "2024-02-29" },
  {
    field: "destReceivedAt",
    operator: "between",
    value: ["2024-02-29", "2024-03-01"],
  },
  { field: "destDispatchedAt", operator: "after", value: "2024-02-29" },
  { field: "providerCreatedAt", operator: "isMissing" },
  { field: "lastSyncedAt", operator: "isPresent" },
  { field: "weightKg", operator: "lte", value: "-0.000" },
  {
    field: "freightUnitPrice",
    operator: "neq",
    value: { amount: "72.99", currency: "VND", unit: "kg" },
  },
];

test("All 13 Shipment fields round trip as wire criteria and presets use each Search clock", () => {
  const configuration = {
    q: " 42 ",
    quickFilter: "unlinked",
    filters: criteria,
  };
  const { wire } = filterPreferenceConfiguration(configuration);
  assert.deepEqual(JSON.parse(wire), configuration);
  assert.deepEqual(JSON.parse(filterPreferenceConfiguration({}).wire), {});
  const clock = [
    new Date("2024-02-29T16:59:59Z"),
    new Date("2024-02-29T17:00:00Z"),
  ];
  const search = clock.map((now) => shipmentSearchInput(JSON.parse(wire), now));
  assert.equal(search[0].filters.length, 13);
  assert.equal(
    search[0].filters[5].lower.toISOString(),
    "2024-02-28T17:00:00.000Z",
  );
  assert.equal(
    search[1].filters[5].lower.toISOString(),
    "2024-02-29T17:00:00.000Z",
  );
  assert.deepEqual(search[0].filters[7], search[1].filters[7]);
  for (const preset of [
    "today",
    "yesterday",
    "last7Days",
    "last30Days",
    "thisWeek",
    "lastWeek",
    "thisMonth",
    "lastMonth",
  ]) {
    const input = {
      filters: [{ field: "lastSyncedAt", operator: "preset", value: preset }],
    };
    assert.deepEqual(
      JSON.parse(filterPreferenceConfiguration(input).wire),
      input,
    );
  }
});

test("Preference validation retains Search limits before serialization and rejects Search-only keys", () => {
  for (const key of [
    "page",
    "pageSize",
    "stage",
    "customerId",
    "shipmentQ",
    "claim",
    "searchPhone",
    "hasCustomer",
    "selectedShipmentIds",
  ]) {
    assert.throws(() => filterPreferenceConfiguration({ [key]: "x" }), {
      code: "VALIDATION_ERROR",
    });
  }
  const sets = (count) => ({
    filters: [
      { field: "trackingCode", operator: "in", value: Array(count).fill("T") },
    ],
  });
  assert.deepEqual(
    JSON.parse(filterPreferenceConfiguration(sets(300)).wire),
    sets(300),
  );
  assert.throws(() => filterPreferenceConfiguration(sets(301)), {
    code: "VALIDATION_ERROR",
  });
  assert.throws(
    () =>
      filterPreferenceConfiguration({
        filters: [
          { field: "providerCreatedAt", operator: "eq", value: "2025-02-29" },
        ],
      }),
    { code: "VALIDATION_ERROR" },
  );
  assert.throws(() => filterPreferenceConfiguration({ q: "\ud800" }), {
    code: "VALIDATION_ERROR",
  });
  const contradictory = {
    filters: [
      { field: "weightKg", operator: "gt", value: "10" },
      { field: "weightKg", operator: "lt", value: "5" },
    ],
  };
  assert.deepEqual(
    JSON.parse(filterPreferenceConfiguration(contradictory).wire),
    contradictory,
  );
});

test("Preference replay budget counts compact serialized UTF-8 bytes, including escaping", () => {
  const exact = configurationOfSize(102400);
  const over = configurationOfSize(102401);
  const { wire } = filterPreferenceConfiguration(exact);
  assert.equal(Buffer.byteLength(wire, "utf8"), 102400);
  assert.ok(wire.includes('😀\\"\\\\\\n'));
  assert.ok(Buffer.byteLength(JSON.stringify(over), "utf16le") < 102400);
  assert.equal(shipmentSearchInput(over).filters.length, 3);
  assert.throws(() => filterPreferenceConfiguration(over), {
    code: "VALIDATION_ERROR",
  });
});

test("Preference pagination and revision policies use strict wire types and physical bounds", () => {
  assert.deepEqual(filterPreferencePage({ feature: "retail" }), {
    page: 1,
    pageSize: 20,
  });
  assert.throws(
    () =>
      filterPreferencePage({
        feature: "retail",
        page: "2147483647",
        pageSize: "100",
      }),
    { code: "VALIDATION_ERROR" },
  );
  for (const expectedRevision of [undefined, "0", "01", "2147483648", ["1"]])
    assert.throws(() => deleteFilterPreferenceInput({ expectedRevision }), {
      code: "VALIDATION_ERROR",
    });
  assert.equal(
    deleteFilterPreferenceInput({ expectedRevision: "2147483647" }),
    2147483647,
  );
  assert.doesNotThrow(() => checkPreferenceRevision(2147483647, 2147483647));
  assert.throws(() => checkPreferenceRevision(2147483647, 2147483647, true), {
    code: "REVISION_CONFLICT",
  });
});

test("Generated preferences operations reuse Search operator schema and omit owner metadata", () => {
  const api = JSON.parse(
    fs.readFileSync(
      path.resolve(__dirname, "../../openapi/openapi.json"),
      "utf8",
    ),
  );
  const {
    paths,
    components: { schemas },
  } = api;
  const collection = paths["/api/filter-preferences"];
  const record = paths["/api/filter-preferences/{id}"];
  assert.ok(
    collection.post.responses["201"] && collection.get.responses["200"],
  );
  assert.ok(
    record.get.responses["404"] &&
      record.put.responses["409"] &&
      record.delete.responses["204"],
  );
  assert.equal(record.patch, undefined);
  const config = schemas.CreateFilterPreferenceDto.properties.configuration;
  assert.equal(config.additionalProperties, false);
  assert.deepEqual(Object.keys(config.properties).sort(), [
    "filters",
    "q",
    "quickFilter",
  ]);
  assert.deepEqual(
    config.properties.filters,
    schemas.ShipmentSearchDto.properties.filters,
  );
  assert.deepEqual(
    schemas.ReplaceFilterPreferenceDto.properties.configuration,
    config,
  );
  assert.deepEqual(
    schemas.FilterPreferenceDto.properties.configuration,
    config,
  );
  assert.ok(!Object.hasOwn(schemas.FilterPreferenceDto.properties, "userId"));
  assert.equal(
    record.delete.parameters.find(({ name }) => name === "expectedRevision")
      .required,
    true,
  );
});
