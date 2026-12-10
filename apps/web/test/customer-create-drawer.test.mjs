import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadComponent, React, render } from "./helpers/render-component.mjs";

const require = createRequire(import.meta.url);
const {
  AppRouterContext,
} = require("next/dist/shared/lib/app-router-context.shared-runtime.js");
const cache = new Map();
const { CustomerDrawer } = loadComponent(
  new URL("../features/customers/CustomerDrawers.tsx", import.meta.url),
  cache,
);
const { ToastProvider } = loadComponent(
  new URL("../../../packages/ui/src/index.tsx", import.meta.url),
  cache,
);
function renderDrawer(customer) {
  return render(
    React.createElement(
      AppRouterContext.Provider,
      { value: {} },
      React.createElement(
        ToastProvider,
        null,
        React.createElement(CustomerDrawer, { customer }),
      ),
    ),
  );
}
test("Create has three visible required fields, optional details and one native submit", () => {
  const markup = renderDrawer();
  const fields = [
    ...markup.matchAll(/<(?:input|textarea)\b[^>]*\bname="([^"]+)"[^>]*>/g),
  ];
  assert.deepEqual(
    fields.map(([, name]) => name),
    [
      "name",
      "phone",
      "countryCode",
      "addressText",
      "email",
      "note",
      "recipientName",
      "recipientPhone",
    ],
  );
  assert.deepEqual(
    fields
      .filter(([tag]) => /\srequired(?:=""|\s|>)/.test(tag))
      .map(([, name]) => name),
    ["name", "phone", "addressText"],
  );
  const country = fields.find(([, name]) => name === "countryCode")[0];
  assert.match(country, /\btype="hidden"/);
  assert.match(country, /\bvalue="VN"/);
  assert.match(markup, /aria-expanded="false"[^>]*aria-controls="([^"]+)"/);
  for (const option of [
    "Nhà riêng",
    "Cửa hàng",
    "Kho hàng",
    "Văn phòng",
    "Khác",
  ])
    assert.match(
      markup,
      new RegExp(
        `<button(?=[^>]*type="button")(?=[^>]*aria-pressed="false")[^>]*>${option}</button>`,
      ),
    );
  const footer = markup.match(/<footer\b[^>]*>([\s\S]*?)<\/footer>/)?.[1] ?? "";
  assert.deepEqual(
    [...footer.matchAll(/<button\b([^>]*)>([^<]*)<\/button>/g)].map(
      ([, attrs, label]) => [label, /type="submit"/.test(attrs)],
    ),
    [
      ["Hủy", false],
      ["Tạo khách hàng", true],
    ],
  );
  assert.doesNotMatch(markup, /noValidate|Tạo và xem hồ sơ/i);
});

test("Edit uses native status choices, the optional profile fields, and independent-address guidance", () => {
  const markup = renderDrawer({
    id: "id",
    code: "KH1",
    name: "Customer",
    phone: "0912345678",
    email: "person@example.test",
    status: "ACTIVE",
    addresses: [
      {
        id: "address",
        isDefault: true,
        label: "Nhà riêng",
        addressText: "Địa chỉ đã lưu",
      },
    ],
  });
  assert.match(markup, /Cập nhật thông tin khách hàng\./);
  assert.match(markup, /<legend[^>]*>Trạng thái khách hàng<\/legend>/);
  assert.match(
    markup,
    /<input(?=[^>]*type="radio")(?=[^>]*name="status")(?=[^>]*checked="")(?=[^>]*value="ACTIVE")/,
  );
  assert.match(
    markup,
    /<input(?=[^>]*type="radio")(?=[^>]*name="status")(?=[^>]*value="INACTIVE")/,
  );
  assert.match(markup, /Có thông tin/);
  assert.match(markup, /Email và ghi chú khách hàng/);
  assert.match(markup, /Thông tin địa chỉ được quản lý riêng/);
  assert.doesNotMatch(markup, /Địa chỉ đã lưu|Mở hồ sơ để quản lý địa chỉ/);
  assert.doesNotMatch(
    renderDrawer({
      id: "id",
      code: "KH1",
      name: "Customer",
      phone: "0912345678",
      status: "INACTIVE",
    }),
    /Có thông tin/,
  );
  assert.match(markup, /aria-expanded="false"/);
  assert.doesNotMatch(
    markup,
    /Tạo và xem hồ sơ|name="recipientName"|name="addressText"/,
  );
  assert.match(markup, /type="submit"[^>]*>Lưu khách hàng<\/button>/);
});

test("Toast action is opt-in and renders alongside the existing live status", () => {
  const { Toast } = loadComponent(
    new URL("../../../packages/ui/src/Toast.tsx", import.meta.url),
    cache,
  );
  const normal = { id: "normal", tone: "success", message: "Đã lưu thay đổi." };
  const renderToast = (notification) =>
    render(React.createElement(Toast, { notification, dismiss() {} }));
  assert.doesNotMatch(renderToast(normal), /<a\b|data-toast-action/);
  assert.match(
    renderToast({
      ...normal,
      action: React.createElement(
        "a",
        { href: "/customers/fixture-id" },
        "Xem hồ sơ",
      ),
    }),
    /<p[^>]*role="status"[^>]*>Đã lưu thay đổi\.<\/p>.*<a href="\/customers\/fixture-id">Xem hồ sơ<\/a>/,
  );
});

test("Create field help describes each invalid input independently", () => {
  const { CustomerProfileFields } = loadComponent(
    new URL("../features/customers/CustomerProfileFields.tsx", import.meta.url),
    cache,
  );
  const { AddressForm } = loadComponent(
    new URL("../features/customers/AddressForm.tsx", import.meta.url),
    cache,
  );
  const feedback = {
    idPrefix: "create-test",
    errors: {
      phone: "Kiểm tra số khách hàng.",
      recipientPhone: "Kiểm tra số người nhận.",
    },
  };
  const markup = render(
    React.createElement(
      React.Fragment,
      null,
      React.createElement(CustomerProfileFields, {
        value: { name: "12312", phone: "3123123", email: "", note: "" },
        feedback,
      }),
      React.createElement(AddressForm, {
        value: {
          label: "",
          recipientName: "",
          recipientPhone: "12321",
          countryCode: "VN",
          addressText: "",
        },
        section: "optional",
        feedback,
      }),
    ),
  );
  for (const [name, value, message] of [
    ["phone", "3123123", "Kiểm tra số khách hàng."],
    ["recipientPhone", "12321", "Kiểm tra số người nhận."],
  ]) {
    const input = [...markup.matchAll(/<input\b[^>]*>/g)].find(([tag]) =>
      tag.includes(`name="${name}"`),
    )?.[0];
    assert.ok(input?.includes(`value="${value}"`));
    assert.ok(input.includes('aria-invalid="true"'));
    assert.ok(input.includes(`aria-describedby="create-test-${name}"`));
    assert.ok(markup.includes(`id="create-test-${name}"`));
    assert.ok(markup.includes(message));
  }
});

test("opening either stored status never presents an unsaved deactivation", () => {
  for (const status of ["ACTIVE", "INACTIVE"]) {
    const markup = renderDrawer({
      id: "id",
      code: "KH1",
      name: "Customer",
      phone: "0912345678",
      status,
    });
    assert.match(markup, /<div role="status" aria-atomic="true"><\/div>/);
    assert.match(markup, /type="submit"[^>]*>Lưu khách hàng<\/button>/);
    assert.doesNotMatch(
      markup,
      /Thay đổi chưa được lưu|Lưu và ngừng hoạt động/,
    );
  }
});
