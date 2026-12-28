import test from "node:test";
import assert from "node:assert/strict";
import { TextEncoder } from "node:util";
import { ShipmentSearchOperators } from "@nexora/shared/shipment";
import * as f from "../features/retail-packages/filters.ts";
import {
  DEFAULT_RETAIL_QUERY as initial,
  RETAIL_SEARCH_LENGTH,
} from "../features/retail-packages/query.ts";
import { shipmentListQuery } from "../features/retail-packages/presentation.ts";
import { previewFilter } from "../features/retail-packages/filter-validation.ts";
import { detectContradictions } from "../features/retail-packages/filter-contradictions.ts";

const id = (i) => "abc00000-0000-0000-0000-" + String(i).padStart(12, "0");
const ids = Array.from({ length: 100 }, (_, i) => id(i));
function ok(...args) {
  const result = f.validateDraft(...args);
  assert.equal(result.ok, true, JSON.stringify(result.issues));
  assert.deepEqual(result.condition, f.createCondition(...args));
  return result.condition;
}
function check(result, code, target = "form") {
  assert.equal(result.ok, false);
  assert.equal(result.issue.code, code);
  assert.equal(result.issue.target, target);
  return result.issue;
}
const invalid = (code, target, ...args) => {
  const result = f.validateDraft(...args);
  assert.equal(result.ok, false);
  return check({ ok: result.ok, issue: result.issues[0] }, code, target);
};
const sample = (field, op) => {
  if (f.isPresence(op)) return ["ignored"];
  if (field === "hasCustomer") return ["false"];
  if (field === "customerId" || field === "logisticsStage")
    return ["", "", [field === "customerId" ? id(1) : "UNKNOWN"]];
  if (f.isDateField(field))
    return op === "preset" ? ["today"] : ["01/01/2026", "02/01/2026"];
  return ["1", "2", [], "JPY"];
};
test("VLD01 SDK shapes for all 13 fields and 98 allowed pairs", () => {
  let n = 0;
  for (const [field, ops] of Object.entries(ShipmentSearchOperators)) {
    for (const op of ops) {
      const c = ok(field, op, ...sample(field, op));
      n++;
      assert.equal(c.field, field);
      assert.equal(c.operator, op);
      if (f.isPresence(op)) assert.ok(!("value" in c));
      else if (field === "freightUnitPrice")
        assert.deepEqual(
          Object.keys(c.value).sort(),
          op === "between"
            ? ["currency", "max", "min", "unit"]
            : ["amount", "currency", "unit"],
        );
      else if (f.isSet(op) || op === "between")
        assert.equal(c.value.length, op === "between" ? 2 : 1);
      else
        assert.equal(
          typeof c.value,
          field === "hasCustomer" ? "boolean" : "string",
        );
    }
    invalid(
      "operator",
      "operator",
      field,
      ops.includes("before") ? "contains" : "before",
      "x",
    );
  }
  assert.equal(Object.keys(ShipmentSearchOperators).length, 13);
  assert.equal(n, 98);
  invalid("field", "field", "warehouse", "eq", "x");
  invalid("operator", "operator", "productName", "isMissing", "");
});
test("VLD02 UTF-16, malformed text and literal symbols", () => {
  for (const x of ["", "  "])
    invalid("required", "first", "trackingCode", "eq", x);
  for (const x of ["X\0Y", "\ud800"])
    invalid("invalidText", "first", "trackingCode", "eq", x);
  invalid("invalidText", "first", "productName", "eq", "\u0301");
  const emoji = "😀".repeat(100);
  assert.equal(ok("productName", "eq", emoji).value, emoji);
  const issue = invalid(
    "textLength",
    "first",
    "productName",
    "contains",
    emoji + "a",
  );
  assert.equal(issue.max, 200);
  assert.equal(issue.actual, 201);
  assert.equal(ok("trackingCode", "contains", " %_*\\ ").value, "%_*\\");
  assert.equal(RETAIL_SEARCH_LENGTH, 256);
});
test("VLD03 decimal causes, domain and exact weight", () => {
  for (const x of ["0", "-0", "-0.000", "9999999.999"])
    assert.equal(ok("weightKg", "gte", x).value, x);
  for (const [x, code] of [
    ["-1", "negative"],
    ["10000000", "precision"],
    ["1.0001", "scale"],
    ["1e3", "decimal"],
  ])
    invalid(code, "first", "weightKg", "gte", x);
  invalid("required", "last", "weightKg", "between", "5");
  invalid("scale", "last", "weightKg", "between", "0", "1.0001");
});
test("VLD04 price syntax, unit and precision", () => {
  const price = (x, c) => ["freightUnitPrice", "gt", x, "", [], c];
  assert.deepEqual(ok(...price("0", "JPY")).value, {
    currency: "JPY",
    amount: "0",
    unit: "kg",
  });
  ok(...price("9999999999999999.99", "CNY"));
  invalid("precision", "first", ...price("10000000000000000", "CNY"));
  invalid("scale", "first", ...price("1.234", "CNY"));
  invalid("required", "currency", ...price("0", ""));
  invalid("currency", "currency", ...price("0", "A1A"));
  assert.deepEqual(
    ok("freightUnitPrice", "between", "0", "0", [], "AAA").value,
    { min: "0", max: "0", currency: "AAA", unit: "kg" },
  );
  assert.deepEqual(ok("freightUnitPrice", "isMissing", "bad"), {
    field: "freightUnitPrice",
    operator: "isMissing",
  });
});
test("VLD05 Vietnamese calendar, bounds and presets", () => {
  const field = "lastSyncedAt",
    leap = "29/02/2024";
  for (const d of ["29/02/2025", "31/04/2026", "01/01/0000"])
    invalid("date", "first", field, "eq", d);
  invalid("preset", "first", field, "preset", "unknown");
  invalid("required", "first", field, "between", "", leap);
  invalid("required", "last", field, "between", leap);
  invalid("order", "last", field, "between", leap, "01/01/2024");
  assert.deepEqual(ok(field, "between", leap, leap).value, [
    "2024-02-29",
    "2024-02-29",
  ]);
});
test("VLD06 linkage, UUID syntax and stage vocabulary", () => {
  assert.equal(ok("hasCustomer", "eq", "false").value, false);
  invalid("boolean", "first", "hasCustomer", "eq", "no");
  invalid("required", "selected", "customerId", "in", "");
  invalid("uuid", "selected", "customerId", "in", "", "", ["bad"]);
  assert.deepEqual(ok("customerId", "in", "", "", [id(5)]).value, [id(5)]);
  invalid("stage", "selected", "logisticsStage", "notIn", "", "", [
    "not-a-stage",
  ]);
  ok("logisticsStage", "notIn", "", "", ["UNKNOWN"]);
});
test("VLD07 raw paste vs canonical distinct vs literal saved batch", () => {
  assert.deepEqual(
    ok("customerId", "in", "", "", [...ids, id(0).toUpperCase()]).value,
    ids,
  );
  invalid("setLimit", "selected", "customerId", "in", "", "", [
    ...ids,
    id(100),
  ]);
  const paste = ids.join("\n");
  assert.equal(
    ok("trackingCode", "in", paste + ", " + id(0).toUpperCase()).value.length,
    100,
  );
  invalid("setLimit", "first", "trackingCode", "in", paste + "," + id(101));
  invalid(
    "pasteLimit",
    "first",
    "trackingCode",
    "in",
    Array(301).fill("x").join(","),
  );
  assert.equal(
    invalid(
      "textLength",
      "first",
      "trackingCode",
      "in",
      "x,y," + "a".repeat(201),
    ).position,
    3,
  );
  const c = {
    field: "trackingCode",
    operator: "in",
    value: ["A,B", "C\nD", "E\tF"],
  };
  assert.deepEqual(f.preserveTrackingBatch(c, "notIn").value, c.value);
});
const text = (i) => ({
  field: "trackingCode",
  operator: "contains",
  value: "code" + i,
});
const full = Array.from({ length: 24 }, (_, i) => text(i));
const query = (filters) => ({
  ...initial,
  filters,
  page: 4,
  quickFilter: "linked",
});
const edit = (filters, index, c) =>
  previewFilter(query(filters), c, { index, condition: filters[index] });
test("VLD08 exact post-edit condition slots and linkage index", () => {
  assert.equal(
    previewFilter(query(full.slice(1)), full[0], {}).query.filters.length,
    24,
  );
  check(previewFilter(query(full), text(25), {}), "conditionLimit");
  for (const i of [0, 11, 23]) {
    const next = edit(full, i, text(25)).query;
    assert.equal(next.filters.length, 24);
    assert.deepEqual(next.filters[i], text(25));
    assert.equal(next.page, 1);
  }
  const linked = { index: -1, condition: ok("hasCustomer", "eq", "true") };
  const unlinked = ok("hasCustomer", "eq", "false");
  assert.equal(
    previewFilter(query(full), unlinked, linked).query.filters.length,
    24,
  );
  check(previewFilter(initial, unlinked, linked), "stale");
  const confirmed = previewFilter(
    query([ok("customerId", "in", "", "", [id(1)]), text(2)]),
    unlinked,
    linked,
  );
  assert.equal(confirmed.confirm, true);
  assert.deepEqual(confirmed.query.filters, [text(2)]);
});
const codes = (prefix, n) => ({
  field: "trackingCode",
  operator: "in",
  value: Array.from({ length: n }, (_, i) => prefix + i),
});
test("VLD09 raw wire operand budget including metadata and duplicate elements", () => {
  const ranges = [codes("a", 100), codes("b", 100), codes("c", 96)];
  const price = ok("freightUnitPrice", "between", "0", "5", [], "EUR");
  const scalar = ok("freightUnitPrice", "eq", "0", "", [], "EUR");
  const present = ok("weightKg", "isPresent", "");
  assert.equal(f.filterLimitsError([...ranges, price, present]), undefined);
  const extra = [...ranges.slice(0, 2), codes("c", 97)];
  assert.equal(f.filterLimitsError([...extra, price]).actual, 301);
  assert.equal(f.filterLimitsError([...extra, scalar]), undefined);
  extra[2].value.push("c1");
  assert.equal(f.filterLimitsError([...extra, scalar]).code, "operandLimit");
  assert.equal(
    f.filterLimitsError([...extra, ok("weightKg", "between", "0", "1")]),
    undefined,
  );
  const collapsed = ok("trackingCode", "in", Array(300).fill("x").join(","));
  assert.equal(f.filterLimitsError([...ranges, collapsed]), undefined);
});
test("VLD10 replacements, canonical duplicate and stale intent", () => {
  for (const [a, b] of [
    [ok("weightKg", "eq", "5"), ok("weightKg", "eq", "5.000")],
    [
      ok("customerId", "in", "", "", ids),
      ok("customerId", "in", "", "", [...ids].reverse()),
    ],
    [ok("productName", "eq", "Áo"), ok("productName", "eq", "ao")],
  ]) {
    assert.ok(edit([a], 0, b).ok);
    check(edit([a, text(1)], 1, b), "duplicate");
    check(
      previewFilter(query([text(1)]), b, { index: 0, condition: a }),
      "stale",
    );
  }
  assert.ok(
    previewFilter(
      query([ok("lastSyncedAt", "preset", "today")]),
      ok("lastSyncedAt", "eq", "31/12/2026"),
      {},
    ).ok,
  );
});
test("VLD11 reversed draft fails, incompatible valid clauses commit", () => {
  invalid("order", "last", "weightKg", "between", "20", "5");
  const r = previewFilter(
    query([ok("weightKg", "gt", "20")]),
    ok("weightKg", "lt", "5"),
    {},
  );
  assert.ok(r.ok);
  assert.equal(detectContradictions(r.query.filters, new Date(0)).length, 1);
});
test("VLD12 full UTF-8 Search request includes pagination and Vietnamese text", async () => {
  const arrays = ["a", "b", "c"].map((key) =>
    codes(key + "ệ".repeat(110), 100),
  );
  const current = {
    ...initial,
    page: 4,
    filters: arrays.slice(0, 2),
    search: "kiện",
  };
  const size = () =>
    new TextEncoder().encode(
      JSON.stringify(
        shipmentListQuery({ ...current, page: 1, filters: arrays }),
      ),
    ).length;
  const padding = 102400 - size();
  assert.ok(padding > 0);
  for (let i = 0; i < padding; i++) arrays[2].value[i % 100] += "z";
  assert.equal(size(), 102400);
  const preview = previewFilter(current, arrays[2], {});
  assert.ok(preview.ok);
  const { createShipmentApi } = await import(
    "../features/retail-packages/api.ts"
  );
  const bytes = [];
  const api = createShipmentApi({
    POST: async (path, { body }) => {
      assert.equal(path, "/api/shipments/search");
      bytes.push(new TextEncoder().encode(JSON.stringify(body)).length);
      return { response: new globalThis.Response(null, { status: 503 }) };
    },
  });
  await assert.rejects(api.list(shipmentListQuery(preview.query)), {
    status: 503,
  });
  assert.deepEqual(bytes, [102400]);
  arrays[2].value[0] += "x";
  assert.equal(size(), 102401);
  check(previewFilter(current, arrays[2], {}), "budget");
  await assert.rejects(
    api.list(shipmentListQuery({ ...current, page: 1, filters: arrays })),
    { status: 413 },
  );
  assert.deepEqual(bytes, [102400]);
  assert.equal(current.page, 4);
  assert.equal(current.filters.length, 2);
});
test("M03 max 24 clauses and 300 operands without scanning the domain", () => {
  const list = [
    codes("a", 100),
    codes("b", 100),
    codes("c", 79),
    ...Array.from({ length: 21 }, (_, i) => ok("weightKg", "neq", String(i))),
  ];
  assert.equal(f.filterLimitsError(list), undefined);
  const warnings = detectContradictions(list, new Date(0));
  assert.deepEqual(
    warnings.map((w) => w.field),
    ["trackingCode"],
  );
});
