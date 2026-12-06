import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { once } from "node:events";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CustomerStatus } from "@nexora/shared";
import { createNexoraClient } from "../../../packages/sdk/src/index.ts";
import { createCustomerApi } from "../features/customers/api.ts";
import {
  CUSTOMER_PICKER_DEBOUNCE_MS,
  CUSTOMER_PICKER_PAGE_SIZE,
  applyAppendPageResult,
  applyInitialPageResult,
  buildAppendIntentKey,
  buildCustomerDatasetKey,
  buildCustomerListQuery,
  buildInitialRetryIntentKey,
  canAcceptAppendIntent,
  canAcceptInitialRetryIntent,
  computeEffectivePickerActive,
  createIdlePickerState,
  createPickerCoordinator,
  dedupeCustomersById,
  normalizeCustomerSearchQuery,
} from "../features/customers/customer-picker-state.ts";
import "../features/customers/useCustomerPickerRead.ts";
import {
  React,
  loadComponent,
  render,
} from "../../../scripts/test-helpers/render-component.mjs";

const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function makeCustomer(index, overrides = {}) {
  const id = `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
  return {
    id,
    code: `KH${String(index).padStart(6, "0")}`,
    name: `Khách hàng ${index}`,
    phone: `+8490${String(100000 + index)}`,
    email: null,
    note: null,
    status: CustomerStatus.ACTIVE,
    statusLabel: "Đang hoạt động",
    createdAt: "2026-12-06T00:00:00.000Z",
    updatedAt: "2026-12-06T00:00:00.000Z",
    ...overrides,
  };
}

test("Task 02 boundaries: CustomerPicker belongs to customers feature with zero Shipment or custom primitive coupling", () => {
  const pickerTsx = readFileSync(
    resolve(webRoot, "features/customers/CustomerPicker.tsx"),
    "utf8",
  );
  const hookTs = readFileSync(
    resolve(webRoot, "features/customers/useCustomerPickerRead.ts"),
    "utf8",
  );
  const stateTs = readFileSync(
    resolve(webRoot, "features/customers/customer-picker-state.ts"),
    "utf8",
  );
  const pickerCss = readFileSync(
    resolve(webRoot, "features/customers/CustomerPicker.module.css"),
    "utf8",
  );

  for (const content of [pickerTsx, hookTs, stateTs, pickerCss]) {
    assert.doesNotMatch(
      content,
      /retail-packages|shipments|@nexora\/database|@base-ui\/react/i,
      "CustomerPicker files must remain free of Shipment, DB, and raw Base UI imports",
    );
  }
  assert.doesNotMatch(
    pickerTsx + hookTs,
    /IntersectionObserver|setTimeout\s*\([^,]+,\s*500|document\.querySelector/,
    "CustomerPicker must delegate observers/focus cleanly to SearchableCombobox",
  );
  assert.doesNotMatch(
    pickerTsx,
    /useEffect\s*\([^)]*\bvalue\b/,
    "CustomerPicker must not mirror controlled selection via useEffect",
  );
  const propsBlock = pickerTsx.match(
    /export interface CustomerPickerProps \{([\s\S]*?)\}/,
  )?.[1];
  assert.ok(propsBlock, "CustomerPickerProps must be exported");
  assert.doesNotMatch(
    propsBlock,
    /\b(?:api|pageSize|debounceMs|initialOpen)\b/,
    "CustomerPickerProps must keep tightened production surface without test overrides or initialOpen",
  );
  assert.equal(CUSTOMER_PICKER_PAGE_SIZE, 20);
  assert.equal(CUSTOMER_PICKER_DEBOUNCE_MS, 300);
});

test("Query normalization & SDK HTTP contract preserve Vietnamese accents, empty q omission, and ACTIVE pageSize=20", async () => {
  assert.equal(normalizeCustomerSearchQuery("   "), "");
  assert.equal(
    normalizeCustomerSearchQuery("  Nguyễn Thị Lan  "),
    "Nguyễn Thị Lan",
  );
  assert.deepEqual(buildCustomerListQuery("", 1), {
    status: CustomerStatus.ACTIVE,
    page: 1,
    pageSize: 20,
  });
  assert.equal(
    Object.hasOwn(buildCustomerListQuery("", 1), "q"),
    false,
    "Empty query omits q parameter cleanly",
  );
  assert.deepEqual(buildCustomerListQuery("Nguyễn Thị Lan", 2), {
    q: "Nguyễn Thị Lan",
    status: CustomerStatus.ACTIVE,
    page: 2,
    pageSize: 20,
  });
  assert.deepEqual(buildCustomerListQuery("0988 123 456", 1), {
    q: "0988 123 456",
    status: CustomerStatus.ACTIVE,
    page: 1,
    pageSize: 20,
  });

  const seenUrls = [];
  const sample = makeCustomer(1, { name: "Nguyễn Thị Lan" });
  const server = createServer((req, res) => {
    seenUrls.push(req.url);
    res.setHeader("content-type", "application/json");
    res.end(
      JSON.stringify({
        customers: [sample],
        pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
      }),
    );
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const api = createCustomerApi(
      createNexoraClient(`http://127.0.0.1:${server.address().port}`),
    );
    await api.list(buildCustomerListQuery("", 1));
    await api.list(buildCustomerListQuery("Hồng Ánh", 1));
    assert.deepEqual(seenUrls, [
      "/api/customers?status=ACTIVE&page=1&pageSize=20",
      "/api/customers?q=H%E1%BB%93ng%20%C3%81nh&status=ACTIVE&page=1&pageSize=20",
    ]);
  } finally {
    server.closeAllConnections();
    await new Promise((resolveClose) => server.close(resolveClose));
  }
});

test("FIX-03/04 Pagination validate-before-commit preserves accepted state across contract violations and tolerates legitimate count shifts", () => {
  const c1 = makeCustomer(1);
  const c2 = makeCustomer(2);
  const c3 = makeCustomer(3);

  const deduped = dedupeCustomersById([c1, c2], [c2, c3, c1]);
  assert.equal(deduped.addedCount, 1);
  assert.deepEqual(
    deduped.items.map((c) => c.id),
    [c1.id, c2.id, c3.id],
  );

  const base = {
    ...createIdlePickerState(1, 2, 1, "lan"),
    active: true,
    status: { kind: "loading" },
  };
  assert.equal(buildCustomerDatasetKey(1, 2, "lan"), "customer-picker:1:2:lan");

  // Initial valid page & valid empty dataset
  const ready1 = applyInitialPageResult(base, {
    customers: Array.from({ length: 20 }, (_, i) => makeCustomer(i + 1)),
    pagination: { page: 1, pageSize: 20, total: 45, totalPages: 3 },
  });
  assert.equal(ready1.status.kind, "ready");
  assert.equal(ready1.items.length, 20);
  assert.equal(ready1.nextPage, 2);
  assert.equal(ready1.appendKind, "idle");
  assert.equal(ready1.appendAttempt, 1);

  const emptyValid = applyInitialPageResult(base, {
    customers: [],
    pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
  });
  assert.equal(emptyValid.status.kind, "empty");

  // Initial rejections (never expose customers)
  for (const [label, invalidInitial] of [
    [
      "wrong initial page",
      {
        customers: [makeCustomer(1)],
        pagination: { page: 2, pageSize: 20, total: 21, totalPages: 2 },
      },
    ],
    [
      "nonempty list with total 0",
      {
        customers: [makeCustomer(1)],
        pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
      },
    ],
    [
      "unique rows exceed total",
      {
        customers: [makeCustomer(1), makeCustomer(2), makeCustomer(3)],
        pagination: { page: 1, pageSize: 20, total: 2, totalPages: 1 },
      },
    ],
    [
      "inconsistent totalPages",
      {
        customers: [makeCustomer(1)],
        pagination: { page: 1, pageSize: 20, total: 45, totalPages: 2 },
      },
    ],
    [
      "pageSize mismatch",
      {
        customers: [makeCustomer(1)],
        pagination: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
      },
    ],
    [
      "raw records exceed pageSize",
      {
        customers: Array.from({ length: 21 }, (_, i) => makeCustomer(i + 1)),
        pagination: { page: 1, pageSize: 20, total: 25, totalPages: 2 },
      },
    ],
    [
      "empty list with total > 0",
      {
        customers: [],
        pagination: { page: 1, pageSize: 20, total: 5, totalPages: 1 },
      },
    ],
  ]) {
    const res = applyInitialPageResult(base, invalidInitial);
    assert.equal(
      res.status.kind,
      "error",
      `Expected initial error for ${label}`,
    );
    assert.equal(res.items.length, 0, `No items exposed for ${label}`);
    assert.equal(res.total, undefined, `No invalid total kept for ${label}`);
    assert.equal(res.nextPage, null, `No pagination active for ${label}`);
  }

  // Page 2 valid append with overlap within pageSize=20
  const overlapPage2 = applyAppendPageResult(ready1, 2, {
    customers: [
      makeCustomer(20), // overlap with page 1
      ...Array.from({ length: 19 }, (_, i) => makeCustomer(i + 21)),
    ],
    pagination: { page: 2, pageSize: 20, total: 45, totalPages: 3 },
  });
  assert.equal(overlapPage2.items.length, 39);
  assert.equal(overlapPage2.nextPage, 3);
  assert.equal(overlapPage2.appendKind, "idle");

  // FIX-03 Validate-Before-Commit: NONE of these rejected append payloads may commit incoming customers!
  for (const [label, rejectedAppend] of [
    [
      "wrong returned page with incoming new customer IDs",
      {
        customers: [makeCustomer(901), makeCustomer(902)],
        pagination: { page: 5, pageSize: 20, total: 120, totalPages: 6 },
      },
    ],
    [
      "total smaller than merged unique items",
      {
        customers: Array.from({ length: 10 }, (_, i) => makeCustomer(i + 400)),
        pagination: { page: 3, pageSize: 20, total: 42, totalPages: 3 },
      },
    ],
    [
      "invalid totalPages with incoming new customers",
      {
        customers: [makeCustomer(903)],
        pagination: { page: 3, pageSize: 20, total: 45, totalPages: 1 },
      },
    ],
    [
      "pageSize mismatch on append",
      {
        customers: [makeCustomer(904)],
        pagination: { page: 3, pageSize: 10, total: 45, totalPages: 5 },
      },
    ],
    [
      "raw records exceed pageSize on append",
      {
        customers: Array.from({ length: 21 }, (_, i) => makeCustomer(i + 500)),
        pagination: { page: 3, pageSize: 20, total: 80, totalPages: 4 },
      },
    ],
    [
      "duplicate-only append page",
      {
        customers: [makeCustomer(1), makeCustomer(2)],
        pagination: { page: 3, pageSize: 20, total: 60, totalPages: 3 },
      },
    ],
    [
      "empty append page with metadata still ahead",
      {
        customers: [],
        pagination: { page: 3, pageSize: 20, total: 60, totalPages: 3 },
      },
    ],
  ]) {
    const out = applyAppendPageResult(overlapPage2, 3, rejectedAppend);
    assert.equal(
      out.appendKind,
      "load-more-error",
      `Expected load-more-error for ${label}`,
    );
    assert.deepEqual(
      out.items.map((x) => x.id),
      overlapPage2.items.map((x) => x.id),
      `Rejected append (${label}) must NOT commit any incoming customers`,
    );
    assert.equal(out.total, overlapPage2.total, `total unchanged for ${label}`);
    assert.equal(out.nextPage, 3, `nextPage unchanged for ${label}`);
    assert.equal(out.sessionId, overlapPage2.sessionId);
    assert.equal(out.generation, overlapPage2.generation);
    assert.equal(out.datasetQuery, overlapPage2.datasetQuery);
  }

  // Legitimate concurrent count increase & valid last page completion
  const grownCountAppend = applyAppendPageResult(ready1, 2, {
    customers: Array.from({ length: 20 }, (_, i) => makeCustomer(i + 21)),
    pagination: { page: 2, pageSize: 20, total: 47, totalPages: 3 },
  });
  assert.equal(grownCountAppend.appendKind, "idle");
  assert.equal(grownCountAppend.total, 47);
  assert.equal(grownCountAppend.nextPage, 3);

  const shrunkLastPage = applyAppendPageResult(grownCountAppend, 3, {
    customers: [makeCustomer(41)],
    pagination: { page: 3, pageSize: 20, total: 41, totalPages: 3 },
  });
  assert.equal(shrunkLastPage.appendKind, "complete");
  assert.equal(shrunkLastPage.total, 41);
  assert.equal(shrunkLastPage.nextPage, null);
});

test("FIX-02/FIX-05 Synchronous intent ownership & sessionEpoch render isolation (CB01-CB09 guards)", () => {
  const readyState = applyInitialPageResult(
    {
      ...createIdlePickerState(1, 10, "epoch-1", "Lan", 1),
      active: true,
      status: { kind: "loading" },
    },
    {
      customers: Array.from({ length: 20 }, (_, i) => makeCustomer(i + 1)),
      pagination: { page: 1, pageSize: 20, total: 45, totalPages: 3 },
    },
  );

  // Render-frame session mismatch immediately hides stale records
  assert.equal(
    computeEffectivePickerActive({
      isActive: true,
      state: readyState,
      sessionEpoch: "epoch-1",
      normalizedQuery: "Lan",
    }),
    true,
  );
  assert.equal(
    computeEffectivePickerActive({
      isActive: true,
      state: readyState,
      sessionEpoch: "epoch-2",
      normalizedQuery: "Lan",
    }),
    false,
  );

  // Coordinator rejects stale generation / consumed opportunity even before React commits state (CB09)
  const coord = createPickerCoordinator("epoch-1");
  coord.sessionId = 1;
  coord.generation = 10;
  coord.datasetKey = buildCustomerDatasetKey(1, 10, "Lan");
  coord.datasetQuery = "Lan";
  coord.isActive = true;

  const appendIntentA = {
    sessionId: 1,
    generation: 10,
    datasetKey: coord.datasetKey,
    datasetQuery: "Lan",
    expectedPage: 2,
    attempt: 1,
    mode: "load-more",
    intentKey: buildAppendIntentKey(10, 2, 1, "load-more"),
  };
  assert.equal(
    canAcceptAppendIntent(coord, readyState, true, appendIntentA),
    true,
  );
  coord.consumedIntents.add(appendIntentA.intentKey);
  // Calling same intent twice (even after activeOwner cleared before React state commit!) is rejected (CB05 / CB09)
  assert.equal(
    canAcceptAppendIntent(coord, readyState, true, appendIntentA),
    false,
  );

  // A -> B -> A with identical query "Lan" gets new generation 12; old intent from gen 10 rejected (CB04)
  coord.generation = 12;
  coord.datasetKey = buildCustomerDatasetKey(1, 12, "Lan");
  assert.equal(
    canAcceptAppendIntent(coord, readyState, true, appendIntentA),
    false,
  );

  // Initial retry intent rejects once generation/session changes (CB03)
  const retryIntent = {
    sessionId: 1,
    generation: 12,
    datasetKey: coord.datasetKey,
    datasetQuery: "Lan",
    requestId: 3,
    intentKey: buildInitialRetryIntentKey(12, 3),
  };
  assert.equal(
    canAcceptInitialRetryIntent(
      coord,
      {
        ...readyState,
        generation: 12,
        requestId: 3,
        status: { kind: "error", message: "Lỗi" },
      },
      true,
      retryIntent,
    ),
    true,
  );
  coord.consumedIntents.add(retryIntent.intentKey);
  assert.equal(
    canAcceptInitialRetryIntent(
      coord,
      {
        ...readyState,
        generation: 12,
        requestId: 3,
        status: { kind: "error", message: "Lỗi" },
      },
      true,
      retryIntent,
    ),
    false,
  );
});

test("CustomerPicker SSR & formatters distinguish duplicate names, omit empty phone dot, and honor SearchableCombobox contract", () => {
  const componentCache = new Map();
  const { ToastProvider } = loadComponent(
    new URL("../../../packages/ui/src/index.tsx", import.meta.url),
    componentCache,
  );
  const {
    CustomerPicker,
    formatCustomerAccessibleLabel,
    formatCustomerResultCount,
    getCustomerInitials,
  } = loadComponent(
    new URL("../features/customers/CustomerPicker.tsx", import.meta.url),
    componentCache,
  );

  // FIX-11 Neutral result count formatting (never claims "hợp lệ" when disabled rows exist)
  assert.equal(
    formatCustomerResultCount({ loadedCount: 20, total: 45 }),
    "Hiển thị 20 / 45 khách hàng",
  );
  assert.equal(
    formatCustomerResultCount({ loadedCount: 45, total: 45 }),
    "Hiển thị 45 khách hàng",
  );
  assert.equal(
    formatCustomerResultCount({ loadedCount: 1250, total: 3500 }),
    "Hiển thị 1.250 / 3.500 khách hàng",
  );
  assert.equal(
    formatCustomerResultCount({ loadedCount: 2, total: 2 }),
    "Hiển thị 2 khách hàng",
  );
  assert.doesNotMatch(
    formatCustomerResultCount({ loadedCount: 5, total: 5 }),
    /hợp lệ/,
  );

  assert.equal(getCustomerInitials("Nguyễn Thị Lan"), "NL");
  assert.equal(getCustomerInitials("Minh"), "M");
  assert.equal(getCustomerInitials("   "), "?");

  const lanA = makeCustomer(1, {
    id: "uuid-lan-1",
    code: "KH000125",
    name: "Nguyễn Thị Lan",
    phone: "0988 123 456",
  });
  const lanB = makeCustomer(2, {
    id: "uuid-lan-2",
    code: "KH000137",
    name: "Nguyễn Thị Lan",
    phone: "",
  });

  assert.equal(
    formatCustomerAccessibleLabel(lanA),
    "Nguyễn Thị Lan (KH000125) · 0988 123 456",
  );
  assert.equal(
    formatCustomerAccessibleLabel(lanB),
    "Nguyễn Thị Lan (KH000137)",
  );

  const selectedHtml = render(
    React.createElement(
      ToastProvider,
      null,
      React.createElement(CustomerPicker, {
        id: "prod-customer-picker",
        name: "customerId",
        label: "Khách hàng cần liên kết",
        value: lanA,
        onChange() {},
        required: true,
      }),
    ),
  );
  assert.match(selectedHtml, /for="prod-customer-picker"/);
  assert.match(
    selectedHtml,
    /value="Nguyễn Thị Lan \(KH000125\) · 0988 123 456"/,
  );
  assert.match(selectedHtml, /value="uuid-lan-1"/);
  assert.match(selectedHtml, /\(KH000125\)/);
  assert.match(selectedHtml, /· 0988 123 456/);
  assert.doesNotMatch(selectedHtml, /@|accountUsername|Tài khoản chính/);

  const noPhoneHtml = render(
    React.createElement(
      ToastProvider,
      null,
      React.createElement(CustomerPicker, {
        id: "prod-customer-picker-nophone",
        label: "Khách hàng mới",
        value: lanB,
        onChange() {},
        disabled: true,
      }),
    ),
  );
  assert.match(noPhoneHtml, /value="Nguyễn Thị Lan \(KH000137\)"/);
  assert.doesNotMatch(noPhoneHtml, /selectedPhone/);
  assert.doesNotMatch(noPhoneHtml, /role="listbox"/);
  assert.match(noPhoneHtml, /disabled=""/);
});
