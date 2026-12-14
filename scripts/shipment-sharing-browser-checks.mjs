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
  async function key(key, code, windowsVirtualKeyCode, modifiers) {
    for (const type of ["keyDown", "keyUp"]) {
      const text = { Enter: "\r", Space: " " }[code];
      await send("Input.dispatchKeyEvent", {
        type,
        key,
        code,
        windowsVirtualKeyCode,
        modifiers,
        ...(text && type === "keyDown" ? { text, unmodifiedText: text } : {}),
      });
    }
  }
  const escape = () => key("Escape", "Escape", 27);
  const discard = "[role=alertdialog]";
  const scrollBody = "dialog [aria-busy]";
  async function clickPoint({ x, y }) {
    for (const type of ["mousePressed", "mouseReleased"])
      await send("Input.dispatchMouseEvent", {
        type,
        x,
        y,
        button: "left",
        clickCount: 1,
      });
  }
  async function backdrop() {
    await clickPoint(
      await evaluate(`(() => {
        const box = document.querySelector("dialog[open]").getBoundingClientRect();
        return {x: Math.floor(box.left / 2), y: Math.floor(box.top + box.height / 2)};
      })()`),
    );
  }
  async function assignBulk() {
    const picker = '[aria-label="Mở Chọn khách hàng áp dụng"]';
    await pointer(picker);
    await until("document.querySelector('[role=option] [data-customer-id]')");
    await pointer(
      '[role=option]:has([data-customer-id="00000000-0000-4000-8000-000000000125"])',
    );
    await clickText("Áp dụng");
    await until(has("4/4"));
  }
  async function confirmationFits() {
    const panel = await evaluate(`(() => {
      const node = document.querySelector("[role=alertdialog]");
      const rect = node.getBoundingClientRect();
      const outer = node.closest("dialog").getBoundingClientRect();
      const title = document.getElementById(node.getAttribute("aria-labelledby"));
      const description = document.getElementById(node.getAttribute("aria-describedby"));
      const viewport = rect.x >= 0 && rect.y >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight;
      const inDialog = rect.y >= outer.y && rect.bottom <= outer.bottom && rect.x >= outer.x && rect.right <= outer.right;
      return {viewport,inDialog,wrap:node.scrollWidth <= node.clientWidth, nativeDialogs:document.querySelectorAll("dialog[open]").length,
        noNestedScroll:node.scrollHeight <= node.clientHeight + 1,
        safeButtons:[...node.querySelectorAll("button")].every(button => button.getBoundingClientRect().bottom <= rect.bottom),
        geometry: {width:innerWidth, height:innerHeight, panel:rect.toJSON(), overlay:outer.toJSON()},
        title:title?.textContent.trim(), description:description?.textContent.trim()};
    })()`);
    const { geometry, ...checks } = panel;
    assert.deepEqual(
      checks,
      {
        viewport: true,
        inDialog: true,
        wrap: true,
        nativeDialogs: 1,
        noNestedScroll: true,
        safeButtons: true,
        title: "Hủy thay đổi chưa lưu?",
        description:
          "Bạn đã chọn khách hàng cho 4 kiện hàng nhưng chưa lưu. Những lựa chọn này sẽ bị mất.",
      },
      JSON.stringify(geometry),
    );
  }
  async function verifyConfigurationDismissal(trigger, retail) {
    await viewport(1366, 520);
    const requests = await evaluate(
      "[window.__sharingFixture.postCalls.length, window.__sharingFixture.issueCalls.length]",
    );
    const cases = [
      ["initial", "x", 0],
      ["expiry", "cancel", 1],
      ["visibility", "x", 0.5],
      ["inclusion", "escape", 0],
      [retail ? "scope" : "expiry", "backdrop", 0.5],
    ];
    for (const [change, method, fraction] of cases) {
      await pointer(trigger);
      await until("document.querySelector('[data-sharing-summary]')");
      if (change === "expiry" || change === "visibility")
        await clickText("Tùy chỉnh");
      if (change === "expiry") await clickText("7 ngày");
      if (change === "visibility") {
        const product = "dialog fieldset input[data-check-visibility]";
        await until(`(() => {
          const label = [...document.querySelectorAll("dialog fieldset label")]
            .find(node => node.textContent.trim() === "Tên sản phẩm");
          const checkbox = label?.querySelector("input");
          checkbox?.setAttribute("data-check-visibility", "");
          return checkbox?.checked;
        })()`);
        await pointer(product);
        await until(
          `document.querySelector(${JSON.stringify(product)})?.checked === false`,
        );
      }
      if (change === "scope")
        await clickText("Toàn bộ kiện", '[aria-label="Phạm vi chung"]');
      if (change === "inclusion")
        await pointer("dialog [data-share-customer] input[type=checkbox]");
      const [offset, max] = await evaluate(`(() => {
        const body = document.querySelector(${JSON.stringify(scrollBody)});
        const max = body.scrollHeight - body.clientHeight;
        body.scrollTop = max * ${fraction};
        return [body.scrollTop, max];
      })()`);
      if (fraction > 0)
        assert.ok(max > 0 && Math.abs(offset - max * fraction) <= 1);
      if (method === "x") await pointer('button[aria-label="Đóng chia sẻ"]');
      if (method === "cancel") await clickText("Hủy", "dialog footer");
      if (method === "escape") await escape();
      if (method === "backdrop") await backdrop();
      await until("!document.querySelector('dialog[open]')");
      await until(`document.activeElement.matches(${JSON.stringify(trigger)})`);
      if (retail)
        assert.equal(
          await evaluate(
            "document.querySelector('[data-retail-selected-count]').dataset.retailSelectedCount",
          ),
          "10",
        );
    }
    assert.deepEqual(
      await evaluate(
        "[window.__sharingFixture.postCalls.length, window.__sharingFixture.issueCalls.length]",
      ),
      requests,
    );
    await viewport(1366, 768);
  }
  async function clickRow(index) {
    const id = await evaluate(`window.__sharingFixture.initialIds[${index}]`);
    const checkbox = `[data-package-id="${id}"] input[type=checkbox]`;
    await until(`Boolean(document.querySelector(${JSON.stringify(checkbox)}))`);
    await pointer(checkbox);
  }
  async function openJourney(hash = "") {
    const previous = await evaluate("performance.timeOrigin");
    await send("Page.navigate", { url: `${origin}/?pageSize=10${hash}` });
    await until(
      `performance.timeOrigin !== ${previous} && window.__sharingFixture && document.querySelector('[data-read-state=ready]')`,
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
  const firstGroup = "[data-share-customer=KH000125]";
  await pointer(firstGroup + " strong[title]");
  assert.equal(
    await evaluate(
      `document.querySelector("${firstGroup} button[aria-controls][aria-expanded]")?.getAttribute("aria-expanded")`,
    ),
    "true",
    "Clicking the Customer name expands the compact row",
  );
  await pointer(firstGroup + " code");
  assert.equal(
    await evaluate(
      `document.querySelector("${firstGroup} button[aria-controls][aria-expanded]")?.getAttribute("aria-expanded")`,
    ),
    "false",
    "Clicking the Customer code collapses the same row",
  );
  async function checkCompactRow(code, retail) {
    const group = `[data-share-customer=${code}]`;
    const row = group + " [data-sharing-customer-row]";
    const trigger = row + " button[aria-expanded]";
    const checked = row + " input[type=checkbox]";
    const expanded = `document.querySelector(${JSON.stringify(trigger)}).getAttribute("aria-expanded")`;
    const count = row + ` > :nth-child(${retail ? 4 : 3})`;
    const mode = retail ? "retail" : "customer";
    await pickerPointer(send, evaluate, row + " strong[title]", "hover");
    await until(
      `document.querySelector(${JSON.stringify(row)}).matches(":hover")`,
    );
    await screenshot(`${mode}-hover`);
    await pointer(checked);
    await until(has("Không chia sẻ", row));
    await screenshot(`${mode}-excluded`);
    await pointer(row + " label");
    await until(`document.querySelector(${JSON.stringify(checked)}).checked`);
    for (const [selector, open] of [
      [row + " strong[title]", true],
      [row + " code", false],
      [count + " strong", true],
      [count + " small", false],
      [count + " + span", true],
      [trigger + " svg", false],
    ]) {
      await pointer(selector);
      await until(`${expanded} === '${open}'`);
    }
    const blank = await evaluate(`(() => {
      const node = document.querySelector(${JSON.stringify(row)});
      const box = node.getBoundingClientRect();
      const x = box.left + 2, y = box.top + box.height / 2;
      return {x,y,hit:document.elementFromPoint(x,y)===node};
    })()`);
    assert.equal(blank.hit, true);
    await clickPoint(blank);
    await until(`${expanded} === 'true'`);
    await pointer(checked);
    await until(has("Không chia sẻ", row));
    assert.equal(await evaluate(expanded), "true");
    if (retail) {
      const unavailable = row + ' [role="group"] button:last-child';
      assert.equal(
        await evaluate(
          `document.querySelector(${JSON.stringify(unavailable)}).disabled`,
        ),
        true,
      );
      await pointer(unavailable);
      assert.equal(await evaluate(expanded), "true");
    }
    await pointer(row + " label");
    await until(`document.querySelector(${JSON.stringify(checked)}).checked`);
    assert.equal(await evaluate(expanded), "true");
    await evaluate(
      `document.querySelector(${JSON.stringify(trigger)}).focus();true`,
    );
    await until(`document.activeElement.matches(${JSON.stringify(trigger)})`);
    await key("Enter", "Enter", 13);
    await until(`${expanded} === 'false'`);
    await key(" ", "Space", 32);
    await until(`${expanded} === 'true'`);
    await clickText("Thu gọn", group);
    await until(`${expanded} === 'false'`);
  }
  async function recordGroupGeometry(entry) {
    const metrics = await evaluate(`(() => {
      const root = document.querySelector('[data-sharing-groups]');
      const header = root.querySelector('[data-sharing-customer-row]').parentElement.parentElement.firstElementChild;
      const row = root.querySelector('[data-sharing-customer-row]');
      const rect = node => {const r=node.getBoundingClientRect();return {left:r.left,width:r.width,height:r.height,top:r.top,bottom:r.bottom};};
      const [dialog, footer, title] = ['dialog[open]','dialog footer','dialog header'].map(s=>rect(document.querySelector(s)));
      const search = rect(root.querySelector('input:not([type=checkbox])'));
      const heading = root.querySelector('strong');
      const style = node => {const s=getComputedStyle(node); return {font:s.fontSize, weight:s.fontWeight, lineHeight:s.lineHeight, color:s.color, background:s.backgroundColor, padding:s.padding, gap:s.gap, border:s.borderTopColor};};
      return {dialog,footer,title,search,header:[...header.children].map(rect),row:[...row.children].map(rect),
        tracks:getComputedStyle(row).gridTemplateColumns, headerTracks:getComputedStyle(header).gridTemplateColumns,
        style:style(row), heading:style(heading), name:style(row.querySelector('strong')), code:style(row.querySelector('code')),
        rowBox:rect(row), selection:style(row.querySelector('input')), hover:row.matches(':hover')};
    })()`);
    assert.equal(metrics.headerTracks, metrics.tracks);
    for (const [index, cell] of metrics.header.entries())
      assert.ok(Math.abs(cell.left - metrics.row[index].left) <= 1);
    assert.equal(metrics.search.width, 288);
    assert.ok(metrics.dialog.height <= 768 * 0.92 + 1);
    await writeFile(
      join(evidence, `${entry}-row-geometry.json`),
      JSON.stringify(metrics, null, 2),
    );
  }
  await checkCompactRow("KH000125", true);
  await recordGroupGeometry("retail");
  await pointer(firstGroup + " strong[title]");
  await pointer("[data-share-customer=KH000137] strong[title]");
  await until(has("Thu gọn tất cả (2)"));
  await evaluate(
    `document.querySelector(${JSON.stringify(scrollBody)}).scrollTop=0;true`,
  );
  await screenshot("retail-multiple-expanded");
  await clickText("Thu gọn tất cả (2)");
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
  await until(has("Tạo mới · 30 ngày", firstGroup));
  await until(has("Liên kết cũ còn 12 ngày", firstGroup));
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
  await until(has("trên tổng 25 kiện sẽ chia sẻ"));
  await screenshot("retail-preview-filtered");
  assert.equal(
    await evaluate("window.__sharingFixture.previewCalls.at(-1).page"),
    1,
  );
  await clickText("Kiện đã chọn");
  await clickText("Đã chọn", "[data-share-customer=KH000125]");
  await until(has("Sẽ chia sẻ 6 kiện", "[data-sharing-summary]"));
  await enter(input("Tìm mã vận đơn, tên sản phẩm"), "");
  await until(
    `!document.querySelector(${JSON.stringify(input("Tìm mã vận đơn, tên sản phẩm"))})`,
  );
  await pointer('[aria-label="Bỏ kiện NXR8819201 khỏi bản nháp"]');
  await until(has("Sẽ chia sẻ 5 kiện", "[data-sharing-summary]"));
  await until(has("Đã loại 1 kiện", firstGroup));
  await pointer('[aria-label="Bỏ kiện HGB9920192 khỏi bản nháp"]');
  await until(has("0 kiện cố định", firstGroup));
  await until(has("Không còn kiện nào trong phạm vi cố định.", firstGroup));
  assert.equal(
    await evaluate(
      "document.querySelector('dialog footer button:last-child').disabled",
    ),
    true,
  );
  await screenshot("retail-empty-fixed");
  await clickText("Hoàn tác");
  await until(has("Sẽ chia sẻ 5 kiện", "[data-sharing-summary]"));
  await pointer(firstGroup + " strong[title]");
  await until(
    `document.querySelector("${firstGroup} [aria-expanded]").getAttribute("aria-expanded")==="false"`,
  );
  await clickText("Toàn bộ", "[data-share-customer=KH000125]");
  await until(has("1 kiện đã bỏ sẽ được đưa lại"));
  const rowPrompt = firstGroup + " [data-sharing-scope-confirmation=row]";
  await until(
    `document.querySelector(${JSON.stringify(rowPrompt)})?.previousElementSibling.matches("[data-sharing-customer-row]")`,
  );
  assert.equal(
    await evaluate(
      "document.querySelectorAll('[data-sharing-scope-confirmation]').length",
    ),
    1,
  );
  await screenshot("retail-row-scope-confirmation");
  await enter(input("Tìm khách hàng, mã vận đơn, sản phẩm"), "Không khớp 0101");
  await until(`!document.querySelector("[data-sharing-scope-confirmation]")`);
  await until(has("Không tìm thấy khách hàng"));
  await enter(input("Tìm khách hàng, mã vận đơn, sản phẩm"), "");
  await until(has("Đã loại 1 kiện", firstGroup));
  await pointer(firstGroup + " strong[title]");
  await clickText("Toàn bộ", firstGroup);
  await until(`document.querySelector(${JSON.stringify(rowPrompt)})`);
  await clickText("Xác nhận");
  await until(has("Sẽ chia sẻ 29 kiện", "[data-sharing-summary]"));
  await until(has("23 kiện ngoài lựa chọn ban đầu"));
  await screenshot("07-mixed");
  await clickText("Kiện đã chọn");
  await until(has("ghi đè cấu hình riêng"));
  await until(
    `document.querySelector('[data-sharing-scope-confirmation=global]')?.previousElementSibling.querySelector('[aria-label="Phạm vi chung"]')`,
  );
  await clickText("Xác nhận");
  await clickText("Khôi phục 1 kiện đã loại", firstGroup);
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
  await clickText("Hủy", "dialog footer");
  await until("!document.querySelector('dialog[open]')");
  await until("document.activeElement.dataset.retailBulkAction === 'share'");
  assert.equal(await evaluate("window.__sharingFixture.postCalls.length"), 0);
  assert.equal(
    await evaluate(
      "document.querySelector('[data-retail-selected-count]').dataset.retailSelectedCount",
    ),
    "10",
  );
  await pointer('[data-retail-bulk-action="share"]');
  await until(has("Sẽ chia sẻ 6 kiện", "[data-sharing-summary]"));
  await clickText("Tùy chỉnh");
  await clickText("Tùy chỉnh", '[role=group][aria-label="Thời hạn hiệu lực"]');
  await enter(input("Ngày hết hạn tại Việt Nam"), "2027-01-11");
  await clickText("Xử lý ngay");
  await until(has("0/4"));
  await screenshot("10-unlinked");
  await pointer(input("Chọn tất cả kiện chưa liên kết"));
  await until(has("Đã chọn 4 kiện"));
  await screenshot("11-bulk");
  await clickText("Quay lại chia sẻ");
  await until(has("23:59"));
  for (const close of [
    () => pointer('button[aria-label="Đóng chia sẻ"]'),
    escape,
    backdrop,
  ]) {
    await clickText("Xử lý ngay");
    await until(has("0/4"));
    await close();
    await until("!document.querySelector('dialog[open]')");
    await until("document.activeElement.dataset.retailBulkAction === 'share'");
    await pointer('[data-retail-bulk-action="share"]');
    await until(has("Sẽ chia sẻ 6 kiện", "[data-sharing-summary]"));
  }
  await clickText("Tùy chỉnh");
  await clickText("Tùy chỉnh", '[role=group][aria-label="Thời hạn hiệu lực"]');
  await enter(input("Ngày hết hạn tại Việt Nam"), "2027-01-11");
  await clickText("Xử lý ngay");
  await pointer(input("Chọn tất cả kiện chưa liên kết"));
  await assignBulk();
  assert.equal(await evaluate("window.__sharingFixture.postCalls.length"), 0);
  await clickText("Quay lại chia sẻ");
  await until(has("Hủy thay đổi chưa lưu?", discard));
  await confirmationFits();
  await clickText("Tiếp tục chỉnh sửa", discard);
  await until(
    "document.activeElement.textContent.trim() === 'Quay lại chia sẻ'",
  );
  await viewport(1366, 430);
  const assignmentLayout = `(() => {
    const body = document.querySelector(${JSON.stringify(scrollBody)});
    const dialog = body.closest("dialog");
    return { scroll:body.scrollTop, maximum:body.scrollHeight - body.clientHeight,
      header:dialog.querySelector("header").getBoundingClientRect().toJSON(),
      footer:dialog.querySelector("footer").getBoundingClientRect().toJSON() };
  })()`;
  await evaluate(
    `document.querySelector(${JSON.stringify(scrollBody)}).scrollTop = 99999; true`,
  );
  const atBottom = await evaluate(assignmentLayout);
  assert.ok(atBottom.scroll > 0 && atBottom.scroll === atBottom.maximum);
  await clickText("Quay lại", "dialog footer");
  await until(has("Hủy thay đổi chưa lưu?", discard));
  await confirmationFits();
  assert.deepEqual(await evaluate(assignmentLayout), atBottom);
  const focusedLabel = "document.activeElement.textContent.trim()";
  await until(`${focusedLabel} === 'Tiếp tục chỉnh sửa'`);
  assert.equal(
    await evaluate(
      "getComputedStyle(document.querySelector('dialog [data-toast-viewport=modal]')).visibility",
    ),
    "hidden",
  );
  for (const [modifiers, expected] of [
    [8, "Hủy thay đổi"],
    [0, "Tiếp tục chỉnh sửa"],
    [0, "Hủy thay đổi"],
    [0, "Tiếp tục chỉnh sửa"],
  ]) {
    await key("Tab", "Tab", 9, modifiers);
    await until(`${focusedLabel} === ${JSON.stringify(expected)}`);
  }
  const headerClose = await evaluate(`(() => {
    const button = document.querySelector('button[aria-label="Đóng chia sẻ"]');
    const box = button.getBoundingClientRect();
    const x = box.left + box.width / 2, y = box.top + box.height / 2;
    return {x,y,clickThrough:button.contains(document.elementFromPoint(x,y)),inert:!!button.closest("[inert]")};
  })()`);
  assert.equal(headerClose.clickThrough, false);
  assert.equal(headerClose.inert, true);
  await clickPoint(headerClose);
  await backdrop();
  await confirmationFits();
  await screenshot("15-assignment-confirmation-scroll-end");
  await escape();
  await until(
    `!document.querySelector(${JSON.stringify(discard)}) && document.querySelector('dialog[open]')`,
  );
  await until(`${focusedLabel} === 'Quay lại'`);
  assert.deepEqual(await evaluate(assignmentLayout), atBottom);
  assert.equal(
    await evaluate(
      "getComputedStyle(document.querySelector('dialog [data-toast-viewport=modal]')).visibility",
    ),
    "visible",
  );
  await until(has("4/4"));

  for (const openConfirmation of [
    () => pointer('button[aria-label="Đóng chia sẻ"]'),
    escape,
    backdrop,
  ]) {
    await openConfirmation();
    await until(has("Hủy thay đổi chưa lưu?", discard));
    await confirmationFits();
    await clickText("Tiếp tục chỉnh sửa", discard);
    await until(
      `!document.querySelector(${JSON.stringify(discard)}) && document.querySelector('dialog[open]')`,
    );
    await until(has("4/4"));
  }
  await viewport(390, 640);
  await clickText("Quay lại", "dialog footer");
  await confirmationFits();
  await screenshot("16-assignment-confirmation-mobile");
  await clickText("Hủy thay đổi", discard);
  await until(has("23:59"));
  await clickText("Xử lý ngay");
  await until(has("0/4"));
  assert.equal(await evaluate("window.__sharingFixture.postCalls.length"), 0);
  await viewport(1366, 768);
  await pointer(input("Chọn tất cả kiện chưa liên kết"));
  await assignBulk();
  await pointer('button[aria-label="Đóng chia sẻ"]');
  await clickText("Hủy thay đổi", discard);
  await until("!document.querySelector('dialog[open]')");
  await until("document.activeElement.dataset.retailBulkAction === 'share'");
  assert.equal(await evaluate("window.__sharingFixture.postCalls.length"), 0);
  await pointer('[data-retail-bulk-action="share"]');
  await until(has("Sẽ chia sẻ 6 kiện", "[data-sharing-summary]"));
  await clickText("Tùy chỉnh");
  await clickText("Tùy chỉnh", '[role=group][aria-label="Thời hạn hiệu lực"]');
  await enter(input("Ngày hết hạn tại Việt Nam"), "2027-01-11");
  await clickText("Xử lý ngay");
  await pointer(input("Chọn tất cả kiện chưa liên kết"));
  await assignBulk();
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
  await escape();
  await verifyConfigurationDismissal('[data-retail-bulk-action="share"]', true);
  await pointer('[data-retail-bulk-action="share"]');
  await until(has("Sẽ chia sẻ 6 kiện", "[data-sharing-summary]"));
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
    await until(has("Sẽ chia sẻ: 47 kiện", "[data-sharing-summary]"));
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
  await until(
    has("Toàn bộ kiện hiện có và kiện mới phát sinh", "[data-sharing-summary]"),
  );
  assert.equal(
    await evaluate(
      "document.querySelector('[data-sharing-summary]').textContent.includes('Ban đầu')",
    ),
    false,
  );
  await recordGroupGeometry("customer");
  await checkCompactRow("KH000125", false);
  for (const code of ["KH000125", "KH000138"])
    await pointer(`[data-share-customer=${code}] strong[title]`);
  await until(has("Thu gọn tất cả (2)"));
  await evaluate(
    `document.querySelector(${JSON.stringify(scrollBody)}).scrollTop=0;true`,
  );
  await screenshot("customer-multiple-expanded");
  await clickText("Thu gọn tất cả (2)");
  const zeroGroup = "[data-share-customer=KH000506]";
  await pointer(zeroGroup + " strong[title]");
  await until(has("Khách hàng chưa có kiện hàng", zeroGroup));
  assert.equal(
    await evaluate(
      `[...document.querySelectorAll("${zeroGroup} button[aria-controls]")].some(button=>button.innerText.startsWith("Xem danh sách"))`,
    ),
    false,
  );
  assert.equal(
    await evaluate("window.__sharingFixture.previewCalls.length"),
    0,
  );
  await screenshot("customer-expanded-zero");
  await clickText("Thu gọn tất cả (1)");
  for (const code of ["KH000125", "KH000137"])
    await pointer(`[data-share-customer=${code}] strong[title]`);
  await until(has("Thu gọn tất cả (2)"));
  await pointer("[data-share-customer=KH000125] strong[title]");
  await until(
    "document.querySelector('[data-share-customer=KH000137] button[aria-controls][aria-expanded=true]')",
  );
  await clickText("Thu gọn tất cả (1)");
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
  await enter(input("Tìm mã vận đơn, tên sản phẩm"), "Ecovacs");
  await until(has("Hiển thị 1–2/2 kiện", "[data-share-customer=KH000125]"));
  await until(
    has("trên tổng 12 kiện sẽ chia sẻ", "[data-share-customer=KH000125]"),
  );
  await screenshot("customer-preview-filtered");
  await pointer(
    '[data-share-customer=KH000125] button[aria-label="Xóa tìm kiếm"]',
  );
  await until(has("Hiển thị 1–10/12 kiện", "[data-share-customer=KH000125]"));
  await clickText("Chuẩn bị 10 liên kết");
  await until(has("8/10 liên kết sẵn sàng"));
  await screenshot("customer-06-result");
  await escape();
  await until("!document.querySelector('dialog[open]')");
  await until("document.activeElement.matches('[data-share-fixture-launch]')");
  await verifyConfigurationDismissal("[data-share-fixture-launch]", false);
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
  await setNativeZoom(1);
  await viewport(1366, 768);
  await openJourney();
  await clickText("Xử lý ngay");
  await pointer(input("Chọn tất cả kiện chưa liên kết"));
  await assignBulk();
  await clickText("Quay lại", "dialog footer");
  await send("Emulation.clearDeviceMetricsOverride");
  for (const zoom of [2, 4]) {
    await setNativeZoom(zoom);
    await confirmationFits();
    await screenshot(`assignment-confirmation-zoom-${zoom * 100}`);
  }
  await setNativeZoom(1);
  await send("Target.closeTarget", { targetId });
  await viewport(1366, 768);
  async function customerThresholdFixture(params, count) {
    const previous = await evaluate("performance.timeOrigin");
    await send("Page.navigate", {
      url: origin + "/?fixtureEntry=customers&" + params,
    });
    await until(
      `performance.timeOrigin !== ${previous} && document.querySelector("[data-share-fixture-launch]")`,
    );
    await pointer("[data-share-fixture-launch]");
    await until(
      has(`Đã chọn: ${count}/${count} khách hàng`, "[data-sharing-summary]"),
    );
  }
  const groupSearch = input("Tìm khách hàng, mã vận đơn, sản phẩm");
  for (const count of [1, 3, 4]) {
    await customerThresholdFixture("fixtureCustomerCount=" + count, count);
    assert.equal(
      await evaluate(
        `Boolean(document.querySelector(${JSON.stringify(groupSearch)}))`,
      ),
      count > 3,
    );
    await screenshot(`customer-group-search-${count}`);
  }
  await enter(groupSearch, "Không khớp 0101");
  await until(has("Không tìm thấy khách hàng"));
  await until(`document.querySelector(${JSON.stringify(groupSearch)})`);
  await pointer('dialog button[aria-label="Xóa tìm kiếm"]');
  await until(has("Đã chọn: 4/4 khách hàng", "[data-sharing-summary]"));
  await customerThresholdFixture(
    "fixturePreview=thresholds&fixtureCustomerCount=5",
    5,
  );
  for (const [code, count] of [
    ["KH000125", 0],
    ["KH000138", 1],
    ["KH000127", 5],
    ["KH000137", 6],
    ["KH000126", null],
  ]) {
    const group = `[data-share-customer=${code}]`;
    const previewSearch = `${group} ${input("Tìm mã vận đơn, tên sản phẩm")}`;
    await pointer(group + " strong[title]");
    if (count === 0) {
      await until(has("Khách hàng chưa có kiện hàng", group));
      assert.equal(
        await evaluate("window.__sharingFixture.previewCalls.length"),
        0,
      );
    } else {
      await clickText(
        count === null
          ? "Xem danh sách kiện hàng"
          : `Xem danh sách ${count} kiện hàng`,
        group,
      );
      await until(has("Hiển thị 1–", group));
    }
    assert.equal(
      await evaluate(
        `Boolean(document.querySelector(${JSON.stringify(previewSearch)}))`,
      ),
      count === null || count > 5,
    );
    if (count === null) {
      await until(has("Hiển thị 1–4/4 kiện", group));
      await until(has("Ẩn danh sách kiện hàng (4)", group));
    }
    if (count === 6) {
      await enter(previewSearch, "Không khớp 0101");
      await until(has("Không tìm thấy kiện hàng phù hợp.", group));
      await until(has("trên tổng 6 kiện sẽ chia sẻ", group));
      await screenshot("customer-preview-zero-matches");
      await pointer(group + ' button[aria-label="Xóa tìm kiếm"]');
      await until(has("Hiển thị 1–6/6 kiện", group));
    }
    await clickText("Thu gọn", group);
  }
  await customerThresholdFixture(
    "fixturePreview=revision&fixtureCustomerCount=1",
    1,
  );
  const observationCalls = "window.__sharingFixture.countObservationCalls";
  const observationGroup = "[data-share-customer=KH000125]";
  await pointer(observationGroup + " strong[title]");
  await clickText("Xem danh sách 12 kiện hàng", observationGroup);
  await until(`${observationCalls}.length===1`);
  await until(has("Đang tải danh sách kiện hàng…", observationGroup));
  await evaluate(
    "window.__sharingPendingPreviewDialog = document.querySelector('dialog[open]'); true",
  );
  const pendingPreviewWidth = await evaluate(
    "window.__sharingPendingPreviewDialog.getBoundingClientRect().width",
  );
  await screenshot("customer-preview-loading");
  await pointer('[aria-label="Tải lại dữ liệu chia sẻ"]');
  await until(
    `${observationCalls}.length===2 && ${observationCalls}[0].signal.aborted`,
  );
  await evaluate(`${observationCalls}[1].complete(); true`);
  await until(has("Hiển thị 1–10/13 kiện", observationGroup));
  await evaluate(`${observationCalls}[0].complete(); true`);
  await until(has("Sẽ chia sẻ: 13 kiện", "[data-sharing-summary]"));
  await until(has("Hiển thị 1–10/13 kiện", observationGroup));
  assert.equal(
    await evaluate(
      "window.__sharingPendingPreviewDialog === document.querySelector('dialog[open]')",
    ),
    true,
  );
  assert.equal(
    await evaluate(
      "document.querySelector('dialog[open]').getBoundingClientRect().width",
    ),
    pendingPreviewWidth,
  );
  await screenshot("customer-preview-settled-after-refresh");
  assert.equal(await evaluate(`${observationCalls}.length`), 2);
  console.log(
    "Sharing count observation PASS: late unfiltered result after refresh cannot replace the new count",
  );
  await customerThresholdFixture("fixtureCustomerCount=4", 4);
  await clickText("Tùy chỉnh");
  await clickText("Tùy chỉnh", '[role=group][aria-label="Thời hạn hiệu lực"]');
  await enter(input("Ngày hết hạn tại Việt Nam"), "2026-12-13");
  await pointer("[data-share-customer=KH000137] strong[title]");
  await until(has("Liên kết cũ sắp hết hạn", "[data-share-customer=KH000137]"));
  await pointer("[data-share-customer=KH000138] strong[title]");
  await until(
    has(
      "Tạo liên kết mới · Hiệu lực đến 13/12/2026 · 23:59",
      "[data-share-customer=KH000138]",
    ),
  );
  await screenshot("customer-expiry-recommendations");

  await openJourney();
  await viewport(1366, 440);
  const bottomGroup = "[data-share-customer=KH000126]";
  await pointer(bottomGroup + " strong[title]");
  await clickText("Xem danh sách 1 kiện hàng", bottomGroup);
  await pointer('[aria-label="Bỏ kiện UNI84921110 khỏi bản nháp"]');
  await pointer(bottomGroup + " strong[title]");
  await clickText("Toàn bộ", bottomGroup);
  const lowerPrompt = bottomGroup + " [data-sharing-scope-confirmation=row]";
  await until(`(() => {
    const prompt = document.querySelector(${JSON.stringify(lowerPrompt)});
    const body = document.querySelector(${JSON.stringify(scrollBody)});
    if (!prompt || !body?.scrollTop) return false;
    const bounds = body.getBoundingClientRect();
    const actions = [...prompt.querySelectorAll("button")];
    return actions.length === 2 && actions.every(button => {
      const box = button.getBoundingClientRect();
      return box.top >= bounds.top - 1 && box.bottom <= bounds.bottom + 1;
    });
  })()`);
  await screenshot("retail-scope-confirmation-near-footer");
  await clickText("Hủy thay đổi", lowerPrompt);
  await until(`!document.querySelector(${JSON.stringify(lowerPrompt)})`);
  await until(has("0 kiện cố định", bottomGroup));
  await viewport(1366, 768);
  const previousNavigation = await evaluate("performance.timeOrigin");
  await send("Page.navigate", { url: origin + "/?pageSize=10" });
  await until(
    `performance.timeOrigin!==${previousNavigation} && document.querySelector('[data-read-state=ready]')`,
  );
  await clickRow(0);
  await pointer('[data-retail-bulk-action="share"]');
  await until(has("Bản xem cấu hình cho một khách hàng"));
  await until(`!document.querySelector(${JSON.stringify(groupSearch)})`);
  await screenshot("retail-one-group-preview");
  const preparationNavigation = await evaluate("performance.timeOrigin");
  await send("Page.navigate", {
    url: origin + "/?pageSize=10&page=1#defer-preparation",
  });
  await until(
    `performance.timeOrigin!==${preparationNavigation} && document.querySelector('[data-read-state=ready]')`,
  );
  const shareAction = "[data-retail-bulk-action=share]";
  const sharingPending = `document.querySelector(${JSON.stringify(shareAction)})?.getAttribute('aria-busy') === 'true'`;
  const preparing = "window.__sharingFixture.preparationCalls";
  await clickRow(0);
  await pointer(shareAction);
  await until(
    `${sharingPending} && ${preparing}.length===1 && !document.querySelector('dialog[open]')`,
  );
  await pointer('[aria-label="Làm mới dữ liệu"]');
  await until(
    `!(${sharingPending}) && ${preparing}[0].signal.aborted && document.querySelector('[data-read-state=ready]')`,
  );
  await clickRow(1);
  await pointer(shareAction);
  await until(`${sharingPending} && ${preparing}.length===2`);
  await evaluate(`${preparing}[0].complete(true); true`);
  await until(
    `!${preparing}[1].signal.aborted && ${sharingPending} && !document.querySelector('dialog[open]')`,
  );
  assert.equal(
    await evaluate("Boolean(document.querySelector('[data-toast-message]'))"),
    false,
  );
  await evaluate(`${preparing}[1].complete(); true`);
  await until(has("Ban đầu 1 kiện", "[data-sharing-summary]"));
  await until(has("KH000125"));
  await evaluate(
    `document.querySelector(${JSON.stringify(shareAction)}).style.visibility="hidden";true`,
  );
  await clickText("Hủy");
  await until("document.activeElement.id === 'retail-packages-heading'");
  await evaluate(
    `document.querySelector(${JSON.stringify(shareAction)}).style.visibility="";true`,
  );
  await pointer(shareAction);
  await until(`${sharingPending} && ${preparing}.length===3`);
  await evaluate(
    `window.__sharingFixture.startNewWorkspaceSession(); ${preparing}[2].complete(); true`,
  );
  await until(
    `!(${sharingPending}) && !document.querySelector('dialog[open]')`,
  );
  assert.equal(await evaluate(`${preparing}[2].signal.aborted`), true);
  assert.equal(await evaluate("window.__sharingFixture.postCalls.length"), 0);
  console.log(
    "Sharing preparation race PASS: stale rejection, new reservation, lost trigger, late success after epoch change",
  );
  const deadlineNavigation = await evaluate("performance.timeOrigin");
  await send("Page.navigate", {
    url: origin + "/?pageSize=10#preparation-deadline",
  });
  await until(
    `performance.timeOrigin!==${deadlineNavigation} && document.querySelector('[data-read-state=ready]')`,
  );
  await clickRow(0);
  await pointer(shareAction);
  await until(`${sharingPending} && ${preparing}.length===1`);
  const cancelLabel = "Hủy chuẩn bị chia sẻ";
  await screenshot("retail-preparation-cancellable");
  await evaluate(
    `[...document.querySelectorAll("button")].find(button => button.innerText===${JSON.stringify(cancelLabel)}).focus(); true`,
  );
  await key("Enter", "Enter", 13);
  await until(
    `!(${sharingPending}) && ${preparing}[0].signal.aborted && document.activeElement.matches('${shareAction}')`,
  );
  await screenshot("retail-preparation-cancelled");
  await evaluate(`${preparing}[0].complete(); true`);
  assert.equal(
    await evaluate(
      "Boolean(document.querySelector('[data-toast-message], dialog[open]'))",
    ),
    false,
  );

  await pointer(shareAction);
  await until(`${sharingPending} && ${preparing}.length===2`);
  await evaluate(
    `[...document.querySelectorAll("button")].find(button => button.innerText===${JSON.stringify(cancelLabel)}).focus(); true`,
  );
  await evaluate("window.__sharingFixture.fireDeadline(); true");
  await until(`!(${sharingPending}) && ${preparing}[1].signal.aborted`);
  await until(
    has(
      "Vui lòng thử lại hoặc chia lựa chọn thành các nhóm tối đa 50 mục.",
      "body",
    ),
  );
  await until(`document.activeElement.matches('${shareAction}')`);
  await screenshot("retail-preparation-timeout");
  await pointer(shareAction);
  await until(`${sharingPending} && ${preparing}.length===3`);
  await evaluate("window.__sharingFixture.fireDeadline(); true");
  await until(`!(${sharingPending}) && ${preparing}[2].signal.aborted`);
  await pointer(shareAction);
  await until(`${sharingPending} && ${preparing}.length===4`);
  await evaluate(
    `${preparing}[1].complete(); ${preparing}[2].complete(true); true`,
  );
  await until(`${sharingPending} && !document.querySelector('dialog[open]')`);
  assert.equal(
    await evaluate("Boolean(document.querySelector('[data-toast-message]'))"),
    false,
  );
  await evaluate(`${preparing}[3].complete(); true`);
  await until(has("Ban đầu 1 kiện", "[data-sharing-summary]"));
  await screenshot("retail-preparation-retry-configure");
  await escape();
  await until(`document.activeElement.matches('${shareAction}')`);
  console.log(
    "Sharing deadline PASS: keyboard cancel, selection retained, non-cooperative timeout, late success/rejection, retry and focus",
  );
  await pointer(shareAction);
  await until(`${sharingPending} && ${preparing}.length===5`);
  await evaluate(`${preparing}[4].complete(); true`);
  await until(has("Ban đầu 1 kiện", "[data-sharing-summary]"));
  await evaluate("window.__sharingFixture.changeRefreshLinkage(); true");
  await pointer('button[aria-label="Tải lại dữ liệu chia sẻ"]');
  await until(has("Liên kết khách hàng của kiện đã chọn đã thay đổi."));
  assert.equal(
    await evaluate("Boolean(document.querySelector('[data-sharing-summary]'))"),
    false,
  );
  await screenshot("retail-refresh-linkage-changed");
  await escape();
  await until(`document.activeElement.matches('${shareAction}')`);
  assert.equal(
    await evaluate(
      "document.querySelector('[data-retail-selected-count]').dataset.retailSelectedCount",
    ),
    "1",
  );
  console.log(
    "Sharing refresh PASS: changed linkage invalidates the fixed draft and retains the list selection",
  );
  await customerThresholdFixture(
    "fixtureSearch=race&fixtureCustomerCount=4",
    4,
  );
  const groupCalls = "window.__sharingFixture.groupSearchCalls";
  await enter(groupSearch, "Needle A");
  await until(`${groupCalls}.length===1`);
  await evaluate(`${groupCalls}[0].complete(0); true`);
  await until(`document.querySelector('${firstGroup}')`);
  await enter(groupSearch, "Needle B");
  await until(`${groupCalls}.length===2`);
  await enter(groupSearch, "Needle A");
  await until(`${groupCalls}.length===3 && ${groupCalls}[1].signal.aborted`);
  await until(has("Đang tìm trong kiện hàng…"));
  assert.equal(
    await evaluate(`Boolean(document.querySelector('${firstGroup}'))`),
    false,
  );
  assert.equal(
    await evaluate(
      `document.querySelector(${JSON.stringify(input("Chọn khách hàng trong kết quả tìm kiếm"))}).disabled`,
    ),
    true,
  );
  await evaluate(
    `${groupCalls}[1].complete(2); ${groupCalls}[2].complete(1); true`,
  );
  await until("document.querySelector('[data-share-customer=KH000138]')");
  assert.equal(
    await evaluate(
      "Boolean(document.querySelector('[data-share-customer=KH000127]'))",
    ),
    false,
  );

  await enter(groupSearch, "");
  await pointer(firstGroup + " strong[title]");
  await clickText("Xem danh sách 12 kiện hàng", firstGroup);
  await until(has("Hiển thị 1–10/12 kiện", firstGroup));
  const itemSearch = firstGroup + " " + input("Tìm mã vận đơn, tên sản phẩm");
  const itemCalls = "window.__sharingFixture.previewSearchCalls";
  await enter(itemSearch, "Needle A");
  await until(`${itemCalls}.length===1`);
  await evaluate(`${itemCalls}[0].complete("OLD-A"); true`);
  await until(has("OLD-A", firstGroup));
  await enter(itemSearch, "Needle B");
  await until(`${itemCalls}.length===2`);
  await enter(itemSearch, "Needle A");
  await until(`${itemCalls}.length===3 && ${itemCalls}[1].signal.aborted`);
  await until(has("Đang tải danh sách kiện hàng…", firstGroup));
  assert.equal(await evaluate(has("OLD-A", firstGroup)), false);
  await evaluate(
    `${itemCalls}[1].complete("LATE-B"); ${itemCalls}[2].complete("FRESH-A"); true`,
  );
  await until(has("FRESH-A", firstGroup));
  assert.equal(await evaluate(has("LATE-B", firstGroup)), false);
  await screenshot("customer-search-fresh-a");

  await openJourney("#retail-count-conflict");
  await clickText("Toàn bộ", firstGroup);
  await pointer(firstGroup + " strong[title]");
  await clickText("Xem danh sách 25 kiện hàng", firstGroup);
  await until(`${observationCalls}.length===1`);
  await clickText("Toàn bộ kiện", '[aria-label="Phạm vi chung"]');
  const staleGlobal = "[data-sharing-scope-confirmation=global]";
  await until(`document.querySelector('${staleGlobal}')`);
  await evaluate(`${observationCalls}[0].complete(); true`);
  await until(has("Số kiện hiện tại không khớp với lựa chọn ban đầu."));
  assert.equal(
    await evaluate(`Boolean(document.querySelector('${staleGlobal}'))`),
    false,
  );
  assert.equal(
    await evaluate(
      `document.querySelector('[aria-label="Phạm vi chung"] button:last-child').disabled`,
    ),
    true,
  );
  await screenshot("retail-scope-conflict-cancels-confirmation");
  console.log(
    "Sharing final review PASS: fresh group/preview A after A → B → A and count conflict invalidates pending confirmation",
  );
  assert.deepEqual(exceptions, []);
  console.log(
    "Shipment sharing Chromium PASS: both entries, strict configuration dismissal, Assignment confirmation and discard, computed controls, preview, clipboard, focus and native zoom",
  );
} finally {
  socket?.close();
  await terminateChildProcess(child);
  await cleanupBrowserProfile(profileDir);
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
}
