import test from "node:test";
import assert from "node:assert/strict";
import { loadComponent, React, render } from "./helpers/render-component.mjs";
import { RETAIL_PACKAGE_COLUMNS } from "../features/retail-packages/columns.ts";
import { toRetailRow } from "../features/retail-packages/row.ts";
import { asSummary, FIXTURE_DETAILS } from "./fixtures/retail-packages.ts";
const { RetailPackageTable } = loadComponent(
  new URL(
    "../features/retail-packages/RetailPackageTable.tsx",
    import.meta.url,
  ),
);
const base = {
  paginated: [toRetailRow(asSummary(FIXTURE_DETAILS[0]), "integer")],
  onDetail: () => {},
  unavailable: false,
  assignmentDisabled: true,
  onAssignCustomer: () => {},
};
const index = RETAIL_PACKAGE_COLUMNS.find((c) => c.id === "index"),
  tracking = RETAIL_PACKAGE_COLUMNS.find((c) => c.id === "trackingCode");
const html = (props) =>
  render(React.createElement(RetailPackageTable, { ...base, ...props }));
test("Retail sticky header/body share configured index offset and preserve optional index", () => {
  for (const width of [index.width, 72]) {
    const s = html({ visibleColumns: [{ ...index, width }, tracking] });
    assert.ok(s.includes(`--_retail-tracking-offset:${width}px`));
    assert.match(
      s,
      /<th[^>]*data-column="index"[^>]*class="[^"]*stickyIndex[^"]*alignCenter/,
    );
    assert.match(
      s,
      /<td[^>]*data-column="index"[^>]*class="[^"]*indexCell[^"]*alignCenter[^"]*stickyIndex/,
    );
    assert.match(
      s,
      /<th[^>]*data-column="trackingCode"[^>]*class="[^"]*stickyTracking/,
    );
    assert.match(
      s,
      /<td[^>]*data-column="trackingCode"[^>]*class="[^"]*stickyTracking/,
    );
  }
  const hidden = html({ visibleColumns: [tracking] });
  assert.ok(hidden.includes("--_retail-tracking-offset:0px"));
  assert.doesNotMatch(hidden, /data-column="index"/);
  assert.equal(index.required, undefined);
  assert.equal(tracking.required, true);
});
test("Retail five-row skeleton shares both sticky classes; notices and empty colspans stay ordinary", () => {
  const s = html({
    visibleColumns: [index, tracking],
    loading: true,
    paginated: [],
    notice: React.createElement("p", null, "Notice"),
  });
  assert.equal((s.match(/data-skeleton="true"/g) ?? []).length, 5);
  assert.equal((s.match(/class="[^"]*stickyIndex/g) ?? []).length, 6);
  assert.equal((s.match(/class="[^"]*stickyTracking/g) ?? []).length, 6);
  assert.match(s, /<tr data-read-notice="true"><td colSpan="2"><p>Notice/);
  assert.match(s, /data-placeholder="index"/);
  assert.match(s, /data-placeholder="trackingCode"/);
  const empty = html({ visibleColumns: [index, tracking], paginated: [] });
  assert.equal((empty.match(/class="[^"]*stickyIndex/g) ?? []).length, 1);
});
