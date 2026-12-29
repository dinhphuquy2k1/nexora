import { verifyTabBarOverflow } from "./tabbar-overflow-checks.mjs";
import { verifyLargePagination } from "./large-pagination-checks.mjs";
import { verifySearchInputGeometry } from "./search-input-checks.mjs";
// Real Chromium acceptance over isolated actual TSX/CSS fixtures, no new packages.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { readFile, writeFile, mkdir, mkdtemp } from "node:fs/promises";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { setTimeout, clearTimeout } from "node:timers";
import { createHash } from "node:crypto";
import { waitForBrowserDevTools } from "./browser-startup-diagnostics.mjs";
import {
  terminateChildProcess,
  cleanupBrowserProfile,
} from "./browser-teardown.mjs";
const [bundleArgument, outputArgument, baselineArgument] =
  process.argv.slice(2);
assert.ok(
  bundleArgument && outputArgument,
  "Usage: node scripts/pager-filter-browser-checks.mjs bundles output [baseline-output|--acceptance]",
);
const bundles = resolve(bundleArgument),
  output = resolve(outputArgument);
const acceptanceOnly = baselineArgument === "--acceptance";
const baseline =
  baselineArgument && !acceptanceOnly ? resolve(baselineArgument) : undefined;
const acceptance = acceptanceOnly || !!baseline;
const fixturePath = (name, file) =>
  join(
    bundles,
    acceptanceOnly
      ? name === "components"
        ? "pager-filter-fixture"
        : `${name}-fixture`
      : name,
    file,
  );
const executable =
  process.env.CHROME_BIN ??
  ["google-chrome", "chromium", "chromium-browser"].find(
    (name) => spawnSync(name, ["--version"], { stdio: "ignore" }).status === 0,
  );
assert.ok(executable, "Chromium/Chrome is required for M5 acceptance");
await mkdir(output, { recursive: true });
const server = createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, "http://fixture").pathname;
    const match = pathname.match(
      /^\/(components|retail|carrier)(?:\/(bundle\.js))?$/,
    );
    const file =
      pathname === "/inter.woff2"
        ? resolve("apps/web/assets/fonts/InterVariable.woff2")
        : match
          ? fixturePath(match[1], match[2] ?? "index.html")
          : null;
    if (!file) {
      res.writeHead(404).end();
      return;
    }
    let bytes = await readFile(file);
    if (!match?.[2] && match)
      bytes = Buffer.from(
        bytes
          .toString()
          .replace('src="/bundle.js"', `src="/${match[1]}/bundle.js"`),
      );
    res.setHeader(
      "content-type",
      pathname.endsWith(".js")
        ? "text/javascript"
        : pathname.endsWith(".woff2")
          ? "font/woff2"
          : "text/html",
    );
    res.end(bytes);
  } catch {
    res.writeHead(500).end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const origin = `http://127.0.0.1:${server.address().port}`;
const profile = await mkdtemp(join(tmpdir(), "nexora-pager-filter-"));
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
const records = [],
  errors = [];
const bundleHashes = Object.fromEntries(
  await Promise.all(
    ["components", "retail", "carrier"].map(async (name) => [
      name,
      createHash("sha256")
        .update(await readFile(fixturePath(name, "bundle.js")))
        .digest("hex"),
    ]),
  ),
);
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
      onDiagnostic: (diagnostic) =>
        console.error("BROWSER_STARTUP_DIAGNOSTIC", JSON.stringify(diagnostic)),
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
  let id = 0;
  const pending = new Map();
  socket.addEventListener("message", (event) => {
    const m = JSON.parse(event.data);
    if (m.method === "Runtime.exceptionThrown")
      errors.push(
        m.params.exceptionDetails.exception?.description ??
          m.params.exceptionDetails.text,
      );
    if (m.id) {
      const p = pending.get(m.id);
      if (p) {
        pending.delete(m.id);
        if (m.error) p.reject(Error(m.error.message));
        else p.resolve(m.result);
      }
    }
  });
  const send = (method, params = {}) =>
    new Promise((yes, no) => {
      const n = ++id;
      const timer = setTimeout(() => {
        pending.delete(n);
        no(Error(`CDP timeout ${method}`));
      }, 15000);
      pending.set(n, {
        resolve: (v) => {
          clearTimeout(timer);
          yes(v);
        },
        reject: (e) => {
          clearTimeout(timer);
          no(e);
        },
      });
      socket.send(JSON.stringify({ id: n, method, params }));
    });
  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (r.exceptionDetails)
      throw Error(
        r.exceptionDetails.exception?.description ?? r.exceptionDetails.text,
      );
    return r.result.value;
  };
  async function until(expr) {
    for (let i = 0; i < 100; i++) {
      assert.deepEqual(errors, []);
      if (await evaluate(expr)) return;
      await delay(50);
    }
    throw Error(`Condition: ${expr}`);
  }
  async function visit(path) {
    await send("Page.navigate", { url: origin + path });
    await until(
      `document.readyState === 'complete' && !!document.querySelector('main,[data-retail-fixture],[data-parity-stage]')`,
    );
    await evaluate("document.fonts.ready");
    await delay(150);
  }
  async function click(selector) {
    const p = await evaluate(
      `(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e||e.disabled)return null;e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`,
    );
    assert.ok(p, selector);
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", ...p });
    await send("Input.dispatchMouseEvent", {
      type: "mousePressed",
      button: "left",
      clickCount: 1,
      ...p,
    });
    await send("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      button: "left",
      clickCount: 1,
      ...p,
    });
    await delay(250);
  }
  async function key(key, code, modifiers = 0) {
    await send("Input.dispatchKeyEvent", {
      type: "keyDown",
      key,
      code: key === " " ? "Space" : key,
      windowsVirtualKeyCode: code,
      modifiers,
      ...(key === "Enter" ? { text: "\r" } : key === " " ? { text: " " } : {}),
    });
    await send("Input.dispatchKeyEvent", {
      type: "keyUp",
      key,
      code: key === " " ? "Space" : key,
      windowsVirtualKeyCode: code,
      modifiers,
    });
    await delay(250);
  }
  async function select(selector, value) {
    const steps = await evaluate(
      `(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.focus();return [...e.options].findIndex(o=>o.value===${JSON.stringify(value)})})()`,
    );
    assert.ok(steps >= 0);
    await key("Home", 36);
    for (let i = 0; i < steps; i++) await key("ArrowDown", 40);
    await key("Tab", 9);
  }
  async function snap(name, selector = "main") {
    const state = await evaluate(
      `(()=>{const root=document.querySelector(${JSON.stringify(selector)});if(!root)throw Error('missing snapshot root');return [...root.querySelectorAll('button,select,input,strong,output,[role=dialog],h2,label')].map(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return {tag:e.tagName,text:e.textContent.replace(/\\s+/g,' ').trim(),label:e.getAttribute('aria-label'),disabled:e.disabled??null,current:e.getAttribute('aria-current'),rect:[r.x+scrollX,r.y+scrollY,r.width,r.height].map(v=>Math.round(v*100)/100),css:['color','backgroundColor','borderColor','borderRadius','fontSize','fontFamily','fontWeight','lineHeight','padding','gap','display','boxShadow','outlineColor','outlineWidth','transform'].map(k=>s[k])}})})()`,
    );
    await writeFile(
      join(output, name + ".json"),
      JSON.stringify(state, null, 2),
    );
    if (baseline) {
      const before = JSON.parse(
        await readFile(join(baseline, name + ".json"), "utf8"),
      );
      assert.equal(state.length, before.length, name + " element count");
      for (let i = 0; i < state.length; i++) {
        const rect = state[i].rect,
          oldRect = before[i].rect;
        for (let j = 0; j < 4; j++)
          assert.ok(
            Math.abs(rect[j] - oldRect[j]) <= 0.6,
            `${name} geometry ${i}/${j}: ${rect[j]} vs ${oldRect[j]}`,
          );
        assert.deepEqual(
          { ...state[i], rect: [] },
          { ...before[i], rect: [] },
          `${name} style/DOM ${i}`,
        );
      }
    }
    const { data } = await send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: false,
    });
    await writeFile(join(output, name + ".png"), Buffer.from(data, "base64"));
    records.push({
      name,
      elements: state.length,
      sha256: createHash("sha256")
        .update(Buffer.from(data, "base64"))
        .digest("hex"),
      result: "PASS",
    });
  }
  await send("Page.enable");
  await send("Runtime.enable");
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ]) {
    await send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await visit("/components");
    await snap(`components-${width}`);
    await click('[data-pager-filter-case="customer"] button[aria-current]');
    await delay(200);
    assert.equal(
      await evaluate(
        `document.querySelector('[data-pager-filter-case="customer"] button[aria-current]').matches(':hover')`,
      ),
      true,
    );
    await snap(
      `customer-hover-${width}`,
      '[data-pager-filter-case="customer"]',
    );
    await key("Tab", 9);
    assert.equal(
      await evaluate(`document.activeElement.matches(':focus-visible')`),
      true,
    );
    await snap(
      `customer-keyboard-focus-${width}`,
      '[data-pager-filter-case="customer"]',
    );
    for (const kind of ["retail-filter", "carrier-filter"]) {
      const root = `[data-pager-filter-case="${kind}"]`;
      await click(root + ' button[aria-haspopup="dialog"]');
      await until(
        `document.activeElement === document.querySelector('${root} [role=dialog] ${kind === "retail-filter" ? 'input[aria-label="Mã vận đơn"]' : "select"}')`,
      );
      await snap(`${kind}-${width}`, root);
      if (acceptance) {
        const linked = await evaluate(
          `(()=>{const b=document.querySelector('${root} button[aria-haspopup]'),p=document.querySelector('${root} [role=dialog]');return b.getAttribute('aria-controls')===p.id && !!p.id && b.getAttribute('aria-expanded')==='true'})()`,
        );
        assert.equal(linked, true);
      }
      await key("Escape", 27);
      assert.equal(
        await evaluate(
          `document.activeElement===document.querySelector('${root} button[aria-haspopup]')`,
        ),
        true,
      );
      await click(root + " button[aria-haspopup]");
      await click(root + " [data-outside]");
      assert.equal(
        await evaluate(
          `!document.querySelector('${root} [role=dialog]') && document.activeElement===document.querySelector('${root} [data-outside]')`,
        ),
        true,
      );
    }
    for (const screen of ["retail", "carrier"]) {
      await visit("/" + screen);
      await snap(
        `${screen}-screen-${width}`,
        screen === "retail" ? "[data-retail-fixture]" : "[data-parity-stage]",
      );
      if (screen === "retail") {
        await verifySearchInputGeometry({
          evaluate,
          selector: 'input[aria-label="Tìm kiếm kiện lẻ"]',
        });
        await click('button[aria-label="Tùy chỉnh cột hiển thị"]');
        const presetStyles = await evaluate(`(()=>{
          const cs=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--control-size-default'));
          return [...document.querySelectorAll('[aria-label="Chọn cấu hình cột"] button')].map(b=>({fs:getComputedStyle(b).fontSize,fw:getComputedStyle(b).fontWeight,h:Math.round(b.getBoundingClientRect().height),cs}));
        })()`);
        assert.equal(presetStyles.length, 3, "All three presets must exist");
        for (const p of presetStyles) {
          assert.equal(
            p.fs,
            "11px",
            "text-actions SelectButton retains compact 11px exception",
          );
          assert.equal(
            p.fw,
            "500",
            "text-actions SelectButton retains medium weight 500",
          );
          assert.equal(p.h, p.cs);
        }
        await verifySearchInputGeometry({
          evaluate,
          selector: 'input[aria-label="Tìm tên cột"]',
          density: "compact",
          customClear: true,
        });
        const pickerSearch = await evaluate(`(()=>{
          const input=document.querySelector('input[aria-label="Tìm tên cột"]');
          if(!input)return null;
          const icon=input.parentElement.querySelector('svg');
          if(!icon)return null;
          const root=document.documentElement,t='--icon-control-default';
          const saved=[root.style.getPropertyValue(t),root.style.getPropertyPriority(t)];
          const measure=()=>({font:getComputedStyle(input).fontSize,icon:icon.getBoundingClientRect().width,clearance:input.getBoundingClientRect().left+parseFloat(getComputedStyle(input).paddingLeft)-icon.getBoundingClientRect().right});
          try {
            const baseline=measure();
            root.style.setProperty(t,'24px','important');
            return {baseline,override:measure()};
          }finally{
            if(saved[0])root.style.setProperty(t,...saved);else root.style.removeProperty(t);
          }
        })()`);
        assert.ok(pickerSearch, "Actual column picker search required");
        assert.equal(pickerSearch.baseline.font, "14px");
        assert.equal(pickerSearch.baseline.icon, 16);
        assert.equal(pickerSearch.override.icon, 24);
        assert.ok(pickerSearch.baseline.clearance >= 0);
        assert.ok(pickerSearch.override.clearance >= 0);
        await snap(`retail-column-picker-${width}`, "[data-retail-fixture]");
        await key("Escape", 27);
      }
    }
  }
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await visit("/components?controls");
  const segmented = await evaluate(`(()=>{
    const buttons=[...document.querySelectorAll('[aria-label="Standard segmented fixture"] button')];
    const root=document.documentElement,t='--control-font-size-default';
    const saved=[root.style.getPropertyValue(t),root.style.getPropertyPriority(t)];
    const measure=()=>buttons.map(b=>({font:getComputedStyle(b).fontSize,weight:getComputedStyle(b).fontWeight,line:getComputedStyle(b).lineHeight}));
    try {
      const baseline=measure();
      root.style.setProperty(t,'16px','important');
      return {baseline,override:measure()};
    }finally{
      if(saved[0])root.style.setProperty(t,...saved);else root.style.removeProperty(t);
    }
  })()`);
  assert.equal(segmented.baseline.length, 2);
  assert.equal(segmented.override.length, 2);
  for (const b of segmented.baseline) {
    assert.deepEqual(b, { font: "14px", weight: "500", line: "20px" });
  }
  for (const b of segmented.override) {
    assert.deepEqual(b, { font: "16px", weight: "500", line: "20px" });
  }
  await visit("/components?unknown");
  assert.equal(
    await evaluate(
      `['customer','retail','carrier','history'].every(k=>[...document.querySelectorAll('[data-pager-filter-case="'+k+'"] button')].filter(b=>/^Trang/.test(b.getAttribute('aria-label')??'')).every(b=>b.disabled))`,
    ),
    true,
  );
  if (acceptance) {
    await visit("/components");
    for (const [kind, next, last, first] of [
      ["customer", "Trang sau", "Trang cuối", "Trang đầu"],
      ["retail", "Trang sau", "Trang cuối", "Trang đầu"],
      [
        "carrier",
        "Trang sau tài khoản",
        "Trang cuối tài khoản",
        "Trang đầu tài khoản",
      ],
      [
        "history",
        "Trang sau lịch sử",
        "Trang cuối lịch sử",
        "Trang đầu lịch sử",
      ],
    ]) {
      const root = `[data-pager-filter-case="${kind}"]`;
      assert.equal(
        await evaluate(`document.querySelectorAll('${root} nav').length`),
        1,
      );
      await click(`${root} button[aria-label="${next}"]`);
      assert.match(
        await evaluate(
          `document.querySelector('${root} [aria-current=page]').getAttribute('aria-label')`,
        ),
        /3$/,
      );
      const previous = next.replace("sau", "trước");
      await click(`${root} button[aria-label="${previous}"]`);
      assert.match(
        await evaluate(
          `document.querySelector('${root} [aria-current=page]').getAttribute('aria-label')`,
        ),
        /2$/,
      );
      await click(`${root} button[aria-label="${last}"]`);
      await click(`${root} button[aria-label="${first}"]`);
      const numbered = `${root} button[aria-label="${kind === "carrier" ? "Trang tài khoản 2" : kind === "history" ? "Trang lịch sử 2" : "Trang 2"}"]`;
      await click(numbered);
      const keyboardNumber = numbered.replace(' 2"', ' 3"');
      await evaluate(
        `document.querySelector(${JSON.stringify(keyboardNumber)}).focus()`,
      );
      await key("Enter", 13);
      assert.match(
        await evaluate(
          `document.querySelector('${root} [aria-current=page]').getAttribute('aria-label')`,
        ),
        /3$/,
      );
      await click(`${root} button[aria-label="${first}"]`);
      assert.equal(
        await evaluate(
          `document.querySelector('${root} button[aria-label="${first}"]').disabled`,
        ),
        true,
      );
    }
    await visit("/components");
    await select('[data-pager-filter-case="retail"] select', "20");
    assert.equal(
      await evaluate(
        `document.querySelector('[data-pager-filter-case="retail"] [aria-current=page]').textContent`,
      ),
      "1",
    );
    for (const kind of ["retail-filter", "carrier-filter"]) {
      const root = `[data-pager-filter-case="${kind}"]`;
      assert.equal(
        await evaluate(
          `document.querySelector('${root} button[aria-haspopup]').hasAttribute('aria-controls')`,
        ),
        false,
      );
      await click(root + " button[aria-haspopup]");
      const triggerId = await evaluate(
        `document.querySelector('${root} button[aria-haspopup]').getAttribute('aria-controls')`,
      );
      assert.ok(triggerId);
      assert.equal(
        await evaluate(`document.querySelector('${root} [role=dialog]').id`),
        triggerId,
      );
      await click(root + " button[aria-haspopup]");
      assert.equal(
        await evaluate(`!document.querySelector('${root} [role=dialog]')`),
        true,
      );
      assert.equal(
        await evaluate(
          `document.querySelector('${root} button[aria-haspopup]').hasAttribute('aria-controls')`,
        ),
        false,
      );
      await click(root + " button[aria-haspopup]");
      assert.equal(
        await evaluate(
          `document.querySelector('${root} button[aria-haspopup]').getAttribute('aria-controls')`,
        ),
        triggerId,
      );
      assert.equal(
        await evaluate(`document.querySelector('${root} [role=dialog]').id`),
        triggerId,
      );
      if (kind === "carrier-filter")
        assert.equal(
          await evaluate(
            `document.querySelector('${root} option[value=environment]').disabled`,
          ),
          true,
        );
      if (kind === "retail-filter") {
        const field = `${root} input[role=combobox]`;
        const value = `${root} input[aria-label="Mã vận đơn"]`;
        assert.equal(
          await evaluate(
            `document.querySelector('${root} button[type=submit]').disabled`,
          ),
          true,
        );
        assert.equal(
          await evaluate(`!document.querySelector('${root} [role=alert]')`),
          true,
        );
        await click(value);
        await send("Input.insertText", { text: "Tracking fixture" });
        await until(
          `!document.querySelector('${root} button[type=submit]').disabled`,
        );
        await click(root + " button[type=submit]");
        assert.equal(
          await evaluate(
            `document.querySelector('${root} output').textContent`,
          ),
          "1",
        );
        await click(root + " button[aria-haspopup]");
        await click(field);
        await send("Input.insertText", { text: "Cân nặng" });
        await until(
          `Array.from(document.querySelectorAll('${root} [role=option]')).some(e=>e.textContent.includes('Cân nặng'))`,
        );
        await click(`${root} [role=option]`);
        await click(`${root} input[aria-label="Giá trị"]`);
        await send("Input.insertText", { text: "1.0001" });
        await key("Tab", 9);
        assert.match(
          await evaluate(
            `document.querySelector('${root} [role=alert]').textContent`,
          ),
          /3 chữ số thập phân/,
        );
        assert.equal(
          await evaluate(
            `document.querySelector('${root} button[type=submit]').disabled`,
          ),
          true,
        );
      } else {
        await click(root + " button[type=submit]");
        assert.equal(
          await evaluate(
            `!document.querySelector('${root} [role=dialog]') && document.querySelector('${root} output').textContent==='1' && document.activeElement===document.querySelector('${root} button[aria-haspopup]')`,
          ),
          true,
        );
        await click(root + " button[aria-haspopup]");
        assert.equal(
          await evaluate(`!!document.querySelector('${root} [role=alert]')`),
          true,
        );
        await key("Escape", 27);
        await click(root + " button[aria-haspopup]");
        await select(root + " select", "accountName");
        assert.equal(
          await evaluate(`document.querySelector('${root} input')?.value`),
          "",
        );
        assert.equal(
          await evaluate(
            `document.querySelector('${root} button[type=submit]').disabled`,
          ),
          true,
        );
      }
      await click(root + ' button[aria-label="Đóng bộ lọc"]');
      assert.equal(
        await evaluate(
          `document.activeElement===document.querySelector('${root} button[aria-haspopup]')`,
        ),
        true,
      );
    }
    await visit("/components?historyTotal=20");
    assert.equal(
      await evaluate(
        `document.querySelectorAll('[data-pager-filter-case="history"] [aria-label^="Trang lịch sử "]').length`,
      ),
      5,
    );
    await visit("/components?nested");
    const nested = '[data-pager-filter-case="retail-filter"]';
    await click(nested + " button[aria-haspopup]");
    await click(nested + ' input[aria-label="Mã vận đơn"]');
    await send("Input.insertText", { text: "Nested fixture" });
    await click(nested + " button[type=submit]");
    await until(`!!document.querySelector('${nested} dialog:modal')`);
    await key("Escape", 27);
    await until(`!document.querySelector('${nested} dialog:modal')`);
    assert.equal(
      await evaluate(`!!document.querySelector('${nested} [role=dialog]')`),
      true,
    );
    await key("Escape", 27);
    await until(`!document.querySelector('${nested} [role=dialog]')`);
    await visit("/components?max");
    await click(
      '[data-pager-filter-case="retail-filter"] button[aria-haspopup]',
    );
    await click(
      '[data-pager-filter-case="retail-filter"] input[aria-label="Mã vận đơn"]',
    );
    await send("Input.insertText", { text: "One more condition" });
    assert.match(
      await evaluate(
        `document.querySelector('[data-pager-filter-case="retail-filter"] [role=alert]').textContent`,
      ),
      /24/,
    );
    assert.equal(
      await evaluate(
        `document.querySelector('[data-pager-filter-case="retail-filter"] button[type=submit]').disabled`,
      ),
      true,
    );
    await visit("/components?carrierMax");
    const carrierRoot = '[data-pager-filter-case="carrier-filter"]';
    await click(carrierRoot + " button[aria-haspopup]");
    await click(carrierRoot + " button[type=submit]");
    assert.match(
      await evaluate(
        `document.querySelector('${carrierRoot} [role=alert]').textContent`,
      ),
      /12/,
    );
    await click(carrierRoot + " button[aria-haspopup]");
    await click(carrierRoot + " button[aria-haspopup]");
    assert.match(
      await evaluate(
        `document.querySelector('${carrierRoot} [role=alert]').textContent`,
      ),
      /12/,
    );
    await key("Escape", 27);
    await click(carrierRoot + " button[aria-haspopup]");
    assert.equal(
      await evaluate(`!document.querySelector('${carrierRoot} [role=alert]')`),
      true,
    );
    await visit("/components?environment");
    await click(carrierRoot + " button[aria-haspopup]");
    await select(carrierRoot + " select", "environment");
    assert.equal(
      await evaluate(
        `document.querySelectorAll('${carrierRoot} select')[2].value`,
      ),
      "production",
    );
    for (const state of ["empty", "single"]) {
      await visit("/components?" + state);
      assert.equal(
        await evaluate(
          `['customer','retail','carrier'].every(k=>[...document.querySelectorAll('[data-pager-filter-case="'+k+'"] button')].filter(b=>/đầu|trước|sau|cuối/.test(b.getAttribute('aria-label')??'')).every(b=>b.disabled))`,
        ),
        true,
      );
    }
    await visit("/components?unknown");
    await evaluate(
      `document.querySelector('[data-pager-filter-case="customer"] select').focus()`,
    );
    await key("Tab", 9);
    assert.equal(
      await evaluate(
        `document.activeElement===document.querySelector('[data-pager-filter-case="retail"] select')`,
      ),
      true,
    );
  }
  await visit("/components?listTotal=1000000000");
  for (const width of [390, 375]) {
    await send("Emulation.setDeviceMetricsOverride", {
      width,
      height: 844,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await evaluate(
      "new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))",
    );
    const large = await evaluate(
      `(()=>{const rect=e=>{const r=e.getBoundingClientRect();return {width:r.width,left:r.left,right:r.right}};return {noOverflow:document.documentElement.scrollWidth<=innerWidth,lists:['customer','retail'].map(name=>{const root=document.querySelector('[data-pager-filter-case="'+name+'"]'),footer=root.querySelector('[data-list-pagination-footer]'),nav=root.querySelector('nav');return {name,footer:rect(footer),nav:rect(nav),current:nav.querySelector('[aria-current=page]')?.textContent,hasLast:!!nav.querySelector('[aria-label="Trang cuối"]')};})}})()`,
    );
    assert.equal(
      large.noOverflow,
      true,
      "large authoritative totals must not cause body overflow",
    );
    for (const list of large.lists) {
      assert.ok(
        list.nav.left >= list.footer.left &&
          list.nav.right <= list.footer.right,
      );
      assert.equal(list.current, "2");
      assert.equal(list.hasLast, true);
    }
    await verifyLargePagination({
      send,
      evaluate,
      click,
      width,
      total: 1000000000,
    });
    console.log(
      "LIST_LARGE_PAGINATION_GEOMETRY",
      JSON.stringify({ width, ...large }),
    );
  }
  await verifyTabBarOverflow({ send, evaluate, visit });
  await visit("/components?searchControls");
  for (const [index, size] of ["default", "medium", "large"].entries()) {
    for (const density of ["standard", "compact"]) {
      const selector = `#search-${size}-${density}`;
      const metric = await verifySearchInputGeometry({
        evaluate,
        selector,
        density,
        customClear: true,
      });
      assert.equal(metric.baseline.height, [36, 40, 48][index]);
      assert.equal(metric.baseline.font, ["14px", "14px", "16px"][index]);
      assert.equal(
        await evaluate(
          `document.querySelector('label[for="${selector.slice(1)}"]').control===document.querySelector('${selector}')`,
        ),
        true,
      );
    }
  }
  for (const state of ["disabled", "readonly"]) {
    await verifySearchInputGeometry({
      evaluate,
      selector: `#search-${state}`,
      customClear: true,
    });
    assert.equal(
      await evaluate(
        `!!document.querySelector('[data-search-demo="search-${state}"] button')`,
      ),
      false,
    );
  }
  await verifySearchInputGeometry({
    evaluate,
    selector: "#customer-search",
    customClear: true,
  });
  await click("#search-default-standard");
  await key("a", 65, 2);
  await send("Input.insertText", { text: "x".repeat(250) });
  await until(
    "document.querySelector('#search-default-standard').value.length===200",
  );
  assert.equal(
    await evaluate(
      "document.querySelector('[data-search-demo=search-default-standard]').dataset.refVerified",
    ),
    "true",
  );
  await click('button[aria-label="Clear search-default-standard"]');
  await until(
    "document.querySelector('#search-default-standard').value===''&&document.activeElement===document.querySelector('#search-default-standard')",
  );
  assert.equal(
    await evaluate(
      `!!document.querySelector('button[aria-label="Clear search-default-standard"]')`,
    ),
    false,
  );
  await verifySearchInputGeometry({ evaluate, selector: "#search-native" });
  await click("#search-native");
  await key("Escape", 27);
  await until("document.querySelector('#search-native').value===''");
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 800,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await visit("/components?buttonControls&standardOnly");
  await snap("button-standard", "#standard-controls");
  for (const [size, height, icon] of [
    ["default", 36, 16],
    ["medium", 40, 18],
    ["large", 48, 20],
  ]) {
    assert.deepEqual(
      await evaluate(`(() => {
      const button = document.querySelector("#standard-${size}");
      return [button.offsetWidth, button.offsetHeight, button.querySelector("svg").getBoundingClientRect().width];
    })()`),
      [height, height, icon],
    );
  }
  assert.equal(
    await evaluate('document.querySelector("#styled-link").localName'),
    "a",
  );
  assert.equal(
    await evaluate('document.querySelector("#styled-link").offsetHeight'),
    36,
  );
  await click("#standard-default");
  await key("Enter", 13);
  await until('document.querySelector("#submits").value === "2"');

  assert.equal(
    await evaluate(
      'document.querySelector("#standard-reset").dataset.presentation',
    ),
    "standard",
  );
  await click("#button-form-input");
  await key("a", 65, 2);
  await send("Input.insertText", { text: "Changed" });
  await until(
    'document.querySelector("#button-form-input").value === "Changed"',
  );
  await click("#standard-reset");
  await until(
    'document.querySelector("#button-form-input").value === "Initial"',
  );
  assert.equal(await evaluate('document.querySelector("#submits").value'), "2");

  await visit("/components?buttonControls");
  const buttonMetrics = await evaluate(`(() => {
    const root = document.documentElement.style;
    const metrics = () => ["inline-action", "compact-small", "compact-default", "compact-touch", "standard-default"]
      .map((id) => {
        const button = document.getElementById(id);
        const icon = button.querySelector("svg").getBoundingClientRect();
        return [button.offsetWidth, button.offsetHeight, icon.width, icon.height];
      });
    const form = () => Array.from(document.querySelectorAll("#standard-controls input, #standard-controls select, #standard-controls textarea"))
      .map((element) => [element.offsetWidth, element.offsetHeight]);
    const before = metrics();
    const formBefore = form();
    const overrides = [
      ["--table-action-size-default", "28px"],
      ["--table-action-icon-default", "16px"],
      ["--control-size-default", "39px"],
    ];
    const oldValues = overrides.map(([name]) => [name, root.getPropertyValue(name), root.getPropertyPriority(name)]);
    try {
      for (const [name, value] of overrides.slice(0, 2)) root.setProperty(name, value);
      const dense = metrics();
      const formAfterDense = form();
      root.setProperty(...overrides[2]);
      return { before, dense, canonical: metrics(), formBefore, formAfterDense };
    } finally {
      for (const [name, value, priority] of oldValues) {
        if (value) root.setProperty(name, value, priority);
        else root.removeProperty(name);
      }
    }
  })()`);
  const { before, dense, canonical, formBefore, formAfterDense } =
    buttonMetrics;
  assert.ok(before[0][0] > before[0][1] && before[0][1] < 24);
  assert.deepEqual(before[0].slice(2), [12, 12]);
  assert.deepEqual(before.slice(1), [
    [20, 20, 12, 12],
    [24, 24, 14, 14],
    [36, 36, 14, 14],
    [36, 36, 16, 16],
  ]);
  assert.deepEqual(dense, [
    before[0],
    before[1],
    [28, 28, 16, 16],
    [36, 36, 16, 16],
    before[4],
  ]);
  assert.deepEqual(canonical, [
    ...dense.slice(0, 3),
    [39, 39, 16, 16],
    [39, 39, 16, 16],
  ]);
  assert.deepEqual(formAfterDense, formBefore);
  assert.deepEqual(
    await evaluate(`(() => {
    const button = document.querySelector("#inline-action");
    const css = getComputedStyle(button);
    const originalStyle = button.getAttribute("style");
    try {
      button.style.width = "160px";
      const bounds = button.getBoundingClientRect();
      const icon = button.querySelector("svg").getBoundingClientRect();
      return [css.paddingInlineStart, css.borderLeftWidth, css.whiteSpace, css.fontSize, css.columnGap,
        bounds.width === 160 && icon.left === bounds.left];
    } finally {
      if (originalStyle === null) button.removeAttribute("style");
      else button.setAttribute("style", originalStyle);
    }
  })()`),
    ["0px", "0px", "nowrap", "12px", "6px", true],
  );
  await click("#inline-action");
  assert.equal(
    await evaluate(
      'document.querySelector("#inline-action").matches(":hover")',
    ),
    true,
  );
  await key("Tab", 9);
  assert.deepEqual(
    await evaluate(`(() => {
    const button = document.querySelector("#compact-small");
    return [document.activeElement === button, button.matches(":focus-visible"), getComputedStyle(button).outlineWidth];
  })()`),
    [true, true, "2px"],
  );
  await key("Enter", 13);
  await key(" ", 32);
  await key("Tab", 9, 8);
  assert.equal(await evaluate("document.activeElement.id"), "inline-action");
  await key("Tab", 9);
  await key("Tab", 9);
  await key("Tab", 9);
  assert.equal(await evaluate("document.activeElement.id"), "compact-touch");
  await key("Tab", 9);
  assert.equal(
    await evaluate("document.activeElement.id"),
    "after-disabled-actions",
  );
  await key("Tab", 9, 8);
  assert.equal(await evaluate("document.activeElement.id"), "compact-touch");

  for (const id of [
    "compact-disabled",
    "standard-disabled",
    "inline-disabled",
  ]) {
    const point = await evaluate(`(() => {
      const button = document.getElementById("${id}");
      if (!(button instanceof HTMLButtonElement) || !button.disabled || button.form === null) {
        throw Error("Expected native disabled form control");
      }
      button.click();
      const box = button.getBoundingClientRect();
      const x = box.left + box.width / 2, y = box.top + box.height / 2;
      if (!button.contains(document.elementFromPoint(x, y))) throw Error("Disabled control is occluded");
      return { x, y };
    })()`);
    for (const type of ["mousePressed", "mouseReleased"]) {
      await send("Input.dispatchMouseEvent", {
        type,
        ...point,
        button: "left",
        clickCount: 1,
      });
    }
    assert.deepEqual(
      await evaluate(`[
      document.getElementById("actions").value,
      document.getElementById("submits").value
    ]`),
      ["3", "0"],
      id,
    );
  }
  const { root } = await send("DOM.getDocument");
  for (const [id, name, disabled] of [
    ["compact-small", "Copy", false],
    ["compact-default", "Edit", false],
    ["inline-action", "Assign", false],
    ["compact-disabled", "Unavailable", true],
    ["standard-disabled", "Unavailable standard", true],
    ["inline-disabled", "Unavailable inline", true],
  ]) {
    const { nodeId } = await send("DOM.querySelector", {
      nodeId: root.nodeId,
      selector: "#" + id,
    });
    const {
      nodes: [node],
    } = await send("Accessibility.getPartialAXTree", {
      nodeId,
      fetchRelatives: false,
    });
    assert.equal(node.role.value, "button");
    assert.equal(node.name.value, name);
    assert.equal(
      node.properties.find((entry) => entry.name === "disabled")?.value.value ??
        false,
      disabled,
    );
  }
  assert.equal(
    await evaluate(
      'document.querySelector("#compact-touch").dataset.nativeRef',
    ),
    "true",
  );
  await until('document.querySelector("#actions").value === "3"');

  await send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "reduce" }],
  });
  try {
    assert.equal(
      await evaluate(
        'getComputedStyle(document.querySelector("#compact-touch")).transitionDuration',
      ),
      "0s",
    );
    assert.equal(
      await evaluate(
        'getComputedStyle(document.querySelector("#inline-action")).transitionDuration',
      ),
      "0s",
    );
    for (const [id, foreground] of [
      ["compact-touch", "--color-table-action-text-success"],
      ["compact-small", "--color-primary"],
      ["compact-default", "--color-primary"],
      ["compact-disabled", "--color-table-action-text-subtle"],
    ]) {
      const point = await evaluate(`(() => {
        const bounds = document.getElementById("${id}").getBoundingClientRect();
        return { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 };
      })()`);
      await send("Input.dispatchMouseEvent", { type: "mouseMoved", ...point });
      const style = await evaluate(`(() => {
        const button = document.getElementById("${id}");
        const actual = getComputedStyle(button);
        const probe = document.createElement("span");
        probe.style.color = "var(${foreground})";
        probe.style.backgroundColor = "var(--color-surface-subtle)";
        document.body.append(probe);
        const expected = getComputedStyle(probe);
        const result = [button.matches(":hover"), actual.color, expected.color,
          actual.backgroundColor, button.disabled ? "rgba(0, 0, 0, 0)" : expected.backgroundColor];
        probe.remove();
        return result;
      })()`);
      assert.equal(style[0], true, id);
      assert.equal(style[1], style[2], id + " hover foreground");
      assert.equal(style[3], style[4], id + " hover background");
    }
    await click("#compact-default");
    await key("Tab", 9);
    assert.equal(
      await evaluate(`(() => {
      const e = document.getElementById("compact-touch");
      const probe = document.createElement("span");
      probe.style.color = "var(--color-table-action-text-success)";
      document.body.append(probe);
      const correct = e.matches(":focus-visible") && getComputedStyle(e).color === getComputedStyle(probe).color;
      probe.remove();
      return correct;
    })()`),
      true,
    );
  } finally {
    await send("Emulation.setEmulatedMedia", { features: [] });
  }
  assert.deepEqual(
    await evaluate(`(() => {
    const ids = ["compact-small", "compact-default", "compact-touch"];
    const row = document.getElementById(ids[0]).parentElement;
    const style = row.getAttribute("style");
    try {
      row.style.width = "80px";
      return ids.map((id) => {
        const r = document.getElementById(id).getBoundingClientRect();
        return [r.width, r.height];
      });
    } finally {
      row.setAttribute("style", style);
    }
  })()`),
    [
      [20, 20],
      [24, 24],
      [36, 36],
    ],
  );
  await snap("button-presentations");
  await writeFile(
    join(output, "button-metrics.json"),
    JSON.stringify(buttonMetrics, null, 2),
  );
  console.log("BUTTON_PRESENTATIONS", JSON.stringify(buttonMetrics));
  assert.deepEqual(errors, []);
  await writeFile(
    join(output, "manifest.json"),
    JSON.stringify(
      {
        timestamp: new Date().toISOString(),
        bundleHashes,
        baseline: baseline ?? null,
        records,
        result: "PASS",
        scope:
          "actual components and isolated Retail/Carrier screens; no authenticated full-stack claim",
      },
      null,
      2,
    ),
  );
  console.log(
    `M5 Chromium PASS: ${records.length} visual captures; focus/dismissal/unknown${acceptance ? "/navigation/ARIA/filter regressions" : ""}`,
  );
} finally {
  socket?.close();
  await terminateChildProcess(child);
  await cleanupBrowserProfile(profile);
  await new Promise((r) => server.close(r));
}
