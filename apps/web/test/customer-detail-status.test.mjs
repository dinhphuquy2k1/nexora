import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { loadComponent, React, render } from "./helpers/render-component.mjs";

// Only the accepted read result is controlled. Actual page, badges, mutation
// hook, ToastProvider and React SSR execute through the existing loader cache.
function renderDetail(status, statusLabel, overrides = {}) {
  const customer = {
    id: "customer",
    code: "KH000001",
    name: "Synthetic customer",
    phone: "+84912345678",
    email: null,
    note: null,
    status,
    statusLabel,
    createdAt: "2026-10-26T00:00:00Z",
    updatedAt: "2026-10-26T00:00:00Z",
    addresses: [],
    ...overrides,
  };
  const cache = new Map([
    [
      fileURLToPath(
        new URL("../features/customers/useCustomerRead.ts", import.meta.url),
      ),
      {
        exports: {
          useCustomerRead: () => ({
            data: customer,
            loading: false,
            denied: false,
            outcome: "success",
            settledId: 1,
            requestId: 1,
            refresh() {},
            deny() {},
          }),
        },
      },
    ],
  ]);
  const { CustomerDetailPage } = loadComponent(
    new URL("../features/customers/CustomerDetailPage.tsx", import.meta.url),
    cache,
  );
  const { ToastProvider } = loadComponent(
    new URL("../../../packages/ui/src/index.tsx", import.meta.url),
    cache,
  );
  return render(
    React.createElement(
      ToastProvider,
      null,
      React.createElement(CustomerDetailPage, { id: customer.id }),
    ),
  );
}

for (const status of ["ACTIVE", "INACTIVE"]) {
  for (const label of ["API detail label", ""]) {
    test(`Detail hero uses the API label ${JSON.stringify(label)} for ${status}`, () => {
      const html = renderDetail(status, label);
      const badges = [
        ...html.matchAll(
          /<span class="[^"]*statusChip [^"]*">(.*?)<\/span><\/span>/gs,
        ),
      ];
      assert.equal(
        badges.length,
        1,
        "render the canonical status only in the hero",
      );
      const tone = status === "ACTIVE" ? "Active" : "Inactive";
      for (const [badge] of badges) {
        assert.ok(badge.includes(`<span>${label}</span>`));
        assert.match(
          badge,
          new RegExp(
            `badge ${status === "ACTIVE" ? "good" : "bad"} statusChip`,
          ),
        );
        assert.match(badge, new RegExp(`statusChip${tone}`));
        assert.match(badge, new RegExp(`chipDot${tone}`));
      }
      assert.doesNotMatch(html, /Đang hoạt động|Ngừng hoạt động/);
    });
  }
}

test("Detail composes real contact, one profile action and distinctly named persisted addresses", () => {
  const address = (id, isDefault) => ({
    id,
    isDefault,
    label: "Kho trùng nhãn",
    recipientName: "Người nhận tổng hợp",
    recipientPhone: "+84900000001",
    addressText: "Địa chỉ tổng hợp",
    countryCode: "VN",
    createdAt: "2026-10-27T02:00:00Z",
  });
  const html = renderDetail("ACTIVE", "API label", {
    code: "KH123456",
    name: "Trần Minh An",
    email: "contact@example.test",
    note: "Ghi chú thật tổng hợp",
    addresses: [address("record-b", false), address("record-a", true)],
  });
  assert.equal((html.match(/Sửa thông tin khách hàng/g) ?? []).length, 1);
  assert.match(html, /THÔNG TIN LIÊN HỆ &amp; HỒ SƠ/);
  assert.match(
    html,
    /<a(?=[^>]*href="\/customers")(?=[^>]*aria-label="Quay lại danh sách khách hàng")[^>]*>.*<span>Quay lại<\/span><\/a>/,
  );
  assert.match(html, />TA<\/div>/);
  assert.match(html, /<h1[^>]*>Trần Minh An<\/h1>/);
  assert.match(html, /KH123456/);
  assert.match(html, /contact@example\.test/);
  assert.match(html, /Ghi chú thật tổng hợp/);
  assert.equal((html.match(/<dt>/g) ?? []).length, 4);
  assert.match(html, /2 địa chỉ/);
  assert.doesNotMatch(
    html,
    /Liên kết chia sẻ|Kiện hàng|Sao chép thông tin nhận hàng|Thao tác khác/i,
  );
  assert.match(
    html,
    /data-address-id="record-b".*Sửa địa chỉ Kho trùng nhãn \(1\).*data-address-id="record-a".*Sửa địa chỉ Kho trùng nhãn \(2\)/s,
  );
  assert.equal((html.match(/MẶC ĐỊNH/g) ?? []).length, 1);
  assert.equal((html.match(/>Đặt làm mặc định<\/span>/g) ?? []).length, 1);
  assert.match(html, /Ngày thêm: 27\/10\/2026/);
});

test("Detail preserves empty and legacy no-default presentations", () => {
  const blank = renderDetail("ACTIVE", "API label");
  assert.match(blank, /Khách hàng chưa có địa chỉ nhận hàng/);
  assert.match(blank, /Chưa có ghi chú nội bộ cho khách hàng này/);
  assert.doesNotMatch(blank, /MẶC ĐỊNH|data-address-id/);
  const legacy = renderDetail("ACTIVE", "API label", {
    addresses: [
      {
        id: "record",
        label: null,
        recipientName: "Người nhận tổng hợp",
        recipientPhone: "+84900000001",
        addressText: "Địa chỉ tổng hợp",
        countryCode: "GB",
        isDefault: false,
      },
    ],
  });
  assert.match(legacy, /Chưa có địa chỉ mặc định/);
  assert.match(legacy, /Không thể xóa địa chỉ cuối cùng/);
  assert.match(
    legacy,
    /<button(?=[^>]*disabled)(?=[^>]*aria-label="Xóa địa chỉ Địa chỉ nhận hàng \(1\)")/,
  );
  assert.match(legacy, /Quốc gia: GB/);
  assert.doesNotMatch(legacy, /MẶC ĐỊNH|Ngày thêm/);
});

test("all address buttons identify the persisted card, including duplicate and unnamed addresses", () => {
  const addresses = [
    "Cửa hàng",
    "Kho hàng",
    "Kho hàng",
    null,
    null,
    "Kho hàng (2)",
    "Kho  hàng",
  ].map((label, index) => ({
    id: "stored-" + index,
    label,
    isDefault: index === 0,
    recipientName: "Người nhận tổng hợp",
    recipientPhone: "+84900000001",
    addressText: "Địa chỉ tổng hợp",
    countryCode: "VN",
  }));
  const html = renderDetail("ACTIVE", "API label", { addresses });
  const cards = [
    ...html.matchAll(
      /<article[^>]*data-address-id="([^"]+)"[^>]*>(.*?)<\/article>/gs,
    ),
  ];
  assert.deepEqual(
    cards.map(([, id]) => id),
    addresses.map((a) => a.id),
  );
  const targets = [
    "Cửa hàng",
    "Kho hàng (2, 2)",
    "Kho hàng (3)",
    "Địa chỉ nhận hàng (4)",
    "Địa chỉ nhận hàng (5)",
    "Kho hàng (2)",
    "Kho hàng (7)",
  ];
  for (const [index, [, , markup]] of cards.entries()) {
    const labels = [
      ...markup.matchAll(/<button[^>]*aria-label="([^"]+)"/g),
    ].map(([, name]) => name);
    assert.deepEqual(labels, [
      ...(index === 0 ? [] : [`Đặt làm mặc định: ${targets[index]}`]),
      `Sửa địa chỉ ${targets[index]}`,
      `Xóa địa chỉ ${targets[index]}`,
    ]);
  }
});
