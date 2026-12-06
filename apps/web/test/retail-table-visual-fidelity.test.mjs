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
    /\.table\s+\.tableHead\s+th\s*\{[^}]*border-right\s*:\s*1px\s+solid\s+var\(--color-border-on-dark-subtle\)/s,
  );
  assert.match(
    retailCss,
    /\.table\s+\.tableHead\s+th\.stickyTracking\s*\{[^}]*border-right\s*:\s*1px\s+solid\s+var\(--color-border-on-dark\)/s,
  );
  assert.match(
    retailCss,
    /\.table\s+\.tableRow\s+td\s*\{[^}]*border-right\s*:\s*1px\s+solid\s+var\(--color-border\)/s,
  );
});

test("F02-F05: Tracking cell uses shared inline Button, dotted underline, compact copy button, and honest carrier label", () => {
  const html = render(
    React.createElement(RetailPackageTable, {
      paginated: [baseRow],
      visibleColumns: cols,
      onDetail: () => {},
      unavailable: false,
      assignmentDisabled: true,
      onAssignCustomer: () => {},
    }),
  );
  // Dense presentations do not participate in the standard size mapping.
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
    trackingCellHtml,
    /data-presentation="inline" data-tone="accent-strong"/,
  );
  assert.match(
    trackingCellHtml,
    /data-presentation="compact" data-tone="subtle" data-compact-size="small"/,
  );
  assert.match(retailCss, /\.trackingAction\s*\{[^}]*flex\s*:\s*0 1 auto/s);
  assert.doesNotMatch(
    retailCss,
    /max-width:\s*calc\(100% - 26px\)|\.(indexAction|copyAction)\b/,
  );
});

test("F06-F09: CustomerCell and Eye use the shared dense Button and ~52px skeleton height", () => {
  const html = render(
    React.createElement(RetailPackageTable, {
      paginated: [baseRow, linkedRow],
      visibleColumns: cols,
      onDetail: () => {},
      unavailable: false,
      assignmentDisabled: true,
      onAssignCustomer: () => {},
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
  assert.match(customerCells[0], /disabled[^>]*data-presentation="inline"/);
  assert.equal(
    [
      ...customerCells[1].matchAll(
        /data-presentation="compact"[^>]*data-compact-size="default"/g,
      ),
    ].length,
    2,
  );
  assert.match(
    html,
    /data-presentation="compact" data-tone="muted" data-compact-size="default"/,
  );
  assert.equal(
    [
      ...html.matchAll(
        /data-presentation="compact"[^>]*data-compact-size="touch"/g,
      ),
    ].length,
    2,
  );
  assert.match(
    customerCells[1],
    /href="\/customers\/11111111-1111-4111-8111-111111111111"/,
  );
  assert.doesNotMatch(
    customerCellCss,
    /\.(assignButton|iconAction|mobileActions)\b/,
  );
  assert.match(retailCss, /\.skeletonRow\s*\{[^}]*height\s*:\s*52px/s);
});
