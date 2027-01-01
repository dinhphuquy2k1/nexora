import test from "node:test";
import { matchingFields } from "../features/retail-packages/filter-field-search.ts";
import { URLSearchParams } from "node:url";
import {
  chipLabel,
  customerLabels,
  retainedLabels,
} from "../features/retail-packages/filter-display.ts";
import { TextEncoder } from "node:util";
import assert from "node:assert/strict";
import {
  LogisticsStage,
  ShipmentSearchOperators,
} from "@nexora/shared/shipment";
import {
  createCondition,
  filterFields,
  formatPresetRange,
  shipmentJsonFits,
  getOperators,
  preserveTrackingBatch,
} from "../features/retail-packages/filters.ts";
import {
  applyFilter,
  applySavedFilters,
  setLinkage,
} from "../features/retail-packages/query.ts";
import {
  DEFAULT_RETAIL_QUERY,
  parseRetailQuery,
  retailQueryString,
} from "../features/retail-packages/query.ts";
import { createEditorDraft } from "../features/retail-packages/filter-editor-draft.ts";
import {
  stageLabel,
  stageToTab,
  tabToStage,
  shipmentListQuery,
  STATUS_LABELS,
  RETAIL_TAB_LABELS,
} from "../features/retail-packages/presentation.ts";

import { detectContradictions } from "../features/retail-packages/filter-contradictions.ts";
const conditionsContradict = (left, right) =>
  detectContradictions([left, right], new Date(0)).length > 0;

const customerId = "51e6f927-802f-435e-9378-f956a4297b62";

test("editing a saved tracking set preserves literal delimiters across set operators", () => {
  const saved = {
    field: "trackingCode",
    operator: "in",
    value: ["A,B", "C\nD", "E\tF"],
  };
  assert.deepEqual(preserveTrackingBatch(saved, "in"), saved);
  assert.deepEqual(preserveTrackingBatch(saved, "notIn"), {
    ...saved,
    operator: "notIn",
  });
  assert.equal(preserveTrackingBatch(saved, "eq"), null);
  assert.equal(preserveTrackingBatch({ ...saved, value: ["ABC"] }, "in"), null);
});

test("contradiction hints recognize exact bounds and incompatible sets without changing criteria", () => {
  const minimum = createCondition("weightKg", "gte", "10.001");
  const lowerMaximum = createCondition("weightKg", "lt", "10.001");
  const matchingMaximum = createCondition("weightKg", "lte", "10.001");
  assert.equal(conditionsContradict(minimum, lowerMaximum), true);
  assert.equal(conditionsContradict(minimum, matchingMaximum), false);
  assert.equal(
    conditionsContradict(
      createCondition("weightKg", "eq", "0"),
      createCondition("weightKg", "neq", "0.000"),
    ),
    true,
  );
  assert.equal(
    conditionsContradict(
      createCondition("customerId", "in", "", "", [customerId]),
      createCondition("customerId", "notIn", "", "", [customerId]),
    ),
    true,
  );
});

test("Retail exposes exactly all 13 canonical fields and 98 supported operators", () => {
  assert.deepEqual(
    Object.keys(filterFields).sort(),
    Object.keys(ShipmentSearchOperators).sort(),
  );
  assert.equal(Object.keys(filterFields).flatMap(getOperators).length, 98);
  for (const [field, operators] of Object.entries(ShipmentSearchOperators)) {
    assert.deepEqual(getOperators(field), operators);
  }
});

test("typed editors preserve zero, decimal precision, preset codes, and literal tracking IDs", () => {
  assert.deepEqual(createCondition("weightKg", "gte", "0"), {
    field: "weightKg",
    operator: "gte",
    value: "0",
  });
  assert.equal(createCondition("weightKg", "gte", "1.0001"), null);
  assert.equal(createCondition("weightKg", "between", "10", "2"), null);
  assert.deepEqual(
    createCondition("freightUnitPrice", "between", "0", "123.45", [], "JPY"),
    {
      field: "freightUnitPrice",
      operator: "between",
      value: { min: "0", max: "123.45", currency: "JPY", unit: "kg" },
    },
  );
  assert.deepEqual(createCondition("productName", "isPresent", "ignored"), {
    field: "productName",
    operator: "isPresent",
  });
  assert.equal(createCondition("productName", "isMissing", ""), null);
  assert.deepEqual(
    createCondition("trackingCode", "in", "%A_, %a_\nĐÀ-1,DA-1"),
    { field: "trackingCode", operator: "in", value: ["%A_", "ĐÀ-1", "DA-1"] },
  );
  assert.equal(
    createCondition("trackingCode", "in", Array(301).fill("ID").join("\n")),
    null,
  );
  assert.deepEqual(createCondition("originReceivedAt", "preset", "last7Days"), {
    field: "originReceivedAt",
    operator: "preset",
    value: "last7Days",
  });
  assert.equal(createCondition("originReceivedAt", "eq", "29/02/2025"), null);
  assert.deepEqual(
    createCondition("originReceivedAt", "between", "29/02/2024", "01/03/2024"),
    {
      field: "originReceivedAt",
      operator: "between",
      value: ["2024-02-29", "2024-03-01"],
    },
  );
  assert.equal(
    formatPresetRange("last7Days", new Date("2026-12-15T17:00:00Z")),
    "10/12/2026 – 16/12/2026",
  );
});

test("applied query changes synchronize Customer linkage and stage in one transition", () => {
  const customer = { field: "customerId", operator: "in", value: [customerId] };
  const stage = {
    field: "logisticsStage",
    operator: "in",
    value: ["DELIVERED"],
  };
  const first = applyFilter(
    {
      ...DEFAULT_RETAIL_QUERY,
      status: "delivered",
      page: 5,
      quickFilter: "unlinked",
    },
    stage,
  );
  assert.equal(first.status, "all");
  assert.equal(first.page, 1);
  const second = applyFilter(first, customer);
  assert.equal(second.quickFilter, undefined);
  assert.deepEqual(second.filters, [stage, customer]);
  assert.deepEqual(setLinkage(second, "unlinked", true).filters, [stage]);
  assert.deepEqual(
    applyFilter(second, { field: "weightKg", operator: "gt", value: "0" }, 0)
      .filters,
    [{ field: "weightKg", operator: "gt", value: "0" }, customer],
  );
  assert.deepEqual(shipmentListQuery(second)?.filters, [stage, customer]);
});

test("legacy URLs retain navigation while applied filters stay in memory", () => {
  const legacy = parseRetailQuery(
    new URLSearchParams({
      status: "delivered",
      search: "ABC",
      page: "2",
      filters: '[{"field":"weightKg","operator":"greater_than","value":"5"}]',
    }),
  );
  assert.deepEqual(legacy.filters, []);
  assert.equal(legacy.search, "ABC");
  assert.equal(legacy.status, "delivered");
  const config = {
    q: "new",
    filters: [{ field: "customerId", operator: "in", value: [customerId] }],
  };
  const next = applySavedFilters(legacy, config);
  assert.deepEqual(next.filters, config.filters);
  assert.equal(next.search, "new");
  assert.equal(next.page, 1);
  assert.ok(!retailQueryString(next).includes("filters"));
});

test("request envelope budget counts UTF-8 JSON and rejects at byte 102401", () => {
  const exact = { q: "漢".repeat(34130) + "12" };
  assert.equal(new TextEncoder().encode(JSON.stringify(exact)).length, 102400);
  assert.equal(shipmentJsonFits(exact), true);
  assert.equal(shipmentJsonFits({ q: exact.q + "3" }), false);
  assert.equal(shipmentJsonFits({ ...exact, page: 1, pageSize: 10 }), false);
});

test("M07.2–4 draft labels are minimal, independent and retained by the union of applied IDs", () => {
  const a = "abcdef00-0000-4000-8000-000000000001",
    b = a.replace(/1$/, "2");
  const row = {
    id: a.toUpperCase(),
    code: "A",
    name: "Demo",
    status: "ACTIVE",
    phone: "omit",
    note: "omit",
  };
  const known = customerLabels([a, b], new Map(), [row, { ...row, id: b }]);
  assert.deepEqual(known.get(a), {
    id: a,
    name: "Demo",
    code: "A",
    status: "ACTIVE",
  });
  const draft = customerLabels([a], known, [{ ...row, name: "Update" }]);
  assert.equal(draft.get(a).name, "Update");
  assert.equal(known.get(a).name, "Demo");
  const first = { field: "customerId", operator: "in", value: [a, b] },
    other = { ...first, operator: "notIn", value: [a.toUpperCase()] };
  assert.equal(retainedLabels([first, other], known).size, 2);
  assert.deepEqual([...retainedLabels([other], known).keys()], [a]);
  assert.equal(retainedLabels([], known).size, 0);
  assert.equal(retainedLabels([{ ...first, value: [b] }], draft).size, 0);
});
test("S01–S04 field search folds Vietnamese independently within labels and groups", () => {
  for (const q of [
    "ma van don",
    "MÃ VẬN ĐƠN",
    " Mã   vận\tđơn ".normalize("NFD"),
  ])
    assert.deepEqual(matchingFields(q), ["trackingCode"]);
  assert.equal(filterFields.trackingCode.label, "Mã vận đơn");
  for (const q of ["don gia", "ĐƠN GIÁ"])
    assert.deepEqual(matchingFields(q), ["freightUnitPrice"]);
  assert.deepEqual(matchingFields("dong bo"), ["lastSyncedAt"]);
  const keys = Object.keys(filterFields);
  assert.equal(keys.length, 13);
  assert.deepEqual(matchingFields(" \t"), keys);
  for (const [q, group, size] of [
    ["thoi gian", "time", 6],
    ["khach hang", "customer", 2],
    ["chi phi", "cost", 2],
  ]) {
    const result = matchingFields(q);
    assert.equal(result.length, size);
    assert.deepEqual(
      result,
      keys.filter((key) => filterFields[key].group === group),
    );
  }
  for (const q of ["xxx", "trackingCode", "đơn thông"])
    assert.deepEqual(matchingFields(q), []);
});

test("T04–05 stage order, labels, tabs, chips and reopened criteria agree", () => {
  const stages = [
    ["TO_ORIGIN_WAREHOUSE", "Đang đến kho gửi", "to_origin"],
    ["AT_ORIGIN_WAREHOUSE", "Đã về kho gửi", "at_origin"],
    ["TO_DEST_WAREHOUSE", "Đang về kho nhận", "in_transit"],
    ["AT_DEST_WAREHOUSE", "Đã về kho nhận", "at_dest"],
    ["DELIVERED", "Đã giao hàng", "delivered"],
    ["UNKNOWN", "Chưa xác định", null],
  ];
  assert.deepEqual(
    Object.values(LogisticsStage),
    stages.map(([code]) => code),
  );
  assert.equal(tabToStage("all"), undefined);
  assert.equal(tabToStage("disputed"), null);
  assert.equal(RETAIL_TAB_LABELS.disputed, "Khiếu nại / Xử lý");
  assert.equal(STATUS_LABELS.disputed, "Khiếu nại");
  const current = { ...DEFAULT_RETAIL_QUERY, page: 4, status: "delivered" };
  for (const [code, label, tab] of stages) {
    assert.equal(stageLabel(code), label);
    assert.equal(stageToTab(code), tab);
    if (tab) {
      assert.equal(tabToStage(tab), code);
      assert.equal(RETAIL_TAB_LABELS[tab], label);
    }
    for (const operator of ["in", "notIn"]) {
      const prefix =
        "Trạng thái vận chuyển · " + (operator === "notIn" ? "Trừ " : "");
      const clause = { field: "logisticsStage", operator, value: [code] };
      assert.equal(chipLabel(clause, new Map()), prefix + label);
      assert.equal(
        chipLabel({ ...clause, value: [code, code] }, new Map()),
        prefix + label,
      );
      assert.equal(
        chipLabel(
          { ...clause, value: [code, "UNKNOWN", "DELIVERED", code] },
          new Map(),
        ),
        prefix +
          (["UNKNOWN", "DELIVERED"].includes(code) ? 2 : 3) +
          " trạng thái",
      );
      const applied = applyFilter(current, clause);
      assert.equal(applied.status, "all");
      assert.deepEqual(shipmentListQuery(applied), {
        page: 1,
        pageSize: 10,
        filters: [clause],
      });
      const restored = applySavedFilters(current, { filters: [clause] });
      assert.deepEqual(shipmentListQuery(restored), shipmentListQuery(applied));
      assert.deepEqual(createEditorDraft(restored.filters[0]).draft.selected, [
        code,
      ]);
    }
  }
});
