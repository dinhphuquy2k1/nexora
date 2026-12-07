import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { once } from "node:events";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CustomerInputLimits, CustomerStatus } from "@nexora/shared";
import { createNexoraClient } from "../../../packages/sdk/src/index.ts";
import { createCustomerApi } from "../features/customers/api.ts";
import {
  CUSTOMER_PICKER_DEBOUNCE_MS,
  CUSTOMER_PICKER_PAGE_SIZE,
  DATASET_CHANGED_ERROR_MESSAGE,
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
  isCustomerQueryTooLong,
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
  assert.match(
    hookTs,
    /\bhasInvalidLoadMoreRecovery\b/,
    "useCustomerPickerRead must degrade invalid load-more recovery safely via hasInvalidLoadMoreRecovery",
  );
  assert.doesNotMatch(
    hookTs,
    /onRetry:\s*\(\)\s*=>\s*\{\s*\}/,
    "useCustomerPickerRead must never project a no-op onRetry fallback",
  );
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

  // PG01 Initial valid paginated page & PG02 valid empty & PG03 initial final complete
  const ready1 = applyInitialPageResult(base, {
    customers: Array.from({ length: 20 }, (_, i) => makeCustomer(i + 1)),
    pagination: { page: 1, pageSize: 20, total: 45, totalPages: 3 },
  });
  assert.equal(ready1.status.kind, "ready");
  assert.equal(ready1.items.length, 20);
  assert.equal(ready1.nextPage, 2);
  assert.equal(ready1.appendKind, "idle");
  assert.equal(ready1.appendRecovery, null);
  assert.equal(ready1.appendAttempt, 1);

  const emptyValid = applyInitialPageResult(base, {
    customers: [],
    pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
  });
  assert.equal(emptyValid.status.kind, "empty");
  assert.equal(emptyValid.appendKind, "complete");
  assert.equal(emptyValid.nextPage, null);
  assert.equal(emptyValid.appendRecovery, null);

  const initialSingleComplete = applyInitialPageResult(base, {
    customers: Array.from({ length: 12 }, (_, i) => makeCustomer(i + 1)),
    pagination: { page: 1, pageSize: 20, total: 12, totalPages: 1 },
  });
  assert.equal(initialSingleComplete.status.kind, "ready");
  assert.equal(initialSingleComplete.items.length, 12);
  assert.equal(initialSingleComplete.appendKind, "complete");
  assert.equal(initialSingleComplete.nextPage, null);
  assert.equal(initialSingleComplete.appendRecovery, null);

  // PG04 Initial rejections (including initial terminal incomplete total=20/totalPages=1 with only 3 unique items)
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
      "PG04 initial final page missing unique records (3 < 20 on totalPages=1)",
      {
        customers: [makeCustomer(1), makeCustomer(2), makeCustomer(3)],
        pagination: { page: 1, pageSize: 20, total: 20, totalPages: 1 },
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
    assert.equal(
      res.appendRecovery,
      null,
      `No appendRecovery on initial error for ${label}`,
    );
  }

  // Page 2 clean 20 + 20 append & PG05 complete at 45/45
  const cleanPage2 = applyAppendPageResult(ready1, 2, {
    customers: Array.from({ length: 20 }, (_, i) => makeCustomer(i + 21)),
    pagination: { page: 2, pageSize: 20, total: 45, totalPages: 3 },
  });
  assert.equal(cleanPage2.items.length, 40);
  assert.equal(cleanPage2.nextPage, 3);
  assert.equal(cleanPage2.appendKind, "idle");
  assert.equal(cleanPage2.appendRecovery, null);

  const cleanComplete = applyAppendPageResult(cleanPage2, 3, {
    customers: Array.from({ length: 5 }, (_, i) => makeCustomer(i + 41)),
    pagination: { page: 3, pageSize: 20, total: 45, totalPages: 3 },
  });
  assert.equal(cleanComplete.items.length, 45);
  assert.equal(cleanComplete.total, 45);
  assert.equal(cleanComplete.appendKind, "complete");
  assert.equal(cleanComplete.nextPage, null);
  assert.equal(cleanComplete.appendRecovery, null);

  // Page 2 with overlap dedupe (20 + 19 new = 39) -> PG06 last page incomplete (39 + 5 = 44 < 45) requires refresh-dataset!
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
  assert.equal(overlapPage2.appendRecovery, null);

  // V7-F01 / V7-F02 / FIX-03 Validate-Before-Commit Matrix (PG06-PG12, PG15)
  for (const [label, expectedRecovery, rejectedAppend] of [
    [
      "PG11 wrong returned page with incoming new customer IDs",
      "retry-page",
      {
        customers: [makeCustomer(901), makeCustomer(902)],
        pagination: { page: 5, pageSize: 20, total: 120, totalPages: 6 },
      },
    ],
    [
      "PG12 invalid totalPages with incoming new customers",
      "retry-page",
      {
        customers: [makeCustomer(903)],
        pagination: { page: 3, pageSize: 20, total: 45, totalPages: 1 },
      },
    ],
    [
      "PG12 pageSize mismatch on append",
      "retry-page",
      {
        customers: [makeCustomer(904)],
        pagination: { page: 3, pageSize: 10, total: 45, totalPages: 5 },
      },
    ],
    [
      "PG12 raw records exceed pageSize on append",
      "retry-page",
      {
        customers: Array.from({ length: 21 }, (_, i) => makeCustomer(i + 500)),
        pagination: { page: 3, pageSize: 20, total: 80, totalPages: 4 },
      },
    ],
    [
      "PG06 last page incomplete after overlap (39 + 5 = 44 < 45)",
      "refresh-dataset",
      {
        customers: Array.from({ length: 5 }, (_, i) => makeCustomer(i + 41)),
        pagination: { page: 3, pageSize: 20, total: 45, totalPages: 3 },
      },
    ],
    [
      "PG07 total shrinks below accepted unique count (40 loaded, total=35)",
      "refresh-dataset",
      {
        customers: [],
        pagination: { page: 3, pageSize: 20, total: 35, totalPages: 2 },
      },
    ],
    [
      "PG07 total shrinks slightly below candidate count with incoming rows",
      "refresh-dataset",
      {
        customers: Array.from({ length: 5 }, (_, i) => makeCustomer(i + 400)),
        pagination: { page: 3, pageSize: 20, total: 42, totalPages: 3 },
      },
    ],
    [
      "PG08 expected page exceeds totalPages (page=3 > totalPages=2)",
      "refresh-dataset",
      {
        customers: [makeCustomer(905)],
        pagination: { page: 3, pageSize: 20, total: 40, totalPages: 2 },
      },
    ],
    [
      "PG09 duplicate-only append page",
      "refresh-dataset",
      {
        customers: [makeCustomer(1), makeCustomer(2)],
        pagination: { page: 3, pageSize: 20, total: 60, totalPages: 3 },
      },
    ],
    [
      "PG10 empty append page with metadata still ahead",
      "refresh-dataset",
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
    assert.equal(
      out.appendRecovery,
      expectedRecovery,
      `Expected recovery=${expectedRecovery} for ${label}`,
    );
    if (expectedRecovery === "refresh-dataset") {
      assert.equal(out.appendErrorMessage, DATASET_CHANGED_ERROR_MESSAGE);
    }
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
    assert.equal(out.appendAttempt, overlapPage2.appendAttempt + 1);
  }

  // PG13 Legitimate concurrent count increase & PG14 valid last page decrease + PG16 clears appendRecovery
  const grownCountAppend = applyAppendPageResult(
    {
      ...ready1,
      appendKind: "load-more-error",
      appendRecovery: "retry-page",
      appendErrorMessage: "Temporary",
    },
    2,
    {
      customers: Array.from({ length: 20 }, (_, i) => makeCustomer(i + 21)),
      pagination: { page: 2, pageSize: 20, total: 47, totalPages: 3 },
    },
  );
  assert.equal(grownCountAppend.appendKind, "idle");
  assert.equal(grownCountAppend.appendRecovery, null);
  assert.equal(grownCountAppend.total, 47);
  assert.equal(grownCountAppend.nextPage, 3);

  const shrunkLastPage = applyAppendPageResult(grownCountAppend, 3, {
    customers: [makeCustomer(41)],
    pagination: { page: 3, pageSize: 20, total: 41, totalPages: 3 },
  });
  assert.equal(shrunkLastPage.appendKind, "complete");
  assert.equal(shrunkLastPage.appendRecovery, null);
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
    recovery: null,
    intentKey: buildAppendIntentKey(10, 2, 1, "load-more", null),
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

  // V7-F03: Oversized query rejected even if retry intent were constructed
  const maxQ = "a".repeat(CustomerInputLimits.QUERY_TEXT);
  const tooLongQ = "a".repeat(CustomerInputLimits.QUERY_TEXT + 1);
  assert.equal(isCustomerQueryTooLong(maxQ), false);
  assert.equal(isCustomerQueryTooLong(tooLongQ), true);
  coord.datasetQuery = tooLongQ;
  coord.datasetKey = buildCustomerDatasetKey(1, 12, tooLongQ);
  assert.equal(
    canAcceptInitialRetryIntent(
      coord,
      {
        ...readyState,
        generation: 12,
        requestId: 4,
        datasetQuery: tooLongQ,
        status: { kind: "error", message: "Quá dài" },
      },
      true,
      {
        sessionId: 1,
        generation: 12,
        datasetKey: coord.datasetKey,
        datasetQuery: tooLongQ,
        requestId: 4,
        intentKey: buildInitialRetryIntentKey(12, 4),
      },
    ),
    false,
  );

  // V7-F01: Mismatched or missing recovery discriminator rejected synchronously
  coord.datasetQuery = "Lan";
  coord.datasetKey = buildCustomerDatasetKey(1, 12, "Lan");
  const refreshRetryState = {
    ...readyState,
    generation: 12,
    appendKind: "load-more-error",
    appendRecovery: "refresh-dataset",
    appendErrorMessage: DATASET_CHANGED_ERROR_MESSAGE,
  };
  assert.equal(
    canAcceptAppendIntent(coord, refreshRetryState, true, {
      sessionId: 1,
      generation: 12,
      datasetKey: coord.datasetKey,
      datasetQuery: "Lan",
      expectedPage: 2,
      attempt: 1,
      mode: "retry",
      recovery: "retry-page",
      intentKey: buildAppendIntentKey(12, 2, 1, "retry", "retry-page"),
    }),
    false,
  );
  assert.equal(
    canAcceptAppendIntent(coord, refreshRetryState, true, {
      sessionId: 1,
      generation: 12,
      datasetKey: coord.datasetKey,
      datasetQuery: "Lan",
      expectedPage: 2,
      attempt: 1,
      mode: "retry",
      recovery: "refresh-dataset",
      intentKey: buildAppendIntentKey(12, 2, 1, "retry", "refresh-dataset"),
    }),
    true,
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
