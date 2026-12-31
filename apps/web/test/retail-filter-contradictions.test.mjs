import test from "node:test";
import assert from "node:assert/strict";
import {
  createCondition as draft,
  formatPresetRange,
  filterIdentity,
} from "../features/retail-packages/filters.ts";
import { areSavedConfigurationsEqual } from "../features/retail-packages/query.ts";
import * as model from "../features/retail-packages/filter-contradictions.ts";

const clock = new Date("2026-12-31T16:59:59Z");
function warnings(...conditions) {
  assert.ok(conditions.every(Boolean));
  return model.detectContradictions(conditions, clock);
}
const weight = (op, a, b) => draft("weightKg", op, a, b);
const price = (op, a, currency = "CNY", b) =>
  draft("freightUnitPrice", op, a, b, [], currency);
const day = (op, a, b) => draft("lastSyncedAt", op, a, b);
const tracking = (op, a) => draft("trackingCode", op, a);
const product = (op, a) => draft("productName", op, a);
const yes = (...conditions) => assert.equal(warnings(...conditions).length, 1);
const no = (...conditions) => assert.deepEqual(warnings(...conditions), []);
const A = "aaaa0000-0000-0000-0000-000000000001",
  B = A.replace("1", "2"),
  C = A.replace("1", "3");
const customer = (...ids) => draft("customerId", "in", "", "", ids);

test("W01 inclusive weight intervals", () => {
  const span = weight("between", "5", "10");
  yes(span, weight("gt", "20"));
  no(span, weight("between", "10", "15"));
});
test("W02 closed, open, distinct equalities and excluded last point", () => {
  no(weight("gte", "10"), weight("lte", "10"));
  yes(weight("gt", "10"), weight("lte", "10"));
  yes(weight("eq", "5"), weight("eq", "10"));
  yes(weight("gte", "5"), weight("lte", "5"), weight("neq", "5"));
  yes(
    weight("between", "5", "5.001"),
    weight("neq", "5"),
    weight("neq", "5.001"),
  );
});
test("W03 discrete scale and exact domain", () => {
  yes(weight("gt", "1.000"), weight("lt", "1.001"));
  no(weight("gte", "0"), weight("eq", "0"));
  yes(weight("lt", "0"));
  yes(weight("gt", "9999999.999"));
});
test("W04 freight is constrained to one currency, even for negatives", () => {
  assert.equal(
    warnings(price("gt", "100"), price("lt", "50"))[0].code,
    "range",
  );
  assert.equal(
    warnings(price("gte", "1"), price("neq", "2", "VND"))[0].code,
    "currency",
  );
  const max = "9999999999999999.99";
  no(price("gt", "9999999999999999.98"), price("eq", max));
  yes(price("between", "0", "CNY", max), price("gt", max));
  no(price("isPresent", ""), price("eq", "0"));
});
test("W05 closed Vietnam days, excluded dates and separate fields", () => {
  const d = "20/12/2026",
    e = "10/12/2026";
  yes(day("from", d), day("until", e));
  no(day("from", d), day("until", d));
  yes(day("after", d), day("until", d));
  yes(day("eq", d), day("neq", d));
  yes(day("before", d), day("from", d));
  yes(day("between", d, d), day("neq", d));
  no(day("from", d), draft("providerCreatedAt", "until", e));
});
test("W06 injected clock at Vietnam new year and unchanged preset", () => {
  const today = day("preset", "today"),
    fixed = day("eq", "31/12/2026");
  no(today, fixed);
  const [issue] = model.detectContradictions(
    [today, fixed],
    new Date("2026-12-31T17:00:00Z"),
  );
  assert.equal(issue.preview, true);
  assert.equal(today.value, "today");
});
test("W07 calendar preview uses inclusive whole weeks, months and leap days", () => {
  const at = new Date("2024-02-29T17:00:00Z");
  for (const [code, range] of Object.entries({
    today: "01/03/2024",
    yesterday: "29/02/2024",
    last7Days: "24/02/2024 – 01/03/2024",
    last30Days: "01/02/2024 – 01/03/2024",
    thisWeek: "26/02/2024 – 03/03/2024",
    lastWeek: "19/02/2024 – 25/02/2024",
    thisMonth: "01/03/2024 – 31/03/2024",
    lastMonth: "01/02/2024 – 29/02/2024",
  })) {
    assert.equal(formatPresetRange(code, at), range);
    const [start, end = start] = range.split(" – ");
    for (const date of [start, end])
      assert.deepEqual(
        model.detectContradictions([day("preset", code), day("eq", date)], at),
        [],
      );
  }
  assert.equal(formatPresetRange("thisWeek", clock), "28/12/2026 – 03/01/2027");
  assert.equal(
    formatPresetRange("lastMonth", new Date("2026-12-31T17:00:00Z")),
    "01/12/2026 – 31/12/2026",
  );
});
test("W08 three pairwise intersecting UUID sets", () => {
  const a = customer(A, B),
    b = customer(B, C),
    c = customer(A, C);
  assert.deepEqual(warnings(a, b, c)[0].conditionIndexes, [0, 1, 2]);
  no(a, b);
  no(a, c);
  no(b, c);
  no(a, { ...a, value: [A.toUpperCase()] });
});
test("W09 inclusion intersection minus union and literal tracking keys", () => {
  const stages = (op, ...ids) => draft("logisticsStage", op, "", "", ids);
  const x = stages("notIn", "DELIVERED"),
    y = stages("notIn", "UNKNOWN");
  yes(stages("in", "DELIVERED", "UNKNOWN"), x, y);
  no(x, y);
  yes(tracking("eq", "A"), tracking("eq", "B"));
  no(tracking("eq", "A"), tracking("in", "a,B"));
  yes(tracking("in", "a,b"), tracking("neq", "a"), tracking("notIn", "B"));
  yes(tracking("eq", "%_*\\"), tracking("neq", "%_*\\"));
  no(tracking("contains", "A"), tracking("contains", "B"));
  no(tracking("eq", "Á"), tracking("neq", "A"));
  no(tracking("eq", "ΟΣ"), tracking("eq", "οσ"));
  no(tracking("eq", "İ"), tracking("in", "i"));
  no(tracking("eq", "İ"), tracking("neq", "i\u0307"));
});
test("W10 missing cannot satisfy a comparison including neq", () => {
  yes(weight("isMissing", ""), weight("neq", "0"));
  no(weight("isPresent", ""), weight("eq", "0"));
  yes(day("isPresent", ""), day("isMissing", ""));
  yes(price("isMissing", ""), price("neq", "0"));
});
test("W11 product ANY and NONE, decomposed Vietnamese and barred D", () => {
  no(product("eq", "Áo"), product("eq", "Giày"));
  no(product("contains", "Áo"), product("contains", "Giày"));
  yes(product("contains", "Áo"), product("notContains", "ao"));
  yes(product("eq", "Điện"), product("neq", "dien"));
  no(product("eq", "Áo"), product("notContains", "Giày"));
});
test("W12 M01 ordered group warnings include hidden indexes and preserve frozen inputs", () => {
  const input = Object.freeze(
    [
      weight("gt", "20"),
      customer(A, B),
      day("eq", "01/01/2026"),
      weight("lt", "5"),
      customer(B, C),
      customer(A, C),
      weight("lt", "4"),
    ].map((c) => {
      if (Array.isArray(c.value)) Object.freeze(c.value);
      return Object.freeze(c);
    }),
  );
  const before = JSON.stringify(input);
  const result = model.detectContradictions(input, clock);
  assert.deepEqual(
    result.map((w) => w.field),
    ["weightKg", "customerId"],
  );
  assert.deepEqual(result[1].conditionIndexes, [1, 4, 5]);
  assert.deepEqual(model.detectContradictions(input, clock), result);
  assert.equal(JSON.stringify(input), before);
});
test("M02 canonical identity is shared but warning and dirty have distinct meanings", () => {
  for (const [a, b, op] of [
    [weight("eq", "5"), weight("eq", "5.000"), "neq"],
    [customer(A, B), customer(B, A), "notIn"],
    [product("eq", "đỏ"), product("eq", "do"), "neq"],
  ]) {
    assert.equal(filterIdentity(a), filterIdentity(b));
    no(a, b);
    const opposite = { ...b, operator: op };
    assert.ok(areSavedConfigurationsEqual({ filters: [a] }, { filters: [b] }));
    assert.ok(
      !areSavedConfigurationsEqual({ filters: [a] }, { filters: [opposite] }),
    );
    yes(a, opposite);
  }
});

test("M01 malformed historical operands cannot crash warning rendering", () => {
  for (const value of ["unknown", "__proto__", "constructor"])
    no({ field: "lastSyncedAt", operator: "preset", value });
  const money = {
    field: "freightUnitPrice",
    operator: "between",
    value: { min: "10", max: "12", currency: "CNY", unit: "kg", amount: "bad" },
  };
  no(money);
  no({ field: "weightKg", operator: "eq", value: "bad" });
});

test("R11 exact intersections and opposites retain original indexes across unrelated clauses", () => {
  for (const [a, x, b, y, code] of [
    ["eq", "A", "neq", "a", "opposite"],
    ["eq", "A", "in", "B", "set"],
    ["in", "A,B", "notIn", "a", null],
    ["in", "A,B,a", "notIn", "a,B", "set"],
    ["neq", "A", "notIn", "A,B", null],
    ["contains", "A", "notContains", "a", "opposite"],
    ["contains", "A", "notContains", "B", null],
    ["eq", "A", "notContains", "A", null],
    ["startsWith", "A", "endsWith", "B", null],
  ]) {
    assert.deepEqual(
      warnings(tracking(a, x), weight("eq", "1"), tracking(b, y)),
      code
        ? [
            {
              field: "trackingCode",
              code,
              conditionIndexes: [0, 2],
              preview: false,
            },
          ]
        : [],
      a + " + " + b,
    );
  }
  const band = weight("between", "10", "15");
  no(band, weight("between", "12", "18"));
  assert.deepEqual(warnings(band, tracking("eq", "A"), weight("gt", "20")), [
    {
      field: "weightKg",
      code: "range",
      conditionIndexes: [0, 2],
      preview: false,
    },
  ]);
});
