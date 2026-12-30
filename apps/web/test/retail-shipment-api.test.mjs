import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
import ts from "typescript";
import { setImmediate } from "node:timers";
const { AbortController, Response } = globalThis;
const root = new URL("../features/retail-packages/", import.meta.url);
test("Shipment API only sends bounded read parameters, signal and safe errors", async () => {
  const { createShipmentApi } = await import(new URL("api.ts", root));
  const calls = [],
    signal = new AbortController().signal;
  const reject = (method) => async (path, options) => {
    calls.push({ method, path, options });
    return {
      response: new Response("{}", { status: 403 }),
      error: { code: "DENIED", message: "private", requestId: "safe-id" },
    };
  };
  const api = createShipmentApi({ GET: reject("GET"), POST: reject("POST") });
  await assert.rejects(
    api.list(
      {
        stage: "DELIVERED",
        q: "tracking",
        page: 2,
        pageSize: 10,
        claim: "open",
        filters: [],
      },
      signal,
    ),
    (e) => e.status === 403 && !e.message.includes("private"),
  );
  assert.deepEqual(calls[0].options.body, {
    stage: "DELIVERED",
    q: "tracking",
    page: 2,
    pageSize: 10,
  });
  assert.equal(calls[0].options.signal, signal);
  assert.equal(calls[0].method, "POST");
  await assert.rejects(api.get("id", signal));
  await assert.rejects(api.history("id", { page: 1, pageSize: 100 }, signal));
  assert.deepEqual(
    calls.map((c) => c.path),
    [
      "/api/shipments/search",
      "/api/shipments/{id}",
      "/api/shipments/{id}/history",
    ],
  );
  assert.deepEqual(calls[2].options.params, {
    path: { id: "id" },
    query: { page: 1, pageSize: 100 },
  });
  const broken = createShipmentApi({
    POST: async () => ({ response: new Response("{}"), data: { bad: true } }),
  });
  await assert.rejects(
    broken.list({ page: 1, pageSize: 10 }),
    /MALFORMED_RESPONSE/,
  );
  const customerId = "123e4567-e89b-12d3-a456-426614174000";
  await assert.rejects(
    api.list(
      { page: 1, pageSize: 1, customerId, shipmentQ: "%_ literal" },
      signal,
    ),
  );
  assert.deepEqual(calls.at(-1), {
    method: "POST",
    path: "/api/shipments/search",
    options: {
      body: { page: 1, pageSize: 1, customerId, shipmentQ: "%_ literal" },
      signal,
    },
  });
});
/** Minimal hook scheduling double; assertions exercise the real feature hook source. */
async function hookHarness(api) {
  const filename = new URL("useShipmentRead.ts", root);
  const { loadComponent } = await import("./helpers/render-component.mjs");
  let sessionEpoch = 1;
  let index = 0,
    slots = [],
    effects = [],
    cleanups = [],
    pending = [];
  const react = {
    useRef: (value) => {
      const n = index++;
      slots[n] ??= { current: value };
      return slots[n];
    },
    useState: (value) => {
      const n = index++;
      if (!(n in slots))
        slots[n] = typeof value === "function" ? value() : value;
      return [
        slots[n],
        (next) => {
          slots[n] = typeof next === "function" ? next(slots[n]) : next;
        },
      ];
    },
    useEffect: (fn, deps) => {
      const n = index++;
      if (!effects[n] || deps.some((v, i) => v !== effects[n][i])) {
        effects[n] = deps;
        pending.push(() => {
          cleanups[n]?.();
          cleanups[n] = fn();
        });
      }
    },
    useCallback: (fn) => fn,
  };
  const module = { exports: {} };
  const code = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const require = createRequire(import.meta.url);
  const errors = await import(new URL("errors.ts", root));
  vm.runInNewContext(code, {
    module,
    exports: module.exports,
    require: (name) =>
      name === "../../lib/api/workspace-auth.ts"
        ? { getCurrentSessionEpoch: () => sessionEpoch }
        : name === "react"
          ? react
          : name === "./errors.ts"
            ? errors
            : name.startsWith(".")
              ? loadComponent(new URL(name, root))
              : require(name),
    AbortController,
    console,
  });
  return {
    session(epoch) {
      sessionEpoch = epoch;
    },
    render(query, enabled = true, instance = api) {
      index = 0;
      const result = module.exports.useShipmentList(query, instance, enabled);
      for (const effect of pending.splice(0)) effect();
      return result;
    },
    renderDetail(id) {
      index = 0;
      const result = module.exports.useShipmentDetail(id, api);
      for (const effect of pending.splice(0)) effect();
      return result;
    },
    unmount() {
      for (const cleanup of cleanups) cleanup?.();
    },
  };
}
test("Shipment list hook aborts old requests, ignores late results and clears denied data", async () => {
  const requests = [];
  const api = {
    list: (query, signal) =>
      new Promise((resolve, reject) =>
        requests.push({ query, signal, resolve, reject }),
      ),
  };
  const h = await hookHarness(api),
    q = { status: "all", search: "A", page: 1, pageSize: 10, filters: [] };
  h.render(q);
  h.render({ ...q, search: "B" });
  assert.equal(requests.length, 2);
  assert.equal(requests[0].signal.aborted, true);
  requests[0].resolve({ old: true });
  requests[1].resolve({ new: true });
  await new Promise(setImmediate);
  assert.equal(h.render({ ...q, search: "B" }).data.new, true);
  h.render({ ...q, search: "B" }).refresh();
  h.render({ ...q, search: "B" });
  assert.equal(requests.length, 3);
  assert.equal(h.render({ ...q, search: "B" }).data.new, true);
  const { ShipmentApiError } = await import(new URL("errors.ts", root));
  requests[2].reject(new ShipmentApiError(403, { code: "DENIED" }));
  await new Promise(setImmediate);
  assert.equal(h.render({ ...q, search: "B" }).data, undefined);
  assert.equal(h.render({ ...q, search: "B" }).status, "error");
  h.render({ ...q, status: "disputed" });
  assert.equal(requests.length, 3);
  h.unmount();
});

test("Same-query reload failure retains rendered rows and notice; denied reload clears both", async () => {
  const { loadComponent, React, render } = await import(
    "./helpers/render-component.mjs"
  );
  const { fileURLToPath } = await import("node:url");
  const { FIXTURE_DETAILS, asSummary } = await import(
    "./fixtures/retail-packages.ts"
  );
  const { ShipmentApiError } = await import(new URL("errors.ts", root));
  const requests = [];
  const api = {
    list: () =>
      new Promise((resolve, reject) => requests.push({ resolve, reject })),
  };
  const h = await hookHarness(api);
  const q = { status: "all", search: "", page: 1, pageSize: 10, filters: [] };
  const data = {
    shipments: [asSummary(FIXTURE_DETAILS[0])],
    pagination: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
    stats: { total: 1, byStage: {}, claims: null },
    claimFilterAvailable: false,
  };
  function page(state) {
    const cache = new Map([
      [
        fileURLToPath(new URL("useShipmentRead.ts", root)),
        {
          exports: { useShipmentList: () => state },
        },
      ],
    ]);
    const { ToastProvider } = loadComponent(
      new URL("../../../packages/ui/src/index.tsx", import.meta.url),
      cache,
    );
    const { RetailPackageListPage } = loadComponent(
      new URL("RetailPackageListPage.tsx", root),
      cache,
    );
    return render(
      React.createElement(
        ToastProvider,
        null,
        React.createElement(RetailPackageListPage, { api }),
      ),
    );
  }
  h.render(q);
  requests[0].resolve(data);
  await new Promise(setImmediate);
  assert.match(page(h.render(q)), /data-package-id=/);
  h.render(q).refresh();
  h.render(q);
  requests[1].reject(Error("transient"));
  await new Promise(setImmediate);
  const stale = h.render(q);
  assert.equal(stale.data, data);
  const html = page(stale);
  assert.match(html, /data-stale="true"/);
  assert.match(html, /data-package-id=/);
  assert.match(
    html,
    /role="alert"[^>]*>[\s\S]*?Đang hiển thị dữ liệu của lần tải trước\./,
  );
  stale.refresh();
  h.render(q);
  requests[2].reject(new ShipmentApiError(403, { code: "DENIED" }));
  await new Promise(setImmediate);
  const denied = h.render(q);
  assert.equal(denied.data, undefined);
  const cleared = page(denied);
  assert.match(cleared, /role="alert"/);
  assert.doesNotMatch(
    cleared,
    /data-package-id=|data-stale="true"|Đang hiển thị dữ liệu của lần tải trước\./,
  );
  h.unmount();
});

test("Shipment detail hook fences both reads by ID and handles 404/malformed errors", async () => {
  const requests = [];
  const pending = (method, id, signal) =>
    new Promise((resolve, reject) =>
      requests.push({ method, id, signal, resolve, reject }),
    );
  const api = {
    get: (id, signal) => pending("get", id, signal),
    history: (id, query, signal) => {
      assert.equal(
        JSON.stringify(query),
        JSON.stringify({ page: 1, pageSize: 100 }),
      );
      return pending("history", id, signal);
    },
  };
  const h = await hookHarness(api);
  h.renderDetail("A");
  h.renderDetail("B");
  assert.equal(requests.length, 4);
  assert.equal(requests[0].signal.aborted, true);
  assert.equal(requests[1].signal.aborted, true);
  requests[0].resolve({ id: "A" });
  requests[1].resolve({ history: [] });
  requests[2].resolve({ id: "B" });
  requests[3].resolve({ history: [] });
  await new Promise(setImmediate);
  assert.equal(h.renderDetail("B").data.shipment.id, "B");
  h.renderDetail("C");
  const { ShipmentApiError } = await import(new URL("errors.ts", root));
  requests[4].reject(new ShipmentApiError(404, { code: "NOT_FOUND" }));
  requests[5].resolve({ history: [] });
  await new Promise(setImmediate);
  assert.equal(h.renderDetail("C").data, undefined);
  assert.equal(h.renderDetail("C").error.notFound, true);
  h.renderDetail("C").refresh();
  h.renderDetail("C");
  requests[6].reject(Error("MALFORMED_RESPONSE"));
  requests[7].resolve({ history: [] });
  await new Promise(setImmediate);
  assert.equal(h.renderDetail("C").status, "error");
  h.unmount();
});

for (const deniedFirst of [false, true])
  test(`Detail refresh clears denied data despite sibling transient failure; deniedFirst=${deniedFirst}`, async () => {
    const requests = [];
    const api = {
      get: (id, signal) =>
        new Promise((resolve, reject) =>
          requests.push({ method: "get", resolve, reject, signal }),
        ),
      history: (id, q, signal) =>
        new Promise((resolve, reject) =>
          requests.push({ method: "history", resolve, reject, signal }),
        ),
    };
    const h = await hookHarness(api);
    h.renderDetail("A");
    requests[0].resolve({ id: "A" });
    requests[1].resolve({ history: [] });
    await new Promise(setImmediate);
    assert.equal(h.renderDetail("A").data.shipment.id, "A");
    h.renderDetail("A").refresh();
    h.renderDetail("A");
    const { ShipmentApiError } = await import(new URL("errors.ts", root));
    if (deniedFirst) {
      requests[2].reject(new ShipmentApiError(401, { code: "UNAUTHORIZED" }));
      await new Promise(setImmediate);
      assert.equal(h.renderDetail("A").data, undefined);
      requests[3].reject(Error("transient"));
    } else {
      requests[3].reject(Error("transient"));
      await new Promise(setImmediate);
      requests[2].reject(new ShipmentApiError(403, { code: "DENIED" }));
    }
    await new Promise(setImmediate);
    assert.equal(h.renderDetail("A").data, undefined);
    assert.equal(h.renderDetail("A").error.denied, true);
    h.unmount();
  });

test("Shipment statistics retain across stage/page only, clear on changed scope and unsafe reads", async () => {
  const requests = [];
  const api = {
    list: (query, signal) =>
      new Promise((resolve, reject) =>
        requests.push({ query, signal, resolve, reject }),
      ),
  };
  const h = await hookHarness(api);
  const q = { status: "all", search: "", page: 1, pageSize: 10, filters: [] };
  const stats = { total: 100, byStage: { DELIVERED: 10 }, claims: null };
  h.render(q);
  requests[0].resolve({ shipments: [], stats });
  await new Promise(setImmediate);
  h.render(q); // capture the accepted statistics
  assert.equal(h.render(q).stats.total, 100);
  const next = { ...q, status: "delivered" };
  assert.equal(h.render(next).data, undefined);
  assert.equal(h.render(next).stats.total, 100);
  assert.equal(h.render({ ...next, page: 2 }).stats.total, 100);
  assert.equal(h.render({ ...next, search: "other" }).stats, undefined);
  assert.equal(
    h.render(q).stats,
    undefined,
    "leaving scope must invalidate old snapshots",
  );
  requests.at(-1).resolve({ shipments: [], stats: { ...stats, total: 0 } });
  await new Promise(setImmediate);
  h.render(q);
  assert.equal(h.render(q).stats.total, 0, "confirmed zero is authoritative");
  h.render(next);
  requests.at(-1).reject(Error("MALFORMED_RESPONSE"));
  await new Promise(setImmediate);
  assert.equal(h.render(next).stats, undefined);
  h.unmount();
});

test("Shipment statistics clear on denial, disabled read and API identity change", async () => {
  const requests = [];
  const api = {
    list: () =>
      new Promise((resolve, reject) => requests.push({ resolve, reject })),
  };
  const h = await hookHarness(api);
  const q = { status: "all", search: "", page: 1, pageSize: 10, filters: [] };
  const result = {
    shipments: [],
    stats: { total: 1, byStage: { DELIVERED: 1 }, claims: null },
  };
  h.render(q);
  requests.at(-1).resolve(result);
  await new Promise(setImmediate);
  h.render(q);
  assert.equal(h.render(q).stats.total, 1);
  assert.equal(h.render(q, false).stats, undefined);
  assert.equal(h.render(q).stats, undefined);
  requests.at(-1).resolve(result);
  await new Promise(setImmediate);
  h.render(q);
  assert.equal(h.render(q).stats.total, 1);
  const replacement = { ...api };
  const changed = h.render(q, true, replacement);
  assert.equal(changed.data, undefined);
  assert.equal(changed.stats, undefined);
  requests.at(-1).resolve(result);
  await new Promise(setImmediate);
  h.render(q, true, replacement);
  const next = { ...q, status: "delivered" };
  assert.equal(h.render(next, true, replacement).stats.total, 1);
  const { ShipmentApiError } = await import(new URL("errors.ts", root));
  requests.at(-1).reject(new ShipmentApiError(403, { code: "DENIED" }));
  await new Promise(setImmediate);
  assert.equal(h.render(next, true, replacement).stats, undefined);
  h.unmount();
});

test("Shipment list and counts invalidate across workspace session epochs", async () => {
  const requests = [];
  const api = {
    list: () => new Promise((resolve) => requests.push({ resolve })),
  };
  const h = await hookHarness(api),
    q = { status: "all", search: "", page: 1, pageSize: 10, filters: [] };
  h.render(q);
  requests[0].resolve({ shipments: [], stats: { total: 10 } });
  await new Promise(setImmediate);
  h.render(q);
  assert.equal(h.render(q).stats.total, 10);
  h.session(2);
  assert.equal(h.render(q).data, undefined);
  assert.equal(h.render(q).stats, undefined);
  requests[1].resolve({ shipments: [], stats: { total: 0 } });
  await new Promise(setImmediate);
  h.render(q);
  assert.equal(h.render(q).stats.total, 0);
  h.unmount();
});

for (const notFoundFirst of [false, true])
  test(`Detail refresh clears hidden/not-found data despite sibling transient failure; notFoundFirst=${notFoundFirst}`, async () => {
    const requests = [];
    const api = {
      get: (id, signal) =>
        new Promise((resolve, reject) =>
          requests.push({ method: "get", resolve, reject, signal }),
        ),
      history: (id, q, signal) =>
        new Promise((resolve, reject) =>
          requests.push({ method: "history", resolve, reject, signal }),
        ),
    };
    const h = await hookHarness(api);
    h.renderDetail("A");
    requests[0].resolve({ id: "A" });
    requests[1].resolve({ history: [] });
    await new Promise(setImmediate);
    assert.equal(h.renderDetail("A").data.shipment.id, "A");
    h.renderDetail("A").refresh();
    h.renderDetail("A");
    const { ShipmentApiError } = await import(new URL("errors.ts", root));
    if (notFoundFirst) {
      requests[2].reject(new ShipmentApiError(404, { code: "NOT_FOUND" }));
      await new Promise(setImmediate);
      assert.equal(h.renderDetail("A").data, undefined);
      requests[3].reject(Error("transient"));
    } else {
      requests[3].reject(Error("transient"));
      await new Promise(setImmediate);
      requests[2].reject(new ShipmentApiError(404, { code: "NOT_FOUND" }));
    }
    await new Promise(setImmediate);
    assert.equal(h.renderDetail("A").data, undefined);
    assert.equal(h.renderDetail("A").error.notFound, true);
    h.unmount();
  });

test("Detail session epoch replacement clears prior cached visibility and fences old requests", async () => {
  const requests = [];
  const api = {
    get: (id, signal) =>
      new Promise((resolve, reject) =>
        requests.push({ resolve, reject, signal }),
      ),
    history: (id, q, signal) =>
      new Promise((resolve, reject) =>
        requests.push({ resolve, reject, signal }),
      ),
  };
  const h = await hookHarness(api);
  h.renderDetail("same");
  requests[0].resolve({ id: "same" });
  requests[1].resolve({ history: [] });
  await new Promise(setImmediate);
  assert.equal(h.renderDetail("same").data.shipment.id, "same");
  h.session(2);
  assert.equal(h.renderDetail("same").data, undefined);
  assert.equal(requests[0].signal.aborted, true);
  requests[2].resolve({ id: "same", fresh: true });
  requests[3].resolve({ history: [] });
  await new Promise(setImmediate);
  assert.equal(h.renderDetail("same").data.shipment.fresh, true);
  h.unmount();
});

test("Manual Shipment refresh replaces removed rows and visible pagination/statistics together", async () => {
  const requests = [];
  const h = await hookHarness({
    list: () => new Promise((resolve) => requests.push(resolve)),
  });
  const query = { tab: "all", search: "", page: 1, pageSize: 10, filters: [] };
  const envelope = (ids) => ({
    shipments: ids.map((id) => ({ id })),
    pagination: { page: 1, pageSize: 10, total: ids.length, totalPages: 1 },
    stats: { total: ids.length, byStage: {} },
    claimFilterAvailable: false,
  });
  h.render(query);
  requests[0](envelope(["A", "B"]));
  await new Promise(setImmediate);
  assert.equal(h.render(query).data.shipments.length, 2);
  h.render(query).refresh();
  h.render(query);
  requests[1](envelope(["A"]));
  await new Promise(setImmediate);
  const refreshed = h.render(query);
  assert.deepEqual(
    Array.from(refreshed.data.shipments, (x) => x.id),
    ["A"],
  );
  assert.equal(refreshed.data.pagination.total, 1);
  assert.equal(refreshed.stats.total, 1);
  h.unmount();
});

test("Shipment badges retain across changed search while scoped UNKNOWN never revives", async () => {
  const requests = [];
  const api = {
    list: (query, signal) =>
      new Promise((resolve, reject) =>
        requests.push({ query, signal, resolve, reject }),
      ),
  };
  const h = await hookHarness(api);
  const q = { status: "all", search: "", page: 1, pageSize: 10, filters: [] };
  assert.equal(h.render(q).badgeStats, undefined);
  const stats = {
    total: 30,
    byStage: { UNKNOWN: 5, DELIVERED: 4 },
    claims: null,
  };
  requests[0].resolve({ shipments: [], stats });
  await new Promise(setImmediate);
  h.render(q);
  assert.deepEqual(h.render(q).badgeStats, stats);
  const search = { ...q, search: "new" };
  const pending = h.render(search);
  assert.equal(pending.data, undefined);
  assert.equal(pending.stats, undefined);
  assert.deepEqual(pending.badgeStats, stats);
  assert.equal(
    h.render(q).stats,
    undefined,
    "returning to old q cannot revive scoped UNKNOWN",
  );
  assert.deepEqual(h.render(q).badgeStats, stats);
  const latest = requests.at(-1);
  requests.at(-2).resolve({ shipments: [], stats: { ...stats, total: 999 } });
  await new Promise(setImmediate);
  assert.deepEqual(
    h.render(q).badgeStats,
    stats,
    "aborted/late search cannot replace badges",
  );
  latest.resolve({
    shipments: [],
    stats: { total: 0, byStage: {}, claims: null },
  });
  await new Promise(setImmediate);
  h.render(q);
  assert.equal(h.render(q).badgeStats.total, 0);
  assert.equal(h.render(q).stats.total, 0);
  assert.equal(
    requests.length,
    3,
    "only initial/new/return queries request data",
  );
  h.unmount();
});

test("Badge retention fences API/session/invalid/disabled/error and retry without a second request owner", async () => {
  const criteria = {
    quickFilter: { quickFilter: "unlinked" },
    filters: { filters: [{ field: "weightKg", operator: "gte", value: "10" }] },
  };
  for (const unsafe of [
    "api",
    "session",
    "invalid",
    "disabled",
    "401",
    "403",
    "malformed",
    "error",
    "quickFilter",
    "filters",
  ]) {
    const requests = [];
    const api = {
      list: (query, signal) =>
        new Promise((resolve, reject) =>
          requests.push({ query, signal, resolve, reject }),
        ),
    };
    const h = await hookHarness(api);
    const q = { status: "all", search: "", page: 1, pageSize: 10, filters: [] };
    const data = {
      shipments: [],
      stats: { total: 9, byStage: { UNKNOWN: 1 }, claims: null },
    };
    h.render(q);
    requests[0].resolve(data);
    await new Promise(setImmediate);
    h.render(q);
    assert.equal(h.render(q).badgeStats.total, 9, unsafe);
    const patch = criteria[unsafe] ?? { search: "different" };
    const next = { ...q, ...patch };
    const pending = h.render(next);
    assert.equal(pending.data, undefined, unsafe);
    assert.equal(pending.badgeStats.total, 9, unsafe);
    assert.equal(pending.stats, undefined, unsafe);
    if (criteria[unsafe])
      // Compare the request across the VM boundary with host-realm prototypes.
      assert.deepEqual(globalThis.structuredClone(requests[1].query), {
        page: 1,
        pageSize: 10,
        ...patch,
      });
    let result;
    if (unsafe === "api") result = h.render(next, true, { ...api });
    else if (unsafe === "session") {
      h.session(2);
      result = h.render(next);
    } else if (unsafe === "invalid")
      result = h.render({ ...next, status: "disputed" });
    else if (unsafe === "disabled") result = h.render(next, false);
    else {
      const { ShipmentApiError } = await import(new URL("errors.ts", root));
      let error = Error(
        unsafe === "malformed" ? "MALFORMED_RESPONSE" : "failure",
      );
      if (unsafe === "401" || unsafe === "403")
        error = new ShipmentApiError(Number(unsafe), { code: "DENIED" });
      if (criteria[unsafe])
        error = new globalThis.DOMException("timeout", "TimeoutError");
      requests.at(-1).reject(error);
      await new Promise(setImmediate);
      result = h.render(next);
      assert.equal(result.badgeStats, undefined, unsafe);
      assert.equal(result.stats, undefined, unsafe);
      assert.equal(result.data, undefined, unsafe);
      result.refresh();
      h.render(next);
      assert.equal(
        h.render(next).badgeStats,
        undefined,
        "retry cannot resurrect old counts",
      );
      assert.equal(requests.length, 3, unsafe);
      assert.deepEqual(requests[2].query, requests[1].query, unsafe);
      requests.at(-1).resolve({ ...data, stats: { ...data.stats, total: 0 } });
      await new Promise(setImmediate);
      h.render(next);
      assert.equal(
        h.render(next).badgeStats.total,
        0,
        "new success is authoritative after retry",
      );
      h.unmount();
      continue;
    }
    assert.equal(result.badgeStats, undefined, unsafe);
    assert.equal(result.stats, undefined, unsafe);
    assert.equal(result.data, undefined, unsafe);
    h.unmount();
  }
});

test("refresh exposes monotonic intent revision before effect while preserving compatible snapshot and fencing superseded reads", async () => {
  const calls = [];
  const api = {
    list: (query, signal) =>
      new Promise((resolve, reject) =>
        calls.push({ query, signal, resolve, reject }),
      ),
  };
  const h = await hookHarness(api);
  const q = { status: "all", search: "", page: 1, pageSize: 10, filters: [] };
  h.render(q);
  const data = {
    shipments: [],
    pagination: { page: 1, pageSize: 10, total: 0, totalPages: 0 },
    stats: { total: 0, byStage: {}, claims: null },
  };
  calls[0].resolve(data);
  await new Promise(setImmediate);
  const ready = h.render(q);
  assert.equal(ready.status, "ready");
  const revision = ready.refresh();
  const beforeEffect = h.render(q);
  assert.equal(typeof revision, "number");
  assert.equal(beforeEffect.revision, revision);
  assert.equal(beforeEffect.status, "loading");
  assert.equal(beforeEffect.data, data);
  assert.equal(calls.length, 2);
  const newer = beforeEffect.refresh();
  assert.ok(newer > revision);
  h.render(q);
  assert.equal(calls[1].signal.aborted, true);
  calls[1].resolve({ ...data, stale: true });
  calls[2].reject(Error("controlled"));
  await new Promise(setImmediate);
  const failed = h.render(q);
  assert.equal(failed.status, "error");
  assert.equal(failed.revision, newer);
  assert.equal(failed.data, data);
  h.render({ ...q, page: 2 });
  assert.equal(h.render({ ...q, page: 2 }).data, undefined);
  h.unmount();
});

test("G07 only A2 can publish after A1 → B → A2, including epoch and API replacement", async () => {
  for (const change of ["query", "epoch", "api"]) {
    const requests = [];
    const list = (query, signal) =>
      new Promise((resolve, reject) =>
        requests.push({ query, signal, resolve, reject }),
      );
    const api = { list };
    const h = await hookHarness(api);
    const first = {
      status: "all",
      search: "A",
      page: 1,
      pageSize: 10,
      filters: [],
    };
    h.render(first);
    h.render({ ...first, search: "B" });
    if (change === "epoch") h.session(2);
    const current = change === "api" ? { list } : api;
    const render = () => h.render(first, true, current);
    render();
    assert.deepEqual(
      requests.map((r) => r.query.q),
      ["A", "B", "A"],
    );
    assert.deepEqual(
      requests.map((r) => r.signal.aborted),
      [true, true, false],
    );
    const fresh = { marker: "A2" };
    requests[2].resolve(fresh);
    await new Promise(setImmediate);
    assert.equal(render().data, fresh);
    requests[0].resolve({ marker: "A1" });
    await new Promise(setImmediate);
    assert.equal(render().data, fresh);
    requests[1].reject(new Error("late B"));
    await new Promise(setImmediate);
    const final = render();
    assert.equal(final.data, fresh);
    assert.equal(final.status, "ready");
    assert.equal(requests.length, 3);
    h.unmount();
  }
});
