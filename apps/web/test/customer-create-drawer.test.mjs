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
    ...markup.matchAll(/<(?:input|textarea)\b[^>]*\bname="([^"]+)"/g),
  ].map((m) => m[1]);
  assert.deepEqual(fields, [
    "name",
    "phone",
    "email",
    "note",
    "label",
    "recipientName",
    "recipientPhone",
    "countryCode",
    "addressText",
  ]);
  assert.match(markup, /<dialog[^>]*createOverlay/);
  assert.match(
    markup,
    /<footer[^>]*>[\s\S]*?type="button"[^>]*>Hủy<\/button>[\s\S]*?type="button"[^>]*>Tạo và xem hồ sơ<\/button>[\s\S]*?type="submit"[^>]*>Tạo khách hàng<\/button>[\s\S]*?<button(?=[^>]*type="submit")(?=[^>]*value="open")(?=[^>]*hidden)[^>]*><\/button>/,
  );
});
test("Edit retains its own native submit and presentation", () => {
  const markup = renderDrawer({
    id: "id",
    code: "KH1",
    name: "Customer",
    phone: "0912345678",
    status: "ACTIVE",
  });
  assert.doesNotMatch(
    markup,
    /createOverlay|Tạo và xem hồ sơ|name="recipientName"/,
  );
  assert.match(markup, /type="submit"[^>]*>Lưu khách hàng<\/button>/);
});
