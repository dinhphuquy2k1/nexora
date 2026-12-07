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
