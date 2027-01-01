import test from "node:test";
import assert from "node:assert/strict";
import {
  createEditorDraft,
  changeDraftOperator,
} from "../features/retail-packages/filter-editor-draft.ts";
import { chipLabel } from "../features/retail-packages/filter-display.ts";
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
      const restored = createEditorDraft(c);
      assert.equal(restored.field, field);
      assert.equal(restored.operator, op);
      const { first, last, selected, currency } = restored.draft;
      assert.deepEqual(ok(field, op, first, last, selected, currency), c);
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
  const expected = {
    q: "kiện",
    filters: arrays,
    page: 1,
    pageSize: initial.pageSize,
  };
  const size = () => new TextEncoder().encode(JSON.stringify(expected)).length;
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
      assert.deepEqual(body, expected);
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

test("M09.1–4 chip vocabulary and 98 operator pairs preserve identity and saved summaries", () => {
  const labels = new Map([
    [id(1), { name: "Mẫu", code: "A1", status: "INACTIVE", id: id(1) }],
  ]);
  for (const [field, value] of [
    ["customerId", [id(1), id(1).toUpperCase()]],
    ["logisticsStage", ["UNKNOWN", "UNKNOWN"]],
    ["trackingCode", ["A,B", "a,b"]],
  ]) {
    const saved = { field, operator: "notIn", value: Object.freeze(value) };
    assert.equal(
      chipLabel(saved, labels),
      chipLabel({ ...saved, value: value.slice(0, 1) }, labels),
    );
  }
  const label = (...args) => chipLabel(ok(...args), labels);
  for (const [field, ops] of Object.entries(ShipmentSearchOperators))
    for (const op of ops) {
      const item = ok(field, op, ...sample(field, op));
      const before = [f.filterSummary(item), f.filterIdentity(item)];
      const text = chipLabel(item, labels);
      assert.ok(text.includes(f.filterFields[field].label));
      assert.doesNotMatch(text, /undefined|null|\[object/);
      if (op === "notIn") assert.match(text, /· Trừ /);
      else if (!f.isSet(op))
        assert.ok(text.includes(f.operatorLabel(field, op)));
      assert.deepEqual([f.filterSummary(item), f.filterIdentity(item)], before);
    }
  assert.match(label("customerId", "in", "", "", [id(1)]), /Mẫu \(A1\)/);
  assert.match(
    label("customerId", "notIn", "", "", [id(2)]),
    /Trừ Khách hàng chưa có thông tin.*00000002/,
  );
  assert.match(label("customerId", "in", "", "", ids), /100 khách hàng/);
  assert.match(
    label("logisticsStage", "in", "", "", ["UNKNOWN"]),
    /Chưa xác định/,
  );
  assert.match(
    label("logisticsStage", "notIn", "", "", ["UNKNOWN", "DELIVERED"]),
    /Trừ 2 trạng thái/,
  );
  assert.match(label("trackingCode", "in", "one"), /1 mã/);
  assert.match(label("trackingCode", "notIn", "one,two"), /Trừ 2 mã/);
  assert.ok(
    label("productName", "notContains", "<b>Đỏ</b>").includes("<b>Đỏ</b>"),
  );
  assert.match(
    label("freightUnitPrice", "eq", "9999999999999999.99", "", [], "EUR"),
    /9999999999999999\.99 EUR\/kg/,
  );
});

test("M10.1–4 raw tokens, first spelling, invalid positions and post-edit wire counts", () => {
  for (const op of ["in", "notIn"]) {
    const input = " A1, a1\r\nB2\tC 3,,";
    assert.equal(f.trackingBatch(input).raw.length, 4);
    assert.deepEqual(ok("trackingCode", op, input).value, ["A1", "B2", "C 3"]);
    assert.deepEqual(ok("trackingCode", op, "X;Y").value, ["X;Y"]);
    invalid("required", "first", "trackingCode", op, " ,\n\t ");
    assert.equal(
      invalid("invalidText", "first", "trackingCode", op, "A,,\tB\0").position,
      2,
    );
    assert.equal(
      invalid(
        "textLength",
        "first",
        "trackingCode",
        op,
        "A,," + "b".repeat(201),
      ).position,
      2,
    );
    assert.equal(
      ok("trackingCode", op, Array(300).fill("X").join(",")).value.length,
      1,
    );
    invalid(
      "pasteLimit",
      "first",
      "trackingCode",
      op,
      Array(301).fill("X").join(","),
    );
  }
  const list = [codes("a", 100), codes("b", 100), codes("c", 99), text(1)];
  assert.ok(edit(list, 2, codes("d", 99)).ok);
  assert.equal(
    check(edit(list, 2, codes("d", 100)), "operandLimit").actual,
    301,
  );
});

test("M11.1–5 wire date round trip and Vietnam midnight preview", () => {
  for (const x of [
    "29/02/2025",
    "31/04/2026",
    "00/01/2026",
    "01/01/0000",
    "01/0",
  ])
    assert.equal(f.wireDate(x), null);
  assert.equal(f.displayDate(f.wireDate("29/02/2024")), "29/02/2024");
  const after = new Date("2026-12-31T17:00:00Z");
  assert.equal(
    f.formatPresetRange("today", new Date(after.getTime() - 1000)),
    "31/12/2026",
  );
  assert.equal(f.formatPresetRange("today", after), "01/01/2027");
  assert.equal(f.formatPresetRange("yesterday", after), "31/12/2026");
  assert.equal(
    f.formatPresetRange("lastMonth", after),
    "01/12/2026 – 31/12/2026",
  );
  assert.ok(!("value" in ok("lastSyncedAt", "isPresent", "today")));
});

test("M12.1–6 exact decimal spelling, cent intervals, units and identity", () => {
  for (const value of ["0", "0.001", "9999999.999"])
    assert.equal(ok("weightKg", "eq", value).value, value);
  const amount = (n, currency = "EUR") =>
    ok("freightUnitPrice", "eq", n, "", [], currency);
  for (const value of ["0", "12.50", "9999999999999999.99"])
    assert.deepEqual(amount(value).value, {
      amount: value,
      currency: "EUR",
      unit: "kg",
    });
  for (const [min, max] of [
    ["9.99", "10.00"],
    ["1.0", "1.00"],
    ["9999999999999999.98", "9999999999999999.99"],
  ]) {
    assert.deepEqual(
      ok("freightUnitPrice", "between", min, max, [], "EUR").value,
      { min, max, currency: "EUR", unit: "kg" },
    );
    if (min !== "1.0")
      invalid(
        "order",
        "last",
        "freightUnitPrice",
        "between",
        max,
        min,
        [],
        "EUR",
      );
  }
  assert.equal(f.filterIdentity(amount("1")), f.filterIdentity(amount("1.00")));
  assert.notEqual(
    f.filterIdentity(amount("1")),
    f.filterIdentity(amount("1", "USD")),
  );
  assert.ok(
    !("value" in ok("freightUnitPrice", "isMissing", "2", "4", [], "EUR")),
  );
});

test("D5.4 repeated projections preserve frozen operands, clock and label Map entries", () => {
  const person = Object.freeze({
    id: id(1),
    name: "Mẫu",
    code: "DEMO",
    status: "ACTIVE",
  });
  const labels = new Map([[person.id, person]]);
  const clock = new Date("2026-12-31T16:59:59.000Z");
  const filters = Object.freeze([
    Object.freeze({
      field: "customerId",
      operator: "in",
      value: Object.freeze([person.id]),
    }),
    Object.freeze({
      field: "lastSyncedAt",
      operator: "preset",
      value: "today",
    }),
    Object.freeze({
      field: "lastSyncedAt",
      operator: "after",
      value: "2026-12-31",
    }),
  ]);
  const query = Object.freeze({ ...initial, filters });
  const inspect = () => ({
    chips: filters.map((c) => chipLabel(c, labels)),
    warnings: detectContradictions(filters, clock),
    preview: previewFilter(query, filters[0], {
      index: 0,
      condition: filters[0],
    }),
  });
  const before = inspect();
  assert.equal(before.preview.ok, true);
  assert.equal(before.warnings.length, 1);
  assert.deepEqual(inspect(), before);
  assert.deepEqual([...labels], [[person.id, person]]);
  assert.equal(labels.get(person.id), person);
  assert.equal(clock.toISOString(), "2026-12-31T16:59:59.000Z");
});

test("A5.1–3 editor defaults, preset boundaries and hidden range operands", () => {
  const defaults = {
    trackingCode: "contains",
    productName: "contains",
    customerId: "in",
    logisticsStage: "in",
    hasCustomer: "eq",
    weightKg: "gte",
    freightUnitPrice: "between",
  };
  for (const field of Object.keys(ShipmentSearchOperators)) {
    const state = createEditorDraft(field);
    assert.equal(state.operator, defaults[field] ?? "preset");
    if (!(field in defaults)) assert.equal(state.draft.first, "last7Days");
  }
  assert.equal(createEditorDraft().field, "trackingCode");
  assert.equal(createEditorDraft("hasCustomer").draft.first, "false");
  const date = createEditorDraft("lastSyncedAt");
  const custom = changeDraftOperator(date, "between");
  assert.equal(custom.draft.first, "");
  assert.deepEqual(
    changeDraftOperator(changeDraftOperator(custom, "isMissing"), "preset"),
    date,
  );
  const range = createEditorDraft({
    field: "freightUnitPrice",
    operator: "between",
    value: { min: "1.00", max: "2.50", currency: "EUR", unit: "kg" },
  });
  Object.freeze(range.draft);
  const single = changeDraftOperator(Object.freeze(range), "gte");
  const { first, last, selected, currency } = single.draft;
  assert.deepEqual(
    ok(single.field, single.operator, first, last, selected, currency).value,
    { amount: "1.00", currency: "EUR", unit: "kg" },
  );
  assert.deepEqual(changeDraftOperator(single, "between"), range);
  const cleared = changeDraftOperator(range, "isPresent");
  assert.deepEqual(cleared.draft, {
    first: "",
    last: "",
    selected: [],
    currency: "VND",
  });
});

test("R11 context labels, transitions and unit text remain distinct", () => {
  for (const [field, eq, neq] of [
    ["trackingCode", "Khớp chính xác", "Không khớp chính xác"],
    ["productName", "Khớp chính xác", "Không khớp chính xác"],
    ["originReceivedAt", "Đúng ngày", "Khác ngày"],
    ["weightKg", "Bằng", "Khác"],
  ]) {
    assert.equal(f.operatorLabel(field, "eq"), eq);
    assert.equal(f.operatorLabel(field, "neq"), neq);
  }
  const batch = createEditorDraft(ok("trackingCode", "in", "A,B"));
  const single = changeDraftOperator(batch, "eq");
  assert.equal(single.draft.first, "");
  assert.equal(changeDraftOperator(single, "notIn").draft.first, "");
  const range = createEditorDraft(ok("weightKg", "between", "10", "15"));
  assert.deepEqual(
    changeDraftOperator(changeDraftOperator(range, "eq"), "between"),
    range,
  );
  assert.equal(
    f.filterSummary(ok("weightKg", "eq", "10")),
    "Cân nặng · Bằng 10 kg",
  );
  for (const currency of ["VND", "EUR", "JPY"])
    assert.equal(
      f.filterSummary(
        ok("freightUnitPrice", "between", "9.99", "10.00", [], currency),
      ),
      "Đơn giá vận chuyển · Trong khoảng 9.99 – 10.00 " + currency + "/kg",
    );
  const labels = new Map(
    [1, 2].map((i) => [id(i), { id: id(i), name: "Mẫu", code: "A" + i }]),
  );
  assert.match(
    chipLabel(ok("customerId", "notIn", "", "", [id(2), id(1)]), labels),
    /Trừ 2 khách hàng/,
  );
});

test("R11 Customer inclusion clears unlinked while exclusion requires resolving linkage", () => {
  const current = {
    ...initial,
    quickFilter: "unlinked",
    page: 3,
    status: "delivered",
    search: "FIXTURE",
  };
  const include = ok("customerId", "in", "", "", [id(1)]);
  check(
    previewFilter(current, { ...include, operator: "notIn" }, {}),
    "linkage",
  );
  const result = previewFilter(current, include, {});
  assert.deepEqual(result, {
    ok: true,
    confirm: false,
    query: { ...current, page: 1, filters: [include], quickFilter: undefined },
  });
  assert.equal(current.quickFilter, "unlinked");
  assert.equal(shipmentListQuery(result.query).q, "FIXTURE");
  assert.equal(shipmentListQuery(result.query).stage, "DELIVERED");
});

test("R11 immediately below and at the independent Search limits", () => {
  for (const delta of [-1, 0]) {
    const str = "😀".repeat(99) + "a".repeat(2 + delta);
    assert.equal(ok("trackingCode", "eq", str).value.length, 200 + delta);
    assert.equal(
      ok("trackingCode", "in", ids.slice(0, 100 + delta).join(",")).value
        .length,
      100 + delta,
    );
    assert.deepEqual(
      ok(
        "trackingCode",
        "in",
        Array(300 + delta)
          .fill("A")
          .join(","),
      ).value,
      ["A"],
    );
    assert.equal(f.filterLimitsError(full.slice(0, 24 + delta)), undefined);
    assert.equal(
      f.filterLimitsError([
        codes("a", 100),
        codes("b", 100),
        codes("c", 100 + delta),
      ]),
      undefined,
    );
  }
});
