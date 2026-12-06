import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { readFile, writeFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import { resolve, join, extname } from "node:path";
import { tmpdir } from "node:os";
import { URLSearchParams } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { waitForBrowserDevTools } from "./browser-startup-diagnostics.mjs";
import {
  terminateChildProcess,
  cleanupBrowserProfile,
} from "./browser-teardown.mjs";
import { verifyTask06Acceptance } from "./searchable-combobox-task06-checks.mjs";

const bundleDir = resolve(
  process.argv[2] ?? "artifacts/searchable-combobox-fixture",
);
const outputDir = resolve(process.argv[3] ?? "artifacts/searchable-combobox");

await mkdir(outputDir, { recursive: true });
const evidenceFiles = [
  "task05-lifecycle-evidence.json",
  "task06-acceptance-evidence.json",
  "reference-measurements.json",
];
await Promise.all(
  evidenceFiles.map((file) => rm(join(outputDir, file), { force: true })),
);

const ssrManifest = JSON.parse(
  await readFile(join(bundleDir, "hydration-manifest.json"), "utf8"),
);
assert.equal(ssrManifest.renderer, "react-dom/server.renderToString");
assert.equal(ssrManifest.environment, "node");
assert.equal(ssrManifest.windowDefined, false);
assert.equal(ssrManifest.documentDefined, false);
assert.deepEqual(
  ssrManifest.scenarios.map(({ id }) => id),
  [
    "closed",
    "closed-selected",
    "initial-open",
    "initial-open-dialog",
    "required-disabled",
  ],
);
const ssrPages = new Map();
for (const { id, filename, bytes, sha256, status } of ssrManifest.scenarios) {
  assert.equal(filename, `hydration-${id}.html`);
  assert.equal(status, "PASS");
  const html = await readFile(join(bundleDir, filename));
  assert.ok(bytes > 0);
  assert.equal(html.length, bytes);
  assert.equal(createHash("sha256").update(html).digest("hex"), sha256);
  assert.ok(html.includes(`data-hydration-scenario="${id}"`));
  assert.ok(html.includes('id="hydration-input"'));
  ssrPages.set(`/${filename}`, html);
}

const executable =
  process.env.CHROME_BIN ??
  [
    "google-chrome",
    "chromium",
    "chromium-browser",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  ].find((name) => {
    try {
      return spawnSync(name, ["--version"], { stdio: "ignore" }).status === 0;
    } catch {
      return false;
    }
  });

assert.ok(
  executable,
  "Chrome/Chromium executable is required for SearchableCombobox acceptance",
);

const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".woff2": "font/woff2",
};

const server = createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, "http://127.0.0.1").pathname;
    if (ssrPages.has(pathname)) {
      res.setHeader("content-type", mime[".html"]);
      res.end(ssrPages.get(pathname));
      return;
    }
    const file =
      pathname === "/inter.woff2"
        ? resolve("apps/web/assets/fonts/InterVariable.woff2")
        : pathname === "/" || pathname === "/index.html"
          ? join(bundleDir, "index.html")
          : pathname === "/bundle.js"
            ? join(bundleDir, "bundle.js")
            : null;
    if (!file) {
      res.writeHead(404).end();
      return;
    }
    const bytes = await readFile(file);
    res.setHeader(
      "content-type",
      mime[extname(file)] ?? "application/octet-stream",
    );
    res.end(bytes);
  } catch {
    res.writeHead(500).end();
  }
});

await new Promise((r) => server.listen(0, "127.0.0.1", r));
const origin = `http://127.0.0.1:${server.address().port}`;
const profile = await mkdtemp(join(tmpdir(), "nexora-combobox-"));

const child = spawn(
  executable,
  [
    "--headless=new",
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--no-first-run",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "about:blank",
  ],
  { stdio: ["ignore", "ignore", "pipe"] },
);

let startupStderr = "";
let collectingStartup = true;
child.stderr.on("data", (chunk) => {
  if (collectingStartup)
    startupStderr = (startupStderr + chunk.toString("utf8")).slice(-16384);
});

let socket;
const runtimeErrors = [];
const consoleErrors = [];

try {
  let wsUrl;
  try {
    ({ wsUrl } = await waitForBrowserDevTools({
      profileDir: profile,
      child,
      timeoutMs: 20000,
      pollIntervalMs: 100,
      targetsPath: "/json/list",
      getStartupStderr: () => startupStderr,
      onDiagnostic: (d) =>
        console.error("BROWSER_STARTUP_DIAGNOSTIC", JSON.stringify(d)),
    }));
  } finally {
    collectingStartup = false;
    startupStderr = "";
  }

  socket = new globalThis.WebSocket(wsUrl);
  await new Promise((yes, no) => {
    socket.addEventListener("open", yes, { once: true });
    socket.addEventListener("error", no, { once: true });
  });

  let nextId = 0;
  const pending = new Map();
  socket.addEventListener("message", (event) => {
    const msg = JSON.parse(event.data);
    if (msg.method === "Runtime.exceptionThrown") {
      runtimeErrors.push(
        msg.params.exceptionDetails?.exception?.description ??
          msg.params.exceptionDetails?.text ??
          "EXCEPTION",
      );
    }
    if (
      msg.method === "Runtime.consoleAPICalled" &&
      msg.params?.type === "error"
    ) {
      const formatted = (msg.params.args ?? [])
        .map((arg) => arg.value ?? arg.description ?? "")
        .filter(Boolean)
        .join(" ");
      consoleErrors.push(formatted || "CONSOLE_ERROR");
    }
    if (msg.id && pending.has(msg.id)) {
      const { resolve: res, reject: rej } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) rej(new Error(msg.error.message));
      else res(msg.result);
    }
  });

  const send = (method, params = {}) => {
    const id = ++nextId;
    return new Promise((res, rej) => {
      pending.set(id, { resolve: res, reject: rej });
      socket.send(JSON.stringify({ id, method, params }));
    });
  };

  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (r.exceptionDetails) {
      throw new Error(
        r.exceptionDetails.exception?.description ??
          JSON.stringify(r.exceptionDetails),
      );
    }
    return r.result?.value;
  };

  const until = async (expr, label = expr) => {
    for (let i = 0; i < 80; i++) {
      assert.deepEqual(runtimeErrors, [], `runtime errors during: ${label}`);
      assert.deepEqual(consoleErrors, [], `console errors during: ${label}`);
      if (await evaluate(expr)) return;
      await delay(50);
    }
    const diag = await evaluate(
      `document.querySelector('[data-state="primary"]')?.textContent`,
    );
    throw new Error(`Timed out waiting for: ${label} | primary=${diag}`);
  };

  const snap = async (name, clipSelector) => {
    const opts = { format: "png" };
    if (clipSelector) {
      const r = await evaluate(`(() => {
        const el = document.querySelector(${JSON.stringify(clipSelector)});
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return { x: Math.max(0, b.left - 8), y: Math.max(0, b.top - 8), width: b.width + 16, height: Math.min(880, b.height + 300), scale: 1 };
      })()`);
      if (r && r.width > 0 && r.height > 0) opts.clip = r;
    }
    const res = await send("Page.captureScreenshot", opts);
    await writeFile(
      join(outputDir, `${name}.png`),
      Buffer.from(res.data, "base64"),
    );
  };

  const clickCenter = async (selector) => {
    const pt = await evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) throw Error("Missing selector: " + ${JSON.stringify(selector)});
      el.scrollIntoView({ block: "nearest", inline: "nearest" });
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    await send("Input.dispatchMouseEvent", {
      type: "mousePressed",
      x: pt.x,
      y: pt.y,
      button: "left",
      clickCount: 1,
    });
    await send("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      x: pt.x,
      y: pt.y,
      button: "left",
      clickCount: 1,
    });
    await delay(40);
  };

  const keyPress = async (key, code, keyCode, shift = false, ctrl = false) => {
    const modifiers = (shift ? 8 : 0) | (ctrl ? 2 : 0);
    const textProps =
      key === "Enter" ? { text: "\r", unmodifiedText: "\r" } : {};
    await send("Input.dispatchKeyEvent", {
      type: "keyDown",
      key,
      code,
      windowsVirtualKeyCode: keyCode,
      modifiers,
      ...textProps,
    });
    await send("Input.dispatchKeyEvent", {
      type: "keyUp",
      key,
      code,
      windowsVirtualKeyCode: keyCode,
      modifiers,
    });
    await delay(40);
  };

  const typeAll = async (text) => {
    await send("Input.insertText", { text });
    await delay(40);
  };

  await send("Page.enable");
  await send("Runtime.enable");
  await send("DOM.enable");
  await send("Accessibility.enable");

  const getAxCombobox = async (selector) => {
    const { root } = await send("DOM.getDocument", { depth: 0 });
    const { nodeId } = await send("DOM.querySelector", {
      nodeId: root.nodeId,
      selector,
    });
    const { nodes } = await send("Accessibility.getPartialAXTree", {
      nodeId,
      fetchRelatives: true,
    });
    return (
      nodes.find((n) => !n.ignored && n.role?.value === "combobox") ?? null
    );
  };

  const readResultFooter = () =>
    evaluate(
      `document.querySelector('[role="listbox"]')?.parentElement.parentElement.lastElementChild.textContent ?? ""`,
    );

  const hasNonIgnoredAxText = async (needle) => {
    const { nodes } = await send("Accessibility.getFullAXTree");
    return nodes.some(
      (n) =>
        !n.ignored &&
        typeof n.name?.value === "string" &&
        n.name.value.includes(needle),
    );
  };
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await send("Page.navigate", { url: origin });
  await until(`!!document.querySelector('#primary-input')`, "initial mount");

  // Capture 01-closed + verify AC06 sizing + single combobox input semantics
  const baseGeo = await evaluate(`(() => {
    const primary = document.querySelector('#primary-input');
    const group = primary.closest('[role="group"]');
    const field = primary.closest('[data-size]');
    const trigger = field.querySelector('button[aria-controls], button[aria-label*="Mở"], button[aria-label*="Đóng"]');
    return {
      role: primary.getAttribute('role'),
      comboboxCount: field.querySelectorAll('[role="combobox"]').length,
      triggerTabIndex: trigger?.tabIndex,
      height: Math.round(group.getBoundingClientRect().height * 100) / 100,
      width: Math.round(group.getBoundingClientRect().width * 100) / 100,
    };
  })()`);
  assert.equal(baseGeo.role, "combobox");
  assert.equal(
    baseGeo.comboboxCount,
    1,
    "exactly one role=combobox on client mount",
  );
  assert.equal(
    baseGeo.triggerTabIndex,
    -1,
    "trigger removed from tab order alongside input",
  );
  assert.equal(baseGeo.height, 36, "default control height matches 36px token");

  // V2-F01: Native <label htmlFor={inputId}> association, pointer focus, required/disabled AX naming
  const labelBinding = await evaluate(`(() => {
    const input = document.querySelector('#primary-input');
    const field = input.closest('[data-size]');
    const label = field.querySelector('label[for="primary-input"]');
    const trigger = field.querySelector('button[aria-label*="Mở"], button[aria-label*="Đóng"]');
    return {
      hasLabel: !!label,
      htmlFor: label?.htmlFor ?? null,
      controlMatch: label?.control === input,
      inputLabelsMatch: input.labels?.length === 1 && input.labels[0] === label,
      triggerLabelClosed: trigger?.getAttribute('aria-label') ?? null,
    };
  })()`);
  assert.equal(labelBinding.hasLabel, true);
  assert.equal(labelBinding.htmlFor, "primary-input");
  assert.equal(labelBinding.controlMatch, true);
  assert.equal(labelBinding.inputLabelsMatch, true);
  assert.equal(labelBinding.triggerLabelClosed, "Mở Tìm kiếm mục (primary)");

  const closedAx = await getAxCombobox("#primary-input");
  assert.equal(
    closedAx?.name?.value,
    "Tìm kiếm mục (primary)",
    "required * stays aria-hidden and does not pollute AX accessible name",
  );

  // Clicking native <label> moves focus directly to #primary-input and toggling disabled preserves AX name
  await evaluate(`document.querySelector('#primary-input').blur(); true;`);
  await clickCenter('label[for="primary-input"]');
  assert.equal(
    await evaluate(`document.activeElement?.id === 'primary-input'`),
    true,
    "clicking native <label> focuses Combobox.Input",
  );
  if (await evaluate(`!!document.querySelector('[role="listbox"]')`)) {
    await keyPress("Escape", "Escape", 27);
    await until(
      `!document.querySelector('[role="listbox"]')`,
      "close popup after label focus",
    );
  }
  await clickCenter('[data-toggle-disabled="primary"]');
  const disabledAx = await getAxCombobox("#primary-input");
  assert.equal(disabledAx?.name?.value, "Tìm kiếm mục (primary)");
  assert.equal(
    await evaluate(`document.querySelector('#primary-input').disabled`),
    true,
  );
  await clickCenter('[data-toggle-disabled="primary"]');
  assert.equal(
    await evaluate(`document.querySelector('#primary-input').disabled`),
    false,
  );

  await snap("01-closed", '[data-harness="primary"]');

  // Size switcher check (medium=40, large=48, back to default=36)
  await clickCenter('[data-size-btn="primary-medium"]');
  assert.equal(
    await evaluate(
      `Math.round(document.querySelector('#primary-input').closest('[role="group"]').getBoundingClientRect().height)`,
    ),
    40,
  );
  await clickCenter('[data-size-btn="primary-large"]');
  assert.equal(
    await evaluate(
      `Math.round(document.querySelector('#primary-input').closest('[role="group"]').getBoundingClientRect().height)`,
    ),
    48,
  );
  await clickCenter('[data-size-btn="primary-default"]');

  // Click input -> initial loading + 07-initial-loading + open -> 02-open
  // First trigger FailInitial error & Retry, plus capture genuine loading spinner during Stale/slow open
  await clickCenter('[data-toggle-fail-initial="primary"]');
  await clickCenter("#primary-input");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).statusKind === 'error'`,
    "initial error state rendered",
  );
  // Verify Shared Button secondary retry (R06), capture error screenshot, and activate
  const initRetryMeta = await evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Thử lại');
    const r = btn.getBoundingClientRect();
    return {
      variant: btn.dataset.variant ?? null,
      height: Math.round(r.height),
      x: r.left + r.width / 2,
      y: r.top + r.height / 2,
    };
  })()`);
  assert.equal(
    initRetryMeta.variant,
    "secondary",
    "initial retry uses Shared secondary Button",
  );
  assert.equal(
    initRetryMeta.height,
    36,
    "Shared secondary Button uses canonical 36px height",
  );
  await snap("07b-initial-error", '[data-harness="primary"]');
  await send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: initRetryMeta.x,
    y: initRetryMeta.y,
    button: "left",
    clickCount: 1,
  });
  await send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: initRetryMeta.x,
    y: initRetryMeta.y,
    button: "left",
    clickCount: 1,
  });
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).statusKind === 'ready' && document.querySelectorAll('[role="listbox"] [role="option"]').length === 20`,
    "primary initial 20 options loaded after retry",
  );

  // Capture 07-initial-loading while 300ms debounce + 40ms fetch is actively in loading state
  await typeAll("Hồ");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).statusKind === 'loading'`,
    "loading spinner visible",
  );
  await snap("07-initial-loading", '[data-harness="primary"]');
  await keyPress("Escape", "Escape", 27);
  await clickCenter("#primary-input");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).statusKind === 'ready' && document.querySelectorAll('[role="listbox"] [role="option"]').length === 20`,
    "primary 20 options loaded",
  );

  const openGeo = await evaluate(`(() => {
    const primary = document.querySelector('#primary-input');
    const group = primary.closest('[role="group"]');
    const viewport = document.querySelector('[role="listbox"]').parentElement;
    const popup = viewport.parentElement;
    const footer = popup.lastElementChild;
    const opt = document.querySelector('[role="listbox"] [role="option"]');
    const optStyle = getComputedStyle(opt);
    const optRect = opt.getBoundingClientRect();
    const richEl = opt.querySelector('[data-rich2-item]');
    const richRect = richEl ? richEl.getBoundingClientRect() : null;
    return {
      inputH: Math.round(group.getBoundingClientRect().height * 100) / 100,
      anchorW: Math.round(group.getBoundingClientRect().width),
      popupW: Math.round(popup.getBoundingClientRect().width),
      optDataSize: opt.dataset.size ?? null,
      optMinHeight: parseFloat(optStyle.minHeight),
      optH: Math.round(optRect.height * 100) / 100,
      richContentH: richRect ? Math.round(richRect.height * 100) / 100 : null,
      optNotClipped: opt.scrollHeight <= opt.clientHeight + 1,
      viewportH: Math.round(viewport.getBoundingClientRect().height),
      footerOutsideViewport: !viewport.contains(footer),
      noHorizontalOverflow: viewport.scrollWidth <= viewport.clientWidth + 1,
    };
  })()`);
  assert.equal(
    openGeo.popupW,
    openGeo.anchorW,
    "popup width equals anchor width",
  );
  assert.equal(
    openGeo.optDataSize,
    "default",
    "default Combobox.Item propagates data-size=default",
  );
  assert.equal(
    openGeo.optMinHeight,
    36,
    "default rich option inherits --control-size-default (36px) min-height",
  );
  assert.ok(
    openGeo.optH > openGeo.optMinHeight &&
      openGeo.optH >= openGeo.richContentH + 16,
    `two-line rich option expands naturally beyond content+padding without hardcoded floor (optH=${openGeo.optH}, content=${openGeo.richContentH})`,
  );
  assert.equal(
    openGeo.optNotClipped,
    true,
    "rich two-line option is not clipped",
  );
  assert.ok(
    openGeo.viewportH <= 240,
    `initial scroll viewport <= 240px (got ${openGeo.viewportH})`,
  );
  assert.equal(
    openGeo.footerOutsideViewport,
    true,
    "footer outside scroll container",
  );
  assert.equal(
    openGeo.noHorizontalOverflow,
    true,
    "no horizontal scrollbar in listbox",
  );
  assert.equal(
    await readResultFooter(),
    "Đã tải 20 / 1.000 kết quả↑↓ để chọn · Enter xác nhận",
  );
  await keyPress("Tab", "Tab", 9);
  assert.equal(
    await evaluate(`document.activeElement.textContent.trim()`),
    "Tải thêm",
    "native Tab reaches remote pagination fallback from the input",
  );
  await keyPress("Tab", "Tab", 9, true);
  assert.equal(await evaluate(`document.activeElement.id`), "primary-input");
  await snap("02-open", '[data-harness="primary"]');

  // Verify Base UI state forwarding (highlighted, disabled, selected, selected+highlighted)
  await keyPress("ArrowDown", "ArrowDown", 40);
  await delay(30);
  const hl1 = await evaluate(`({
    s1: JSON.parse(document.querySelector('[data-option-state-id="ent-0001"]').dataset.optionState),
    s2: JSON.parse(document.querySelector('[data-option-state-id="ent-0002"]').dataset.optionState),
    s3: JSON.parse(document.querySelector('[data-option-state-id="ent-0003"]').dataset.optionState),
  })`);
  assert.deepEqual(hl1.s1, {
    selected: false,
    highlighted: true,
    disabled: false,
  });
  assert.deepEqual(hl1.s2, {
    selected: false,
    highlighted: false,
    disabled: false,
  });
  assert.equal(
    hl1.s3.disabled,
    true,
    "disabled custom option receives disabled:true",
  );
  await snap("05-highlighted", '[data-harness="primary"]');
  await keyPress("ArrowDown", "ArrowDown", 40); // highlights ent-0002 ("Nguyễn Thị Lan" #2)
  const hl2 = await evaluate(`({
    s1: JSON.parse(document.querySelector('[data-option-state-id="ent-0001"]').dataset.optionState),
    s2: JSON.parse(document.querySelector('[data-option-state-id="ent-0002"]').dataset.optionState),
  })`);
  assert.equal(hl2.s1.highlighted, false);
  assert.equal(hl2.s2.highlighted, true);
  await keyPress("Enter", "Enter", 13);
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).selectedId === 'ent-0002'`,
    "select duplicate-named item #2",
  );
  await snap("03-selected", '[data-harness="primary"]');

  // Reopen & inspect selected + selected+highlighted simultaneous states (R04 & R10)
  await clickCenter("#primary-input");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).open === true && !!document.querySelector('[data-option-state-id="ent-0002"]')`,
    "reopen to inspect selected option state",
  );
  const selOnlyBeforeMove = await evaluate(
    `JSON.parse(document.querySelector('[data-option-state-id="ent-0002"]').dataset.optionState)`,
  );
  assert.equal(
    selOnlyBeforeMove.selected,
    true,
    "ent-0002 receives selected:true",
  );
  await keyPress("ArrowDown", "ArrowDown", 40); // highlights ent-0002 (selected + highlighted)
  const selAndHlFirst = await evaluate(
    `JSON.parse(document.querySelector('[data-option-state-id="ent-0002"]').dataset.optionState)`,
  );
  assert.deepEqual(
    selAndHlFirst,
    { selected: true, highlighted: true, disabled: false },
    "Base UI passes both selected:true and highlighted:true simultaneously",
  );
  await keyPress("ArrowUp", "ArrowUp", 38); // moves highlight to ent-0001 -> ent-0002 becomes selected-only
  const selUnhighlighted = await evaluate(
    `JSON.parse(document.querySelector('[data-option-state-id="ent-0002"]').dataset.optionState)`,
  );
  assert.deepEqual(
    selUnhighlighted,
    { selected: true, highlighted: false, disabled: false },
    "ent-0002 preserves selected:true when highlight is on another option",
  );
  await keyPress("ArrowDown", "ArrowDown", 40); // highlights ent-0002 again (selected + highlighted)
  const selAndHl = await evaluate(`(() => {
    const el = document.querySelector('[data-option-state-id="ent-0002"]');
    const opt = el.closest('[role="option"]');
    const st = getComputedStyle(opt);
    return {
      state: JSON.parse(el.dataset.optionState),
      boxShadow: st.boxShadow,
      hasIndicatorSvg: !!opt.querySelector('svg[aria-hidden="true"]'),
    };
  })()`);
  assert.deepEqual(
    selAndHl.state,
    { selected: true, highlighted: true, disabled: false },
    "Base UI passes both selected:true and highlighted:true simultaneously",
  );
  assert.notEqual(
    selAndHl.boxShadow,
    "none",
    "selected+highlighted retains distinct keyboard accent indicator shadow",
  );
  assert.equal(
    selAndHl.hasIndicatorSvg,
    true,
    "selected indicator visible while highlighted",
  );
  await snap("19-selected-highlighted", '[data-harness="primary"]');
  await keyPress("Escape", "Escape", 27);
  await delay(30);

  // Wheel scroll + clicking nested avatar inside custom option (AC22 / AC29 / AC38)
  await clickCenter("#primary-input");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).open === true`,
    "reopen for wheel & avatar click",
  );
  const vpBox = await evaluate(`(() => {
    const vp = document.querySelector('[role="listbox"]').parentElement;
    const r = vp.getBoundingClientRect();
    return {
      cx: Math.round(r.left + r.width / 2),
      cy: Math.round(r.top + r.height / 2),
      sbX: Math.round(r.right - 6),
      sbY: Math.round(r.top + 60),
    };
  })()`);
  await send("Input.dispatchMouseEvent", {
    type: "mouseWheel",
    x: vpBox.cx,
    y: vpBox.cy,
    deltaX: 0,
    deltaY: 160,
  });
  await delay(60);
  await send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: vpBox.sbX,
    y: vpBox.sbY,
    button: "left",
    clickCount: 1,
  });
  await send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: vpBox.sbX,
    y: vpBox.sbY,
    button: "left",
    clickCount: 1,
  });
  await delay(40);
  assert.equal(
    await evaluate(
      `JSON.parse(document.querySelector('[data-state="primary"]').textContent).selectedId`,
    ),
    "ent-0002",
    "wheel and scrollbar track interaction must not commit a selection",
  );
  await evaluate(
    `document.querySelector('[data-option-avatar="ent-0001"]').scrollIntoView({ block: 'center', inline: 'nearest' })`,
  );
  await delay(30);
  await clickCenter('[data-option-avatar="ent-0001"]');
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).selectedId === 'ent-0001'`,
    "clicking nested avatar inside custom option commits ent-0001",
  );

  // Re-select ent-0002 before phone search test
  await clickCenter("#primary-input");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).open === true`,
    "reopen to pick ent-0002",
  );
  await clickCenter('[data-option-avatar="ent-0002"]');
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).selectedId === 'ent-0002'`,
    "restored ent-0002",
  );

  // AC-03B02/03: Native focus exposes an editable label and selects it once.
  const readPrimary = () =>
    evaluate(
      `JSON.parse(document.querySelector('[data-state="primary"]').textContent)`,
    );
  const beforeFocus = await readPrimary();
  await clickCenter('[data-focus-via-ref="primary"]');
  const focusRefCheck = await evaluate(`(() => {
    const input = document.querySelector("#primary-input");
    return {
      activeId: document.activeElement?.id,
      label: input.value,
      selectedText: input.value.slice(input.selectionStart, input.selectionEnd),
      opacity: getComputedStyle(input).opacity,
      presentation: !!document.querySelector('[data-selected-presentation="primary"]'),
    };
  })()`);
  assert.deepEqual(focusRefCheck, {
    activeId: "primary-input",
    label: "Nguyễn Thị Lan",
    selectedText: "Nguyễn Thị Lan",
    opacity: "1",
    presentation: false,
  });
  assert.equal((await readPrimary()).open, false);
  assert.equal(
    (await readPrimary()).searchChangeCount,
    beforeFocus.searchChangeCount,
  );
  assert.equal(
    (await readPrimary()).openChangeCount,
    beforeFocus.openChangeCount,
  );
  assert.equal((await readPrimary()).changeCount, beforeFocus.changeCount);
  await snap("23-focused-selected-editing", '[data-harness="primary"]');

  // Blur restores the rich presentation while the real input keeps its AX value.
  await clickCenter("h1");
  const presentation = await evaluate(`(() => {
    const selected = document.querySelector('[data-selected-presentation="primary"]');
    const section = document.querySelector('[data-harness="primary"]');
    return {
      text: selected?.textContent,
      hidden: !!selected?.closest('[aria-hidden="true"]'),
      clearSelection: !!section.querySelector('button[aria-label="Xóa lựa chọn"]'),
      clearSearch: !!section.querySelector('button[aria-label="Xóa từ khóa tìm kiếm"]'),
    };
  })()`);
  assert.ok(presentation.text?.includes("(ENT-0002)"));
  assert.equal(presentation.hidden, true);
  assert.equal(presentation.clearSelection, true);
  assert.equal(presentation.clearSearch, false);

  const primaryAx = await getAxCombobox("#primary-input");
  assert.ok(primaryAx, "Chromium AX tree exposes combobox node");
  const { nodes: axNodes } = await send("Accessibility.getFullAXTree");
  assert.equal(
    axNodes.filter(
      (node) =>
        !node.ignored &&
        node.role?.value === "combobox" &&
        node.name?.value === "Tìm kiếm mục (primary)",
    ).length,
    1,
    "rich presentation exposes one named combobox in the AX tree",
  );
  assert.equal(primaryAx.name?.value, "Tìm kiếm mục (primary)");
  assert.equal(
    primaryAx.value?.value,
    "Nguyễn Thị Lan",
    "AX value equals selected item label on closed rich selection",
  );
  assert.equal(
    primaryAx.description?.value,
    "Mô tả trợ giúp chọn mục (primary)",
    "aria-describedby wired to AX description",
  );
  const decorationExposed = await hasNonIgnoredAxText("(ENT-0002)");
  assert.equal(
    decorationExposed,
    false,
    "rich selected visual overlay is hidden from accessibility tree",
  );
  await snap("21-closed-rich-selected", '[data-harness="primary"]');

  // Escape while CLOSED must preserve committed selection (AC-SA04)
  await clickCenter('[data-focus-via-ref="primary"]');
  const changesBeforeClosedEsc = await evaluate(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).changeCount`,
  );
  await keyPress("Escape", "Escape", 27);
  await delay(40);
  const afterClosedEsc = await evaluate(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent)`,
  );
  assert.equal(
    afterClosedEsc.selectedId,
    "ent-0002",
    "Escape while closed preserves committed selection",
  );
  assert.equal(
    afterClosedEsc.changeCount,
    changesBeforeClosedEsc,
    "Escape while closed emits zero onChange calls",
  );

  // AC13 / AC-SA01..AC-SA05: Search text independent from selected value, Clear Search preserves A, Backspace/Escape/Outside preserve A
  await clickCenter("#primary-input");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).open === true`,
    "reopen while selected",
  );
  await typeAll("0988123");
  await until(
    `!!document.querySelector('[data-option-avatar="ent-0001"]') && !document.querySelector('[data-option-avatar="ent-0002"]')`,
    "query returns B and excludes committed A",
  );
  const searchingForB = await evaluate(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent)`,
  );
  assert.equal(searchingForB.selectedId, "ent-0002");
  assert.equal(searchingForB.changeCount, changesBeforeClosedEsc);
  await clickCenter(
    '[data-harness="primary"] button[aria-label="Xóa từ khóa tìm kiếm"]',
  );
  await typeAll("0988777");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).loadedCount === 1`,
    "server phone search returns ENT-0002",
  );
  const afterPhoneSearch = await evaluate(`({
    state: JSON.parse(document.querySelector('[data-state="primary"]').textContent),
    hasClearSearch: !!document.querySelector('[data-harness="primary"] button[aria-label="Xóa từ khóa tìm kiếm"]'),
    hasClearSel: !!document.querySelector('[data-harness="primary"] button[aria-label="Xóa lựa chọn"]'),
    inputVal: document.querySelector('#primary-input').value,
  })`);
  assert.equal(
    afterPhoneSearch.state.selectedId,
    "ent-0002",
    "typing search text must not alter selectedId",
  );
  assert.equal(
    afterPhoneSearch.state.changeCount,
    changesBeforeClosedEsc,
    "typing search text emits zero onChange calls",
  );
  assert.equal(
    afterPhoneSearch.inputVal,
    "0988777",
    "open input shows typed query while committed selection stays ent-0002",
  );
  assert.equal(
    afterPhoneSearch.hasClearSearch,
    true,
    "open + non-empty search displays Clear Search button",
  );
  assert.equal(
    afterPhoneSearch.hasClearSel,
    false,
    "Clear Selection hidden while open",
  );
  await snap("20-open-clear-search", '[data-harness="primary"]');

  // AC-SA01 / AC-SA02: Click Clear Search -> clears searchValue, keeps open, preserves selection, keeps focus
  await clickCenter(
    '[data-harness="primary"] button[aria-label="Xóa từ khóa tìm kiếm"]',
  );
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).loadedCount === 20`,
    "Clear Search reloads unfiltered list",
  );
  const afterClearSearch = await evaluate(`({
    state: JSON.parse(document.querySelector('[data-state="primary"]').textContent),
    activeId: document.activeElement?.id ?? null,
    inputVal: document.querySelector('#primary-input').value,
    hasClearSearch: !!document.querySelector('[data-harness="primary"] button[aria-label="Xóa từ khóa tìm kiếm"]'),
    hasClearSel: !!document.querySelector('[data-harness="primary"] button[aria-label="Xóa lựa chọn"]'),
  })`);
  assert.equal(afterClearSearch.state.searchValue, "");
  assert.equal(afterClearSearch.inputVal, "");
  assert.equal(
    afterClearSearch.state.searchChangeCount,
    afterPhoneSearch.state.searchChangeCount + 1,
    "Clear Search emits one search callback",
  );
  assert.equal(
    afterClearSearch.state.open,
    true,
    "Clear Search keeps popup open",
  );
  assert.equal(
    afterClearSearch.state.selectedId,
    "ent-0002",
    "Clear Search preserves committed selection",
  );
  assert.equal(
    afterClearSearch.state.changeCount,
    changesBeforeClosedEsc,
    "Clear Search must never emit onChange",
  );
  assert.equal(
    afterClearSearch.activeId,
    "primary-input",
    "Clear Search keeps focus on input",
  );
  assert.equal(afterClearSearch.hasClearSearch, false);
  assert.equal(afterClearSearch.hasClearSel, false);

  // AC-SA03: Backspace to empty search preserves committed selection A
  await typeAll("zz");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).searchValue === 'zz'`,
    "typed zz",
  );
  await keyPress("Backspace", "Backspace", 8);
  await keyPress("Backspace", "Backspace", 8);
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).searchValue === ''`,
    "backspace emptied search",
  );
  const afterBackspaceEmpty = await evaluate(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent)`,
  );
  assert.equal(
    afterBackspaceEmpty.selectedId,
    "ent-0002",
    "emptying search via Backspace preserves committed selection",
  );
  assert.equal(afterBackspaceEmpty.changeCount, changesBeforeClosedEsc);

  await typeAll("zz");
  await keyPress("a", "KeyA", 65, false, true);
  await keyPress("Delete", "Delete", 46);
  const afterDelete = await evaluate(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent)`,
  );
  assert.equal(afterDelete.searchValue, "");
  assert.equal(afterDelete.selectedId, "ent-0002");
  assert.equal(afterDelete.changeCount, changesBeforeClosedEsc);

  // AC-SA04: Escape while open closes popup and restores closed rich presentation of A
  await typeAll("Trần");
  await delay(50);
  await keyPress("Escape", "Escape", 27);
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).open === false`,
    "Escape closed open search popup",
  );
  const afterOpenEsc = await evaluate(`({
    state: JSON.parse(document.querySelector('[data-state="primary"]').textContent),
    inputVal: document.querySelector('#primary-input').value,
    hasOverlayText: document.querySelector('[data-harness="primary"] div[aria-hidden="true"]')?.textContent ?? '',
  })`);
  assert.equal(afterOpenEsc.state.selectedId, "ent-0002");
  assert.equal(afterOpenEsc.state.changeCount, changesBeforeClosedEsc);
  assert.equal(afterOpenEsc.inputVal, "Nguyễn Thị Lan");
  assert.equal(afterOpenEsc.hasOverlayText, "");
  assert.equal(
    await evaluate(`(() => {
      const input = document.querySelector("#primary-input");
      return input.value.slice(input.selectionStart, input.selectionEnd);
    })()`),
    "Nguyễn Thị Lan",
    "closing with focus on the input prepares the next replacement edit",
  );

  // AC-SA05: Click outside while searching preserves committed selection A
  await clickCenter("#primary-input");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).open === true`,
    "reopen before outside click",
  );
  await typeAll("Trần");
  await delay(50);
  await clickCenter("h1");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).open === false`,
    "outside click closed popup",
  );
  const afterOutside = await evaluate(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent)`,
  );
  assert.equal(
    afterOutside.selectedId,
    "ent-0002",
    "outside click preserves committed selection",
  );
  assert.equal(afterOutside.changeCount, changesBeforeClosedEsc);

  // AC-03B04–08: use native selection and full edited text, including an empty edit.
  await clickCenter('[data-focus-via-ref="primary"]');
  const beforeDeletion = await readPrimary();
  await keyPress("Delete", "Delete", 46);
  assert.equal((await readPrimary()).open, true);
  assert.equal((await readPrimary()).searchValue, "");
  assert.equal((await readPrimary()).selectedId, "ent-0002");
  assert.equal((await readPrimary()).changeCount, beforeDeletion.changeCount);
  assert.equal(
    (await readPrimary()).openChangeCount,
    beforeDeletion.openChangeCount + 1,
  );
  await keyPress("Escape", "Escape", 27);

  const beforePartialEdit = await readPrimary();
  await keyPress("Home", "Home", 36);
  await typeAll("A");
  assert.equal((await readPrimary()).searchValue, "ANguyễn Thị Lan");
  assert.equal(
    (await readPrimary()).openChangeCount,
    beforePartialEdit.openChangeCount + 1,
  );
  await keyPress("Escape", "Escape", 27);

  await send("Browser.grantPermissions", {
    origin,
    permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"],
  });
  for (const text of ["ENT-0002", "0988777"]) {
    const beforePaste = await readPrimary();
    await evaluate(`navigator.clipboard.writeText(${JSON.stringify(text)})`);
    await keyPress("v", "KeyV", 86, false, true);
    await until(
      `document.querySelector("#primary-input").value === ${JSON.stringify(text)} && !!document.querySelector('[data-option-avatar="ent-0002"]')`,
      "native Clipboard paste into selected input",
    );
    const afterPaste = await readPrimary();
    assert.equal(afterPaste.searchValue, text);
    assert.equal(
      afterPaste.searchChangeCount,
      beforePaste.searchChangeCount + 1,
    );
    assert.equal(afterPaste.openChangeCount, beforePaste.openChangeCount + 1);
    assert.equal(
      afterPaste.pageRequests,
      beforePaste.pageRequests + 1,
      "AC-05-29/30: closed edit + open emits strictly one initial request",
    );
    assert.equal(afterPaste.selectedId, "ent-0002");
    if (text === "ENT-0002") await keyPress("Escape", "Escape", 27);
  }
  await clickCenter('[data-option-avatar="ent-0002"]');
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).open === false`,
    "reselecting the same key closes the popup",
  );
  assert.equal(
    await evaluate(
      `JSON.parse(document.querySelector('[data-state="primary"]').textContent).changeCount`,
    ),
    changesBeforeClosedEsc,
    "same-key reselection emits zero selection callbacks",
  );

  // AC-03B15: all selected sizes keep their minimum and expand for a tall presentation.
  const richSelectedGeometry = {};
  await clickCenter('[data-layout-btn="primary-rich3"]');
  for (const [size, minimum] of [
    ["default", 36],
    ["medium", 40],
    ["large", 48],
  ]) {
    await clickCenter(`[data-size-btn="primary-${size}"]`);
    const geometry = await evaluate(`(() => {
      const details = document.querySelector('[data-selected-details="primary"]');
      const group = details.closest('[role="group"]');
      return {
        minimum: parseFloat(getComputedStyle(group).minHeight),
        height: group.getBoundingClientRect().height,
        actions: [...group.querySelectorAll('button')].map(button => {
          const rect = button.getBoundingClientRect();
          return [rect.width, rect.height, parseFloat(getComputedStyle(button.querySelector("svg")).width)];
        }),
        clipped: details.getBoundingClientRect().bottom > group.getBoundingClientRect().bottom ||
          group.scrollHeight > group.clientHeight,
      };
    })()`);
    assert.equal(geometry.minimum, minimum);
    assert.ok(geometry.height > minimum);
    assert.equal(geometry.clipped, false);
    const glyph = { default: 16, medium: 18, large: 20 }[size];
    const action = [minimum, minimum - 2, glyph];
    assert.deepEqual(geometry.actions, [action, action]);
    richSelectedGeometry[size] = geometry;
    await snap(`24-rich-selected-${size}`, '[data-harness="primary"]');
  }
  await clickCenter('[data-size-btn="primary-default"]');
  await clickCenter('[data-layout-btn="primary-rich2"]');

  // AC-SA08 / AC-SA09: clearable=false hides Clear Selection & blocks clear-press, while allowing Clear Search
  await clickCenter('[data-toggle-clearable="primary"]');
  assert.equal(
    await evaluate(
      `!!document.querySelector('[data-harness="primary"] button[aria-label="Xóa lựa chọn"]')`,
    ),
    false,
    "clearable=false hides Clear Selection",
  );
  await clickCenter('[data-focus-via-ref="primary"]');
  await keyPress("Escape", "Escape", 27);
  assert.equal(
    await evaluate(
      `JSON.parse(document.querySelector('[data-state="primary"]').textContent).selectedId`,
    ),
    "ent-0002",
  );
  await clickCenter("#primary-input");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).open === true`,
    "open while clearable=false",
  );
  await typeAll("Lan");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).searchValue === 'Lan'`,
    "typed while clearable=false",
  );
  await clickCenter(
    '[data-harness="primary"] button[aria-label="Xóa từ khóa tìm kiếm"]',
  );
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).searchValue === ''`,
    "Clear Search still works when clearable=false",
  );
  assert.equal(
    await evaluate(
      `JSON.parse(document.querySelector('[data-state="primary"]').textContent).selectedId`,
    ),
    "ent-0002",
  );
  await keyPress("Escape", "Escape", 27);
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).open === false`,
    "closed after clearable=false test",
  );
  await clickCenter('[data-toggle-clearable="primary"]');

  // AC-SA06: A distinct stable key emits one selection callback.
  await clickCenter("#primary-input");
  await until(
    `!!document.querySelector('[data-option-avatar="ent-0001"]')`,
    "unfiltered results are available for selecting B",
  );
  await clickCenter('[data-option-avatar="ent-0001"]');
  const beforeClear = await evaluate(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent)`,
  );
  assert.equal(beforeClear.selectedId, "ent-0001");
  assert.equal(beforeClear.changeCount, afterOutside.changeCount + 1);

  // AC-SA07: Clear Selection emits null strictly once and focuses input.
  const beforeClearChanges = beforeClear.changeCount;
  await clickCenter(
    '[data-harness="primary"] button[aria-label="Xóa lựa chọn"]',
  );
  const afterClear = await evaluate(`({
    state: JSON.parse(document.querySelector('[data-state="primary"]').textContent),
    activeId: document.activeElement?.id ?? null,
    inputVal: document.querySelector('#primary-input').value,
  })`);
  assert.equal(afterClear.state.selectedId, null);
  assert.equal(afterClear.state.open, false);
  assert.equal(
    afterClear.state.searchChangeCount,
    beforeClear.searchChangeCount,
  );
  assert.equal(afterClear.inputVal, "");
  assert.equal(
    afterClear.activeId,
    "primary-input",
    "Clear Selection restores focus to input",
  );
  assert.equal(
    afterClear.state.changeCount,
    beforeClearChanges + 1,
    "Clear Selection emits onChange(null) strictly once",
  );

  // AC-SA10: Consumer external reset value={null} clears UI without feedback loop
  await clickCenter("#primary-input");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).open === true`,
    "open to pick ent-0001 for external reset test",
  );
  await clickCenter('[data-option-avatar="ent-0001"]');
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).selectedId === 'ent-0001'`,
    "picked ent-0001",
  );
  const beforeResetChanges = (await readPrimary()).changeCount;
  await clickCenter('[data-refresh-selected="primary"]');
  const refreshed = await readPrimary();
  assert.equal(refreshed.selectedId, "ent-0001");
  assert.equal(refreshed.selectedName, "Hồ sơ đã cập nhật");
  assert.equal(refreshed.changeCount, beforeResetChanges);
  assert.equal(
    await evaluate(`document.querySelector("#primary-input").value`),
    "Hồ sơ đã cập nhật",
    "same-key metadata refresh updates the label and disabled selection stays committed",
  );
  assert.ok(
    await evaluate(
      `document.querySelector('[data-selected-presentation="primary"]').textContent.includes("Hồ sơ đã cập nhật")`,
    ),
  );
  await clickCenter('[data-reset-null="primary"]');
  await delay(40);
  const afterExternalReset = await evaluate(`({
    state: JSON.parse(document.querySelector('[data-state="primary"]').textContent),
    inputVal: document.querySelector('#primary-input').value,
    hasClearSel: !!document.querySelector('[data-harness="primary"] button[aria-label="Xóa lựa chọn"]'),
  })`);
  assert.equal(afterExternalReset.state.selectedId, null);
  assert.equal(afterExternalReset.inputVal, "");
  assert.equal(afterExternalReset.hasClearSel, false);
  assert.equal(
    afterExternalReset.state.changeCount,
    beforeResetChanges,
    "external value={null} reset triggers zero feedback onChange calls",
  );

  // AC23: Vietnamese IME composition + Empty state (06-empty)
  await clickCenter("#primary-input");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).open === true`,
    "open for IME",
  );
  await send("Input.imeSetComposition", {
    text: "Nguyễ",
    selectionStart: 5,
    selectionEnd: 5,
  });
  await send("Input.insertText", { text: "Nguyễn" });
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).loadedCount === 2`,
    "Vietnamese IME matches 2 rows",
  );
  await clickCenter(
    '[data-harness="primary"] button[aria-label="Xóa từ khóa tìm kiếm"]',
  );
  await typeAll("zzznomatch");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).statusKind === 'empty'`,
    "empty state shown",
  );
  await snap("06-empty", '[data-harness="primary"]');

  // Clear search input using backspace/select-all and restore 1,000 rows for infinite scroll
  await clickCenter(
    '[data-harness="primary"] button[aria-label="Xóa từ khóa tìm kiếm"]',
  );
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).loadedCount === 20`,
    "restored page 1 (20 rows)",
  );

  // AC15/AC16/AC17: Infinite scroll page 1 -> 2 -> 3 preserving scroll position
  const scrollPosBeforeAppend = await evaluate(`(() => {
    const vp = document.querySelector('[role="listbox"]').parentElement;
    vp.scrollTop = vp.scrollHeight;
    return vp.scrollTop;
  })()`);
  await delay(15);
  assert.equal(
    await readResultFooter(),
    "Đã tải 20 / 1.000 kết quả↑↓ để chọn · Enter xác nhận",
  );
  await snap("08-loading-more", '[data-harness="primary"]');
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).loadedCount === 40`,
    "infinite scroll appended page 2 (40 rows)",
  );
  const afterPage2 = await evaluate(`({
    state: JSON.parse(document.querySelector('[data-state="primary"]').textContent),
    scrollTop: document.querySelector('[role="listbox"]').parentElement.scrollTop
  })`);
  assert.equal(
    afterPage2.state.loadMoreRequests,
    1,
    "no duplicate loadMore requests for page 2",
  );
  assert.ok(
    afterPage2.scrollTop >= scrollPosBeforeAppend - 5,
    "scroll position preserved on append",
  );

  // Scroll to bottom again -> page 3 (60 rows)
  const scrollBeforeAppend3 = await evaluate(
    `document.querySelector('[role="listbox"]').parentElement.scrollTop`,
  );
  await evaluate(`(() => {
    const vp = document.querySelector('[role="listbox"]').parentElement;
    vp.scrollTop = vp.scrollHeight;
  })()`);
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).loadedCount === 60`,
    "infinite scroll appended page 3 (60 rows)",
  );
  const scrollAfterAppend3 = await evaluate(
    `document.querySelector('[role="listbox"]').parentElement.scrollTop`,
  );

  // AC20/AC21: Close, toggle FailMore, reopen (20 rows), scroll -> load-more fails keeping 20 rows, retry loads 40 rows
  await keyPress("Escape", "Escape", 27);
  await clickCenter('[data-toggle-fail-more="primary"]');
  await clickCenter("#primary-input");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).loadedCount === 20`,
    "reopened page 1 with FailMore=true",
  );
  const scrollBeforeLoadMoreError = await evaluate(`(() => {
    const vp = document.querySelector('[role="listbox"]').parentElement;
    vp.scrollTop = vp.scrollHeight;
    return vp.scrollTop;
  })()`);
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).paginationKind === 'load-more-error'`,
    "load-more-error shown",
  );
  const scrollAtLoadMoreError = await evaluate(
    `document.querySelector('[role="listbox"]').parentElement.scrollTop`,
  );
  assert.ok(
    scrollAtLoadMoreError >= scrollBeforeLoadMoreError - 5,
    "AC-05-42: load-more failure preserves scroll position",
  );
  assert.equal(
    await evaluate(
      `document.querySelectorAll('[role="listbox"] [role="option"]').length`,
    ),
    20,
    "20 loaded options retained on load-more error",
  );
  assert.equal(
    await readResultFooter(),
    "Đã tải 20 / 1.000 kết quả↑↓ để chọn · Enter xác nhận",
  );
  await snap("09-load-more-error", '[data-harness="primary"]');
  const retryBtnMeta = await evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Thử lại');
    const r = btn.getBoundingClientRect();
    return {
      presentation: btn.dataset.presentation ?? null,
      variant: btn.dataset.variant ?? null,
      x: r.left + r.width / 2,
      y: r.top + r.height / 2,
    };
  })()`);
  assert.equal(retryBtnMeta.variant, "ghost");
  assert.equal(retryBtnMeta.presentation, null);
  await send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: retryBtnMeta.x,
    y: retryBtnMeta.y,
    button: "left",
    clickCount: 1,
  });
  await send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: retryBtnMeta.x,
    y: retryBtnMeta.y,
    button: "left",
    clickCount: 1,
  });
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).loadedCount === 40`,
    "retry loaded page 2 (40 rows)",
  );
  const scrollAfterRetryPage2 = await evaluate(
    `document.querySelector('[role="listbox"]').parentElement.scrollTop`,
  );
  assert.ok(
    scrollAfterRetryPage2 >= scrollAtLoadMoreError - 5,
    "AC-05-43: retry append preserves scroll position",
  );
  // Keyboard activation of Shared ghost Button "Tải thêm" inside popup keeps popup open and restores focus
  const loadMoreBtnMeta = await evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Tải thêm');
    btn.focus();
    return {
      presentation: btn.dataset.presentation ?? null,
      variant: btn.dataset.variant ?? null,
      focusedText: document.activeElement?.textContent?.trim() ?? null,
    };
  })()`);
  assert.equal(loadMoreBtnMeta.presentation, null);
  assert.equal(loadMoreBtnMeta.variant, "ghost");
  assert.equal(
    loadMoreBtnMeta.focusedText,
    "Tải thêm",
    "Shared Button inside popup can hold keyboard focus",
  );
  await keyPress("Enter", "Enter", 13);
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).loadedCount === 60`,
    "keyboard Enter on Shared Button 'Tải thêm' loaded page 3 (60 rows)",
  );
  assert.equal(
    await evaluate(
      `JSON.parse(document.querySelector('[data-state="primary"]').textContent).open`,
    ),
    true,
    "popup remains open after Shared Button activation inside popup",
  );
  assert.equal(
    await evaluate(`document.activeElement?.id ?? null`),
    "primary-input",
    "activating Load More restores focus to combobox input",
  );

  // AC18 / AC-05-39 / AC-05-40: Filter change + reopen resets scrollTop to 0 and dataset to 20 beta items
  await keyPress("Escape", "Escape", 27);
  await clickCenter('[data-filter-btn="primary-beta"]');
  await clickCenter("#primary-input");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).loadedCount === 20 && document.querySelector('[role="listbox"]')?.parentElement.scrollTop === 0`,
    "filter reset dataset and scrollTop",
  );
  const scrollOnNewFilter = await evaluate(
    `document.querySelector('[role="listbox"]').parentElement.scrollTop`,
  );

  // Task 05 Stale Initial, Stale Append + Lock Ownership, Cancellation & No-Progress Verification
  const task05Evidence = {
    scrollMeasurements: {
      beforeAppend2: scrollPosBeforeAppend,
      afterAppend2: afterPage2.scrollTop,
      beforeAppend3: scrollBeforeAppend3,
      afterAppend3: scrollAfterAppend3,
      beforeLoadMoreError: scrollBeforeLoadMoreError,
      afterLoadMoreError: scrollAtLoadMoreError,
      afterRetryPage2: scrollAfterRetryPage2,
      afterFilterReset: scrollOnNewFilter,
    },
    staleInitialEvents: [],
    staleAppendEvents: [],
    staleAppendLockCheck: null,
    cancellationEvents: [],
    noProgress: {},
    observerLifecycle: {},
    popupActionFocus: {},
  };

  const toggleHeldPrimaryRequests = () =>
    evaluate(
      `document.querySelector('[data-hold-slow-requests="primary"]').click(); true;`,
    );
  const releasePrimaryRequest = (requestId) =>
    evaluate(
      `document.querySelector('[data-harness="primary"] [data-complete-request="${requestId}"]').click(); true;`,
    );

  // AC-05-31: Non-cancellable stale initial response ("99" slow vs "0004" fast)
  await keyPress("Escape", "Escape", 27);
  await clickCenter('[data-filter-btn="primary-all"]');
  await clickCenter('[data-clear-events="primary"]');
  await clickCenter('[data-toggle-stale="primary"]'); // StaleMode:true (non-cancellable)
  await toggleHeldPrimaryRequests();
  await clickCenter("#primary-input");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).open === true && JSON.parse(document.querySelector('[data-state="primary"]').textContent).statusKind === 'ready'`,
    "open for stale initial test",
  );
  await typeAll("99");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).events.some(e => e.query === '99' && e.kind === 'initial' && e.phase === 'started')`,
    "slow request '99' actually started",
  );
  await keyPress("a", "KeyA", 65, false, true);
  await typeAll("0004");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).events.some(e => e.query === '0004' && e.kind === 'initial' && e.phase === 'applied')`,
    "new initial result applied before releasing stale response",
  );
  const pendingInitial = (await readPrimary()).events.find(
    (e) => e.query === "99" && e.kind === "initial" && e.phase === "started",
  );
  await releasePrimaryRequest(pendingInitial.requestId);

  await until(
    `(() => {
      const s = JSON.parse(document.querySelector('[data-state="primary"]').textContent);
      return s.events.some(e => e.query === '0004' && e.kind === 'initial' && e.phase === 'applied') &&
             s.events.some(e => e.query === '99' && e.kind === 'initial' && e.phase === 'discarded');
    })()`,
    "fast '0004' applied AND slow '99' actually completed and discarded",
  );
  const afterStaleInitial = await readPrimary();
  task05Evidence.staleInitialEvents = afterStaleInitial.events;
  const reqA = afterStaleInitial.events.find(
    (e) => e.query === "99" && e.kind === "initial" && e.phase === "started",
  );
  const reqB = afterStaleInitial.events.find(
    (e) => e.query === "0004" && e.kind === "initial" && e.phase === "started",
  );
  assert.ok(reqA && reqB, "R06: both initial requests A and B started");
  const idxBy = (req, phase) =>
    afterStaleInitial.events.findIndex(
      (e) =>
        e.generation === req.generation &&
        e.requestId === req.requestId &&
        e.kind === "initial" &&
        e.phase === phase,
    );
  const aStartedIdx = idxBy(reqA, "started");
  const bStartedIdx = idxBy(reqB, "started");
  const bCompletedIdx = idxBy(reqB, "completed");
  const bAppliedIdx = idxBy(reqB, "applied");
  const aCompletedIdx = idxBy(reqA, "completed");
  const aDiscardedIdx = idxBy(reqA, "discarded");
  assert.ok(aStartedIdx >= 0 && bStartedIdx >= 0);
  assert.ok(bCompletedIdx >= 0 && bAppliedIdx >= 0);
  assert.ok(aCompletedIdx >= 0 && aDiscardedIdx >= 0);
  assert.ok(aStartedIdx < bStartedIdx, "R06: A started before B");
  assert.ok(bStartedIdx < bCompletedIdx, "R06: B started before B completed");
  assert.ok(bCompletedIdx < bAppliedIdx, "R06: B completed before B applied");
  assert.ok(
    bAppliedIdx < aCompletedIdx,
    "R06: B applied before stale A completed",
  );
  assert.ok(
    aCompletedIdx < aDiscardedIdx,
    "R06: stale A completed then discarded",
  );
  assert.equal(afterStaleInitial.loadedCount, 1);
  assert.equal(afterStaleInitial.total, 1);
  assert.equal(
    afterStaleInitial.events.some(
      (e) =>
        e.generation === reqA.generation &&
        e.requestId === reqA.requestId &&
        e.phase === "applied",
    ),
    false,
    "stale initial '99' must never apply",
  );
  assert.equal(
    await evaluate(
      `document.querySelector('[role="listbox"] [role="option"]').textContent.includes('ENT-0004')`,
    ),
    true,
    "rendered option belongs to newer 0004 dataset",
  );
  await keyPress("Escape", "Escape", 27);

  // AC-05-32 / AC-05-33: Non-cancellable stale append response + lock ownership protection
  await clickCenter('[data-clear-events="primary"]');
  await clickCenter('[data-toggle-slow-append="primary"]'); // SlowAppend:true (800ms '' vs 1100ms 'ENT-0')
  await clickCenter("#primary-input");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).loadedCount === 20 && JSON.parse(document.querySelector('[data-state="primary"]').textContent).statusKind === 'ready'`,
    "dataset A ('') page 1 ready",
  );
  const genABeforeAppend = (await readPrimary()).activeGeneration;
  await evaluate(`(() => {
    const vp = document.querySelector('[role="listbox"]').parentElement;
    vp.scrollTop = vp.scrollHeight;
  })()`);
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).events.some(e => e.query === '' && e.kind === 'append' && e.phase === 'started')`,
    "append A started",
  );
  await typeAll("ENT-0");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).events.some(e => e.query === 'ENT-0' && e.kind === 'initial' && e.phase === 'applied')`,
    "dataset B ('ENT-0') page 1 ready while append A in flight",
  );
  const genBAcquired = (await readPrimary()).activeGeneration;
  assert.notEqual(genBAcquired, genABeforeAppend);
  await evaluate(`(() => {
    const vp = document.querySelector('[role="listbox"]').parentElement;
    vp.scrollTop = vp.scrollHeight;
  })()`);
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).events.some(e => e.query === 'ENT-0' && e.kind === 'append' && e.phase === 'started')`,
    "append B started and owns lock",
  );
  const appendBStartedState = await readPrimary();
  const loadMoreCountWhileBPending = appendBStartedState.loadMoreRequests;
  const pendingAppend = appendBStartedState.events.find(
    (e) => e.query === "" && e.kind === "append" && e.phase === "started",
  );
  await releasePrimaryRequest(pendingAppend.requestId);
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).events.some(e => e.query === '' && e.kind === 'append' && e.phase === 'discarded')`,
    "stale append A completed and discarded BEFORE append B finishes",
  );
  const rightAfterStaleADiscard = await readPrimary();
  assert.equal(
    rightAfterStaleADiscard.lockOwner?.generation,
    genBAcquired,
    "AC-05-33: discarding stale append A must preserve append B's active lock",
  );
  assert.equal(rightAfterStaleADiscard.paginationKind, "loading-more");
  // Scrolling bottom while B is still pending must not trigger duplicate append
  await evaluate(`(() => {
    const vp = document.querySelector('[role="listbox"]').parentElement;
    vp.scrollTop = vp.scrollHeight;
  })()`);
  await delay(30);
  assert.equal(
    (await readPrimary()).loadMoreRequests,
    loadMoreCountWhileBPending,
    "duplicate trigger blocked while append B lock still held",
  );
  task05Evidence.staleAppendLockCheck = {
    genA: genABeforeAppend,
    genB: genBAcquired,
    lockOwnerRightAfterStaleADiscarded: rightAfterStaleADiscard.lockOwner,
    paginationKindWhilePending: rightAfterStaleADiscard.paginationKind,
    loadMoreCountBefore: loadMoreCountWhileBPending,
    loadMoreCountAfterExtraScroll: (await readPrimary()).loadMoreRequests,
  };
  await releasePrimaryRequest(appendBStartedState.lockOwner.requestId);
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).events.some(e => e.query === 'ENT-0' && e.kind === 'append' && e.phase === 'applied')`,
    "append B completed and applied",
  );
  const afterAppendB = await readPrimary();
  task05Evidence.staleAppendEvents = afterAppendB.events;
  const reqAppendA = afterAppendB.events.find(
    (e) => e.query === "" && e.kind === "append" && e.phase === "started",
  );
  const reqInitB = afterAppendB.events.find(
    (e) => e.query === "ENT-0" && e.kind === "initial" && e.phase === "applied",
  );
  const reqAppendB = afterAppendB.events.find(
    (e) => e.query === "ENT-0" && e.kind === "append" && e.phase === "started",
  );
  assert.ok(reqAppendA && reqInitB && reqAppendB, "R06: append A & B tracked");
  const idxApp = (req, kind, phase) =>
    afterAppendB.events.findIndex(
      (e) =>
        e.generation === req.generation &&
        e.requestId === req.requestId &&
        e.kind === kind &&
        e.phase === phase,
    );
  const appAStarted = idxApp(reqAppendA, "append", "started");
  const initBApplied = idxApp(reqInitB, "initial", "applied");
  const appBStarted = idxApp(reqAppendB, "append", "started");
  const appACompleted = idxApp(reqAppendA, "append", "completed");
  const appADiscarded = idxApp(reqAppendA, "append", "discarded");
  const appBCompleted = idxApp(reqAppendB, "append", "completed");
  const appBApplied = idxApp(reqAppendB, "append", "applied");
  assert.ok(appAStarted < initBApplied, "R06: append A started before B ready");
  assert.ok(initBApplied < appBStarted, "R06: B ready before append B started");
  assert.ok(
    appBStarted < appACompleted,
    "R06: append B started before A completed",
  );
  assert.ok(
    appACompleted < appADiscarded,
    "R06: append A completed then discarded",
  );
  assert.ok(
    appADiscarded < appBCompleted,
    "R06: append A discarded before B completed",
  );
  assert.ok(
    appBCompleted < appBApplied,
    "R06: append B completed then applied",
  );
  assert.equal(afterAppendB.loadedCount, 40);
  assert.equal(afterAppendB.lockOwner, null);
  assert.equal(
    afterAppendB.events.some(
      (e) =>
        e.generation === reqAppendA.generation &&
        e.requestId === reqAppendA.requestId &&
        e.phase === "applied",
    ),
    false,
    "stale append A must never apply onto dataset B",
  );
  await keyPress("Escape", "Escape", 27);
  await clickCenter('[data-toggle-stale="primary"]'); // StaleMode:false (cancellable)
  await toggleHeldPrimaryRequests();

  // Cancellation path & AC-05-49 (close during pending request does not reopen or lock next open)
  await clickCenter('[data-filter-btn="primary-all"]');
  await clickCenter('[data-clear-events="primary"]');
  await clickCenter("#primary-input");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).statusKind === 'ready'`,
    "open for cancellation test",
  );
  await evaluate(`(() => {
    const vp = document.querySelector('[role="listbox"]').parentElement;
    vp.scrollTop = vp.scrollHeight;
  })()`);
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).events.some(e => e.kind === 'append' && e.phase === 'started')`,
    "pending append started in cancellable mode",
  );
  await keyPress("Escape", "Escape", 27);
  await delay(100);
  const afterCancelClose = await readPrimary();
  task05Evidence.cancellationEvents = afterCancelClose.events;
  assert.equal(afterCancelClose.open, false);
  assert.equal(afterCancelClose.lockOwner, null);
  assert.equal(
    afterCancelClose.events.some(
      (e) => e.kind === "append" && e.phase === "cancelled",
    ),
    true,
    "closing popup records explicit cancellation under cancellable policy",
  );
  await clickCenter('[data-toggle-slow-append="primary"]'); // SlowAppend:false

  // No-progress modes (AC-05-34 / AC-05-35 / AC-05-36): duplicate, empty page + hasMore, same offset
  for (const mode of ["duplicate", "empty", "same-offset"]) {
    await clickCenter('[data-cycle-no-progress="primary"]');
    await clickCenter("#primary-input");
    await until(
      `JSON.parse(document.querySelector('[data-state="primary"]').textContent).loadedCount === 20 && JSON.parse(document.querySelector('[data-state="primary"]').textContent).statusKind === 'ready'`,
      `ready for no-progress mode=${mode}`,
    );
    const beforeTrigger = (await readPrimary()).loadMoreRequests;
    await evaluate(`(() => {
      const vp = document.querySelector('[role="listbox"]').parentElement;
      vp.scrollTop = vp.scrollHeight;
    })()`);
    await until(
      `JSON.parse(document.querySelector('[data-state="primary"]').textContent).paginationKind === 'load-more-error'`,
      `no-progress mode=${mode} transitions cleanly to load-more-error`,
    );
    await delay(150);
    const afterNoProg = await readPrimary();
    assert.equal(
      afterNoProg.loadMoreRequests,
      beforeTrigger + 1,
      `no-progress mode=${mode} must not loop infinitely`,
    );
    assert.equal(afterNoProg.loadedCount, 20);
    task05Evidence.noProgress[mode] = {
      paginationKind: afterNoProg.paginationKind,
      loadedCount: afterNoProg.loadedCount,
      loadMoreDelta: afterNoProg.loadMoreRequests - beforeTrigger,
    };
    await keyPress("Escape", "Escape", 27);
  }
  await clickCenter('[data-cycle-no-progress="primary"]'); // back to "off"

  // R01 / R02 / R03 Verification: Committed-render dataset identity snapshots & synchronous duplicate Initial Retry
  await clickCenter('[data-clear-commits="primary"]');
  await clickCenter("#primary-input");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).statusKind === 'ready'`,
    "R01: initial dataset A ready",
  );
  await typeAll("0004");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).statusKind === 'ready' && JSON.parse(document.querySelector('[data-state="primary"]').textContent).loadedCount === 1`,
    "R01: query B '0004' ready",
  );
  const genBeforeNonce = (await readPrimary()).activeGeneration;
  await evaluate(
    `document.querySelector('[data-bump-nonce="primary"]').click()`,
  );
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).statusKind === 'ready' && JSON.parse(document.querySelector('[data-state="primary"]').textContent).activeGeneration !== ${genBeforeNonce}`,
    "R01: refresh nonce moved to new ready generation",
  );
  await keyPress("Escape", "Escape", 27);
  await clickCenter('[data-filter-btn="primary-beta"]');
  await clickCenter("#primary-input");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).statusKind === 'ready'`,
    "R01: group beta ready",
  );
  await keyPress("Escape", "Escape", 27);
  await clickCenter('[data-filter-btn="primary-all"]');
  const commitSnapshots = await evaluate(
    `JSON.parse(document.querySelector('[data-commit-log="primary"]').textContent)`,
  );
  for (const snapRow of commitSnapshots) {
    if (snapRow.exposedStatus === "ready") {
      assert.equal(
        snapRow.acceptedQuery,
        snapRow.query,
        "AC-R01: no stale query in ready commit",
      );
      assert.equal(
        snapRow.acceptedGroup,
        snapRow.group,
        "AC-R02: no stale group in ready commit",
      );
      assert.equal(
        snapRow.acceptedNonce,
        snapRow.nonce,
        "AC-R03: no stale nonce in ready commit",
      );
      assert.equal(
        snapRow.acceptedGeneration,
        snapRow.activeGeneration,
        "AC-R01..03: active generation matches accepted generation",
      );
    }
  }
  assert.equal(
    commitSnapshots.some(
      (s) =>
        s.nonce === 1 &&
        s.exposedStatus === "loading" &&
        s.exposedItemCount === 0,
    ),
    true,
    "AC-R03: nonce transition immediately exposed loading with 0 items",
  );
  assert.equal(
    commitSnapshots.some(
      (s) =>
        s.query === "0004" &&
        s.exposedStatus === "loading" &&
        s.exposedItemCount === 0,
    ),
    true,
    "AC-R01: query transition immediately gated stale items before effect settled",
  );
  task05Evidence.commitSnapshotSummary = {
    count: commitSnapshots.length,
    sampleTransitionTo0004: commitSnapshots
      .filter((s) => s.query === "0004")
      .slice(0, 3),
    sampleTransitionNonce: commitSnapshots
      .filter((s) => s.nonce === 1)
      .slice(0, 3),
  };

  // R03 / AC-R07 / AC-R08: Synchronous double Initial Retry invokes gate twice in same event -> strictly 1 request
  await clickCenter('[data-toggle-fail-initial="primary"]');
  await clickCenter("#primary-input");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).statusKind === 'error'`,
    "R03: initial error state ready for double retry",
  );
  await evaluate(
    `document.querySelector('[data-clear-events="primary"]').click()`,
  );
  const preDoubleRetry = await readPrimary();
  await evaluate(
    `document.querySelector('[data-double-initial-retry="primary"]').click()`,
  );
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).statusKind === 'ready' && JSON.parse(document.querySelector('[data-state="primary"]').textContent).loadedCount === 20`,
    "R03: retry succeeded with 20 items",
  );
  const postDoubleRetry = await readPrimary();
  const retryInitialStarted = postDoubleRetry.events.filter(
    (e) =>
      e.generation === preDoubleRetry.activeGeneration &&
      e.kind === "initial" &&
      e.phase === "started",
  );
  assert.equal(
    retryInitialStarted.length,
    1,
    "AC-R07: synchronous double Initial Retry starts strictly 1 request",
  );
  assert.equal(
    postDoubleRetry.pageRequests,
    preDoubleRetry.pageRequests + 1,
    "AC-R07: pageRequests increments once",
  );
  task05Evidence.doubleInitialRetry = {
    generation: preDoubleRetry.activeGeneration,
    startedCount: retryInitialStarted.length,
    pageRequestDelta:
      postDoubleRetry.pageRequests - preDoubleRetry.pageRequests,
    events: postDoubleRetry.events,
  };
  await keyPress("Escape", "Escape", 27);

  // AC14: Selected item outside current results retains selection
  await clickCenter('[data-set-outside="primary"]');
  await clickCenter("#primary-input");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).open === true`,
    "open with outside selection",
  );
  assert.equal(
    await evaluate(
      `JSON.parse(document.querySelector('[data-state="primary"]').textContent).selectedId`,
    ),
    "ent-outside-9999",
  );
  await keyPress("Escape", "Escape", 27);

  // AC11: Disabled state cannot open & capture 04-disabled
  await clickCenter('[data-toggle-disabled="primary"]');
  await clickCenter("#primary-input");
  await delay(60);
  assert.equal(
    await evaluate(
      `JSON.parse(document.querySelector('[data-state="primary"]').textContent).open`,
    ),
    false,
    "disabled combobox cannot open",
  );
  await snap("04-disabled", '[data-harness="primary"]');

  // AC25 / AC-SA15 / AC-SA16 & Form serialization: IME Enter safety + plain combobox inside <form>
  await clickCenter("#plain-combobox-input");
  await until(
    `!!document.querySelector('[role="listbox"]')`,
    "plain form combobox opened",
  );
  await typeAll("khong-co-ket-qua");
  await until(
    `document.querySelectorAll('[role="listbox"] [role="option"]').length === 0`,
    "empty search has no selectable options",
  );
  await keyPress("Enter", "Enter", 13);
  const afterEmptyEnter = await evaluate(
    `JSON.parse(document.querySelector('[data-form-state]').textContent)`,
  );
  assert.equal(afterEmptyEnter.selectedId, null);
  assert.equal(afterEmptyEnter.submits, 0);
  await clickCenter("#plain-combobox-input");
  await clickCenter(
    '[data-form-harness] button[aria-label="Xóa từ khóa tìm kiếm"]',
  );

  // Drive a trusted Enter key during an active Vietnamese IME composition.
  await keyPress("ArrowDown", "ArrowDown", 40);
  await evaluate(`(() => {
    const input = document.querySelector("#plain-combobox-input");
    let composing = false;
    input.addEventListener("compositionstart", () => { composing = true; });
    input.addEventListener("compositionend", () => { composing = false; });
    input.addEventListener("keydown", (event) => {
      if (event.isTrusted && event.code === "Enter" && composing) {
        input.dataset.imeEnter = "true";
      }
    });
  })()`);
  await send("Input.imeSetComposition", {
    text: "Nguyễ",
    selectionStart: 5,
    selectionEnd: 5,
  });
  // Composition input can clear the highlight, so establish it again before Enter.
  await keyPress("ArrowDown", "ArrowDown", 40);
  const activeDescendantRole = await evaluate(
    `document.getElementById(document.querySelector("#plain-combobox-input").getAttribute("aria-activedescendant"))?.getAttribute("role")`,
  );
  assert.equal(
    activeDescendantRole,
    "option",
    "IME Enter is tested while an option is highlighted",
  );
  await send("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Process",
    code: "Enter",
    windowsVirtualKeyCode: 229,
  });
  await send("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "Enter",
    code: "Enter",
    windowsVirtualKeyCode: 13,
  });
  await delay(40);
  assert.equal(
    await evaluate(
      `document.querySelector("#plain-combobox-input").dataset.imeEnter`,
    ),
    "true",
    "trusted Enter keydown reached the input while composition was active",
  );
  // Also cover a browser reporting key="Enter" and isComposing.
  await evaluate(`(() => {
    const el = document.querySelector('#plain-combobox-input');
    const ev = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, isComposing: true });
    el.dispatchEvent(ev);
  })()`);
  await delay(40);
  const duringImeState = await evaluate(
    `JSON.parse(document.querySelector('[data-form-state]').textContent)`,
  );
  assert.equal(
    duringImeState.selectedId,
    null,
    "Enter during active IME composition must NOT commit highlighted option",
  );
  assert.equal(
    duringImeState.submits,
    0,
    "Enter during active IME composition must NOT submit form",
  );
  await send("Input.insertText", { text: "Nguyễn" });
  await until(
    `JSON.parse(document.querySelector('[data-form-state]').textContent).search === "Nguyễn" && document.querySelector("#plain-combobox-input").value === "Nguyễn"`,
    "committed Vietnamese composition text remains in the real input and query",
  );
  await keyPress("ArrowDown", "ArrowDown", 40);
  await keyPress("Enter", "Enter", 13);
  const formState = await evaluate(
    `JSON.parse(document.querySelector('[data-form-state]').textContent)`,
  );
  assert.equal(formState.selectedId, "ent-0001");
  assert.equal(
    formState.submits,
    0,
    "Enter to select option must not submit parent form",
  );
  const plainAx = await getAxCombobox("#plain-combobox-input");
  assert.equal(
    plainAx?.value?.value,
    "Nguyễn Thị Lan",
    "plain closed selected combobox exposes getItemLabel(value) in AX tree",
  );
  await snap("22-closed-plain-selected", "[data-form-harness]");
  await clickCenter("[data-form-submit]");
  const submittedForm = await evaluate(
    `JSON.parse(document.querySelector('[data-form-state]').textContent)`,
  );
  assert.equal(submittedForm.submits, 1);
  assert.equal(
    submittedForm.lastFormValue,
    "ent-0001",
    "form value serializes stable key",
  );

  // AC-03B11: reach Clear Selection by native reverse Tab from the submit button.
  await keyPress("Tab", "Tab", 9, true);
  assert.equal(
    await evaluate(`document.activeElement.getAttribute("aria-label")`),
    "Xóa lựa chọn",
  );
  await keyPress("Enter", "Enter", 13);
  const afterKeyboardClear = await evaluate(`({
    ...JSON.parse(document.querySelector('[data-form-state]').textContent),
    focus: document.activeElement.id,
    expanded: document.querySelector("#plain-combobox-input").getAttribute("aria-expanded"),
  })`);
  assert.equal(afterKeyboardClear.selectedId, null);
  assert.equal(afterKeyboardClear.changeCount, submittedForm.changeCount + 1);
  assert.equal(afterKeyboardClear.submits, submittedForm.submits);
  assert.equal(afterKeyboardClear.focus, "plain-combobox-input");
  assert.equal(afterKeyboardClear.expanded, "false");

  // Fixture A: Plain 1-line options across default (36), medium (40), large (48)
  const measureOpenControl = async (inputSelector) =>
    evaluate(`(() => {
      const inp = document.querySelector(${JSON.stringify(inputSelector)});
      const group = inp.closest('[role="group"]');
      const listbox = document.querySelector('[role="listbox"]');
      const viewport = listbox.parentElement;
      const opt = listbox.querySelector('[role="option"]');
      const optStyle = getComputedStyle(opt);
      const optRect = opt.getBoundingClientRect();
      const indicator = opt.querySelector('[aria-hidden="true"]')?.parentElement;
      const indRect = indicator ? indicator.getBoundingClientRect() : null;
      return {
        inputH: Math.round(group.getBoundingClientRect().height * 100) / 100,
        optDataSize: opt.dataset.size ?? null,
        optMinHeight: parseFloat(optStyle.minHeight),
        optH: Math.round(optRect.height * 100) / 100,
        optNotClipped: opt.scrollHeight <= opt.clientHeight + 1,
        indicatorInside: indRect
          ? indRect.right <= optRect.right + 0.5 &&
            indRect.bottom <= optRect.bottom + 0.5 &&
            indRect.top >= optRect.top - 0.5
          : true,
        noHorizontalOverflow: viewport.scrollWidth <= viewport.clientWidth + 1,
      };
    })()`);

  const plainBaseline = {};
  for (const [s, expectedPx, snapName] of [
    ["default", 36, "13-plain-default"],
    ["medium", 40, "14-plain-medium"],
    ["large", 48, "15-plain-large"],
  ]) {
    await clickCenter(`[data-plain-size-btn="${s}"]`);
    await clickCenter("#plain-combobox-input");
    await until(
      `!!document.querySelector('[role="listbox"] [role="option"]')`,
      `plain ${s} open`,
    );
    const m = await measureOpenControl("#plain-combobox-input");
    plainBaseline[s] = m;
    assert.equal(m.optDataSize, s, `plain option data-size=${s}`);
    assert.equal(m.inputH, expectedPx, `plain ${s} input height ${expectedPx}`);
    assert.equal(
      m.optMinHeight,
      expectedPx,
      `plain ${s} option minHeight ${expectedPx}`,
    );
    assert.equal(
      Math.round(m.optH),
      expectedPx,
      `plain ${s} 1-line option actual height ${expectedPx}px (no 48px bloat)`,
    );
    assert.equal(m.noHorizontalOverflow, true);
    await snap(snapName, "[data-form-harness]");
    await keyPress("Escape", "Escape", 27);
    await delay(30);
  }
  await clickCenter('[data-plain-size-btn="default"]');

  // Re-enable primary harness to verify Fixture C (rich 3-line) & Fixture D (long wrapping label)
  await clickCenter('[data-toggle-disabled="primary"]');
  await clickCenter('[data-layout-btn="primary-rich3"]');
  await clickCenter("#primary-input");
  await until(
    `!!document.querySelector('[data-rich3-item]')`,
    "rich 3-line open",
  );
  // Select item 1 so ItemIndicator renders inside rich 3-line and measure selected + expanded height
  await clickCenter('[data-rich3-item="ent-0001"]');
  await clickCenter("#primary-input");
  await until(
    `!!document.querySelector('[data-rich3-item="ent-0001"]')`,
    "rich 3-line reopen with indicator",
  );
  const rich3Geo = await measureOpenControl("#primary-input");
  assert.equal(rich3Geo.optDataSize, "default");
  assert.equal(rich3Geo.optMinHeight, 36);
  assert.ok(
    rich3Geo.optH > openGeo.optH,
    `rich 3-line height (${rich3Geo.optH}) expands naturally past 2-line (${openGeo.optH})`,
  );
  assert.equal(rich3Geo.optNotClipped, true, "rich 3-line not clipped");
  assert.equal(
    rich3Geo.indicatorInside,
    true,
    "selected indicator fits inside rich 3-line row",
  );
  assert.equal(rich3Geo.noHorizontalOverflow, true);
  await snap("16-rich-3line", '[data-harness="primary"]');
  await keyPress("Escape", "Escape", 27);

  await clickCenter('[data-layout-btn="primary-long"]');
  await clickCenter("#primary-input");
  await until(
    `!!document.querySelector('[data-long-item]')`,
    "long wrapping option open",
  );
  const longGeo = await measureOpenControl("#primary-input");
  assert.equal(longGeo.optDataSize, "default");
  assert.equal(longGeo.optMinHeight, 36);
  assert.ok(
    longGeo.optH >= openGeo.optH,
    `long wrapping label expands naturally (optH=${longGeo.optH})`,
  );
  assert.equal(longGeo.optNotClipped, true, "long label not clipped");
  assert.equal(
    longGeo.indicatorInside,
    true,
    "selected indicator stays aligned on long wrapping row",
  );
  assert.equal(longGeo.noHorizontalOverflow, true);
  await snap("17-long-label", '[data-harness="primary"]');
  await keyPress("Escape", "Escape", 27);
  await clickCenter('[data-layout-btn="primary-rich2"]');
  await clickCenter(
    '[data-harness="primary"] button[aria-label="Xóa lựa chọn"]',
  );

  // Dynamic Token Override Tests (mandatory AC-OS11) with exact try/finally inline + priority restoration
  const tokenMatrix = [
    ["--control-size-default", "42px", { default: 42, medium: 40, large: 48 }],
    ["--control-size-medium", "46px", { default: 36, medium: 46, large: 48 }],
    ["--control-size-large", "54px", { default: 36, medium: 40, large: 54 }],
  ];
  const dynamicTokenResults = {};
  for (const [token, overrideVal, expectedBySize] of tokenMatrix) {
    const prev = await evaluate(`(() => {
      const s = document.documentElement.style;
      const prevVal = s.getPropertyValue(${JSON.stringify(token)});
      const prevPrio = s.getPropertyPriority(${JSON.stringify(token)});
      s.setProperty(${JSON.stringify(token)}, ${JSON.stringify(overrideVal)});
      return { prevVal, prevPrio };
    })()`);
    try {
      const measured = {};
      for (const s of ["default", "medium", "large"]) {
        await clickCenter(`[data-plain-size-btn="${s}"]`);
        await clickCenter("#plain-combobox-input");
        await until(
          `!!document.querySelector('[role="listbox"] [role="option"]')`,
          `override ${token}=${overrideVal} plain ${s}`,
        );
        const m = await measureOpenControl("#plain-combobox-input");
        measured[s] = m;
        assert.equal(
          m.inputH,
          expectedBySize[s],
          `${token}=${overrideVal} input(${s}) expected ${expectedBySize[s]}, got ${m.inputH}`,
        );
        assert.equal(
          m.optMinHeight,
          expectedBySize[s],
          `${token}=${overrideVal} option(${s}) minHeight expected ${expectedBySize[s]}, got ${m.optMinHeight}`,
        );
        await keyPress("Escape", "Escape", 27);
        await delay(20);
      }

      if (token === "--control-size-default") {
        // Confirm Portal rich option receives overridden minHeight without squishing content
        await clickCenter("#primary-input");
        await until(
          `JSON.parse(document.querySelector('[data-state="primary"]').textContent).statusKind === 'ready'`,
          "portal rich open under default override",
        );
        const richOver = await measureOpenControl("#primary-input");
        assert.equal(
          richOver.optMinHeight,
          42,
          "portal rich option receives --control-size-default=42px minHeight",
        );
        assert.ok(
          richOver.optH >= 48 && richOver.optNotClipped,
          `rich option never squished smaller than content (optH=${richOver.optH})`,
        );
        await keyPress("Escape", "Escape", 27);
      }

      dynamicTokenResults[token] = measured;
    } finally {
      await evaluate(`(() => {
        const s = document.documentElement.style;
        const prevVal = ${JSON.stringify(prev.prevVal)};
        const prevPrio = ${JSON.stringify(prev.prevPrio)};
        if (prevVal) s.setProperty(${JSON.stringify(token)}, prevVal, prevPrio);
        else s.removeProperty(${JSON.stringify(token)});
      })()`);
    }

    // Verify restoration back to baseline (36px / 40px / 48px)
    await clickCenter('[data-plain-size-btn="default"]');
    await clickCenter("#plain-combobox-input");
    await until(
      `!!document.querySelector('[role="listbox"] [role="option"]')`,
      `restored check after ${token}`,
    );
    const restoredGeo = await measureOpenControl("#plain-combobox-input");
    assert.equal(
      restoredGeo.inputH,
      36,
      `default input height restored to 36px after ${token}`,
    );
    assert.equal(
      restoredGeo.optMinHeight,
      36,
      `default option minHeight restored to 36px after ${token}`,
    );
    await keyPress("Escape", "Escape", 27);
    await delay(20);
  }

  // AC24 / AC-SA14 + Fixture E: Native Shared Overlay modal compatibility + autoFocus without premature popup + size propagation
  await clickCenter("[data-open-overlay]");
  await until(
    `document.querySelector('dialog')?.open === true`,
    "Overlay opened",
  );
  const modalAutoFocus = await evaluate(`({
    activeId: document.activeElement?.id ?? null,
    open: JSON.parse(document.querySelector('[data-state="modal"]').textContent).open,
  })`);
  assert.equal(
    modalAutoFocus.activeId,
    "modal-input",
    "autoFocus moves focus onto modal combobox input inside Shared Overlay",
  );
  assert.equal(
    modalAutoFocus.open,
    false,
    "autoFocus must not prematurely open popup inside Shared Overlay",
  );
  await clickCenter('[data-set-outside="modal"]');
  await clickCenter('[data-focus-via-ref="modal"]');
  const modalBeforeClear = await evaluate(
    `JSON.parse(document.querySelector('[data-state="modal"]').textContent)`,
  );
  await keyPress("Tab", "Tab", 9);
  assert.equal(
    await evaluate(`document.activeElement.getAttribute("aria-label")`),
    "Xóa lựa chọn",
  );
  await keyPress(" ", "Space", 32);
  const modalAfterClear = await evaluate(`({
    ...JSON.parse(document.querySelector('[data-state="modal"]').textContent),
    focus: document.activeElement.id,
    dialogOpen: document.querySelector("dialog").open,
  })`);
  assert.equal(modalAfterClear.selectedId, null);
  assert.equal(modalAfterClear.changeCount, modalBeforeClear.changeCount + 1);
  assert.equal(
    modalAfterClear.openChangeCount,
    modalBeforeClear.openChangeCount,
  );
  assert.equal(modalAfterClear.focus, "modal-input");
  assert.equal(modalAfterClear.dialogOpen, true);
  await clickCenter('[data-layout-btn="modal-plain"]');
  const modalSizes = {};
  for (const [s, expectedPx] of [
    ["default", 36],
    ["medium", 40],
    ["large", 48],
  ]) {
    await clickCenter(`[data-size-btn="modal-${s}"]`);
    await clickCenter("#modal-input");
    await until(
      `JSON.parse(document.querySelector('[data-state="modal"]').textContent).statusKind === 'ready'`,
      `modal plain ${s} loaded`,
    );
    const modalGeo = await measureOpenControl("#modal-input");
    modalSizes[s] = modalGeo;
    assert.equal(
      modalGeo.optDataSize,
      s,
      `modal portal option preserves data-size=${s}`,
    );
    assert.equal(modalGeo.inputH, expectedPx);
    assert.equal(modalGeo.optMinHeight, expectedPx);
    assert.equal(Math.round(modalGeo.optH), expectedPx);
    if (s === "medium") {
      await snap("18-modal-plain-medium");
    }
    await keyPress("Escape", "Escape", 27);
    await delay(30);
  }
  await clickCenter('[data-size-btn="modal-default"]');
  await clickCenter('[data-layout-btn="modal-rich2"]');
  await clickCenter("#modal-input");
  await until(
    `JSON.parse(document.querySelector('[data-state="modal"]').textContent).statusKind === 'ready'`,
    "modal combobox loaded",
  );
  assert.equal(
    await evaluate(
      `document.querySelector('dialog').contains(document.querySelector('[role="listbox"]'))`,
    ),
    true,
    "popup portal stays inside <dialog> top layer",
  );
  await snap("10-inside-dialog");
  // Tab / Shift+Tab inside Overlay while popup open -> closes popup/keeps focus inside dialog
  await keyPress("Tab", "Tab", 9);
  await delay(40);
  assert.equal(
    await evaluate(
      `document.querySelector('dialog').contains(document.activeElement)`,
    ),
    true,
    "Tab moves focus while staying inside native <dialog>",
  );
  await keyPress("Tab", "Tab", 9, true); // Shift+Tab back inside dialog
  await delay(40);
  assert.equal(
    await evaluate(
      `document.querySelector('dialog').contains(document.activeElement)`,
    ),
    true,
    "Shift+Tab keeps focus contained inside native <dialog>",
  );
  await clickCenter("#modal-input");
  await until(
    `JSON.parse(document.querySelector('[data-state="modal"]').textContent).open === true`,
    "reopen modal combobox for Escape test",
  );
  await keyPress("Escape", "Escape", 27);
  await delay(60);
  assert.equal(
    await evaluate(`document.querySelector('dialog').open`),
    true,
    "1st Escape closes dropdown only",
  );
  await keyPress("Escape", "Escape", 27);
  await delay(60);
  assert.equal(
    await evaluate(`document.querySelector('dialog')?.open ?? false`),
    false,
    "2nd Escape closes Overlay",
  );

  // 11-popup-flip at 1280x800
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 800,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await evaluate(
    `document.querySelector('#flip-combobox-input').scrollIntoView({ block: 'end' })`,
  );
  await delay(60);
  await clickCenter("#flip-combobox-input");
  await until(
    `!!document.querySelector('[role="listbox"]')`,
    "flip popup opened",
  );
  const flipSide = await evaluate(
    `document.querySelector('[role="listbox"]')?.closest('[data-side]')?.dataset.side ?? null`,
  );
  console.log("FLIP_SIDE", flipSide);
  await snap("11-popup-flip");
  await keyPress("Escape", "Escape", 27);

  // AC26: Mobile 390x844 & 375x812 touch + responsive bounds + 12-mobile
  for (const [mW, mH] of [
    [390, 844],
    [375, 812],
  ]) {
    await send("Emulation.setDeviceMetricsOverride", {
      width: mW,
      height: mH,
      deviceScaleFactor: 2,
      mobile: true,
      hasTouch: true,
    });
    await evaluate(
      `document.querySelector('#plain-combobox-input').scrollIntoView({ block: 'start' });`,
    );
    await delay(60);
    const mobilePt = await evaluate(`(() => {
      const r = document.querySelector('#plain-combobox-input').getBoundingClientRect();
      return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
    })()`);
    await send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: mobilePt.x, y: mobilePt.y }],
    });
    await send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await until(
      `!!document.querySelector('[role="listbox"]')`,
      `mobile ${mW}x${mH} touch opened listbox`,
    );
    const overflowOk = await evaluate(
      `document.documentElement.scrollWidth <= innerWidth`,
    );
    assert.equal(
      overflowOk,
      true,
      `no horizontal page overflow on ${mW}x${mH} mobile`,
    );
    if (mW === 390) {
      await snap("12-mobile");
    }
    await keyPress("Escape", "Escape", 27);
    await delay(50);
  }
  const mobileOverflow = true;

  // Source-driven visual reference renders the actual shared component without debug UI.
  const referenceInput = "#reference-customer-selector";
  const referenceLabel = "Nguyễn Thị Lan (KH000125) · 0988 123 456";
  const referenceCount = "Hiển thị 11 khách hàng hợp lệ";
  const resultHint = "↑↓ để chọn · Enter xác nhận";
  const refFirstOption = '[data-reference-option="reference-001"]';

  const referenceViewport = (width, height, mobile = false) =>
    send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile,
    });

  const openReference = async (scenario, field, launch = false) => {
    const params = new URLSearchParams({ mode: "reference", scenario });
    if (field) params.set("field", String(field));
    if (launch) params.set("launch", "1");
    await send("Page.navigate", { url: `${origin}/?${params}` });
    if (launch) {
      await until(
        `!!document.querySelector("[data-reference-launch]")`,
        "reference launcher mounted",
      );
      await clickCenter("[data-reference-launch]");
    }
    await until(
      `document.querySelector("dialog")?.open && !!document.querySelector(${JSON.stringify(referenceInput)})`,
      `reference dialog ready: ${scenario}`,
    );
    await evaluate("document.fonts.ready.then(() => true)");
  };

  const measureReference = () =>
    evaluate(`(() => {
      const input = document.querySelector("#reference-customer-selector");
      const dialog = input.closest("dialog");
      const group = input.closest('[role="group"]');
      const selected = group.querySelector('[data-reference-selected]');
      const avatar = group.querySelector('[data-reference-selected-avatar]');
      const name = group.querySelector('[data-reference-selected-name]');
      const code = group.querySelector('[data-reference-selected-code]');
      const phone = group.querySelector('[data-reference-selected-phone]');
      const trigger = group.querySelector('button[aria-label^="Mở"], button[aria-label^="Đóng"]');
      const clear = group.querySelector('button[aria-label^="Xóa"]');
      const list = document.querySelector('[role="listbox"]');
      const viewport = list?.parentElement;
      const popup = viewport?.parentElement;
      const footer = popup?.lastElementChild;
      const opt = list?.querySelector('[role="option"]');
      const optionName = opt?.querySelector('[data-reference-option-name]');
      const metadata = opt?.querySelector('[data-reference-option-metadata]');
      const dim = (el, key) => el?.getBoundingClientRect()[key] ?? null;
      const style = (el, key) => el ? getComputedStyle(el)[key] : null;
      const centerLine = (el) => dim(el, "top") + dim(el, "height") / 2;
      return {
        modalWidth: dim(dialog, "width"),
        fieldWidth: dim(group, "width"),
        height: dim(group, "height"),
        inputFont: style(input, "fontSize"),
        action: [dim(trigger, "width"), dim(trigger, "height"), parseFloat(style(trigger.querySelector("svg"), "width"))],
        clear: clear && [dim(clear, "width"), dim(clear, "height"), parseFloat(style(clear.querySelector("svg"), "width"))],
        avatar: dim(avatar, "height"),
        nameFont: style(name, "fontSize"),
        codeFont: style(code, "fontSize"),
        sameLine: name && Math.abs(centerLine(name) - centerLine(code)) < 1 && (!phone.getClientRects().length || Math.abs(centerLine(name) - centerLine(phone)) < 1),
        nameTruncated: name && name.scrollWidth > name.clientWidth && style(name, "textOverflow") === "ellipsis",
        codeFits: code && code.scrollWidth <= code.clientWidth + 1 && dim(code, "right") <= dim(clear, "left") + 1,
        phoneVisible: phone ? getComputedStyle(phone).display !== "none" : false,
        endControlsClear: selected ? dim(selected, "right") <= dim(clear, "left") + 1 : true,
        pageFits: document.documentElement.scrollWidth <= innerWidth && dialog.scrollWidth <= dialog.clientWidth + 1 && group.scrollWidth <= group.clientWidth + 1,
        value: input.value,
        optionAvatar: dim(opt?.querySelector('[data-reference-option-avatar]'), "height"),
        optionFont: style(optionName, "fontSize"),
        metadataFont: style(metadata, "fontSize"),
        optionHeight: dim(opt, "height"),
        optionMinimum: style(opt, "minHeight"),
        metadataBelowName: metadata && dim(metadata, "top") >= dim(optionName, "bottom"),
        widthMatch: popup && Math.abs(dim(popup, "width") - dim(group, "width")) < 1,
        side: popup?.closest('[data-side]')?.getAttribute("data-side"),
        offset: popup && (dim(popup, "top") >= dim(group, "bottom")
          ? dim(popup, "top") - dim(group, "bottom")
          : dim(group, "top") - dim(popup, "bottom")),
        radius: style(popup, "borderTopLeftRadius"),
        viewportMax: style(viewport, "maxHeight"),
        viewportHeight: dim(viewport, "height"),
        popupFits: popup && dialog.contains(popup) &&
          dim(popup, "top") >= -1 && dim(popup, "bottom") <= innerHeight + 1 &&
          dim(popup, "left") >= -1 && dim(popup, "right") <= innerWidth + 1 &&
          viewport.scrollWidth <= viewport.clientWidth + 1 &&
          !viewport.contains(footer) && dim(footer, "bottom") <= dim(popup, "bottom") + 1 &&
          footer.scrollWidth <= footer.clientWidth + 1,
      };
    })()`);

  const alignedVisual = {};
  const readReferenceSelection = () =>
    evaluate(
      `JSON.parse(document.querySelector("[data-reference-selection]").textContent)`,
    );
  const measureOptionVisual = (id) =>
    evaluate(`(() => {
      const identity = document.querySelector('[data-reference-option="${id}"]');
      const option = identity.closest('[role="option"]');
      const list = option.closest('[role="listbox"]');
      const viewport = list.parentElement;
      const popup = viewport.parentElement;
      const avatar = identity.querySelector('[data-reference-option-avatar]');
      const name = identity.querySelector('[data-reference-option-name]');
      const metadata = identity.querySelector('[data-reference-option-metadata]');
      const [code, separator, phone, usernameSeparator, username] = metadata.children;
      const css = (element) => {
        if (!element) return null;
        const s = getComputedStyle(element);
        const r = element.getBoundingClientRect();
        return {background:s.backgroundColor, color:s.color, font:s.fontFamily, size:s.fontSize,
          weight:s.fontWeight, lineHeight:s.lineHeight, gap:s.gap, columnGap:s.columnGap,
          rowGap:s.rowGap, padding:s.padding, borderBottomColor:s.borderBottomColor,
          borderBottomWidth:s.borderBottomWidth, shadow:s.boxShadow, width:r.width, height:r.height,
          maxHeight:s.maxHeight, display:s.display};
      };
      return {
        option: css(option), avatar:css(avatar), identity:css(identity), name:css(name),
        metadata:css(metadata), code:css(code), separator:css(separator), phone:css(phone),
        usernameSeparator:css(usernameSeparator), username:css(username), list:css(list),
        viewport:css(viewport), popup:css(popup), footer:css(popup.lastElementChild),
        input:css(document.querySelector("#reference-customer-selector")),
        avatarGap:name.getBoundingClientRect().left-avatar.getBoundingClientRect().right,
        lineGap:metadata.getBoundingClientRect().top-name.getBoundingClientRect().bottom,
        avatarInset:avatar.getBoundingClientRect().left-option.getBoundingClientRect().left,
        separatorHidden:separator.getAttribute("aria-hidden")==="true",
        indicators:option.querySelectorAll("svg").length,
        selected:identity.hasAttribute("data-selected"),
        highlighted:identity.hasAttribute("data-highlighted"),
        keyboard:option.hasAttribute("data-keyboard-highlighted"),
        disabled:identity.hasAttribute("data-disabled"),
      };
    })()`);
  const pointerReferenceOption = async (id) => {
    const point = await evaluate(`(() => {
      const rect = document.querySelector('[data-reference-option="${id}"]').getBoundingClientRect();
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    })()`);
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", ...point });
    await delay(150);
  };
  const neutralAvatar = (state) => {
    assert.equal(state.avatar.background, "rgb(238, 242, 246)");
    assert.equal(state.avatar.color, "rgb(23, 43, 77)");
    assert.equal(state.indicators, 0);
    assert.equal(state.selected, false);
  };
  const selectedAvatar = (state) => {
    assert.equal(state.avatar.background, "rgb(245, 138, 36)");
    assert.equal(state.avatar.color, "rgb(255, 255, 255)");
    assert.equal(state.name.color, "rgb(194, 65, 12)");
    assert.equal(state.option.background, "rgb(255, 247, 237)");
    assert.equal(state.indicators, 1);
    assert.equal(state.selected, true);
  };
  const keyboardRing = (state) => {
    assert.equal(state.keyboard, true);
    assert.equal(state.highlighted, true);
    assert.match(
      state.option.shadow,
      /rgb\(194, 65, 12\) 0px 0px 0px 2px inset/,
    );
  };

  const reviewFooter = {};
  const measureFooter = () =>
    evaluate(`(() => {
      const list = document.querySelector('[role="listbox"]');
      const viewport = list.parentElement;
      const popup = viewport.parentElement;
      const footer = popup.lastElementChild;
      const [count, hint] = footer.children;
      const box = (element) => {
        const { x, y, width, height, right, bottom } = element.getBoundingClientRect();
        return { x, y, width, height, right, bottom };
      };
      const container = box(footer);
      const textBoxes = (element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return [...range.getClientRects()];
      };
      const noClip = (element) =>
        element.scrollWidth <= element.clientWidth + 1 &&
        element.scrollHeight <= element.clientHeight + 1 &&
        textBoxes(element).every((text) =>
          text.left >= container.x - 1 && text.right <= container.right + 1 &&
          text.top >= container.y - 1 && text.bottom <= container.bottom + 1);
      const css = getComputedStyle(footer);
      const root = getComputedStyle(document.documentElement);
      const token = (name) => root.getPropertyValue(name).trim();
      const countBox = box(count);
      const hintBox = box(hint);
      return {
        footer: container,
        count: { ...countBox, lines: textBoxes(count).length, text: count.textContent },
        hint: { ...hintBox, lines: textBoxes(hint).length, text: hint.textContent },
        sameRow: Math.abs(countBox.y - hintBox.y) < 1,
        padding: [css.paddingTop, css.paddingRight, css.paddingBottom, css.paddingLeft],
        fontSize: css.fontSize,
        lineHeight: css.lineHeight,
        gaps: [css.rowGap, css.columnGap],
        tokens: {
          vertical: token("--space-1"),
          horizontal: token("--space-3"),
          gap: token("--space-2"),
          font: token("--font-size-xs"),
          lineHeight: token("--line-height-snug"),
        },
        unclipped: noClip(count) && noClip(hint) &&
          footer.scrollWidth <= footer.clientWidth + 1 &&
          container.bottom <= popup.getBoundingClientRect().bottom + 1,
        outsideViewport: !viewport.contains(footer) && container.y >= viewport.getBoundingClientRect().bottom - 1,
      };
    })()`);
  const checkReviewFooter = async (label, sameRow, long = false) => {
    const geo = await measureFooter();
    assert.ok(
      geo.unclipped && geo.outsideViewport,
      `${label} footer stays visible outside list scroll`,
    );
    assert.equal(
      geo.sameRow,
      sameRow,
      `${label} count and hint wrap at their intrinsic widths`,
    );
    assert.equal(geo.hint.lines, 1);
    assert.equal(geo.hint.text, resultHint);
    assert.deepEqual(geo.padding, ["4px", "12px", "4px", "12px"]);
    assert.deepEqual(geo.padding, [
      geo.tokens.vertical,
      geo.tokens.horizontal,
      geo.tokens.vertical,
      geo.tokens.horizontal,
    ]);
    assert.deepEqual(geo.gaps, [geo.tokens.vertical, geo.tokens.gap]);
    assert.equal(geo.fontSize, "11px");
    assert.equal(geo.fontSize, geo.tokens.font);
    assert.ok(
      Math.abs(
        parseFloat(geo.lineHeight) -
          parseFloat(geo.fontSize) * parseFloat(geo.tokens.lineHeight),
      ) < 0.05,
    );
    if (long) {
      assert.ok(geo.count.lines > 1);
      assert.match(geo.count.text, /KhachHangKhachHang/);
    } else {
      assert.equal(
        geo.count.lines,
        1,
        `${label} keeps the entire ordinary count on one line`,
      );
      assert.equal(geo.count.text, referenceCount);
    }
    reviewFooter[label] = geo;
  };

  await referenceViewport(1440, 900);
  await openReference("closed", undefined, true);
  assert.equal(
    await evaluate(
      `document.querySelectorAll('[data-state], [data-harness]').length`,
    ),
    0,
  );
  const referenceClosed = await measureReference();
  assert.equal(referenceClosed.height, 36);
  assert.equal(referenceClosed.modalWidth, 520);
  assert.ok(Math.abs(referenceClosed.fieldWidth - 478) < 1);
  assert.equal(referenceClosed.inputFont, "14px");
  assert.deepEqual(referenceClosed.action, [36, 34, 16]);
  await snap("reference-01-empty-closed", "dialog");

  await evaluate(
    `Boolean(window.referenceInputNode = document.querySelector("${referenceInput}"))`,
  );
  await clickCenter(referenceInput);
  await until(
    `document.querySelectorAll('[role="option"]').length === 11`,
    "11 active reference options",
  );
  const referenceOpen = await measureReference();
  assert.equal(referenceOpen.height, 36);
  assert.equal(referenceOpen.optionAvatar, 28);
  assert.equal(referenceOpen.optionFont, "12px");
  assert.equal(referenceOpen.metadataFont, "11px");
  assert.equal(referenceOpen.optionMinimum, "36px");
  assert.ok(referenceOpen.optionHeight > 36);
  assert.ok(referenceOpen.metadataBelowName);
  assert.ok(referenceOpen.widthMatch);
  assert.ok(Math.abs(referenceOpen.offset - 4) < 1);
  assert.equal(referenceOpen.radius, "8px");
  assert.equal(referenceOpen.viewportMax, "224px");
  assert.equal(referenceOpen.viewportHeight, 224);
  assert.ok(referenceOpen.popupFits);
  assert.equal(await readResultFooter(), referenceCount + resultHint);
  assert.equal(
    await evaluate(
      `[...document.querySelectorAll("button")].some(b => b.textContent.trim() === "Tải thêm")`,
    ),
    false,
  );
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 20, y: 20 });
  await delay(150);
  alignedVisual.default = await measureOptionVisual("reference-001");
  const row = alignedVisual.default;
  neutralAvatar(row);
  assert.equal(row.option.background, "rgb(255, 255, 255)");
  assert.equal(row.option.shadow, "none");
  assert.equal(row.option.padding, "8px 12px");
  assert.equal(row.option.gap, "10px");
  assert.equal(row.avatarGap, 10);
  assert.equal(row.metadata.gap, "6px");
  assert.ok(Math.abs(row.lineGap - 2) < 0.1);
  assert.equal(row.option.borderBottomColor, "rgb(241, 245, 249)");
  assert.equal(row.option.borderBottomWidth, "1px");
  assert.equal(row.list.padding, "4px 0px");
  assert.equal(row.viewport.maxHeight, "224px");
  assert.equal(row.footer.padding, "4px 12px");
  assert.equal(row.popup.width, 478);
  assert.deepEqual(
    [row.avatar.width, row.avatar.height, row.avatar.size, row.avatar.weight],
    [28, 28, "11px", "700"],
  );
  assert.equal(row.name.size, "12px");
  assert.deepEqual(
    [row.code.font, row.code.size, row.code.weight, row.code.color],
    ["monospace", "11px", "500", "rgb(31, 41, 55)"],
  );
  assert.deepEqual(
    [row.phone.font, row.phone.size, row.phone.weight, row.phone.color],
    ["monospace", "11px", "400", "rgb(100, 116, 139)"],
  );
  assert.deepEqual(
    [
      row.username.font,
      row.username.size,
      row.username.weight,
      row.username.color,
    ],
    [row.name.font, "11px", "400", "rgb(100, 116, 139)"],
  );
  assert.equal(row.separator.color, "rgb(203, 213, 225)");
  assert.equal(row.separatorHidden, true);
  await snap("reference-02-open", "dialog");
  await snap("visual-alignment-01-default-open");
  await pointerReferenceOption("reference-001");
  alignedVisual.pointer = await measureOptionVisual("reference-001");
  neutralAvatar(alignedVisual.pointer);
  assert.equal(alignedVisual.pointer.option.background, "rgb(248, 250, 252)");
  assert.equal(alignedVisual.pointer.option.shadow, "none");
  assert.equal(alignedVisual.pointer.keyboard, false);
  assert.deepEqual(await readReferenceSelection(), { id: null, count: 0 });
  await snap("visual-alignment-02-pointer-hover");
  await checkReviewFooter("desktop-478", true);
  await snap("review-footer-desktop", "dialog");

  await typeAll("KH000125");
  await until(
    `document.querySelectorAll('[role="option"]').length === 1 && !!document.querySelector('${refFirstOption}')`,
    "search finds the single matching customer",
  );
  await clickCenter(refFirstOption);
  await until(
    `document.activeElement.id === "reference-customer-selector" && document.activeElement.getAttribute("aria-expanded") === "false"`,
    "selection returns to editing in the input",
  );
  assert.equal(
    (await getAxCombobox(referenceInput))?.value?.value,
    referenceLabel,
  );
  assert.equal(
    await evaluate(`!!document.querySelector('[data-reference-selected]')`),
    false,
  );
  await snap("reference-05-selected-editing", "dialog");
  await keyPress("Tab", "Tab", 9);
  assert.equal(
    await evaluate(`document.activeElement.getAttribute("aria-label")`),
    "Xóa lựa chọn",
  );
  await until(
    `!!document.querySelector('[data-reference-selected]')`,
    "Tab restores selected presentation",
  );
  await snap("review-selected-after-tab", "dialog");
  await keyPress("Tab", "Tab", 9);
  assert.equal(
    await evaluate(`document.activeElement.textContent.trim()`),
    "Hủy",
  );
  await keyPress("Tab", "Tab", 9);
  assert.equal(
    await evaluate(`document.activeElement.textContent.trim()`),
    "Gắn khách hàng",
  );
  await until(
    `!!document.querySelector('[data-reference-selected]')`,
    "selected identity shown on blur",
  );
  const referenceSelected = await measureReference();
  assert.equal(referenceSelected.height, 36);
  assert.equal(referenceSelected.avatar, 20);
  assert.equal(referenceSelected.nameFont, "12px");
  assert.equal(referenceSelected.codeFont, "11px");
  assert.deepEqual(referenceSelected.action, [36, 34, 16]);
  assert.deepEqual(referenceSelected.clear, [36, 34, 16]);
  assert.ok(
    referenceSelected.sameLine &&
      referenceSelected.codeFits &&
      referenceSelected.phoneVisible,
  );
  assert.ok(referenceSelected.endControlsClear && referenceSelected.pageFits);
  assert.equal(referenceSelected.value, referenceLabel);
  assert.equal(
    await evaluate(
      `window.referenceInputNode === document.querySelector("${referenceInput}")`,
    ),
    true,
  );
  await snap("reference-03-selected-compact", "dialog");
  await snap("visual-alignment-08-compact-selected");

  await clickCenter(referenceInput);
  await until(
    `!!document.querySelector('${refFirstOption}[data-selected]')`,
    "reopened option receives Base UI selected state",
  );
  const selectedOptionVisual = await evaluate(`(() => {
    const selected = document.querySelector('${refFirstOption}');
    const option = selected.closest('[role="option"]');
    const other = document.querySelector('[data-reference-option="reference-002"]').closest('[role="option"]');
    const token = (name) => {
      const el = document.createElement("span");
      el.style.color = "var(" + name + ")";
      document.body.append(el);
      const color = getComputedStyle(el).color;
      el.remove();
      return color;
    };
    return {
      selectedBackground: getComputedStyle(option).backgroundColor === token("--color-accent-light"),
      distinctBackground: getComputedStyle(option).backgroundColor !== getComputedStyle(other).backgroundColor,
      accentAvatar: getComputedStyle(selected.querySelector('[data-reference-option-avatar]')).backgroundColor === token("--color-accent"),
      accentName: getComputedStyle(selected.querySelector('[data-reference-option-name]')).color === token("--color-accent-text"),
      indicators: option.querySelectorAll("svg").length,
    };
  })()`);
  assert.deepEqual(selectedOptionVisual, {
    selectedBackground: true,
    distinctBackground: true,
    accentAvatar: true,
    accentName: true,
    indicators: 1,
  });
  assert.equal(await readResultFooter(), referenceCount + resultHint);
  await snap("reference-04-selected-open", "dialog");
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 20, y: 20 });
  await delay(150);
  alignedVisual.selected = await measureOptionVisual("reference-001");
  selectedAvatar(alignedVisual.selected);
  assert.equal(alignedVisual.selected.option.shadow, "none");
  await snap("visual-alignment-03-selected-open");

  await pointerReferenceOption("reference-001");
  alignedVisual.selectedPointer = await measureOptionVisual("reference-001");
  selectedAvatar(alignedVisual.selectedPointer);
  assert.equal(alignedVisual.selectedPointer.highlighted, true);
  assert.equal(alignedVisual.selectedPointer.keyboard, false);
  assert.equal(alignedVisual.selectedPointer.option.shadow, "none");
  assert.equal(
    alignedVisual.selectedPointer.avatarInset,
    alignedVisual.selected.avatarInset,
  );
  await snap("visual-alignment-04-selected-pointer-hover");

  await pointerReferenceOption("reference-002");
  const unselectedPointer = await measureOptionVisual("reference-002");
  neutralAvatar(unselectedPointer);
  assert.equal(unselectedPointer.highlighted, true);

  await keyPress("ArrowUp", "ArrowUp", 38);
  await until(
    `!!document.querySelector('${refFirstOption}[data-highlighted]')`,
    "keyboard highlights selected row",
  );
  alignedVisual.selectedKeyboard = await measureOptionVisual("reference-001");
  selectedAvatar(alignedVisual.selectedKeyboard);
  keyboardRing(alignedVisual.selectedKeyboard);
  await snap("visual-alignment-06-selected-keyboard-highlighted");

  await keyPress("ArrowDown", "ArrowDown", 40);
  await until(
    `!!document.querySelector('[data-reference-option="reference-002"][data-highlighted]')`,
    "keyboard highlights unselected row",
  );
  await delay(120);
  alignedVisual.keyboard = await measureOptionVisual("reference-002");
  neutralAvatar(alignedVisual.keyboard);
  keyboardRing(alignedVisual.keyboard);
  assert.equal(alignedVisual.keyboard.option.background, "rgb(248, 250, 252)");
  assert.deepEqual(await readReferenceSelection(), {
    id: "reference-001",
    count: 1,
  });
  await snap("visual-alignment-05-keyboard-highlighted");

  await typeAll("KH000126");
  await until(
    `document.querySelectorAll('[role="option"]').length === 1 &&
    !!document.querySelector('[data-reference-option="reference-002"]')`,
    "query changes dataset while retaining the keyboard-highlighted stable key",
  );
  assert.equal((await measureOptionVisual("reference-002")).keyboard, false);
  await clickCenter('button[aria-label="Xóa từ khóa tìm kiếm"]');
  await until(
    `document.querySelectorAll('[role="option"]').length === 11`,
    "clear query restores reference list",
  );
  assert.equal((await measureOptionVisual("reference-002")).keyboard, false);
  await keyPress("ArrowDown", "ArrowDown", 40);
  assert.equal(
    await evaluate(`!!document.querySelector("[data-keyboard-highlighted]")`),
    true,
  );
  await keyPress("Escape", "Escape", 27);
  await until(
    `document.querySelector("${referenceInput}").getAttribute("aria-expanded")==="false"`,
    "close after keyboard navigation",
  );
  await clickCenter(referenceInput);
  await until(
    `document.querySelectorAll('[role="option"]').length === 11`,
    "reopen with same dataset",
  );
  assert.equal(
    await evaluate(`!!document.querySelector("[data-keyboard-highlighted]")`),
    false,
  );
  assert.deepEqual(await readReferenceSelection(), {
    id: "reference-001",
    count: 1,
  });

  const listBottom = await evaluate(`(() => {
    const r = document.querySelector('[role="listbox"]').parentElement.getBoundingClientRect();
    return {x:r.left+30,y:r.top+20};
  })()`);
  await send("Input.dispatchMouseEvent", {
    type: "mouseWheel",
    deltaX: 0,
    deltaY: 1000,
    ...listBottom,
  });
  await until(
    `(() => {
    const list=document.querySelector('[role="listbox"]');
    const viewport=list.parentElement;
    return viewport.scrollTop > 0 &&
      list.lastElementChild.getBoundingClientRect().bottom < viewport.getBoundingClientRect().bottom;
  })()`,
    "native scroll reveals the complete last row and bottom padding",
  );
  assert.equal(await readResultFooter(), referenceCount + resultHint);
  assert.equal(
    (await measureOptionVisual("reference-011")).option.borderBottomWidth,
    "0px",
  );
  await snap("visual-alignment-11-list-scroll-end");
  await keyPress("Escape", "Escape", 27);
  await until(
    `document.querySelector("${referenceInput}").getAttribute("aria-expanded") === "false"`,
    "first Escape closes dropdown",
  );
  assert.equal(await evaluate(`document.querySelector("dialog").open`), true);
  assert.equal(
    await evaluate(
      `document.querySelector('[data-reference-actions] button:last-child').disabled`,
    ),
    false,
  );
  await keyPress("Escape", "Escape", 27);
  await until(
    `!document.querySelector("dialog")?.open`,
    "second Escape dismisses reference Overlay",
  );

  const narrowSelected = {};
  for (const width of [320, 280, 240]) {
    await openReference("long-selected", width);
    const geo = await measureReference();
    assert.equal(geo.fieldWidth, width);
    assert.equal(geo.height, 36);
    assert.ok(geo.sameLine && geo.codeFits && geo.nameTruncated);
    assert.ok(geo.endControlsClear && geo.pageFits);
    assert.equal(geo.phoneVisible, false);
    assert.match(
      (await getAxCombobox(referenceInput))?.value?.value,
      /KH000138.*0909 554 321/,
    );
    narrowSelected[width] = geo;
    if (width === 280) await snap("reference-06-long-selected", "dialog");
    await clickCenter(referenceInput);
    await until(
      `!!document.querySelector('[role="listbox"]')`,
      `open narrow field ${width}px`,
    );
    const popupGeo = await measureReference();
    await checkReviewFooter(`field-${width}`, false);
    assert.equal(
      await evaluate(`(() => {
      const row = document.querySelector('[data-reference-option="reference-011"]').closest('[role="option"]');
      const indicator = row.querySelector("svg");
      const metadata = row.querySelector("[data-reference-option-metadata]");
      return indicator.getBoundingClientRect().right <= row.getBoundingClientRect().right &&
        metadata.scrollWidth <= metadata.clientWidth + 1;
    })()`),
      true,
      "option metadata and indicator fit the narrow field",
    );
    if (width === 280) await snap("visual-alignment-10-field-280");
    if (width !== 320) await snap(`review-footer-field-${width}`, "dialog");
    assert.ok(
      popupGeo.popupFits && popupGeo.widthMatch,
      `popup fits a ${width}px field`,
    );
  }

  for (const [scenario, capture, message] of [
    ["loading", "07-loading", "Đang tải dữ liệu..."],
    ["empty", "08-empty-results", "Không tìm thấy kết quả phù hợp"],
    ["error", "09-error", "Không thể tải danh sách khách hàng"],
    ["loading-more", "10-loading-more", "Đang tải thêm..."],
    ["load-more-error", "11-load-more-error", "Không thể tải thêm khách hàng"],
  ]) {
    await openReference(scenario);
    await until(
      `document.querySelector("dialog").innerText.includes(${JSON.stringify(message)})`,
      `reference ${scenario} feedback`,
    );
    const count = await readResultFooter();
    if (scenario.includes("more")) {
      assert.equal(count, "Đã tải 5 / 11 kết quả" + resultHint);
      assert.equal(
        await evaluate(`document.querySelectorAll('[role="option"]').length`),
        5,
      );
    } else {
      assert.equal(
        count,
        "",
        "initial feedback does not show a stale result count",
      );
    }
    await snap(`reference-${capture}`, "dialog");
  }

  await openReference("complete");
  await until(
    `document.querySelectorAll('[role="option"]').length === 11`,
    "reference complete page",
  );
  assert.equal(await readResultFooter(), referenceCount + resultHint);
  assert.equal(
    await evaluate(
      `[...document.querySelectorAll("button")].some(b => b.textContent.trim() === "Tải thêm")`,
    ),
    false,
  );
  await openReference("complete-default");
  await until(
    `document.querySelectorAll('[role="option"]').length === 11`,
    "complete default-count list",
  );
  assert.equal(await readResultFooter(), "Hiển thị 11 kết quả" + resultHint);
  await openReference("unknown-total");
  await until(
    `document.querySelectorAll('[role="option"]').length === 5`,
    "unknown total",
  );
  assert.equal(await readResultFooter(), "Đã tải 5 kết quả" + resultHint);
  await openReference("disabled");
  await until(
    `!!document.querySelector('[data-reference-option="reference-inactive"][data-disabled]')`,
    "disabled option from Base UI",
  );
  await pointerReferenceOption("reference-inactive");
  alignedVisual.disabled = await measureOptionVisual("reference-inactive");
  neutralAvatar(alignedVisual.disabled);
  assert.equal(alignedVisual.disabled.disabled, true);
  assert.equal(alignedVisual.disabled.keyboard, false);
  assert.equal(alignedVisual.disabled.option.background, "rgb(255, 255, 255)");
  assert.equal(alignedVisual.disabled.option.shadow, "none");
  await snap("visual-alignment-07-disabled");
  await clickCenter('[data-reference-option="reference-inactive"]');
  assert.equal(
    await evaluate(
      `document.querySelector("${referenceInput}").getAttribute("aria-expanded")`,
    ),
    "true",
  );
  assert.equal(
    await evaluate(
      `document.querySelector('[data-reference-actions] button:last-child').disabled`,
    ),
    true,
  );
  assert.deepEqual(await readReferenceSelection(), { id: null, count: 0 });
  await openReference("disabled-selected");
  await until(
    `!!document.querySelector('[data-reference-option="reference-inactive"][data-selected]')`,
    "disabled selection remains presented",
  );
  await pointerReferenceOption("reference-inactive");
  alignedVisual.disabledSelected =
    await measureOptionVisual("reference-inactive");
  selectedAvatar(alignedVisual.disabledSelected);
  assert.equal(alignedVisual.disabledSelected.disabled, true);
  assert.equal(alignedVisual.disabledSelected.keyboard, false);
  assert.equal(alignedVisual.disabledSelected.option.shadow, "none");
  await openReference("all-disabled");
  await until(
    `document.querySelectorAll('[role="option"]').length === 1`,
    "all-disabled list",
  );
  assert.equal(await readResultFooter(), "Hiển thị 1 kết quả");
  // Base UI allows virtual focus on disabled options. Their keyboard activation stays blocked.
  await clickCenter(referenceInput);
  if (!(await evaluate(`!!document.querySelector('[role="listbox"]')`)))
    await clickCenter(referenceInput);
  await keyPress("ArrowDown", "ArrowDown", 40);
  await until(
    `!!document.querySelector('[data-reference-option="reference-inactive"][data-highlighted]')`,
    "keyboard reaches disabled Base UI item",
  );
  alignedVisual.disabledKeyboard =
    await measureOptionVisual("reference-inactive");
  assert.equal(alignedVisual.disabledKeyboard.keyboard, false);
  assert.equal(alignedVisual.disabledKeyboard.option.shadow, "none");
  await keyPress("Enter", "Enter", 13);
  assert.deepEqual(await readReferenceSelection(), { id: null, count: 0 });

  await openReference("long-count", 240);
  await until(
    `!!document.querySelector('[role="listbox"]')`,
    "long formatter list",
  );
  assert.ok((await measureReference()).popupFits);
  assert.match(await readResultFooter(), /KhachHangKhachHang/);
  await checkReviewFooter("long-formatter-240", false, true);

  for (const width of [360, 390]) {
    await referenceViewport(width, 844, true);
    await openReference("selected");
    const geo = await measureReference();
    assert.equal(geo.height, 36);
    assert.ok(
      geo.pageFits && geo.codeFits && geo.endControlsClear && geo.sameLine,
    );
    assert.equal(geo.phoneVisible, false);
    if (width === 390) await snap("reference-12-mobile-selected");
    await clickCenter(referenceInput);
    await until(
      `!!document.querySelector('[data-reference-option="reference-001"][data-selected]')`,
      "mobile selected option",
    );
    assert.ok((await measureReference()).popupFits);
    await checkReviewFooter(`mobile-${width}`, false);
    await snap(`review-footer-mobile-${width}`);
    if (width === 390) {
      await snap("reference-13-mobile-open");
      await snap("visual-alignment-09-mobile-390");
    }
  }

  await referenceViewport(390, 250);
  await openReference("selected");
  const scrolledDialog = await evaluate(`(() => {
    const dialog = document.querySelector("dialog");
    return dialog.scrollHeight > dialog.clientHeight;
  })()`);
  assert.equal(scrolledDialog, true);
  await clickCenter(referenceInput);
  await until(
    `!!document.querySelector('[role="listbox"]')`,
    "popup when native reference dialog has scroll",
  );
  const referenceFlip = await measureReference();
  assert.ok(referenceFlip.popupFits);

  const actionEvidence = {};
  const actionSelector = "[data-side] button[data-variant]";
  const focusedId = () => evaluate("document.activeElement.id");
  const triggerExternalAction = () =>
    evaluate(
      `document.querySelector("#action-external-transition").click(); true;`,
    );
  const expectPopupAction = async (name) => {
    await until(
      `document.activeElement.matches(${JSON.stringify(actionSelector)}) &&
        document.activeElement.textContent.trim() === ${JSON.stringify(name)}`,
      `keyboard focus on ${name}`,
    );
  };
  const actionState = () =>
    evaluate(
      `JSON.parse(document.querySelector('[data-popup-action-state]').textContent)`,
    );
  const prepareAction = async (scenario, overlay, narrow = false) => {
    const params = new URLSearchParams({ mode: "popup-actions", scenario });
    if (overlay) params.set("overlay", "1");
    if (narrow) params.set("narrow", "1");
    await send("Page.navigate", { url: `${origin}/?${params}` });
    if (overlay) {
      await until(
        `!!document.querySelector("#action-launch")`,
        "action fixture launcher",
      );
      await clickCenter("#action-launch");
      await until(
        `document.querySelector("dialog").open`,
        "action fixture Overlay opened",
      );
    } else {
      await until(
        `!!document.querySelector("#action-prev")`,
        "action form mounted",
      );
    }
    await clickCenter("#action-prev");
    await keyPress("Tab", "Tab", 9);
    assert.equal(await focusedId(), "action-input");
    await keyPress("ArrowDown", "ArrowDown", 40);
    await until(
      `document.querySelector("#action-input").getAttribute("aria-expanded") === "true"`,
      "keyboard opened popup",
    );
  };

  await referenceViewport(1440, 900);
  for (const overlay of [false, true]) {
    const context = overlay ? "overlay" : "outside";
    for (const [scenario, name, capture] of [
      ["initial", "Thử lại", "review-initial-retry-keyboard-focus"],
      ["load", "Tải thêm", "review-load-more-keyboard-focus"],
      ["retry", "Thử lại", "review-load-more-retry-keyboard-focus"],
    ]) {
      const key = `${context}-${scenario}`;
      actionEvidence[key] = { activation: {} };
      await prepareAction(scenario, overlay, scenario === "retry");
      await keyPress("Tab", "Tab", 9);
      await expectPopupAction(name);
      if (overlay) await snap(capture, "dialog");
      if (scenario === "retry") {
        const visibleRetry = await evaluate(`(() => {
          const button = document.activeElement;
          const row = button.parentElement;
          const message = row.querySelector('[role="alert"]');
          const rect = button.getBoundingClientRect();
          const bounds = row.getBoundingClientRect();
          return rect.width > 0 && rect.height === 36 &&
            rect.right <= bounds.right && rect.bottom <= bounds.bottom &&
            message.scrollWidth <= message.clientWidth + 1 &&
            row.scrollWidth <= row.clientWidth + 1;
        })()`);
        assert.equal(
          visibleRetry,
          true,
          "unbroken error wraps without clipping its Retry button",
        );
      }
      await keyPress("Tab", "Tab", 9, true);
      assert.equal(await focusedId(), "action-input");
      await keyPress("Tab", "Tab", 9, true);
      assert.equal(await focusedId(), "action-prev");

      await keyPress("Tab", "Tab", 9);
      assert.equal(await focusedId(), "action-input");
      if (!(await actionState()).open)
        await keyPress("ArrowDown", "ArrowDown", 40);
      await keyPress("Tab", "Tab", 9);
      await expectPopupAction(name);
      await keyPress("Tab", "Tab", 9);
      assert.equal(
        await focusedId(),
        "action-next",
        `${key} forward Tab must leave the popup action`,
      );
      assert.equal((await actionState()).calls, 0);
      actionEvidence[key].tab = [
        "action-prev",
        "action-input",
        name,
        "action-next",
      ];
      actionEvidence[key].shiftTab = [name, "action-input", "action-prev"];

      for (const method of ["Enter", "Space", "mouse", "touch"]) {
        await prepareAction(scenario, overlay);
        if (method === "Enter" || method === "Space") {
          await keyPress("Tab", "Tab", 9);
          await expectPopupAction(name);
          if (method === "Enter") await keyPress("Enter", "Enter", 13);
          else await keyPress(" ", "Space", 32);
        } else if (method === "mouse") {
          await clickCenter(actionSelector);
        } else {
          const point = await evaluate(`(() => {
            const rect = document.querySelector(${JSON.stringify(actionSelector)}).getBoundingClientRect();
            return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
          })()`);
          await send("Input.dispatchTouchEvent", {
            type: "touchStart",
            touchPoints: [point],
          });
          await send("Input.dispatchTouchEvent", {
            type: "touchEnd",
            touchPoints: [],
          });
        }
        await until(
          `JSON.parse(document.querySelector('[data-popup-action-state]').textContent).calls > 0`,
          `${key} ${method} activates`,
        );
        await until(
          `!document.querySelector(${JSON.stringify(actionSelector)})`,
          "activated button unmounts",
        );
        assert.deepEqual(await actionState(), {
          calls: 1,
          submits: 0,
          selections: 0,
          value: "ent-outside-9999",
          open: true,
        });
        if (overlay)
          assert.equal(
            await evaluate(`document.querySelector("dialog").open`),
            true,
          );
        actionEvidence[key].activation[method] = await evaluate(
          `document.activeElement.id || document.activeElement.tagName.toLowerCase()`,
        );
        assert.equal(
          actionEvidence[key].activation[method],
          "action-input",
          `AC-05-44..47: ${key} ${method} must restore focus to action-input (never body)`,
        );
      }
    }

    // Section 37 / AC-05-44..47: External transition unmount while popup action owns focus restores focus cleanly
    for (const extScenario of ["initial", "load"]) {
      const extParams = new URLSearchParams({
        mode: "popup-actions",
        scenario: extScenario,
      });
      if (overlay) extParams.set("overlay", "1");
      await send("Page.navigate", { url: `${origin}/?${extParams}` });
      if (overlay) {
        await until(
          `!!document.querySelector("#action-launch")`,
          "ext overlay launch",
        );
        await clickCenter("#action-launch");
        await until(
          `document.querySelector("dialog").open`,
          "ext overlay open",
        );
      } else {
        await until(
          `!!document.querySelector("#action-prev")`,
          "ext form mounted",
        );
      }
      await clickCenter("#action-prev");
      await keyPress("Tab", "Tab", 9);
      await keyPress("ArrowDown", "ArrowDown", 40);
      await until(
        `document.querySelector("#action-input").getAttribute("aria-expanded") === "true"`,
        "ext popup opened",
      );
      await keyPress("Tab", "Tab", 9);
      const expectedText = extScenario === "initial" ? "Thử lại" : "Tải thêm";
      await expectPopupAction(expectedText);
      await triggerExternalAction();
      await until(
        `!document.querySelector(${JSON.stringify(actionSelector)}) && JSON.parse(document.querySelector('[data-popup-action-state]').textContent).calls === 1`,
        "external state transition unmounted focused action",
      );
      const restored = await focusedId();
      assert.equal(
        restored,
        "action-input",
        `external unmount (${context}-${extScenario}) restores focus to input`,
      );
      task05Evidence.popupActionFocus[`external-${context}-${extScenario}`] =
        restored;
    }

    // R04 / AC-R12 & AC-R13: Direct action DOM node replacement (Load More <-> Retry) preserves focus on input
    for (const [startScenario, replaceTo, startLabel, nextLabel] of [
      ["load", "error", "Tải thêm", "Thử lại"],
      ["retry", "load", "Thử lại", "Tải thêm"],
    ]) {
      const rParams = new URLSearchParams({
        mode: "popup-actions",
        scenario: startScenario,
        replaceTo,
      });
      if (overlay) rParams.set("overlay", "1");
      await send("Page.navigate", { url: `${origin}/?${rParams}` });
      if (overlay) {
        await until(
          `!!document.querySelector("#action-launch")`,
          "replace overlay launch",
        );
        await clickCenter("#action-launch");
        await until(
          `document.querySelector("dialog").open`,
          "replace overlay open",
        );
      } else {
        await until(
          `!!document.querySelector("#action-prev")`,
          "replace form mounted",
        );
      }
      await clickCenter("#action-prev");
      await keyPress("Tab", "Tab", 9);
      await keyPress("ArrowDown", "ArrowDown", 40);
      await until(
        `document.querySelector("#action-input").getAttribute("aria-expanded") === "true"`,
        "replace popup open",
      );
      await keyPress("Tab", "Tab", 9);
      await expectPopupAction(startLabel);
      await evaluate(
        `window.__oldPopupActionBtn = document.activeElement; true;`,
      );
      await triggerExternalAction();
      await until(
        `JSON.parse(document.querySelector('[data-popup-action-state]').textContent).calls === 1 &&
         document.querySelector(${JSON.stringify(actionSelector)})?.textContent.trim() === ${JSON.stringify(nextLabel)}`,
        `direct replacement ${startScenario} -> ${replaceTo}`,
      );
      const replacedInfo = await evaluate(`({
        oldConnected: window.__oldPopupActionBtn.isConnected,
        newDiffers: window.__oldPopupActionBtn !== document.querySelector(${JSON.stringify(actionSelector)}),
        activeId: document.activeElement?.id || document.activeElement?.tagName.toLowerCase(),
      })`);
      assert.equal(replacedInfo.oldConnected, false, "old button unmounted");
      assert.equal(
        replacedInfo.newDiffers,
        true,
        "new DOM node replaced old node",
      );
      assert.equal(
        replacedInfo.activeId,
        "action-input",
        `R04 direct replacement (${context} ${startLabel}->${nextLabel}) preserves input focus`,
      );
      task05Evidence.popupActionFocus[
        `replace-${context}-${startScenario}-to-${replaceTo}`
      ] = replacedInfo;
    }

    // R05 Case 3 / AC-R15: Focus moved to another control before unmount must NOT be stolen
    {
      const c3Params = new URLSearchParams({
        mode: "popup-actions",
        scenario: "load",
      });
      if (overlay) c3Params.set("overlay", "1");
      await send("Page.navigate", { url: `${origin}/?${c3Params}` });
      if (overlay) {
        await until(`!!document.querySelector("#action-launch")`);
        await clickCenter("#action-launch");
        await until(`document.querySelector("dialog").open`);
      } else {
        await until(`!!document.querySelector("#action-prev")`);
      }
      await clickCenter("#action-prev");
      await keyPress("Tab", "Tab", 9);
      await keyPress("ArrowDown", "ArrowDown", 40);
      await until(
        `document.querySelector("#action-input").getAttribute("aria-expanded") === "true"`,
      );
      await keyPress("Tab", "Tab", 9);
      await expectPopupAction("Tải thêm");
      await keyPress("Tab", "Tab", 9); // move intentionally to action-next
      assert.equal(await focusedId(), "action-next");
      await triggerExternalAction();
      await until(
        `JSON.parse(document.querySelector('[data-popup-action-state]').textContent).calls === 1`,
      );
      assert.equal(
        await focusedId(),
        "action-next",
        "AC-R15: focus moved to action-next is never stolen on unmount",
      );
      task05Evidence.popupActionFocus[`other-control-${context}`] =
        await focusedId();
    }

    // R05 Case 4 / AC-R16: Explicit blur (relatedTarget=null while connected) does not trigger unwanted restore on later unmount
    {
      const c4Params = new URLSearchParams({
        mode: "popup-actions",
        scenario: "load",
      });
      if (overlay) c4Params.set("overlay", "1");
      await send("Page.navigate", { url: `${origin}/?${c4Params}` });
      if (overlay) {
        await until(`!!document.querySelector("#action-launch")`);
        await clickCenter("#action-launch");
        await until(`document.querySelector("dialog").open`);
      } else {
        await until(`!!document.querySelector("#action-prev")`);
      }
      await clickCenter("#action-prev");
      await keyPress("Tab", "Tab", 9);
      await keyPress("ArrowDown", "ArrowDown", 40);
      await until(
        `document.querySelector("#action-input").getAttribute("aria-expanded") === "true"`,
      );
      await keyPress("Tab", "Tab", 9);
      await expectPopupAction("Tải thêm");
      await evaluate(`document.activeElement.blur(); true;`);
      await triggerExternalAction();
      await until(
        `JSON.parse(document.querySelector('[data-popup-action-state]').textContent).calls === 1`,
      );
      const afterExplicitBlurUnmount = await evaluate(
        `document.activeElement?.id || document.activeElement?.tagName.toLowerCase()`,
      );
      assert.notEqual(
        afterExplicitBlurUnmount,
        "action-input",
        "AC-R16: explicit blur while connected ends ownership and prevents unwanted restore",
      );
      task05Evidence.popupActionFocus[`explicit-blur-${context}`] =
        afterExplicitBlurUnmount;
    }

    await prepareAction("none", overlay);
    await keyPress("Tab", "Tab", 9);
    assert.equal(
      await focusedId(),
      "action-next",
      "no popup action preserves native Tab",
    );

    await prepareAction("initial", overlay);
    // Public disabled closes the popup. Inject a disabled native action to verify the Tab guard in isolation.
    await evaluate(
      `document.querySelector(${JSON.stringify(actionSelector)}).disabled = true`,
    );
    await keyPress("Tab", "Tab", 9);
    assert.equal(
      await focusedId(),
      "action-next",
      "disabled popup action does not consume Tab",
    );
  }

  // Controlled IntersectionObserver & Non-Ready Data Eligibility Verification (AC-05-08, AC-05-10..AC-05-27, AC-05-48)
  const { identifier: probeScriptId } = await send(
    "Page.addScriptToEvaluateOnNewDocument",
    {
      source: `(() => {
        window.__probeObservers = [];
        window.__allObservers = [];
        window.IntersectionObserver = class ControlledIntersectionObserver {
          constructor(cb, options = {}) {
            this.cb = cb;
            this.options = options;
            this.root = options.root ?? null;
            this.rootMargin = options.rootMargin ?? "0px";
            this.thresholds = Array.isArray(options.threshold)
              ? options.threshold
              : [options.threshold ?? 0];
            this.targets = new Set();
            this.disconnected = false;
            window.__allObservers.push(this);
            if (options && options.rootMargin === "0px 0px 80px 0px") {
              window.__probeObservers.push(this);
            }
          }
          observe(target) { this.targets.add(target); }
          unobserve(target) { this.targets.delete(target); }
          disconnect() { this.disconnected = true; this.targets.clear(); }
          takeRecords() { return []; }
          fire(entries) { this.cb(entries, this); }
        };
      })();`,
    },
  );
  try {
    await send("Page.navigate", { url: `${origin}/?mode=observer-probe` });
    await until(
      `!!document.querySelector('#probe-input') && window.__probeObservers?.length === 1`,
      "observer probe mounted with controlled observer",
    );
    const probeState = () =>
      evaluate(
        `JSON.parse(document.querySelector('[data-probe-state]').textContent)`,
      );

    // AC-05-14: wrong target entry ignored without consuming requestKey
    await evaluate(
      `window.__probeObservers[0].fire([{ target: document.body, isIntersecting: true }])`,
    );
    await delay(20);
    assert.equal(
      (await probeState()).calls,
      0,
      "AC-05-14 wrong target ignored",
    );

    // AC-05-11: observer fires twice synchronously -> emits strictly once
    await evaluate(`(() => {
      const obs = window.__probeObservers[0];
      const target = [...obs.targets][0];
      obs.fire([{ target, isIntersecting: true }]);
      obs.fire([{ target, isIntersecting: true }]);
    })()`);
    await until(
      `JSON.parse(document.querySelector('[data-probe-state]').textContent).calls === 1`,
    );

    // AC-05-10 & AC-05-08: restoring has-more without advancing requestKey + close/reopen keeps guard blocked
    await clickCenter("[data-probe-restore-same-req]");
    await evaluate(`(() => {
      const obs = window.__probeObservers.at(-1);
      const target = [...obs.targets][0] || document.querySelector('[role="listbox"]')?.parentElement?.lastElementChild;
      obs.fire([{ target, isIntersecting: true }]);
    })()`);
    await clickCenter('[data-side] button[data-variant="ghost"]'); // manual Tải thêm on same req-1
    await delay(20);
    assert.equal(
      (await probeState()).calls,
      1,
      "AC-05-10 shared gate blocks manual duplicate",
    );

    await evaluate(
      `window.__savedSentinel = [...window.__probeObservers.at(-1).targets][0]; true;`,
    );
    await clickCenter("[data-probe-close]"); // close popup
    await until(
      `window.__probeObservers.at(-1).disconnected === true`,
      "AC-05-15 close disconnects",
    );
    await evaluate(`(() => {
      const obs = window.__probeObservers.at(-1);
      obs.fire([{ target: window.__savedSentinel, isIntersecting: true }]);
    })()`);
    await clickCenter("[data-probe-open]"); // reopen same dataset/requestKey
    await until(
      `JSON.parse(document.querySelector('[data-probe-state]').textContent).open === true && window.__probeObservers.at(-1)?.targets.size > 0`,
    );
    await evaluate(`(() => {
      const obs = window.__probeObservers.at(-1);
      const target = [...obs.targets][0];
      obs.fire([{ target, isIntersecting: true }]);
    })()`);
    await delay(20);
    assert.equal(
      (await probeState()).calls,
      1,
      "AC-05-08 close/reopen keeps emitted requestKey locked",
    );

    // AC-05-17: new callback reference without changing datasetKey/requestKey does not recreate observer
    const obsIdxBeforeNextReq = await evaluate(
      `window.__probeObservers.length - 1`,
    );
    await clickCenter("[data-probe-next-req]"); // now req-2, cbVersion=1
    await until(
      `JSON.parse(document.querySelector('[data-probe-state]').textContent).requestKey === 'req-2'`,
    );
    const obsCountBeforeCbBump = await evaluate(
      `window.__probeObservers.length`,
    );
    const obsReq1 = obsIdxBeforeNextReq; // saved observer from req-1
    await clickCenter("[data-probe-bump-cb]"); // cbVersion -> 2
    await until(
      `JSON.parse(document.querySelector('[data-probe-state]').textContent).cbVersion === 2`,
    );
    assert.equal(
      await evaluate(`window.__probeObservers.length`),
      obsCountBeforeCbBump,
      "AC-05-17: callback ref change must not recreate observer",
    );

    // AC-05-13: old req-1 observer firing cannot trigger req-2
    await evaluate(`(() => {
      const target = document.querySelector('[role="listbox"]').parentElement.lastElementChild;
      window.__probeObservers[${obsReq1}].fire([{ target, isIntersecting: true }]);
    })()`);
    await delay(20);
    assert.equal(
      (await probeState()).calls,
      1,
      "AC-05-13 old request observer blocked",
    );

    // AC-05-48: automatic observer fires while focus is on outside control -> never steals focus
    await evaluate(`document.querySelector('#probe-outside-input').focus()`);
    assert.equal(
      await evaluate(`document.activeElement.id`),
      "probe-outside-input",
    );
    await evaluate(`(() => {
      const obs = window.__probeObservers.at(-1);
      const target = [...obs.targets][0];
      obs.fire([{ target, isIntersecting: true }]);
    })()`);
    await until(
      `JSON.parse(document.querySelector('[data-probe-state]').textContent).calls === 2`,
    );
    assert.equal(
      (await probeState()).callLog.at(-1).cbVersion,
      2,
      "AC-05-17 invoked latest committed callback",
    );
    assert.equal(
      await evaluate(`document.activeElement.id`),
      "probe-outside-input",
      "AC-05-48 automatic observer trigger preserves outside focus",
    );

    // AC-05-12: old observer cannot trigger new datasetKey
    const oldObsIdx = await evaluate(`window.__probeObservers.length - 1`);
    await clickCenter("[data-probe-next-ds]");
    await until(
      `JSON.parse(document.querySelector('[data-probe-state]').textContent).datasetKey === 'probe-ds-2'`,
    );
    assert.equal(
      await evaluate(`window.__probeObservers[${oldObsIdx}].disconnected`),
      true,
    );
    await evaluate(`(() => {
      const sentinel = document.querySelector('[role="listbox"]').parentElement.lastElementChild;
      window.__probeObservers[${oldObsIdx}].fire([{ target: sentinel, isIntersecting: true }]);
    })()`);
    await delay(20);
    assert.equal(
      (await probeState()).calls,
      2,
      "AC-05-12 old dataset observer fenced",
    );

    // R07 / AC-R23..AC-R27: Parameterized non-ready status matrix (idle, loading, error, empty) with stale items + has-more
    await clickCenter("[data-probe-select-outside]");
    await until(
      `JSON.parse(document.querySelector('[data-probe-state]').textContent).selectedId === 'ent-outside-9999'`,
      "R07: outside selection committed",
    );
    const nonReadyMatrix = {};
    for (const st of ["idle", "loading", "error", "empty"]) {
      await clickCenter(`[data-probe-status-btn="${st}"]`);
      await until(
        `JSON.parse(document.querySelector('[data-probe-state]').textContent).statusKind === ${JSON.stringify(st)}`,
        `R07 status=${st}`,
      );
      const callsBefore = (await probeState()).calls;
      const optCount = await evaluate(
        `document.querySelectorAll('[role="option"]').length`,
      );
      const hasLoadMoreBtn = await evaluate(
        `!![...document.querySelectorAll('[data-side] button')].find(b => b.textContent.trim() === 'Tải thêm')`,
      );
      const hasResultCountText = await evaluate(
        `!!document.querySelector('[data-side]')?.textContent.includes('kết quả')`,
      );
      const actDescValid = await evaluate(`(() => {
        const id = document.querySelector('#probe-input')?.getAttribute('aria-activedescendant');
        return id === null || id === '' || !!document.getElementById(id);
      })()`);
      // Trigger observer callback while non-ready -> must be blocked
      await evaluate(`(() => {
        const obs = window.__probeObservers.at(-1);
        const sentinel = document.querySelector('[role="listbox"]')?.parentElement?.lastElementChild || document.body;
        obs?.fire?.([{ target: sentinel, isIntersecting: true }]);
      })()`);
      await evaluate(`document.querySelector('#probe-input').focus()`);
      await keyPress("ArrowDown", "ArrowDown", 40);
      await keyPress("Enter", "Enter", 13);
      const stAfter = await probeState();
      assert.equal(optCount, 0, `R07 ${st}: 0 stale options`);
      assert.equal(hasLoadMoreBtn, false, `R07 ${st}: no Load More`);
      assert.equal(hasResultCountText, false, `R07 ${st}: no stale count`);
      assert.equal(
        actDescValid,
        true,
        `R07 ${st}: valid or absent aria-activedescendant`,
      );
      assert.equal(
        stAfter.calls,
        callsBefore,
        `R07 ${st}: observer does not trigger`,
      );
      assert.equal(
        stAfter.selectedId,
        "ent-outside-9999",
        `R07 ${st}: committed selection preserved and stale commit blocked`,
      );
      let initialRetryTriggered = false;
      if (st === "error") {
        const initBefore = stAfter.initialRetryCalls;
        await clickCenter('[data-side] button[data-variant="secondary"]');
        await until(
          `JSON.parse(document.querySelector('[data-probe-state]').textContent).initialRetryCalls === ${initBefore + 1}`,
          "R07 error: Initial Retry remains functional",
        );
        initialRetryTriggered = true;
      }
      nonReadyMatrix[st] = {
        optCount,
        hasLoadMoreBtn,
        hasResultCountText,
        actDescValid,
        loadMoreTriggered: stAfter.calls - callsBefore,
        preservedSelection: stAfter.selectedId,
        initialRetryTriggered,
      };
    }
    task05Evidence.nonReadyMatrix = nonReadyMatrix;
    await clickCenter('[data-probe-status-btn="ready"]');

    // AC-R23..R28 / R05 Explicit blur while popup genuinely stays open (pinnedOpen=true)
    await until(
      `!![...document.querySelectorAll('[data-side] button')].find(b => b.textContent.trim() === 'Tải thêm')`,
      "R05 open explicit-blur: Load More mounted",
    );
    await evaluate(`(() => {
      const btn = [...document.querySelectorAll('[data-side] button')].find(b => b.textContent.trim() === 'Tải thêm');
      btn.focus();
      btn.blur();
    })()`);
    assert.equal(
      await evaluate(`document.activeElement === document.body`),
      true,
      "R05 explicit blur leaves activeElement at body",
    );
    await evaluate(`(() => {
      const obs = window.__probeObservers.at(-1);
      const target = [...obs.targets][0];
      obs.fire([{ target, isIntersecting: true }]);
    })()`);
    await until(
      `JSON.parse(document.querySelector('[data-probe-state]').textContent).pagKind === 'loading-more'`,
      "R05 open explicit-blur: transitioned Load More -> loading-more",
    );
    assert.notEqual(
      await evaluate(`document.activeElement?.id ?? null`),
      "probe-input",
      "AC-R16 (open popup): explicit blur while mounted must not trigger unwanted focus restore on unmount",
    );
    task05Evidence.popupActionFocus["explicit-blur-while-open"] =
      await evaluate(
        `document.activeElement?.id || document.activeElement?.tagName.toLowerCase()`,
      );

    // AC-05-16: component unmount disconnects active observer and ignores queued callback
    await clickCenter("[data-probe-next-req]");
    await until(
      `JSON.parse(document.querySelector('[data-probe-state]').textContent).pagKind === 'has-more' && window.__probeObservers.at(-1)?.disconnected === false`,
      "fresh active observer ready before unmount",
    );
    const lastIdxBeforeUnmount = await evaluate(
      `window.__probeObservers.length - 1`,
    );
    await evaluate(
      `window.__savedSentinel = [...window.__probeObservers[${lastIdxBeforeUnmount}].targets][0]; true;`,
    );
    await clickCenter("[data-probe-toggle-mount]");
    await until(
      `JSON.parse(document.querySelector('[data-probe-state]').textContent).mounted === false`,
    );
    assert.equal(
      await evaluate(
        `window.__probeObservers[${lastIdxBeforeUnmount}].disconnected`,
      ),
      true,
      "AC-05-16 unmount disconnects observer",
    );
    await evaluate(
      `window.__probeObservers[${lastIdxBeforeUnmount}].fire([{ target: window.__savedSentinel, isIntersecting: true }])`,
    );
    await delay(20);
    assert.equal((await probeState()).calls, 3);

    task05Evidence.observerLifecycle = {
      controlledChecksPassed: true,
      finalCalls: (await probeState()).calls,
      observerCount: await evaluate(`window.__probeObservers.length`),
    };
  } finally {
    await send("Page.removeScriptToEvaluateOnNewDocument", {
      identifier: probeScriptId,
    });
  }

  // AC-05-18: manual Load More fallback when IntersectionObserver is unavailable
  await send("Page.navigate", {
    url: `${origin}/?mode=observer-probe&noObserver=1`,
  });
  await until(
    `!!document.querySelector('#probe-input') && !![...document.querySelectorAll('[data-side] button')].find(b => b.textContent.trim() === 'Tải thêm')`,
    "observer-unavailable manual fallback ready",
  );
  await clickCenter('[data-side] button[data-variant="ghost"]');
  await until(
    `JSON.parse(document.querySelector('[data-probe-state]').textContent).calls === 1`,
  );
  task05Evidence.observerLifecycle.noObserverFallbackPassed = true;

  task05Evidence.popupActionFocus.matrix24 = actionEvidence;
  await writeFile(
    join(outputDir, "task05-lifecycle-evidence.json"),
    JSON.stringify(task05Evidence, null, 2),
  );

  const task06Evidence = await verifyTask06Acceptance({
    ssrManifest,
    accessibility: {
      status: "PASS",
      role: primaryAx.role.value,
      name: primaryAx.name.value,
      value: primaryAx.value.value,
      description: primaryAx.description.value,
      decorationExposed,
      activeDescendantRole,
    },
    origin,
    outputDir,
    send,
    evaluate,
    until,
    clickCenter,
    keyPress,
    delay,
    snap,
  });

  const referenceResults = {
    closed: referenceClosed,
    open: referenceOpen,
    selected: referenceSelected,
    selectedOptionVisual,
    narrow: narrowSelected,
    scrollSide: referenceFlip.side,
    actionEvidence,
    reviewFooter,
    alignedVisual,
    task06Summary: {
      serverRenderedFixture: task06Evidence.serverRenderedFixture.status,
      hydration: task06Evidence.hydration.status,
      strictMode: task06Evidence.strictMode.status,
      portalMatrix: task06Evidence.portalMatrix.status,
      formValidationMatrix: task06Evidence.formValidationMatrix.status,
      overlayMatrix: task06Evidence.overlayMatrix.status,
      filterTransition: task06Evidence.filterTransition.status,
      responsiveLowViewports: task06Evidence.responsiveLowViewports.status,
      accessibility: task06Evidence.accessibility.status,
      manualVerification: task06Evidence.manualVerification,
    },
  };
  await writeFile(
    join(outputDir, "reference-measurements.json"),
    JSON.stringify(referenceResults, null, 2),
  );

  const [lifecycle, acceptance, reference] = await Promise.all(
    evidenceFiles.map(async (file) => {
      const data = JSON.parse(await readFile(join(outputDir, file), "utf8"));
      assert.ok(
        data &&
          typeof data === "object" &&
          !Array.isArray(data) &&
          Object.keys(data).length,
        file,
      );
      return data;
    }),
  );
  for (const [key, kind] of [
    ["staleInitialEvents", "initial"],
    ["staleAppendEvents", "append"],
  ]) {
    const discarded = lifecycle[key].find(
      (e) => e.kind === kind && e.phase === "discarded",
    );
    assert.ok(discarded, key);
    assert.ok(
      lifecycle[key].some(
        (e) => e.requestId === discarded.requestId && e.phase === "completed",
      ),
      key,
    );
  }
  assert.equal(
    lifecycle.staleAppendLockCheck.lockOwnerRightAfterStaleADiscarded
      .generation,
    lifecycle.staleAppendLockCheck.genB,
  );
  assert.equal(lifecycle.observerLifecycle.controlledChecksPassed, true);
  assert.equal(lifecycle.observerLifecycle.noObserverFallbackPassed, true);
  assert.ok(Object.keys(lifecycle.popupActionFocus.matrix24).length >= 6);
  assert.deepEqual(
    Object.keys(lifecycle.scrollMeasurements),
    Object.keys(task05Evidence.scrollMeasurements),
  );
  assert.ok(Object.values(lifecycle.scrollMeasurements).every(Number.isFinite));

  for (const key of [
    "serverRenderedFixture",
    "hydration",
    "strictMode",
    "portalMatrix",
    "formValidationMatrix",
    "overlayMatrix",
    "filterTransition",
    "responsiveLowViewports",
    "accessibility",
  ]) {
    assert.equal(acceptance[key]?.status, "PASS", key);
  }
  assert.deepEqual(acceptance.serverRenderedFixture.manifest, ssrManifest);
  assert.deepEqual(acceptance.hydration.hydrationErrors, []);
  for (const scenario of ssrManifest.scenarios) {
    const result = acceptance.hydration.scenarios[scenario.id];
    assert.equal(result?.status, "PASS", scenario.id);
    assert.equal(result.committed, true);
    assert.equal(result.sameInput, true);
  }
  for (const key of ["portalP04", "hydration", "observer", "popupActions"]) {
    assert.ok(acceptance.strictMode.probes[key]);
  }
  assert.equal(acceptance.strictMode.probes.functionalLifecycle.status, "PASS");
  assert.equal(
    acceptance.strictMode.probes.functionalLifecycle.cleanup.length,
    2,
  );
  for (const receipt of acceptance.strictMode.probes.functionalLifecycle
    .cleanup) {
    assert.equal(receipt.pendingBefore, 1);
    assert.equal(receipt.pendingAfter, 0);
    assert.equal(receipt.debouncePending, false);
    assert.equal(receipt.initialOwner, null);
    assert.equal(receipt.appendOwner, null);
  }
  for (const part of ["initial", "append"]) {
    assert.equal(acceptance.filterTransition[part].status, "PASS");
  }
  assert.ok(acceptance.filterTransition.initial.loadingCommits.length);
  assert.ok(acceptance.filterTransition.append.appendTransitionCommits.length);
  for (let i = 1; i <= 8; i++) {
    assert.deepEqual(
      acceptance.portalMatrix.cases[`P0${i}`]?.wrongHostMutations,
      [],
    );
  }
  assert.deepEqual(
    acceptance.portalMatrix.observerControls.directInsertion,
    [],
  );
  assert.equal(
    acceptance.portalMatrix.observerControls.transientInsertion[0].parentTag,
    "BODY",
  );
  for (let i = 1; i <= 15; i++) {
    assert.equal(
      acceptance.formValidationMatrix.cases[
        `FORM${String(i).padStart(2, "0")}`
      ],
      "PASS",
    );
  }
  for (const variant of ["centeredDialog", "sideDrawer"]) {
    assert.equal(acceptance.overlayMatrix.variants[variant]?.passed, true);
  }
  for (const viewport of ["390x420", "375x360"]) {
    assert.ok(acceptance.responsiveLowViewports.viewports[viewport]);
  }
  assert.equal(acceptance.accessibility.role, "combobox");
  assert.ok(
    acceptance.accessibility.value &&
      acceptance.accessibility.name &&
      acceptance.accessibility.description,
  );
  assert.equal(acceptance.accessibility.decorationExposed, false);
  assert.equal(acceptance.accessibility.activeDescendantRole, "option");
  assert.deepEqual(acceptance.manualVerification, {
    mobileVirtualKeyboard: "NOT TESTED",
    screenReader: "NOT TESTED",
    osWindowFocus: "NOT TESTED",
  });
  for (const key of Object.keys(referenceResults))
    assert.ok(reference[key], key);
  assert.deepEqual(reference.task06Summary, referenceResults.task06Summary);

  assert.deepEqual(runtimeErrors, [], "Zero runtime exceptions");
  assert.deepEqual(
    consoleErrors,
    [],
    "Zero console errors (including Base UI label contract)",
  );
  console.log(
    "SEARCHABLE_COMBOBOX_BROWSER_ACCEPTANCE_PASS",
    JSON.stringify({
      consoleErrorCount: consoleErrors.length,
      baseGeo,
      openGeo,
      plainBaseline,
      rich3Geo,
      longGeo,
      dynamicTokenResults,
      richSelectedGeometry,
      modalSizes,
      flipSide,
      mobileOverflow,
    }),
  );
} finally {
  if (socket) {
    try {
      socket.close();
    } catch {
      /* socket already closed */
    }
  }
  await terminateChildProcess(child);
  await cleanupBrowserProfile(profile);
  server.close();
}
