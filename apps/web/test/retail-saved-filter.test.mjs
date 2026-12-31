import { URLSearchParams } from "node:url";
import assert from "node:assert/strict";
import test from "node:test";
import * as query from "../features/retail-packages/query.ts";
import {
  createSavedFilterApi,
  savedFilterError,
} from "../features/retail-packages/saved-filter-api.ts";
import { ShipmentApiError } from "../features/retail-packages/errors.ts";
import { shipmentListQuery } from "../features/retail-packages/presentation.ts";

const equal = query.areSavedConfigurationsEqual;
const id = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
const customer = { field: "customerId", operator: "in", value: [id, other] };
const stage = {
  field: "logisticsStage",
  operator: "in",
  value: ["DELIVERED", "TO_DEST_WAREHOUSE"],
};
const filters = (...filters) => ({ filters });
test("B01 sets use canonical identity, clauses retain their order", () => {
  const tracking = { field: "trackingCode", operator: "in", value: ["A", "b"] };
  const original = filters(customer, stage, tracking);
  assert.ok(
    equal(
      original,
      filters(
        { ...customer, value: [other, id] },
        { ...stage, value: stage.value.toReversed() },
        { ...tracking, value: ["B", "a"] },
      ),
    ),
  );
  assert.ok(!equal(original, filters(stage, customer, tracking)));
  assert.ok(
    !equal(filters(customer), filters({ ...customer, operator: "notIn" })),
  );
  assert.ok(!equal(filters(customer), filters({ ...customer, value: [id] })));
});
test("B02 decimals retain precision, currency, operators and range direction", () => {
  const weight = (value, operator = "eq") =>
    filters({ field: "weightKg", operator, value });
  for (const value of ["5.0", "5.000"])
    assert.ok(equal(weight("5"), weight(value)));
  for (const value of ["5.0001", "5.001"])
    assert.ok(!equal(weight("5"), weight(value)));
  assert.ok(!equal(weight("5"), weight("5", "gt")));
  for (const ends of [
    ["2", "1"],
    ["1", "3"],
  ])
    assert.ok(!equal(weight(["1", "2"], "between"), weight(ends, "between")));
  const price = (currency, amount) =>
    filters({
      field: "freightUnitPrice",
      operator: "eq",
      value: { amount, currency, unit: "kg" },
    });
  assert.ok(
    equal(
      price("JPY", "9999999999999999.1"),
      price("JPY", "9999999999999999.10"),
    ),
  );
  assert.ok(
    !equal(
      price("JPY", "9999999999999999.11"),
      price("JPY", "9999999999999999.10"),
    ),
  );
  assert.ok(!equal(price("USD", "5"), price("JPY", "5")));
});
test("B03 dynamic dates differ from fixed ranges and saved state excludes navigation", () => {
  const preset = {
    field: "originReceivedAt",
    operator: "preset",
    value: "last7Days",
  };
  assert.ok(!equal(filters(preset), filters({ ...preset, value: "today" })));
  assert.ok(
    !equal(
      filters(preset),
      filters({
        ...preset,
        operator: "between",
        value: ["2026-12-10", "2026-12-16"],
      }),
    ),
  );
  const current = {
    ...query.DEFAULT_RETAIL_QUERY,
    ...filters(preset),
    page: 3,
    pageSize: 50,
    status: "delivered",
    customerId: id,
    shipmentQ: "scope",
  };
  assert.deepEqual(query.savedConfiguration(current), filters(preset));
  assert.ok(equal(filters(preset), query.savedConfiguration(current)));
});
test("B04 empty, trimmed, case-sensitive q and compatible linkage are reversible and immutable", () => {
  const linked = { quickFilter: "linked" };
  const legacy = filters({ field: "hasCustomer", operator: "eq", value: true });
  assert.ok(equal({}, { q: "  ", filters: [] }));
  assert.ok(equal({ q: " A " }, { q: "A" }));
  assert.ok(!equal({ q: "a" }, { q: "A" }));
  assert.ok(equal(legacy, linked));
  assert.ok(!equal(legacy, { quickFilter: "unlinked" }));
  for (const conflict of [
    { ...legacy, quickFilter: "unlinked" },
    { ...filters(customer), quickFilter: "unlinked" },
  ]) {
    assert.equal(
      query.applySavedFilters(query.DEFAULT_RETAIL_QUERY, conflict),
      null,
    );
    assert.ok(!equal(conflict, conflict));
  }
  const frozen = Object.freeze({
    filters: Object.freeze([
      Object.freeze({ ...customer, value: Object.freeze([other, id]) }),
    ]),
  });
  assert.ok(!equal(frozen, {}));
  assert.ok(equal(frozen, filters(customer)));
  assert.deepEqual(frozen.filters[0].value, [other, id]);
});
test("D02 apply retains valid scope, tab and page size, advanced stage resets the tab", () => {
  const before = {
    ...query.DEFAULT_RETAIL_QUERY,
    status: "delivered",
    page: 3,
    pageSize: 50,
    customerId: id,
    shipmentQ: "scope",
    search: "old",
    quickFilter: "unlinked",
  };
  const after = query.applySavedFilters(before, {
    q: "new",
    ...filters(customer),
  });
  assert.deepEqual(shipmentListQuery(after), {
    page: 1,
    pageSize: 50,
    stage: "DELIVERED",
    customerId: id,
    q: "new",
    filters: [customer],
  });
  const navigation = query.parseRetailQuery(
    new URLSearchParams(query.retailQueryString(after)),
  );
  assert.equal(navigation.customerId, id);
  assert.equal(navigation.page, 1);
  assert.equal(navigation.shipmentQ, "scope");
  assert.deepEqual(navigation.filters, []);
  const staged = query.applySavedFilters(before, filters(stage));
  assert.equal(staged.status, "all");
  assert.deepEqual(shipmentListQuery(staged), {
    customerId: id,
    shipmentQ: "scope",
    page: 1,
    pageSize: 50,
    filters: [stage],
  });
});

const record = {
  id,
  revision: 7,
  feature: "retail",
  schemaVersion: 1,
  name: "Example",
  configuration: {},
  createdAt: "2026-12-16T00:00:00Z",
  updatedAt: "2026-12-16T00:00:00Z",
};
function client(method, status, data, calls = []) {
  return createSavedFilterApi({
    [method]: async (path, args) => {
      calls.push({ path, args });
      return { response: new globalThis.Response(null, { status }), data };
    },
  });
}
test("C01–C03 write envelope excludes intent and DELETE uses only the target revision query", async () => {
  const calls = [];
  await client("POST", 201, { preference: record }, calls).create(
    record.name,
    {},
  );
  await client("PUT", 200, { preference: record }, calls).replace(
    record,
    record.name,
    {},
  );
  await client("DELETE", 204, undefined, calls).remove(record);
  assert.deepEqual(calls, [
    {
      path: "/api/filter-preferences",
      args: {
        body: { name: record.name, configuration: {}, feature: "retail" },
      },
    },
    {
      path: "/api/filter-preferences/{id}",
      args: {
        params: { path: { id } },
        body: { expectedRevision: 7, name: record.name, configuration: {} },
      },
    },
    {
      path: "/api/filter-preferences/{id}",
      args: { params: { path: { id }, query: { expectedRevision: 7 } } },
    },
  ]);
});
test("C04 malformed successes and mismatched IDs cannot acknowledge a mutation or replace Detail", async () => {
  await assert.rejects(client("POST", 201, {}).create("Example", {}));
  await assert.rejects(
    client("POST", 201, { preference: { id } }).create("Example", {}),
  );
  await assert.rejects(
    client("PUT", 200, { preference: { ...record, id: other } }).replace(
      record,
      "Example",
      {},
    ),
  );
  await assert.rejects(client("GET", 200, { preference: record }).get(other));
  await assert.rejects(client("DELETE", 200, {}).remove(record));
  await assert.rejects(client("GET", 200, {}).list(1));
});
test("C05 UTF-8 envelope at 102400 dispatches once, 102401 is blocked locally", async () => {
  for (const method of ["POST", "PUT"]) {
    const calls = [];
    const api = client(
      method,
      method === "POST" ? 201 : 200,
      { preference: record },
      calls,
    );
    const write = (q) =>
      method === "POST"
        ? api.create("漢", { q })
        : api.replace(record, "漢", { q });
    const extra =
      method === "POST" ? { feature: "retail" } : { expectedRevision: 7 };
    const length =
      102400 -
      Buffer.byteLength(
        JSON.stringify({ name: "漢", configuration: { q: "" }, ...extra }),
      );
    const exact = "漢".repeat(Math.floor(length / 3)) + "a".repeat(length % 3);
    await write(exact);
    assert.equal(Buffer.byteLength(JSON.stringify(calls[0].args.body)), 102400);
    await assert.rejects(write(exact + "b"), { status: 413 });
    assert.equal(calls.length, 1);
  }
});
test("C05 SDK statuses preserve safe mapping and dispatched failure", async () => {
  for (const [status, message] of [
    [400, /không hợp lệ/],
    [401, /hết hạn/],
    [403, /không có quyền/],
    [404, /không còn/],
    [409, /thay đổi/],
    [413, /dung lượng/],
    [429, /quá nhiều/],
    [503, /Không thể/],
  ]) {
    const calls = [];
    await assert.rejects(
      client("POST", status, undefined, calls).create("Example", {}),
      (error) =>
        error instanceof ShipmentApiError &&
        error.status === status &&
        message.test(savedFilterError(error)),
    );
    assert.equal(calls.length, 1);
  }
});

test("C04 unreadable nested criteria cannot become an active response", async () => {
  for (const configuration of [
    { quickFilter: "bad" },
    filters(null),
    filters({ ...customer, value: [1] }),
    filters({ field: "hasCustomer", operator: "eq", value: "false" }),
    filters({ field: "weightKg", operator: "gt", value: "bogus" }),
    filters({ field: "weightKg", operator: "between", value: ["3"] }),
    filters({
      field: "freightUnitPrice",
      operator: "eq",
      value: { amount: null },
    }),
    filters({ field: "unexpected", operator: "eq", value: "bad" }),
  ])
    await assert.rejects(
      client("POST", 201, { preference: { ...record, configuration } }).create(
        "Example",
        {},
      ),
    );
  const literal = {
    ...record,
    configuration: filters({
      field: "trackingCode",
      operator: "in",
      value: ["A,B", "C\nD"],
    }),
  };
  assert.deepEqual(
    await client("GET", 200, { preference: literal }).get(id),
    literal,
  );
});

test("R11 prior Saved ranges round-trip with the original revision and validated unit", async () => {
  const freight = {
    field: "freightUnitPrice",
    operator: "between",
    value: { min: "9.99", max: "10.00", currency: "VND", unit: "kg" },
  };
  const configuration = filters(
    freight,
    { field: "weightKg", operator: "between", value: ["10", "15"] },
    { field: "lastSyncedAt", operator: "preset", value: "lastMonth" },
  );
  const prior = { ...record, configuration };
  const loaded = await client("GET", 200, { preference: prior }).get(id);
  const calls = [];
  const updated = await client(
    "PUT",
    200,
    { preference: { ...prior, revision: 8 } },
    calls,
  ).replace(loaded, loaded.name, loaded.configuration);
  assert.deepEqual(calls[0].args.body, {
    configuration,
    name: record.name,
    expectedRevision: 7,
  });
  assert.equal(loaded.revision, 7);
  assert.equal(updated.revision, 8);
  for (const invalid of [
    { ...freight, operator: "unknown" },
    { ...freight, value: { ...freight.value, unit: "lb" } },
  ])
    await assert.rejects(
      client("GET", 200, {
        preference: { ...record, configuration: filters(invalid) },
      }).get(id),
      /MALFORMED_PREFERENCE_RESPONSE/,
    );
});
