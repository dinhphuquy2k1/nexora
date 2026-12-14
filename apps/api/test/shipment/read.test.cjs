require("reflect-metadata");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  ShipmentService,
} = require("../../dist/shipment/application/shipment.service");
test("Shipment read service rejects invalid queries/UUID before port; claims are explicitly unavailable", async () => {
  const calls = [];
  const service = new ShipmentService({
    search: async (owner, q) => {
      calls.push([owner, q]);
      return {};
    },
    get: async () => ({}),
  });
  for (const query of [
    { page: "0" },
    { pageSize: "101" },
    { stage: "BAD" },
    { q: ["x"] },
    { extra: "field" },
  ])
    await assert.rejects(
      service.search({ id: "owner" }, query),
      (e) => e.getStatus() === 400,
    );
  await assert.rejects(
    service.get({ id: "owner" }, "bad"),
    (e) => e.getStatus() === 400,
  );
  await assert.rejects(
    service.search({ id: "owner" }, { claim: "open" }),
    (e) =>
      e.getStatus() === 422 &&
      e.getResponse().code === "CLAIM_FILTER_UNAVAILABLE",
  );
  assert.equal(calls.length, 0);
  await service.search({ id: "owner" }, {});
  assert.equal(calls[0][0], "owner");
  assert.equal(calls[0][1].pageSize, 20);
});

test("Nest application shutdown disconnects Shipment read pool and keeps unused adapters lazy", async () => {
  const { Module } = require("@nestjs/common");
  const { NestFactory } = require("@nestjs/core");
  const {
    ShipmentAdapter,
  } = require("../../dist/shipment/infrastructure/shipment.adapter");
  const {
    ShipmentReadPort,
  } = require("../../dist/shipment/application/shipment-read.port");
  const {
    ShipmentWritePort,
  } = require("../../dist/shipment/application/shipment-write.port");
  let disconnected = 0;
  const active = new ShipmentAdapter("unused"),
    unused = new ShipmentAdapter("unused");
  active.instance = {
    $disconnect: async () => {
      disconnected++;
    },
  };
  class FixtureModule {}
  Module({
    providers: [
      { provide: ShipmentReadPort, useValue: active },
      { provide: ShipmentWritePort, useExisting: ShipmentReadPort },
      { provide: "unused", useValue: unused },
    ],
  })(FixtureModule);
  const context = await NestFactory.createApplicationContext(FixtureModule, {
    logger: false,
  });
  try {
    assert.strictEqual(
      context.get(ShipmentReadPort),
      context.get(ShipmentWritePort),
    );
    assert.equal(unused.instance, undefined);
  } finally {
    await context.close();
  }
  assert.equal(disconnected, 1);
  assert.equal(unused.instance, undefined);
});

test("Shipment list batches all child summaries within its locked transaction", async () => {
  const {
    ShipmentAdapter,
  } = require("../../dist/shipment/infrastructure/shipment.adapter");
  const adapter = new ShipmentAdapter("unused");
  const calls = [];
  const root = {
    id: "00000000-0000-4000-8000-000000000001",
    logisticsStage: "UNKNOWN",
    provider: null,
    providerAttributes: null,
    customerId: null,
    customer: null,
  };
  const { Prisma } = require("@nexora/database");
  adapter.instance = {
    $transaction: async (fn) =>
      fn({
        $queryRaw: async (first, ...values) => {
          const sql =
            Array.isArray(first) && Object.hasOwn(first, "raw")
              ? Prisma.sql(first, ...values)
              : first;
          const text = sql.sql;
          calls.push(text);
          if (text.includes("set_config(")) return [];
          if (text.includes("FROM users")) return [{ status: "ACTIVE" }];
          if (text.includes("GROUP BY s.logistics_stage"))
            return [{ stage: "UNKNOWN", count: 1 }];
          if (text.includes("FROM shipments s")) return [root];
          if (text.includes("shipment_charges"))
            return [
              {
                shipmentId: root.id,
                chargeCode: "UNIT_PRICE",
                count: 1,
                amount: "1234567890123456.78",
                currency: "CNY",
              },
            ];
          if (text.includes("shipment_milestones"))
            return [
              {
                shipmentId: root.id,
                milestoneCode: "DEST_RECEIVED",
                occurredAt: new Date("2026-11-14T00:00:00Z"),
                locationName: "Warehouse",
              },
            ];
          if (text.includes("shipment_services")) return [];
          if (text.includes("shipment_items"))
            return [
              { shipmentId: root.id, firstName: "Product", lineCount: 2 },
            ];
          throw Error("Unexpected fixture SQL");
        },
      }),
  };
  const result = await adapter.search("00000000-0000-4000-8000-000000000002", {
    filters: [],
    page: 1,
    pageSize: 20,
  });
  assert.equal(calls.length, 8);
  assert.equal(calls.filter((sql) => sql.includes("ANY(")).length, 4);
  assert.equal(
    result.shipments[0].chargeSummary.unitPrice.amount,
    "1234567890123456.78",
  );
  assert.equal(result.shipments[0].milestoneSummary.destWarehouse, "Warehouse");
  assert.deepEqual(result.shipments[0].itemSummary, {
    firstName: "Product",
    lineCount: 2,
  });
});

test("Shipment chargeSummary projects all four service fees identically in list and detail without N+1 queries", async () => {
  const {
    ShipmentAdapter,
  } = require("../../dist/shipment/infrastructure/shipment.adapter");
  const { Prisma } = require("@nexora/database");
  const owner = "00000000-0000-4000-8000-000000000002";
  const idA = "00000000-0000-4000-8000-000000000011";
  const idB = "00000000-0000-4000-8000-000000000012";
  const rootA = {
    id: idA,
    logisticsStage: "TO_ORIGIN_WAREHOUSE",
    provider: "uniship",
    providerAttributes: null,
    customerId: null,
    customer: null,
  };
  const rootB = {
    id: idB,
    logisticsStage: "AT_ORIGIN_WAREHOUSE",
    provider: "uniship",
    providerAttributes: null,
    customerId: null,
    customer: null,
  };

  let mode = "two";
  let calls = [];
  const adapter = new ShipmentAdapter("unused");
  adapter.instance = {
    $transaction: async (fn) =>
      fn({
        $queryRaw: async (first, ...values) => {
          const sql =
            Array.isArray(first) && Object.hasOwn(first, "raw")
              ? Prisma.sql(first, ...values)
              : first;
          const text = sql.sql;
          calls.push(text);
          if (text.includes("set_config(")) return [];
          if (text.includes("FROM users")) {
            return [
              { status: mode === "unauthorized" ? "DISABLED" : "ACTIVE" },
            ];
          }
          if (text.includes("GROUP BY s.logistics_stage")) {
            return mode === "empty"
              ? []
              : [
                  { stage: "TO_ORIGIN_WAREHOUSE", count: 1 },
                  { stage: "AT_ORIGIN_WAREHOUSE", count: 1 },
                ];
          }
          if (text.includes("FROM shipments s")) {
            assert.match(text, /sync_hidden_at IS NULL/);
            assert.match(text, /owner_user_id/);
            if (mode === "empty" || mode === "hiddenOrForeign") return [];
            return text.includes("s.id =") ? [rootA] : [rootA, rootB];
          }
          if (text.includes("shipment_charges")) {
            const grouped = [
              {
                shipmentId: idA,
                chargeCode: "INSURANCE",
                count: 1,
                amount: "0.00",
                currency: "VND",
              },
              {
                shipmentId: idA,
                chargeCode: "COUNTING",
                count: 1,
                amount: "50000.00",
                currency: "VND",
              },
              {
                shipmentId: idA,
                chargeCode: "WOOD_PACKING",
                count: 2,
                amount: null,
                currency: null,
              },
              {
                shipmentId: idB,
                chargeCode: "BUBBLE_WRAP",
                count: 1,
                amount: "15000.00",
                currency: "VND",
              },
            ];
            if (text.includes("ANY(")) return grouped;
            return [
              {
                id: "00000000-0000-4000-8000-000000000101",
                lineNo: 1,
                chargeCode: "INSURANCE",
                amount: "0.00",
                currency: "VND",
                providerLabel: null,
                count: 1,
              },
              {
                id: "00000000-0000-4000-8000-000000000102",
                lineNo: 2,
                chargeCode: "COUNTING",
                amount: "50000.00",
                currency: "VND",
                providerLabel: null,
                count: 1,
              },
              {
                id: "00000000-0000-4000-8000-000000000103",
                lineNo: 3,
                chargeCode: "WOOD_PACKING",
                amount: "20000.00",
                currency: "VND",
                providerLabel: "Gỗ 1",
                count: 2,
              },
              {
                id: "00000000-0000-4000-8000-000000000104",
                lineNo: 4,
                chargeCode: "WOOD_PACKING",
                amount: "30000.00",
                currency: "VND",
                providerLabel: "Gỗ 2",
                count: 2,
              },
            ];
          }
          if (
            text.includes("shipment_services") ||
            text.includes("shipment_milestones") ||
            text.includes("shipment_items")
          )
            return [];
          throw Error("Unexpected SQL: " + text);
        },
      }),
  };

  const list = await adapter.search(owner, {
    filters: [],
    page: 1,
    pageSize: 20,
  });
  assert.equal(list.shipments.length, 2);
  assert.equal(calls.length, 8);
  assert.equal(calls.filter((s) => s.includes("ANY(")).length, 4);

  const expectedA = {
    unitPrice: { state: "NONE", amount: null, currency: null },
    domesticShipping: { state: "NONE", amount: null, currency: null },
    insurance: { state: "SINGLE", amount: "0.00", currency: "VND" },
    counting: { state: "SINGLE", amount: "50000.00", currency: "VND" },
    woodPacking: { state: "MULTIPLE", amount: null, currency: null },
    bubbleWrap: { state: "NONE", amount: null, currency: null },
    hasInsurance: true,
    hasCounting: true,
    hasWoodPacking: true,
    hasBubbleWrap: false,
  };
  const expectedB = {
    unitPrice: { state: "NONE", amount: null, currency: null },
    domesticShipping: { state: "NONE", amount: null, currency: null },
    insurance: { state: "NONE", amount: null, currency: null },
    counting: { state: "NONE", amount: null, currency: null },
    woodPacking: { state: "NONE", amount: null, currency: null },
    bubbleWrap: { state: "SINGLE", amount: "15000.00", currency: "VND" },
    hasInsurance: false,
    hasCounting: false,
    hasWoodPacking: false,
    hasBubbleWrap: true,
  };
  assert.deepEqual(list.shipments[0].chargeSummary, expectedA);
  assert.deepEqual(list.shipments[1].chargeSummary, expectedB);

  calls = [];
  const detailA = await adapter.get(owner, idA);
  assert.deepEqual(detailA.chargeSummary, expectedA);
  assert.equal(calls.length, 6);

  calls = [];
  mode = "empty";
  await adapter.search(owner, { filters: [], page: 1, pageSize: 20 });
  assert.equal(
    calls.some((s) => /shipment_(charges|milestones|items|services)/.test(s)),
    false,
  );

  calls = [];
  mode = "hiddenOrForeign";
  await assert.rejects(adapter.get(owner, idA), (e) => e.code === "NOT_FOUND");
  assert.equal(
    calls.some((s) => s.includes("shipment_charges")),
    false,
  );

  calls = [];
  mode = "unauthorized";
  await assert.rejects(
    adapter.search(owner, { filters: [], page: 1, pageSize: 20 }),
    (e) => e.code === "UNAUTHORIZED",
  );
  assert.equal(calls.length, 2);
});
