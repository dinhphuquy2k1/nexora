import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { performance } from "node:perf_hooks";
import { clearTimeout, setTimeout } from "node:timers";
import { waitForBrowserDevTools } from "../../browser-startup-diagnostics.mjs";
import {
  cleanupBrowserProfile,
  terminateChildProcess,
} from "../../browser-teardown.mjs";

const [origin, output, engine, mode] = process.argv.slice(2);
assert.ok(
  origin && output && engine,
  "usage: browser.mjs origin output engine [dev]",
);
const html = await fetch(origin).then((response) => {
  assert.equal(response.status, 200);
  return response.text();
});
assert.match(html, /<table[ >]/, "server-rendered native table");
assert.match(
  html,
  /<tr[^>]*data-track="WP0-1001"[^>]*>(?:(?!<\/tr>)[\s\S])*?<input[^>]*type="checkbox"/,
  "server-rendered fixture row and native checkbox",
);
const folder = await mkdtemp(join(tmpdir(), "nexora-wp0-"));
const chrome = spawn(
  process.env.CHROME_BIN ?? "chromium",
  [
    "--headless=new",
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--disable-background-networking",
    "--remote-debugging-port=0",
    `--user-data-dir=${folder}`,
    "about:blank",
  ],
  { stdio: "ignore" },
);
const pending = new Map();
const errors = [];
const requests = [];
const perf = [];
const receipts = [];
const screenshots = [];
let socket;
let sequence = 0;
try {
  const { wsUrl } = await waitForBrowserDevTools({
    profileDir: folder,
    child: chrome,
  });
  socket = new globalThis.WebSocket(wsUrl);
  await once(socket, "open", { signal: AbortSignal.timeout(10000) });
  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === "Runtime.exceptionThrown")
      errors.push(
        message.params.exceptionDetails.exception?.description ??
          message.params.exceptionDetails.text,
      );
    if (
      message.method === "Runtime.consoleAPICalled" &&
      ["warning", "error"].includes(message.params.type)
    )
      errors.push(
        message.params.args.map((a) => a.value ?? a.description).join(" "),
      );
    if (
      message.method === "Log.entryAdded" &&
      ["warning", "error"].includes(message.params.entry.level)
    )
      errors.push(message.params.entry.text);
    if (message.method === "Network.requestWillBeSent")
      requests.push({
        url: message.params.request.url,
        method: message.params.request.method,
        type: message.params.type,
      });
    const task = pending.get(message.id);
    if (!task) return;
    pending.delete(message.id);
    clearTimeout(task.timer);
    if (message.error) task.reject(new Error(message.error.message));
    else task.resolve(message.result);
  });
  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++sequence;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`CDP timeout ${method}`));
      }, 12000);
      pending.set(id, { resolve, reject, timer });
      socket.send(JSON.stringify({ id, method, params }));
    });
  }
  async function evaluate(expression) {
    const value = await send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (value.exceptionDetails)
      throw new Error(
        value.exceptionDetails.exception?.description ??
          value.exceptionDetails.text,
      );
    return value.result.value;
  }
  async function until(expression) {
    for (let i = 0; i < 180; i++) {
      if (await evaluate(expression)) return;
      await delay(40);
    }
    throw new Error(`Not ready: ${expression}`);
  }
  const query = (selector) =>
    `document.querySelector(${JSON.stringify(selector)})`;
  const frames = () =>
    evaluate(
      "new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))",
    );
  async function point(selector) {
    return evaluate(`(() => {
      const el = ${query(selector)};
      if (!el) throw Error(${JSON.stringify("Missing " + selector)});
      el.scrollIntoView({block:"nearest", inline:"nearest"});
      const r = el.getBoundingClientRect();
      return {x:r.left+r.width/2,y:r.top+r.height/2};
    })()`);
  }
  async function click(selector, modifiers = 0) {
    const position = await point(selector);
    for (const type of ["mousePressed", "mouseReleased"])
      await send("Input.dispatchMouseEvent", {
        ...position,
        type,
        clickCount: 1,
        button: "left",
        modifiers,
      });
    await frames();
  }
  async function key(key, code, windowsVirtualKeyCode) {
    for (const type of ["keyDown", "keyUp"])
      await send("Input.dispatchKeyEvent", {
        type,
        key,
        code,
        windowsVirtualKeyCode,
      });
    await frames();
  }
  const id = (value) => `[data-probe="${value}"]`;
  const row = (n) => `tbody tr[data-track="WP0-${n}"] input`;
  const control = async (selector) =>
    evaluate(
      `(() => {const e=${query(selector)};return {checked:e.checked,mixed:e.indeterminate,disabled:e.disabled}})()`,
    );
  async function assertSummary(total, page) {
    await until(
      `${query("[data-selection]")}?.dataset.selection === "${total}/${page}"`,
    );
  }
  async function checkboxState(checked, mixed, disabled = false) {
    assert.deepEqual(await control(id("select-page")), {
      checked,
      mixed,
      disabled,
    });
  }
  async function viewport(width, height) {
    await send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await frames();
  }
  async function capture(name) {
    await evaluate("document.fonts.ready.then(() => true)");
    await frames();
    const shot = await send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: false,
    });
    const bytes = Buffer.from(shot.data, "base64");
    const file = `${engine}-${name}.png`;
    await writeFile(join(output, file), bytes);
    screenshots.push({
      file,
      sha256: createHash("sha256").update(bytes).digest("hex"),
    });
  }
  async function geometry(skeleton = false) {
    const m = await evaluate(`(() => {
      const viewport = document.querySelector("[data-viewport]");
      const table = viewport.querySelector("table");
      const top = table.tHead.rows[0];
      const row = table.tBodies[0].rows[0];
      const read = (elements) => [...elements].map(el => {
        const box = el.getBoundingClientRect();
        return [el.dataset.column, box.x, box.width];
      });
      return {
        header:read(top.cells), body:read(row.cells), colgroup:read(table.querySelectorAll("col")),
        skeleton:row.dataset.skeleton === "true", width:viewport.clientWidth,
        x:viewport.scrollLeft, y:viewport.scrollTop, bodyY:row.getBoundingClientRect().y,
        headerY:[...top.cells].map((cell)=>cell.getBoundingClientRect().y), viewportY:viewport.getBoundingClientRect().y,
        pinnedOpaque:[...row.cells].filter(cell=>cell.dataset.pin).every(cell=>getComputedStyle(cell).backgroundColor!=="rgba(0, 0, 0, 0)"),
        overflow:document.documentElement.scrollWidth>innerWidth
      };
    })()`);
    assert.ok(m.header.length >= 3);
    assert.equal(m.skeleton, skeleton);
    assert.equal(m.overflow, false);
    assert.ok(m.pinnedOpaque);
    for (const [i, [name, x, width]] of m.header.entries()) {
      assert.equal(m.body[i][0], name);
      assert.equal(m.colgroup[i][0], name);
      assert.ok(
        width > 0 &&
          Math.abs(width - m.body[i][2]) < 1 &&
          Math.abs(width - m.colgroup[i][2]) < 1,
      );
      assert.ok(Math.abs(x - m.body[i][1]) < 1);
    }
    return m;
  }
  await mkdir(output, { recursive: true });
  for (const domain of ["Page", "Runtime", "Log", "Network"])
    await send(`${domain}.enable`);
  await viewport(1440, 900);
  await send("Page.navigate", { url: origin });
  await until(
    `Number(${query("[data-replays]")}?.dataset.replays) >= ${mode === "dev" ? 2 : 1}`,
  );
  assert.equal(
    await evaluate(`${query("[data-engine")}?.dataset.engine`),
    engine,
  );
  if (mode === "dev") {
    await click(row(1001));
    await assertSummary(1, 1);
    await checkboxState(false, true);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ engine, mode, strictEffectReplay: true }));
  } else {
    await evaluate("document.fonts.ready.then(() => true)");
    const assets = await evaluate(`(() => {
      const nav=performance.getEntriesByType("navigation")[0];
      const js=performance.getEntriesByType("resource").filter(r=>r.name.includes("/_next/static/") && r.name.split("?")[0].endsWith(".js"));
      return {domContentLoaded:nav.domContentLoadedEventEnd,jsFiles:js.map(r=>({path:new URL(r.name).pathname,transfer:r.transferSize,decoded:r.decodedBodySize})),font:document.fonts.check("12px Inter")};
    })()`);
    assert.ok(assets.jsFiles.length > 0);
    assert.equal(assets.font, true);
    const desktop = await geometry();
    assert.equal(
      await evaluate(
        `${query('tbody tr[data-track="WP0-1001"] td[data-column="weightKg"]')}.textContent`,
      ),
      "9007199254740993.015",
    );
    assert.equal(desktop.header.length, 21);
    assert.deepEqual(
      desktop.header.slice(0, 3).map(([key]) => key),
      ["selection", "index", "trackingCode"],
    );
    await capture("desktop");
    assert.equal(
      await evaluate(`${query('tr[data-track="WP0-1001"]')}.dataset.rowId`),
      "00000000-0000-4000-8000-000000001001",
    );
    await checkboxState(false, false);
    await evaluate(`${query(id("focus-start"))}.focus(); true`);
    await key("Tab", "Tab", 9);
    assert.equal(
      await evaluate("document.activeElement?.dataset.probe"),
      "select-page",
    );
    await key(" ", "Space", 32);
    await checkboxState(true, false);
    assert.equal((await control(row(1002))).disabled, true);
    await assertSummary(9, 9);
    assert.equal(
      await evaluate(`${query("[data-engine-some]")}.dataset.engineSome`),
      String(engine !== "v8"),
    );
    await key(" ", "Space", 32);
    await assertSummary(0, 0);
    const started = performance.now();
    await click(row(1001));
    await assertSummary(1, 1);
    perf.push({
      label: "first selection through two frames",
      ms: performance.now() - started,
    });
    await checkboxState(false, true);
    await click(row(1005), 8);
    await assertSummary(2, 2);
    await click(id("select-page"));
    await assertSummary(9, 9);
    await checkboxState(true, false);
    await click(id("select-page"));
    await assertSummary(0, 0);
    await click(row(1001));
    await click(id("next"));
    await until(`!!${query(row(2001))}`);
    assert.equal(
      (await control(row(2001))).checked,
      false,
      "page index cannot inherit selection",
    );
    await assertSummary(1, 0);
    await click(id("select-page"));
    await assertSummary(10, 9);
    await click(id("select-page"));
    await assertSummary(1, 0);
    await click(row(2001));
    await assertSummary(2, 1);
    assert.equal(
      await evaluate(`${query("[data-model-selected]")}.dataset.modelSelected`),
      "1",
    );
    await click(id("previous"));
    await until(`!!${query(row(1001))}`);
    assert.equal((await control(row(1001))).checked, true);
    await assertSummary(2, 1);
    await click(id("filter"));
    await until(`${query("[data-mode]")}?.dataset.mode === "ready"`);
    await assertSummary(2, 0);
    await click(id("filter"));
    await until(`${query("[data-mode]")}?.dataset.mode === "ready"`);
    await assertSummary(2, 1);
    await click(id("remount"));
    await checkboxState(false, false, true);
    assert.equal(
      await evaluate(
        "document.querySelectorAll('tbody tr[data-track]').length",
      ),
      0,
    );
    await click(id("remount"));
    await assertSummary(2, 1);
    await checkboxState(false, true);
    await click(id("false-entry"));
    await assertSummary(2, 1);
    await click(id("stale"));
    assert.equal((await control(row(1001))).disabled, true);
    await checkboxState(false, false, true);
    await click(id("ready"));
    await assertSummary(2, 1);
    await click(id("error"));
    await checkboxState(false, false, true);
    assert.equal(
      await evaluate(
        "document.querySelectorAll('tbody tr[data-track]').length",
      ),
      0,
    );
    await click(id("ready"));
    await assertSummary(2, 1);
    await click(id("empty"));
    await checkboxState(false, false, true);
    assert.equal(
      await evaluate(
        "document.querySelectorAll('tbody tr[data-track]').length",
      ),
      0,
    );
    await click(id("ready"));
    await assertSummary(2, 1);
    await click(id("ineligible"));
    await checkboxState(false, false, true);
    assert.equal((await control(row(1002))).disabled, true);
    await click(id("denied"));
    await assertSummary(0, 0);
    await checkboxState(false, false, true);
    await click(id("ready"));
    await click(row(1001));
    await click(id("owner"));
    await assertSummary(0, 0);
    assert.equal((await control(row(1001))).checked, false);
    await evaluate(
      `${query(id("next"))}.click(); ${query(id("owner"))}.click(); true`,
    );
    await delay(260);
    assert.equal(
      await evaluate(
        "document.querySelectorAll('tbody tr[data-track]').length",
      ),
      10,
    );
    assert.equal(
      await evaluate(`!!${query(row(1001))} && !${query(row(2001))}`),
      true,
    );
    await assertSummary(0, 0);
    assert.equal(
      await evaluate(`${query("[data-total]")}?.dataset.total`),
      "9007199254740000",
    );
    receipts.push(
      "SSR/hydration, page select/mixed/eligibility, Shift, cross-page/filter, remount, error/denied/owner, large total",
    );

    await click(id("preset-all"));
    assert.equal((await geometry()).header.length, 22);
    await click(id("hide-tracking"));
    assert.ok(
      (await geometry()).header.some(([name]) => name === "trackingCode"),
    );
    await click(id("pin-end"));
    await click(id("order"));
    const layout = await geometry();
    assert.deepEqual(
      layout.header.slice(3, 5).map(([name]) => name),
      ["productName", "customer"],
    );
    assert.equal(layout.header.at(-1)[0], "totalAmountVND");
    await click(id("hide-carrier"));
    assert.equal((await geometry()).header.length, 21);
    const original = (await geometry()).header.find(
      ([name]) => name === "trackingCode",
    )[2];
    await evaluate(`${query(id("resize-key"))}.focus(); true`);
    await key("ArrowRight", "ArrowRight", 39);
    assert.equal(
      (await geometry()).header.find(([name]) => name === "trackingCode")[2],
      original + 16,
    );
    const from = await point(id("resize-pointer"));
    for (const [type, dx] of [
      ["mousePressed", 0],
      ["mouseMoved", 32],
      ["mouseReleased", 32],
    ])
      await send("Input.dispatchMouseEvent", {
        type,
        button: "left",
        buttons: type === "mouseReleased" ? 0 : 1,
        clickCount: 1,
        x: from.x + dx,
        y: from.y,
      });
    await frames();
    assert.equal(
      (await geometry()).header.find(([name]) => name === "trackingCode")[2],
      original + 48,
    );
    await evaluate(
      `(() => {const e=${query("[data-viewport]")};e.scrollLeft=420;e.scrollTop=125;return true})()`,
    );
    await frames();
    const sticky = await geometry();
    assert.ok(
      sticky.x > 0 && sticky.y > 0,
      "real horizontal and vertical scroll",
    );
    assert.ok(
      sticky.headerY.every((y) => Math.abs(y - sticky.viewportY) < 1),
      JSON.stringify({
        headerY: sticky.headerY,
        viewportY: sticky.viewportY,
        scrollTop: sticky.y,
      }),
    );
    const stationary = new Map(layout.header.map(([name, x]) => [name, x]));
    assert.ok(Math.abs(sticky.header[0][1] - stationary.get("selection")) < 1);
    assert.ok(
      Math.abs(sticky.header[2][1] - stationary.get("trackingCode")) < 1,
    );
    assert.ok(
      Math.abs(sticky.header.at(-1)[1] - stationary.get("totalAmountVND")) < 1,
    );
    assert.ok(
      sticky.header[3][1] < stationary.get("productName") - 10,
      "ordinary column moves",
    );
    await capture("pinned");
    await click(id("loading"));
    const loading = await geometry(true);
    assert.equal(loading.x, sticky.x);
    assert.equal(loading.width, sticky.width);
    assert.deepEqual(
      loading.header,
      sticky.header,
      "loaded and skeleton column boundaries align at the same scroll",
    );
    assert.deepEqual(loading.body, sticky.body);
    await capture("loading");
    await click(id("ready"));
    await click(id("preset-basic"));
    assert.ok((await geometry()).header.length < layout.header.length);
    await click(id("preset-default"));
    await click(id("reset-layout"));
    assert.deepEqual(
      (await geometry()).header.map(([name, , width]) => [name, width]),
      desktop.header.map(([name, , width]) => [name, width]),
    );
    receipts.push(
      "all/basic/default, required tracking, visibility/order, two-sided sticky, pointer/keyboard resize, loaded/skeleton parity",
    );

    await viewport(390, 844);
    assert.equal(
      await evaluate(`getComputedStyle(${query("[data-viewport]")}).display`),
      "none",
    );
    assert.equal(
      await evaluate("document.querySelectorAll('[data-card]').length"),
      10,
    );
    const mobile = await evaluate(
      "({width:innerWidth, contentWidth:document.documentElement.clientWidth, scrollWidth:document.documentElement.scrollWidth})",
    );
    assert.equal(mobile.width, 390);
    assert.equal(
      mobile.scrollWidth,
      mobile.contentWidth,
      "mobile content stays within the document viewport",
    );
    const mobileStarted = performance.now();
    await click("[data-card] input");
    await assertSummary(1, 1);
    perf.push({
      label: "first mobile selection through two frames",
      ms: performance.now() - mobileStarted,
    });
    await capture("mobile");
    receipts.push("responsive mobile cards with shared selection");
    assert.deepEqual(errors, [], "errors/warnings from browser");
    const observed = requests.filter((req) => {
      const url = new URL(req.url);
      if (url.protocol === "data:") return false;
      return (
        url.origin !== origin ||
        req.method !== "GET" ||
        (url.pathname !== "/" &&
          !url.pathname.startsWith("/_next/") &&
          url.pathname !== "/Inter.woff2" &&
          url.pathname !== "/favicon.ico")
      );
    });
    assert.deepEqual(observed, [], "no unexpected requests");
    const manifest = {
      engine,
      mode: "production",
      capturedAt: new Date().toISOString(),
      browser: await send("Browser.getVersion"),
      receipts,
      desktop,
      sticky,
      loading,
      mobile,
      assets,
      perf,
      screenshots,
      requests,
    };
    await writeFile(
      join(output, `${engine}.json`),
      JSON.stringify(manifest, null, 2) + "\n",
    );
    console.log(
      `${engine} WP0_BROWSER_PASS ${receipts.length} groups ${screenshots.length} screenshots`,
    );
  }
} finally {
  socket?.close();
  await terminateChildProcess(chrome);
  await cleanupBrowserProfile(folder);
}
