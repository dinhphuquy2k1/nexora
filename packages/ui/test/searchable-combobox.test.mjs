import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  loadComponent,
  React,
  render,
} from "../../../scripts/test-helpers/render-component.mjs";

const uiRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ui = () => loadComponent(new URL("../src/index.tsx", import.meta.url));

test("AC02/AC03: SearchableCombobox exports from @nexora/ui without Base UI leakage or domain coupling", () => {
  const pkg = JSON.parse(readFileSync(resolve(uiRoot, "package.json"), "utf8"));
  assert.equal(pkg.dependencies["@base-ui/react"], "1.9.0");
  assert.equal(pkg.dependencies["lucide-react"], "0.546.0");

  const exports = ui();
  assert.equal(typeof exports.SearchableCombobox, "function");
  assert.equal(
    exports.Combobox,
    undefined,
    "must not re-export Base UI namespace",
  );
  assert.equal(typeof exports.Button, "function");
  assert.equal(typeof exports.SearchInput, "function");
  assert.equal(typeof exports.Overlay, "function");

  for (const rel of [
    "src/SearchableCombobox.tsx",
    "src/SearchableCombobox.module.css",
    "src/useComboboxLoadMore.ts",
  ]) {
    const abs = resolve(uiRoot, rel);
    assert.equal(existsSync(abs), true, `${rel} must exist`);
    const content = readFileSync(abs, "utf8");
    assert.doesNotMatch(
      content,
      /@nexora\/sdk|apps\/web|apps\/api|customer|shipment|uniship/i,
      `${rel} must remain domain and transport agnostic`,
    );
  }
});

test("AC05/AC06/AC-OS: SearchableCombobox.module.css uses canonical size tokens and Base UI positioning variables without raw colors, !important, or hardcoded 48px options", () => {
  const css = readFileSync(
    resolve(uiRoot, "src/SearchableCombobox.module.css"),
    "utf8",
  );
  const tsx = readFileSync(
    resolve(uiRoot, "src/SearchableCombobox.tsx"),
    "utf8",
  );
  assert.match(css, /--anchor-width/);
  assert.match(css, /--available-height/);
  assert.match(css, /--available-width/);
  assert.match(css, /--control-size-default/);
  assert.match(css, /--control-size-medium/);
  assert.match(css, /--control-size-large/);
  assert.match(css, /--control-radius/);
  assert.match(
    css,
    /\.option\s*\{[^}]*min-height:\s*var\(--control-size-default\)/s,
  );
  assert.match(
    css,
    /\.option\[data-size="medium"\]\s*\{[^}]*min-height:\s*var\(--control-size-medium\)/s,
  );
  assert.match(
    css,
    /\.option\[data-size="large"\]\s*\{[^}]*min-height:\s*var\(--control-size-large\)/s,
  );
  assert.doesNotMatch(
    css,
    /\.option\s*\{[^}]*min-height:\s*48px/s,
    "must not hardcode 48px on .option",
  );
  assert.doesNotMatch(
    css,
    /\.option(?:\[[^\]]*\])?\s*\{[^}]*(?:^|;\s*)(?:height|max-height)\s*:/ms,
    "option must not impose fixed height or max-height",
  );
  assert.doesNotMatch(
    css,
    /--_control-/,
    "must not reference or declare private Controls.module.css tokens",
  );
  assert.match(
    css,
    /\.label\s*\{[^}]*font-weight:\s*var\(--font-weight-medium\)/s,
    ".label must match canonical Form Label medium weight token",
  );
  assert.match(
    css,
    /\.endControls \.clear svg,\s*\.endControls \.triggerIcon svg\s*\{[^}]*width:\s*var\(--_combobox-icon\)/s,
    "clear and trigger SVG icons must consume --icon-control-* tokens",
  );
  assert.match(
    css,
    /\.itemIndicator svg\s*\{[^}]*width:\s*var\(--icon-control-default\)/s,
    "selected indicator must consume --icon-control-* tokens",
  );
  assert.match(
    css,
    /\.field\s*\{[^}]*--_combobox-icon:\s*var\(--icon-control-default\)/s,
  );
  assert.match(
    css,
    /\.field\[data-size="medium"\]\s*\{[^}]*--_combobox-icon:\s*var\(--icon-control-medium\)/s,
  );
  assert.match(
    css,
    /\.field\[data-size="large"\]\s*\{[^}]*--_combobox-icon:\s*var\(--icon-control-large\)/s,
  );
  for (const stateRule of [
    /\.option\[data-highlighted\]:not\(\[data-disabled\]\):not\(\[data-selected\]\)/,
    /\.option\[data-selected\]:not\(\[data-disabled\]\)/,
    /\.option\[data-keyboard-highlighted\]:not\(\[data-disabled\]\)/,
    /\.option\[data-disabled\]:not\(\[data-selected\]\)/,
    /\.option\[data-selected\]\[data-disabled\]/,
  ]) {
    assert.match(
      css,
      stateRule,
      `must explicitly style option state ${stateRule}`,
    );
  }
  assert.doesNotMatch(
    css,
    /\.retryButton|\.footerAction|\.footerRetry/,
    "must reuse Shared Button without duplicated local button CSS",
  );
  assert.match(
    tsx,
    /<Combobox\.Item[^>]*data-size=\{size\}[^>]*render=\{/s,
    "Combobox.Item must propagate data-size and use Base UI render callback for ComboboxOptionState",
  );
  assert.match(
    tsx,
    /import\s+\{\s*Button,\s*buttonClassName,\s*type ControlSize\s*\}\s+from\s+"\.\/Controls"/,
    "must reuse Button directly from ./Controls",
  );
  assert.doesNotMatch(css, /!important/);
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b|rgba?\(/);
});

const sampleItems = [
  { id: "id-1", label: "Nguyễn Thị Lan", meta: "CODE-001 · 0988 111 222" },
  { id: "id-2", label: "Nguyễn Thị Lan", meta: "CODE-002 · 0988 333 444" },
  {
    id: "id-3",
    label: "Trần Hoàng Long",
    meta: "CODE-003 · 0909 555 666",
    inactive: true,
  },
];

const outsideSelected = {
  id: "id-999",
  label: "Lê Minh Châu",
  meta: "CODE-999 · 0912 000 111",
};

test("AC08-AC14/AC34: Renders single combobox input, stable form value, duplicate labels, custom selected presentation, and disabled safety", () => {
  const { SearchableCombobox } = ui();
  const baseProps = {
    label: "Chọn đối tượng",
    placeholder: "Tìm theo tên hoặc mã...",
    items: sampleItems,
    value: outsideSelected,
    onChange: () => {},
    searchValue: "Khác với nhãn đã chọn",
    onSearchChange: () => {},
    open: false,
    onOpenChange: () => {},
    getItemKey: (item) => item.id,
    getItemLabel: (item) => item.label,
    isItemDisabled: (item) => Boolean(item.inactive),
    status: { kind: "ready" },
    pagination: { kind: "complete", total: 3 },
    datasetKey: "q=0",
    required: true,
    clearable: true,
    name: "entityId",
    id: "combo-a",
    renderSelected: (item) =>
      React.createElement(
        "div",
        { "data-custom-selected": item.id },
        `${item.label} (${item.id})`,
      ),
  };

  const closedHtml = render(React.createElement(SearchableCombobox, baseProps));
  assert.equal(
    (closedHtml.match(/<input[^>]*role="combobox"/g) ?? []).length,
    1,
    "exactly one combobox input element",
  );
  assert.match(closedHtml, /for="combo-a"/);
  assert.match(closedHtml, /Chọn đối tượng/);
  assert.match(closedHtml, /data-custom-selected="id-999"/);
  assert.match(closedHtml, /Lê Minh Châu \(id-999\)/);
  assert.match(
    closedHtml,
    /aria-hidden="true"[^>]*>.*?data-custom-selected="id-999"/s,
    "rich selected visual overlay must have aria-hidden=true so screen readers use input value cleanly",
  );
  assert.match(
    closedHtml,
    /<input[^>]*role="combobox"[^>]*value="Lê Minh Châu"/,
    "closed rich-selected combobox input preserves accessible getItemLabel(value)",
  );
  assert.match(
    closedHtml,
    /<button[^>]*tabindex="0"[^>]*aria-label="Xóa lựa chọn"/,
    "closed clearable selected combobox exposes a tabbable Clear Selection button",
  );
  assert.doesNotMatch(
    closedHtml,
    /aria-label="Xóa từ khóa tìm kiếm"/,
    "closed combobox must not expose Clear Search button",
  );
  assert.match(
    closedHtml,
    /name="entityId"[^>]*value="id-999"|value="id-999"[^>]*name="entityId"/,
  );
  assert.doesNotMatch(
    closedHtml,
    /name="entityId"[^>]*value="Khác với nhãn đã chọn"/,
    "form value must never serialize search text",
  );

  // Disabled state hides clear trigger / disables interaction
  const disabledHtml = render(
    React.createElement(SearchableCombobox, { ...baseProps, disabled: true }),
  );
  assert.match(disabledHtml, /disabled=""/);
  assert.doesNotMatch(
    disabledHtml,
    /aria-label="Xóa lựa chọn"/,
    "disabled combobox hides Clear Selection button",
  );
});

test("AC-SA01..AC-SA14: Clear Search vs Clear Selection semantics, clearable=false, aria-describedby, and autoFocus", () => {
  const { SearchableCombobox } = ui();
  const makeHtml = (extra = {}) =>
    render(
      React.createElement(SearchableCombobox, {
        label: "Khách hàng",
        items: sampleItems,
        value: outsideSelected,
        onChange: () => {},
        searchValue: "abc",
        onSearchChange: () => {},
        open: false,
        onOpenChange: () => {},
        getItemKey: (item) => item.id,
        getItemLabel: (item) => item.label,
        status: { kind: "ready" },
        pagination: { kind: "complete", total: 3 },
        datasetKey: "sa-unit",
        clearable: true,
        ...extra,
      }),
    );

  // Open + non-empty search shows Clear Search, never Clear Selection
  const openWithQuery = makeHtml({ open: true, searchValue: "abc" });
  assert.match(openWithQuery, /aria-label="Xóa từ khóa tìm kiếm"/);
  assert.doesNotMatch(openWithQuery, /aria-label="Xóa lựa chọn"/);
  assert.match(openWithQuery, /<input[^>]*role="combobox"[^>]*value="abc"/);

  // Open + empty search shows neither clear button even when selected value exists
  const openEmptyQuery = makeHtml({ open: true, searchValue: "" });
  assert.doesNotMatch(openEmptyQuery, /aria-label="Xóa từ khóa tìm kiếm"/);
  assert.doesNotMatch(openEmptyQuery, /aria-label="Xóa lựa chọn"/);
  assert.match(openEmptyQuery, /<input[^>]*role="combobox"[^>]*value=""/);

  // clearable=false hides Clear Selection when closed, while keeping Clear Search when open
  const notClearableClosed = makeHtml({ open: false, clearable: false });
  assert.doesNotMatch(notClearableClosed, /aria-label="Xóa lựa chọn"/);
  assert.match(
    notClearableClosed,
    /<input[^>]*role="combobox"[^>]*value="Lê Minh Châu"/,
  );
  const notClearableOpen = makeHtml({
    open: true,
    searchValue: "lan",
    clearable: false,
  });
  assert.match(notClearableOpen, /aria-label="Xóa từ khóa tìm kiếm"/);

  // Focus & description props forwarded onto combobox input
  const describedAutoFocusHtml = makeHtml({
    open: false,
    autoFocus: true,
    "aria-describedby": "combobox-helper-text",
  });
  assert.match(
    describedAutoFocusHtml,
    /<input[^>]*role="combobox"[^>]*aria-describedby="combobox-helper-text"/,
  );
  assert.match(
    describedAutoFocusHtml,
    /<input[^>]*role="combobox"[^>]*autofocus=""/i,
  );
});

test("AC20-AC22: Open and closed SSR states wire Base UI expanded/disabled semantics cleanly (portal interactions verified in Chromium)", () => {
  const { SearchableCombobox } = ui();
  const makeHtml = (extra = {}) =>
    render(
      React.createElement(SearchableCombobox, {
        label: "Đối tượng",
        items: sampleItems,
        value: null,
        onChange: () => {},
        searchValue: "",
        onSearchChange: () => {},
        open: true,
        onOpenChange: () => {},
        getItemKey: (item) => item.id,
        getItemLabel: (item) => item.label,
        isItemDisabled: (item) => Boolean(item.inactive),
        status: { kind: "ready" },
        pagination: {
          kind: "has-more",
          requestKey: "page:2:attempt:1",
          total: 100,
          onLoadMore: () => {},
        },
        datasetKey: "ds-1",
        renderItem: (item) =>
          React.createElement(
            "span",
            { "data-item-key": item.id },
            `${item.label} — ${item.meta}`,
          ),
        ...extra,
      }),
    );

  const openHtml = makeHtml();
  assert.match(openHtml, /<input[^>]*role="combobox"[^>]*aria-expanded="true"/);

  const disabledOpenHtml = makeHtml({ disabled: true, open: true });
  assert.match(
    disabledOpenHtml,
    /<input[^>]*role="combobox"[^>]*aria-expanded="false"/,
    "disabled state forces closed expanded state even if controlled open is true",
  );
});

test("AC-05-01..AC-05-09: createLoadMoreGuard enforces explicit (datasetKey, requestKey) identity contract", () => {
  const { createLoadMoreGuard } = loadComponent(
    new URL("../src/useComboboxLoadMore.ts", import.meta.url),
  );
  let calls = 0;
  const guard = createLoadMoreGuard();

  // AC-05-01: Dataset A / req 1 emits strictly once
  guard.setDataset("ds-A");
  assert.equal(
    guard.tryTrigger({ datasetKey: "ds-A", requestKey: "req-1" }, () => {
      calls += 1;
    }),
    true,
  );
  assert.equal(calls, 1);

  // AC-05-02: Same requestKey second call blocked
  assert.equal(
    guard.tryTrigger({ datasetKey: "ds-A", requestKey: "req-1" }, () => {
      calls += 1;
    }),
    false,
  );
  assert.equal(calls, 1);

  // AC-05-08 / AC-05-09: Setting same dataset (rerender / close-reopen) does not reset emitted keys
  guard.setDataset("ds-A");
  assert.equal(
    guard.tryTrigger({ datasetKey: "ds-A", requestKey: "req-1" }, () => {
      calls += 1;
    }),
    false,
  );
  assert.equal(calls, 1);

  // AC-05-03: New requestKey within same dataset allowed once
  assert.equal(
    guard.tryTrigger({ datasetKey: "ds-A", requestKey: "req-2" }, () => {
      calls += 1;
    }),
    true,
  );
  assert.equal(calls, 2);

  // AC-05-06: Synchronous re-entrant trigger with same identity blocked
  let innerResult = true;
  assert.equal(
    guard.tryTrigger({ datasetKey: "ds-A", requestKey: "req-3" }, () => {
      calls += 1;
      innerResult = guard.tryTrigger(
        { datasetKey: "ds-A", requestKey: "req-3" },
        () => {
          calls += 1;
        },
      );
    }),
    true,
  );
  assert.equal(innerResult, false);
  assert.equal(calls, 3);

  // AC-05-07: Callback throw is not swallowed and never re-opens same requestKey
  assert.throws(() => {
    guard.tryTrigger({ datasetKey: "ds-A", requestKey: "req-err" }, () => {
      calls += 1;
      throw new Error("boom");
    });
  }, /boom/);
  assert.equal(calls, 4);
  assert.equal(
    guard.tryTrigger({ datasetKey: "ds-A", requestKey: "req-err" }, () => {
      calls += 1;
    }),
    false,
  );
  assert.equal(calls, 4);

  // AC-05-04 / AC-05-05: Switching dataset clears emitted keys for new dataset and blocks old dataset callbacks
  guard.setDataset("ds-B");
  assert.equal(
    guard.tryTrigger({ datasetKey: "ds-A", requestKey: "req-old" }, () => {
      calls += 1;
    }),
    false,
  );
  assert.equal(calls, 4);
  assert.equal(
    guard.tryTrigger({ datasetKey: "ds-B", requestKey: "req-1" }, () => {
      calls += 1;
    }),
    true,
  );
  assert.equal(calls, 5);
});

test("AC-05-19..AC-05-27 (SSR): out-of-window committed selection persists across idle/loading/error/empty/ready (portal options verified in Chromium)", () => {
  const { SearchableCombobox } = ui();
  const base = {
    label: "Hồ sơ",
    items: sampleItems,
    value: outsideSelected,
    onChange: () => {},
    searchValue: "abc",
    onSearchChange: () => {},
    open: true,
    onOpenChange: () => {},
    getItemKey: (item) => item.id,
    getItemLabel: (item) => item.label,
    pagination: {
      kind: "has-more",
      requestKey: "page:2:attempt:1",
      total: 100,
      onLoadMore: () => {},
    },
    datasetKey: "elig-1",
    name: "entityId",
  };

  for (const status of [
    { kind: "idle" },
    { kind: "loading" },
    { kind: "error", message: "Lỗi tải", onRetry: () => {} },
    { kind: "empty", message: "Trống" },
    { kind: "ready" },
  ]) {
    const html = render(
      React.createElement(SearchableCombobox, { ...base, status }),
    );
    assert.match(
      html,
      /<input[^>]*role="combobox"[^>]*aria-expanded="true"[^>]*value="abc"/,
      `status=${status.kind} keeps open search value`,
    );
    assert.match(
      html,
      /name="entityId"[^>]*value="id-999"|value="id-999"[^>]*name="entityId"/,
      `status=${status.kind} preserves out-of-window committed value`,
    );
  }
});

test("Task 05 architecture guard: removed legacy inference patterns and unsafe casts", () => {
  const hookSrc = readFileSync(
    resolve(uiRoot, "src/useComboboxLoadMore.ts"),
    "utf8",
  );
  const comboboxSrc = readFileSync(
    resolve(uiRoot, "src/SearchableCombobox.tsx"),
    "utf8",
  );
  for (const forbidden of [
    "syncState",
    "lastItemCount",
    "lastKind",
    "inFlight",
    "latestRef.current",
    "LoadMorePaginationKind",
    "@ts-ignore",
  ]) {
    assert.equal(
      hookSrc.includes(forbidden),
      false,
      `useComboboxLoadMore.ts must not contain legacy pattern '${forbidden}'`,
    );
  }
  assert.doesNotMatch(hookSrc, /\bany\b/);
  assert.doesNotMatch(comboboxSrc, /@ts-ignore|\bany\b/);
  assert.match(comboboxSrc, /requestKey:\s*string;/);
  assert.doesNotMatch(
    comboboxSrc,
    /export\s+type\s+PortalTarget/,
    "PortalTarget must remain internal to SearchableCombobox.tsx",
  );
  assert.equal(
    ui().PortalTarget,
    undefined,
    "PortalTarget must not be exported from @nexora/ui",
  );
});

test("Task 06 SSR readiness: Closed, Closed+selected, Initially open, Nested dialog without wrong-host portal, required & disabled", () => {
  const { SearchableCombobox, Overlay } = ui();
  const baseProps = {
    label: "Chủ hàng",
    placeholder: "Tìm chủ hàng...",
    items: sampleItems,
    value: null,
    onChange: () => {},
    searchValue: "",
    onSearchChange: () => {},
    open: false,
    onOpenChange: () => {},
    getItemKey: (item) => item.id,
    getItemLabel: (item) => item.label,
    status: { kind: "ready" },
    pagination: { kind: "complete", total: sampleItems.length },
    datasetKey: "ssr-task06",
    name: "ownerId",
  };

  // 1. Closed (unselected)
  const closedHtml = render(React.createElement(SearchableCombobox, baseProps));
  assert.match(
    closedHtml,
    /<input[^>]*role="combobox"[^>]*aria-expanded="false"[^>]*value=""/,
  );
  assert.doesNotMatch(closedHtml, /role="listbox"/);
  assert.doesNotMatch(closedHtml, /Tải thêm|Thử lại|Đang tải/);

  // 2. Closed + selected
  const closedSelectedHtml = render(
    React.createElement(SearchableCombobox, {
      ...baseProps,
      value: outsideSelected,
    }),
  );
  assert.match(
    closedSelectedHtml,
    /<input[^>]*role="combobox"[^>]*aria-expanded="false"[^>]*value="Lê Minh Châu"/,
  );
  assert.match(
    closedSelectedHtml,
    /name="ownerId"[^>]*value="id-999"|value="id-999"[^>]*name="ownerId"/,
  );
  assert.doesNotMatch(closedSelectedHtml, /role="listbox"/);

  // 3. Initially open outside dialog -> unresolved portalTarget suppresses wrong-host SSR portal
  const initOpenHtml = render(
    React.createElement(SearchableCombobox, {
      ...baseProps,
      open: true,
      searchValue: "Lan",
    }),
  );
  assert.match(
    initOpenHtml,
    /<input[^>]*role="combobox"[^>]*aria-expanded="true"[^>]*value="Lan"/,
  );
  assert.doesNotMatch(
    initOpenHtml,
    /role="listbox"/,
    "Initially open SSR HTML must not render un-targeted popup/listbox before layout resolution",
  );

  // 4. Initially open inside Overlay / <dialog> -> zero wrong-host portal HTML anywhere
  const nestedDialogHtml = render(
    React.createElement(
      Overlay,
      {
        open: true,
        onDismiss: () => {},
        label: "Hộp thoại SSR",
      },
      React.createElement(SearchableCombobox, {
        ...baseProps,
        open: true,
        value: sampleItems[0],
        required: true,
      }),
    ),
  );
  assert.match(nestedDialogHtml, /<dialog[^>]*aria-label="Hộp thoại SSR"/);
  assert.match(
    nestedDialogHtml,
    /<input[^>]*role="combobox"[^>]*aria-expanded="true"/,
  );
  assert.match(nestedDialogHtml, /<input[^>]*(required|aria-required="true")/);
  assert.doesNotMatch(
    nestedDialogHtml,
    /role="listbox"/,
    "Initially open nested dialog SSR HTML must not leak wrong-host portal markup",
  );

  // 5. Required & disabled closed state
  const requiredDisabledHtml = render(
    React.createElement(SearchableCombobox, {
      ...baseProps,
      required: true,
      disabled: true,
      open: true,
    }),
  );
  assert.match(
    requiredDisabledHtml,
    /<input[^>]*role="combobox"[^>]*aria-expanded="false"[^>]*aria-required="true"[^>]*disabled=""/,
  );
  assert.doesNotMatch(requiredDisabledHtml, /role="listbox"/);
});

test("V2-F01: SearchableCombobox binds native <label htmlFor={inputId}> without Combobox.Label misuse", () => {
  const { SearchableCombobox } = ui();
  const source = readFileSync(
    resolve(uiRoot, "src/SearchableCombobox.tsx"),
    "utf8",
  );
  assert.doesNotMatch(
    source,
    /Combobox\.Label/,
    "must use native <label> rather than <Combobox.Label> for Combobox.Input",
  );
  assert.match(source, /<label\s+htmlFor=\{inputId\}/);

  const items = [{ id: "1", name: "Nguyễn Thị Lan" }];
  const baseProps = {
    label: "Khách hàng cần liên kết",
    items,
    value: null,
    onChange: () => {},
    searchValue: "",
    onSearchChange: () => {},
    getItemKey: (item) => item.id,
    getItemLabel: (item) => item.name,
    status: { kind: "ready" },
    pagination: { kind: "complete", total: 1 },
    datasetKey: "v2-f01",
  };

  // Explicit id -> matching <label for> and <input id>
  const explicitHtml = render(
    React.createElement(SearchableCombobox, {
      ...baseProps,
      id: "explicit-customer-combo",
      required: true,
      invalid: true,
      "aria-describedby": "combo-help-id",
    }),
  );
  const labelMatches = [...explicitHtml.matchAll(/<label\b[^>]*>/g)];
  assert.equal(labelMatches.length, 1, "renders exactly one native <label>");
  assert.match(labelMatches[0][0], /for="explicit-customer-combo"/);
  assert.match(
    explicitHtml,
    /<label\b[^>]*><span>Khách hàng cần liên kết<\/span><span[^>]*aria-hidden="true"[^>]*>\*<\/span><\/label>/,
  );
  const explicitInputTag =
    explicitHtml.match(/<input\b[^>]*class="input"[^>]*>/)?.[0] ?? "";
  assert.ok(explicitInputTag, "renders combobox input");
  assert.match(explicitInputTag, /\bid="explicit-customer-combo"/);
  assert.match(explicitInputTag, /\brole="combobox"/);
  assert.match(explicitInputTag, /\baria-invalid="true"/);
  assert.match(explicitInputTag, /\baria-describedby="combo-help-id"/);
  assert.match(explicitInputTag, /\baria-required="true"/);
  assert.match(
    explicitHtml,
    /<button[^>]*aria-label="Mở Khách hàng cần liên kết"/i,
  );

  // Auto-generated useId -> <label for> matches <input id>
  const autoIdHtml = render(
    React.createElement(SearchableCombobox, {
      ...baseProps,
      disabled: true,
      open: true,
    }),
  );
  const forMatch = autoIdHtml.match(/<label\b[^>]*for="([^"]+)"/);
  const autoInputTag =
    autoIdHtml.match(/<input\b[^>]*class="input"[^>]*>/)?.[0] ?? "";
  const idMatch = autoInputTag.match(/\bid="([^"]+)"/);
  assert.ok(forMatch?.[1], "auto-generated <label for> must be non-empty");
  assert.equal(
    forMatch[1],
    idMatch?.[1],
    "auto-generated id matches label for",
  );
  assert.match(autoInputTag, /\brole="combobox"/);
  assert.match(autoInputTag, /\bdisabled=""/);

  // Optional field (required omitted) -> native <label> renders without required asterisk
  const optionalHtml = render(
    React.createElement(SearchableCombobox, {
      ...baseProps,
      id: "optional-combo",
      label: "Khách hàng",
    }),
  );
  assert.match(optionalHtml, /<label\b[^>]*for="optional-combo"/);
  assert.doesNotMatch(optionalHtml, /requiredMark/);
  const optionalInputTag =
    optionalHtml.match(/<input\b[^>]*class="input"[^>]*>/)?.[0] ?? "";
  assert.match(optionalInputTag, /\brole="combobox"/);
  assert.doesNotMatch(optionalInputTag, /\baria-required=/);
});
