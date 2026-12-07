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
test("nine-column skeleton and real rows share persistent colgroup/header geometry", () => {
  const html = render(
    React.createElement(CustomerTable, { ...props, loading: true }),
  );
  assert.equal((html.match(/<col(?=[\s/>])/g) || []).length, 9);
  assert.equal((html.match(/<th /g) || []).length, 9);
  const body = html.match(/<tbody>(.*?)<\/tbody>/s)[1];
  assert.equal((body.match(/<tr /g) || []).length, 5);
  assert.equal((body.match(/<td/g) || []).length, 45);
  assert.doesNotMatch(body, /colSpan|colspan|Không tìm thấy|Chưa có khách/);
  assert.match(html, /aria-busy="true"/);
  const real = render(
    React.createElement(CustomerTable, { ...props, rows: [row] }),
  );
  assert.equal(
    html.match(/<colgroup>.*?<\/colgroup>/s)[0],
    real.match(/<colgroup>.*?<\/colgroup>/s)[0],
  );
  assert.match(real, /KH000001/);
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
  assert.equal((html.match(/<col(?=[\s/>])/g) || []).length, 9);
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
  assert.match(html, /aria-label="Xem KH000001"/);
});

test("Finding 10: table row retains native link semantics, accessible detail links and noninteractive click navigation", () => {
  const html = render(
    React.createElement(CustomerTable, {
      ...props,
      rows: [row],
    }),
  );
  // Row has tableRow class
  assert.match(html, /class="[^"]*tableRow[^"]*"/);
  // Native Eye link exists with href pointing to /customers/one
  assert.match(
    html,
    /<a[^>]*aria-label="Xem KH000001"[^>]*href="\/customers\/one"/,
  );
  // Native code link exists with href pointing to /customers/one
  assert.match(html, /<a[^>]*href="\/customers\/one"[^>]*>KH000001<\/a>/);
  // Action buttons (Edit, Power) are separate buttons inside actionCell
  assert.match(html, /<button[^>]*aria-label="Sửa KH000001"/);
  assert.match(html, /<button[^>]*aria-label="Tạm ngừng hoạt động KH000001"/);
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

test("row badges render API labels while status alone controls tone and nine columns", () => {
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
    assert.equal((body.match(/<td[\s>]/g) ?? []).length, 9);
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
