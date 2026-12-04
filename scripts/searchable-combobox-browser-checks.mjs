import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { readFile, writeFile, mkdir, mkdtemp } from "node:fs/promises";
import { resolve, join, extname } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { waitForBrowserDevTools } from "./browser-startup-diagnostics.mjs";
import {
  terminateChildProcess,
  cleanupBrowserProfile,
} from "./browser-teardown.mjs";

const bundleDir = resolve(
  process.argv[2] ?? "artifacts/searchable-combobox-fixture",
);
const outputDir = resolve(process.argv[3] ?? "artifacts/searchable-combobox");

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

await mkdir(outputDir, { recursive: true });

const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".woff2": "font/woff2",
};

const server = createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, "http://127.0.0.1").pathname;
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
      runtimeErrors.push(msg.params.exceptionDetails?.text ?? "EXCEPTION");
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

  const keyPress = async (key, code, keyCode, shift = false) => {
    const modifiers = shift ? 8 : 0;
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
  await keyPress("ArrowUp", "ArrowUp", 38); // moves highlight to ent-0001 -> ent-0002 becomes selected-only
  const selUnhighlighted = await evaluate(
    `JSON.parse(document.querySelector('[data-option-state-id="ent-0002"]').dataset.optionState)`,
  );
  assert.deepEqual(
    selUnhighlighted,
    { selected: true, highlighted: false, disabled: false },
    "ent-0002 preserves selected:true when highlight moves away",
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

  // AC13: Search text independent from selected value
  await clickCenter("#primary-input");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).open === true`,
    "reopen while selected",
  );
  await typeAll("0988777");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).loadedCount === 1`,
    "server phone search returns ENT-0002",
  );
  const afterPhoneSearch = await evaluate(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent)`,
  );
  assert.equal(
    afterPhoneSearch.selectedId,
    "ent-0002",
    "typing search text must not alter selectedId",
  );

  // AC10: Clear emits null strictly once
  const beforeClearChanges = afterPhoneSearch.changeCount;
  await clickCenter(
    '[data-harness="primary"] button[aria-label="Xóa lựa chọn"]',
  );
  const afterClear = await evaluate(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent)`,
  );
  assert.equal(afterClear.selectedId, null);
  assert.equal(
    afterClear.changeCount,
    beforeClearChanges + 1,
    "clear emits onChange(null) once",
  );

  // AC23: Vietnamese IME composition + Empty state (06-empty)
  await clickCenter("#primary-input");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).open === true`,
    "open for IME",
  );
  await send("Input.imeSetComposition", {
    text: "Nguy",
    selectionStart: 4,
    selectionEnd: 4,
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
  await evaluate(`(() => {
    const vp = document.querySelector('[role="listbox"]').parentElement;
    vp.scrollTop = vp.scrollHeight;
  })()`);
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).loadedCount === 60`,
    "infinite scroll appended page 3 (60 rows)",
  );

  // AC20/AC21: Close, toggle FailMore, reopen (20 rows), scroll -> load-more fails keeping 20 rows, retry loads 40 rows
  await keyPress("Escape", "Escape", 27);
  await clickCenter('[data-toggle-fail-more="primary"]');
  await clickCenter("#primary-input");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).loadedCount === 20`,
    "reopened page 1 with FailMore=true",
  );
  await evaluate(`(() => {
    const vp = document.querySelector('[role="listbox"]').parentElement;
    vp.scrollTop = vp.scrollHeight;
  })()`);
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).paginationKind === 'load-more-error'`,
    "load-more-error shown",
  );
  assert.equal(
    await evaluate(
      `document.querySelectorAll('[role="listbox"] [role="option"]').length`,
    ),
    20,
    "20 loaded options retained on load-more error",
  );
  await snap("09-load-more-error", '[data-harness="primary"]');
  const retryBtnMeta = await evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Thử lại');
    const r = btn.getBoundingClientRect();
    return {
      presentation: btn.dataset.presentation ?? null,
      tone: btn.dataset.tone ?? null,
      x: r.left + r.width / 2,
      y: r.top + r.height / 2,
    };
  })()`);
  assert.equal(retryBtnMeta.presentation, "inline");
  assert.equal(retryBtnMeta.tone, "accent-strong");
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
  // Keyboard activation of Shared inline Button "Tải thêm" inside popup keeps popup open
  const loadMoreBtnMeta = await evaluate(`(() => {
    const btn = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Tải thêm');
    btn.focus();
    return {
      presentation: btn.dataset.presentation ?? null,
      tone: btn.dataset.tone ?? null,
      focusedText: document.activeElement?.textContent?.trim() ?? null,
    };
  })()`);
  assert.equal(loadMoreBtnMeta.presentation, "inline");
  assert.equal(loadMoreBtnMeta.tone, "accent");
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

  // AC18: Filter change + reopen resets scrollTop to 0 and dataset to 20 beta items
  await keyPress("Escape", "Escape", 27);
  await clickCenter('[data-filter-btn="primary-beta"]');
  await clickCenter("#primary-input");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).loadedCount === 20 && document.querySelector('[role="listbox"]')?.parentElement.scrollTop === 0`,
    "filter reset dataset and scrollTop",
  );

  // AC19: Stale response fencing ("99" slow vs "0004" fast)
  await keyPress("Escape", "Escape", 27);
  await clickCenter('[data-filter-btn="primary-all"]');
  await clickCenter('[data-toggle-stale="primary"]');
  await clickCenter("#primary-input");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).open === true`,
    "open for stale test",
  );
  await typeAll("99");
  await delay(320); // triggers slow fetch for "99"
  await send("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "a",
    code: "KeyA",
    windowsVirtualKeyCode: 65,
    modifiers: 2,
  });
  await send("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "a",
    code: "KeyA",
    windowsVirtualKeyCode: 65,
    modifiers: 2,
  });
  await typeAll("0004");
  await until(
    `JSON.parse(document.querySelector('[data-state="primary"]').textContent).loadedCount === 1`,
    "fast query 0004 settled",
  );
  await delay(500); // allow slow "99" timer to expire -> must be fenced!
  assert.equal(
    await evaluate(
      `document.querySelector('[role="listbox"] [role="option"]').textContent.includes('ENT-0004')`,
    ),
    true,
    "stale slow response did not overwrite newer 0004 result",
  );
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

  // AC25 & Form serialization: plain combobox inside <form>
  await clickCenter("#plain-combobox-input");
  await until(
    `!!document.querySelector('[role="listbox"]')`,
    "plain form combobox opened",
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

  // AC24 + Fixture E: Native Shared Overlay modal compatibility + size propagation + 10-inside-dialog
  await clickCenter("[data-open-overlay]");
  await until(
    `document.querySelector('dialog')?.open === true`,
    "Overlay opened",
  );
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

  assert.deepEqual(runtimeErrors, [], "Zero runtime exceptions");
  console.log(
    "SEARCHABLE_COMBOBOX_BROWSER_ACCEPTANCE_PASS",
    JSON.stringify({
      baseGeo,
      openGeo,
      plainBaseline,
      rich3Geo,
      longGeo,
      dynamicTokenResults,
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
