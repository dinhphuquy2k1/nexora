const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const api = JSON.parse(
  fs.readFileSync(
    path.resolve(__dirname, "../../openapi/openapi.json"),
    "utf8",
  ),
);
test("Shipment OpenAPI describes integer pagination, null-only unavailable claims and decimal strings", () => {
  const schemas = api.components.schemas;
  for (const name of ["ShipmentQueryDto", "ShipmentHistoryQueryDto"]) {
    // Query DTOs are emitted as route parameters rather than component schemas.
    const route =
      name === "ShipmentQueryDto"
        ? "/api/shipments"
        : "/api/shipments/{id}/history";
    const params = api.paths[route].get.parameters;
    for (const key of ["page", "pageSize"]) {
      const p = params.find((p) => p.name === key).schema;
      assert.equal(p.type, "integer");
      assert.equal(p.minimum, 1);
      assert.equal(p.default, key === "page" ? 1 : 20);
      if (key === "pageSize") assert.equal(p.maximum, 100);
    }
  }
  assert.equal(schemas.ShipmentStatsDto.properties.claims.type, "integer");
  assert.equal(schemas.ShipmentStatsDto.properties.claims.nullable, true);
  assert.deepEqual(schemas.ShipmentStatsDto.properties.claims.enum, [null]);
  assert.equal(schemas.ShipmentChargeDto.properties.amount.type, "string");
  assert.equal(schemas.ShipmentChargeDto.properties.lineNo.type, "integer");
  assert.equal(
    schemas.ShipmentHistoryDto.properties.processorVersion.type,
    "integer",
  );
  const sdk = fs.readFileSync(
    path.resolve(__dirname, "../../../../packages/sdk/src/generated/api.ts"),
    "utf8",
  );
  assert.match(sdk, /\/api\/shipments/);
});

test("Shipment child contracts expose exact nullable item values and closed summaries", () => {
  const s = api.components.schemas;
  assert.ok(s.ShipmentSummaryDto.properties.chargeSummary);
  assert.ok(s.ShipmentSummaryDto.properties.milestoneSummary);
  assert.ok(s.ShipmentSummaryDto.properties.itemSummary);
  assert.equal(s.ShipmentItemDto.properties.unitValue.type, "string");
  assert.equal(s.ShipmentItemDto.properties.unitValue.nullable, true);
  assert.equal(s.ShipmentItemDto.properties.currency.nullable, true);
  assert.match(
    s.ShipmentItemDto.properties.unitValue.description,
    /no monetary arithmetic or rounding/,
  );
  assert.deepEqual(s.ShipmentMilestoneDto.properties.milestoneCode.enum, [
    "ORIGIN_RECEIVED",
    "ORIGIN_DISPATCHED",
    "DEST_RECEIVED",
    "DEST_DISPATCHED",
  ]);
  assert.ok(api.paths["/api/shipments"].get.responses["422"]);
  assert.equal(api.paths["/api/shipments"].get.responses["503"], undefined);
});

test("Shipment service contract is additive, nullable and separate from legacy fees", () => {
  const s = api.components.schemas;
  for (const name of ["ShipmentSummaryDto", "ShipmentDetailDto"])
    assert.ok(s[name].required.includes("serviceSummary"));
  for (const key of ["insurance", "counting", "fragileGoods", "foam"]) {
    assert.equal(s.ShipmentServiceSummaryDto.properties[key].type, "boolean");
    assert.equal(s.ShipmentServiceSummaryDto.properties[key].nullable, true);
  }
  assert.deepEqual(s.ShipmentServiceDto.properties.serviceCode.enum, [
    "INSURANCE",
    "COUNTING",
    "FRAGILE_GOODS",
    "FOAM",
  ]);
  assert.equal(s.ShipmentServiceDto.properties.enabled.type, "boolean");
  assert.notEqual(s.ShipmentServiceDto.properties.enabled.nullable, true);
  assert.ok(s.ShipmentDetailDto.required.includes("services"));
  for (const key of [
    "hasInsurance",
    "hasCounting",
    "hasWoodPacking",
    "hasBubbleWrap",
  ]) {
    assert.equal(s.ShipmentChargeSummaryDto.properties[key].deprecated, true);
    assert.equal(s.ShipmentChargeSummaryDto.properties[key].type, "boolean");
  }
});

test("ShipmentChargeSummary contract exposes required amount summaries for all four service fees", () => {
  const s = api.components.schemas;
  const chargeSummary = s.ShipmentChargeSummaryDto;
  for (const key of [
    "unitPrice",
    "domesticShipping",
    "insurance",
    "counting",
    "woodPacking",
    "bubbleWrap",
  ]) {
    assert.ok(chargeSummary.required.includes(key), `missing required ${key}`);
    assert.equal(
      chargeSummary.properties[key].$ref,
      "#/components/schemas/ShipmentAmountSummaryDto",
    );
  }
  assert.deepEqual(s.ShipmentAmountSummaryDto.properties.state.enum, [
    "NONE",
    "SINGLE",
    "MULTIPLE",
  ]);
  assert.equal(s.ShipmentAmountSummaryDto.properties.amount.type, "string");
  assert.equal(s.ShipmentAmountSummaryDto.properties.amount.nullable, true);
  assert.equal(s.ShipmentAmountSummaryDto.properties.currency.type, "string");
  assert.equal(s.ShipmentAmountSummaryDto.properties.currency.nullable, true);

  const sdk = fs.readFileSync(
    path.resolve(__dirname, "../../../../packages/sdk/src/generated/api.ts"),
    "utf8",
  );
  const block = sdk.match(/ShipmentChargeSummaryDto:\s*\{[\s\S]*?\n\s*\};/);
  assert.ok(block, "ShipmentChargeSummaryDto block missing from generated SDK");
  for (const key of ["insurance", "counting", "woodPacking", "bubbleWrap"])
    assert.match(block[0], new RegExp(`\\b${key}:`));
});

test("Shipment Customer assignment is additive, bounded and nullable where required", () => {
  const list = api.paths["/api/shipments"].get;
  const linked = list.parameters.find(({ name }) => name === "hasCustomer");
  assert.equal(linked.required, false);
  assert.equal(linked.schema.type, "boolean");
  const post = api.paths["/api/shipments/customer-assignment"].post;
  assert.ok(post.responses["200"]);
  assert.ok(post.responses["409"]);
  assert.equal(post.responses["201"], undefined);
  const schemas = api.components.schemas;
  assert.ok(schemas.ShipmentSummaryDto.required.includes("customer"));
  assert.equal(schemas.ShipmentSummaryDto.properties.customer.nullable, true);
  const items = schemas.ShipmentCustomerAssignmentDto.properties.shipments;
  assert.equal(items.minItems, 1);
  assert.equal(items.maxItems, 100);
  assert.ok(
    schemas.ShipmentCustomerAssignmentDto.required.includes(
      "confirmReassignment",
    ),
  );
  assert.ok(
    schemas.ShipmentAssignmentItemDto.required.includes("expectedCustomerId"),
  );
  assert.equal(
    schemas.ShipmentAssignmentItemDto.properties.expectedCustomerId.nullable,
    true,
  );
  assert.deepEqual(
    schemas.ShipmentAssignmentOutcomeDto.properties.action.enum,
    ["ASSIGNED", "REASSIGNED", "UNCHANGED"],
  );
});
