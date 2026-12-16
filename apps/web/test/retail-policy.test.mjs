import test from "node:test";
import { URLSearchParams } from "node:url";
import assert from "node:assert/strict";
import {
  parseRetailQuery,
  retailQueryString,
  tryRetailQueryString,
} from "../features/retail-packages/query.ts";
import {
  columnPreset,
  visibleColumns,
  searchColumns,
} from "../features/retail-packages/columns.ts";
test("query round-trip, bounded invalid inputs, duplicates and unknowns fail closed", () => {
  const q = {
    status: "at_origin",
    search: "áo & abc",
    page: 2,
    pageSize: 5,
    filters: [],
    customerId: undefined,
    shipmentQ: undefined,
  };
  const url = retailQueryString(q);
  assert.deepEqual(parseRetailQuery(new URLSearchParams(url)), q);
  assert.equal(parseRetailQuery(new URLSearchParams()).pageSize, 10);
  for (const raw of [
    "page=0",
    "page=1&page=2",
    "status=bogus",
    "pageSize=3",
    "unknown=1",
    "page=999999999999999",
    "customerId=not-a-uuid",
    "shipmentQ=abc",
    "search=" + "a".repeat(257),
  ])
    assert.throws(() => parseRetailQuery(new URLSearchParams(raw)), raw);
  const history = [
    url,
    retailQueryString({ ...q, status: "all", page: 1 }),
    url,
  ];
  assert.deepEqual(
    history.map((s) => parseRetailQuery(new URLSearchParams(s)))[2],
    q,
  );
});
test("column presets have one registry, required tracking survives every visibility choice", () => {
  assert.equal(visibleColumns(columnPreset("all")).length, 21);
  assert.equal(visibleColumns(columnPreset("default")).length, 20);
  assert.equal(visibleColumns(columnPreset("basic")).length, 8);
  assert.ok(
    visibleColumns({ trackingCode: false }).some(
      (c) => c.id === "trackingCode",
    ),
  );
  assert.equal(searchColumns("VẬN ĐƠN")[0].id, "trackingCode");
});

test("legacy Unicode filters do not expand the newly serialized URL", () => {
  const values = Array.from({ length: 24 }, (_, i) => ({
    field: "trackingCode",
    operator: "contains",
    value: String(i) + "á".repeat(198),
  }));
  const url = tryRetailQueryString({
    status: "all",
    search: "",
    page: 1,
    pageSize: 10,
    filters: values,
  });
  assert.ok(url);
  assert.equal(new URLSearchParams(url).has("filters"), false);
});
