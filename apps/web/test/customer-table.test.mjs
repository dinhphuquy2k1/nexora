import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { loadComponent, React, render } from "./helpers/render-component.mjs";
const { CustomerTable } = loadComponent(
  new URL("../features/customers/CustomerTable.tsx", import.meta.url).pathname,
);
const row = {
  id: "one",
  code: "KH000001",
  name: "Khách thực của response",
  phone: "+84912345678",
  email: null,
  note: null,
  status: "ACTIVE",
  statusLabel: "Đang hoạt động",
  createdAt: "2026-10-26T00:00:00Z",
  updatedAt: "2026-10-26T00:00:00Z",
};
const props = {
  rows: [],
  loading: false,
  filtered: false,
  onEdit() {},
  onClear() {},
  onRetry() {},
};
const expectedColumns = [
  "selection",
  "customer",
  "contact",
  "packages",
  "addresses",
  "status",
  "actions",
];
const cellKeys = (html, tag) =>
  Array.from(
    html.matchAll(new RegExp(`<${tag}\\b[^>]*data-column="([^"]+)"`, "g")),
    (match) => match[1],
  );
const tableBody = (html) => html.match(/<tbody>(.*?)<\/tbody>/s)[1];

test("Customer table states share registry order and sticky cell geometry hooks", () => {
  const loading = render(
    React.createElement(CustomerTable, { ...props, loading: true }),
  );
  const loaded = render(
    React.createElement(CustomerTable, { ...props, rows: [row] }),
  );
  const empty = render(React.createElement(CustomerTable, props));

  for (const html of [loading, loaded, empty]) {
    assert.deepEqual(cellKeys(html, "col"), expectedColumns);
    assert.deepEqual(cellKeys(html, "th"), expectedColumns);
  }
  assert.deepEqual(cellKeys(tableBody(loaded), "td"), expectedColumns);
  const skeletonRows = [...tableBody(loading).matchAll(/<tr\b.*?<\/tr>/gs)].map(
    ([match]) => match,
  );
  assert.equal(skeletonRows.length, 5);
  for (const skeleton of skeletonRows)
    assert.deepEqual(cellKeys(skeleton, "td"), expectedColumns);
  assert.match(loading, /--_customer-selection-width:44px/);
  for (const [column, stickyClass] of [
    ["selection", "stickySelection"],
    ["customer", "stickyCustomer"],
  ]) {
    const headerCell = new RegExp(
      `<th\\b[^>]*data-column="${column}"[^>]*class="([^"]*)"`,
    );
    const bodyCell = new RegExp(
      `<td\\b[^>]*data-column="${column}"[^>]*class="([^"]*)"`,
    );
    const assertStickyCell = (html, cell) => {
      const classNames = html.match(cell)?.[1].split(/\s+/) ?? [];
      assert.ok(
        classNames.includes(stickyClass),
        `${column} cells require the ${stickyClass} class`,
      );
    };
    assertStickyCell(loading, headerCell);
    assertStickyCell(tableBody(loaded), bodyCell);
    for (const skeleton of skeletonRows) assertStickyCell(skeleton, bodyCell);
  }
  assert.doesNotMatch(
    tableBody(loading),
    /colspan|Không tìm thấy|Chưa có khách/i,
  );
  assert.match(loading, /aria-busy="true"/);
  assert.match(tableBody(empty), /colspan="7"/i);
});
test("same-query revalidation retains actual rows; failure exits skeleton with Retry", () => {
  const retained = render(
    React.createElement(CustomerTable, {
      ...props,
      rows: [row],
      loading: true,
    }),
  );
  assert.match(retained, /KH000001/);
  assert.doesNotMatch(retained, /data-skeleton/);
  const failed = render(
    React.createElement(CustomerTable, {
      ...props,
      error: { message: "Không thể tải" },
    }),
  );
  assert.doesNotMatch(failed, /data-skeleton/);
  assert.match(failed, /Thử tải lại/);
});

test("unapplied filter draft is explicit and never reported as successful empty", () => {
  const html = render(
    React.createElement(CustomerTable, { ...props, pendingFilter: true }),
  );
  assert.match(html, /Đang cập nhật tìm kiếm/);
  assert.doesNotMatch(html, /số điện thoại đã nhập|Chọn Áp dụng/);
  assert.doesNotMatch(
    html,
    /Chưa có khách hàng|Không tìm thấy khách hàng phù hợp/,
  );
  assert.equal(cellKeys(html, "col").length, 7);
});

test("long name/email retain their complete accessible DOM contents", () => {
  const name = "N".repeat(200),
    email = "a".repeat(64) + "@" + "b".repeat(185) + ".com";
  assert.equal(email.length, 254);
  const html = render(
    React.createElement(CustomerTable, {
      ...props,
      rows: [{ ...row, name, email }],
    }),
  );
  assert.ok(html.includes(name));
  assert.ok(html.includes(email));
  assert.match(html, /class="identityLink"/);
});

test("identity is a single native link and unavailable selection has native disabled semantics", () => {
  const html = render(
    React.createElement(CustomerTable, { ...props, rows: [row] }),
  );
  assert.match(html, /class="[^"]*tableRow[^"]*"/);
  const identity = html.match(
    /<a[^>]*href="\/customers\/one"[^>]*>(.*?)<\/a>/s,
  )?.[1];
  assert.match(identity ?? "", /Khách thực của response.*KH000001/s);
  assert.equal((html.match(/href="\/customers\/one"/g) ?? []).length, 1);

  for (const label of [
    "Chọn tất cả khách hàng trên trang này",
    "Chọn khách hàng KH000001",
    "Chia sẻ theo dõi KH000001",
  ]) {
    const control = html.match(
      new RegExp(`<(?:input|button)(?=[^>]*aria-label="${label}")[^>]*>`),
    )?.[0];
    assert.ok(control, label);
    assert.match(control, /\bdisabled(?:=""|(?=\s|>))/);
  }
  assert.match(html, /Số kiện hàng chưa khả dụng/);
  assert.match(html, /Số địa chỉ chưa khả dụng/);
  assert.match(html, /Chưa có email/);
  assert.match(html, /<button[^>]*aria-label="Sửa KH000001"/);
  assert.match(html, /<button[^>]*aria-label="Tạm ngừng hoạt động KH000001"/);
});
test("an accepted Customer page projects controlled UUID selection and enables row Share", () => {
  const selected = { ...row, id: "00000000-0000-4000-8000-000000000001" };
  const html = render(
    React.createElement(CustomerTable, {
      ...props,
      rows: [selected],
      selectionEnabled: true,
      selection: { [selected.id]: true },
      onSelectionChange() {},
      onShare() {},
    }),
  );
  assert.match(html, /data-selected="true"/);
  const share = html.match(
    /<button[^>]*aria-label="Chia sẻ theo dõi KH000001"[^>]*>/,
  )?.[0];
  assert.ok(share);
  assert.doesNotMatch(share, /(?:\s|^)disabled(?:=|\s|>)/);
});

test("Customer table gives keyboard users a named scroll region", () => {
  const html = render(
    React.createElement(CustomerTable, { ...props, rows: [row] }),
  );
  const region = html.match(
    /<div(?=[^>]*\brole="region")(?=[^>]*\baria-label="Bảng khách hàng có thể cuộn")[^>]*>/,
  )?.[0];
  assert.match(region ?? "", /\btabindex="0"/i);
});

test("Customer colors use semantic tokens", async () => {
  const css = await fs.readFile(
    new URL("../features/customers/customers.module.css", import.meta.url),
    "utf8",
  );
  const tokens = await fs.readFile(
    new URL("../styles/tokens.css", import.meta.url),
    "utf8",
  );
  for (const [selector, role] of [
    ["chipDotActive", "color-status-success-dot"],
    ["chipDotInactive", "color-status-pending-dot"],
  ]) {
    const body = css.match(
      new RegExp("\\." + selector + "\\s*\\{([^}]*)\\}"),
    )?.[1];
    assert.ok(body, selector);
    assert.match(body, new RegExp("var\\(--" + role + "\\)"), selector);
  }
  for (const [role, foundation] of [
    ["color-status-success-dot", "emerald-500"],
    ["color-status-pending-dot", "gray-400"],
    ["color-search-icon", "gray-400"],
  ]) {
    assert.match(
      tokens,
      new RegExp("--" + role + ":\\s*var\\(--" + foundation + "\\)"),
    );
  }
});

test("retained rows remain visible but Edit is disabled until their read is authoritative", () => {
  const fresh = render(
    React.createElement(CustomerTable, {
      ...props,
      rows: [row],
      editUnavailable: false,
    }),
  );
  const pending = render(
    React.createElement(CustomerTable, {
      ...props,
      rows: [row],
      loading: true,
      editUnavailable: true,
    }),
  );
  const failed = render(
    React.createElement(CustomerTable, {
      ...props,
      rows: [row],
      error: { message: "GET failed" },
      editUnavailable: true,
    }),
  );
  const editButton = /<button(?=[^>]*aria-label="Sửa KH000001")[^>]*>/;
  for (const html of [pending, failed]) {
    assert.match(html, /KH000001/);
    const button = html.match(editButton)?.[0];
    assert.ok(button, "Retained row keeps Edit");
    assert.match(button, /\bdisabled(?:=""|(?=\s|>))/);
  }
  const active = fresh.match(editButton)?.[0];
  assert.ok(active);
  assert.doesNotMatch(active, /\bdisabled(?:=""|(?=\s|>))/);
});

test("row badges render API labels while status alone controls tone and seven columns", () => {
  for (const [status, label, tone] of [
    ["ACTIVE", "API label: enabled", "Active"],
    ["INACTIVE", "API label: paused", "Inactive"],
    ["ACTIVE", "", "Active"],
    ["INACTIVE", "", "Inactive"],
  ]) {
    const html = render(
      React.createElement(CustomerTable, {
        ...props,
        rows: [{ ...row, status, statusLabel: label }],
      }),
    );
    const body = html.match(/<tbody>(.*?)<\/tbody>/s)[1];
    assert.equal((body.match(/<td[\s>]/g) ?? []).length, 7);
    assert.ok(body.includes(`<span>${label}</span>`));
    assert.match(
      body,
      new RegExp(`badge ${status === "ACTIVE" ? "good" : "bad"} statusChip`),
    );
    assert.match(body, new RegExp(`statusChip${tone}`));
    assert.match(body, new RegExp(`chipDot${tone}`));
    assert.doesNotMatch(body, /Đang hoạt động|Ngừng hoạt động/);
  }
});

test("Customer renders accepted server rows in the engine's order", () => {
  const first = { ...row, id: "00000000-0000-4000-8000-000000000001" };
  const second = {
    ...row,
    id: "00000000-0000-4000-8000-000000000002",
    code: "KH000002",
    name: "Tên trước",
  };
  const html = render(
    React.createElement(CustomerTable, { ...props, rows: [second, first] }),
  );
  const ids = Array.from(
    html.matchAll(/<tr[^>]+data-customer-id="([^"]+)"/g),
    (m) => m[1],
  );
  assert.deepEqual(ids, [second.id, first.id]);
  assert.deepEqual(cellKeys(tableBody(html), "td"), [
    ...expectedColumns,
    ...expectedColumns,
  ]);
});

test("Customer v9 model selects UUIDs and projects retained cross-page selection", () => {
  const { useCustomerTable } = loadComponent(
    new URL("../features/customers/customer-table-model.ts", import.meta.url),
  );
  const page = Array.from({ length: 25 }, (_, index) => ({
    ...row,
    id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
  })).reverse();
  const otherPage = [
    { ...row, id: "00000000-0000-4000-8000-000000000026" },
    page[4],
  ];
  const selection = { [page[4].id]: true, [otherPage[0].id]: true };
  function Probe({ accepted }) {
    const model = useCustomerTable(accepted, selection, () => {});
    assert.deepEqual(
      Array.from(model.columns, ({ key }) => key),
      expectedColumns,
    );
    assert.deepEqual(
      Array.from(model.rows, ({ id }) => id),
      accepted.map(({ id }) => id),
    );
    for (const [index, entry] of model.rows.entries()) {
      assert.equal(entry.original, accepted[index]);
      assert.equal(entry.getCanSelect(), entry.id !== row.id);
      assert.equal(entry.getIsSelected(), Boolean(selection[entry.id]));
      assert.equal(entry.getCanSelectSubRows(), false);
    }
    return null;
  }
  for (const accepted of [page, otherPage, [row], []])
    render(React.createElement(Probe, { accepted }));
});
