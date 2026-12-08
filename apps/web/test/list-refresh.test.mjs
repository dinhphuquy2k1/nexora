import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { React, render, loadComponent } from "./helpers/render-component.mjs";
import { FIXTURE_DETAILS, asSummary } from "./fixtures/retail-packages.ts";
import { toRetailRow } from "../features/retail-packages/row.ts";
const { CustomerTable } = loadComponent(
  new URL("../features/customers/CustomerTable.tsx", import.meta.url),
);
const { RetailPackageTable } = loadComponent(
  new URL(
    "../features/retail-packages/RetailPackageTable.tsx",
    import.meta.url,
  ),
);
const customer = {
  id: "one",
  code: "KHMANUAL",
  name: "Synthetic manual",
  phone: "+84900000001",
  email: null,
  note: null,
  status: "ACTIVE",
  statusLabel: "Đang hoạt động",
  createdAt: "2026-11-20T00:00:00Z",
  updatedAt: "2026-11-20T00:00:00Z",
};
for (const hasRows of [false, true])
  for (const loading of [false, true]) {
    test(`manual intent hides Customer rows/empty before and during loading: rows=${hasRows},loading=${loading}`, () => {
      const html = render(
        React.createElement(CustomerTable, {
          rows: hasRows ? [customer] : [],
          loading,
          manualRefreshing: true,
          filtered: false,
          onEdit() {},
          onClear() {},
          onRetry() {},
        }),
      );
      assert.equal((html.match(/data-skeleton="true"/g) ?? []).length, 5);
      assert.doesNotMatch(html, /KHMANUAL|Chưa có khách hàng/);
      assert.match(html, /aria-busy="true"/);
    });
    test(`manual intent hides Retail rows/cards/empty: rows=${hasRows},loading=${loading}`, () => {
      const html = render(
        React.createElement(RetailPackageTable, {
          paginated: hasRows
            ? [toRetailRow(asSummary(FIXTURE_DETAILS[0]))]
            : [],
          visibleColumns: [{ id: "trackingCode", label: "Mã", width: 150 }],
          loading,
          manualRefreshing: true,
          unavailable: false,
          onDetail() {},
          assignmentDisabled: true,
          onAssignCustomer() {},
        }),
      );
      assert.equal((html.match(/data-skeleton="true"/g) ?? []).length, 5);
      assert.equal((html.match(/data-skeleton-card="true"/g) ?? []).length, 5);
      assert.doesNotMatch(html, /data-package-id=|data-empty-state/);
      assert.match(html, /aria-busy="true"/);
    });
  }
test("protected Customer route removes whole-feature text fallback and receives exact initial URL", () => {
  const s = readFileSync(
    new URL("../app/(workspace)/customers/page.tsx", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(s, /Đang tải bộ lọc|<Suspense/);
  assert.match(s, /params\.append\(key, item\)/);
  assert.match(s, /initialSearch=/);
  assert.match(s, /const session = await getWorkspaceSessionOrRedirect\(\)/);
  assert.match(s, /session\.status === "unavailable"/);
  assert.match(s, /ownerId=\{session\.user\.id\}/);
});

test("neutral skeleton matrix preserves background retention and handles pre-loading manual intent", async () => {
  const { shouldShowListSkeleton } = await import(
    "../components/list/list-loading.ts"
  );
  for (const loading of [false, true])
    for (const manualRefreshing of [false, true])
      for (const hasRows of [false, true])
        assert.equal(
          shouldShowListSkeleton({ loading, manualRefreshing, hasRows }),
          manualRefreshing || (loading && !hasRows),
        );
});
test("RefreshButton uses canonical secondary control, stable label, busy/disabled and icon-only motion", () => {
  const { RefreshButton } = loadComponent(
    new URL("../components/list/RefreshButton.tsx", import.meta.url),
  );
  for (const refreshing of [false, true]) {
    const html = render(
      React.createElement(RefreshButton, {
        refreshing,
        ariaLabel: "Làm mới dữ liệu",
        onClick() {},
      }),
    );
    assert.match(html, /data-variant="secondary"/);
    assert.match(html, /aria-label="Làm mới dữ liệu"/);
    assert.match(html, />Làm mới</);
    assert.equal(html.includes('disabled=""'), refreshing);
    assert.match(html, new RegExp(`aria-busy="${refreshing}"`));
    if (refreshing) assert.match(html, /<svg[^>]*class="[^"]*refreshing/);
    assert.doesNotMatch(html, /<button[^>]*class="[^"]*refreshing/);
  }
  const css = readFileSync(
    new URL("../components/list/RefreshButton.module.css", import.meta.url),
    "utf8",
  );
  assert.match(css, /1s linear infinite/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /animation: none/);
});
