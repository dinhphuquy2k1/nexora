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
  buildCustomerDatasetKey,
  buildCustomerListQuery,
  createIdlePickerState,
  dedupeCustomersById,
  normalizeCustomerSearchQuery,
} from "../features/customers/useCustomerPickerRead.ts";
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
  const pickerCss = readFileSync(
    resolve(webRoot, "features/customers/CustomerPicker.module.css"),
    "utf8",
  );

  for (const content of [pickerTsx, hookTs, pickerCss]) {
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

test("State transitions enforce UUID dedupe, dataset identity, and no-progress / invalid pagination protection", () => {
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
    ...createIdlePickerState(1, 2, "lan"),
    active: true,
    status: { kind: "loading" },
  };
  assert.equal(buildCustomerDatasetKey(1, 2, "lan"), "customer-picker:1:2:lan");

  // Page 1 -> ready with has-more
  const ready1 = applyInitialPageResult(base, {
    customers: Array.from({ length: 20 }, (_, i) => makeCustomer(i + 1)),
    pagination: { page: 1, pageSize: 20, total: 45, totalPages: 3 },
  });
  assert.equal(ready1.status.kind, "ready");
  assert.equal(ready1.items.length, 20);
  assert.equal(ready1.nextPage, 2);
  assert.equal(ready1.appendKind, "idle");
  assert.equal(ready1.appendAttempt, 1);

  // Page 1 empty valid vs inconsistent total > 0
  const emptyValid = applyInitialPageResult(base, {
    customers: [],
    pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
  });
  assert.equal(emptyValid.status.kind, "empty");

  const inconsistentPage1 = applyInitialPageResult(base, {
    customers: [],
    pagination: { page: 1, pageSize: 20, total: 5, totalPages: 1 },
  });
  assert.equal(inconsistentPage1.status.kind, "error");

  // Page 2 normal append -> deduplicates overlapping UUID, increments nextPage + attempt
  const overlapPage2 = applyAppendPageResult(ready1, 2, {
    customers: [
      makeCustomer(20), // overlap with page 1
      ...Array.from({ length: 20 }, (_, i) => makeCustomer(i + 21)),
    ],
    pagination: { page: 2, pageSize: 20, total: 45, totalPages: 3 },
  });
  assert.equal(overlapPage2.items.length, 40);
  assert.equal(overlapPage2.nextPage, 3);
  assert.equal(overlapPage2.appendKind, "idle");
  assert.equal(overlapPage2.appendAttempt, 2);

  // No-progress (0 new items while totalPages still ahead) -> stops auto append safely
  const duplicateOnlyAppend = applyAppendPageResult(overlapPage2, 3, {
    customers: [makeCustomer(1), makeCustomer(2)],
    pagination: { page: 3, pageSize: 20, total: 60, totalPages: 4 },
  });
  assert.equal(duplicateOnlyAppend.appendKind, "load-more-error");
  assert.equal(duplicateOnlyAppend.items.length, 40);
  assert.equal(duplicateOnlyAppend.appendAttempt, 3);

  // Invalid page returned on append -> stops auto append safely
  const mismatchedPageAppend = applyAppendPageResult(overlapPage2, 3, {
    customers: [makeCustomer(41)],
    pagination: { page: 1, pageSize: 20, total: 45, totalPages: 3 },
  });
  assert.equal(mismatchedPageAppend.appendKind, "load-more-error");
  assert.equal(mismatchedPageAppend.nextPage, 3);
});

test("CustomerPicker SSR & formatters distinguish duplicate names, omit empty phone dot, and honor SearchableCombobox contract", () => {
  const componentCache = new Map();
  const { ToastProvider } = loadComponent(
    new URL("../../../packages/ui/src/index.tsx", import.meta.url),
    componentCache,
  );
  const { CustomerPicker, formatCustomerAccessibleLabel, getCustomerInitials } =
    loadComponent(
      new URL("../features/customers/CustomerPicker.tsx", import.meta.url),
      componentCache,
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
        initialOpen: true,
      }),
    ),
  );
  assert.match(noPhoneHtml, /value="Nguyễn Thị Lan \(KH000137\)"/);
  assert.doesNotMatch(noPhoneHtml, /selectedPhone/);
  assert.doesNotMatch(noPhoneHtml, /role="listbox"/);
  assert.match(noPhoneHtml, /disabled=""/);
});
