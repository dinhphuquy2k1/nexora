import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { loadComponent, React, render } from "./helpers/render-component.mjs";
import { FIXTURE_DETAILS, asSummary } from "./fixtures/retail-packages.ts";
function loaded(name, state) {
  const cache = new Map([
    [
      fileURLToPath(
        new URL(
          "../features/retail-packages/useShipmentRead.ts",
          import.meta.url,
        ),
      ),
      {
        exports: {
          useShipmentList: () => ({
            stats: state.data?.stats,
            badgeStats: state.data?.stats,
            ...state,
          }),
          useShipmentDetail: () => state,
        },
      },
    ],
  ]);
  const mod = loadComponent(
    new URL("../features/retail-packages/" + name + ".tsx", import.meta.url),
    cache,
  );
  if (name !== "RetailPackageListPage") return mod;
  const { ToastProvider } = loadComponent(
    new URL("../../../packages/ui/src/index.tsx", import.meta.url),
    cache,
  );
  return {
    ...mod,
    RetailPackageListPage: (props) =>
      React.createElement(
        ToastProvider,
        null,
        React.createElement(mod.RetailPackageListPage, props),
      ),
  };
}
const data = {
  shipments: FIXTURE_DETAILS.slice(0, 2).map((d, i) => ({
    ...asSummary(d),
    ...(i === 0 ? { logisticsStage: "UNKNOWN" } : {}),
  })),
  pagination: { page: 1, pageSize: 10, total: 30, totalPages: 3 },
  stats: {
    total: 30,
    byStage: {
      TO_ORIGIN_WAREHOUSE: 5,
      AT_ORIGIN_WAREHOUSE: 5,
      TO_DEST_WAREHOUSE: 5,
      AT_DEST_WAREHOUSE: 5,
      DELIVERED: 5,
      UNKNOWN: 5,
    },
    claims: null,
  },
  claimFilterAvailable: false,
};
test("Retail page uses authoritative rows/counts and only allowed disabled/UNKNOWN changes", () => {
  const { RetailPackageListPage } = loaded("RetailPackageListPage", {
    data,
    status: "ready",
    loading: false,
    refresh() {},
  });
  const html = render(
    React.createElement(RetailPackageListPage, {
      api: {},
      initialSearch: "?page=1&pageSize=10",
    }),
  );
  assert.match(html, /30 kiện lẻ/);
  assert.match(html, /5 kiện có trạng thái chưa xác định từ hãng/);
  assert.match(html, /Nhiều dòng/);
  const actions =
    html.match(/<button[^>]*data-retail-bulk-action[^>]*>/g) ?? [];
  assert.equal(actions.length, 2);
  assert.match(actions[0], /data-retail-bulk-action="share"/);
  assert.match(actions[1], /data-retail-bulk-action="customer"/);
  for (const action of actions) {
    assert.match(action, /type="button"/);
    assert.match(action, /disabled=""/);
    const descriptionId = action.match(/aria-describedby="([^"]+)"/)?.[1];
    assert.ok(descriptionId);
    assert.ok(html.includes(`id="${descriptionId}"`));
  }
  assert.match(html, />Chia sẻ kiện hàng<\//);
  assert.match(html, />Cập nhật khách hàng hàng loạt<\//);
  assert.doesNotMatch(html, /Tạo kiện lẻ mới/);
  assert.match(html, /Chưa xác định/);
  assert.doesNotMatch(html, /Tài khoản chính|Shipment API chưa khả dụng/);
  assert.equal((html.match(/<col /g) || []).length, 21);
  assert.match(
    html.match(/<button[^>]*id="retail-tab-disputed"[^>]*>/)[0],
    /title="Chưa hỗ trợ"/,
  );
});
test("Retail loading/error/empty states remain inside the existing table layout", () => {
  for (const [state, text] of [
    [{ status: "loading", loading: true }, "Đang tải"],
    [
      {
        status: "error",
        loading: false,
        error: { message: "Không thể tải dữ liệu kiện hàng." },
      },
      "Thử lại",
    ],
    [
      {
        status: "ready",
        loading: false,
        data: {
          ...data,
          shipments: [],
          pagination: { ...data.pagination, total: 0, totalPages: 0 },
          stats: {
            ...data.stats,
            total: 0,
            byStage: Object.fromEntries(
              Object.keys(data.stats.byStage).map((key) => [key, 0]),
            ),
          },
        },
      },
      "Chưa có kiện hàng",
    ],
  ]) {
    const { RetailPackageListPage } = loaded("RetailPackageListPage", {
      ...state,
      refresh() {},
    });
    const html = render(
      React.createElement(RetailPackageListPage, { api: {} }),
    );
    assert.ok(html.includes(text), text);
    assert.equal((html.match(/<col /g) || []).length, 21);
  }
});
test("Retail drawer reads exact item price, fee lines and observed history without fictitious steps", () => {
  const { PackageDetailDrawer } = loaded("PackageDetailDrawer", {
    status: "ready",
    loading: false,
    data: {
      shipment: FIXTURE_DETAILS[0],
      history: {
        history: [
          {
            id: "h",
            toStage: "UNKNOWN",
            observedAt: "2026-11-14T00:00:00Z",
            providerChangedAt: "2026-11-13T23:59:00Z",
          },
        ],
      },
    },
    refresh() {},
  });
  const html = render(
    React.createElement(PackageDetailDrawer, {
      id: FIXTURE_DETAILS[0].id,
      api: {},
      onClose() {},
    }),
  );
  assert.match(html, /¥1,234,567,890,123,456.78/);
  assert.match(html, /Hãng ghi nhận:/);
  assert.match(html, /Tổng cước hãng báo cáo/);
  assert.doesNotMatch(html, /Cước phí dự kiến/);
  assert.match(html, /Nhập kho gửi/);
  assert.match(html, /Sản phẩm bổ sung/);
  assert.doesNotMatch(html, /Dự kiến 1[345]\/10|Người bán phát hàng/);
});
test("Retail drawer never renders '— kg' when weight is null", () => {
  const { PackageDetailDrawer } = loaded("PackageDetailDrawer", {
    status: "ready",
    loading: false,
    data: {
      shipment: FIXTURE_DETAILS[1],
      history: { history: [] },
    },
    refresh() {},
  });
  const html = render(
    React.createElement(PackageDetailDrawer, {
      id: FIXTURE_DETAILS[1].id,
      api: {},
      onClose() {},
    }),
  );
  assert.doesNotMatch(html, /—\s*kg/);
});
test("Retail list mobile card never renders '— kg' when weight is null", () => {
  const { RetailPackageListPage } = loaded("RetailPackageListPage", {
    data,
    status: "ready",
    loading: false,
    refresh() {},
  });
  const html = render(
    React.createElement(RetailPackageListPage, {
      api: {},
      initialSearch: "?page=1&pageSize=10",
    }),
  );
  assert.doesNotMatch(html, /—\s*kg/);
});

test("Retail loading uses five semantic visible-column skeleton rows and mobile cards", () => {
  const { RetailPackageListPage } = loaded("RetailPackageListPage", {
    status: "loading",
    loading: true,
    refresh() {},
  });
  const html = render(React.createElement(RetailPackageListPage, { api: {} }));
  assert.equal((html.match(/<tr[^>]*data-skeleton="true"/g) || []).length, 5);
  assert.equal((html.match(/data-skeleton-card="true"/g) || []).length, 5);
  assert.match(html, /<table[^>]*aria-busy="true"/);
  assert.match(html, /<span role="status" class="[^"]*srOnly/);
  assert.doesNotMatch(html, /<p[^>]*>Đang tải danh sách kiện lẻ/);
  assert.doesNotMatch(html, /<td[^>]*>Đang tải/);
  const rows = html.match(/<tr[^>]*data-skeleton="true"[\s\S]*?<\/tr>/g);
  for (const row of rows) {
    assert.match(row, /aria-hidden="true"/);
    assert.equal((row.match(/<td/g) || []).length, 21);
    assert.doesNotMatch(row, /data-column="carrier"/);
  }
  assert.equal((html.match(/<th /g) || []).length, 21);
});

test("Retail skeleton follows arbitrary visible-column order; retained rows remain pending", () => {
  const { RetailPackageTable } = loaded("RetailPackageTable", {});
  const columns = [
    { id: "trackingCode", label: "MÃ VẬN ĐƠN", width: 150 },
    { id: "status", label: "TRẠNG THÁI", width: 150 },
  ];
  const props = {
    visibleColumns: columns,
    onDetail() {},
    unavailable: true,
    loading: true,
    assignmentDisabled: true,
    onAssignCustomer() {},
  };
  const html = render(
    React.createElement(RetailPackageTable, { ...props, paginated: [] }),
  );
  assert.equal((html.match(/<td /g) || []).length, 15);
  assert.equal((html.match(/<col /g) || []).length, 3);
  const { RetailPackageListPage } = loaded("RetailPackageListPage", {
    data,
    status: "loading",
    loading: true,
    refresh() {},
  });
  const retained = render(
    React.createElement(RetailPackageListPage, { api: {} }),
  );
  assert.doesNotMatch(retained, /data-skeleton="true"/);
  assert.match(retained, /data-stale="true"/);
  assert.match(retained, /data-package-id=/);
});

test("UNKNOWN warning lives below the persistent header and outside decorative skeletons", () => {
  const { RetailPackageListPage } = loaded("RetailPackageListPage", {
    stats: data.stats,
    status: "loading",
    loading: true,
    refresh() {},
  });
  const html = render(React.createElement(RetailPackageListPage, { api: {} }));
  assert.match(html, /<tbody><tr data-read-notice="true"><td colSpan="21"><p/);
  assert.match(html, /5 kiện có trạng thái chưa xác định từ hãng/);
  assert.equal((html.match(/<tr[^>]*data-skeleton="true"/g) || []).length, 5);
});

test("Retail missing values never acquire units, including mobile cards and pagination", () => {
  for (const state of [
    { data, status: "ready", loading: false },
    { status: "loading", loading: true },
  ]) {
    const { RetailPackageListPage } = loaded("RetailPackageListPage", {
      ...state,
      refresh() {},
    });
    const html = render(
      React.createElement(RetailPackageListPage, { api: {} }),
    );
    assert.doesNotMatch(html, /—(?:\s|<!--.*?-->)*(?:kiện|kg|sản phẩm|¥|đ)/);
  }
});

test("Retail refresh error explains retained rows; denied errors remove rows and stale notice", () => {
  const sentence = "Đang hiển thị dữ liệu của lần tải trước.";
  for (const denied of [false, true]) {
    const { RetailPackageListPage } = loaded("RetailPackageListPage", {
      data: denied ? undefined : data,
      status: "error",
      loading: false,
      error: { message: "Không thể tải dữ liệu kiện hàng.", denied },
      refresh() {},
    });
    const html = render(
      React.createElement(RetailPackageListPage, { api: {} }),
    );
    const alert = html.match(/<p[^>]*role="alert"[^>]*>[\s\S]*?<\/p>/)?.[0];
    assert.ok(alert);
    assert.equal(alert.includes(sentence), !denied);
    assert.equal(html.includes('data-stale="true"'), !denied);
    assert.equal(html.includes("data-package-id="), !denied);
  }
});
test("Retail reported detail keeps independent counts and payment zero, with truthful VND/kg and nullable references", () => {
  const shipment = {
    ...FIXTURE_DETAILS[0],
    packageCount: 2,
    actualPackageCount: 1,
    freightUnitPrice: { amount: "23500.00", currency: "VND", unit: "kg" },
    providerPaidAmount: "940.00",
    providerRemainingAmount: "0.00",
    totalCurrency: "VND",
    providerPaidAt: "2026-11-16T23:59:01.000Z",
    originWarehouseProviderId: "19",
    lastMileMethod: "CPN-VietelPost",
    providerCreatedAt: null,
  };
  const { PackageDetailDrawer } = loaded("PackageDetailDrawer", {
    status: "ready",
    loading: false,
    data: { shipment, history: { history: [] } },
    refresh() {},
  });
  const html = render(
    React.createElement(PackageDetailDrawer, {
      id: shipment.id,
      api: {},
      onClose() {},
    }),
  );
  assert.match(html, /Số kiện:<\/strong> 2/);
  assert.match(html, /Số kiện thực tế:<\/strong> 1/);
  assert.match(html, /23.500đ\/kg/);
  assert.match(html, /Đã thanh toán:<\/strong> 940đ/);
  assert.match(html, /Còn lại:<\/strong> 0đ/);
  assert.match(html, /17\/11\/2026/);
  assert.match(html, /CPN-VietelPost/);
  assert.match(html, /Ngày tạo phía hãng:<\/strong> —/);
  assert.doesNotMatch(html, /—\s*(?:kg|kiện|đ)/);
});

test("Retail footer keeps the global count when a page breakdown is unavailable", () => {
  const { RetailPagination } = loaded("RetailPagination", {});
  const props = {
    page: 2,
    pageSize: 10,
    total: 81,
    unavailable: false,
    onPage() {},
    onSize() {},
    selectedCount: 7,
    onClearSelection() {},
  };
  const accepted = render(
    React.createElement(RetailPagination, {
      ...props,
      currentPageSelectedCount: 3,
    }),
  );
  assert.match(accepted, /4 ở trang khác/);
  assert.match(accepted, /aria-label="Bỏ chọn tất cả"[^>]*>Bỏ chọn<\//);
  assert.equal((accepted.match(/role="status"/g) ?? []).length, 1);

  const pending = render(React.createElement(RetailPagination, props));
  assert.match(pending, /data-retail-selected-count="7"/);
  assert.doesNotMatch(pending, /ở trang khác/);
  const idle = render(
    React.createElement(RetailPagination, {
      ...props,
      selectedCount: 0,
      currentPageSelectedCount: 0,
    }),
  );
  assert.doesNotMatch(idle, /data-retail-selected-count=|Bỏ chọn/);
});
