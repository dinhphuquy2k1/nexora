import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { URLSearchParams } from "node:url";
import vm from "node:vm";
import ts from "typescript";
import { loadComponent } from "./helpers/render-component.mjs";
import { parseRetailQuery } from "../features/retail-packages/query.ts";

// Execute the actual page's effect with explicit read/query snapshots. Existing
// hook and browser regressions separately verify how these snapshots are fenced.
const root = new URL("../features/retail-packages/", import.meta.url);
const source = ts.transpileModule(
  readFileSync(new URL("RetailPackageListPage.tsx", root), "utf8"),
  {
    fileName: "RetailPackageListPage.tsx",
    compilerOptions: {
      esModuleInterop: true,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
    },
  },
).outputText;
function recover({
  totalPages = 4,
  page = 5,
  status = "ready",
  invalid = false,
  draft = "REFRESH",
  responsePage = page,
  responseSize = 20,
  data = true,
  sequence,
  seedSelection = false,
  liveLocation,
} = {}) {
  const calls = [],
    effects = [],
    layout = [],
    refs = [];
  const api = {};
  let refIndex = 0;
  let currentRead;
  const shipment = {
    id: "aaaaaaaa-1111-4111-8111-111111111111",
    customerId: null,
    customer: null,
    trackingCode: "Fixture shipment",
    carrierLabel: "Fixture",
    productName: "Fixture",
  };
  let requests = 0;
  const opened = [];
  const receiptCalls = [];
  let queuedReceipt;
  let state = 0;
  const query = {
    page,
    pageSize: 20,
    search: "REFRESH",
    status: "at_origin",
    filters: [],
  };
  let selection = {
    scope: JSON.stringify([
      1,
      query.status,
      query.search,
      undefined,
      [],
      undefined,
      undefined,
    ]),
    api,
    ids: {},
  };
  const require = createRequire(import.meta.url);
  const componentCache = new Map();
  const module = { exports: {} };
  vm.runInNewContext(source, {
    module,
    exports: module.exports,
    setTimeout: () => 1,
    clearTimeout: () => {},
    URLSearchParams,
    window: liveLocation ? { location: liveLocation } : undefined,
    require: (name) => {
      if (name === "react")
        return {
          useState: (initial) => {
            const index = state++;
            if (seedSelection && initial?.scope === null && "ids" in initial)
              return [
                selection,
                (update) => {
                  selection =
                    typeof update === "function" ? update(selection) : update;
                },
              ];
            return [index === 3 ? draft : initial, () => {}];
          },
          useLayoutEffect: (fn) => {
            if (sequence) layout.push(fn);
          },
          useId: () => "fixture-customer-menu",
          useCallback: (fn) => fn,
          useMemo: (fn) => fn(),
          useRef: (value) => (refs[refIndex++] ??= { current: value }),
          useEffect: (fn, deps) => {
            if (deps?.length) effects.push(fn);
            if (
              currentRead?.completion &&
              deps?.includes(currentRead.completion)
            )
              queuedReceipt = fn;
          },
        };
      if (name === "../shipment-sharing/useSharePreparation.ts")
        return {
          // This VM exercises pagination and Assignment admission outside React.
          useSharePreparation: () => ({
            pending: null,
            session: null,
            isReserved: () => false,
          }),
        };
      if (name === "./useShipmentCustomerAssignment.ts")
        return {
          useShipmentCustomerAssignment: () => ({
            isOpen: Boolean(currentRead?.editor),
            modalSessionId: currentRead?.completion?.presentationSessionId ?? 0,
            shipment: currentRead?.editor ? shipment : null,
            selectedCustomer: null,
            confirmation: null,
            phase: "idle",
            writeOutcome: null,
            reconciliation: "idle",
            observation: null,
            busy: false,
            blocked: false,
            canSubmit: Boolean(currentRead?.editor),
            canClose: false,
            canRetryReconciliation: false,
            errorMessage: null,
            pendingShipmentIds: [],
            completion: currentRead?.completion ?? null,
            accessBlock: null,
            openSession(row) {
              requests += 1;
              opened.push(row);
              return false;
            },
            closeSession() {
              receiptCalls.push("close");
              return false;
            },
            selectCustomer() {
              return false;
            },
            setConfirmation() {
              return false;
            },
            submit() {
              requests += 1;
              return true;
            },
            retryReconciliation() {
              return false;
            },
            acknowledgeCompletion() {
              receiptCalls.push("acknowledge");
              return currentRead?.acceptReceipt ?? true;
            },
          }),
        };
      if (name === "./useRetailQuery.ts")
        return {
          useRetailQuery: () => ({
            query,
            invalid,
            change: (...args) => calls.push(args),
            getLiveQuery: () => ({
              query: liveLocation
                ? {
                    ...query,
                    ...parseRetailQuery(
                      new URLSearchParams(liveLocation.search),
                    ),
                  }
                : query,
              invalid,
            }),
          }),
        };
      if (name === "./useRetailFilters.ts")
        return { useRetailFilters: () => ({ overlayOpen: false }) };
      if (name === "./RetailAppliedFilters.tsx")
        return {
          RetailAppliedFilters: () => null,
          RetailLinkageConfirmation: () => null,
        };
      if (name === "./RetailFilterPopover.tsx")
        return { RetailFilterPopover: () => null };
      if (name === "./RetailSavedFilters.tsx")
        return { RetailSavedFilters: () => null };
      if (name === "./useShipmentRead.ts")
        return {
          useShipmentList: () => ({
            status,
            api,
            key: JSON.stringify([
              currentRead?.epoch ?? 1,
              loadComponent(
                new URL("./presentation.ts", root),
              ).shipmentListQuery(query),
            ]),
            loading: status === "loading",
            revision: 0,
            refresh: () => {
              receiptCalls.push("refresh");
              return 1;
            },
            data: data
              ? {
                  shipments:
                    currentRead?.rows ??
                    (currentRead?.editor === false ? [shipment] : []),
                  pagination: {
                    page: responsePage,
                    pageSize: responseSize,
                    totalPages,
                    total: 78,
                  },
                  stats: { total: 100 },
                }
              : undefined,
            ...currentRead,
          }),
        };
      if (name === "../../lib/api/workspace-auth.ts")
        return { getCurrentSessionEpoch: () => currentRead?.epoch ?? 1 };
      if (name === "./row.ts" && sequence)
        return { toRetailRow: (value) => value };
      if (name.endsWith(".css")) return {};
      if (name.startsWith("."))
        return loadComponent(new URL(name, root), componentCache);
      if (name === "@nexora/ui") return {};
      return require(name);
    },
  });
  if (sequence) {
    const find = (node, predicate) => {
      if (Array.isArray(node)) {
        for (const child of node) {
          const match = find(child, predicate);
          if (match) return match;
        }
        return undefined;
      }
      if (!node?.props) return undefined;
      if (predicate(node.props)) return node.props;
      for (const child of Object.values(node.props)) {
        const match = find(child, predicate);
        if (match) return match;
      }
    };
    return sequence((snapshot) => {
      currentRead = snapshot;
      state = 0;
      refIndex = 0;
      layout.length = 0;
      queuedReceipt = undefined;
      const tree = module.exports.RetailPackageListPage({
        api: snapshot.api ?? api,
      });
      for (const effect of layout) effect();
      // Deliberately omit passive read effects so a raw flag gap remains observable.
      return {
        modal: find(tree, (props) => "submitAllowed" in props),
        table: find(tree, (props) => "onAssignCustomer" in props),
        pagination: find(tree, (props) => "onClearSelection" in props),
        refresh: find(tree, (props) => props.ariaLabel === "Làm mới dữ liệu")
          ?.onClick,
        requests: () => requests,
        opened,
        search: find(
          tree,
          (props) => props["aria-label"] === "Tìm kiếm kiện lẻ",
        )?.onChange,
        selected: () => Object.keys(selection.ids),
        flushReceipt: queuedReceipt,
        receiptCalls,
      };
    }, shipment);
  }
  module.exports.RetailPackageListPage({ api });
  for (const effect of effects) effect();
  return calls;
}
for (const [totalPages, last] of [
  [4, 4],
  [1, 1],
  [0, 1],
])
  test(`Current ready response recovers page5 to${last}, totalPages=${totalPages}`, () => {
    const calls = recover({ totalPages });
    assert.equal(
      JSON.stringify(calls),
      JSON.stringify([[{ page: last }, { replace: true }]]),
    );
  });
for (const [name, options] of [
  ["valid page", { page: 2 }],
  ["loading retained totals", { status: "loading" }],
  ["failed retained totals", { status: "error" }],
  ["unsupported query", { status: "idle" }],
  ["invalid URL", { invalid: true }],
  ["pending search", { draft: "uncommitted" }],
  ["old query page", { responsePage: 4 }],
  ["old query size", { responseSize: 10 }],
  ["fenced query/API/session without data", { data: false }],
])
  test(`Pagination does not navigate from ${name}`, () =>
    assert.equal(recover(options).length, 0));

test("V11-02: committed list denial gates the first loading render before passive effects", () => {
  recover({
    page: 1,
    draft: "REFRESH",
    sequence(render) {
      const ready = render({ editor: true });
      assert.ok(ready.modal.shipment);
      render({
        editor: true,
        status: "error",
        denied: true,
        error: { denied: true },
      });
      const retainedAfterDenial = ready.modal.onSubmit();
      const loading = render({
        editor: true,
        status: "loading",
        revision: 1,
        denied: undefined,
      });
      assert.equal(loading.modal.shipment, null);
      assert.equal(loading.modal.picker, null);
      assert.equal(loading.modal.submitAllowed, false);
      assert.equal(retainedAfterDenial, false);
      assert.equal(loading.modal.onSubmit(), false);
      assert.equal(loading.requests(), 0);
      const error = render({
        editor: true,
        status: "error",
        revision: 1,
        error: { denied: false },
      });
      assert.equal(error.modal.shipment, null);
      const staleReady = render({ editor: true, revision: 1, key: "stale" });
      assert.equal(staleReady.modal.shipment, null);
      const recovered = render({ editor: true, revision: 1 });
      assert.ok(recovered.modal.shipment);
      assert.equal(recovered.modal.submitAllowed, true);
    },
  });
});

test("V11-09: retained row action fails before refresh commit and after replacement ready", () => {
  recover({
    page: 1,
    draft: "REFRESH",
    sequence(render, shipment) {
      const before = render({ editor: false });
      assert.equal(before.table.assignmentDisabled, false);
      const retained = before.table.onAssignCustomer;
      const trigger = {
        isConnected: true,
        disabled: false,
        getClientRects: () => [{}],
        closest: () => null,
      };
      before.refresh();
      retained(shipment, trigger);
      assert.equal(before.requests(), 0);
      const after = render({ editor: false, revision: 1 });
      retained(shipment, trigger);
      assert.equal(after.requests(), 0);
      after.table.onAssignCustomer(shipment, trigger);
      assert.equal(after.requests(), 1);
    },
  });
});

test("Task 05 page receipt effect ignores a pending prior epoch after workspace replacement", () => {
  const completion = {
    workspaceEpoch: 1,
    operationId: 8,
    presentationSessionId: 3,
    shipmentId: "aaaaaaaa-1111-4111-8111-111111111111",
    writeOutcome: "confirmed",
  };
  recover({
    sequence(render) {
      const old = render({ epoch: 1, editor: true, completion });
      render({ epoch: 2, editor: true });
      old.flushReceipt();
      assert.deepEqual(old.receiptCalls, []);
    },
  });
  recover({
    sequence(render) {
      const current = render({ epoch: 1, editor: true, completion });
      current.flushReceipt();
      assert.deepEqual(current.receiptCalls, [
        "acknowledge",
        "refresh",
        "close",
      ]);
    },
  });
  recover({
    sequence(render) {
      const current = render({
        epoch: 1,
        editor: true,
        completion: {
          ...completion,
          writeOutcome: "unknown",
          observation: "target-observed",
          shipmentId: "bbbbbbbb-2222-4222-8222-222222222222",
        },
      });
      current.flushReceipt();
      assert.deepEqual(current.receiptCalls, ["acknowledge", "refresh"]);
    },
  });
  recover({
    sequence(render) {
      const current = render({
        epoch: 1,
        editor: true,
        completion,
        acceptReceipt: false,
      });
      current.flushReceipt();
      assert.deepEqual(current.receiptCalls, ["acknowledge"]);
    },
  });
});

test("Retail counts each selected shipment once even if the accepted page repeats a UUID", () => {
  const offPage = "bbbbbbbb-1111-4111-8111-111111111111";
  const third = "cccccccc-1111-4111-8111-111111111111";
  recover({
    page: 1,
    seedSelection: true,
    sequence(render, shipment) {
      const initial = render({ editor: false });
      initial.table.onRowSelectionChange({
        [shipment.id]: true,
        [offPage]: true,
      });
      const { pagination } = render({
        editor: false,
        rows: [shipment, shipment, shipment, { ...shipment, id: third }],
      });
      assert.equal(pagination.selectedCount, 2);
      assert.equal(pagination.currentPageSelectedCount, 1);
      assert.ok(pagination.currentPageSelectedCount >= 0);
      assert.ok(
        pagination.currentPageSelectedCount <= pagination.selectedCount,
      );
    },
  });
});

test("Retail excludes false entries and withholds page membership for pending or failed reads", () => {
  const offPage = "bbbbbbbb-1111-4111-8111-111111111111";
  recover({
    page: 1,
    seedSelection: true,
    sequence(render, shipment) {
      const initial = render({ editor: false });
      initial.table.onRowSelectionChange({
        [shipment.id]: false,
        [offPage]: true,
      });
      const ready = render({ editor: false }).pagination;
      assert.equal(ready.selectedCount, 1);
      assert.equal(ready.currentPageSelectedCount, 0);

      for (const state of [
        { status: "loading", loading: true },
        { status: "error", error: { message: "List unavailable" } },
      ]) {
        const pending = render({ editor: false, ...state }).pagination;
        assert.equal(pending.selectedCount, 1);
        assert.equal(pending.currentPageSelectedCount, undefined);
      }
      const denied = render({
        editor: false,
        status: "error",
        error: { denied: true, message: "Denied" },
      }).pagination;
      assert.equal(denied.selectedCount, 0);
      assert.equal(denied.currentPageSelectedCount, undefined);
    },
  });
});

test("F02: same-value and batched search revert preserve a usable selection admission", () => {
  recover({
    page: 1,
    seedSelection: true,
    sequence(render, shipment) {
      const page = render({ editor: false });
      assert.equal(page.table.selectionEnabled, true);
      const input = (value) => page.search({ target: { value } });
      const toggle = () =>
        page.table.onRowSelectionChange({ [shipment.id]: true });
      input("REFRESH");
      toggle();
      assert.deepEqual(page.selected(), [shipment.id]);

      page.table.onRowSelectionChange({});
      input("REFRESH-A");
      toggle();
      assert.deepEqual(page.selected(), []);
      input("REFRESH-B");
      input("REFRESH");
      toggle();
      assert.deepEqual(page.selected(), [shipment.id]);

      page.table.onRowSelectionChange({});
      render({ editor: false, epoch: 2 });
      toggle();
      assert.deepEqual(page.selected(), []);
    },
  });
});

const assignmentTrigger = {
  isConnected: true,
  disabled: false,
  getClientRects: () => [{}],
  closest: () => null,
};

for (const [name, drafts] of [
  ["same-value input", ["REFRESH"]],
  ["batched revert", ["REFRESH-A", "REFRESH-B", "REFRESH"]],
]) {
  test(`F09 assignment retains accepted admission after ${name}`, () => {
    recover({
      page: 1,
      sequence(render, shipment) {
        const linked = {
          ...shipment,
          customerId: "00000000-0000-4000-8000-000000000125",
          customer: {
            id: "00000000-0000-4000-8000-000000000125",
            code: "KH000125",
            name: "Khách hàng",
            status: "ACTIVE",
          },
        };
        const page = render({ editor: false, rows: [shipment] });
        assert.equal(page.table.assignmentDisabled, false);
        for (const draft of drafts) page.search({ target: { value: draft } });
        page.table.onAssignCustomer(shipment, assignmentTrigger);
        assert.deepEqual(
          page.opened.map((row) => row.id),
          [shipment.id],
        );
        const current = render({ editor: false, rows: [linked] });
        for (const draft of drafts)
          current.search({ target: { value: draft } });
        current.table.onAssignCustomer(linked, assignmentTrigger);
        assert.equal(current.opened[1], linked);
      },
    });
  });
}

test("F09 retained assignment action fences draft, URL, detached controls, and replaced reads", () => {
  const liveLocation = {
    search: "?status=at_origin&search=REFRESH&pageSize=20",
  };
  recover({
    page: 1,
    liveLocation,
    sequence(render, shipment) {
      const ready = render({ editor: false });
      const retained = ready.table.onAssignCustomer;
      ready.search({ target: { value: "REFRESH-A" } });
      retained(shipment, assignmentTrigger);
      assert.equal(ready.requests(), 0);
      ready.search({ target: { value: "REFRESH" } });
      liveLocation.search = "?status=at_origin&search=REFRESH-A&pageSize=20";
      retained(shipment, assignmentTrigger);
      assert.equal(ready.requests(), 0);
      liveLocation.search = "?status=at_origin&search=REFRESH&pageSize=20";
      for (const trigger of [
        { ...assignmentTrigger, isConnected: false },
        { ...assignmentTrigger, disabled: true },
        { ...assignmentTrigger, getClientRects: () => [] },
        { ...assignmentTrigger, closest: () => ({}) },
      ])
        retained(shipment, trigger);
      assert.equal(ready.requests(), 0);
      for (const replacement of [
        { editor: false, status: "loading" },
        { editor: false, denied: true },
        { editor: false, epoch: 2 },
        { editor: false, api: {} },
        { editor: true },
      ]) {
        render(replacement);
        retained(shipment, assignmentTrigger);
        assert.equal(ready.requests(), 0);
      }
    },
  });
});
