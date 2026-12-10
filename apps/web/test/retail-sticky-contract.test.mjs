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
const actions = RETAIL_PACKAGE_COLUMNS.find((c) => c.id === "actions"),
  tracking = RETAIL_PACKAGE_COLUMNS.find((c) => c.id === "trackingCode");
const html = (props) =>
  render(React.createElement(RetailPackageTable, { ...base, ...props }));
test("Retail always pins the 40px system selection track next to Tracking", () => {
  assert.ok(actions);
  for (const visibleColumns of [[tracking, actions], [tracking]]) {
    const s = html({ visibleColumns });
    assert.ok(s.includes("--_retail-tracking-offset:40px"));
    assert.match(
      s,
      /<th[^>]*data-column="selection"[^>]*class="[^"]*stickySelection/,
    );
    assert.match(
      s,
      /<td[^>]*data-column="selection"[^>]*class="[^"]*stickySelection/,
    );
    assert.match(
      s,
      /<th[^>]*data-column="trackingCode"[^>]*class="[^"]*stickyTracking/,
    );
    assert.match(
      s,
      /<td[^>]*data-column="trackingCode"[^>]*class="[^"]*stickyTracking/,
    );
    assert.doesNotMatch(s, /data-column="actions"[^>]*sticky/);
  }
  assert.equal(tracking.required, true);
  assert.equal(RETAIL_PACKAGE_COLUMNS.length, 21);
  assert.ok(!RETAIL_PACKAGE_COLUMNS.some((c) => c.id === "selection"));
});
test("Retail five-row skeleton shares both sticky tracks and counts the system column", () => {
  const s = html({
    visibleColumns: [tracking, actions ?? tracking],
    loading: true,
    paginated: [],
    notice: React.createElement("p", null, "Notice"),
  });
  assert.equal((s.match(/data-skeleton="true"/g) ?? []).length, 5);
  assert.equal((s.match(/class="[^"]*stickySelection/g) ?? []).length, 6);
  assert.equal((s.match(/class="[^"]*stickyTracking/g) ?? []).length, 6);
  assert.match(s, /<tr data-read-notice="true"><td colSpan="3"><p>Notice/);
  assert.match(s, /data-placeholder="selection"/);
  assert.match(s, /data-placeholder="trackingCode"/);
  const empty = html({ visibleColumns: [tracking], paginated: [] });
  assert.equal((empty.match(/class="[^"]*stickySelection/g) ?? []).length, 1);
  assert.match(empty, /<td colSpan="2"/);
});
