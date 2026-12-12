import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { waitForBrowserDevTools } from "./browser-startup-diagnostics.mjs";
import {
  cleanupBrowserProfile,
  terminateChildProcess,
} from "./browser-teardown.mjs";
import { pickerPointer } from "./retail-column-picker-checks.mjs";

const bundle = resolve("artifacts/shipment-sharing-fixture");
const evidence = resolve("artifacts/shipment-sharing-browser");
const files = {
  "/": ["text/html; charset=utf-8", await readFile(join(bundle, "index.html"))],
  "/bundle.js": [
    "text/javascript; charset=utf-8",
    await readFile(join(bundle, "bundle.js")),
  ],
  "/inter.woff2": [
    "font/woff2",
    await readFile("apps/web/assets/fonts/InterVariable.woff2"),
  ],
};
const server = createServer((request, response) => {
  const path = new URL(request.url, "http://127.0.0.1").pathname;
  const file = Object.hasOwn(files, path) ? files[path] : undefined;
  if (!file) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { "content-type": file[0] }).end(file[1]);
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = `http://127.0.0.1:${server.address().port}`;
const profileDir = await mkdtemp(join(tmpdir(), "nexora-sharing-"));
const child = spawn(
  process.env.CHROME_BIN ?? "chromium",
  [
    "--headless=new",
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--no-first-run",
    "--window-size=1366,768",
    "--remote-debugging-port=0",
    `--user-data-dir=${profileDir}`,
    "about:blank",
  ],
  { stdio: "ignore" },
);
let socket;
try {
  const target = await waitForBrowserDevTools({ profileDir, child });
  socket = new globalThis.WebSocket(
    target.webSocketDebuggerUrl ?? target.wsUrl,
  );
  await new Promise((done, reject) => {
    socket.addEventListener("open", done, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  const pending = new Map();
  let sequence = 0;
  const exceptions = [];
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.method === "Runtime.exceptionThrown") {
      exceptions.push(
        message.params.exceptionDetails.exception?.description ??
          message.params.exceptionDetails.text,
      );
    }
    const complete = pending.get(message.id);
    if (complete) {
      pending.delete(message.id);
      complete(message);
    }
  });
  async function send(method, params = {}, sessionId) {
    const id = ++sequence;
    const { result, error } = await new Promise((done) => {
      pending.set(id, done);
      socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
    assert.equal(error, undefined, method);
    return result;
  }
  async function evaluate(expression) {
    const result = await send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (result.exceptionDetails)
      throw Error(result.exceptionDetails.exception?.description ?? expression);
    return result.result.value;
  }
  async function until(expression) {
    for (let tryNumber = 0; tryNumber < 70; ++tryNumber) {
      if (await evaluate(`Boolean(${expression})`)) return;
      await delay(100);
    }
    throw Error(
      `Not observed: ${expression}\n${(await evaluate("document.body.innerText")).slice(-4500)}`,
    );
  }
  const input = (label) => `input[aria-label=${JSON.stringify(label)}]`;
  const modal = "dialog[open]";
  const has = (text, selector = modal) =>
    `document.querySelector(${JSON.stringify(selector)})?.innerText.includes(${JSON.stringify(text)})`;
  const pointer = (selector) => pickerPointer(send, evaluate, selector);
  async function clickText(text, selector = modal) {
    const testSelector = "[data-sharing-check-click]";
    assert.equal(
      await evaluate(`(() => {
      document.querySelector(${JSON.stringify(testSelector)})?.removeAttribute("data-sharing-check-click");
      const node = [...(document.querySelector(${JSON.stringify(selector)})?.querySelectorAll("button") ?? [])]
        .find(button => button.innerText.trim() === ${JSON.stringify(text)} && !button.disabled && button.getClientRects().length);
      if (!node) return false;
      node.setAttribute("data-sharing-check-click", "");
      return true;
    })()`),
      true,
      text,
    );
    await pointer(testSelector);
  }
  async function enter(selector, value) {
    assert.equal(
      await evaluate(`(() => {
      const node = document.querySelector(${JSON.stringify(selector)});
      if (!node) return false;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(node, ${JSON.stringify(value)});
      node.dispatchEvent(new Event("input", { bubbles: true }));
      node.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    })()`),
      true,
      selector,
    );
  }
  async function screenshot(name) {
    await evaluate("document.fonts.ready.then(() => true)");
    await delay(180);
    const { data } = await send("Page.captureScreenshot", { format: "png" });
    await writeFile(join(evidence, `${name}.png`), Buffer.from(data, "base64"));
  }
  async function viewport(width, height) {
    await send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });
  }
  async function escape() {
    for (const type of ["keyDown", "keyUp"]) {
      await send("Input.dispatchKeyEvent", {
        type,
        key: "Escape",
        code: "Escape",
        windowsVirtualKeyCode: 27,
      });
    }
  }
  async function clickRow(index) {
    const id = await evaluate(`window.__sharingFixture.initialIds[${index}]`);
    const checkbox = `[data-package-id="${id}"] input[type=checkbox]`;
    await until(`Boolean(document.querySelector(${JSON.stringify(checkbox)}))`);
    await pointer(checkbox);
  }
  async function openJourney() {
    await send("Page.navigate", { url: `${origin}/?pageSize=10` });
    await until(
      "window.__sharingFixture && document.querySelector('[data-read-state=ready]')",
    );
    assert.equal(
      await evaluate(
        "document.querySelector('[data-retail-bulk-action=share]').disabled",
      ),
      true,
    );
    for (let index = 0; index < 8; ++index) await clickRow(index);
    await pointer('button[aria-label="Trang sau"]');
    await until(
      "new URL(location.href).searchParams.get('page') === '2' && document.querySelector('[data-read-state=ready]')",
    );
    await clickRow(8);
    await clickRow(9);
    await pointer('[data-retail-bulk-action="share"]');
    await until(has("Sẽ chia sẻ 6 kiện", "[data-sharing-summary]"));
    await until(has("Ban đầu 10 kiện", "[data-sharing-summary]"));
  }
  async function fit(width, height) {
    const measured = await evaluate(`(() => {
      const dialog = document.querySelector("dialog[open]");
      const d = dialog.getBoundingClientRect();
      const footer = dialog.querySelector("footer").getBoundingClientRect();
      const body = dialog.querySelector("[aria-busy]");
      return { x:d.x, right:d.right, bottom:d.bottom, footer:footer.bottom, viewport:innerWidth,
        overflow:body.scrollWidth - body.clientWidth };
    })()`);
    assert.ok(
      measured.x >= 0 && measured.right <= measured.viewport + 1,
      JSON.stringify(measured),
    );
    assert.ok(
      measured.bottom <= height && measured.footer <= height,
      JSON.stringify(measured),
    );
    assert.ok(measured.overflow <= 1, JSON.stringify({ width, ...measured }));
  }

  await mkdir(evidence, { recursive: true });
  await send("Runtime.enable");
  await send("Page.enable");
  await viewport(1366, 768);
  await openJourney();
  const controlPaint = await evaluate(`(() => {
    const dialog = document.querySelector("dialog[open]");
    const row = dialog.querySelector("[data-share-customer]");
    const input = row.querySelector("input[type=checkbox]");
    const style = getComputedStyle(input), mark = getComputedStyle(input, "::before");
    const sample = document.createElement("span");
    dialog.append(sample);
    const color = name => { sample.style.color = "var(" + name + ")"; return getComputedStyle(sample).color; };
    const data = {
      accent: style.accentColor, background: style.backgroundColor, glyph: mark.borderRightColor,
      glyphWidth: mark.borderRightWidth, expected: color("--color-accent"), white: color("--color-text-on-accent"),
    };
    sample.remove();
    return data;
  })()`);
  assert.equal(controlPaint.accent, controlPaint.expected);
  assert.equal(controlPaint.background, controlPaint.expected);
  assert.equal(controlPaint.glyph, controlPaint.white);
  assert.equal(controlPaint.glyphWidth, "2px");
  const desktopSearch = await evaluate(`(() => {
    const heading = document.querySelector('[data-sharing-groups] strong');
    const search = document.querySelector('input[aria-label="Tìm khách hàng, mã vận đơn, sản phẩm"]');
    const searchBox = search.getBoundingClientRect(), title = heading.getBoundingClientRect();
    return { width: searchBox.width, aligned: title.top >= searchBox.top && title.bottom <= searchBox.bottom };
  })()`);
  assert.ok(
    desktopSearch.aligned &&
      desktopSearch.width >= 280 &&
      desktopSearch.width <= 292,
    JSON.stringify(desktopSearch),
  );
  await screenshot("01-default");
  await clickText("Toàn bộ kiện");
  await until(has("Sẽ chia sẻ 63 kiện", "[data-sharing-summary]"));
  await until(has("57 kiện ngoài lựa chọn ban đầu"));
  await screenshot("02-all");
  await pointer('[aria-label="Mở chi tiết KH000125"]');
  await until(has("Gợi ý tạo mới"));
  await screenshot("03-expanded");
  await clickText("Vẫn dùng liên kết cũ", "[data-share-customer=KH000125]");
  await until(has("Dùng lại · Còn 12 ngày"));
  await screenshot("04-reuse");
  await clickText("Tạo liên kết mới", "[data-share-customer=KH000125]");
  await until(has("Tạo mới · Cũ còn 12 ngày"));
  await screenshot("05-create");
  await clickText("Xem danh sách 25 kiện hàng");
  await until(has("Hiển thị 1–10/25 kiện"));
  await screenshot("06-preview");
  await pointer(
    'nav[aria-label="Trang kiện hàng KH000125"] button[aria-label="Trang sau"]',
  );
  await until(has("Hiển thị 11–20/25 kiện"));
  await enter(input("Tìm mã vận đơn, tên sản phẩm"), "Ecovacs");
  await until(has("Hiển thị 1–1/1 kiện"));
  assert.equal(
    await evaluate("window.__sharingFixture.previewCalls.at(-1).page"),
    1,
  );
  await clickText("Kiện đã chọn");
  await clickText("Đã chọn", "[data-share-customer=KH000125]");
  await until(has("Sẽ chia sẻ 6 kiện", "[data-sharing-summary]"));
  await enter(input("Tìm mã vận đơn, tên sản phẩm"), "");
  await pointer('[aria-label="Bỏ kiện NXR8819201 khỏi bản nháp"]');
  await until(has("Sẽ chia sẻ 5 kiện", "[data-sharing-summary]"));
  await clickText("Toàn bộ", "[data-share-customer=KH000125]");
  await until(has("1 kiện đã bỏ sẽ được đưa lại"));
  await clickText("Xác nhận");
  await until(has("Sẽ chia sẻ 29 kiện", "[data-sharing-summary]"));
  await until(has("23 kiện ngoài lựa chọn ban đầu"));
  await screenshot("07-mixed");
  await clickText("Kiện đã chọn");
  await until(has("ghi đè cấu hình riêng"));
  await clickText("Xác nhận");
  await clickText("Hoàn tác");
  await until(has("Sẽ chia sẻ 6 kiện", "[data-sharing-summary]"));
  await enter(input("Tìm khách hàng, mã vận đơn, sản phẩm"), "nguyen thi lan");
  await until(
    "document.querySelectorAll('[data-share-customer]').length === 2",
  );
  await until(has("3 khách đã chọn nằm ngoài kết quả"));
  await pointer(input("Chọn khách hàng trong kết quả tìm kiếm"));
  await until(has("3/5 khách hàng", "[data-sharing-summary]"));
  await pointer(input("Chọn khách hàng trong kết quả tìm kiếm"));
  await enter(input("Tìm khách hàng, mã vận đơn, sản phẩm"), "");

  await clickText("Tùy chỉnh");
  await until(has("Thông tin hiển thị với khách hàng"));
  const settingPaint = await evaluate(`(() => {
    const fieldset = document.querySelector('dialog fieldset');
    const grid = fieldset.querySelector('legend + div');
    const options = [...document.querySelectorAll('[aria-label="Thời hạn hiệu lực"] button')];
    const sample = document.createElement("span");
    fieldset.append(sample);
    const color = name => { sample.style.color = "var(" + name + ")"; return getComputedStyle(sample).color; };
    const data = {
      columns: getComputedStyle(grid).gridTemplateColumns.split(" ").length,
      inactive: options.filter(button => button.getAttribute("aria-pressed")==="false").map(button => {
        const style = getComputedStyle(button);
        return [style.borderWidth, style.borderColor, style.backgroundColor];
      }),
      active: getComputedStyle(options[1]).backgroundColor,
      disabled: getComputedStyle(grid.querySelector("input:disabled")).backgroundColor,
      border: color("--control-border"), white: color("--color-surface"), navy: color("--color-primary"), muted: color("--gray-300"),
    };
    sample.remove();
    return data;
  })()`);
  assert.equal(settingPaint.columns, 3);
  assert.equal(settingPaint.active, settingPaint.navy);
  assert.equal(settingPaint.disabled, settingPaint.muted);
  assert.deepEqual(
    settingPaint.inactive,
    Array(3).fill(["1px", settingPaint.border, settingPaint.white]),
  );
  await screenshot("08-settings");
  await clickText("Tùy chỉnh", '[role=group][aria-label="Thời hạn hiệu lực"]');
  assert.equal(
    await evaluate(
      "document.querySelector('dialog footer button:last-child').disabled",
    ),
    true,
  );
  await enter(input("Ngày hết hạn tại Việt Nam"), "2027-01-11");
  await until(has("23:59"));
  await evaluate(
    `document.querySelector(${JSON.stringify(input("Ngày hết hạn tại Việt Nam"))}).scrollIntoView({block:"center"}); true`,
  );
  await screenshot("09-custom");
  await clickText("Xử lý ngay");
  await until(has("0/4"));
  await screenshot("10-unlinked");
  await pointer(input("Chọn tất cả kiện chưa liên kết"));
  await until(has("Đã chọn 4 kiện"));
  await screenshot("11-bulk");
  const picker = '[aria-label="Mở Chọn khách hàng áp dụng"]';
  await pointer(picker);
  await until("document.querySelector('[role=option] [data-customer-id]')");
  await pointer(
    '[role=option]:has([data-customer-id="00000000-0000-4000-8000-000000000125"])',
  );
  await clickText("Áp dụng");
  await until(has("4/4"));
  assert.equal(await evaluate("window.__sharingFixture.postCalls.length"), 0);
  await clickText("Quay lại chia sẻ");
  await until(has("Bỏ các lựa chọn gắn khách hàng chưa lưu"));
  await clickText("Hủy thay đổi");
  await clickText("Lưu và tiếp tục");
  await until(has("Sẽ chia sẻ 10 kiện", "[data-sharing-summary]"));
  await until(has("23:59"));
  assert.equal(await evaluate("window.__sharingFixture.postCalls.length"), 1);
  assert.equal(
    await evaluate("window.__sharingFixture.postCalls[0].shipments.length"),
    4,
  );

  await clickText("Tạo 5 liên kết");
  await until(has("3/5 liên kết sẵn sàng"));
  await screenshot("12-result");
  await evaluate(
    "Object.defineProperty(navigator.clipboard, 'writeText', { configurable:true, value:async()=>{throw Error('denied')} })",
  );
  const resultRows = "dialog main, dialog [aria-busy]";
  await clickText("Sao chép link", resultRows);
  await until(has("Không thể sao chép"));
  await until(has("Đã sao chép 0/3"));
  const manualCopy = 'textarea[aria-label="Nội dung để sao chép thủ công"]';
  await until(
    `document.querySelector(${JSON.stringify(manualCopy)})?.value.includes("000000000125")`,
  );
  await screenshot("13-result-manual-copy");
  await clickText("Đóng hướng dẫn");
  await evaluate(
    "Object.defineProperty(navigator.clipboard, 'writeText', { configurable:true, value:async value=>{ window.copiedFixtureValue = value; } })",
  );
  await clickText("Sao chép tin nhắn", resultRows);
  await until(has("Đã sao chép 1/3"));
  assert.ok(
    (await evaluate("window.copiedFixtureValue")).includes("000000000125"),
  );
  await clickText("Đã sao chép", '[role=group][aria-label="Lọc kết quả"]');
  await until(
    "document.querySelectorAll('dialog [id^=share-result-]').length === 1",
  );
  await clickText("Đến khách chưa sao chép tiếp theo");
  await until(
    "document.activeElement.id.startsWith('share-result-') && !document.activeElement.id.endsWith('000000000125')",
  );
  await until(
    "document.querySelector('[role=group][aria-label=\"Lọc kết quả\"] button[aria-pressed=true]').textContent === 'Chưa sao chép'",
  );
  await screenshot("14-result-next-uncopied");
  await clickText("Thử lại 1 liên kết thất bại");
  await until(has("4/5 liên kết sẵn sàng"));
  assert.deepEqual(
    await evaluate("window.__sharingFixture.issueCalls.map(ids=>ids.length)"),
    [5, 1],
  );
  await clickText("Chưa rõ");
  await until(has("Chưa xác định kết quả"));
  assert.equal(
    await evaluate(
      "document.querySelector('dialog button[aria-pressed=true]').textContent",
    ),
    "Chưa rõ",
  );
  await escape();
  await until("!document.querySelector('dialog[open]')");
  await until("document.activeElement.dataset.retailBulkAction === 'share'");
  assert.equal(
    await evaluate(
      "document.querySelector('[data-retail-selected-count]').dataset.retailSelectedCount",
    ),
    "10",
  );

  await openJourney();
  for (const [width, height] of [
    [1366, 520],
    [768, 1024],
    [390, 844],
    [320, 720],
  ]) {
    await viewport(width, height);
    await fit(width, height);
    await screenshot(`viewport-${width}x${height}`);
  }
  await send("Emulation.setEmulatedMedia", {
    features: [{ name: "forced-colors", value: "active" }],
  });
  await fit(320, 720);
  assert.equal(
    await evaluate(
      "getComputedStyle(document.querySelector('dialog input[type=checkbox]')).appearance",
    ),
    "auto",
  );
  await send("Emulation.setEmulatedMedia", { features: [] });
  async function openCustomerFixture() {
    const previous = await evaluate("performance.timeOrigin");
    await send("Page.navigate", { url: origin + "/?fixtureEntry=customers" });
    await until(
      `performance.timeOrigin !== ${previous} && document.querySelector("[data-share-fixture-launch]")`,
    );
    await pointer("[data-share-fixture-launch]");
    await until(has("Sẽ chia sẻ 47 kiện", "[data-sharing-summary]"));
  }

  await viewport(1366, 768);
  await openCustomerFixture();
  assert.equal(
    await evaluate(
      "Boolean(document.querySelector('dialog [aria-label^=Phạm]'))",
    ),
    false,
  );
  await screenshot("customer-01-default-zero");
  await clickText("Tùy chỉnh");
  await until(has("Hiệu lực 30 ngày"));
  await evaluate(
    "document.querySelector('[aria-label=\"Cấu hình chia sẻ\"]').scrollIntoView({block:'end'});true",
  );
  await screenshot("customer-02-settings");
  await clickText("Tùy chỉnh", '[role=group][aria-label="Thời hạn hiệu lực"]');
  await enter(input("Ngày hết hạn tại Việt Nam"), "2027-01-11");
  await until(has("11/01/2027 · 23:59"));
  await screenshot("customer-03-custom");
  await pointer('[aria-label="Mở chi tiết KH000125"]');
  await until(has("Gợi ý tạo mới"));
  await screenshot("customer-04-expanded");
  await clickText("Vẫn dùng liên kết cũ", "[data-share-customer=KH000125]");
  await clickText(
    "Xem danh sách 12 kiện hàng",
    "[data-share-customer=KH000125]",
  );
  await until(has("Hiển thị 1–10/12 kiện"));
  await evaluate(
    "document.querySelector('[aria-label=\"Tìm mã vận đơn, tên sản phẩm\"]').scrollIntoView({block:'center'});true",
  );
  await screenshot("customer-05-preview");
  await clickText("Chuẩn bị 10 liên kết");
  await until(has("8/10 liên kết sẵn sàng"));
  await screenshot("customer-06-result");
  await escape();
  await until("!document.querySelector('dialog[open]')");
  await until("document.activeElement.matches('[data-share-fixture-launch]')");
  await pointer("[data-share-fixture-launch]");
  await until(has("Hiệu lực 30 ngày"));
  for (const [width, height] of [
    [1366, 520],
    [390, 844],
    [320, 720],
  ]) {
    await viewport(width, height);
    await fit(width, height);
    await screenshot(`customer-viewport-${width}x${height}`);
  }
  await send("Emulation.clearDeviceMetricsOverride");
  const { targetId } = await send("Target.createTarget", {
    url: "chrome://settings/appearance",
    background: true,
  });
  const { sessionId } = await send("Target.attachToTarget", {
    targetId,
    flatten: true,
  });
  for (let i = 0; i < 40; ++i) {
    const setting = await send(
      "Runtime.evaluate",
      {
        expression:
          "typeof globalThis.chrome?.settingsPrivate?.setDefaultZoom === 'function'",
        returnByValue: true,
      },
      sessionId,
    );
    if (setting.result.value) break;
    await delay(100);
  }
  const initialPixelRatio = await evaluate("devicePixelRatio");
  async function setNativeZoom(zoom) {
    const written = await send(
      "Runtime.evaluate",
      {
        expression: `new Promise(done => chrome.settingsPrivate.setDefaultZoom(${zoom}, () => done(true)))`,
        awaitPromise: true,
        returnByValue: true,
      },
      sessionId,
    );
    assert.equal(written.result.value, true, "Chromium set native zoom");
    await until(
      `Math.abs(devicePixelRatio / ${initialPixelRatio} - ${zoom}) < 0.05`,
    );
  }
  for (const entry of ["customers", "shipments"]) {
    if (entry === "shipments") {
      await setNativeZoom(1);
      await viewport(1366, 768);
      const previous = await evaluate("performance.timeOrigin");
      await send("Page.navigate", { url: origin + "/?pageSize=10" });
      await until(
        `performance.timeOrigin !== ${previous} && document.querySelector('[data-read-state=ready]')`,
      );
      await pointer('thead [data-column="selection"] input');
      await until(
        "!document.querySelector('[data-retail-bulk-action=share]').disabled",
      );
      await pointer("[data-retail-bulk-action=share]");
      await until("document.querySelector('[data-sharing-summary]')");
      await send("Emulation.clearDeviceMetricsOverride");
    }
    for (const zoom of [2, 4]) {
      await setNativeZoom(zoom);
      const [width, height] = await evaluate("[innerWidth, innerHeight]");
      await fit(width, height);
      await screenshot(
        `${entry === "customers" ? "customer-" : ""}zoom-${zoom * 100}`,
      );
      console.log(
        `${entry} native Chromium ${zoom * 100}% zoom: ${width} × ${height} CSS px, dialog fit PASS`,
      );
    }
  }
  await send("Target.closeTarget", { targetId });
  assert.deepEqual(exceptions, []);
  console.log(
    "Shipment sharing Chromium PASS: both entries, 6/63/29 and 10/47 with zero, computed controls, preview, settings, clipboard, focus and zoom",
  );
} finally {
  socket?.close();
  await terminateChildProcess(child);
  await cleanupBrowserProfile(profileDir);
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
}
