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
test("Create renders nine named fields and orders visible actions separately from native submitters", () => {
  const markup = renderDrawer();
  const fields = [
    ...markup.matchAll(/<(?:input|textarea)\b[^>]*\bname="([^"]+)"[^>]*>/g),
  ];
  assert.deepEqual(
    fields.map(([, name]) => name),
    [
      "name",
      "phone",
      "email",
      "note",
      "label",
      "recipientName",
      "recipientPhone",
      "countryCode",
      "addressText",
    ],
  );
  assert.deepEqual(
    fields
      .filter(([tag]) => /\srequired(?:=""|\s|>)/.test(tag))
      .map(([, name]) => name),
    ["name", "phone", "countryCode", "addressText"],
  );
  const country = fields.find(([, name]) => name === "countryCode")[0];
  assert.match(country, /\bvalue="VN"/);
  assert.match(country, /\bmaxLength="2"/i);
  assert.doesNotMatch(country, /\s(?:readonly|disabled)(?:=|\s|>)/i);

  const footer = markup.match(/<footer\b[^>]*>([\s\S]*?)<\/footer>/)?.[1] ?? "";
  const actions = [...footer.matchAll(/<button\b([^>]*)>([^<]*)<\/button>/g)];
  const visible = actions.filter(
    ([, attrs]) => !/\shidden(?:=""|\s|$)/.test(attrs),
  );
  assert.deepEqual(
    visible.map(([, , label]) => label),
    ["Hủy", "Tạo và xem hồ sơ", "Tạo khách hàng"],
  );
  assert.deepEqual(
    actions
      .filter(([, attrs]) => /\btype="submit"/.test(attrs))
      .map(([, attrs, label]) => [label, /\bvalue="open"/.test(attrs)]),
    [
      ["Tạo khách hàng", false],
      ["", true],
    ],
  );
  assert.match(actions.at(-1)?.[1] ?? "", /\shidden(?:=""|\s|$)/);
});
test("Edit retains its own native submit and field scope", () => {
  const markup = renderDrawer({
    id: "id",
    code: "KH1",
    name: "Customer",
    phone: "0912345678",
    status: "ACTIVE",
  });
  assert.doesNotMatch(markup, /Tạo và xem hồ sơ|name="recipientName"/);
  assert.match(markup, /type="submit"[^>]*>Lưu khách hàng<\/button>/);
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
        createCustomer: true,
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
