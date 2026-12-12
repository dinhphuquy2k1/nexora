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
  ["actions", "trackingCode", "customer", "carrier", "productName"].includes(
    c.id,
  ),
);

test("Retail exposes tracking, copy, and honest carrier data", () => {
  const html = render(
    React.createElement(RetailPackageTable, {
      paginated: [baseRow],
      visibleColumns: cols,
      onDetail() {},
      unavailable: false,
      assignmentDisabled: true,
      onAssignCustomer() {},
    }),
  );
  const trackingCell = html.match(
    /<td[^>]*data-column="trackingCode"[^>]*>([\s\S]*?)<\/td>/,
  )?.[1];
  assert.ok(
    trackingCell?.includes(
      `aria-label="Xem lộ trình: ${baseRow.trackingCode}"`,
    ),
  );
  assert.ok(
    trackingCell.includes(
      `aria-label="Sao chép mã vận đơn ${baseRow.trackingCode}"`,
    ),
  );
  assert.match(trackingCell, /title="Uniship">Uniship<\//);
  assert.doesNotMatch(html, /Tài khoản chính|Tài khoản chi nhánh/);
});

test("linked and unlinked Retail rows expose distinct customer actions", () => {
  const unlinked = { ...baseRow, customerId: null, customer: null };
  const html = render(
    React.createElement(RetailPackageTable, {
      paginated: [
        unlinked,
        linkedRow,
        { ...linkedRow, id: "pkg-inconsistent", customer: null },
      ],
      visibleColumns: cols,
      onDetail() {},
      unavailable: false,
      assignmentDisabled: true,
      onAssignCustomer() {},
    }),
  );
  const [unlinkedCell, linkedCell, inconsistentCell] = [
    ...html.matchAll(/<td[^>]*data-column="customer"[^>]*>([\s\S]*?)<\/td>/g),
  ].map((match) => match[1]);
  assert.match(
    unlinkedCell,
    /<span[^>]*aria-hidden="true"[^>]*data-retail-unlinked-dot[^>]*><\/span>Chưa liên kết<\//,
  );
  assert.doesNotMatch(linkedCell, /data-retail-unlinked-dot/);
  assert.match(inconsistentCell, /Chưa xác minh được khách hàng/);
  assert.doesNotMatch(inconsistentCell, /data-retail-unlinked-dot/);
  assert.match(
    unlinkedCell,
    /<button[^>]*\bdisabled\b[^>]*>[\s\S]*?Gắn khách hàng/,
  );
  assert.doesNotMatch(unlinkedCell, /href="\/customers\//);
  assert.ok(linkedCell.includes(`href="/customers/${linkedRow.customerId}"`));
  assert.ok(linkedCell.includes(linkedRow.customer.name));
  assert.ok(linkedCell.includes(linkedRow.customer.code));
  const buttons = linkedCell.match(/<button\b[^>]*>/g) ?? [];
  const assignment = buttons.find((button) =>
    button.includes("Thay đổi khách hàng liên kết"),
  );
  assert.match(assignment ?? "", /\bdisabled\b/);
  assert.ok(
    buttons.some((button) =>
      button.includes(
        `aria-label="Mở menu thao tác khách hàng ${linkedRow.customer.name}`,
      ),
    ),
  );
});

test("Retail projects controlled selection for identical tracking codes by UUID", () => {
  const second = {
    ...baseRow,
    id: "00000000-0000-4000-8000-000000000292",
    status: null,
    statusText: "Chưa xác định",
  };
  const html = render(
    React.createElement(RetailPackageTable, {
      paginated: [
        second,
        baseRow,
        {
          ...baseRow,
          id: "00000000-0000-4000-8000-000000000294",
          trackingCode: `${baseRow.trackingCode} (dòng 1)`,
        },
        {
          ...baseRow,
          id: "00000000-0000-4000-8000-000000000295",
          trackingCode: " ",
        },
      ],
      visibleColumns: [
        ...cols,
        RETAIL_PACKAGE_COLUMNS.find((c) => c.id === "status"),
      ],
      rowSelection: {
        [baseRow.id]: true,
        "00000000-0000-4000-8000-000000000293": true,
      },
      selectionEnabled: true,
      onRowSelectionChange() {},
      onDetail() {},
      unavailable: false,
      assignmentDisabled: true,
      onAssignCustomer() {},
    }),
  );
  assert.match(html, /aria-label="Chọn tất cả kiện trên trang này"/);
  const names = [...html.matchAll(/aria-label="(Chọn kiện [^"]+)"/g)].map(
    ([, name]) => name,
  );
  assert.ok(names.includes(`Chọn kiện ${baseRow.trackingCode} (dòng 1, 2)`));
  assert.ok(names.includes(`Chọn kiện ${baseRow.trackingCode} (dòng 2)`));
  assert.ok(names.includes("Chọn kiện (dòng 4)"));
  assert.equal(
    names.filter(
      (name) => name === `Chọn kiện ${baseRow.trackingCode} (dòng 1)`,
    ).length,
    2,
  );
  assert.match(
    html,
    /<tr[^>]*data-package-id="00000000-0000-4000-8000-000000000292"[^>]*data-selected="false"/,
  );
  assert.ok(
    html.includes(`data-package-id="${baseRow.id}" data-selected="true"`),
  );
  assert.match(
    html,
    /<button(?=[^>]*\bdisabled="")(?=[^>]*aria-label="Chia sẻ kiện)(?=[^>]*aria-describedby=)[^>]*>/,
  );
  assert.match(html, />Chia sẻ kiện hàng chưa khả dụng<\/span>/);
  assert.match(html, /statusUnknown[^"]*"[^>]*>[\s\S]*?Chưa xác định/);
  assert.match(html, /data-mobile-shipment[^>]*data-selected="true"/);
});
