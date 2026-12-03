import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadComponent, React, render } from "./helpers/render-component.mjs";
import { RETAIL_PACKAGE_COLUMNS } from "../features/retail-packages/columns.ts";
import { toRetailRow } from "../features/retail-packages/row.ts";
import { asSummary, FIXTURE_DETAILS } from "./fixtures/retail-packages.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const retailCss = readFileSync(
  resolve(root, "features/retail-packages/retail-packages.module.css"),
  "utf8",
);
const customerCellCss = readFileSync(
  resolve(root, "features/retail-packages/CustomerCell.module.css"),
  "utf8",
);
const listTableCss = readFileSync(
  resolve(root, "components/list/ListTable.module.css"),
  "utf8",
);

const { RetailPackageTable } = loadComponent(
  new URL(
    "../features/retail-packages/RetailPackageTable.tsx",
    import.meta.url,
  ),
);

const baseRow = toRetailRow(asSummary(FIXTURE_DETAILS[0]), "integer");
const linkedRow = {
  ...baseRow,
  id: "pkg-linked-test",
  customerId: "11111111-1111-4111-8111-111111111111",
  customer: {
    id: "11111111-1111-4111-8111-111111111111",
    code: "KH000125",
    name: "Nguyễn Thị Lan",
    status: "ACTIVE",
  },
};

const cols = RETAIL_PACKAGE_COLUMNS.filter((c) =>
  ["index", "trackingCode", "customer", "carrier", "productName"].includes(
    c.id,
  ),
);

test("F01: Retail table defines feature-local vertical column borders without altering ListTable", () => {
  assert.doesNotMatch(listTableCss, /border-right\s*:|border-inline-end\s*:/);
  assert.match(
    retailCss,
    /\.table\s+\.tableHead\s+th\s*\{[^}]*border-right\s*:\s*1px\s+solid\s+color-mix\(in\s+srgb,\s*var\(--color-white\)\s+10%,\s*transparent\)/s,
  );
  assert.match(
    retailCss,
    /\.table\s+\.tableHead\s+th\.stickyTracking\s*\{[^}]*border-right\s*:\s*1px\s+solid\s+color-mix\(in\s+srgb,\s*var\(--color-white\)\s+15%,\s*transparent\)/s,
  );
  assert.match(
    retailCss,
    /\.table\s+\.tableRow\s+td\s*\{[^}]*border-right\s*:\s*1px\s+solid\s+var\(--color-border\)/s,
  );
});

test("F02-F05: Tracking cell uses left-aligned inline native button, dotted underline, compact copy button, and honest carrier label", () => {
  const html = render(
    React.createElement(RetailPackageTable, {
      paginated: [baseRow],
      visibleColumns: cols,
      onDetail: () => {},
      unavailable: false,
    }),
  );
  // Tracking button must not use shared 36px data-size="default" Control Button
  const trackingCellMatch = html.match(
    /<td[^>]*data-column="trackingCode"[^>]*>([\s\S]*?)<\/td>/,
  );
  assert.ok(trackingCellMatch, "trackingCode cell rendered");
  const trackingCellHtml = trackingCellMatch[1];
  assert.doesNotMatch(
    trackingCellHtml,
    /data-size=/,
    "tracking & copy actions must use compact dense-table buttons, not 36px shared Button",
  );
  assert.doesNotMatch(
    trackingCellHtml,
    /Tài khoản chính|Tài khoản chi nhánh/,
    "must not hardcode fake carrier account name",
  );
  assert.match(
    retailCss,
    /\.trackingCode\s*\{[^}]*text-decoration-line\s*:\s*underline|text-decoration\s*:\s*underline/s,
  );
  assert.match(
    retailCss,
    /\.trackingCode\s*\{[^}]*text-decoration-style\s*:\s*dotted/s,
  );
  assert.match(
    retailCss,
    /\.trackingCode\s*\{[^}]*color\s*:\s*var\(--amber-700\)/s,
  );
  assert.match(retailCss, /\.trackingAction\s*\{[^}]*padding\s*:\s*0/s);
  assert.match(retailCss, /\.copyAction\s*\{[^}]*width\s*:\s*20px/s);
});

test("F06-F09: CustomerCell and index Eye use compact dense-table native controls and ~52px skeleton height", () => {
  const html = render(
    React.createElement(RetailPackageTable, {
      paginated: [baseRow, linkedRow],
      visibleColumns: cols,
      onDetail: () => {},
      unavailable: false,
    }),
  );
  const customerCells = [
    ...html.matchAll(/<td[^>]*data-column="customer"[^>]*>([\s\S]*?)<\/td>/g),
  ].map((m) => m[1]);
  assert.equal(customerCells.length, 2);
  for (const cellHtml of customerCells) {
    assert.doesNotMatch(
      cellHtml,
      /data-size=/,
      "CustomerCell dense-table triggers must not use 36px shared Button",
    );
  }
  assert.match(customerCellCss, /\.assignButton\s*\{[^}]*padding\s*:\s*0/s);
  assert.match(
    customerCellCss,
    /\.iconAction\s*\{[^}]*width\s*:\s*24px[^}]*height\s*:\s*24px/s,
  );
  assert.match(retailCss, /\.skeletonRow\s*\{[^}]*height\s*:\s*52px/s);
});
