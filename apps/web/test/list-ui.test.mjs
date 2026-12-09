import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadComponent, React, render } from "./helpers/render-component.mjs";
const { ListCommandDeck } = loadComponent(
  new URL("../components/list/ListCommandDeck.tsx", import.meta.url),
);
const { ListToolbar } = loadComponent(
  new URL("../components/list/ListToolbar.tsx", import.meta.url),
);
const { ListPaginationFooter } = loadComponent(
  new URL("../components/list/ListPaginationFooter.tsx", import.meta.url),
);
const { CustomerTable } = loadComponent(
  new URL("../features/customers/CustomerTable.tsx", import.meta.url),
);

test("ListCommandDeck owns stable heading and neutral slots without leaking props", () => {
  const slot = (name) =>
    React.createElement("span", { "data-fixture-slot": name }, name);
  const html = render(
    React.createElement(ListCommandDeck, {
      title: "Synthetic",
      titleId: "heading",
      icon: slot("icon"),
      ariaLabel: "Deck",
      actions: slot("actions"),
      tabs: slot("tabs"),
      toolbar: React.createElement(ListToolbar, {
        start: slot("search"),
        end: slot("refresh"),
      }),
      filters: slot("filters"),
    }),
  );
  assert.match(html, /<section[^>]*aria-label="Deck"/);
  assert.match(html, /<h1 id="heading" tabindex="-1">Synthetic<\/h1>/);
  for (const name of [
    "icon",
    "actions",
    "tabs",
    "search",
    "refresh",
    "filters",
  ])
    assert.match(html, new RegExp(`data-fixture-slot="${name}"`));
  assert.doesNotMatch(
    html,
    /ariaLabel=|titleId=|actions=|start=|end=|role="alert"/,
  );
  assert.match(html, /data-list-toolbar/);
  assert.equal((html.match(/<h1/g) || []).length, 1);
  const footer = render(
    React.createElement(ListPaginationFooter, null, slot("navigation")),
  );
  assert.match(footer, /^<footer[^>]*data-list-pagination-footer/);
  assert.match(footer, /data-fixture-slot="navigation"/);
});
test("Shared list layout owns spacing and table visuals while features retain geometry", () => {
  const layout = readFileSync(
    new URL("../components/list/ListLayout.module.css", import.meta.url),
    "utf8",
  );
  const table = readFileSync(
    new URL("../components/list/ListTable.module.css", import.meta.url),
    "utf8",
  );
  for (const selector of ["titleRow", "toolbar", "pagination"])
    assert.match(
      layout,
      new RegExp(
        `\\.${selector}\\s*\\{[^}]*padding:\\s*var\\(--space-3\\) var\\(--space-4\\)`,
      ),
    );
  assert.match(table, /padding:\s*var\(--space-2\) var\(--space-3\)/);
  assert.match(
    table,
    /\.row:hover\s*\{[^}]*--_list-row-background:\s*var\(--color-surface-subtle\)/,
  );
  assert.match(table, /prefers-reduced-motion/);
  assert.doesNotMatch(table, /customer|shipment|80px|144px|column|onQuery/);
});
test("Customer sticky header, data and five skeletons share registry-derived identities", () => {
  const base = {
    rows: [],
    loading: true,
    filtered: false,
    onEdit() {},
    onClear() {},
    onRetry() {},
  };
  const loading = render(React.createElement(CustomerTable, base));
  assert.match(loading, /--_customer-selection-width:44px/);
  for (const [id, cls] of [
    ["selection", "stickySelection"],
    ["customer", "stickyCustomer"],
  ]) {
    assert.match(
      loading,
      new RegExp(`<th[^>]*data-column="${id}"[^>]*class="[^"]*${cls}[^"]*"`),
    );
    assert.equal(
      (
        loading.match(
          new RegExp(
            `<td[^>]*data-column="${id}"[^>]*class="[^"]*${cls}[^"]*"`,
            "g",
          ),
        ) || []
      ).length,
      5,
    );
  }
  const row = {
    id: "synthetic",
    code: "KH1",
    name: "Synthetic",
    phone: "+84900000001",
    email: null,
    note: null,
    status: "ACTIVE",
    statusLabel: "Đang hoạt động",
    createdAt: "2026-11-20T00:00:00Z",
    updatedAt: "2026-11-20T00:00:00Z",
  };
  const ready = render(
    React.createElement(CustomerTable, {
      ...base,
      rows: [row],
      loading: false,
    }),
  );
  assert.match(ready, /data-column="selection" class="stickySelection /);
  assert.match(ready, /data-column="customer" class="stickyCustomer"/);
  assert.equal((ready.match(/href="\/customers\/synthetic"/g) || []).length, 1);
  assert.match(ready, /aria-label="Sửa KH1"/);
  assert.match(ready, /aria-label="Tạm ngừng hoạt động KH1"/);
});

test("Customer actual layout effect measures, ignores hidden zero and disconnects its observer", async () => {
  const { createRequire } = await import("node:module");
  const { runInNewContext } = await import("node:vm");
  const { default: ts } = await import("typescript");
  const require = createRequire(new URL("../package.json", import.meta.url));
  const file = new URL(
    "../features/customers/CustomerTable.tsx",
    import.meta.url,
  );
  const columns = await import("../features/customers/columns.ts");
  for (const available of [true, false]) {
    const effects = [],
      writes = [],
      observers = [];
    let width = 44.234375;
    const cell = { getBoundingClientRect: () => ({ width }) };
    const table = {
      querySelector: (selector) => {
        assert.equal(selector, 'th[data-column="selection"]');
        return cell;
      },
      style: { setProperty: (name, value) => writes.push([name, value]) },
    };
    class Observer {
      constructor(callback) {
        this.callback = callback;
        observers.push(this);
      }
      observe(target) {
        this.target = target;
      }
      disconnect() {
        this.disconnected = true;
      }
    }
    const module = { exports: {} };
    const output = ts.transpileModule(readFileSync(file, "utf8"), {
      fileName: file.pathname,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText;
    runInNewContext(output, {
      module,
      exports: module.exports,
      ResizeObserver: available ? Observer : undefined,
      require(name) {
        if (name === "react")
          return {
            ...React,
            useRef: () => ({ current: table }),
            useId: () => "fixture-description",
            useLayoutEffect: (effect) => effects.push(effect),
          };
        if (name.endsWith(".css"))
          return new Proxy(
            {},
            { get: (_, key) => (key === "__esModule" ? false : String(key)) },
          );
        if (name === "../../components/list/list-loading.ts")
          return loadComponent(
            new URL("../components/list/list-loading.ts", import.meta.url),
          );
        if (name === "./columns.ts") return columns;
        // This harness isolates the native sticky measurement effect outside React.
        if (name === "./customer-table-model.ts")
          return {
            useCustomerTable: () => ({
              columns: columns.customerColumns,
              rows: [],
            }),
          };
        if (name === "./Feedback.tsx")
          return loadComponent(
            new URL("../features/customers/Feedback.tsx", import.meta.url),
          );
        if (name === "@nexora/ui")
          return loadComponent(
            new URL("../../../packages/ui/src/index.tsx", import.meta.url),
          );
        return require(name);
      },
    });
    module.exports.CustomerTable({
      rows: [],
      loading: false,
      filtered: false,
      onEdit() {},
      onClear() {},
      onRetry() {},
    });
    assert.equal(effects.length, 1);
    const cleanup = effects[0]();
    assert.deepEqual(writes, [["--_customer-selection-width", "44.234375px"]]);
    if (available) {
      assert.equal(observers.length, 1);
      assert.equal(observers[0].target, cell);
      width = 110.5;
      observers[0].callback();
      assert.deepEqual(writes.at(-1), [
        "--_customer-selection-width",
        "110.5px",
      ]);
      width = 0;
      observers[0].callback();
      assert.equal(
        writes.length,
        2,
        "hidden layout cannot replace the accepted positive width",
      );
    }
    cleanup();
    if (available) assert.equal(observers[0].disconnected, true);
    else
      assert.equal(
        observers.length,
        0,
        "no unsupported observer is constructed",
      );
  }
});
