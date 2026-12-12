/**
 * Retail Packages feature — tests.
 *
 * Tests verify:
 * 1. Column configuration (required columns, visibility defaults)
 * 2. Status tab definitions match RetailPackageStatus type
 * 3. Synthetic fixtures are structurally valid
 * 4. Route path contract (canonical path and legacy redirect path)
 * 5. Navigation config: shipment item is now "available" pointing to /shipments/retail
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  RETAIL_PACKAGE_COLUMNS,
  STATUS_TABS,
  DEFAULT_COLUMN_VISIBILITY,
  PAGE_SIZE,
  PAGE_SIZE_OPTIONS,
  columnPreset,
  visibleColumns,
} from "../features/retail-packages/columns.ts";
import {
  SYNTHETIC_PACKAGES,
  REFERENCE_DETAILS,
} from "./fixtures/retail-packages.ts";
import { fileURLToPath } from "node:url";
function listReadComponent(data) {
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
            data,
            status: data ? "ready" : "loading",
            loading: !data,
            refresh() {},
          }),
        },
      },
    ],
  ]);
  const { ToastProvider } = loadComponent(
    new URL("../../../packages/ui/src/index.tsx", import.meta.url),
    cache,
  );
  const mod = loadComponent(
    new URL(
      "../features/retail-packages/RetailPackageListPage.tsx",
      import.meta.url,
    ),
    cache,
  );
  return (props) =>
    React.createElement(
      ToastProvider,
      null,
      React.createElement(mod.RetailPackageListPage, props),
    );
}

import { NAVIGATION_ITEMS } from "../lib/navigation/nav-config.ts";
import { loadComponent, React, render } from "./helpers/render-component.mjs";

describe("Retail Packages — column configuration", () => {
  it("has at least one required column", () => {
    const required = RETAIL_PACKAGE_COLUMNS.filter((c) => c.required);
    assert.ok(required.length >= 1, "At least one required column expected");
  });

  it("trackingCode column is required", () => {
    const col = RETAIL_PACKAGE_COLUMNS.find((c) => c.id === "trackingCode");
    assert.ok(col, "trackingCode column must exist");
    assert.strictEqual(col.required, true, "trackingCode must be required");
  });

  it("DEFAULT_COLUMN_VISIBILITY matches column definitions", () => {
    for (const col of RETAIL_PACKAGE_COLUMNS) {
      assert.ok(
        col.id in DEFAULT_COLUMN_VISIBILITY,
        `Column ${col.id} should have a default visibility`,
      );
      assert.strictEqual(
        DEFAULT_COLUMN_VISIBILITY[col.id],
        col.defaultVisible,
        `Default visibility mismatch for ${col.id}`,
      );
    }
  });

  it("has 21 columns (matching reference ZIP)", () => {
    assert.strictEqual(RETAIL_PACKAGE_COLUMNS.length, 21);
    assert.deepEqual(
      RETAIL_PACKAGE_COLUMNS.slice(0, 3).map(({ id }) => id),
      ["trackingCode", "actions", "customer"],
    );
    assert.equal(RETAIL_PACKAGE_COLUMNS[2].width, 210);
    for (const preset of ["all", "basic", "default"]) {
      assert.equal(columnPreset(preset).customer, true);
    }
    assert.equal(
      visibleColumns({ customer: false }).some(({ id }) => id === "customer"),
      false,
    );
  });

  it("PAGE_SIZE is 10", () => {
    assert.strictEqual(PAGE_SIZE, 10);
  });

  it("PAGE_SIZE_OPTIONS includes 5, 10, 20, 50, 100", () => {
    assert.deepStrictEqual(PAGE_SIZE_OPTIONS, [5, 10, 20, 50, 100]);
  });
});

describe("Retail Packages — status tabs", () => {
  it("has 7 status tabs (all + 6 statuses)", () => {
    assert.strictEqual(STATUS_TABS.length, 7);
  });

  it("first tab is 'all'", () => {
    const firstTab = STATUS_TABS[0];
    assert.ok(firstTab, "STATUS_TABS must have at least one entry");
    assert.strictEqual(firstTab.key, "all");
  });

  it("includes all expected status keys", () => {
    const keys = STATUS_TABS.map((t) => t.key);
    const expected = [
      "all",
      "to_origin",
      "at_origin",
      "in_transit",
      "at_dest",
      "delivered",
      "disputed",
    ];
    for (const k of expected) {
      assert.ok(keys.includes(k), `Status tab '${k}' must be present`);
    }
  });
});

describe("Retail Packages — synthetic fixtures", () => {
  it("has 6 synthetic test packages", () => {
    assert.strictEqual(SYNTHETIC_PACKAGES.length, 6);
  });

  it("each package has required string fields", () => {
    for (const pkg of SYNTHETIC_PACKAGES) {
      assert.ok(
        typeof pkg.id === "string" && pkg.id.length > 0,
        `pkg.id must be non-empty string`,
      );
      assert.ok(
        typeof pkg.trackingCode === "string" && pkg.trackingCode.length > 0,
        `pkg.trackingCode must be non-empty`,
      );
      assert.ok(
        typeof pkg.productName === "string" && pkg.productName.length > 0,
        `pkg.productName must be non-empty`,
      );
      assert.ok(
        typeof pkg.status === "string" && pkg.status.length > 0,
        `pkg.status must be non-empty`,
      );
    }
  });

  it("each package has valid numeric fields", () => {
    for (const pkg of SYNTHETIC_PACKAGES) {
      assert.ok(
        typeof pkg.weightKg === "number" && pkg.weightKg > 0,
        `pkg.weightKg must be positive`,
      );
      assert.ok(
        typeof pkg.totalAmountVND === "number" && pkg.totalAmountVND > 0,
        `pkg.totalAmountVND must be positive`,
      );
      assert.ok(
        typeof pkg.valueCNY === "number" && pkg.valueCNY > 0,
        `pkg.valueCNY must be positive`,
      );
    }
  });

  it("each package has a non-empty timeline", () => {
    for (const pkg of SYNTHETIC_PACKAGES) {
      assert.ok(
        Array.isArray(pkg.timeline) && pkg.timeline.length > 0,
        `pkg ${pkg.id} must have at least one timeline step`,
      );
    }
  });

  it("each package has a unique id", () => {
    const ids = SYNTHETIC_PACKAGES.map((p) => p.id);
    const unique = new Set(ids);
    assert.strictEqual(
      unique.size,
      ids.length,
      "All package IDs must be unique",
    );
  });

  it("each package has a unique trackingCode", () => {
    const codes = SYNTHETIC_PACKAGES.map((p) => p.trackingCode);
    const unique = new Set(codes);
    assert.strictEqual(
      unique.size,
      codes.length,
      "All tracking codes must be unique",
    );
  });
});

describe("Retail Packages — navigation contract", () => {
  it("shipment nav item is now 'available'", () => {
    const item = NAVIGATION_ITEMS.find((n) => n.id === "shipment");
    assert.ok(item, "shipment nav item must exist");
    assert.strictEqual(
      item.status,
      "available",
      "shipment must be status='available'",
    );
  });

  it("shipment nav item points to /shipments/retail", () => {
    const item = NAVIGATION_ITEMS.find((n) => n.id === "shipment");
    assert.ok(item, "shipment nav item must exist");
    assert.strictEqual(item.href, "/shipments/retail");
  });

  it("shipment nav item has contentVariant='wide'", () => {
    const item = NAVIGATION_ITEMS.find((n) => n.id === "shipment");
    assert.ok(item, "shipment nav item must exist");
    assert.strictEqual(item.contentVariant, "wide");
  });
});

describe("Retail Packages — legacy redirect and server route", () => {
  it("legacy redirect route exports GET handler returning 307", async () => {
    const route = await import("../app/logistics/parcels/route.ts");
    assert.strictEqual(typeof route.GET, "function", "route must export GET");

    const req = {
      nextUrl: new URL(
        "http://localhost:3000/logistics/parcels?status=to_origin",
      ),
      url: "http://localhost:3000/logistics/parcels?status=to_origin",
    };
    const res = route.GET(req);
    assert.strictEqual(res.status, 307);
    assert.match(
      res.headers.get("location") ?? "",
      /\/shipments\/retail\?status=to_origin/,
    );
  });

  it("server page at /shipments/retail passes only initialSearch to the API-backed feature", async () => {
    const fs = await import("node:fs/promises");
    const pageContent = await fs.readFile(
      new URL("../app/(workspace)/shipments/retail/page.tsx", import.meta.url),
      "utf8",
    );
    assert.doesNotMatch(
      pageContent,
      /initialPackages|availability=/,
      "Production page must not supply static availability or data",
    );
    assert.match(pageContent, /initialSearch=/);
  });
});

describe("Retail Packages — components and truthfulness", () => {
  it("CreatePackageDrawer exports valid React component", () => {
    const mod = loadComponent(
      new URL(
        "../features/retail-packages/CreatePackageDrawer.tsx",
        import.meta.url,
      ),
    );
    assert.strictEqual(typeof mod.CreatePackageDrawer, "function");
  });

  it("PackageDetailDrawer exports valid React component", () => {
    const mod = loadComponent(
      new URL(
        "../features/retail-packages/PackageDetailDrawer.tsx",
        import.meta.url,
      ),
    );
    assert.strictEqual(typeof mod.PackageDetailDrawer, "function");
  });

  it("PackageFeeSection exports valid React component", () => {
    const mod = loadComponent(
      new URL(
        "../features/retail-packages/PackageFeeSection.tsx",
        import.meta.url,
      ),
    );
    assert.strictEqual(typeof mod.PackageFeeSection, "function");
  });
});

it("production availability cannot become fake data, while available-empty preserves the list chrome", () => {
  const cache = new Map();
  const { ToastProvider } = loadComponent(
    new URL("../../../packages/ui/src/index.tsx", import.meta.url),
    cache,
  );
  const { RetailPackageListPage } = loadComponent(
    new URL(
      "../features/retail-packages/RetailPackageListPage.tsx",
      import.meta.url,
    ),
    cache,
  );
  const unavailable = render(
    React.createElement(
      ToastProvider,
      null,
      React.createElement(RetailPackageListPage, {
        initialPackages: SYNTHETIC_PACKAGES,
        availability: "unavailable",
      }),
    ),
  );
  assert.match(unavailable, /Đang tải danh sách kiện lẻ/);
  assert.doesNotMatch(unavailable, /data-package-id/);
  assert.equal((unavailable.match(/role="tab"/g) || []).length, 7);
  assert.equal((unavailable.match(/<col(?=[\s/>])/g) || []).length, 21);
  assert.doesNotMatch(unavailable, /NEXORA Linehaul|1900 8829/);
  // Default count badge presentation when unavailable displays em-dash with honest tooltip and sr-only label
  assert.match(
    unavailable,
    /title="Chưa có dữ liệu"/,
    "Unavailable badges present honest title label",
  );
  assert.match(
    unavailable,
    /aria-hidden="true">—<\/span>/,
    "Unavailable badges display em-dash",
  );
  assert.match(
    unavailable,
    /chưa có dữ liệu<\/span>/,
    "Unavailable badges include screen reader text",
  );
  assert.match(
    unavailable,
    /var\(--color-retail-tab-all-icon\)/,
    "Status tabs configure semantic activeIconColor tokens",
  );
  const empty = render(
    React.createElement(
      listReadComponent({
        shipments: [],
        pagination: { page: 1, pageSize: 10, total: 0, totalPages: 0 },
        stats: {
          total: 0,
          byStage: {
            TO_ORIGIN_WAREHOUSE: 0,
            AT_ORIGIN_WAREHOUSE: 0,
            TO_DEST_WAREHOUSE: 0,
            AT_DEST_WAREHOUSE: 0,
            DELIVERED: 0,
            UNKNOWN: 0,
          },
          claims: null,
        },
        claimFilterAvailable: false,
      }),
      { api: {} },
    ),
  );
  assert.doesNotMatch(empty, /Shipment API chưa khả dụng\. Chưa/);
  assert.match(empty, /data-retail-count[^>]*>0(?:<!-- -->)? kiện lẻ/);
  assert.equal((empty.match(/role="tab"/g) || []).length, 7);
});
it("Create uses one native dialog and no verified-looking carrier or rate; absent quote stays unavailable", () => {
  const { CreatePackageDrawer } = loadComponent(
    new URL(
      "../features/retail-packages/CreatePackageDrawer.tsx",
      import.meta.url,
    ),
  );
  const html = render(
    React.createElement(CreatePackageDrawer, { onClose() {} }),
  );
  assert.equal((html.match(/<dialog/g) || []).length, 1);
  assert.doesNotMatch(html, /role="dialog"|NEXORA Linehaul|SLA:|3%/);
  assert.match(html, /Chưa có dữ liệu hãng vận chuyển/);
  const { PackageFeeSection } = loadComponent(
    new URL(
      "../features/retail-packages/PackageFeeSection.tsx",
      import.meta.url,
    ),
  );
  const empty = {
    ...REFERENCE_DETAILS[0],
    totalAmount: null,
    totalCurrency: null,
    charges: [],
  };
  assert.match(
    render(React.createElement(PackageFeeSection, { shipment: empty })),
    /Chưa có dữ liệu phí/,
  );
  assert.match(
    render(
      React.createElement(PackageFeeSection, {
        shipment: { ...empty, totalAmount: "0.00", totalCurrency: "VND" },
      }),
    ),
    /0 đ/,
  );
});

it("desktop and mobile distinguish unavailable data from an available empty result", () => {
  const { RetailPackageTable } = loadComponent(
    new URL(
      "../features/retail-packages/RetailPackageTable.tsx",
      import.meta.url,
    ),
  );
  for (const unavailable of [true, false]) {
    const html = render(
      React.createElement(RetailPackageTable, {
        paginated: [],
        visibleColumns: RETAIL_PACKAGE_COLUMNS,
        onDetail: () => {},
        unavailable,
        assignmentDisabled: true,
        onAssignCustomer() {},
      }),
    );
    const message = unavailable
      ? "Dữ liệu kiện lẻ chưa khả dụng từ máy chủ."
      : "Chưa có kiện nào được đồng bộ.";
    assert.equal(html.split(message).length - 1, 2);
    if (unavailable) assert.doesNotMatch(html, /Không tìm thấy kiện/);
  }
});

describe("Retail Packages — Visual Parity (M3 v4)", () => {
  it("Reload button preserves icon/label and disables during initial loading", () => {
    const cache = new Map();
    const { ToastProvider } = loadComponent(
      new URL("../../../packages/ui/src/index.tsx", import.meta.url),
      cache,
    );
    const { RetailPackageListPage } = loadComponent(
      new URL(
        "../features/retail-packages/RetailPackageListPage.tsx",
        import.meta.url,
      ),
      cache,
    );
    const html = render(
      React.createElement(
        ToastProvider,
        null,
        React.createElement(RetailPackageListPage, {
          initialPackages: [],
          availability: "unavailable",
        }),
      ),
    );
    assert.match(
      html,
      /<button[^>]*disabled[^>]*aria-label="Làm mới dữ liệu"|<button[^>]*aria-label="Làm mới dữ liệu"[^>]*disabled/,
      "Reload button is disabled when unavailable",
    );
    assert.match(
      html,
      /<span>Làm mới<\/span>/,
      "Reload button presents 'Làm mới' text label",
    );
  });

  it("Filter button renders 'Thêm điều kiện lọc' label with 'Bộ lọc nâng cao' aria-label", () => {
    const { RetailFilterPopover } = loadComponent(
      new URL(
        "../features/retail-packages/RetailFilterPopover.tsx",
        import.meta.url,
      ),
    );
    const html = render(
      React.createElement(RetailFilterPopover, {
        filters: [],
        onAdd: () => {},
      }),
    );
    assert.match(html, /aria-label="Bộ lọc nâng cao"/);
    assert.match(html, /Thêm điều kiện lọc/);
  });

  it("Column Picker reflects three visual states (filtered, full, open)", () => {
    const { RetailColumnPicker } = loadComponent(
      new URL(
        "../features/retail-packages/RetailColumnPicker.tsx",
        import.meta.url,
      ),
    );
    // Filtered state (20/21 columns)
    const filteredHtml = render(
      React.createElement(RetailColumnPicker, {
        visibility: DEFAULT_COLUMN_VISIBILITY,
        onChange: () => {},
      }),
    );
    assert.match(filteredHtml, /colPickerTrigger_filtered/);
    assert.match(filteredHtml, /colPickerBadge_filtered/);
    assert.match(filteredHtml, /20\/21/);

    // Full state (21/21 columns)
    const allVisible = Object.fromEntries(
      RETAIL_PACKAGE_COLUMNS.map((c) => [c.id, true]),
    );
    const fullHtml = render(
      React.createElement(RetailColumnPicker, {
        visibility: allVisible,
        onChange: () => {},
      }),
    );
    assert.match(fullHtml, /colPickerTrigger_full/);
    assert.match(fullHtml, /colPickerBadge_full/);
    assert.match(fullHtml, /21\/21/);
  });

  it("Pagination retains range calculation and labelled shared page-size group", () => {
    const { RetailPagination } = loadComponent(
      new URL(
        "../features/retail-packages/RetailPagination.tsx",
        import.meta.url,
      ),
    );
    // 6 items on page 1 with pageSize 10
    const fixtureHtml = render(
      React.createElement(RetailPagination, {
        page: 1,
        pageSize: 10,
        total: 6,
        unavailable: false,
        onPage: () => {},
        onSize: () => {},
      }),
    );
    assert.match(fixtureHtml, /paginationRange[^>]*>1–6<\/strong>/);
    assert.match(fixtureHtml, /data-retail-count[^>]*>6(?:<!-- -->)? kiện lẻ/);
    assert.match(
      fixtureHtml,
      /<label class="pageSizeLabel"><span>Số dòng:<\/span><select[^>]*aria-label="Số dòng mỗi trang"/,
    );
    assert.match(fixtureHtml, /Số dòng:/);

    // 0 items
    const zeroHtml = render(
      React.createElement(RetailPagination, {
        page: 1,
        pageSize: 10,
        total: 0,
        unavailable: false,
        onPage: () => {},
        onSize: () => {},
      }),
    );
    assert.match(zeroHtml, /paginationRange[^>]*>0–0<\/strong>/);
    assert.match(zeroHtml, /data-retail-count[^>]*>0(?:<!-- -->)? kiện lẻ/);

    // Unavailable
    const unavailHtml = render(
      React.createElement(RetailPagination, {
        page: 1,
        pageSize: 10,
        total: 0,
        unavailable: true,
        onPage: () => {},
        onSize: () => {},
      }),
    );
    assert.match(unavailHtml, /paginationRange[^>]*>—<\/strong>/);
    assert.match(unavailHtml, /data-retail-count[^>]*>—<\/span>/);
  });

  describe("Retail Packages — Visual Parity & Architecture (M3 v5)", () => {
    it("RetailPackageTable enforces full width (width: 100%) with minimum width bounds", () => {
      const { RetailPackageTable } = loadComponent(
        new URL(
          "../features/retail-packages/RetailPackageTable.tsx",
          import.meta.url,
        ),
      );
      const { columnPreset, visibleColumns } = loadComponent(
        new URL("../features/retail-packages/columns.ts", import.meta.url),
      );

      // Basic preset (7 columns)
      const basicVisibility = columnPreset("basic");
      const basicCols = visibleColumns(basicVisibility);
      const minBasicWidth = basicCols.reduce((n, c) => n + c.width, 40);

      const html = render(
        React.createElement(RetailPackageTable, {
          paginated: [],
          visibleColumns: basicCols,
          unavailable: false,
          onDetail: () => {},
          assignmentDisabled: true,
          onAssignCustomer() {},
        }),
      );

      assert.match(html, /width:\s*100%/i, "table must have width: 100%");
      assert.match(
        html,
        new RegExp(`min-width:\\s*${minBasicWidth}px`, "i"),
        `table must have min-width: ${minBasicWidth}px`,
      );
    });

    it("RetailColumnPicker closed trigger button renders aria-haspopup and count badge", () => {
      const { RetailColumnPicker } = loadComponent(
        new URL(
          "../features/retail-packages/RetailColumnPicker.tsx",
          import.meta.url,
        ),
      );
      const { DEFAULT_COLUMN_VISIBILITY } = loadComponent(
        new URL("../features/retail-packages/columns.ts", import.meta.url),
      );

      const triggerHtml = render(
        React.createElement(RetailColumnPicker, {
          visibility: DEFAULT_COLUMN_VISIBILITY,
          onChange: () => {},
        }),
      );
      assert.match(triggerHtml, /Tùy chỉnh cột hiển thị/);
      assert.match(triggerHtml, /aria-haspopup="dialog"/);
      assert.match(triggerHtml, /aria-expanded="false"/);
      assert.match(triggerHtml, /colPickerTriggerLabel/);
      assert.match(triggerHtml, /Cột hiển thị/);
      assert.match(triggerHtml, /20\/21/);
    });

    it("RetailColumnPicker open popover renders header, SelectButton presets, pinned badge, and 'Đã xong' button", () => {
      const { RetailColumnPicker } = loadComponent(
        new URL(
          "../features/retail-packages/RetailColumnPicker.tsx",
          import.meta.url,
        ),
      );
      const { DEFAULT_COLUMN_VISIBILITY } = loadComponent(
        new URL("../features/retail-packages/columns.ts", import.meta.url),
      );

      const popoverHtml = render(
        React.createElement(RetailColumnPicker, {
          visibility: DEFAULT_COLUMN_VISIBILITY,
          onChange: () => {},
          defaultOpen: true,
        }),
      );

      // Dialog container
      assert.match(popoverHtml, /role="dialog"/);
      assert.match(popoverHtml, /aria-label="Tùy chỉnh cột hiển thị"/);

      // Header title and close button
      assert.match(popoverHtml, /Tùy chỉnh cột hiển thị/);
      assert.match(popoverHtml, /aria-label="Đóng tùy chỉnh cột"/);

      // Presets SelectButton with text-actions appearance
      assert.match(popoverHtml, /aria-label="Chọn cấu hình cột"/);
      assert.match(popoverHtml, /textActions/);
      assert.match(popoverHtml, /textActionsSeparator/);
      assert.match(popoverHtml, /Tất cả/);
      assert.match(popoverHtml, /Cơ bản/);
      assert.match(popoverHtml, /Mặc định/);

      // Column search wrapper and checkboxes
      assert.match(popoverHtml, /colPickerSearchWrapper/);
      assert.match(popoverHtml, /aria-label="Tìm tên cột"/);
      assert.match(popoverHtml, /aria-label="Danh sách cột hiển thị"/);

      // Pinned badge for required column
      assert.match(popoverHtml, /Cố định/);

      // Footer counter and "Đã xong" button
      assert.match(popoverHtml, /Đang bật: <strong>20<\/strong>\/21 cột/);
      assert.match(popoverHtml, /Đã xong/);
    });

    it("RetailColumnPicker preset configurations and column visibility transitions", () => {
      const { columnPreset, visibleColumns } = loadComponent(
        new URL("../features/retail-packages/columns.ts", import.meta.url),
      );

      // 1. Basic preset
      const basic = columnPreset("basic");
      const basicCols = visibleColumns(basic);
      assert.strictEqual(basicCols.length, 8);
      assert.ok(
        basicCols.some((c) => c.id === "trackingCode"),
        "trackingCode must be in basic preset",
      );

      // 2. Default preset
      const def = columnPreset("default");
      const defCols = visibleColumns(def);
      assert.strictEqual(defCols.length, 20);

      // 3. All preset
      const all = columnPreset("all");
      const allCols = visibleColumns(all);
      assert.strictEqual(allCols.length, 21);

      // 4. Custom selection does not match any preset
      const custom = { ...basic, productName: false };
      const customIds = visibleColumns(custom)
        .map((c) => c.id)
        .join(",");
      for (const p of ["all", "basic", "default"]) {
        const pIds = visibleColumns(columnPreset(p))
          .map((c) => c.id)
          .join(",");
        assert.notStrictEqual(
          customIds,
          pIds,
          `Custom selection must not match preset ${p}`,
        );
      }
    });

    it("RetailPackageListPage unavailable state renders em-dash count and honest accessible label", () => {
      const cache = new Map();
      const { ToastProvider } = loadComponent(
        new URL("../../../packages/ui/src/index.tsx", import.meta.url),
        cache,
      );
      const { RetailPackageListPage } = loadComponent(
        new URL(
          "../features/retail-packages/RetailPackageListPage.tsx",
          import.meta.url,
        ),
        cache,
      );

      const html = render(
        React.createElement(
          ToastProvider,
          null,
          React.createElement(RetailPackageListPage, {
            initialPackages: [],
            availability: "unavailable",
          }),
        ),
      );

      // Must render em-dash for count, not 0
      assert.match(
        html,
        /aria-hidden="true">—<\/span>/,
        "Unavailable count must render visual em-dash with aria-hidden",
      );
      assert.match(
        html,
        /title="Chưa có dữ liệu"/,
        "Unavailable count must have honest title attribute",
      );
      assert.match(
        html,
        /chưa có dữ liệu<\/span>/,
        "Unavailable count must have screen reader text 'chưa có dữ liệu'",
      );
      assert.ok(
        !html.includes("tạm tính: 0"),
        "Must not claim unavailable count is 0",
      );
    });

    it("legacy numeric filter remains validated URL state without entering API queries", async () => {
      const { shipmentListQuery } = await import(
        "../features/retail-packages/presentation.ts"
      );
      const { makeFilter } = await import(
        "../features/retail-packages/filters.ts"
      );
      const filter = makeFilter("weightKg", "greater_than", "5");
      assert.ok(filter);
      const q = shipmentListQuery({
        status: "all",
        search: "",
        page: 1,
        pageSize: 10,
        filters: [filter],
      });
      assert.deepEqual(q, { page: 1, pageSize: 10 });
    });

    it("legacy warehouse filter remains validated URL state without entering API queries", async () => {
      const { shipmentListQuery } = await import(
        "../features/retail-packages/presentation.ts"
      );
      const { makeFilter } = await import(
        "../features/retail-packages/filters.ts"
      );
      const filter = makeFilter("originWarehouse", "equals", "Quảng Châu");
      assert.ok(filter);
      const q = shipmentListQuery({
        status: "all",
        search: "",
        page: 1,
        pageSize: 10,
        filters: [filter],
      });
      assert.deepEqual(q, { page: 1, pageSize: 10 });
    });
  });
});

it("column search clear retains shared Button state ownership", async () => {
  const css = await (
    await import("node:fs/promises")
  ).readFile(
    new URL(
      "../features/retail-packages/retail-packages.module.css",
      import.meta.url,
    ),
    "utf8",
  );
  assert.doesNotMatch(css, /\.colPickerSearchClearBtn:hover/);
  assert.doesNotMatch(css, /colPickerSearchClearBtn/);
  const shared = await (
    await import("node:fs/promises")
  ).readFile(
    new URL("../../../packages/ui/src/Controls.module.css", import.meta.url),
    "utf8",
  );
  const rule = shared.match(/\.searchClearAction\s*\{([^}]+)\}/)[1];
  assert.doesNotMatch(
    rule,
    /\b(color|background(?:-color)?|border(?:-color)?|height|width)\s*:/,
  );
});

it("Retail accessible service state distinguishes unknown from explicit disabled without fee inference", () => {
  const { RetailPackageTable } = loadComponent(
    new URL(
      "../features/retail-packages/RetailPackageTable.tsx",
      import.meta.url,
    ),
  );
  const pkg = {
    ...SYNTHETIC_PACKAGES[0],
    hasInsurance: null,
    hasInspection: false,
    hasWoodenCrate: null,
    hasBubbleWrap: null,
  };
  const html = render(
    React.createElement(RetailPackageTable, {
      paginated: [pkg],
      visibleColumns: RETAIL_PACKAGE_COLUMNS,
      onDetail() {},
      assignmentDisabled: true,
      onAssignCustomer() {},
    }),
  );
  assert.match(html, /aria-label="Chưa xác định bảo hiểm"/);
  assert.match(html, /aria-label="Không kiểm đếm"/);
  assert.match(html, /aria-label="Chưa xác định đóng gỗ"/);
  assert.match(html, /aria-label="Chưa xác định bọt khí"/);
  assert.doesNotMatch(html, /aria-label="Có bảo hiểm"/);
});

it("Retail packing columns render enabled, disabled and unknown service facts", () => {
  const { RetailPackageTable } = loadComponent(
    new URL(
      "../features/retail-packages/RetailPackageTable.tsx",
      import.meta.url,
    ),
  );
  for (const value of [true, false, null]) {
    const html = render(
      React.createElement(RetailPackageTable, {
        paginated: [
          {
            ...SYNTHETIC_PACKAGES[0],
            hasWoodenCrate: value,
            hasBubbleWrap: value,
          },
        ],
        visibleColumns: RETAIL_PACKAGE_COLUMNS,
        onDetail() {},
        assignmentDisabled: true,
        onAssignCustomer() {},
      }),
    );
    for (const [enabled, disabled, unknown] of [
      ["Đóng gỗ", "Không đóng gỗ", "Chưa xác định đóng gỗ"],
      ["Bọt khí", "Không bọt khí", "Chưa xác định bọt khí"],
    ]) {
      const label = value === null ? unknown : value ? enabled : disabled;
      assert.ok(html.includes(`aria-label="${label}"`));
      const cell = html.match(
        new RegExp(`<span[^>]*aria-label="${label}"[^>]*>([\\s\\S]*?)</span>`),
      );
      assert.ok(cell);
      assert.equal(cell[1].trim(), value === true ? "✓" : "—");
    }
  }
});

it("Retail ready toolbar enables manual refresh with an accurate accessible name", () => {
  const Page = listReadComponent({
    shipments: [],
    pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
    stats: { total: 0, byStage: {}, claims: null },
  });
  const html = render(React.createElement(Page));
  const button = html.match(
    /<button[^>]*aria-label="Làm mới dữ liệu"[^>]*>/,
  )?.[0];
  assert.ok(button);
  assert.doesNotMatch(button, /disabled|title=/);
});

it("Retail pagination never renders a reversed or fabricated range during recovery", () => {
  const { RetailPagination } = loadComponent(
    new URL(
      "../features/retail-packages/RetailPagination.tsx",
      import.meta.url,
    ),
  );
  const props = {
    page: 5,
    pageSize: 20,
    total: 78,
    unavailable: false,
    onPage() {},
    onSize() {},
  };
  const html = render(React.createElement(RetailPagination, props));
  assert.doesNotMatch(html, /81–78|61–78/);
  assert.match(html, /paginationRange[^>]*>—</);
  const empty = render(
    React.createElement(RetailPagination, { ...props, page: 1, total: 0 }),
  );
  assert.match(empty, /0–0/);
});

describe("NEXORA-080 — RetailPackageDialog compact layout & CustomerAssignmentModal presentation", () => {
  const sampleUnlinkedShipment = {
    id: "ship-1",
    trackingCode: "SF294810293",
    carrierLabel: "Uniship",
    productName: "Áo khoác phao nữ lông vũ dáng ngắn",
    customerId: null,
    customer: null,
  };

  const sampleLinkedShipment = {
    id: "aaaaaaaa-1111-4111-8111-111111111112",
    trackingCode: "SF294810999",
    carrierLabel: "Uniship",
    productName: "Laptop Gaming ASUS ROG Strix",
    customerId: "bbbbbbbb-2222-4222-8222-222222222221",
    customer: {
      id: "bbbbbbbb-2222-4222-8222-222222222221",
      code: "KH000125",
      name: "Nguyễn Thị Lan",
    },
  };

  const activeCustomerB = {
    id: "bbbbbbbb-2222-4222-8222-222222222222",
    code: "KH000126",
    name: "Trần Hoàng Long",
    status: "ACTIVE",
  };

  const inactiveCustomer = {
    id: "bbbbbbbb-2222-4222-8222-222222222223",
    code: "KH000127",
    name: "Lê Thu Hương",
    status: "INACTIVE",
  };

  it("RetailPackageDialog defaults to detail class and appends compact class only when size='compact'", () => {
    const { RetailPackageDialog } = loadComponent(
      new URL(
        "../features/retail-packages/RetailPackageDialog.tsx",
        import.meta.url,
      ),
    );
    const detailHtml = render(
      React.createElement(
        RetailPackageDialog,
        { label: "Chi tiết", onClose() {} },
        React.createElement("div", null, "Detail"),
      ),
    );
    assert.match(detailHtml, /packageOverlay/);
    assert.doesNotMatch(detailHtml, /packageOverlayCompact/);

    const compactHtml = render(
      React.createElement(
        RetailPackageDialog,
        { label: "Gắn khách hàng", size: "compact", onClose() {} },
        React.createElement("div", null, "Compact"),
      ),
    );
    assert.match(compactHtml, /packageOverlayCompact/);
  });

  it("CustomerAssignmentModal renders assign mode, derived from customerId===null, with safe data and ghost-on-dark Close Button", () => {
    const { CustomerAssignmentModal } = loadComponent(
      new URL(
        "../features/retail-packages/CustomerAssignmentModal.tsx",
        import.meta.url,
      ),
    );
    const html = render(
      React.createElement(CustomerAssignmentModal, {
        shipment: sampleUnlinkedShipment,
        selectedCustomer: null,
        confirmation: null,
        onConfirmationChange() {},
        picker: React.createElement("div", { "data-slot": "picker" }, "Picker"),
        onClose() {},
        onSubmit() {},
      }),
    );
    assert.match(html, /data-assignment-mode="assign"/);
    assert.match(html, /<h2[^>]*>Gắn khách hàng<\/h2>/);
    assert.match(html, /Liên kết kiện hàng với khách hàng trên Nexora\./);
    assert.match(html, /data-variant="ghost-on-dark"/);
    assert.match(html, />Mã vận đơn<\/dt>/);
    assert.match(html, />Nguồn dữ liệu<\/dt>/);
    assert.match(html, />Tên sản phẩm<\/dt>/);
    assert.match(html, />Khách hàng hiện tại<\/dt>/);
    assert.match(html, />Uniship<\/dd>/);
    assert.doesNotMatch(html, /Tài khoản chính/);
    assert.match(html, />Chưa liên kết<\/dd>/);
    assert.match(html, /<button[^>]*disabled=""[^>]*type="submit"/);
  });

  it("CustomerAssignmentModal enforces F01 confirmation identity and CustomerStatus.ACTIVE safeguards", () => {
    const { CustomerAssignmentModal } = loadComponent(
      new URL(
        "../features/retail-packages/CustomerAssignmentModal.tsx",
        import.meta.url,
      ),
    );

    const validConfirmation = {
      shipmentId: "aaaaaaaa-1111-4111-8111-111111111112",
      expectedCustomerId: "bbbbbbbb-2222-4222-8222-222222222221",
      targetCustomerId: "bbbbbbbb-2222-4222-8222-222222222222",
    };

    const inactiveHtml = render(
      React.createElement(CustomerAssignmentModal, {
        shipment: sampleUnlinkedShipment,
        selectedCustomer: inactiveCustomer,
        confirmation: null,
        onConfirmationChange() {},
        picker: React.createElement("div"),
        onClose() {},
        onSubmit() {},
      }),
    );
    assert.match(inactiveHtml, /<button[^>]*disabled=""[^>]*type="submit"/);

    // Inactive target in reassign disables both checkbox and submit even with confirmation
    const inactiveReassignHtml = render(
      React.createElement(CustomerAssignmentModal, {
        shipment: sampleLinkedShipment,
        selectedCustomer: inactiveCustomer,
        confirmation: {
          shipmentId: "aaaaaaaa-1111-4111-8111-111111111112",
          expectedCustomerId: "bbbbbbbb-2222-4222-8222-222222222221",
          targetCustomerId: "bbbbbbbb-2222-4222-8222-222222222223",
        },
        onConfirmationChange() {},
        picker: React.createElement("div"),
        onClose() {},
        onSubmit() {},
      }),
    );
    const inactiveCheckbox = inactiveReassignHtml.match(
      /<input[^>]*type="checkbox"[^>]*>/,
    )?.[0];
    assert.ok(inactiveCheckbox);
    assert.match(inactiveCheckbox, /disabled=""/);
    assert.doesNotMatch(inactiveCheckbox, /checked=""/);
    assert.match(
      inactiveReassignHtml,
      /<button[^>]*disabled=""[^>]*type="submit"/,
    );

    const reassignUnconfirmed = render(
      React.createElement(CustomerAssignmentModal, {
        shipment: sampleLinkedShipment,
        selectedCustomer: activeCustomerB,
        confirmation: null,
        onConfirmationChange() {},
        picker: React.createElement("div"),
        onClose() {},
        onSubmit() {},
      }),
    );
    assert.match(reassignUnconfirmed, /data-assignment-mode="reassign"/);
    assert.match(reassignUnconfirmed, /<h2[^>]*>Thay đổi khách hàng<\/h2>/);
    assert.match(
      reassignUnconfirmed,
      /thay đổi khách hàng liên kết với kiện hàng trên Nexora/,
    );
    assert.doesNotMatch(reassignUnconfirmed, /khách hàng sở hữu/);
    assert.match(reassignUnconfirmed, /Tôi xác nhận thay đổi khách hàng/);
    assert.match(
      reassignUnconfirmed,
      /<button[^>]*disabled=""[^>]*type="submit"/,
    );

    const reassignConfirmed = render(
      React.createElement(CustomerAssignmentModal, {
        shipment: sampleLinkedShipment,
        selectedCustomer: activeCustomerB,
        confirmation: validConfirmation,
        onConfirmationChange() {},
        picker: React.createElement("div"),
        onClose() {},
        onSubmit() {},
      }),
    );
    const confirmedSubmitBtn = reassignConfirmed.match(
      /<button[^>]*type="submit"[^>]*>/,
    )?.[0];
    assert.ok(confirmedSubmitBtn);
    assert.doesNotMatch(confirmedSubmitBtn, /disabled=""/);
    const confirmedCheckbox = reassignConfirmed.match(
      /<input[^>]*type="checkbox"[^>]*>/,
    )?.[0];
    assert.ok(confirmedCheckbox);
    assert.match(confirmedCheckbox, /checked=""/);

    // Mismatched targetCustomerId, shipmentId, and expectedCustomerId each immediately disable submit
    for (const staleConfirmation of [
      {
        ...validConfirmation,
        targetCustomerId: "bbbbbbbb-2222-4222-8222-222222222224",
      },
      {
        ...validConfirmation,
        shipmentId: "aaaaaaaa-1111-4111-8111-111111111113",
      },
      {
        ...validConfirmation,
        expectedCustomerId: "bbbbbbbb-2222-4222-8222-222222222225",
      },
    ]) {
      const staleHtml = render(
        React.createElement(CustomerAssignmentModal, {
          shipment: sampleLinkedShipment,
          selectedCustomer: activeCustomerB,
          confirmation: staleConfirmation,
          onConfirmationChange() {},
          picker: React.createElement("div"),
          onClose() {},
          onSubmit() {},
        }),
      );
      assert.match(staleHtml, /<button[^>]*disabled=""[^>]*type="submit"/);
      assert.doesNotMatch(staleHtml, /<input[^>]*checked=""/);
    }

    const sameCustomerHtml = render(
      React.createElement(CustomerAssignmentModal, {
        shipment: sampleLinkedShipment,
        selectedCustomer: {
          id: "bbbbbbbb-2222-4222-8222-222222222221",
          code: "KH000125",
          name: "Nguyễn Thị Lan",
          status: "ACTIVE",
        },
        confirmation: {
          shipmentId: "aaaaaaaa-1111-4111-8111-111111111112",
          expectedCustomerId: "bbbbbbbb-2222-4222-8222-222222222221",
          targetCustomerId: "bbbbbbbb-2222-4222-8222-222222222221",
        },
        onConfirmationChange() {},
        picker: React.createElement("div"),
        onClose() {},
        onSubmit() {},
      }),
    );
    assert.match(
      sameCustomerHtml,
      /Kiện hàng đã được liên kết với khách hàng này/,
    );
    assert.doesNotMatch(sameCustomerHtml, /type="checkbox"|role="note"/);
    assert.match(sameCustomerHtml, /type="submit"[^>]*><span>Hoàn tất<\/span>/);
    assert.doesNotMatch(
      sameCustomerHtml,
      /<button[^>]*disabled=""[^>]*type="submit"/,
    );
  });

  it("CustomerAssignmentModal blocks all three inconsistent customer projection states (busy:false, blocked:false) and keeps CustomerCell disabled", () => {
    const { CustomerAssignmentModal } = loadComponent(
      new URL(
        "../features/retail-packages/CustomerAssignmentModal.tsx",
        import.meta.url,
      ),
    );
    const { CustomerCell } = loadComponent(
      new URL("../features/retail-packages/CustomerCell.tsx", import.meta.url),
    );

    const inconsistentShipments = [
      {
        label: "customerId set but customer null",
        shipment: {
          ...sampleLinkedShipment,
          customerId: "550e8400-e29b-41d4-a716-446655440000",
          customer: null,
        },
        confirmation: {
          shipmentId: "ship-2",
          expectedCustomerId: "550e8400-e29b-41d4-a716-446655440000",
          targetCustomerId: "cust-2",
        },
      },
      {
        label: "customerId differs from customer.id",
        shipment: {
          ...sampleLinkedShipment,
          customerId: "550e8400-e29b-41d4-a716-446655440001",
          customer: {
            id: "cust-wrong",
            code: "KH999999",
            name: "Sai Projection",
          },
        },
        confirmation: {
          shipmentId: "ship-2",
          expectedCustomerId: "550e8400-e29b-41d4-a716-446655440001",
          targetCustomerId: "cust-2",
        },
      },
      {
        label: "customerId null but customer populated",
        shipment: {
          ...sampleUnlinkedShipment,
          customerId: null,
          customer: {
            id: "cust-orphan",
            code: "KH888888",
            name: "Projection Mồ Côi",
          },
        },
        confirmation: null,
      },
    ];

    for (const testCase of inconsistentShipments) {
      const html = render(
        React.createElement(CustomerAssignmentModal, {
          shipment: testCase.shipment,
          selectedCustomer: activeCustomerB,
          confirmation: testCase.confirmation,
          onConfirmationChange() {},
          busy: false,
          blocked: false,
          errorMessage: "Secondary parent error should not duplicate",
          picker: React.createElement("div"),
          onClose() {},
          onSubmit() {},
        }),
      );
      assert.match(html, /data-customer-projection="inconsistent"/);
      assert.match(html, />Chưa xác minh được khách hàng<\/dd>/);
      assert.match(
        html,
        /Chưa thể xác minh thông tin khách hàng hiện tại của kiện hàng\. Vui lòng tải lại dữ liệu trước khi thay đổi liên kết\./,
      );
      // Only 1 alert banner (never duplicates parent errorMessage), never leaks raw UUID or wrong customer name
      assert.equal((html.match(/role="alert"/g) ?? []).length, 1);
      assert.doesNotMatch(html, /Secondary parent error/);
      assert.doesNotMatch(html, /550e8400-e29b-41d4-a716/);
      assert.doesNotMatch(html, /Sai Projection|KH999999|Projection Mồ Côi/);
      assert.doesNotMatch(html, /Chưa liên kết/);
      assert.doesNotMatch(html, /Khách hàng mới<\/span>/);
      assert.match(html, /<button[^>]*disabled=""[^>]*type="submit"/);
    }

    const busyHtml = render(
      React.createElement(CustomerAssignmentModal, {
        shipment: sampleLinkedShipment,
        selectedCustomer: activeCustomerB,
        confirmation: {
          shipmentId: "ship-2",
          expectedCustomerId: "cust-1",
          targetCustomerId: "cust-2",
        },
        onConfirmationChange() {},
        busy: true,
        errorMessage: "Không thể cập nhật liên kết khách hàng.",
        picker: React.createElement("div"),
        onClose() {},
        onSubmit() {},
      }),
    );
    assert.match(busyHtml, /Đang cập nhật\.\.\./);
    assert.match(
      busyHtml,
      /role="alert"[^>]*>.*Không thể cập nhật liên kết khách hàng\./s,
    );

    const cellHtml = render(
      React.createElement(CustomerCell, {
        row: { ...sampleUnlinkedShipment, status: "to_origin" },
        menuId: "menu-1",
        assignmentDescriptionId: "desc-1",
        expanded: false,
        onOpen() {},
        assignmentDisabled: true,
        onAssignCustomer() {},
      }),
    );
    assert.match(
      cellHtml,
      /<button[^>]*disabled=""[^>]*>.*Gắn khách hàng/s,
      "CustomerCell must respect assignmentDisabled",
    );
  });

  it("NEXORA-080 Task 04: CustomerCell admission & invalid-projection safety + CustomerAssignmentModal recovery contract", () => {
    const { CustomerCell } = loadComponent(
      new URL("../features/retail-packages/CustomerCell.tsx", import.meta.url),
    );
    const { CustomerAssignmentModal } = loadComponent(
      new URL(
        "../features/retail-packages/CustomerAssignmentModal.tsx",
        import.meta.url,
      ),
    );

    const shipUuidA = "10000000-0000-4000-8000-000000000010";
    const shipUuidB = "10000000-0000-4000-8000-000000000011";
    const custUuidA = "00000000-0000-4000-8000-000000000125";
    const custUuidB = "00000000-0000-4000-8000-000000000126";

    const enabledUnlinked = render(
      React.createElement(CustomerCell, {
        row: {
          ...sampleUnlinkedShipment,
          id: shipUuidA,
          customerId: null,
          customer: null,
        },
        menuId: "m1",
        assignmentDescriptionId: "d1",
        expanded: false,
        assignmentDisabled: false,
        onOpen() {},
        onAssignCustomer() {},
      }),
    );
    assert.match(enabledUnlinked, /<button[^>]*>.*Gắn khách hàng/s);
    assert.doesNotMatch(enabledUnlinked, /disabled=""/);
    assert.doesNotMatch(enabledUnlinked, /Chưa triển khai/);

    const enabledLinked = render(
      React.createElement(CustomerCell, {
        row: {
          ...sampleLinkedShipment,
          id: shipUuidB,
          customerId: custUuidA,
          customer: {
            id: custUuidA,
            code: "KH000125",
            name: "Nguyễn Thị Lan",
            status: "ACTIVE",
          },
        },
        menuId: "m2",
        assignmentDescriptionId: "d1",
        expanded: false,
        assignmentDisabled: false,
        onOpen() {},
        onAssignCustomer() {},
      }),
    );
    const pencilBtn = enabledLinked.match(
      /<button[^>]*aria-label="Thay đổi khách hàng liên kết cho kiện[^"]*"[^>]*>/,
    )?.[0];
    assert.ok(pencilBtn);
    assert.doesNotMatch(pencilBtn, /disabled=""/);
    assert.doesNotMatch(enabledLinked, /Chưa triển khai/);

    const nonUuidRow = render(
      React.createElement(CustomerCell, {
        row: { ...sampleUnlinkedShipment, id: "not-a-uuid" },
        menuId: "m3",
        assignmentDescriptionId: "d1",
        expanded: false,
        assignmentDisabled: false,
        onOpen() {},
        onAssignCustomer() {},
      }),
    );
    assert.match(nonUuidRow, /<button[^>]*disabled=""[^>]*>.*Gắn khách hàng/s);

    for (const badRow of [
      {
        ...sampleLinkedShipment,
        id: shipUuidA,
        customerId: custUuidA,
        customer: null,
      },
      {
        ...sampleLinkedShipment,
        id: shipUuidA,
        customerId: custUuidA,
        customer: {
          id: custUuidB,
          code: "KH000126",
          name: "Trần Hoàng Long",
          status: "ACTIVE",
        },
      },
      {
        ...sampleUnlinkedShipment,
        id: shipUuidA,
        customerId: null,
        customer: {
          id: custUuidA,
          code: "KH000125",
          name: "Nguyễn Thị Lan",
          status: "ACTIVE",
        },
      },
    ]) {
      const badHtml = render(
        React.createElement(CustomerCell, {
          row: badRow,
          menuId: "m4",
          assignmentDescriptionId: "d1",
          expanded: false,
          assignmentDisabled: false,
          onOpen() {},
          onAssignCustomer() {},
        }),
      );
      assert.match(badHtml, /data-customer-projection="inconsistent"/);
      assert.match(badHtml, /Chưa xác minh được khách hàng/);
      assert.doesNotMatch(badHtml, /Chưa liên kết/);
      assert.doesNotMatch(badHtml, /href="\/customers\//);
      assert.doesNotMatch(badHtml, /Mở menu thao tác khách hàng/);
      assert.doesNotMatch(badHtml, /Gắn khách hàng|Thay đổi khách hàng/);
    }

    const submitLockedHtml = render(
      React.createElement(CustomerAssignmentModal, {
        shipment: {
          ...sampleLinkedShipment,
          id: shipUuidB,
          customerId: custUuidA,
          customer: {
            id: custUuidA,
            code: "KH000125",
            name: "Nguyễn Thị Lan",
            status: "ACTIVE",
          },
        },
        selectedCustomer: {
          id: custUuidB,
          code: "KH000126",
          name: "Trần Hoàng Long",
          status: "ACTIVE",
        },
        confirmation: {
          shipmentId: shipUuidB,
          expectedCustomerId: custUuidA,
          targetCustomerId: custUuidB,
        },
        submitAllowed: false,
        onConfirmationChange() {},
        picker: React.createElement("div", { "data-picker-ok": "1" }),
        onClose() {},
        onSubmit() {},
      }),
    );
    assert.match(submitLockedHtml, /data-picker-ok="1"/);
    assert.match(submitLockedHtml, /<button[^>]*disabled=""[^>]*type="submit"/);

    const nullShipmentHtml = render(
      React.createElement(CustomerAssignmentModal, {
        shipment: null,
        selectedCustomer: null,
        confirmation: null,
        onConfirmationChange() {},
        errorMessage: "Không thể tải dữ liệu đối chiếu.",
        recoveryAction: { label: "Tải lại dữ liệu", onClick() {} },
        picker: React.createElement("div", { "data-should-not-render": "1" }),
        onClose() {},
        onSubmit() {},
      }),
    );
    assert.match(nullShipmentHtml, /role="alert"/);
    assert.match(nullShipmentHtml, /Không thể tải dữ liệu đối chiếu\./);
    assert.doesNotMatch(nullShipmentHtml, /data-should-not-render/);
    assert.doesNotMatch(nullShipmentHtml, /<button[^>]*type="submit"/);
    assert.match(
      nullShipmentHtml,
      /<button[^>]*type="button"[^>]*>Tải lại dữ liệu<\/button>/,
    );
    assert.match(
      nullShipmentHtml,
      /<button[^>]*type="button"[^>]*>Đóng<\/button>/,
    );
  });
});
