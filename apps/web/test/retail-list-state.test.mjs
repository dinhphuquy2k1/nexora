import test from "node:test";
import assert from "node:assert/strict";
import { retailListState } from "../features/retail-packages/list-state.ts";
const query = { status: "all", search: "", page: 1, pageSize: 10, filters: [] };
const data = {
  shipments: [],
  pagination: { page: 1, pageSize: 10, total: 0, totalPages: 0 },
  stats: { total: 0, byStage: {}, claims: null },
  claimFilterAvailable: false,
};
test("Retail state classification uses authoritative current response, never retained badge counts", () => {
  const ready = { query, invalid: false, status: "ready", data };
  assert.equal(retailListState(ready).kind, "global");
  const stage = {
    ...ready,
    query: { ...query, status: "delivered" },
    data: { ...data, stats: { ...data.stats, total: 30 } },
  };
  assert.equal(retailListState(stage).kind, "stage");
  assert.equal(retailListState(stage).action, undefined);
  assert.equal(
    retailListState({
      ...stage,
      query: { ...stage.query, search: "committed" },
    }).kind,
    "filtered",
  );
  assert.equal(
    retailListState({ ...ready, status: "loading", data: undefined }).kind,
    "loading",
  );
  assert.equal(
    retailListState({ ...ready, status: "idle", data: undefined }).kind,
    "unavailable",
  );
  assert.equal(
    retailListState({
      ...ready,
      status: "error",
      data: undefined,
      error: "Safe failure",
    }).kind,
    "error",
  );
  assert.equal(retailListState({ ...ready, invalid: true }).kind, "invalid");
  assert.equal(
    retailListState({ ...ready, query: { ...query, status: "disputed" } }).kind,
    "unsupported",
  );
  assert.equal(
    retailListState({
      ...ready,
      data: {
        ...data,
        pagination: { ...data.pagination, total: 30, totalPages: 3, page: 99 },
      },
    }).kind,
    "page",
  );
  assert.deepEqual(data.stats, { total: 0, byStage: {}, claims: null });
});
