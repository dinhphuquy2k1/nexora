import { verifyRetailSavedFilters } from "./retail-saved-filter-checks.mjs";
import {
  verifyListPresentation,
  verifyEmptyViewport,
  verifyListOverrides,
} from "./list-presentation-checks.mjs";
import {
  verifyRetailSticky,
  verifyRetailNumeric,
  verifyRetailSelection,
} from "./retail-table-checks.mjs";
import {
  createRetailFixtureApi,
  FIXTURE_DETAILS,
} from "../apps/web/test/fixtures/retail-packages.ts";
import { browserContrastExpression } from "./browser-contrast.mjs";
import { verifySearchInputGeometry } from "./search-input-checks.mjs";
import { verifyRetailRefresh } from "./retail-refresh-checks.mjs";
import { verifyRetailLoading } from "./retail-loading-checks.mjs";
import { SYNTHETIC_PACKAGES } from "../apps/web/test/fixtures/retail-reference.ts";
import {
  inspectRetailColumnPicker,
  pickerPointer,
} from "./retail-column-picker-checks.mjs";
// Extends the existing Chromium session; fixture origin exists only during this test.
import assert from "node:assert/strict";
import { isUuid } from "../packages/shared/src/validation/uuid.ts";
import { createServer } from "node:http";
import { URLSearchParams } from "node:url";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { performance } from "node:perf_hooks";
import { clearTimeout, setTimeout } from "node:timers";
import { setTimeout as delay } from "node:timers/promises";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const viewports = [
  [1440, 900],
  [1280, 800],
  [1024, 768],
  [768, 1024],
  [390, 844],
  [375, 812],
];
async function clickVisibleAssignmentTrigger(send, evaluate, selector) {
  const target = await evaluate(`(() => {
    const trigger=document.querySelector(${JSON.stringify(selector)});
    if (!trigger?.isConnected) return {present:false};
    trigger.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
    const {x,y,width,height}=trigger.getBoundingClientRect();
    const cx=x+width/2, cy=y+height/2;
    return {
      present:true, enabled:!trigger.disabled, visible:width>0 && height>0 && cx>=0 && cy>=0 && cx<innerWidth && cy<innerHeight,
      hit:trigger.contains(document.elementFromPoint(cx,cy)),
    };
  })()`);
  assert.deepEqual(
    target,
    { present: true, enabled: true, visible: true, hit: true },
    "Assignment pointer admission and hit test",
  );
  await pickerPointer(send, evaluate, selector);
}

const shipmentSearchPath = "/api/shipments/search";

function isShipmentSearch(request) {
  return (
    request.method === "POST" &&
    new URL(request.url).pathname === shipmentSearchPath
  );
}

function shipmentReadUrl(request) {
  const url = new URL(request.url);
  // Give request assertions a common key without changing the wire URL.
  if (isShipmentSearch(request)) {
    const body = JSON.parse(request.postData);
    for (const key of [
      "q",
      "stage",
      "customerId",
      "shipmentQ",
      "page",
      "pageSize",
      "claim",
      "filters",
    ]) {
      if (Object.hasOwn(body, key))
        url.searchParams.set(key, String(body[key]));
    }
  }
  return url;
}

export async function verifyRetailBrowser({
  send,
  evaluate,
  socket,
  baseUrl,
  prefix,
  checks,
  fixtureDirectory = resolve(root, "artifacts/retail-fixture"),
  evidenceDirectory = process.env.M3_EVIDENCE_DIR,
  fixtureOnly = false,
}) {
  const records = [];
  let fixtureOrigin = "",
    server;
  let verifyingOverlayRoute = false;
  let observingFilterCases = false;
  let observingReceiptCases = false;
  const badRequests = [],
    errors = [];
  const listener = (event) => {
    const m = JSON.parse(event.data);
    if (m.method === "Network.requestWillBeSent") {
      const r = m.params.request;
      const u = shipmentReadUrl(r);
      const validShipmentRead =
        isShipmentSearch(r) ||
        (r.method === "GET" &&
          u.pathname !== shipmentSearchPath &&
          /^\/api\/shipments\/[^/]+(?:\/history)?$/.test(u.pathname));
      if (
        (u.origin === baseUrl &&
          u.pathname.startsWith("/api/shipments") &&
          (!validShipmentRead || u.searchParams.has("claim"))) ||
        (verifyingOverlayRoute &&
          u.origin === baseUrl &&
          u.pathname.startsWith("/api/customers") &&
          r.method !== "GET") ||
        (fixtureOrigin &&
          u.origin === fixtureOrigin &&
          !["GET", "HEAD"].includes(r.method))
      )
        badRequests.push(r.method);
    }
    if (fixtureOrigin && m.method === "Runtime.exceptionThrown")
      errors.push("BROWSER_EXCEPTION");
    if (
      (observingReceiptCases || observingFilterCases) &&
      m.method === "Runtime.consoleAPICalled" &&
      m.params.type === "error"
    )
      errors.push(
        observingFilterCases ? "FILTER_CONSOLE_ERROR" : "RECEIPT_CONSOLE_ERROR",
      );
  };
  socket.addEventListener("message", listener);
  async function until(expression) {
    for (let n = 0; n < 100; n++) {
      assert.equal(errors.length, 0, "fixture must not throw");
      if (await evaluate(expression)) return;
      await delay(100);
    }
    const diagnostic = await evaluate(`(()=>({
      path:location.pathname,readyState:document.readyState,
      listState:document.querySelector('[data-read-state]')?.dataset.readState??null,
      detailState:document.querySelector('[data-detail-state]')?.dataset.detailState??null,
      dialogPresent:!!document.querySelector('dialog'),
      dialogOpen:!!document.querySelector('dialog[open]'),
      rowCount:document.querySelectorAll('tbody [data-package-id]').length,
      alertCount:document.querySelectorAll('[role=alert]').length,
      activeTag:document.activeElement?.tagName??null,
      viewport:{width:innerWidth,height:innerHeight},
      requests:(window.__retailFixture?.events??[]).map(e=>e.method)
    }))()`);
    console.log("RETAIL_READ_STATE_DIAGNOSTIC", JSON.stringify(diagnostic));
    if (fixtureOrigin && evidenceDirectory) {
      await mkdir(evidenceDirectory, { recursive: true });
      await writeFile(
        resolve(evidenceDirectory, `${prefix}-failure.json`),
        JSON.stringify(
          {
            sourceCommit: process.env.GITHUB_SHA ?? null,
            condition: expression,
            diagnostic,
          },
          null,
          2,
        ),
      );
      const shot = await send("Page.captureScreenshot", {
        format: "png",
        captureBeyondViewport: false,
      });
      await writeFile(
        resolve(evidenceDirectory, `${prefix}-failure.png`),
        Buffer.from(shot.data, "base64"),
      );
    }
    throw Error("RETAIL_BROWSER_CONDITION");
  }
  async function key(key, shift = false) {
    const code = {
      Backspace: 8,
      Escape: 27,
      Tab: 9,
      Enter: 13,
      " ": 32,
      ArrowDown: 40,
      ArrowRight: 39,
      ArrowLeft: 37,
    }[key];
    await send("Input.dispatchKeyEvent", {
      type: "keyDown",
      key,
      code: key === " " ? "Space" : key,
      windowsVirtualKeyCode: code,
      modifiers: shift ? 8 : 0,
      ...(key === "Enter" ? { text: "\r", unmodifiedText: "\r" } : {}),
    });
    await send("Input.dispatchKeyEvent", {
      type: "keyUp",
      key,
      code: key === " " ? "Space" : key,
      windowsVirtualKeyCode: code,
      modifiers: shift ? 8 : 0,
    });
  }
  async function click(name) {
    const presetIndex = ["Tất cả", "Cơ bản", "Mặc định"].indexOf(name);
    if (presetIndex >= 0) {
      await pickerPointer(
        send,
        evaluate,
        '[role=dialog] [aria-label="Chọn cấu hình cột"] button:nth-of-type(' +
          (presetIndex + 1) +
          ")",
      );
      return;
    }
    const found = await evaluate(
      `(()=>{const b=Array.from(document.querySelectorAll('button')).find(e=>e.getAttribute('aria-label')===${JSON.stringify(name)}||e.textContent.trim()===${JSON.stringify(name)});if(!b||b.disabled)return false;b.focus();b.click();return true;})()`,
    );
    assert.equal(found, true, "required action " + name);
  }
  async function select(label, value) {
    assert.equal(
      await evaluate(
        `(()=>{const e=Array.from(document.querySelectorAll('select')).find(e=>e.getAttribute('aria-label')===${JSON.stringify(label)}||document.querySelector('label[for="'+e.id+'"]')?.textContent===${JSON.stringify(label)});if(!e)return false;e.value=${JSON.stringify(value)};e.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`,
      ),
      true,
    );
  }
  async function type(label, value) {
    const selector = `(()=>{return Array.from(document.querySelectorAll('input')).find(e=>e.getAttribute('aria-label')===${JSON.stringify(label)}||document.querySelector('label[for="'+e.id+'"]')?.textContent===${JSON.stringify(label)});})()`;
    assert.equal(
      await evaluate(
        `(()=>{const e=${selector};if(!e)return false;e.focus();e.select();return true;})()`,
      ),
      true,
    );
    await send("Input.insertText", { text: value });
    assert.equal(
      await evaluate(`(${selector}).value===${JSON.stringify(value)}`),
      true,
    );
  }
  async function navigate(url) {
    const marker = String(Date.now()) + Math.random();
    await evaluate(
      `window.__retailNavigationMarker=${JSON.stringify(marker)};true`,
    );
    await send("Page.navigate", { url });
    await until(
      `window.__retailNavigationMarker!==${JSON.stringify(marker)}&&location.pathname===${JSON.stringify(new URL(url).pathname)}&&Boolean(document.querySelector('#retail-packages-heading'))&&document.readyState==='complete'`,
    );
  }
  async function snapshot(phase) {
    if (!evidenceDirectory) return;
    await mkdir(evidenceDirectory, { recursive: true });
    for (const [width, height] of viewports) {
      await send("Emulation.setDeviceMetricsOverride", {
        width,
        height,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await evaluate(
        "document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))))",
      );
      const geometry = await evaluate(
        `(()=>{const list=document.querySelector('#retail-packages-list-page'),tabs=document.querySelector('[role=tablist]'),table=document.querySelector('table'),dialog=document.querySelector('dialog[open]');return{controlSizeDefault:parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--control-size-default')),noOverflow:document.documentElement.scrollWidth<=innerWidth,tabs:tabs.querySelectorAll('[role=tab]').length,cols:table.querySelectorAll('colgroup col').length,availability:list.dataset.availability,dialog:!!dialog,dialogFits:!dialog||dialog.getBoundingClientRect().width<=innerWidth,panelsFit:Array.from(document.querySelectorAll('[role=dialog]')).filter(e=>e.getClientRects().length).every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth}),controls:Array.from(document.querySelectorAll('button[data-size=default],input[data-size=default],select[data-size=default]')).filter(e=>e.getClientRects().length&&!e.closest('[inert]')).flatMap(e=>{
          const height=e.getBoundingClientRect().height;
          const group=e.closest('[data-selected-overlay]');
          if(!group||!e.matches('button[aria-label="Mở Trường lọc"]'))return [height];
          // The icon trigger fills the inside of the bordered combobox.
          const style=getComputedStyle(group);
          return [group.getBoundingClientRect().height,height+parseFloat(style.borderTopWidth)+parseFloat(style.borderBottomWidth)];
        })};})()`,
      );
      geometry.columnPicker = await inspectRetailColumnPicker(evaluate);
      assert.equal(geometry.noOverflow, true);
      assert.equal(geometry.tabs, 7);
      assert.equal(geometry.dialogFits, true);
      assert.equal(geometry.panelsFit, true, "popover remains within viewport");
      assert.ok(geometry.controls.length > 0);
      assert.ok(
        geometry.controls.every(
          (h) => Math.abs(h - geometry.controlSizeDefault) < 1,
        ),
        "shared controls match --control-size-default",
      );
      const shot = await send("Page.captureScreenshot", {
        format: "png",
        captureBeyondViewport: false,
      });
      const bytes = Buffer.from(shot.data, "base64"),
        file = `${prefix}-${phase}-${width}x${height}.png`;
      await writeFile(resolve(evidenceDirectory, file), bytes);
      records.push({
        file,
        width,
        height,
        sha256: createHash("sha256").update(bytes).digest("hex"),
        geometry,
      });
    }
    await send("Emulation.clearDeviceMetricsOverride");
  }
  try {
    await send("Network.enable");
    await send("Runtime.enable");
    if (!fixtureOnly) {
      checks.step("RETAIL_PRODUCTION_AUTH_AND_TRUTH");
      const guest = await fetch(baseUrl + "/shipments/retail", {
        redirect: "manual",
      });
      assert.equal(guest.status, 307);
      assert.ok(
        new URL(guest.headers.get("location"), baseUrl).pathname === "/login",
      );
      await navigate(baseUrl + "/shipments/retail");
      await until(
        "document.querySelector('[data-read-state]')?.dataset.readState==='ready'",
      );
      assert.equal(
        await evaluate("document.querySelectorAll('[data-package-id]').length"),
        0,
      );
      assert.equal(
        await evaluate(
          "document.querySelector('[data-availability]').dataset.availability",
        ),
        "available",
      );
      assert.equal(
        await evaluate("document.querySelectorAll('[role=tab]').length"),
        7,
      );
      assert.equal(
        await evaluate(
          "Array.from(document.querySelectorAll('[role=tab]:not(:disabled) [data-tab-count-badge]')).every(b => b.textContent.trim()==='0') && document.querySelector('#retail-tab-disputed').disabled && document.querySelector('#retail-tab-disputed').title==='Chưa hỗ trợ'",
        ),
        true,
        "Production successful empty read reports server zero counts; disputed stays unsupported",
      );
      assert.equal(
        await evaluate("document.querySelectorAll('colgroup col').length"),
        21,
      );
      assert.deepEqual(
        await evaluate(`[...document.querySelectorAll('button[data-retail-bulk-action]')].map(button => ({
          label: button.textContent.trim(), disabled: button.disabled,
          description: document.getElementById(button.getAttribute('aria-describedby'))?.textContent.trim(),
        }))`),
        [
          {
            label: "Chia sẻ kiện hàng",
            disabled: true,
            description: "Chọn kiện hàng để cấu hình chia sẻ.",
          },
          {
            label: "Cập nhật khách hàng hàng loạt",
            disabled: true,
            description: "Tính năng hàng loạt chưa khả dụng.",
          },
        ],
      );
      assert.equal(
        await evaluate(
          "document.querySelectorAll('main [data-workspace-frame]').length>0||!!document.querySelector('header')",
        ),
        true,
      );
      await verifySearchInputGeometry({
        evaluate,
        selector: 'input[aria-label="Tìm kiếm kiện lẻ"]',
      });
      await click("Tùy chỉnh cột hiển thị");
      await until(
        `!!document.querySelector('input[aria-label="Tìm tên cột"]')`,
      );
      await verifySearchInputGeometry({
        evaluate,
        selector: 'input[aria-label="Tìm tên cột"]',
        density: "compact",
        customClear: true,
      });
      await click("Đóng tùy chỉnh cột");
      // Actual Next client navigation loads another feature's stylesheet before returning.
      await evaluate(
        `document.querySelector('a[href="/customers"]').click();true`,
      );
      await until(
        "location.pathname==='/customers'&&!!document.querySelector('#customer-search')",
      );
      await verifySearchInputGeometry({
        evaluate,
        selector: "#customer-search",
        customClear: true,
      });
      await evaluate(
        `document.querySelector('a[href="/shipments/retail"]').click();true`,
      );
      await until(
        "location.pathname==='/shipments/retail'&&document.querySelector('[data-read-state]')?.dataset.readState==='ready'",
      );
      await verifySearchInputGeometry({
        evaluate,
        selector: 'input[aria-label="Tìm kiếm kiện lẻ"]',
      });
      checks.step("RETAIL_PRODUCTION_SYNTHETIC_PRESENTATION");
      // Keep genuine auth/empty-read proof above. Intercept only shipment reads for
      // actual compiled production geometry; no product route or stored row is changed.
      const linkedCustomer = {
        id: "00000000-0000-4000-8000-000000000125",
        code: "KH000125",
        name: "Khách hàng kiểm thử",
        status: "ACTIVE",
      };
      const fixtureApi = createRetailFixtureApi(
        FIXTURE_DETAILS.map((shipment) =>
          shipment.trackingCode === "FIXTURE0001"
            ? {
                ...shipment,
                customerId: linkedCustomer.id,
                customer: linkedCustomer,
              }
            : shipment,
        ),
      );
      const pending = new Set();
      const interceptionErrors = [];
      const intercept = (event) => {
        const message = JSON.parse(event.data);
        if (message.method !== "Fetch.requestPaused") return;
        const task = (async () => {
          const { requestId, request } = message.params;
          const u = shipmentReadUrl(request);
          assert.ok(isShipmentSearch(request) || request.method === "GET");
          const segments = u.pathname.split("/");
          let data;
          if (u.pathname === shipmentSearchPath)
            data = await fixtureApi.list({
              page: Number(u.searchParams.get("page") ?? 1),
              pageSize: Number(u.searchParams.get("pageSize") ?? 20),
              ...(u.searchParams.has("q")
                ? { q: u.searchParams.get("q") }
                : {}),
              ...(u.searchParams.has("stage")
                ? { stage: u.searchParams.get("stage") }
                : {}),
            });
          else if (segments[4] === "history")
            data = await fixtureApi.history(segments[3], {
              page: 1,
              pageSize: 100,
            });
          else data = { shipment: await fixtureApi.get(segments[3]) };
          await send("Fetch.fulfillRequest", {
            requestId,
            responseCode: 200,
            responseHeaders: [
              { name: "content-type", value: "application/json" },
            ],
            body: Buffer.from(JSON.stringify(data)).toString("base64"),
          });
        })();
        pending.add(task);
        task
          .catch(() => interceptionErrors.push("SHIPMENT_READ_FIXTURE_FAILED"))
          .finally(() => pending.delete(task));
      };
      socket.addEventListener("message", intercept);
      await send("Fetch.enable", {
        patterns: [
          { urlPattern: baseUrl + "/api/shipments*", requestStage: "Request" },
        ],
      });
      try {
        await navigate(baseUrl + "/shipments/retail");
        await until("!!document.querySelector('tbody tr[data-package-id]')");
        await verifyListPresentation(evaluate);
        await verifyRetailSticky({
          send,
          evaluate,
          until,
          click,
          key,
          viewports,
          origin: baseUrl,
        });
        await verifyRetailNumeric({ send, evaluate, until, key, click });
        checks.step("RETAIL_PRODUCTION_OVERLAY_ROUTE");
        verifyingOverlayRoute = true;
        const beforeOverlayRequests = badRequests.length;
        const assign = "tbody [data-column=customer] button:not([aria-label])";
        const reassign =
          'tbody button[aria-label^="Thay đổi khách hàng liên kết"]';
        const mobileAssign = "[data-mobile-customer] button:not([aria-label])";
        const sameDocument = await evaluate("performance.timeOrigin");
        async function sidebar(path, ready) {
          await evaluate(
            `document.querySelector('aside a[href="${path}"]').click();true`,
          );
          await until(
            `location.pathname===${JSON.stringify(path)} && (${ready})`,
          );
          assert.equal(await evaluate("performance.timeOrigin"), sameDocument);
        }
        async function customerRoundTrip() {
          await sidebar(
            "/customers",
            `document.querySelector('button[aria-label="Thêm khách hàng"]')?.disabled === false`,
          );
          await click("Thêm khách hàng");
          await until(
            "!!document.querySelector('dialog[open] input[name=name]')",
          );
          assert.equal(
            await evaluate(`(()=>{
              const form=document.querySelector('dialog[open] form');
              const name=form?.elements.namedItem('name');
              if(!name || name.matches(':disabled'))return false;
              name.focus();
              return document.activeElement===name && !!form.querySelector('button[type=submit]:enabled:not([hidden])');
            })()`),
            true,
            "the same-document Create form is usable",
          );
          await click("Đóng biểu mẫu");
          await until("!document.querySelector('dialog[open]')");
          await sidebar(
            "/shipments/retail",
            "!!document.querySelector('tbody tr[data-package-id]') && document.querySelector('[data-read-state]')?.dataset.readState==='ready'",
          );
        }
        async function inspectShell(width) {
          const shell = await evaluate(`(() => {
            const dialog = document.querySelector('dialog[open]');
            const style = getComputedStyle(dialog);
            const rect = dialog.getBoundingClientRect();
            const header = dialog.querySelector('header, [class*="modalHeader"]').getBoundingClientRect();
            return {
              width: rect.width,
              inViewport: rect.left >= 0 && rect.right <= innerWidth,
              padding: [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft],
              overflow: [style.overflowX, style.overflowY],
              edges: [
                header.left - rect.left - parseFloat(style.borderLeftWidth),
                rect.right - header.right - parseFloat(style.borderRightWidth),
                header.top - rect.top - parseFloat(style.borderTopWidth),
              ],
              footerInShell: (() => {
                const footer=dialog.querySelector('footer');
                if (!footer) return !dialog.querySelector('[data-assignment-mode]');
                const bounds=footer.getBoundingClientRect();
                return bounds.height > 0 && bounds.top >= rect.top && bounds.bottom <= rect.bottom + 1;
              })(),
              bodyOverflowY: getComputedStyle(dialog.querySelector('[class*="modalBody"], [class*="body"]')).overflowY,
            };
          })()`);
          assert.equal(shell.width, width);
          assert.equal(shell.inViewport, true);
          assert.deepEqual(shell.padding, ["0px", "0px", "0px", "0px"]);
          assert.deepEqual(shell.overflow, ["hidden", "hidden"]);
          assert.ok(shell.edges.every((edge) => Math.abs(edge) <= 1));
          assert.equal(shell.footerInShell, true);
          assert.equal(shell.bodyOverflowY, "auto");
          return shell;
        }
        async function openAssignment(selector, mode) {
          await until(
            `document.querySelector(${JSON.stringify(selector)})?.disabled === false`,
          );
          await clickVisibleAssignmentTrigger(send, evaluate, selector);
          await until(
            `!!document.querySelector('dialog[open] [data-assignment-mode="${mode}"]')`,
          );
        }
        async function closeOverlay() {
          await key("Escape");
          await until("!document.querySelector('dialog[open]')");
        }
        await send("Emulation.setDeviceMetricsOverride", {
          width: 1440,
          height: 900,
          deviceScaleFactor: 1,
          mobile: false,
        });
        checks.step("RETAIL_OVERLAY_DIRECT");
        await openAssignment(assign, "assign");
        const direct = await inspectShell(520);
        await closeOverlay();
        checks.step("RETAIL_OVERLAY_CUSTOMER_TO_RETAIL");
        await customerRoundTrip();
        await openAssignment(assign, "assign");
        const afterCustomer = await inspectShell(520);
        await closeOverlay();
        checks.step("RETAIL_OVERLAY_REASSIGN");
        await openAssignment(reassign, "reassign");
        const reassignment = await inspectShell(520);
        await until(
          "!!document.querySelector('dialog[open] input[role=combobox]')",
        );
        assert.equal(
          await evaluate(
            "!!document.querySelector('dialog[open] [role=note], dialog[open] [role=alert]')",
          ),
          false,
        );
        await closeOverlay();
        checks.step("RETAIL_OVERLAY_REPEATED");
        await customerRoundTrip();
        await openAssignment(assign, "assign");
        const repeated = await inspectShell(520);
        await closeOverlay();
        checks.step("RETAIL_OVERLAY_DETAIL");
        await click("Xem chi tiết kiện FIXTURE0000");
        await until(
          "!!document.querySelector('dialog[open] [data-detail-state=ready]')",
        );
        const detail = await inspectShell(860);
        await closeOverlay();
        checks.step("RETAIL_OVERLAY_RESPONSIVE");
        const mobile = [];
        for (const width of [390, 375]) {
          await send("Emulation.setDeviceMetricsOverride", {
            width,
            height: 812,
            deviceScaleFactor: 1,
            mobile: false,
          });
          await openAssignment(mobileAssign, "assign");
          mobile.push(await inspectShell(width - 32));
          await until(
            "!!document.querySelector('dialog[open] input[role=combobox]:not(:disabled)')",
          );
          await closeOverlay();
        }
        await send("Emulation.clearDeviceMetricsOverride");
        await customerRoundTrip();
        assert.equal(badRequests.length, beforeOverlayRequests);
        verifyingOverlayRoute = false;
        console.log(
          "RETAIL_OVERLAY_ROUTE_PASS",
          JSON.stringify({
            sameDocument: true,
            direct,
            afterCustomer,
            reassignment,
            repeated,
            detail,
            mobile,
          }),
        );
        assert.deepEqual(interceptionErrors, []);
      } finally {
        await Promise.allSettled([...pending]);
        await send("Fetch.disable");
        socket.removeEventListener("message", intercept);
      }
      await navigate(baseUrl + "/shipments/retail");
      await until(
        "document.querySelector('[data-read-state]')?.dataset.readState==='ready'&&!document.querySelector('tbody tr[data-package-id]')",
      );
      await verifyListPresentation(evaluate);
      await verifyListOverrides(evaluate);
      await verifyEmptyViewport({ evaluate });
      await snapshot("production-empty");
    }
    if (prefix !== "admin" && !fixtureOnly) return;
    checks.step("RETAIL_ISOLATED_FIXTURE");
    const files = new Map([
      ["/bundle.js", resolve(fixtureDirectory, "bundle.js")],
      ["/fixture", resolve(fixtureDirectory, "index.html")],
      ["/reference-sample", resolve(fixtureDirectory, "index.html")],
      [
        "/inter.woff2",
        resolve(root, "apps/web/assets/fonts/InterVariable.woff2"),
      ],
    ]);
    await readFile(files.get("/bundle.js")); // Missing real compiled fixture is a failure, not a skip.
    const customerRequests = [];
    const pickerHttpRequests = [];
    let phoneCase = "ready";
    const PICKER_CUSTOMERS = [
      {
        id: "00000000-0000-4000-8000-000000000125",
        code: "KH000125",
        name: "Nguyễn Thị Lan",
        phone: "0901000125",
        status: "ACTIVE",
        statusLabel: "Đang hoạt động",
        email: null,
        note: null,
        addresses: [],
        createdAt: "2026-12-03T00:00:00Z",
        updatedAt: "2026-12-03T00:00:00Z",
      },
      {
        id: "00000000-0000-4000-8000-000000000126",
        code: "KH000126",
        name: "Trần Hoàng Long",
        phone: "0901000126",
        status: "ACTIVE",
        statusLabel: "Đang hoạt động",
        email: null,
        note: null,
        addresses: [],
        createdAt: "2026-12-03T00:00:00Z",
        updatedAt: "2026-12-03T00:00:00Z",
      },
      {
        id: "00000000-0000-4000-8000-000000000127",
        code: "KH000127",
        name: "Phạm Minh Anh",
        phone: "0901000127",
        status: "ACTIVE",
        statusLabel: "Đang hoạt động",
        email: null,
        note: null,
        addresses: [],
        createdAt: "2026-12-03T00:00:00Z",
        updatedAt: "2026-12-03T00:00:00Z",
      },
    ];
    server = createServer((req, res) => {
      const reqUrl = new URL(req.url, "http://localhost");
      const path = reqUrl.pathname;
      if (req.method === "GET" && path === "/api/customers") {
        const q = (reqUrl.searchParams.get("q") ?? "").trim();
        const status = reqUrl.searchParams.get("status");
        const page = Number(reqUrl.searchParams.get("page") ?? "1");
        const pageSize = Number(reqUrl.searchParams.get("pageSize") ?? "20");
        pickerHttpRequests.push({
          url: req.url,
          q: reqUrl.searchParams.get("q"),
          status,
          page,
          pageSize,
        });
        const filtered = PICKER_CUSTOMERS.filter(
          (customer) =>
            !q ||
            customer.name.toLowerCase().includes(q.toLowerCase()) ||
            customer.code.toLowerCase().includes(q.toLowerCase()),
        );
        res.writeHead(200, {
          "content-type": "application/json; charset=utf-8",
        });
        res.end(
          JSON.stringify({
            customers: filtered,
            pagination: {
              page,
              pageSize,
              total: filtered.length,
              totalPages: filtered.length === 0 ? 0 : 1,
            },
          }),
        );
        return;
      }
      if (
        req.method === "GET" &&
        /^\/customers\/10000000-0000-4000-8000-00000000010[01]$/.test(path)
      ) {
        res
          .writeHead(200, { "content-type": "text/html" })
          .end("<title>Fixture Customer Detail</title>");
        return;
      }
      const customerMatch =
        /^\/api\/customers\/(10000000-0000-4000-8000-00000000010[01])$/.exec(
          path,
        );
      if (req.method === "GET" && customerMatch) {
        const id = customerMatch[1];
        const index = Number(id.at(-1));
        customerRequests.push(id);
        const outcome = phoneCase;
        const timer = setTimeout(
          () => {
            res.setHeader("content-type", "application/json");
            if (["500", "401"].includes(outcome)) {
              res.writeHead(Number(outcome)).end(
                JSON.stringify({
                  code: outcome === "401" ? "UNAUTHORIZED" : "INTERNAL_ERROR",
                }),
              );
              return;
            }
            if (outcome === "network") {
              res.destroy();
              return;
            }
            if (outcome === "malformed") {
              res.end("{}");
              return;
            }
            res.end(
              JSON.stringify({
                customer: {
                  id: outcome === "mismatch" ? id.slice(0, -1) + "9" : id,
                  name: "Khách hàng tổng hợp",
                  code: `KH00000${index + 1}`,
                  phone:
                    outcome === "blank"
                      ? ""
                      : index === 0
                        ? "0900000001"
                        : "0900000002",
                  status: "ACTIVE",
                  statusLabel: "Đang hoạt động",
                  email: null,
                  note: null,
                  addresses: [],
                  createdAt: "2026-12-03T00:00:00Z",
                  updatedAt: "2026-12-03T00:00:00Z",
                },
              }),
            );
          },
          index || outcome !== "ready" ? 100 : 1300,
        );
        res.on("close", () => clearTimeout(timer));
        return;
      }
      const file = files.get(path);
      if (!file || !["GET", "HEAD"].includes(req.method)) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.setHeader(
        "content-type",
        path.endsWith(".js")
          ? "text/javascript"
          : path.endsWith(".woff2")
            ? "font/woff2"
            : "text/html; charset=utf-8",
      );
      readFile(file)
        .then((bytes) => res.end(bytes))
        .catch(() => {
          res.statusCode = 500;
          res.end();
        });
    });
    await new Promise((yes, no) => {
      server.once("error", no);
      server.listen(0, "127.0.0.1", yes);
    });
    fixtureOrigin = "http://127.0.0.1:" + server.address().port;
    observingFilterCases = true;
    await verifyRetailSavedFilters({
      origin: fixtureOrigin,
      navigate,
      click,
      type,
      until,
      evaluate,
      key,
      send,
      snapshot,
      checks,
    });
    observingFilterCases = false;
    await navigate(fixtureOrigin + "/fixture");
    await until(
      "!!document.querySelector('[data-retail-fixture]')&&document.querySelector('[data-retail-count]').textContent==='30 kiện lẻ'",
    );
    checks.step("RETAIL_UNKNOWN_STATUS_BADGE");
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    const unknownBadge = 'tbody tr[data-package-id] [class*="statusUnknown"]';
    const arrivalBadge = 'tbody tr[data-package-id] [class*="statusToOrigin"]';
    await until(
      `!!document.querySelector(${JSON.stringify(unknownBadge)}) && !!document.querySelector(${JSON.stringify(arrivalBadge)})`,
    );
    assert.equal(
      await evaluate(
        `document.querySelector(${JSON.stringify(unknownBadge)}).textContent.trim()`,
      ),
      "Chưa xác định",
    );
    const unknownStyle = await evaluate(
      browserContrastExpression(unknownBadge),
    );
    const arrivalStyle = await evaluate(
      browserContrastExpression(arrivalBadge),
    );
    assert.ok(unknownStyle.ratio >= 4.5);
    assert.notEqual(unknownStyle.backgroundColor, arrivalStyle.backgroundColor);
    console.log(
      "RETAIL_UNKNOWN_STATUS_BADGE_PASS",
      JSON.stringify({
        unknown: unknownStyle.backgroundColor,
        toOrigin: arrivalStyle.backgroundColor,
        contrast: unknownStyle.ratio,
      }),
    );
    checks.step("RETAIL_CROSS_PAGE_SELECTION");
    await verifyRetailSelection({
      send,
      evaluate,
      until,
      navigate,
      click,
      select,
      type,
      key,
      origin: fixtureOrigin,
      capture: evidenceDirectory
        ? async (name, width, height) => {
            await mkdir(evidenceDirectory, { recursive: true });
            const shot = await send("Page.captureScreenshot", {
              format: "png",
            });
            const file = `${prefix}-selection-${name}-${width}x${height}.png`;
            const bytes = Buffer.from(shot.data, "base64");
            await writeFile(resolve(evidenceDirectory, file), bytes);
            records.push({
              file,
              width,
              height,
              sha256: createHash("sha256").update(bytes).digest("hex"),
            });
          }
        : undefined,
    });
    await verifyListPresentation(evaluate, { requireRow: true });
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await navigate(fixtureOrigin + "/fixture?fixtureMode=customer");
    const cell = "tbody [data-column=customer]";
    const panel = "[role=group][aria-label^='Thao tác khách hàng']";
    const trigger = `${cell} button[aria-expanded]`;
    const captureCustomer = async (name) => {
      if (!evidenceDirectory) return;
      await mkdir(evidenceDirectory, { recursive: true });
      const shot = await send("Page.captureScreenshot", { format: "png" });
      await writeFile(
        resolve(evidenceDirectory, `${prefix}-customer-${name}.png`),
        Buffer.from(shot.data, "base64"),
      );
    };
    const openCustomer = (index, selector = trigger) =>
      evaluate(
        `document.querySelectorAll(${JSON.stringify(selector)})[${index}].click();true`,
      );
    const hasPhone = (value) =>
      `document.querySelector(${JSON.stringify(panel)})?.textContent.includes(${JSON.stringify(value)})`;
    await until(
      `document.querySelectorAll(${JSON.stringify(cell)}).length===3`,
    );
    assert.deepEqual(
      customerRequests,
      [],
      "rows must not fetch Customer Detail",
    );
    const customerGeometry = await evaluate(`(()=>{
      const [a,b,c]=document.querySelectorAll(${JSON.stringify(cell)});
      const bounds=e=>e.getBoundingClientRect();
      const link=a.querySelector('a');
      const tracking = a.parentElement.querySelector('[data-column=trackingCode]');
      const carrier = c.parentElement.querySelector('[data-column=trackingCode] [class*=trackingMeta]');
      const selection = a.parentElement.querySelector('[data-column=selection]');
      const dot = c.querySelector('[data-retail-unlinked-dot]');
      const dotBounds = bounds(dot);
      const pending = dot.parentElement;
      const sample = document.createElement('span');
      sample.style.backgroundColor = 'var(--color-accent)';
      document.body.append(sample);
      const expectedDot = getComputedStyle(sample).backgroundColor;
      sample.remove();
      return {
        dot: {
          size: [dotBounds.width, dotBounds.height],
          radius: getComputedStyle(dot).borderRadius,
          colorMatches: getComputedStyle(dot).backgroundColor === expectedDot,
          centered: Math.abs(dotBounds.y + dotBounds.height / 2 - (bounds(pending).y + bounds(pending).height / 2)) < 1,
          count: [a,b,c].map(cell => cell.querySelectorAll('[data-retail-unlinked-dot][aria-hidden=true]').length),
        },
        carrier: {
          clipped: carrier.scrollWidth > carrier.clientWidth,
          titleMatches: carrier.title === carrier.textContent.trim(),
          text: carrier.textContent.trim(),
          tabIndex: carrier.tabIndex,
        },
        width:bounds(a).width, rowHeight:bounds(a.parentElement).height,
        trackingWidth:bounds(tracking).width,
        unlinkedRowHeight:bounds(c.parentElement).height,
        codeVisible:!!a.querySelector('[title=KH000001]')?.getClientRects().length,
        noOverflow:a.firstElementChild.scrollWidth===a.firstElementChild.clientWidth,
        stickyOffset:bounds(tracking).left-bounds(selection).left,
        title:link.title, clipped:link.scrollWidth>link.clientWidth,
        hrefs:[a,b].map(e=>e.querySelector('a').getAttribute('href')),
        icons:[...a.querySelectorAll('button')].map(e=>[bounds(e).width,bounds(e).height,!!e.querySelector('svg'),bounds(e).right<=bounds(a).right]),
        unlinked:
          c.textContent.includes("Chưa liên kết") &&
          !c.querySelector("button").disabled &&
          c.querySelector("button").textContent.includes("Gắn khách hàng"),
      };
    })()`);
    assert.equal(customerGeometry.width, 210);
    assert.equal(customerGeometry.trackingWidth, 184);
    assert.equal(customerGeometry.carrier.clipped, true);
    assert.equal(customerGeometry.carrier.titleMatches, true);
    assert.match(customerGeometry.carrier.text, /^Hãng kiểm thử/);
    assert.equal(customerGeometry.carrier.tabIndex, -1);
    assert.equal(customerGeometry.clipped, true);
    assert.ok(
      customerGeometry.rowHeight >= 48 && customerGeometry.rowHeight <= 56,
      `linked rowHeight=${customerGeometry.rowHeight}`,
    );
    assert.ok(
      customerGeometry.unlinkedRowHeight >= 48 &&
        customerGeometry.unlinkedRowHeight <= 56,
      `unlinkedRowHeight=${customerGeometry.unlinkedRowHeight}`,
    );
    assert.equal(customerGeometry.codeVisible, true);
    assert.equal(customerGeometry.noOverflow, true);
    assert.equal(customerGeometry.stickyOffset, 40);
    assert.ok(customerGeometry.title.length > 40);
    assert.deepEqual(customerGeometry.icons, [
      [24, 24, true, true],
      [24, 24, true, true],
    ]);
    assert.equal(new Set(customerGeometry.hrefs).size, 2);
    assert.equal(customerGeometry.unlinked, true);
    assert.deepEqual(customerGeometry.dot, {
      size: [6, 6],
      radius: "50%",
      colorMatches: true,
      centered: true,
      count: [0, 0, 1],
    });
    assert.equal(
      await evaluate(
        "document.querySelector('[data-mobile-customer]').closest('[role=button],button,a') === null",
      ),
      true,
      "Customer region has independent mobile semantics",
    );
    const denseGeometry = await evaluate(`(()=>{
      const table = document.querySelector('table');
      const rect = e => e.getBoundingClientRect();
      const border = e => {
        const s = getComputedStyle(e);
        return [s.borderRightWidth,s.borderRightStyle,s.borderRightColor];
      };
      const heading = [...table.tHead.rows[0].cells].map(e=>{
        const s=getComputedStyle(e), range=document.createRange();
        range.selectNodeContents(e);
        return {id:e.dataset.column,font:s.fontSize,spacing:s.letterSpacing,padding:[s.paddingTop,s.paddingRight],height:rect(e).height,width:rect(e).width,textWidth:range.getBoundingClientRect().width,alignment:s.textAlign,position:s.position,contained:range.getBoundingClientRect().right<=rect(e).right+0.5,border:border(e)};
      });
      const rows=[...table.querySelectorAll('tbody tr[data-package-id]')];
      const tracking=rows.map(row=>{
        const td=row.querySelector('[data-column=trackingCode]');
        const [action,copy]=td.querySelectorAll('button');
        const text=action.querySelector('span'), meta=td.lastElementChild;
        const s=getComputedStyle(text);
        return {textInset:rect(text).left-rect(td).left,align:rect(text).left-rect(meta).left,gap:rect(copy).left-rect(action).right,copyWidth:rect(copy).width,contained:rect(copy).right<=rect(td).right-2,remaining:rect(td).right-rect(copy).right,clipped:text.scrollWidth>text.clientWidth,font:s.fontSize,weight:s.fontWeight,family:s.fontFamily,line:s.textDecorationLine,decoration:s.textDecorationStyle,space:s.whiteSpace,overflow:s.overflow,ellipsis:s.textOverflow};
      });
      const unlinked=rows.at(-1).querySelector('[data-column=customer]');
      const assign=unlinked.querySelector('button'), label=unlinked.lastElementChild.lastElementChild;
      const aside=rect(assign), second=rect(label);
      const customer=rows[0].querySelector('[data-column=customer]'), [pencil,more]=customer.querySelectorAll('button');
      const linkedRects=[customer.querySelector('a'),pencil,more].map(rect);
      const eye=rows[0].querySelector('[data-column=actions] button');
      const [detail,copy]=rows[0].querySelector('[data-column=trackingCode]').querySelectorAll('button');
      const actions=[assign,pencil,more,eye,detail,copy].map(e=>[
        e.localName,e.type,e.dataset.presentation,e.dataset.tone,e.dataset.compactSize??null,rect(e).width,
      ]);
      return {heading,tracking,actions,body:[...rows[0].cells].map(border),selectionPadding:getComputedStyle(rows[0].cells[0]).paddingInlineStart,
        unlinked:{aligned:Math.abs(aside.left-second.left)<=1,padding:getComputedStyle(assign).paddingInlineStart,space:getComputedStyle(assign).whiteSpace,icon:rect(assign.querySelector('svg')).width,disabled:assign.disabled,below:second.top>=aside.bottom,contained:second.bottom<=rect(unlinked).bottom},
        customerInset:linkedRects[0].left-rect(customer).left,
        linked:{separate:linkedRects[0].right<=linkedRects[1].left && linkedRects[1].right<=linkedRects[2].left,icons:[pencil,more].map(e=>rect(e.querySelector('svg')).width)}};
    })()`);
    console.log("RETAIL_DENSE_GEOMETRY", JSON.stringify(denseGeometry));
    assert.deepEqual(
      denseGeometry.actions.map((action) => action.slice(0, 5)),
      [
        ["button", "button", "inline", "accent", null],
        ["button", "button", "compact", "subtle", "default"],
        ["button", "button", "compact", "subtle", "default"],
        ["button", "button", "compact", "muted", "default"],
        ["button", "button", "inline", "accent-strong", null],
        ["button", "button", "compact", "subtle", "small"],
      ],
    );
    assert.equal(denseGeometry.actions[3][5], 24);
    for (const heading of denseGeometry.heading) {
      assert.equal(heading.font, "12px");
      assert.equal(heading.spacing, "normal");
      const headingPadding = {
        selection: ["0px", "0px"],
        actions: ["8px", "8px"],
      };
      assert.deepEqual(
        heading.padding,
        headingPadding[heading.id] ?? ["8px", "12px"],
      );
      assert.ok(heading.contained, `header ${heading.id} overflow`);
      assert.equal(
        heading.border[0],
        heading === denseGeometry.heading.at(-1) ? "0px" : "1px",
      );
      if (heading.border[0] === "1px") {
        assert.equal(heading.border[1], "solid");
        assert.match(
          heading.border[2],
          heading.id === "trackingCode" ? /0\.15\)$/ : /0\.1\)$/,
        );
      }
    }
    assert.deepEqual(
      denseGeometry.body.map(([width, style]) => [width, style]),
      denseGeometry.body.map((_, i) =>
        i === denseGeometry.body.length - 1
          ? ["0px", "none"]
          : ["1px", "solid"],
      ),
    );
    for (const tracking of denseGeometry.tracking) {
      assert.ok(Math.abs(tracking.align) <= 1);
      assert.ok(tracking.gap >= 8 - 0.25, "code keeps an inset from Copy");
      assert.equal(tracking.copyWidth, 20);
      assert.equal(tracking.contained, true);
      assert.equal(tracking.font, "12px");
      assert.equal(tracking.weight, "700");
      assert.match(tracking.family, /mono/);
      assert.equal(tracking.line, "underline");
      assert.equal(tracking.decoration, "dotted");
      assert.equal(tracking.space, "nowrap");
      assert.equal(tracking.overflow, "hidden");
      assert.equal(tracking.ellipsis, "ellipsis");
    }
    assert.ok(
      Math.abs(
        denseGeometry.tracking[0].remaining -
          denseGeometry.tracking.at(-1).remaining,
      ) <= 0.25,
    );
    assert.equal(denseGeometry.tracking[1].clipped, true);
    assert.equal(denseGeometry.tracking.at(-1).clipped, true);
    assert.deepEqual(denseGeometry.linked, { separate: true, icons: [14, 14] });
    assert.equal(denseGeometry.unlinked.aligned, true);
    assert.equal(denseGeometry.unlinked.padding, "0px");
    assert.equal(denseGeometry.unlinked.space, "nowrap");
    assert.equal(denseGeometry.unlinked.icon, 12);
    assert.equal(denseGeometry.unlinked.disabled, false);
    assert.equal(denseGeometry.unlinked.below, true);
    assert.equal(denseGeometry.unlinked.contained, true);
    assert.equal(denseGeometry.selectionPadding, "0px");
    await captureCustomer("column");
    await evaluate(
      "document.querySelector('table').parentElement.scrollLeft=180;true",
    );
    await until(
      "document.querySelector('table').parentElement.scrollLeft===180",
    );
    await captureCustomer("sticky");
    await evaluate(
      "document.querySelector('table').parentElement.scrollLeft=0;true",
    );
    await until("document.querySelector('table').parentElement.scrollLeft===0");

    const rowPrefix = "tbody tr[data-package-id]:first-of-type";
    const copyButton = `${rowPrefix} [data-column=trackingCode] button:nth-of-type(2)`;
    const trackingStatus = `${rowPrefix} [data-column=trackingCode] [role=status]`;
    const copyMessage = (message) =>
      `document.querySelector(${JSON.stringify(trackingStatus)})?.textContent===${JSON.stringify(message)}`;
    const moreButton = `${rowPrefix} [data-column=customer] button[aria-expanded]`;
    const pencil = `${rowPrefix} [data-column=customer] button[aria-label^="Thay đổi khách hàng"]`;
    const assign =
      "tbody tr[data-package-id]:last-of-type [data-column=customer] button";
    const eyeButton = `${rowPrefix} [data-column=actions] button:first-of-type`;
    const shareButton = `${rowPrefix} [data-column=actions] button[disabled]`;
    const trackingButton = `${rowPrefix} [data-column=trackingCode] button:first-of-type`;
    const focusTargets = [
      `${rowPrefix} [data-column=selection] input`,
      trackingButton,
      copyButton,
      eyeButton,
      `${rowPrefix} [data-column=customer] a`,
      pencil,
      moreButton,
    ];
    const actionAX = async (selector) => {
      const { root: axRoot } = await send("DOM.getDocument");
      const { nodeId } = await send("DOM.querySelector", {
        nodeId: axRoot.nodeId,
        selector,
      });
      const {
        nodes: [node],
      } = await send("Accessibility.getPartialAXTree", {
        nodeId,
        fetchRelatives: false,
      });
      assert.equal(node.role.value, "button", selector);
      assert.ok(node.name.value.trim(), selector);
      return {
        name: node.name.value,
        description: node.description?.value,
        disabled:
          node.properties.find((property) => property.name === "disabled")
            ?.value.value ?? false,
      };
    };
    const trackingCode = await evaluate(
      `document.querySelector(${JSON.stringify(focusTargets[1])}).textContent.trim()`,
    );
    for (const [selector, name, disabled] of [
      [eyeButton, `Xem chi tiết kiện ${trackingCode}`, false],
      [shareButton, `Chia sẻ kiện ${trackingCode}`, true],
      [focusTargets[1], `Xem lộ trình: ${trackingCode}`, false],
      [copyButton, `Sao chép mã vận đơn ${trackingCode}`, false],
      [pencil, `Thay đổi khách hàng liên kết cho kiện ${trackingCode}`, false],
      [
        moreButton,
        `Mở menu thao tác khách hàng ${customerGeometry.title} · ${trackingCode}`,
        false,
      ],
      [assign, "Gắn khách hàng", false],
    ]) {
      const action = await actionAX(selector);
      assert.equal(action.name, name);
      assert.equal(action.disabled, disabled);
      if (selector === shareButton) {
        assert.equal(action.description, "Chia sẻ kiện hàng chưa khả dụng");
      }
      assert.doesNotMatch(String(action.description ?? ""), /Chưa triển khai/);
    }
    const contrast = {
      enabledEye: await evaluate(browserContrastExpression(eyeButton)),
      enabledTracking: await evaluate(
        browserContrastExpression(focusTargets[1]),
      ),
      enabledCopy: await evaluate(browserContrastExpression(copyButton)),
      enabledPencil: await evaluate(browserContrastExpression(pencil)),
      enabledMore: await evaluate(browserContrastExpression(moreButton)),
      enabledAssign: await evaluate(browserContrastExpression(assign)),
    };
    const subtleForeground = await evaluate(`(() => {
      const sample = document.createElement("span");
      sample.style.color = "var(--gray-500)";
      document.body.append(sample);
      const color = getComputedStyle(sample).color;
      sample.remove();
      return color;
    })()`);
    for (const action of [contrast.enabledCopy, contrast.enabledMore]) {
      assert.equal(action.color, subtleForeground);
      assert.ok(action.ratio >= 3, "non-text action contrast");
    }
    assert.deepEqual(
      await evaluate(`(() => {
      const style = document.documentElement.style;
      const token = "--color-table-action-text-subtle";
      const saved = style.getPropertyValue(token), priority = style.getPropertyPriority(token);
      const actions = [${JSON.stringify(copyButton)}, ${JSON.stringify(moreButton)}]
        .map(selector => document.querySelector(selector));
      const savedStyles = actions.map(action => action.getAttribute("style"));
      try {
        for (const action of actions) {
          action.style.transition = "none";
          getComputedStyle(action).color;
        }
        style.setProperty(token, "rgb(29, 78, 216)");
        return actions.map(action => getComputedStyle(action).color);
      } finally {
        if (saved) style.setProperty(token, saved, priority);
        else style.removeProperty(token);
        actions.forEach((action, index) => {
          getComputedStyle(action).color;
          if (savedStyles[index] === null) action.removeAttribute("style");
          else action.setAttribute("style", savedStyles[index]);
        });
      }
    })()`),
      ["rgb(29, 78, 216)", "rgb(29, 78, 216)"],
    );
    await evaluate(
      `document.querySelector(${JSON.stringify(focusTargets[0])}).focus();true`,
    );
    await key("Tab", true);
    for (const [i, target] of focusTargets.entries()) {
      await key("Tab");
      const focused = await evaluate(`(()=>{
        const e=document.querySelector(${JSON.stringify(target)}), c=e.closest('td'), b=e.getBoundingClientRect(), outer=c.getBoundingClientRect(), s=getComputedStyle(e);
        const ring=parseFloat(s.outlineWidth)+Math.max(0,parseFloat(s.outlineOffset));
        const port=c.closest('table').parentElement.getBoundingClientRect();
        return b.left-ring>=port.left&&b.right+ring<=port.right&&e===document.activeElement&&e.matches(':focus-visible')&&s.outlineStyle!=='none'&&b.left-ring>=outer.left&&b.right+ring<=outer.right&&b.top-ring>=outer.top&&b.bottom+ring<=outer.bottom;
      })()`);
      assert.equal(focused, true, `visible compact focus ${target}`);
      if (target === copyButton || target === moreButton) {
        const state = await evaluate(browserContrastExpression(target));
        assert.equal(state.color, subtleForeground);
        assert.ok(state.ratio >= 3, "focused non-text action contrast");
      }
      await captureCustomer(`focus-${i}`);
    }
    const actionStyle = (selector) =>
      evaluate(`(async () => {
      const button = document.querySelector(${JSON.stringify(selector)});
      await Promise.all(button.getAnimations().map(animation => animation.finished));
      const style = getComputedStyle(button);
      return {
        color: style.color, background: style.backgroundColor,
        opacity: style.opacity, cursor: style.cursor, hover: button.matches(":hover"),
      };
    })()`);
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1 });
    const shareIdle = await actionStyle(shareButton);
    const eyeIdle = await actionStyle(eyeButton);
    await pickerPointer(send, evaluate, shareButton, "hover");
    const shareHover = await actionStyle(shareButton);
    assert.equal(shareHover.hover, true);
    assert.deepEqual(shareHover, { ...shareIdle, hover: true });
    assert.equal(shareHover.cursor, "not-allowed");
    await pickerPointer(send, evaluate, eyeButton, "hover");
    const eyeHover = await actionStyle(eyeButton);
    assert.equal(eyeHover.hover, true);
    assert.notEqual(eyeHover.background, eyeIdle.background);
    const requestsBeforeShare = await evaluate(
      "window.__retailFixture.events.length",
    );
    const currentPath = await evaluate("location.href");
    assert.equal(
      await evaluate(`(() => {
      const share = document.querySelector(${JSON.stringify(shareButton)});
      share.focus();
      share.click();
      return document.activeElement === share;
    })()`),
      false,
    );
    await evaluate("document.activeElement.blur();true");
    await key("Enter");
    await key(" ");
    await pickerPointer(send, evaluate, shareButton);
    assert.equal(
      await evaluate("window.__retailFixture.events.length"),
      requestsBeforeShare,
    );
    assert.equal(await evaluate("location.href"), currentPath);
    assert.equal(
      await evaluate(
        "!!document.querySelector('dialog[open], [data-retail-share-popover], [data-toast-id]')",
      ),
      false,
    );
    console.log(
      "RETAIL_SHARE_DISABLED_PASS",
      JSON.stringify({ shareIdle, shareHover, eyeIdle, eyeHover }),
    );
    await evaluate(
      `document.querySelector(${JSON.stringify(moreButton)}).focus();true`,
    );
    contrast.focusVisibleMore = await evaluate(
      browserContrastExpression(moreButton),
    );
    await pickerPointer(send, evaluate, focusTargets[0], "hover");
    contrast.enabledMoreOnHoveredRow = await evaluate(
      browserContrastExpression(moreButton),
    );
    assert.equal(contrast.enabledMoreOnHoveredRow.hover, false);
    assert.equal(
      await evaluate(
        `document.querySelector(${JSON.stringify(rowPrefix)}).matches(":hover")`,
      ),
      true,
    );
    await pickerPointer(send, evaluate, moreButton, "hover");
    contrast.hoverMore = await evaluate(browserContrastExpression(moreButton));
    assert.equal(contrast.hoverMore.hover, true);
    await pickerPointer(send, evaluate, copyButton, "hover");
    contrast.hoverCopy = await evaluate(browserContrastExpression(copyButton));
    assert.equal(contrast.hoverCopy.hover, true);
    assert.equal(contrast.hoverCopy.color, contrast.hoverMore.color);
    await evaluate(
      `Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText(text){window.__copyText=text;return Promise.resolve();}}});true`,
    );
    await pickerPointer(send, evaluate, copyButton);
    await until(copyMessage("Đã sao chép mã vận đơn"));
    assert.equal(await evaluate("window.__copyText"), "FIXTURE0000");
    const success = await evaluate(browserContrastExpression(copyButton));
    assert.equal(success.hover, true);
    const resolvedSuccess = await evaluate(`(() => {
      const sample = document.createElement("span");
      sample.style.color = "var(--color-table-action-text-success)";
      document.body.append(sample);
      const color = getComputedStyle(sample).color;
      sample.remove();
      return color;
    })()`);
    assert.equal(success.color, resolvedSuccess);
    assert.equal(
      await evaluate(
        `document.querySelector(${JSON.stringify(copyButton)}).dataset.tone`,
      ),
      "success",
    );
    assert.equal(
      (await actionAX(copyButton)).name,
      `Sao chép mã vận đơn ${trackingCode}`,
    );
    assert.equal(
      await evaluate(
        `!!document.querySelector(${JSON.stringify(copyButton + " svg.lucide-check")})`,
      ),
      true,
    );
    await captureCustomer("copy-success");
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 2, y: 2 });
    contrast.success = await evaluate(browserContrastExpression(copyButton));
    assert.equal(contrast.success.hover, false);
    assert.equal(contrast.success.color, resolvedSuccess);
    contrast.hoverSuccess = success;
    console.log("RETAIL_ACTION_CONTRAST", JSON.stringify(contrast));
    if (evidenceDirectory)
      await writeFile(
        resolve(evidenceDirectory, `${prefix}-customer-action-contrast.json`),
        JSON.stringify(contrast, null, 2),
      );
    await until(copyMessage(""));
    assert.equal(
      await evaluate(
        `document.querySelector(${JSON.stringify(copyButton)}).dataset.tone`,
      ),
      "subtle",
    );
    await evaluate(
      `Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText(){return Promise.reject(new Error('denied'));}}});true`,
    );
    await pickerPointer(send, evaluate, copyButton);
    await until(copyMessage("Không thể sao chép mã vận đơn"));
    await captureCustomer("copy-error");
    await until(copyMessage(""));
    await evaluate(
      "Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined});true",
    );
    await pickerPointer(send, evaluate, copyButton);
    await until(copyMessage("Không thể sao chép mã vận đơn"));
    await evaluate(
      `window.__copyPending=[];Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText(){return new Promise((resolve,reject)=>window.__copyPending.push({resolve,reject}));}}});true`,
    );
    await pickerPointer(send, evaluate, copyButton);
    await pickerPointer(send, evaluate, copyButton);
    await evaluate(
      "window.__copyPending[1].reject(Error('denied'));window.__copyPending[0].resolve();true",
    );
    await until(copyMessage("Không thể sao chép mã vận đơn"));
    await pickerPointer(send, evaluate, copyButton);
    await evaluate(
      "window.__retailFixture.hold();document.querySelector('button[aria-label=\"Làm mới dữ liệu\"]').click();true",
    );
    await until("!!document.querySelector('[data-skeleton=true]')");
    const skeletonContract = await evaluate(`(()=>{
      const row=document.querySelector('tr[data-skeleton]'), rect=e=>e.getBoundingClientRect();
      return {height:rect(row).height,cells:[...row.cells].map((c,i)=>({
        id:c.dataset.column,align:c.dataset.align,width:rect(c).width,border:getComputedStyle(c).borderRightWidth,
        lineGap:c.children.length>1?rect(c.children[1]).top-rect(c.children[0]).bottom:null,
        offsets:[...c.children].map(s=>[rect(s).left-rect(c).left,rect(c).right-rect(s).right])
      }))};
    })()`);
    assert.ok(skeletonContract.height >= 48 && skeletonContract.height <= 56);
    for (const item of skeletonContract.cells) {
      if (item.lineGap !== null) assert.equal(item.lineGap, 4);
      assert.equal(
        item.border,
        item === skeletonContract.cells.at(-1) ? "0px" : "1px",
      );
      for (const [left, right] of item.offsets) {
        assert.ok(left >= 0 && right >= 0);
        if (item.align === "left") {
          const inset =
            item.id === "trackingCode"
              ? denseGeometry.tracking[0].textInset
              : item.id === "customer"
                ? denseGeometry.customerInset
                : 12;
          assert.ok(Math.abs(left - inset) <= 0.5);
        }
        if (item.align === "center") assert.ok(Math.abs(left - right) <= 1.5);
        if (item.align === "right")
          assert.ok(Math.abs(right - (item.border === "1px" ? 13 : 12)) <= 0.5);
      }
    }
    console.log("RETAIL_DENSE_SKELETON", JSON.stringify(skeletonContract));
    await captureCustomer("aligned-skeleton");
    await evaluate(
      "window.__copyPending[2].resolve();delete navigator.clipboard;window.__retailFixture.release();true",
    );
    await until(copyMessage(""));

    const customerTrigger = (index) =>
      `${cell} button[aria-expanded][aria-label$="FIXTURE000${index}"]`;
    const panelMissing = `!document.querySelector(${JSON.stringify(panel)})`;
    const firstLink = `${cell} a`;
    await evaluate(
      `document.querySelector(${JSON.stringify(firstLink)}).focus();true`,
    );
    await key("Tab");
    await key("Tab");
    await until(
      `document.activeElement===document.querySelector(${JSON.stringify(customerTrigger(0))})`,
    );
    await key("Enter");
    await until(hasPhone("Đang tải số điện thoại"));
    assert.equal(
      await evaluate(
        `document.activeElement.matches(':focus-visible') && getComputedStyle(document.activeElement).outlineStyle !== 'none'`,
      ),
      true,
    );
    await key("Tab");
    await until(
      `${panelMissing} && document.activeElement!==document.body && !document.activeElement.matches(${JSON.stringify(customerTrigger(0))})`,
    );
    await evaluate(
      `document.querySelector(${JSON.stringify(customerTrigger(0))}).focus();true`,
    );
    await key(" ");
    await until(hasPhone("Đang tải số điện thoại"));
    await key("Tab", true);
    await until(
      `${panelMissing} && document.activeElement===document.querySelector(${JSON.stringify(customerTrigger(0))})`,
    );
    await key("Enter");
    await until(hasPhone("Đang tải số điện thoại"));
    await evaluate(
      `document.querySelector(${JSON.stringify(customerTrigger(0))}).focus();document.querySelector('input[aria-label="Tìm kiếm kiện lẻ"]').focus();true`,
    );
    await until(
      `${panelMissing} && document.activeElement.getAttribute('aria-label')==='Tìm kiếm kiện lẻ'`,
    );
    await openCustomer(0);
    await until(hasPhone("Đang tải số điện thoại"));
    await captureCustomer("loading");
    await openCustomer(1);
    await until(hasPhone("0900000002"));
    assert.equal(await evaluate(hasPhone("0900000001")), false);
    assert.deepEqual(
      await evaluate(
        `(()=>{const p=document.querySelector(${JSON.stringify(panel)});return [[...p.querySelectorAll('button')].every(b=>b.disabled),p.querySelectorAll('button').length,p.querySelector('a').getAttribute('href'),document.activeElement===p.querySelector('a'),Math.round(p.getBoundingClientRect().width)];})()`,
      ),
      [true, 4, customerGeometry.hrefs[1], true, 268],
    );
    await captureCustomer("phone");
    await pickerPointer(send, evaluate, customerTrigger(0));
    await until(hasPhone("0900000001"));
    assert.equal(await evaluate(hasPhone("0900000002")), false);
    await key("Escape");
    await until(
      `!document.querySelector(${JSON.stringify(panel)})&&document.activeElement===document.querySelectorAll(${JSON.stringify(trigger)})[0]`,
    );
    await openCustomer(0);
    await openCustomer(0);
    await until(`!document.querySelector(${JSON.stringify(panel)})`);
    await openCustomer(0);
    await until(hasPhone("Đang tải số điện thoại"));
    await evaluate(
      "document.querySelector('table').parentElement.dispatchEvent(new Event('scroll'));true",
    );
    await until(`!document.querySelector(${JSON.stringify(panel)})`);
    await captureCustomer("scroll-closed");
    await openCustomer(0);
    await until(hasPhone("Đang tải số điện thoại"));
    await pickerPointer(send, evaluate, "#retail-packages-heading");
    await until(panelMissing);
    for (const outcome of [
      "500",
      "network",
      "malformed",
      "mismatch",
      "blank",
      "401",
    ]) {
      phoneCase = outcome;
      await openCustomer(0);
      if (outcome === "401") {
        await until(panelMissing);
      } else {
        await until(hasPhone("Chưa tải được số điện thoại"));
        assert.equal(await evaluate(hasPhone("KH000001")), true);
        if (outcome === "500") await captureCustomer("error");
        await key("Escape");
        await until(panelMissing);
      }
    }
    phoneCase = "ready";
    await openCustomer(0);
    await until(hasPhone("Đang tải số điện thoại"));
    await evaluate(
      `window.__retailFixture.hold();document.querySelector('button[aria-label="Làm mới dữ liệu"]').click();true`,
    );
    await until(
      `${panelMissing} && !!document.querySelector('[data-skeleton=true]')`,
    );
    await evaluate("window.__retailFixture.release();true");
    await until(
      `!!document.querySelector(${JSON.stringify(customerTrigger(0))})`,
    );
    await until(`!document.querySelector(${JSON.stringify(panel)})`);
    await click("Tùy chỉnh cột hiển thị");
    await type("Tìm tên cột", "KHÁCH HÀNG");
    await until(
      "document.querySelectorAll('[role=dialog] input[type=checkbox]').length===1",
    );
    await captureCustomer("picker");
    await openCustomer(0);
    await until(hasPhone("Đang tải số điện thoại"));
    await evaluate(
      "document.querySelector('[role=dialog] input[type=checkbox]').click();true",
    );
    await until(
      `${panelMissing} && !document.querySelector(${JSON.stringify(cell)})`,
    );
    await click("Đã xong");
    await captureCustomer("hidden");
    await click("Tùy chỉnh cột hiển thị");
    await click("Cơ bản");
    await until(`!!document.querySelector(${JSON.stringify(cell)})`);
    await click("Mặc định");
    await click("Đã xong");

    const tap = async (selector) => {
      const point = await evaluate(`(() => {
        const element = document.querySelector(${JSON.stringify(selector)});
        element.scrollIntoView({ block: "nearest", inline: "nearest" });
        const bounds = element.getBoundingClientRect();
        return { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 };
      })()`);
      await send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [point],
      });
      await send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
    };
    await send("Emulation.setTouchEmulationEnabled", {
      enabled: true,
      maxTouchPoints: 1,
    });
    try {
      assert.equal(await evaluate("innerWidth"), 1280);
      assert.equal(await evaluate("navigator.maxTouchPoints"), 1);
      const shareRequests = await evaluate(
        "window.__retailFixture.events.length",
      );
      const shareLocation = await evaluate("location.href");
      assert.equal(
        await evaluate(`(() => {
        const button=document.querySelector(${JSON.stringify(shareButton)});
        button.scrollIntoView({block:"nearest",inline:"nearest"});
        const r=button.getBoundingClientRect();
        return button.disabled && button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      })()`),
        true,
      );
      await tap(shareButton);
      await evaluate(
        "new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))",
      );
      assert.equal(
        await evaluate("window.__retailFixture.events.length"),
        shareRequests,
      );
      assert.equal(await evaluate("location.href"), shareLocation);
      assert.equal(
        await evaluate(
          "!!document.querySelector('dialog[open], [data-retail-share-popover], [data-toast-id]')",
        ),
        false,
      );

      await pickerPointer(send, evaluate, pencil);
      await until(
        "document.querySelector('dialog[open]')?.getAttribute('aria-label')==='Thay đổi khách hàng'",
      );
      assert.equal(await evaluate(panelMissing), true);
      await key("Escape");
      await until("!document.querySelector('dialog[open]')");
      await tap(pencil);
      await until(
        "document.querySelector('dialog[open]')?.getAttribute('aria-label')==='Thay đổi khách hàng'",
      );
      assert.equal(await evaluate(panelMissing), true);
      await key("Escape");
      await until("!document.querySelector('dialog[open]')");
      assert.equal(await evaluate(panelMissing), true);
      await tap(customerTrigger(0));
      await until(
        `document.querySelector(${JSON.stringify(customerTrigger(0))}).getAttribute('aria-expanded')==='true'`,
      );
      const desktopTouch = await evaluate(`(() => {
        const more = document.querySelector(${JSON.stringify(customerTrigger(0))});
        const edit = more.parentElement.querySelector('button[aria-label^="Thay đổi khách hàng"]');
        const link = more.closest("td").querySelector("a");
        const code = link.nextElementSibling;
        const menu = document.querySelector(${JSON.stringify(panel)});
        const r = menu.getBoundingClientRect();
        const a = more.getBoundingClientRect(), b = edit.getBoundingClientRect();
        return {
          widths: [b.width, a.width], heights: [b.height, a.height],
          gap: a.left - b.right,
          inViewport: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
          textClear: [link, code].every(element => element.getBoundingClientRect().right <= b.left),
          nested: more.parentElement.closest("button,a,[role=button]") !== null,
          trackingSticky: getComputedStyle(more.closest("tr").querySelector('[data-column=trackingCode]')).position === "sticky",
          detailOpen: document.querySelector('[role=dialog]') !== null,
        };
      })()`);
      assert.deepEqual(desktopTouch, {
        widths: [24, 24],
        heights: [24, 24],
        gap: 2,
        inViewport: true,
        textClear: true,
        nested: false,
        trackingSticky: true,
        detailOpen: false,
      });
      console.log("RETAIL_DESKTOP_TOUCH", JSON.stringify(desktopTouch));
      await captureCustomer("desktop-touch");
      await key("Escape");
      await until(panelMissing);
    } finally {
      await send("Emulation.setTouchEmulationEnabled", { enabled: false });
    }

    await send("Emulation.setDeviceMetricsOverride", {
      width: 375,
      height: 640,
      deviceScaleFactor: 1,
      mobile: false,
    });
    const mobileDetail =
      "[data-mobile-shipment] button[aria-label^='Xem chi tiết']";
    await evaluate(
      `document.querySelector(${JSON.stringify(mobileDetail)}).focus();true`,
    );
    await key("Tab", true);
    await key("Tab");
    assert.equal(
      await evaluate(
        `document.activeElement.matches(${JSON.stringify(mobileDetail)}) && document.activeElement.matches(':focus-visible') && getComputedStyle(document.activeElement).outlineStyle!=='none'`,
      ),
      true,
    );
    await captureCustomer("mobile-detail-focus");
    const mobileTrigger = "[data-mobile-customer] button[aria-expanded]";
    await evaluate(
      `document.querySelector(${JSON.stringify(mobileTrigger)}).scrollIntoView({block:'end'});true`,
    );
    await delay(150);
    await send("Emulation.setTouchEmulationEnabled", {
      enabled: true,
      maxTouchPoints: 1,
    });
    await tap(mobileTrigger);
    await until(hasPhone("Đang tải số điện thoại"));
    await delay(120);
    const viewport = await evaluate(`(()=>{
      const p=document.querySelector(${JSON.stringify(panel)}).getBoundingClientRect();
      return {top:p.top,left:p.left,right:p.right,bottom:p.bottom,width:innerWidth,height:innerHeight};
    })()`);
    assert.ok(
      viewport.left >= 9 &&
        viewport.top >= 9 &&
        viewport.right <= viewport.width - 9 &&
        viewport.bottom <= viewport.height - 9,
    );
    const mobileGeometry = await evaluate(`(()=>{
      const mobileDot = document.querySelector('[data-mobile-customer] [data-retail-unlinked-dot][aria-hidden=true]');
      const dot = mobileDot.getBoundingClientRect();
      const actions=[...document.querySelector('[data-mobile-customer]').querySelectorAll('button')];
      const r=actions.map(e=>e.getBoundingClientRect());
      return {dot: [dot.width, dot.height], targets:r.map(e=>[e.width,e.height]),gap:r[1].left-r[0].right,icons:actions.map(e=>e.querySelector('svg').getBoundingClientRect().width)};
    })()`);
    assert.deepEqual(mobileGeometry, {
      dot: [6, 6],
      targets: [
        [36, 36],
        [36, 36],
      ],
      gap: 2,
      icons: [14, 14],
    });
    assert.equal(
      await evaluate(
        "!!document.querySelector('[data-mobile-shipment] button[aria-label^=\"Chia sẻ kiện\"]')",
      ),
      false,
      "Existing mobile cards do not expose the desktop Share action",
    );
    console.log(
      "RETAIL_SHARE_TOUCH_PASS desktop disabled; mobile cards omit Share",
    );
    console.log("RETAIL_MOBILE_TARGETS", JSON.stringify(mobileGeometry));
    await captureCustomer("mobile");
    await send("Emulation.setTouchEmulationEnabled", { enabled: false });
    const activeMobile = `${mobileTrigger}[aria-expanded=true]`;
    assert.equal(
      await evaluate(
        `document.querySelector(${JSON.stringify(activeMobile)}).getBoundingClientRect().top > document.querySelector(${JSON.stringify(panel)}).getBoundingClientRect().bottom`,
      ),
      true,
    );
    await send("Emulation.setDeviceMetricsOverride", {
      width: 375,
      height: 230,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await until(panelMissing);
    await evaluate(
      `document.querySelector(${JSON.stringify(mobileTrigger)}).scrollIntoView({block:'center'});true`,
    );
    await delay(150);
    await openCustomer(0, mobileTrigger);
    await until(hasPhone("Đang tải số điện thoại"));
    await delay(150);
    await pickerPointer(send, evaluate, panel, "wheel");
    await until(
      `document.querySelector(${JSON.stringify(panel)})?.scrollTop > 0`,
    );
    await captureCustomer("internal-scroll");
    assert.equal(
      await evaluate(`!document.querySelector('dialog[open]')`),
      true,
    );
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await until(panelMissing);
    await openCustomer(1);
    await until(hasPhone("0900000002"));
    await pickerPointer(send, evaluate, `${panel} a`);
    await until(
      `location.pathname===${JSON.stringify(customerGeometry.hrefs[1])}`,
    );

    checks.step("RETAIL_CUSTOMER_COLUMN_AND_MENU");
    console.log(
      "RETAIL_CUSTOMER_GEOMETRY",
      JSON.stringify({ customerGeometry, viewport }),
    );
    await send("Emulation.clearDeviceMetricsOverride");
    await navigate(fixtureOrigin + "/fixture");
    await until(
      "document.querySelector('[data-retail-count]').textContent==='30 kiện lẻ'",
    );
    // Owner-requested v2: inspect actual header stacking before claiming its cause.
    const trackingHeader = await evaluate(`(()=>{
      const tracking=document.querySelector('th[data-column="trackingCode"]');
      const ordinary=document.querySelector('th[data-column="productName"]');
      const inspect=e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return{shadow:s.boxShadow,border:s.borderBottom,outline:s.outline,position:s.position,zIndex:s.zIndex,background:s.backgroundColor,x:r.x,y:r.y,width:r.width,height:r.height}};
      return{tracking:inspect(tracking),ordinary:inspect(ordinary)};
    })()`);
    console.log(
      "RETAIL_TRACKING_HEADER_COMPUTED",
      JSON.stringify(trackingHeader),
    );
    assert.equal(
      trackingHeader.tracking.shadow,
      "none",
      "sticky header must not cast an independent bottom shadow",
    );
    assert.equal(
      trackingHeader.tracking.border,
      trackingHeader.ordinary.border,
    );
    await snapshot("all");
    await verifyRetailRefresh({
      send,
      evaluate,
      navigate,
      until,
      origin: fixtureOrigin,
    });
    await verifyRetailLoading({
      send,
      evaluate,
      navigate,
      until,
      origin: fixtureOrigin,
      snapshot,
      viewports,
    });
    checks.step("RETAIL_SEVEN_TABS_AND_HISTORY");
    const expectedIconColors = {
      all: "rgb(23, 43, 77)",
      to_origin: "rgb(180, 83, 9)",
      at_origin: "rgb(29, 78, 216)",
      in_transit: "rgb(67, 56, 202)",
      at_dest: "rgb(4, 120, 87)",
      delivered: "rgb(15, 118, 110)",
      disputed: "rgb(190, 18, 60)",
    };

    // Verify typography and border geometry contract
    const stylesContract = await evaluate(`(()=>{
      const tab = document.querySelector('#retail-tab-all');
      const title = tab.querySelector('span[class*="tabTitle"]');
      const badge = tab.querySelector('[data-tab-count-badge]');
      const titleRow = document.querySelector('[data-list-title-row]');
      const wrapper = document.querySelector('[data-list-tabs]');
      const toolbar = document.querySelector('[data-list-toolbar]');
      return {
        titleFontSize: window.getComputedStyle(title).fontSize,
        titleFontWeight: window.getComputedStyle(title).fontWeight,
        badgeFontSize: window.getComputedStyle(badge).fontSize,
        titleRowBorderBottom: window.getComputedStyle(titleRow).borderBottomWidth,
        wrapperMarginBottom: window.getComputedStyle(wrapper).marginBottom,
        toolbarBorderTop: window.getComputedStyle(toolbar).borderTopWidth,
      };
    })()`);

    assert.equal(
      stylesContract.titleFontSize,
      "14px",
      "Tab title font-size must be 14px",
    );
    assert.equal(
      stylesContract.badgeFontSize,
      "12px",
      "Badge font-size must be 12px",
    );
    assert.equal(
      stylesContract.titleRowBorderBottom,
      "1px",
      "Title row must have 1px border-bottom",
    );
    assert.equal(
      stylesContract.wrapperMarginBottom,
      "0px",
      "TabBarWrapper must have 0 margin-bottom",
    );
    assert.equal(
      stylesContract.toolbarBorderTop,
      "0px",
      "Toolbar must have 0 border-top",
    );

    for (const status of [
      "all",
      "to_origin",
      "at_origin",
      "in_transit",
      "at_dest",
      "delivered",
    ]) {
      await evaluate(
        `document.querySelector('#retail-tab-${status}').click();true`,
      );
      await until(
        `document.querySelector('#retail-tab-${status}').getAttribute('aria-selected')==='true'`,
      );
      await until(
        `document.querySelector('[data-read-state]').dataset.readState==='ready'&&document.querySelector('[data-retail-count]').textContent===${JSON.stringify(status === "all" ? "30 kiện lẻ" : "5 kiện lẻ")}`,
      );
      assert.equal(
        await evaluate(
          "document.querySelector('[data-retail-count]').textContent",
        ),
        status === "all" ? "30 kiện lẻ" : "5 kiện lẻ",
      );

      // Verify active tab icon color matches status tone (waiting for transition to complete)
      await until(
        `window.getComputedStyle(document.querySelector('#retail-tab-${status} span[class*="tabIcon"]')).color===${JSON.stringify(expectedIconColors[status])}`,
      );
      const activeColor = await evaluate(
        `window.getComputedStyle(document.querySelector('#retail-tab-${status} span[class*="tabIcon"]')).color`,
      );
      assert.equal(
        activeColor,
        expectedIconColors[status],
        `Active icon color for ${status}`,
      );

      // Verify active tab font-weight remains 600 (no shift)
      const tabWeight = await evaluate(
        `window.getComputedStyle(document.querySelector('#retail-tab-${status}')).fontWeight`,
      );
      assert.equal(tabWeight, "600", "Tab font-weight remains 600 when active");
    }
    await snapshot("status");
    await evaluate("history.back();true");
    await until(
      "document.querySelector('#retail-tab-at_dest').getAttribute('aria-selected')==='true'",
    );
    await evaluate("history.forward();true");
    await until(
      "document.querySelector('#retail-tab-delivered').getAttribute('aria-selected')==='true'",
    );
    await send("Page.reload");
    await until(
      "document.querySelector('#retail-tab-delivered')?.getAttribute('aria-selected')==='true'",
    );
    await evaluate("document.querySelector('#retail-tab-all').click();true");
    await until(
      "document.querySelector('#retail-tab-all').getAttribute('aria-selected')==='true'",
    );
    await evaluate("document.querySelector('#retail-tab-all').focus();true");
    await key("ArrowRight");
    // Under manual activation, focus moves to to_origin but selected remains all until Enter is pressed
    assert.equal(
      await evaluate("document.activeElement.id"),
      "retail-tab-to_origin",
      "ArrowRight moves DOM focus to next tab without immediate activation",
    );
    assert.equal(
      await evaluate(
        "document.querySelector('#retail-tab-all').getAttribute('aria-selected')",
      ),
      "true",
      "aria-selected remains on previous tab before Enter",
    );
    assert.equal(
      await evaluate(
        "document.querySelector('#retail-tab-to_origin').getAttribute('aria-selected')",
      ),
      "false",
      "next tab is not yet selected before Enter",
    );
    await key("Enter");
    await until(
      "document.querySelector('#retail-tab-to_origin').getAttribute('aria-selected')==='true'",
    );
    await navigate(fixtureOrigin + "/fixture");
    await until(
      "document.querySelector('[data-retail-count]').textContent==='30 kiện lẻ'",
    );
    checks.step("RETAIL_SEARCH_FILTER_AND_DUPLICATE");
    await type("Tìm kiếm kiện lẻ", "FIXTURE0001");
    await until(
      "document.querySelector('[data-retail-count]').textContent==='1 kiện lẻ'",
    );
    await type("Tìm kiếm kiện lẻ", "");
    await until(
      "document.querySelector('[data-retail-count]').textContent==='30 kiện lẻ'",
    );
    assert.equal(
      await evaluate(
        `document.querySelector('button[aria-label="Bộ lọc"]').disabled`,
      ),
      false,
    );
    await click("Bộ lọc");
    await until(
      `!!document.querySelector('[role=dialog][aria-label="Thêm điều kiện lọc"]')`,
    );
    const beforeDraft = await evaluate(
      "window.__retailFixture.events.filter(e=>e.method==='list').length",
    );
    await type("Mã vận đơn", "FIXTURE0001");
    assert.equal(
      await evaluate(
        "window.__retailFixture.events.filter(e=>e.method==='list').length",
      ),
      beforeDraft,
    );
    await click("Thêm điều kiện");
    await until(
      `window.__retailFixture.events.some(e=>e.method==='list'&&e.query.filters?.[0]?.value==='FIXTURE0001')`,
    );
    assert.equal(
      await evaluate(
        "window.__retailFixture.events.filter(e=>e.method==='list').length",
      ),
      beforeDraft + 1,
    );
    assert.equal(
      await evaluate("new URLSearchParams(location.search).has('filters')"),
      false,
    );
    await snapshot("retail-wp4-active-filter");
    await click("Đặt lại tất cả");
    await until(
      `window.__retailFixture.events.filter(e=>e.method==='list').length===${beforeDraft + 2}`,
    );
    assert.equal(
      await evaluate("document.querySelector('#retail-tab-disputed').disabled"),
      true,
    );
    assert.equal(
      await evaluate("document.querySelector('#retail-tab-disputed').title"),
      "Chưa hỗ trợ",
    );
    assert.ok(
      await evaluate(
        "document.body.textContent.includes('5 kiện có trạng thái chưa xác định từ hãng.')",
      ),
    );
    assert.ok(
      await evaluate(
        "document.querySelector('table').textContent.includes('Nhiều dòng')",
      ),
    );
    const dateFilter = encodeURIComponent(
      JSON.stringify([
        {
          field: "originWarehouseDate",
          operator: "before",
          value: "2026-02-15",
        },
      ]),
    );
    await navigate(fixtureOrigin + "/fixture?page=2&filters=" + dateFilter);
    await until(
      "document.querySelector('[data-retail-count]').textContent==='30 kiện lẻ'",
    );
    assert.equal(
      await evaluate(
        `document.querySelectorAll('button[aria-label^="Xóa Ngày"]').length`,
      ),
      0,
    );
    assert.equal(
      await evaluate(
        "window.__retailFixture.events.filter(e=>e.method==='list').every(e=>!('filters' in e.query)&&!('claim' in e.query))",
      ),
      true,
    );
    assert.equal(
      await evaluate("new URLSearchParams(location.search).get('page')"),
      "2",
      "retired legacy filter preserves navigation",
    );
    checks.step("RETAIL_COLUMNS_PRESET_DEFAULT");
    await click("Tùy chỉnh cột hiển thị");
    await until(
      "document.activeElement?.matches('[role=dialog] input[aria-label=\"Tìm tên cột\"]')",
    );
    await evaluate(
      "new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))",
    );
    await snapshot("column-picker");
    assert.equal(
      await evaluate(
        "document.querySelector('[role=dialog] button[aria-pressed=true]')?.textContent?.trim()",
      ),
      "Mặc định",
    );
    assert.equal(
      await evaluate("document.querySelectorAll('colgroup col').length"),
      21,
    );

    await inspectRetailColumnPicker(evaluate);
    await snapshot("picker-default");
    checks.step("RETAIL_COLUMNS_PRESET_BASIC");
    await click("Cơ bản");
    assert.equal(
      await evaluate("document.querySelectorAll('colgroup col').length"),
      9,
    );
    assert.equal(
      await evaluate(
        "document.querySelector('[role=dialog] button[aria-pressed=true]')?.textContent?.trim()",
      ),
      "Cơ bản",
    );

    await inspectRetailColumnPicker(evaluate);
    await snapshot("picker-basic");
    checks.step("RETAIL_COLUMNS_BASIC_GEOMETRY_WIDE");
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1366,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    });
    const wideGeometry = await evaluate(
      `(()=>{const table=document.querySelector('table'),container=table.parentElement;return{tableWidth:table.getBoundingClientRect().width,containerWidth:container.clientWidth,scrollWidth:container.scrollWidth};})()`,
    );
    assert.ok(
      Math.abs(wideGeometry.tableWidth - wideGeometry.containerWidth) <= 2,
      `table must span full container width on wide viewport (table=${wideGeometry.tableWidth}, container=${wideGeometry.containerWidth})`,
    );
    assert.ok(
      wideGeometry.scrollWidth <= wideGeometry.containerWidth + 2,
      "no horizontal scroll needed on wide viewport when columns fit",
    );

    checks.step("RETAIL_COLUMNS_BASIC_GEOMETRY_NARROW");
    await send("Emulation.setDeviceMetricsOverride", {
      width: 800,
      height: 600,
      deviceScaleFactor: 1,
      mobile: false,
    });
    const narrowGeometry = await evaluate(
      `(()=>{const table=document.querySelector('table'),container=table.parentElement,cols=Array.from(table.querySelectorAll('colgroup col')),expectedMinWidth=cols.reduce((sum,c)=>sum+(parseInt(c.style.width,10)||0),0);return{tableWidth:table.getBoundingClientRect().width,containerWidth:container.clientWidth,scrollWidth:container.scrollWidth,expectedMinWidth};})()`,
    );
    assert.ok(
      narrowGeometry.tableWidth >= narrowGeometry.expectedMinWidth - 1,
      `table preserves dynamic min-width (${narrowGeometry.expectedMinWidth}px) on narrow viewport (got ${narrowGeometry.tableWidth})`,
    );
    assert.ok(
      narrowGeometry.scrollWidth > narrowGeometry.containerWidth,
      `container scrolls horizontally on narrow viewport (scrollWidth=${narrowGeometry.scrollWidth}, clientWidth=${narrowGeometry.containerWidth})`,
    );
    await send("Emulation.clearDeviceMetricsOverride");

    checks.step("RETAIL_COLUMNS_PRESET_ALL");
    await click("Tất cả");
    await until("document.querySelectorAll('colgroup col').length===22");
    assert.equal(
      await evaluate("document.querySelectorAll('colgroup col').length"),
      22,
    );
    assert.equal(
      await evaluate(
        "document.querySelector('[role=dialog] button[aria-pressed=true]')?.textContent?.trim()",
      ),
      "Tất cả",
    );

    await snapshot("picker-all");

    checks.step("RETAIL_COLUMNS_MANUAL_DESELECT");
    await evaluate(
      `(()=>{const cb=document.querySelector('[role=dialog] input[type=checkbox]:not(:disabled)');if(cb){cb.click();}})()`,
    );
    const activePresetButtons = await evaluate(
      "document.querySelectorAll('[role=dialog] [role=group] button[aria-pressed=true]').length",
    );
    assert.equal(
      activePresetButtons,
      0,
      "manual column deselection clears active preset state (all aria-pressed=false)",
    );

    checks.step("RETAIL_COLUMNS_SEARCH_TOGGLE");
    // Verify search clear button contract
    assert.equal(
      await evaluate(
        "Boolean(document.querySelector('[role=dialog] button[aria-label=\"Xóa tìm kiếm\"]'))",
      ),
      false,
      "clear button not visible when search is empty",
    );
    await type("Tìm tên cột", "KHO");
    const clearBtnInfo = await evaluate(`(()=>{
      const btn = document.querySelector('[role=dialog] button[aria-label="Xóa tìm kiếm"]');
      if (!btn) return null;
      const rect = btn.getBoundingClientRect();
      const expected = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--control-size-default'));
      return {
        height: Math.round(rect.height),
        width: Math.round(rect.width),
        expected,
      };
    })()`);
    assert.ok(clearBtnInfo, "clear button visible after typing search query");
    assert.equal(
      clearBtnInfo.height,
      clearBtnInfo.expected,
      "clear button height must match resolved --control-size-default",
    );
    assert.equal(
      clearBtnInfo.width,
      clearBtnInfo.expected,
      "clear button width must match resolved --control-size-default",
    );

    // Click clear button: input clears, focus returns, dialog stays open, 20 options restored
    const beforeClearCount = await evaluate(
      "document.querySelectorAll('colgroup col').length",
    );
    const beforeClearSelection = await evaluate(
      "Array.from(document.querySelectorAll('thead th')).map(e=>e.textContent)",
    );
    await snapshot("picker-search-clear");
    await pickerPointer(
      send,
      evaluate,
      '[role=dialog] button[aria-label="Xóa tìm kiếm"]',
    );
    const afterClear = await evaluate(`(()=>{
      const dialog = document.querySelector('[role=dialog]');
      const input = dialog.querySelector('input[type=search]');
      const checkboxes = dialog.querySelectorAll('[role=group] input[type=checkbox]');
      return {
        isOpen: Boolean(dialog),
        inputValue: input?.value,
        isFocused: document.activeElement === input,
        checkboxCount: checkboxes.length,
      };
    })()`);
    assert.equal(
      afterClear.isOpen,
      true,
      "dialog must remain open after clicking clear button",
    );
    assert.equal(
      afterClear.inputValue,
      "",
      "input value must be empty string after clearing",
    );
    assert.equal(
      afterClear.isFocused,
      true,
      "focus must return to search input after clearing",
    );
    assert.equal(
      afterClear.checkboxCount,
      21,
      "all 21 column options must be restored after clearing search",
    );

    assert.equal(
      await evaluate("document.querySelectorAll('colgroup col').length"),
      beforeClearCount,
    );
    assert.deepEqual(
      await evaluate(
        "Array.from(document.querySelectorAll('thead th')).map(e=>e.textContent)",
      ),
      beforeClearSelection,
    );
    await type("Tìm tên cột", "KHO");
    await key("Tab");
    await until(
      "document.activeElement?.getAttribute('aria-label')==='Xóa tìm kiếm'",
    );
    await key("Enter");
    await until(
      "document.querySelector('[role=dialog] input[type=search]').value===''&&document.activeElement===document.querySelector('[role=dialog] input[type=search]')",
    );
    assert.equal(
      await evaluate("document.querySelectorAll('colgroup col').length"),
      beforeClearCount,
    );
    assert.equal(
      await evaluate(
        "document.querySelectorAll('[role=dialog] input[type=checkbox]').length",
      ),
      21,
    );
    assert.deepEqual(
      await evaluate(
        "Array.from(document.querySelectorAll('thead th')).map(e=>e.textContent)",
      ),
      beforeClearSelection,
    );
    await key("Tab");
    assert.equal(
      await evaluate("document.activeElement?.type"),
      "checkbox",
      "keyboard can leave search after clear; no trap",
    );
    await snapshot("picker-search-unfocused");
    await click("Tất cả");
    assert.equal(
      await evaluate("document.querySelectorAll('colgroup col').length"),
      22,
    );
    await type("Tìm tên cột", "HÃNG VẬN CHUYỂN");
    await evaluate(
      `(()=>{const cb=document.querySelector('[role=dialog] input[type=checkbox]:not(:disabled)');if(cb){cb.click();}})()`,
    );
    await type("Tìm tên cột", "");
    assert.equal(
      await evaluate("document.querySelectorAll('colgroup col').length"),
      21,
      "unchecking column in search filter preserves all out-of-filter columns",
    );

    checks.step("RETAIL_COLUMNS_REQUIRED_TRACKING");
    for (const label of ["Tất cả", "Cơ bản", "Mặc định"]) {
      const selector =
        '[role=dialog] [aria-label="Chọn cấu hình cột"] button:nth-of-type(' +
        (["Tất cả", "Cơ bản", "Mặc định"].indexOf(label) + 1) +
        ")";
      await pickerPointer(send, evaluate, selector, "hover");
      await until(
        `document.querySelector(${JSON.stringify(selector)}).matches(':hover')`,
      );
      await inspectRetailColumnPicker(evaluate);
    }
    await pickerPointer(
      send,
      evaluate,
      '[role=dialog] [class*="columnChoices"]',
      "wheel",
    );
    await until(
      "(()=>{const e=document.querySelector('[role=dialog] [class*=columnChoices]');return e.scrollTop>0&&Math.abs(e.scrollTop+e.clientHeight-e.scrollHeight)<2;})()",
    );
    await snapshot("picker-scroll-bottom");
    await evaluate(
      "document.querySelector('[role=dialog] input[type=search]').focus();true",
    );
    await snapshot("picker-search-focused");
    await type("Tìm tên cột", "MÃ VẬN ĐƠN");
    assert.equal(
      await evaluate(
        "document.querySelector('[role=dialog] input[type=checkbox]').disabled",
      ),
      true,
      "required trackingCode checkbox is disabled",
    );
    assert.equal(
      await evaluate(
        "document.querySelector('[role=dialog] [class*=\"colPinnedBadge\"]')?.textContent?.trim()",
      ),
      "Cố định",
      "required trackingCode column displays 'Cố định' badge",
    );
    await type("Tìm tên cột", "");

    await click("Đã xong");
    await until("!document.querySelector('[role=dialog]')");
    assert.equal(
      await evaluate("document.activeElement.getAttribute('aria-label')"),
      "Tùy chỉnh cột hiển thị",
      "Closing via 'Đã xong' returns focus to trigger",
    );

    await click("Tùy chỉnh cột hiển thị");
    await until("!!document.querySelector('[role=dialog]')");
    await key("Escape");
    await until("!document.querySelector('[role=dialog]')");
    assert.equal(
      await evaluate("document.activeElement.getAttribute('aria-label')"),
      "Tùy chỉnh cột hiển thị",
      "Closing via Escape returns focus to trigger",
    );

    await click("Tùy chỉnh cột hiển thị");
    await until("!!document.querySelector('[role=dialog]')");
    await click("Đóng tùy chỉnh cột");
    await until("!document.querySelector('[role=dialog]')");
    assert.equal(
      await evaluate("document.activeElement.getAttribute('aria-label')"),
      "Tùy chỉnh cột hiển thị",
      "Closing via X button returns focus to trigger",
    );

    checks.step("RETAIL_COLUMNS_STICKY");
    await verifyRetailSticky({
      send,
      evaluate,
      until,
      click,
      key,
      viewports,
      origin: fixtureOrigin,
    });
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1024,
      height: 768,
      deviceScaleFactor: 1,
      mobile: false,
    });
    const sticky = await evaluate(
      `(()=>{const viewport=document.querySelector('table').parentElement,cell=document.querySelector('tbody td[data-column=trackingCode]');viewport.scrollLeft=600;const r=cell.getBoundingClientRect(),v=viewport.getBoundingClientRect();return{left:r.left- v.left,selectionWidth:document.querySelector('tbody td[data-column=selection]')?.getBoundingClientRect().width??0,width:r.width,opaque:getComputedStyle(cell).backgroundColor!=='rgba(0, 0, 0, 0)'};})()`,
    );
    assert.ok(Math.abs(sticky.left - sticky.selectionWidth) < 2);
    assert.equal(sticky.width, 184);
    assert.equal(sticky.opaque, true);
    await snapshot("horizontal-scroll");
    await evaluate(
      "document.querySelector('table').parentElement.scrollLeft=0;true",
    );
    await send("Emulation.clearDeviceMetricsOverride");
    checks.step("RETAIL_PAGINATION");
    await select("Số dòng mỗi trang", "5");
    await until(
      "document.querySelector('[data-read-state]').dataset.readState==='ready'&&document.querySelector('select[aria-label=\"Số dòng mỗi trang\"]').value==='5'",
    );
    await click("Trang sau");
    assert.equal(
      await evaluate("new URLSearchParams(location.search).get('page')"),
      "2",
    );
    await evaluate("window.__pageReloadMarker = 1; true");
    await send("Page.reload");
    await until(
      "window.__pageReloadMarker !== 1 && document.readyState === 'complete' && document.querySelector('[aria-current=page]')?.textContent === '2' && document.querySelector('[data-read-state]')?.dataset.readState === 'ready' && window.__retailFixture.events.some(e=>e.method==='list'&&e.query.page===2&&e.query.pageSize===5)",
    );
    checks.step("RETAIL_DETAIL_AND_CREATE_NATIVE_DIALOG");
    await until(
      "Boolean(document.querySelector('tbody button[aria-label^=\"Xem\"]'))",
    );
    await evaluate(
      "(()=>{const b=document.querySelector('tbody button[aria-label^=\"Xem\"]');if(!b||b.disabled)throw Error('DETAIL_TRIGGER_MISSING');b.focus();return true;})()",
    );
    await evaluate(
      "new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))",
    );
    await evaluate(
      "document.querySelector('tbody button[aria-label^=\"Xem\"]').click();true",
    );
    await until(
      "!!document.querySelector('dialog[open] [data-detail-state=ready]')",
    );
    assert.equal(
      await evaluate(
        "document.querySelectorAll('dialog[open] [role=dialog]').length",
      ),
      0,
    );
    await snapshot("detail");
    await key("Tab", true);
    assert.equal(
      await evaluate("!!document.activeElement.closest('dialog[open]')"),
      true,
    );
    await key("Tab");
    assert.equal(
      await evaluate("!!document.activeElement.closest('dialog[open]')"),
      true,
    );
    await key("Escape");
    await until("!document.querySelector('dialog[open]')");
    assert.equal(
      await evaluate(
        "document.activeElement.getAttribute('aria-label')?.startsWith('Xem')",
      ),
      true,
    );
    for (const [selector, name] of [
      ['button[data-retail-bulk-action="share"]', "Chia sẻ kiện hàng"],
      [
        'button[data-retail-bulk-action="customer"]',
        "Cập nhật khách hàng hàng loạt",
      ],
    ]) {
      assert.deepEqual(await actionAX(selector), {
        name,
        description:
          name === "Chia sẻ kiện hàng"
            ? "Chọn kiện hàng để cấu hình chia sẻ."
            : "Tính năng hàng loạt chưa khả dụng.",
        disabled: true,
      });
    }
    assert.equal(
      await evaluate("!!document.querySelector('dialog[open]')"),
      false,
    );
    await navigate(fixtureOrigin + "/fixture");
    await until(
      "document.querySelector('[data-retail-count]').textContent==='30 kiện lẻ'",
    );
    await click("Tùy chỉnh cột hiển thị");
    await click("Tất cả");
    await click("Đã xong");
    await verifyRetailNumeric({ send, evaluate, until, key, click });
    await evaluate(
      "(()=>{const b=document.querySelector('tbody button[aria-label^=\"Xem\"]');b.focus();b.click();return true;})()",
    );
    await until(
      "!!document.querySelector('dialog[open] [data-detail-state=ready]')",
    );
    assert.ok(
      await evaluate(
        "document.querySelector('dialog[open]').textContent.includes('¥1,234,567,890,123,456.78')",
      ),
    );
    assert.ok(
      await evaluate(
        "document.querySelector('dialog[open]').textContent.includes('Hãng ghi nhận:')",
      ),
    );
    assert.ok(
      await evaluate(
        "['Nhập kho gửi','Xuất kho gửi','Nhập kho nhận','Xuất kho nhận','Sản phẩm bổ sung'].every(label=>document.querySelector('dialog[open]').textContent.includes(label))",
      ),
    );
    await snapshot("detail-api-items");
    await key("Escape");
    await until("!document.querySelector('dialog[open]')");
    checks.step("RETAIL_EMPTY_AND_QUERY_VALIDATION");
    await type("Tìm kiếm kiện lẻ", "nothing-matches");
    await until(
      "document.querySelector('[data-retail-count]').textContent==='0 kiện lẻ'",
    );
    await snapshot("empty");
    await navigate(fixtureOrigin + "/fixture?status=bad");
    await until(
      "document.querySelector('[role=alert]')?.textContent.includes('URL không hợp lệ')",
    );
    await click("Đặt lại bộ lọc");
    await until(
      "document.querySelector('[data-retail-count]').textContent==='30 kiện lẻ'",
    );
    checks.step("RETAIL_API_ERROR_EMPTY_AND_ABORT");
    await navigate(fixtureOrigin + "/fixture?fixtureMode=error");
    await until(
      "document.querySelector('[data-read-state]').dataset.readState==='error'",
    );
    assert.ok(
      await evaluate(
        "document.querySelector('[role=alert]').textContent.includes('Không thể tải dữ liệu kiện hàng.')",
      ),
    );
    assert.equal(
      await evaluate("document.querySelectorAll('[data-package-id]').length"),
      0,
    );
    await snapshot("api-error");
    await click("Thử lại");
    await until(
      "window.__retailFixture.events.filter(e=>e.method==='list').length===2&&document.querySelector('[data-read-state]').dataset.readState==='error'",
    );
    await navigate(fixtureOrigin + "/fixture?fixtureMode=empty");
    await until(
      "!!document.querySelector('tbody td[colspan] [data-empty-state]')",
    );
    assert.equal(
      await evaluate(`(()=>{
      const e=document.querySelector('tbody td[colspan]');
      return e.colSpan===document.querySelector('table').tHead.rows[0].cells.length && getComputedStyle(e).borderRightWidth==='0px';
    })()`),
      true,
    );

    await until(
      "document.querySelector('[data-retail-count]').textContent==='0 kiện lẻ'",
    );
    assert.ok(
      await evaluate(
        "document.querySelector('table').textContent.includes('Chưa có kiện hàng')",
      ),
    );
    await snapshot("api-empty");
    await navigate(fixtureOrigin + "/fixture?fixtureMode=malformed");
    await until(
      "document.querySelector('[data-read-state]').dataset.readState==='error'",
    );
    assert.equal(
      await evaluate("document.querySelectorAll('[data-package-id]').length"),
      0,
    );
    await navigate(fixtureOrigin + "/fixture?fixtureMode=slow");
    await until(
      "document.querySelector('[data-read-state]').dataset.readState==='ready'",
    );
    await evaluate(
      "document.querySelector('#retail-tab-to_origin').click();true",
    );
    await until(
      "window.__retailFixture.events.some(e=>e.query?.stage==='TO_ORIGIN_WAREHOUSE')",
    );
    await evaluate(
      "document.querySelector('#retail-tab-at_origin').click();true",
    );
    await until(
      "document.querySelector('[data-read-state]').dataset.readState==='ready'&&document.querySelector('[data-retail-count]').textContent==='5 kiện lẻ'",
    );
    assert.ok(
      await evaluate("window.__retailFixture.events.some(e=>e.aborted)"),
    );
    assert.ok(
      await evaluate(
        "document.querySelector('tbody').textContent.includes('FIXTURE0001')",
      ),
    );
    checks.step("RETAIL_SHARED_EMPTY_STATES");
    for (const [path, title] of [
      ["/fixture?fixtureMode=empty", "Chưa có kiện hàng"],
      [
        "/fixture?fixtureMode=refresh&status=delivered",
        "Không có kiện hàng ở trạng thái này",
      ],
      ["/fixture?status=disputed", "Khiếu nại chưa được hỗ trợ"],
      ["/fixture?fixtureMode=error", "Chưa tải được danh sách"],
      ["/fixture?status=bad", "Bộ lọc chưa hợp lệ"],
      [
        "/fixture?status=delivered&search=missing-074&filters=" + dateFilter,
        "Không tìm thấy kiện hàng phù hợp",
      ],
    ]) {
      await navigate(fixtureOrigin + path);
      await until(
        `document.querySelector('[data-empty-state] h2')?.textContent===${JSON.stringify(title)}`,
      );
      if (title === "Không có kiện hàng ở trạng thái này") {
        assert.equal(
          await evaluate(
            "document.querySelectorAll('[data-empty-state] button,[data-empty-state] a').length",
          ),
          0,
          "stage empty has no replacement action",
        );
        assert.equal(
          await evaluate(
            "document.querySelector('[role=tab][aria-selected=true]').id",
          ),
          "retail-tab-delivered",
        );
        assert.equal(
          await evaluate("new URLSearchParams(location.search).get('status')"),
          "delivered",
        );
      }
      for (const [width, height] of viewports) {
        await send("Emulation.setDeviceMetricsOverride", {
          width,
          height,
          deviceScaleFactor: 1,
          mobile: false,
        });
        await verifyEmptyViewport({ evaluate });
      }
      await snapshot("shared-empty-" + title);
    }
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1024,
      height: 768,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await pickerPointer(send, evaluate, "[data-empty-state] button");
    await until(
      "!new URLSearchParams(location.search).has('search')&&new URLSearchParams(location.search).get('status')==='delivered'&&document.querySelector('[data-read-state]').dataset.readState==='ready'",
    );
    assert.equal(
      await evaluate("new URLSearchParams(location.search).has('filters')"),
      false,
      "Changing quick search retires the legacy filter parameter",
    );
    assert.equal(
      await evaluate(
        "window.__retailFixture.events.filter(e=>e.method==='list').length",
      ),
      2,
    );

    await navigate(fixtureOrigin + "/reference-sample");
    await until(
      "document.querySelector('[data-retail-count]').textContent==='6 kiện lẻ'",
    );
    const referenceCells = await evaluate(
      `(()=>{const keys=[...document.querySelectorAll('thead th')].map(th=>th.dataset.column);return [...document.querySelectorAll('tbody tr')].map(row=>Object.fromEntries(keys.map((key,i)=>[key,row.cells[i].textContent.trim()])));})()`,
    );
    assert.equal(referenceCells.length, SYNTHETIC_PACKAGES.length);
    for (const [index, source] of SYNTHETIC_PACKAGES.entries()) {
      const cny = (value) => `¥${Math.trunc(value).toLocaleString("zh-CN")}`;
      const expected = {
        productName: source.productName,
        originWarehouseDate: source.originWarehouseDate ?? "—",
        originWarehouseExportDate: source.originWarehouseExportDate ?? "—",
        destWarehouseDate: source.destWarehouseDate ?? "—",
        destWarehouseExportDate: source.destWarehouseExportDate ?? "—",
        weightKg: String(Math.trunc(source.weightKg)),
        freightUnitPrice: cny(source.unitPriceCNY),
        domesticShipCNY:
          source.domesticShipCNY > 0 ? cny(source.domesticShipCNY) : "—",
        valueCNY: cny(source.valueCNY),
        packageCount: String(source.packageCount),
        itemCount: String(source.itemCount),
        hasInsurance: source.hasInsurance ? "✓" : "—",
        hasInspection: source.hasInspection ? "✓" : "—",
        hasWoodenCrate: source.hasWoodenCrate ? "✓" : "—",
        hasBubbleWrap: source.hasBubbleWrap ? "✓" : "—",
        status:
          source.status === "disputed" ? "Chưa xác định" : source.statusText,
        totalAmountVND:
          source.totalAmountVND === undefined
            ? "—"
            : Math.trunc(source.totalAmountVND).toLocaleString("vi-VN") + "đ",
      };
      for (const [key, value] of Object.entries(expected))
        assert.equal(
          referenceCells[index][key],
          value,
          `reference source row ${index} ${key}`,
        );
    }
    for (const [label, field] of [
      ["Đóng gỗ", "hasWoodenCrate"],
      ["Bọt khí", "hasBubbleWrap"],
    ]) {
      assert.equal(
        await evaluate(
          `document.querySelectorAll('tbody [aria-label="${label}"]').length`,
        ),
        SYNTHETIC_PACKAGES.filter((p) => p[field]).length,
      );
      assert.equal(
        await evaluate(
          `document.querySelectorAll('tbody [aria-label="Không ${label.toLowerCase()}"]').length`,
        ),
        SYNTHETIC_PACKAGES.filter((p) => !p[field]).length,
      );
    }
    const badgeColors = [];
    for (let index = 0; index < referenceCells.length; index++) {
      const selector = `tbody tr[data-package-id]:nth-of-type(${index + 1}) [class*="statusBadge"]`;
      const badge = await evaluate(browserContrastExpression(selector));
      assert.ok(
        badge.ratio >= 4.5,
        `Status text contrast for ${referenceCells[index].status}`,
      );
      assert.ok(parseFloat(badge.height) >= 16, "Status badge height");
      badgeColors.push({
        status: referenceCells[index].status,
        background: badge.backgroundColor,
        ratio: badge.ratio,
        height: badge.height,
      });
    }
    assert.ok(
      new Set(badgeColors.map(({ background }) => background)).size >= 5,
    );
    console.log("RETAIL_STATUS_BADGES_PASS", JSON.stringify(badgeColors));
    await snapshot("reference-sample");

    // =========================================================================
    // NEXORA-080 Task 04: Retail Package List Assignment Integration (INT01-INT12)
    // =========================================================================
    checks.step("RETAIL_ASSIGNMENT_INTEGRATION");
    const selectPickerCustomer = async (searchText, customerId) => {
      await until(
        "!!document.querySelector('dialog[open] input[role=\"combobox\"]')",
      );
      const inputSel = "dialog[open] input[role='combobox']";
      await pickerPointer(send, evaluate, inputSel);
      await until("!!document.querySelector('[role=\"listbox\"]')");
      await evaluate(`(()=>{
        const el=document.querySelector(${JSON.stringify(inputSel)});
        const desc=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value');
        desc.set.call(el,${JSON.stringify(searchText)});
        el.dispatchEvent(new Event('input',{bubbles:true}));
        return true;
      })()`);
      const optSel = `[data-customer-id="${customerId}"]`;
      await until(`!!document.querySelector(${JSON.stringify(optSel)})`);
      await pickerPointer(send, evaluate, optSel);
    };
    const clickDialogButton = async (label) => {
      await evaluate(`(()=>{
        const b=[...document.querySelectorAll('dialog[open] button')].find(x=>x.textContent.trim()===${JSON.stringify(label)});
        if(!b) throw Error('Missing dialog button: '+${JSON.stringify(label)});
        b.click();
        return true;
      })()`);
    };

    // INT01 + INT02 + INT04 + INT11 (Desktop Assign -> Focus -> Query Preserved -> Reassign -> Cancel Focus)
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    });
    const row0Id = "00000000-0000-4000-8000-000000000100";
    const row1Id = "00000000-0000-4000-8000-000000000101";
    const row2Id = "00000000-0000-4000-8000-000000000102";
    const row0Prefix = `tbody tr[data-package-id="${row0Id}"]`;
    const row1Prefix = `tbody tr[data-package-id="${row1Id}"]`;
    const row2Prefix = `tbody tr[data-package-id="${row2Id}"]`;
    const listCountExpr =
      "window.__retailFixture.events.filter(e=>e.method==='list').length";
    const getCountExpr =
      "window.__retailFixture.events.filter(e=>e.method==='get').length";
    const postCountExpr = "window.__retailFixture.assignmentCalls.length";
    let previousAssignmentCalls = 0;
    const readyExpr =
      "document.querySelector('[data-read-state]')?.dataset.readState==='ready'";
    const successCountExpr =
      "[...document.querySelectorAll('[data-toast-message]')].filter(e=>/(Gắn|Cập nhật) khách hàng thành công/.test(e.textContent)).length";
    const lan = "00000000-0000-4000-8000-000000000125";
    const long = "00000000-0000-4000-8000-000000000126";
    const assignRow0Sel = `${row0Prefix} [data-column=customer] button`;
    const linkedSearchTrigger = `${row1Prefix} [data-column=customer] button[aria-label^="Thay đổi khách hàng"]`;
    const f09Fixture =
      fixtureOrigin + "/fixture?fixtureMode=assignment&pageSize=10&status=all";
    await navigate(f09Fixture + "&search=FIXTURE");
    const triggerReady = (selector) =>
      until(
        `${readyExpr} && document.querySelector(${JSON.stringify(selector)})?.disabled===false`,
      );
    await triggerReady(assignRow0Sel);
    const draft = (values, revertWhenLocked = false) =>
      evaluate(`(() => {
      const input = document.querySelector('input[aria-label="Tìm kiếm kiện lẻ"]');
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      const enter = (value) => {
        set.call(input,value);
        input.dispatchEvent(new Event("input",{bubbles:true}));
      };
      const trigger = document.querySelector(${JSON.stringify(assignRow0Sel)});
      const original = input.value;
      const query = location.search;
      const proof = ${revertWhenLocked} ? new Promise(resolve => {
        const observer = new MutationObserver(() => {
          if (!trigger.disabled) return;
          observer.disconnect();
          clearTimeout(timeout);
          const blocked = !document.querySelector('dialog[open]');
          const unchangedQuery = location.search === query;
          enter(original);
          resolve({blocked, unchangedQuery});
        });
        const timeout = setTimeout(() => {observer.disconnect();resolve(null);}, 2000);
        observer.observe(trigger, {attributes:true,attributeFilter:['disabled']});
      }) : null;
      for (const value of ${JSON.stringify(values)}) enter(value);
      if (${revertWhenLocked}) trigger.click();
      return proof;
    })()`);
    const selectedCount = (total) =>
      until(
        `Number(document.querySelector('[data-retail-selected-count]')?.dataset.retailSelectedCount ?? 0)===${total}`,
      );
    const chooseRow = (row) =>
      pickerPointer(send, evaluate, `${row} [data-column=selection] input`);
    const seeEditor = async (selector, label, tracking) => {
      await triggerReady(selector);
      await pickerPointer(send, evaluate, selector);
      await until(`document.querySelector('dialog[open]')?.getAttribute('aria-label')===${JSON.stringify(label)} &&
        document.querySelector('dialog[open] dl')?.textContent.includes(${JSON.stringify(tracking)})`);
      assert.equal(
        await evaluate(
          "document.querySelector('dialog[open] button[type=submit]').disabled",
        ),
        true,
      );
      await clickDialogButton("Hủy");
      await until("!document.querySelector('dialog[open]')");
    };
    await chooseRow(row0Prefix);
    await selectedCount(1);
    const beforeDraftReads = await evaluate(listCountExpr);
    const beforeDraftGets = await evaluate(getCountExpr);
    assert.deepEqual(await draft(["FIXTURE-A"], true), {
      blocked: true,
      unchangedQuery: true,
    });
    await triggerReady(assignRow0Sel);
    await selectedCount(1);
    await chooseRow(row1Prefix);
    await selectedCount(2);
    await seeEditor(assignRow0Sel, "Gắn khách hàng", "FIXTURE0000");
    await draft(["FIXTURE-A", "FIXTURE-B", "FIXTURE"]);
    await seeEditor(linkedSearchTrigger, "Thay đổi khách hàng", "FIXTURE0001");
    await selectedCount(2);
    assert.equal(await evaluate(listCountExpr), beforeDraftReads);
    assert.equal(await evaluate(getCountExpr), beforeDraftGets);
    assert.equal(await evaluate(postCountExpr), 0);

    await type("Tìm kiếm kiện lẻ", "FIXTURE0001");
    await key("Enter");
    await until(
      "new URLSearchParams(location.search).get('search')==='FIXTURE0001'",
    );
    await triggerReady(linkedSearchTrigger);
    await until(`!document.querySelector(${JSON.stringify(row0Prefix)})`);
    await selectedCount(0);
    await seeEditor(linkedSearchTrigger, "Thay đổi khách hàng", "FIXTURE0001");
    assert.equal(await evaluate(postCountExpr), 0);
    console.log(
      "RETAIL_ASSIGNMENT_SEARCH_REVERT_PASS linked/unlinked; zero shipment writes",
    );

    await navigate(f09Fixture);
    await triggerReady(assignRow0Sel);
    const pickerHttpBeforeInt01 = pickerHttpRequests.length;
    await pickerPointer(send, evaluate, assignRow0Sel);
    await until(
      "document.querySelector('dialog[open]')?.getAttribute('aria-label')==='Gắn khách hàng'",
    );
    assert.equal(
      await evaluate(
        "document.querySelector('dialog[open] button[type=submit]').disabled",
      ),
      true,
      "INT01 submit disabled before customer selection",
    );
    await selectPickerCustomer(
      "Nguyễn Thị Lan",
      "00000000-0000-4000-8000-000000000125",
    );
    await until(
      "!document.querySelector('dialog[open] button[type=submit]').disabled",
    );
    const listBeforeInt01 = await evaluate(
      "window.__retailFixture.events.filter(e=>e.method==='list').length",
    );
    await clickDialogButton("Gắn khách hàng");
    await until("!document.querySelector('dialog[open]')");
    await until(
      `document.querySelector('${row0Prefix} [data-column=customer]').textContent.includes('Nguyễn Thị Lan')`,
    );
    assert.deepEqual(
      await evaluate("window.__retailFixture.assignmentCalls[0]"),
      {
        customerId: lan,
        shipments: [{ id: row0Id, expectedCustomerId: null }],
        confirmReassignment: false,
      },
    );
    const listAfterInt01 = await evaluate(
      "window.__retailFixture.events.filter(e=>e.method==='list').length",
    );
    assert.equal(
      listAfterInt01 - listBeforeInt01,
      1,
      "INT07 exact single list refresh after StrictMode receipt",
    );
    assert.equal(
      await evaluate("document.activeElement?.id"),
      "retail-packages-heading",
      "INT04 confirmed close returns focus to stable heading",
    );
    assert.ok(
      pickerHttpRequests
        .slice(pickerHttpBeforeInt01)
        .some(
          (req) =>
            req.status === "ACTIVE" && req.pageSize === 20 && req.page === 1,
        ),
      "INT01 production CustomerPicker uses real GET /api/customers HTTP contract",
    );

    // INT02: Reassign row 2 (linked to KH000125) -> requires comparison & checkbox
    const pencilRow1Sel = `${row1Prefix} [data-column=customer] button[aria-label^='Thay đổi khách hàng']`;
    await evaluate(
      `document.querySelector(${JSON.stringify(pencilRow1Sel)}).focus();true`,
    );
    await pickerPointer(send, evaluate, pencilRow1Sel);
    await until(
      "document.querySelector('dialog[open]')?.getAttribute('aria-label')==='Thay đổi khách hàng'",
    );
    await selectPickerCustomer(
      "Trần Hoàng Long",
      "00000000-0000-4000-8000-000000000126",
    );
    await until(
      "document.querySelector('dialog[open]').textContent.includes('Khách hàng mới')",
    );
    assert.equal(
      await evaluate(
        "document.querySelector('dialog[open] button[type=submit]').disabled",
      ),
      true,
      "INT02 submit blocked before confirmation",
    );
    await evaluate(
      "document.querySelector('dialog[open] input[type=checkbox]').click();true",
    );
    await until(
      "!document.querySelector('dialog[open] button[type=submit]').disabled",
    );
    await clickDialogButton("Thay đổi khách hàng");
    await until("!document.querySelector('dialog[open]')");
    await until(
      `document.querySelector('${row1Prefix} [data-column=customer]').textContent.includes('Trần Hoàng Long')`,
    );

    assert.deepEqual(
      await evaluate("window.__retailFixture.assignmentCalls[1]"),
      {
        customerId: long,
        shipments: [{ id: row1Id, expectedCustomerId: lan }],
        confirmReassignment: true,
      },
    );

    // INT04: Cancel returns focus to usable original trigger + Busy refuses Escape
    await evaluate(
      `document.querySelector(${JSON.stringify(pencilRow1Sel)}).focus();true`,
    );
    await pickerPointer(send, evaluate, pencilRow1Sel);
    await until("!!document.querySelector('dialog[open]')");
    await clickDialogButton("Hủy");
    await until("!document.querySelector('dialog[open]')");
    assert.equal(
      await evaluate(
        `document.activeElement===document.querySelector(${JSON.stringify(pencilRow1Sel)})`,
      ),
      true,
      "INT04 cancel returns focus to original trigger",
    );

    // Busy dismissal blocked during held assignCustomer
    await pickerPointer(send, evaluate, pencilRow1Sel);
    await until("!!document.querySelector('dialog[open]')");
    await selectPickerCustomer(
      "Phạm Minh Anh",
      "00000000-0000-4000-8000-000000000127",
    );
    await evaluate(
      "document.querySelector('dialog[open] input[type=checkbox]').click();true",
    );
    await until(
      "!document.querySelector('dialog[open] button[type=submit]').disabled",
    );
    await evaluate("window.__retailFixture.setHoldAssignment(true);true");
    await clickDialogButton("Thay đổi khách hàng");
    await until(
      "document.querySelector('dialog[open] [data-assignment-busy=\"true\"]')!==null",
    );
    await key("Escape");
    await delay(80);
    assert.equal(
      await evaluate("!!document.querySelector('dialog[open]')"),
      true,
      "INT04 Escape must not close modal while busy",
    );
    await evaluate("window.__retailFixture.releaseAssignment();true");
    await until("!document.querySelector('dialog[open]')");
    await until(
      `document.querySelector('${row1Prefix} [data-column=customer]').textContent.includes('Phạm Minh Anh')`,
    );

    // INT03 (Mobile 390x844 assign trigger without simultaneous detail) & INT11 query preserved
    await send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: false,
    });
    const mobileCard5Sel =
      '[data-mobile-shipment]:has(button[aria-label="Xem chi tiết kiện hàng FIXTURE0005"])';
    const mobileAssignSel = `${mobileCard5Sel} [data-mobile-customer] button`;
    await pickerPointer(send, evaluate, mobileAssignSel);
    await until(
      "document.querySelector('dialog[open]')?.getAttribute('aria-label')==='Gắn khách hàng'",
    );
    assert.equal(
      await evaluate("!!document.querySelector('[data-detail-state]')"),
      false,
      "INT03/INT12 mobile assign must not open detail drawer simultaneously",
    );
    await selectPickerCustomer(
      "Nguyễn Thị Lan",
      "00000000-0000-4000-8000-000000000125",
    );
    await clickDialogButton("Gắn khách hàng");
    await until("!document.querySelector('dialog[open]')");
    await until(
      `document.querySelector(${JSON.stringify(mobileCard5Sel + " [data-mobile-customer]")}).textContent.includes('Nguyễn Thị Lan')`,
    );
    assert.equal(
      await evaluate("new URLSearchParams(location.search).get('pageSize')"),
      "10",
      "INT11 assignment refresh preserves query parameters",
    );

    // INT05 + INT06 + INT08 + INT09 + INT10 + INT12 on desktop
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    });
    // INT05 invalid projections (3 mismatch states render Chưa xác minh được khách hàng, 0 triggers/links/menus)
    await evaluate(
      "window.__retailFixture.setCorruptRows(true);window.scrollTo(0, 0);true",
    );
    await click("Làm mới dữ liệu");
    await until(
      "document.querySelectorAll('tbody [data-customer-projection=\"inconsistent\"]').length===3",
    );
    assert.deepEqual(
      await evaluate(`(()=>{
        const bad=[2,3,4].map(i=>document.querySelectorAll('tbody tr[data-package-id] [data-column=customer]')[i]);
        return bad.map(td=>({
          text:td.textContent.trim(),
          links:td.querySelectorAll('a').length,
          buttons:td.querySelectorAll('button').length,
        }));
      })()`),
      [
        { text: "Chưa xác minh được khách hàng", links: 0, buttons: 0 },
        { text: "Chưa xác minh được khách hàng", links: 0, buttons: 0 },
        { text: "Chưa xác minh được khách hàng", links: 0, buttons: 0 },
      ],
      "INT05 corrupt projections must never show Chưa liên kết, customer links, or triggers",
    );
    await evaluate("window.__retailFixture.setCorruptRows(false);true");

    // INT06 pending search immediately disables triggers
    await click("Làm mới dữ liệu");
    await until(
      `${readyExpr} && document.querySelectorAll('[data-customer-projection="inconsistent"]').length===0 &&
        document.querySelector('${row2Prefix} [data-column=customer] button')?.disabled===false`,
    );
    const pendingSearchTrigger = `${row2Prefix} [data-column=customer] button`;
    await evaluate(`(()=>{
      const button=document.querySelector(${JSON.stringify(pendingSearchTrigger)});
      const query=location.search;
      const calls=${listCountExpr};
      window.__retailPendingSearchProof=new Promise(resolve=>{
        const observer=new MutationObserver(()=>{
          if(!button.disabled)return;
          observer.disconnect();
          clearTimeout(timeout);
          resolve({present:button.isConnected, sameQuery:location.search===query, noRead:${listCountExpr}===calls});
        });
        const timeout=setTimeout(()=>{observer.disconnect();resolve(null);},2000);
        observer.observe(button,{attributes:true,attributeFilter:['disabled']});
      });
      return true;
    })()`);
    await type("Tìm kiếm kiện lẻ", "FIXTURE");
    assert.deepEqual(
      await evaluate("window.__retailPendingSearchProof"),
      { present: true, sameQuery: true, noRead: true },
      "INT06 the accepted trigger is disabled before the draft commits or requests data",
    );
    await evaluate(`(()=>{
      const el=document.querySelector('input[aria-label="Tìm kiếm kiện lẻ"]');
      const desc=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value');
      desc.set.call(el,'');
      el.dispatchEvent(new Event('input',{bubbles:true}));
      return true;
    })()`);
    await key("Enter");
    await until(
      `document.querySelector('${row2Prefix} [data-column=customer] button')?.disabled === false`,
    );

    const refreshPostCount = await evaluate(postCountExpr);
    const refreshListCount = await evaluate(listCountExpr);
    const refreshAttempt = await evaluate(`(() => {
      const trigger = document.querySelector(${JSON.stringify(assignRow0Sel)});
      const before = {enabled: !trigger.disabled, ready: ${readyExpr}};
      window.__retailFixture.hold();
      document.querySelector('button[aria-label="Làm mới dữ liệu"]').click();
      const atAttempt = {enabled: !trigger.disabled, ready: ${readyExpr}};
      trigger.click();
      return {before, atAttempt, opened:!!document.querySelector('dialog[open]')};
    })()`);
    assert.deepEqual(refreshAttempt, {
      before: { enabled: true, ready: true },
      atAttempt: { enabled: true, ready: true },
      opened: false,
    });
    await until(
      `${listCountExpr} > ${refreshListCount} && (document.querySelector(${JSON.stringify(assignRow0Sel)})?.disabled ?? true)`,
    );
    assert.equal(await evaluate(postCountExpr), refreshPostCount);
    await evaluate("window.__retailFixture.release();true");
    await until(
      `${readyExpr} && document.querySelector(${JSON.stringify(assignRow0Sel)})?.disabled === false`,
    );

    // INT08 conflict keeps open modal, updates authoritative current customer, resets confirmation, refreshes list
    await pickerPointer(send, evaluate, pencilRow1Sel);
    await until("!!document.querySelector('dialog[open]')");
    await selectPickerCustomer(
      "Nguyễn Thị Lan",
      "00000000-0000-4000-8000-000000000125",
    );
    await evaluate(
      "document.querySelector('dialog[open] input[type=checkbox]').click();true",
    );
    await evaluate("window.__retailFixture.fail(true);true");
    await evaluate(
      "window.__retailFixture.setNextAssignmentOutcome('conflict-reassigned-to-b');true",
    );
    await clickDialogButton("Thay đổi khách hàng");
    await until(
      "document.querySelector('dialog[open] [role=alert]')?.textContent.includes('đã thay đổi') && document.querySelector('dialog[open]').textContent.includes('Trần Hoàng Long') && document.querySelector('dialog[open] input[type=checkbox]')?.checked===false",
    );
    await until(
      "document.querySelector('[data-read-state]')?.dataset.readState==='error'",
    );
    assert.equal(
      await evaluate(`(() => {
      const dialog = document.querySelector('dialog[open]');
      return !!dialog && dialog.textContent.includes("Trần Hoàng Long") &&
        !dialog.querySelector('[role=combobox]').disabled &&
        !dialog.querySelector('input[type=checkbox]').checked &&
        dialog.querySelector('button[type=submit]').disabled;
    })()`),
      true,
      "INT08 ordinary read failure retains authoritative editor",
    );
    await evaluate("window.__retailFixture.fail(false);true");
    await key("Escape");
    await until("!document.querySelector('dialog[open]')");
    assert.equal(
      await evaluate(
        `document.querySelector(${JSON.stringify(pencilRow1Sel)}).disabled`,
      ),
      true,
      "INT08 failed list refresh leaves retained-row triggers disabled until recovered",
    );
    await click("Làm mới dữ liệu");
    await until(
      "document.querySelector('[data-read-state]')?.dataset.readState==='ready'",
    );

    // INT09 target observed after a lost response settles with one detail read.
    await pickerPointer(send, evaluate, pencilRow1Sel);
    await until("!!document.querySelector('dialog[open]')");
    await selectPickerCustomer(
      "Phạm Minh Anh",
      "00000000-0000-4000-8000-000000000127",
    );
    await evaluate(
      "document.querySelector('dialog[open] input[type=checkbox]').click();true",
    );
    await evaluate(
      "window.__retailFixture.setNextAssignmentOutcome('network-unknown-applied');true",
    );
    const assignsBeforeInt09 = await evaluate(
      "window.__retailFixture.assignmentCalls.length",
    );
    const readsBeforeInt09 = await evaluate(getCountExpr);
    const toastBeforeInt09 = await evaluate(successCountExpr);
    const listBeforeInt09 = await evaluate(listCountExpr);
    await clickDialogButton("Thay đổi khách hàng");
    await until(`!document.querySelector('dialog[open]') && ${listCountExpr} === ${listBeforeInt09 + 1} && ${readyExpr} &&
      document.querySelector(${JSON.stringify(row1Prefix + " [data-column=customer]")})?.textContent.includes('Phạm Minh Anh')`);
    assert.equal(await evaluate(getCountExpr), readsBeforeInt09 + 1);
    assert.equal(await evaluate(postCountExpr), assignsBeforeInt09 + 1);
    assert.equal(await evaluate(successCountExpr), toastBeforeInt09);
    assert.equal(
      await evaluate(
        "!!document.querySelector('[data-assignment-notice=unresolved]')",
      ),
      false,
    );

    // INT10 confirmed write, unavailable detail and Shipment-local retry.
    const row2AssignSel = `${row2Prefix} [data-column=customer] button`;
    await pickerPointer(send, evaluate, row2AssignSel);
    await until("!!document.querySelector('dialog[open]')");
    await selectPickerCustomer(
      "Nguyễn Thị Lan",
      "00000000-0000-4000-8000-000000000125",
    );
    await evaluate("window.__retailFixture.setNextGetOutcome('404');true");
    await clickDialogButton("Gắn khách hàng");
    await until(
      "document.querySelector('dialog[open] [data-assignment-mode=\"recovery\"]')!==null && [...document.querySelectorAll('dialog[open] button')].some(b=>b.textContent.trim()==='Tải lại dữ liệu')",
    );
    await clickDialogButton("Đóng");
    await until(
      `!document.querySelector('dialog[open]') && document.querySelector(${JSON.stringify(row2AssignSel)})?.textContent.includes('Kiểm tra cập nhật')`,
    );
    assert.equal(
      await evaluate(
        "!!document.querySelector('[data-assignment-notice=unresolved]')",
      ),
      false,
    );
    await pickerPointer(send, evaluate, pencilRow1Sel);
    await until(
      "!!document.querySelector('dialog[open] [data-assignment-mode=reassign]')",
    );
    await key("Escape");
    await until("!document.querySelector('dialog[open]')");
    // INT12 detail and assignment remain mutually exclusive.
    await pickerPointer(
      send,
      evaluate,
      `${row0Prefix} [data-column=actions] button:first-of-type`,
    );
    await until(
      "!!document.querySelector('dialog[open] [data-detail-state=ready]')",
    );
    assert.equal(
      await evaluate(
        `document.querySelector(${JSON.stringify(row2AssignSel)}).disabled`,
      ),
      true,
      "INT12 open detail drawer blocks assignment resume",
    );
    await key("Escape");
    await until("!document.querySelector('dialog[open]')");
    await pickerPointer(send, evaluate, row2AssignSel);
    await until(
      `!!document.querySelector('dialog[open] [data-assignment-mode="recovery"]')`,
    );
    await clickDialogButton("Tải lại dữ liệu");
    await until("!document.querySelector('dialog[open]')");

    // INT10 list authorization denial fails closed + INT12 workspace epoch isolation
    previousAssignmentCalls += await evaluate(postCountExpr);
    await navigate(
      fixtureOrigin + "/fixture?fixtureMode=assignment&pageSize=10&status=all",
    );
    await until(
      "document.querySelectorAll('tbody [data-package-id]').length===10",
    );
    await evaluate(
      `document.querySelector(${JSON.stringify(assignRow0Sel)}).focus();true`,
    );
    await pickerPointer(send, evaluate, assignRow0Sel);
    await until("!!document.querySelector('dialog[open]')");
    await evaluate(
      "window.__epochHeading = document.querySelector('#retail-packages-heading'); true",
    );
    async function replaceWorkspace() {
      const before = await evaluate(
        `({lists:${listCountExpr},tick: document.querySelector('[data-retail-fixture]').dataset.fixtureEpochTick})`,
      );
      await evaluate("window.__retailFixture.bumpWorkspaceEpoch();true");
      await until(
        `${listCountExpr} > ${before.lists} && ${readyExpr} && !document.querySelector('dialog[open]')`,
      );
      assert.equal(
        await evaluate(
          "window.__epochHeading === document.querySelector('#retail-packages-heading')",
        ),
        true,
      );
      assert.equal(
        await evaluate(
          "Number(document.querySelector('[data-retail-fixture]').dataset.fixtureEpochTick)",
        ),
        Number(before.tick) + 1,
      );
      assert.equal(
        await evaluate(
          `document.activeElement===document.querySelector(${JSON.stringify(assignRow0Sel)})`,
        ),
        false,
      );
    }
    await replaceWorkspace();

    await pickerPointer(send, evaluate, assignRow0Sel);
    await selectPickerCustomer("Nguyễn Thị Lan", lan);
    await evaluate("window.__retailFixture.setHoldAssignment(true);true");
    const beforeOldPost = await evaluate(postCountExpr);
    await clickDialogButton("Gắn khách hàng");
    await until(`${postCountExpr} === ${beforeOldPost + 1}`);
    await replaceWorkspace();
    await pickerPointer(send, evaluate, assignRow0Sel);
    await selectPickerCustomer("Trần Hoàng Long", long);
    const oldSettlementCounts = await evaluate(
      `({list:${listCountExpr}, get:${getCountExpr}, post:${postCountExpr}, toast:${successCountExpr}, settled:window.__retailFixture.assignmentSettlements})`,
    );
    await evaluate("window.__retailFixture.releaseAssignment();true");
    await until(
      `window.__retailFixture.assignmentSettlements === ${oldSettlementCounts.settled + 1}`,
    );
    await evaluate(
      "new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))",
    );
    assert.deepEqual(
      await evaluate(
        `({list:${listCountExpr},get:${getCountExpr},post:${postCountExpr},toast:${successCountExpr}})`,
      ),
      {
        list: oldSettlementCounts.list,
        get: oldSettlementCounts.get,
        post: oldSettlementCounts.post,
        toast: oldSettlementCounts.toast,
      },
    );
    assert.equal(
      await evaluate(
        "document.querySelector('dialog[open] input[role=combobox]')?.value.includes('Trần Hoàng Long')",
      ),
      true,
    );
    assert.equal(
      await evaluate(
        `document.activeElement===document.querySelector(${JSON.stringify(assignRow0Sel)})`,
      ),
      false,
    );
    await clickDialogButton("Hủy");
    await until("!document.querySelector('dialog[open]')");

    // Settled POST 401 -> auth notice after close
    await pickerPointer(send, evaluate, assignRow0Sel);
    await until("!!document.querySelector('dialog[open]')");
    await selectPickerCustomer(
      "Nguyễn Thị Lan",
      "00000000-0000-4000-8000-000000000125",
    );
    await evaluate(
      "window.__retailFixture.setNextAssignmentOutcome('unauthorized-401');true",
    );
    await clickDialogButton("Gắn khách hàng");
    await until(
      "!!document.querySelector('dialog[open] [role=alert]') && !!document.querySelector('dialog[open] [data-assignment-mode=\"recovery\"]')",
    );
    await clickDialogButton("Đóng");
    await until(
      "!document.querySelector('dialog[open]') && !!document.querySelector('[data-assignment-notice=\"auth\"]')",
    );
    assert.match(
      await evaluate(
        "document.querySelector('[data-assignment-notice=auth]').textContent",
      ),
      /Cần xác thực lại trước khi tiếp tục/,
    );
    // Reload clean epoch -> test list authorization denial closing open modal, then POST 403 forbidden notice
    previousAssignmentCalls += await evaluate(postCountExpr);
    await navigate(
      fixtureOrigin + "/fixture?fixtureMode=assignment&pageSize=10&status=all",
    );
    await until(
      "document.querySelectorAll('tbody [data-package-id]').length===10",
    );
    await pickerPointer(send, evaluate, assignRow0Sel);
    await selectPickerCustomer("Nguyễn Thị Lan", lan);
    await until(
      "!document.querySelector('dialog[open] button[type=submit]').disabled",
    );
    const beforeDenial = await evaluate(postCountExpr);
    await evaluate(
      "window.__savedDeniedDialog = document.querySelector('dialog[open]'); true",
    );
    const deniedShellExpr = `(() => {
      const dialog = document.querySelector('dialog[open]');
      return dialog === window.__savedDeniedDialog &&
        !!dialog.querySelector('[data-assignment-mode=recovery]') &&
        !dialog.querySelector('dl, [role=combobox], input[type=checkbox], button[type=submit]') &&
        !dialog.textContent.includes('Nguyễn Thị Lan') &&
        ![...dialog.querySelectorAll('button')].some(b=>['Tải lại dữ liệu','Đã kiểm tra'].includes(b.textContent.trim()));
    })()`;
    await evaluate("window.__retailFixture.fail('denied');true");
    await click("Làm mới dữ liệu");
    await until(deniedShellExpr);
    for (const failure of ["transport", false]) {
      const listBefore = await evaluate(listCountExpr);
      await evaluate(
        `window.__retailFixture.hold();window.__retailFixture.fail(${JSON.stringify(failure)});true`,
      );
      await click("Làm mới dữ liệu");
      await until(`${listCountExpr} === ${listBefore + 1}`);
      assert.equal(await evaluate(deniedShellExpr), true);
      assert.equal(await evaluate(postCountExpr), beforeDenial);
      await evaluate("window.__retailFixture.release();true");
      if (failure) {
        await until(
          "document.querySelector('[data-read-state]')?.dataset.readState==='error'",
        );
        assert.equal(await evaluate(deniedShellExpr), true);
      } else {
        await until(
          `${readyExpr} && document.querySelector('dialog[open] input[role=combobox]')?.value.includes('Nguyễn Thị Lan') && !document.querySelector('dialog[open] button[type=submit]').disabled`,
        );
      }
    }
    assert.equal(await evaluate(postCountExpr), beforeDenial);
    // A denied owner must not fence the next authorized workspace.
    await evaluate(
      "window.__epochHeading = document.querySelector('#retail-packages-heading');window.__retailFixture.fail('denied');true",
    );
    await click("Làm mới dữ liệu");
    await until(deniedShellExpr);
    await evaluate("window.__retailFixture.fail(false);true");
    await replaceWorkspace();
    await until(
      `!document.querySelector(${JSON.stringify(assignRow0Sel)}).disabled`,
    );
    // Settled POST 403 -> denied notice, no fake resume, triggers remain blocked
    await pickerPointer(send, evaluate, assignRow0Sel);
    await until("!!document.querySelector('dialog[open]')");
    await selectPickerCustomer(
      "Nguyễn Thị Lan",
      "00000000-0000-4000-8000-000000000125",
    );
    const beforeForbiddenList = await evaluate(listCountExpr);
    await evaluate(
      "window.__retailFixture.setNextAssignmentOutcome('forbidden-403');true",
    );
    await clickDialogButton("Gắn khách hàng");
    await until(
      "document.querySelector('dialog[open] [role=alert]')?.textContent.includes('từ chối')",
    );
    await until(
      `${listCountExpr} === ${beforeForbiddenList + 1} && ${readyExpr}`,
    );
    await clickDialogButton("Hủy");
    await until(
      `!document.querySelector('dialog[open]') && !!document.querySelector('[data-assignment-notice="forbidden"]') && document.querySelector('${row0Prefix} [data-column=customer] button').disabled`,
    );
    await until(readyExpr);
    assert.equal(
      await evaluate(
        `document.querySelector(${JSON.stringify(assignRow0Sel)}).disabled`,
      ),
      true,
    );
    assert.equal(
      await evaluate(
        "!!document.querySelector('[data-assignment-notice=unresolved]')",
      ),
      false,
    );
    // A fresh assignment fixture for each variation gives the same initial A.
    observingReceiptCases = true;
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    });
    const third = "00000000-0000-4000-8000-000000000127";
    const tracking = FIXTURE_DETAILS.find(
      ({ id }) => id === row1Id,
    ).trackingCode;
    const receiptQuery = new URLSearchParams({
      fixtureMode: "assignment",
      search: tracking,
      pageSize: "10",
      status: "all",
    });
    const receiptTrace = "window.__retailFixture.receiptTrace";
    const rowCustomer = `document.querySelector('${row1Prefix} [data-column=customer]')?.textContent`;
    for (const scenario of ["control", "epoch", "changed-linkage"]) {
      checks.step(
        scenario === "changed-linkage" ? "RETAIL_INT14" : "RETAIL_INT13",
      );
      previousAssignmentCalls += await evaluate(postCountExpr);
      await navigate(fixtureOrigin + "/fixture?" + receiptQuery);
      await until(`${readyExpr} && ${rowCustomer}?.includes('Nguyễn Thị Lan')`);
      const query = await evaluate("location.search");
      const initialLists = await evaluate(listCountExpr);
      await pickerPointer(send, evaluate, pencilRow1Sel);
      await selectPickerCustomer("Trần Hoàng Long", long);
      await evaluate(
        `document.querySelector('dialog[open] input[type=checkbox]').click();
        window.__receiptHeading = document.querySelector('#retail-packages-heading');
        window.__receiptEditor = document.querySelector('dialog[open]');
        window.__retailFixture.armReceiptProbe(${JSON.stringify(scenario)}); true`,
      );
      await clickDialogButton("Thay đổi khách hàng");
      await until(
        `${receiptTrace}.some(e => e.step === 'reconciled-editor-commit')`,
      );
      await until("!document.querySelector('dialog[open]')");
      assert.deepEqual(
        await evaluate("window.__retailFixture.assignmentCalls"),
        [
          {
            customerId: long,
            shipments: [{ id: row1Id, expectedCustomerId: lan }],
            confirmReassignment: true,
          },
        ],
      );
      assert.equal(await evaluate(getCountExpr), 1);

      if (scenario === "changed-linkage") {
        await until(
          "document.querySelector('[data-read-state]')?.dataset.readState==='error'",
        );
        assert.equal(
          await evaluate(`${rowCustomer}?.includes('Nguyễn Thị Lan')`),
          true,
        );
        assert.equal(
          await evaluate(
            `document.querySelector('#retail-packages-results [role=alert]')?.textContent.includes('Đang hiển thị dữ liệu của lần tải trước.')`,
          ),
          true,
        );
        assert.equal(
          await evaluate("document.activeElement?.id"),
          "retail-packages-heading",
        );
        assert.equal(
          await evaluate(
            "\u0021document.querySelector('[data-assignment-notice]')",
          ),
          true,
        );
        await evaluate(
          "document.querySelector('#retail-packages-results [role=alert] button').click(); true",
        );
        await until(
          `${readyExpr} && ${rowCustomer}?.includes('Phạm Minh Anh')`,
        );
      } else {
        await until(
          `${readyExpr} && ${rowCustomer}?.includes('Trần Hoàng Long')`,
        );
        if (scenario === "epoch") {
          await until(
            `${receiptTrace}.some(e => e.step === 'workspace-effects')`,
          );
          assert.equal(
            await evaluate(
              "window.__receiptHeading === document.querySelector('#retail-packages-heading')",
            ),
            true,
            "INT13 preserves the mounted page",
          );
          await evaluate(
            "window.__retailFixture.noteReplacementEditorIntent(); true",
          );
          await pickerPointer(send, evaluate, pencilRow1Sel);
          await selectPickerCustomer("Nguyễn Thị Lan", lan);
          await until(
            "document.querySelector('dialog[open] input[role=combobox]')?.value.includes('Nguyễn Thị Lan')",
          );
          assert.equal(
            await evaluate(
              "document.querySelector('dialog[open]') !== window.__receiptEditor",
            ),
            true,
            "The intentional reopen must use a new editor",
          );
        } else {
          assert.equal(
            await evaluate("document.activeElement?.id"),
            "retail-packages-heading",
          );
        }
      }

      const trace = await evaluate(
        "window.__retailFixture.finishReceiptProbe()",
      );
      const lifecycle = trace.filter(
        ({ step }) => step !== "focus" && step !== "toast",
      );
      const [result] = lifecycle;
      const detail = lifecycle.find((row) => row.step === "detail-result");
      const committed = lifecycle.filter(
        (row) => row.step === "reconciled-editor-commit",
      );
      const listStarts = lifecycle.filter((row) => row.step === "list-start");
      const listResults = lifecycle.filter((row) => row.step === "list-result");
      const responseCustomer = scenario === "changed-linkage" ? third : long;
      assert.deepEqual(result, {
        step: "assignment-result",
        epoch: result.epoch,
        shipmentId: row1Id,
        customerId: long,
        action: "REASSIGNED",
      });
      assert.deepEqual(detail, {
        step: "detail-result",
        epoch: result.epoch,
        shipmentId: row1Id,
        customerId: responseCustomer,
      });
      assert.equal(
        committed.length,
        1,
        "One settled-editor commit must reach the probe",
      );
      assert.equal(committed[0].epoch, result.epoch);
      assert.equal(
        committed[0].toastIds.length,
        1,
        "The original toast must precede any epoch switch",
      );
      const [originalToast] = committed[0].toastIds;
      const toasts = trace.filter(({ step }) => step === "toast");
      assert.ok(toasts.length > 0);
      assert.deepEqual(
        [...new Set(toasts.map(({ id }) => id))],
        [originalToast],
      );
      assert.deepEqual(
        [...new Set(toasts.map(({ tone }) => tone))],
        [scenario === "changed-linkage" ? "info" : "success"],
      );
      assert.equal(listResults.length, 1);
      assert.equal(listResults[0].customerId, responseCustomer);
      if (scenario === "epoch") {
        assert.deepEqual(
          lifecycle.slice(0, 5).map(({ step }) => step),
          [
            "assignment-result",
            "detail-result",
            "reconciled-editor-commit",
            "replace-epoch",
            "render-replacement",
          ],
        );
        const afterSwitch = lifecycle.slice(5);
        assert.equal(lifecycle[4].oldEditorOpen, true);
        assert.deepEqual(afterSwitch.map(({ step }) => step).sort(), [
          "list-result",
          "list-start",
          "open-replacement-editor",
          "workspace-effects",
        ]);
        assert.ok(
          lifecycle.slice(3).every(({ epoch }) => epoch === result.epoch + 1),
        );
        const reopenIntent = trace.findIndex(
          (row) => row.step === "open-replacement-editor",
        );
        assert.ok(reopenIntent > trace.indexOf(lifecycle[4]));
        const newEditor = trace.findIndex(
          (row, index) =>
            index > reopenIntent &&
            row.step === "focus" &&
            row.epoch === result.epoch + 1 &&
            row.inDialog,
        );
        assert.ok(newEditor > reopenIntent);
        assert.ok(
          !trace
            .slice(trace.indexOf(lifecycle[3]), reopenIntent)
            .some(
              (row) =>
                row.step === "focus" &&
                (row.id === "retail-packages-heading" || row.row === row1Id),
            ),
          "Old receipt must not transfer focus during workspace replacement",
        );
        assert.equal(
          await evaluate("!!document.querySelector('dialog[open]')"),
          true,
        );
      } else {
        assert.deepEqual(
          lifecycle.map(({ step }) => step),
          scenario === "changed-linkage"
            ? [
                "assignment-result",
                "linkage-changed",
                "detail-result",
                "reconciled-editor-commit",
                "list-start",
                "list-failure",
                "list-start",
                "list-result",
              ]
            : [
                "assignment-result",
                "detail-result",
                "reconciled-editor-commit",
                "list-start",
                "list-result",
              ],
        );
        assert.ok(lifecycle.every(({ epoch }) => epoch === result.epoch));
        if (scenario === "changed-linkage") {
          assert.equal(lifecycle[1].customerId, third);
          assert.ok(
            toasts.every(({ message }) =>
              message.includes("Thông tin khách hàng đã được làm mới."),
            ),
          );
        }
      }
      assert.ok(
        listStarts.every(({ query: readQuery }) => readQuery.q === tracking),
      );
      assert.equal(await evaluate("location.search"), query);
      assert.equal(await evaluate(postCountExpr), 1);
      assert.equal(await evaluate(getCountExpr), 1);
      assert.equal(
        await evaluate(listCountExpr),
        initialLists + listStarts.length,
      );
      assert.deepEqual(errors, []);
      assert.deepEqual(badRequests, []);
      records.push({ step: "assignment-receipt", scenario, trace });
      console.log(
        "RETAIL_ASSIGNMENT_RECEIPT_PASS",
        scenario,
        JSON.stringify(trace),
      );
    }
    const integrationCounts = await evaluate(`({
      syntheticAssignmentCalls: ${previousAssignmentCalls} + window.__retailFixture.assignmentCalls.length,
      pickerHttpRequests: ${pickerHttpRequests.length},
    })`);
    assert.equal(errors.length, 0);
    assert.deepEqual(badRequests, []);
    observingReceiptCases = false;
    console.log(
      "RETAIL_ASSIGNMENT_INTEGRATION_PASS",
      JSON.stringify(integrationCounts),
    );
  } finally {
    socket.removeEventListener("message", listener);
    try {
      await send("Emulation.clearDeviceMetricsOverride");
      if (server) {
        await send("Page.navigate", {
          url: fixtureOnly ? "about:blank" : baseUrl + "/settings",
        });
      }
    } finally {
      if (server) {
        await new Promise((r) => {
          server.close(r);
          server.closeAllConnections();
        });
      }
    }
    if (evidenceDirectory) {
      await mkdir(evidenceDirectory, { recursive: true });
      await writeFile(
        resolve(evidenceDirectory, `${prefix}.json`),
        JSON.stringify(
          { sourceCommit: process.env.GITHUB_SHA ?? null, records },
          null,
          2,
        ),
      );
    }
    assert.deepEqual(
      badRequests,
      [],
      "no unavailable Shipment API or fixture writes",
    );
  }
}

// This phase is called only after disposable Docker ownership is validated.
export async function verifyRetailAssignmentE2E({
  send,
  evaluate,
  socket,
  baseUrl,
  checks,
  customers,
  shipments,
  actorId,
  readShipment,
  readCustomer,
  deactivateTarget,
  withAssignmentFailure,
}) {
  const [a, b, c, foreign] = customers;
  const [s1, s2, s3, s4, retryShipment] = shipments;
  const endpoint = "/api/shipments/customer-assignment";
  const input = "dialog[open] input[role=combobox]";
  const submit = "dialog[open] button[type=submit]";
  const close = "dialog[open] header button";
  const pending = new Set();
  const paused = new Set();
  const responses = [];
  const reads = [];
  const runtimeErrors = [];
  const transportFailures = new Set();
  const cancelledRequests = new Set();
  const scenarios = {};
  const started = performance.now();
  let expected, admitted, failure, interruptedRequest;
  let attempts = 0;
  let evidence, scenarioFailure;
  let observingToasts = false;
  const command = (shipment, customer, original) => ({
    customerId: customer.id,
    shipments: [{ id: shipment.id, expectedCustomerId: original }],
    confirmReassignment: original !== null && original !== customer.id,
  });
  const phase = (name) => checks.step("RETAIL_ASSIGNMENT_" + name);
  const record = (name, state, ui) => {
    scenarios[name] = {
      shipmentId: state.id,
      customerId: state.customer_id,
      updatedByUserId: state.updated_by_user_id,
      updatedAt: state.updated_at,
      ui,
    };
    console.log("RETAIL_ASSIGNMENT_SCENARIO_PASS", name);
  };
  const assertState = (shipment, customerId) => {
    const state = readShipment(shipment.id);
    assert.equal(state.owner_user_id, shipment.owner);
    assert.equal(state.customer_id, customerId);
    assert.equal(state.shipment_kind, "RETAIL_PARCEL");
    assert.equal(state.sync_hidden_at, null);
    return state;
  };
  const assertWrite = (shipment, customer, before) => {
    const state = assertState(shipment, customer.id);
    assert.equal(state.updated_by_user_id, actorId);
    assert.ok(Date.parse(state.updated_at) > Date.parse(before.updated_at));
    assert.deepEqual(
      {
        ...state,
        customer_id: before.customer_id,
        updated_by_user_id: before.updated_by_user_id,
        updated_at: before.updated_at,
      },
      before,
    );
    return state;
  };

  const decodeBody = (raw) =>
    JSON.parse(
      raw.base64Encoded
        ? Buffer.from(raw.body, "base64").toString("utf8")
        : raw.body,
    );
  const searchUrls = new Map();
  const listener = ({ data }) => {
    const message = JSON.parse(data);
    if (
      message.method === "Runtime.exceptionThrown" ||
      (message.method === "Runtime.consoleAPICalled" &&
        message.params.type === "error")
    )
      runtimeErrors.push(message.method);
    if (message.method === "Network.loadingFailed") {
      searchUrls.delete(message.params.requestId);
      transportFailures.add(message.params.requestId);
      if (message.params.canceled)
        cancelledRequests.add(message.params.requestId);
    }
    if (
      message.method === "Network.requestWillBeSent" &&
      isShipmentSearch(message.params.request)
    )
      searchUrls.set(
        message.params.requestId,
        shipmentReadUrl(message.params.request),
      );
    if (message.method === "Network.responseReceived") {
      const { response, type } = message.params;
      const url =
        searchUrls.get(message.params.requestId) ?? new URL(response.url);
      searchUrls.delete(message.params.requestId);
      if (
        url.origin === baseUrl &&
        type === "Fetch" &&
        response.status === 200 &&
        !response.fromDiskCache &&
        !response.fromServiceWorker
      )
        reads.push({ url, requestId: message.params.requestId });
    }
    if (message.method !== "Fetch.requestPaused") return;
    const p = message.params;
    const { requestId, request } = p;
    paused.add(requestId);
    const job = (async () => {
      const url = new URL(request.url);
      if (
        p.responseStatusCode !== undefined ||
        p.responseErrorReason !== undefined
      ) {
        assert.ok(
          admitted && admitted.networkId && admitted.networkId === p.networkId,
        );
        assert.equal(p.responseStatusCode, admitted.status);
        const body = decodeBody(
          await send("Fetch.getResponseBody", { requestId }),
        );
        if (admitted.action)
          assert.deepEqual(body.results, [
            {
              shipmentId: admitted.body.shipments[0].id,
              action: admitted.action,
            },
          ]);
        if (admitted.action === "UNCHANGED") assert.equal(body.updatedCount, 0);
        if (admitted.code) assert.equal(body.code, admitted.code);
        if (admitted.code === "INTERNAL_ERROR") {
          const header = p.responseHeaders.find(
            ({ name }) => name.toLowerCase() === "x-request-id",
          )?.value;
          assert.ok(isUuid(header));
          assert.deepEqual(body, {
            code: "INTERNAL_ERROR",
            message: "Lỗi hệ thống",
            requestId: header,
          });
          admitted.requestId = header;
        }
        if (admitted.drop) {
          admitted.drop();
          interruptedRequest = p.networkId;
          await send("Fetch.failRequest", { requestId, errorReason: "Failed" });
        } else {
          await send("Fetch.continueResponse", { requestId });
        }
        responses.push({
          scenario: admitted.scenario,
          command: admitted.body,
          status: p.responseStatusCode,
          action: admitted.action,
          code: admitted.code,
          requestId: admitted.requestId,
          responseInterrupted: !!admitted.drop,
        });
        admitted = undefined;
      } else if (
        isShipmentSearch(request) ||
        ["GET", "HEAD", "OPTIONS"].includes(request.method)
      ) {
        try {
          await send("Fetch.continueRequest", { requestId });
        } catch (error) {
          // Navigation and the picker can cancel an obsolete read while CDP
          // is resuming it. Keep every mutation under strict interception.
          if (
            !(error instanceof Error) ||
            !error.message.includes("Invalid InterceptionId")
          )
            throw error;
          if (!cancelledRequests.has(p.networkId)) await delay(200);
          if (!cancelledRequests.has(p.networkId)) throw error;
        }
      } else {
        attempts++;
        assert.equal(url.origin, baseUrl);
        assert.equal(url.pathname + url.search, endpoint);
        assert.equal(request.method, "POST");
        assert.ok(expected && !admitted, "Unplanned or duplicate write");
        const postData =
          request.postData ??
          (await send("Network.getRequestPostData", { requestId: p.networkId }))
            .postData;
        const body = JSON.parse(postData);
        assert.deepEqual(body, expected.body);
        admitted = { ...expected, body, networkId: p.networkId };
        expected = undefined;
        await send("Fetch.continueRequest", {
          requestId,
          interceptResponse: true,
        });
      }
    })()
      .catch(async (error) => {
        failure ??= error;
        await send("Fetch.failRequest", {
          requestId,
          errorReason: "Aborted",
        }).catch(() => {});
      })
      .finally(() => {
        paused.delete(requestId);
        pending.delete(job);
      });
    pending.add(job);
  };
  async function until(predicate, description = predicate) {
    for (let i = 0; i < 150; i++) {
      if (failure) throw failure;
      if (
        typeof predicate === "function"
          ? await predicate()
          : await evaluate(predicate)
      )
        return;
      await delay(100);
    }
    throw Error("Assignment E2E condition timed out: " + description);
  }
  const exists = (selector) =>
    `!!document.querySelector(${JSON.stringify(selector)})`;
  const textHas = (selector, value) =>
    `document.querySelector(${JSON.stringify(selector)})?.textContent.includes(${JSON.stringify(value)})`;
  const ready =
    "document.querySelector('[data-read-state]')?.dataset.readState==='ready'";
  const row = (shipment, mobile = false) =>
    mobile
      ? `[data-mobile-shipment]:has(button[aria-label="Xem chi tiết kiện hàng ${shipment.tracking}"])`
      : `tbody tr[data-package-id="${shipment.id}"]`;
  async function load(tracking) {
    const query = new URLSearchParams({
      search: tracking,
      pageSize: "10",
      status: "all",
    });
    await send("Page.navigate", {
      url: baseUrl + "/shipments/retail?" + query,
    });
    await until(
      `location.search===${JSON.stringify("?" + query)} || new URLSearchParams(location.search).get('search')===${JSON.stringify(tracking)}`,
    );
    await until(ready);
    await until(textHas("#retail-packages-heading", "QUẢN LÝ KIỆN HÀNG TMĐT"));
  }
  async function reload(shipment, customer) {
    const timeOrigin = await evaluate("performance.timeOrigin");
    await send("Page.reload", { ignoreCache: true });
    await until(`performance.timeOrigin !== ${timeOrigin} && ${ready}`);
    await until(textHas("#retail-packages-heading", "QUẢN LÝ KIỆN HÀNG TMĐT"));
    await shown(shipment, customer);
  }
  async function type(selector, value) {
    await evaluate(`(() => {
      const input = document.querySelector(${JSON.stringify(selector)});
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,${JSON.stringify(value)});
      input.dispatchEvent(new Event('input',{bubbles:true}));
      return true;
    })()`);
  }
  async function pointer(selector) {
    await until(
      `(() => { const el = document.querySelector(${JSON.stringify(selector)}); return !!el && !el.disabled; })()`,
    );
    await clickVisibleAssignmentTrigger(send, evaluate, selector);
  }
  async function open(shipment, reassign = false, mobile = false) {
    await until(exists(row(shipment, mobile)));
    await pointer(
      row(shipment, mobile) +
        (reassign
          ? ' button[aria-label^="Thay đổi khách hàng liên kết"]'
          : ` ${mobile ? "[data-mobile-customer]" : "[data-column=customer]"} button:not([aria-label])`),
    );
    await until(exists(input));
  }
  const searchRead = (start, path, query) =>
    reads
      .slice(start)
      .find(
        ({ url }) =>
          url.pathname === path && url.searchParams.get("q") === query,
      );
  async function readResponse({ requestId }) {
    return decodeBody(await send("Network.getResponseBody", { requestId }));
  }
  async function searchPicker(customer, present = true) {
    await pointer(input);
    const previous = reads.length;
    await type(input, customer.name);
    await until(
      () => searchRead(previous, "/api/customers", customer.name),
      "actual CustomerPicker GET",
    );
    const option = `[data-customer-id="${customer.id}"]`;
    if (present) await pointer(option);
    else {
      await until(
        textHas("dialog[open]", "Không tìm thấy khách hàng phù hợp."),
      );
      const result = await readResponse(
        searchRead(previous, "/api/customers", customer.name),
      );
      assert.deepEqual(result.customers, []);
      assert.equal(await evaluate(exists(option)), false);
    }
  }
  async function mutate(spec, action) {
    const previous = responses.length;
    const attemptsBefore = attempts;
    assert.ok(!expected && !admitted);
    expected = spec;
    await action();
    await until(
      () => responses.length === previous + 1,
      spec.scenario + " API response",
    );
    assert.equal(attempts, attemptsBefore + 1);
  }
  async function browserPost(body) {
    return evaluate(
      `fetch(${JSON.stringify(endpoint)}, {method:'POST',headers:{'content-type':'application/json'},body:${JSON.stringify(JSON.stringify(body))}}).then(r=>r.status)`,
    );
  }
  async function shown(shipment, customer) {
    const selector = row(shipment) + " [data-column=customer]";
    await until(
      `${textHas(selector, customer.name)} && ${textHas(selector, readCustomer(customer.id).code)}`,
    );
  }
  async function closeEditor() {
    await pointer(close);
    await until("!document.querySelector('dialog[open]')");
  }
  function confirmCustomer() {
    return pointer("dialog[open] input[type=checkbox]");
  }
  async function watchToasts() {
    await evaluate(`(() => {
      const selector = '[data-toast-id^="shipment-assignment-"]';
      const ids = new Set();
      const collect = records => {
        for (const record of records) {
          for (const node of [record.target, ...record.addedNodes]) {
            if (!(node instanceof Element)) continue;
            if (node.matches(selector)) ids.add(node.dataset.toastId);
            for (const toast of node.querySelectorAll(selector)) ids.add(toast.dataset.toastId);
          }
        }
      };
      const observer = new MutationObserver(collect);
      observer.observe(document.body, { childList: true, subtree: true });
      window.__assignmentToastCount = () => {
        collect(observer.takeRecords());
        return ids.size;
      };
      window.__stopAssignmentToastObserver = () => observer.disconnect();
      return true;
    })()`);
    observingToasts = true;
  }
  const noRecoveryBanner =
    "![...document.querySelectorAll('[data-assignment-notice]')].some(node => !node.closest('dialog'))";
  const countRead = (path) =>
    reads.filter(({ url }) => url.pathname === path).length;
  const detailPath = (shipment) => "/api/shipments/" + shipment.id;
  await send("Network.enable");
  socket.addEventListener("message", listener);
  try {
    await send("Fetch.enable", {
      patterns: [{ urlPattern: "*/api/*", requestStage: "Request" }],
    });
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    for (const customer of customers) {
      const record = readCustomer(customer.id);
      assert.equal(record.owner, customer.owner);
      assert.equal(record.status, "ACTIVE");
    }
    phase("E2E01");
    const initial = assertState(s1, null);
    await load(s1.tracking);
    const initialQuery = await evaluate("location.search");
    await open(s1);
    await searchPicker(a);
    const detailBefore = countRead(detailPath(s1));
    const listBefore = countRead(shipmentSearchPath);
    await mutate(
      {
        scenario: "E2E01",
        body: command(s1, a, null),
        status: 200,
        action: "ASSIGNED",
      },
      () => pointer(submit),
    );
    await until("!document.querySelector('dialog[open]')");
    await shown(s1, a);
    assert.equal(
      await evaluate("document.activeElement?.id"),
      "retail-packages-heading",
    );
    assert.ok(countRead(detailPath(s1)) > detailBefore);
    assert.ok(countRead(shipmentSearchPath) > listBefore);
    const assigned = assertWrite(s1, a, initial);
    await reload(s1, a);
    record("E2E01", assigned, {
      reconciliation: true,
      listRefresh: true,
      modalClosed: true,
      headingFocused: true,
      persistedAfterReload: true,
    });

    phase("E2E02");
    assert.deepEqual(assertState(s1, a.id), assigned);
    await open(s1, true);
    await until(textHas("dialog[open]", a.name));
    await searchPicker(b);
    await until(textHas("dialog[open]", b.name));
    assert.equal(
      await evaluate(
        `document.querySelector(${JSON.stringify(submit)}).disabled`,
      ),
      true,
    );
    await confirmCustomer();
    await mutate(
      {
        scenario: "E2E02",
        body: command(s1, b, a.id),
        status: 200,
        action: "REASSIGNED",
      },
      () => pointer(submit),
    );
    await until("!document.querySelector('dialog[open]')");
    await shown(s1, b);
    assert.equal(await evaluate("location.search"), initialQuery);
    const reassigned = assertWrite(s1, b, assigned);
    await reload(s1, b);
    record("E2E02", reassigned, {
      confirmationRequired: true,
      queryPreserved: true,
      persistedAfterReload: true,
    });

    phase("E2E03");
    const s2Initial = assertState(s2, a.id);
    await load(s2.tracking);
    await open(s2, true);
    await until(textHas("dialog[open]", a.name));
    await searchPicker(c);
    await confirmCustomer();
    const competing = command(s2, b, a.id);
    await mutate(
      {
        scenario: "E2E03-competing",
        body: competing,
        status: 200,
        action: "REASSIGNED",
      },
      () => browserPost(competing),
    );
    const competed = assertWrite(s2, b, s2Initial);
    await mutate(
      {
        scenario: "E2E03-stale",
        body: command(s2, c, a.id),
        status: 409,
        code: "SHIPMENT_CUSTOMER_ASSIGNMENT_CONFLICT",
      },
      () => pointer(submit),
    );
    await until(textHas("dialog[open]", b.name));
    await until(
      "document.querySelector('dialog[open] input[type=checkbox]')?.checked===false",
    );
    assert.equal(
      await evaluate(
        `document.querySelector(${JSON.stringify(submit)}).disabled`,
      ),
      true,
    );
    assert.deepEqual(assertState(s2, b.id), competed);
    await shown(s2, b);
    record("E2E03", competed, {
      confirmationReset: true,
      authoritativeCustomerShown: true,
    });
    await closeEditor();

    phase("E2E04");
    assert.deepEqual(assertState(s2, b.id), competed);
    assert.equal(readCustomer(c.id).status, "ACTIVE");
    await open(s2, true);
    await searchPicker(c);
    await confirmCustomer();
    deactivateTarget();
    assert.equal(readCustomer(c.id).status, "INACTIVE");
    await mutate(
      {
        scenario: "E2E04",
        body: command(s2, c, b.id),
        status: 409,
        code: "CUSTOMER_INACTIVE",
      },
      () => pointer(submit),
    );
    await until(
      textHas("dialog[open] [role=alert]", "Khách hàng đã ngừng hoạt động"),
    );
    assert.equal(
      await evaluate(
        `document.querySelector(${JSON.stringify(submit)}).disabled`,
      ),
      true,
    );
    assert.deepEqual(assertState(s2, b.id), competed);
    await searchPicker(a);
    record("E2E04", competed, {
      inactiveRejected: true,
      activeTargetSelectable: true,
    });
    await closeEditor();

    phase("E2E05");
    const ownBefore = assertState(s3, null);
    const foreignBefore = assertState(s4, foreign.id);
    await load(s3.tracking);
    await open(s3);
    await searchPicker(foreign, false);
    await closeEditor();
    const beforeForeignSearch = reads.length;
    await load(s4.tracking);
    await until(
      () => searchRead(beforeForeignSearch, shipmentSearchPath, s4.tracking),
      "actual foreign shipment search",
    );
    const foreignShipments = await readResponse(
      searchRead(beforeForeignSearch, shipmentSearchPath, s4.tracking),
    );
    assert.deepEqual(foreignShipments.shipments, []);
    assert.equal(await evaluate(exists(row(s4))), false);
    assert.equal(
      await evaluate(
        "document.querySelectorAll('tbody tr[data-package-id]').length",
      ),
      0,
    );
    const foreignProbe = command(s3, foreign, null);
    await mutate(
      { scenario: "E2E05", body: foreignProbe, status: 404, code: "NOT_FOUND" },
      () => browserPost(foreignProbe),
    );
    assert.deepEqual(assertState(s3, null), ownBefore);
    assert.deepEqual(assertState(s4, foreign.id), foreignBefore);
    record("E2E05", ownBefore, {
      foreignCustomerAbsentFromSearch: true,
      foreignShipmentAbsentFromSearch: true,
      foreignShipmentUnchanged: true,
    });

    phase("E2E06");
    assert.deepEqual(assertState(s3, null), ownBefore);
    await load(s3.tracking);
    await send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await open(s3, false, true);
    await searchPicker(a);
    const footer = await evaluate(`(() => {
      const d=document.querySelector('dialog[open]');
      const f=d.querySelector('footer');
      const body=d.querySelector('[class*="body"]');
      return !!f && !!body && !body.contains(f) && getComputedStyle(body).overflowY==='auto' &&
        f.getBoundingClientRect().height > 0 && f.getBoundingClientRect().bottom <= d.getBoundingClientRect().bottom;
    })()`);
    assert.equal(footer, true);
    const beforeLossReads = countRead(detailPath(s3));
    const beforeLossList = countRead(shipmentSearchPath);
    await watchToasts();
    let committed;
    await mutate(
      {
        scenario: "E2E06",
        body: command(s3, a, null),
        status: 200,
        action: "ASSIGNED",
        drop: () => {
          committed = assertWrite(s3, a, ownBefore);
        },
      },
      () => pointer(submit),
    );
    assert.ok(committed);
    await until(
      () => transportFailures.has(interruptedRequest),
      "browser observed interrupted assignment response",
    );
    await until(
      () => countRead(detailPath(s3)) > beforeLossReads,
      "initial reconciliation GET",
    );
    await until("!document.querySelector('dialog[open]')");
    await until(
      () => countRead(shipmentSearchPath) === beforeLossList + 1,
      "the automatic receipt refreshes the list once",
    );
    assert.equal(countRead(detailPath(s3)), beforeLossReads + 1);
    assert.deepEqual(assertState(s3, a.id), committed);
    await send("Emulation.clearDeviceMetricsOverride");
    await shown(s3, a);
    const noticeCount = await evaluate("window.__assignmentToastCount()");
    assert.equal(noticeCount, 1);
    record("E2E06", committed, {
      committedBeforeInterruption: true,
      transportFailureObserved: true,
      targetObserved: true,
      freshGetCount: countRead(detailPath(s3)) - beforeLossReads,
      listRefreshCount: countRead(shipmentSearchPath) - beforeLossList,
      noticeCount,
    });
    await evaluate("window.__stopAssignmentToastObserver(); true");
    observingToasts = false;

    phase("E2E08");
    const beforeFault = assertState(retryShipment, null);
    await load(retryShipment.tracking.slice(0, -1));
    const query = await evaluate("location.search");
    await open(retryShipment);
    await searchPicker(b);
    await watchToasts();
    const beforeFailureReads = reads.length;
    const beforeFailureAttempts = attempts;
    await withAssignmentFailure(() =>
      mutate(
        {
          scenario: "E2E08-failure",
          body: command(retryShipment, b, null),
          status: 500,
          code: "INTERNAL_ERROR",
        },
        () => pointer(submit),
      ),
    );
    const { requestId } = responses.at(-1);
    assert.deepEqual(assertState(retryShipment, null), beforeFault);
    const observedOriginal = () =>
      reads
        .slice(beforeFailureReads)
        .filter(({ url }) => url.pathname === detailPath(retryShipment));
    await until(
      () => observedOriginal().length === 1,
      "authoritative detail GET after real 500",
    );
    await until(`document.querySelector('dialog[open] [role=alert]')?.textContent.trim() === "Không thể cập nhật khách hàng. Vui lòng thử lại." &&
      !document.querySelector('dialog[open]').textContent.includes(${JSON.stringify(requestId)}) &&
      ${textHas("dialog[open] [data-selected-overlay]", b.name)} &&
      ${textHas("dialog[open] [data-selected-overlay]", readCustomer(b.id).code)} &&
      document.querySelector(${JSON.stringify(input)})?.disabled === false &&
      document.querySelector(${JSON.stringify(submit)})?.disabled === false`);
    const detail = await readResponse(observedOriginal()[0]);
    assert.equal(detail.shipment.id, retryShipment.id);
    assert.equal(detail.shipment.customerId, null);
    assert.equal(await evaluate("window.__assignmentToastCount()"), 0);
    assert.equal(await evaluate(noRecoveryBanner), true);
    assert.equal(attempts, beforeFailureAttempts + 1);

    await mutate(
      {
        scenario: "E2E08-retry",
        body: command(retryShipment, b, null),
        status: 200,
        action: "ASSIGNED",
      },
      () => pointer(submit),
    );
    await until("!document.querySelector('dialog[open]')");
    await shown(retryShipment, b);
    const recovered = assertWrite(retryShipment, b, beforeFault);
    await until("window.__assignmentToastCount() === 1");
    await until(
      textHas(
        '[data-toast-id^="shipment-assignment-"]',
        "Cập nhật khách hàng thành công.",
      ),
    );
    assert.equal(await evaluate(noRecoveryBanner), true);
    await open(s3, true);
    for (const type of ["keyDown", "keyUp"]) {
      await send("Input.dispatchKeyEvent", {
        type,
        key: "Escape",
        code: "Escape",
        windowsVirtualKeyCode: 27,
      });
    }
    await until("!document.querySelector('dialog[open]')");
    assert.equal(await evaluate("location.search"), query);
    assert.equal(attempts, beforeFailureAttempts + 2);
    assert.equal(await evaluate("window.__assignmentToastCount()"), 1);
    record("E2E08", recovered, {
      requestId,
      originalReadCount: 1,
      retainedSelection: true,
      editableAfterServerError: true,
      modalClosed: true,
      listUpdated: true,
      noRecoveryBanner: true,
      unrelatedEditorOpened: true,
      noticeCount: 1,
    });
    await evaluate("window.__stopAssignmentToastObserver(); true");
    observingToasts = false;

    phase("E2E07");
    await open(retryShipment, true);
    await searchPicker(b);
    await until(`document.querySelector(${JSON.stringify(submit)})?.textContent.includes('Thay đổi khách hàng') &&
      !document.querySelector(${JSON.stringify(submit)}).disabled &&
      !document.querySelector('dialog[open] input[type=checkbox], dialog[open] [role=note], dialog[open] [role=alert]') &&
      !document.querySelector('dialog[open]').textContent.includes('Kiện hàng đã được liên kết với khách hàng này')`);
    await mutate(
      {
        scenario: "E2E07",
        body: command(retryShipment, b, b.id),
        status: 200,
        action: "UNCHANGED",
      },
      () => pointer(submit),
    );
    await until("!document.querySelector('dialog[open]')");
    await shown(retryShipment, b);
    assert.deepEqual(assertState(retryShipment, b.id), recovered);
    assert.equal(await evaluate("location.search"), query);
    assert.equal(
      await evaluate(
        "!!document.querySelector('[data-assignment-notice=unresolved]')",
      ),
      false,
    );
    record("E2E07", recovered, { unchangedAudit: true, modalClosed: true });

    if (failure) throw failure;
    assert.deepEqual(runtimeErrors, []);
    assert.equal(attempts, 10);
    evidence = {
      checkout: process.env.GITHUB_SHA ?? null,
      prHead: process.env.NEXORA_PR_HEAD ?? null,
      runId: process.env.GITHUB_RUN_ID ?? null,
      actors: { operator: actorId, foreign: foreign.owner },
      fixtures: {
        customers: customers.map(({ id, name, owner }) => ({
          id,
          name,
          owner,
          finalStatus: readCustomer(id).status,
        })),
        shipments: shipments.map(({ id, owner, customer }) => ({
          id,
          owner,
          initialCustomerId: customer,
          finalCustomerId: readShipment(id).customer_id,
        })),
      },
      attempts,
      responses,
      scenarios,
      runtimeErrors,
    };
  } catch (error) {
    scenarioFailure = error;
  } finally {
    try {
      await Promise.race([Promise.allSettled([...pending]), delay(1000)]);
      await Promise.allSettled(
        [...paused].map((requestId) =>
          send("Fetch.failRequest", { requestId, errorReason: "Aborted" }),
        ),
      );
      await send("Fetch.disable");
      await Promise.allSettled([...pending]);
      if (observingToasts)
        await evaluate("window.__stopAssignmentToastObserver(); true");
      await send("Emulation.clearDeviceMetricsOverride");
    } catch (error) {
      scenarioFailure ??= error;
    } finally {
      socket.removeEventListener("message", listener);
    }
  }
  if (scenarioFailure) throw scenarioFailure;
  if (failure) throw failure;
  assert.equal(
    await evaluate('fetch("/api/auth/session").then(r => r.status)'),
    200,
    "Disposable API read must work after interception cleanup",
  );
  evidence.interceptionCleanup = true;
  evidence.elapsedMs = Math.round(performance.now() - started);
  if (process.env.M3_EVIDENCE_DIR) {
    await mkdir(process.env.M3_EVIDENCE_DIR, { recursive: true });
    await writeFile(
      resolve(process.env.M3_EVIDENCE_DIR, "retail-assignment-e2e.json"),
      JSON.stringify(evidence, null, 2) + "\n",
    );
  }
  console.log(
    "RETAIL_REAL_ASSIGNMENT_E2E_PASS",
    JSON.stringify({ attempts, elapsedMs: evidence.elapsedMs }),
  );
}

/** Authenticated production route coverage using only the disposable release fixtures. */
export async function verifyRetailShareE2E({
  send,
  evaluate,
  socket,
  baseUrl,
  checks,
  shipments,
  customers,
  prefix,
  readShipment,
  revokeSession,
  loginAgain,
  competeAssignment,
  customerListPrefix,
  zeroCustomerId,
  customerShipmentCount,
}) {
  const dialog = "dialog[open]";
  const share = "button[data-retail-bulk-action=share]";
  const checkbox = (id) =>
    `[data-package-id="${id}"] [data-column=selection] input`;
  const query = (selector) =>
    `document.querySelector(${JSON.stringify(selector)})`;
  const text = (selector, value) =>
    `${query(selector)}?.innerText.includes(${JSON.stringify(value)})`;
  const chosen = (count) =>
    `Number(document.querySelector("[data-retail-selected-count]")?.dataset.retailSelectedCount) === ${count}`;
  const evidenceDir =
    process.env.M3_EVIDENCE_DIR &&
    resolve(process.env.M3_EVIDENCE_DIR, "retail-sharing-application");
  const allowedIds = new Set(shipments.map(({ id }) => id));
  const assignmentPath = "/api/shipments/customer-assignment";
  const reads = new Set();
  const posts = [];
  const assignmentStatuses = [];
  const paused = new Set();
  const handling = new Set();
  let readFault = null;
  let writeFault = null;
  let holdDetail = false;
  let holdCustomerId = null;
  let initialRequests = [];
  let holdAssignment = false;
  let operationError;
  const listener = (event) => {
    const message = JSON.parse(event.data);
    if (message.method === "Network.requestWillBeSent") {
      const request = message.params.request;
      const url = shipmentReadUrl(request);
      if (url.origin !== baseUrl) return;
      if (
        request.method === "GET" &&
        /^\/api\/shipments\/[^/]+$/.test(url.pathname)
      )
        reads.add(url.pathname.split("/").at(-1));
      if (
        (request.method === "GET" &&
          /^\/api\/(shipments|customers)\/[^/]+$/.test(url.pathname)) ||
        (isShipmentSearch(request) && url.searchParams.has("customerId"))
      )
        initialRequests.push(url.pathname + url.search);
      if (
        request.method === "POST" &&
        url.pathname === "/api/shipments/customer-assignment"
      )
        posts.push(JSON.parse(request.postData));
      return;
    }
    if (message.method === "Network.responseReceived") {
      const response = message.params.response;
      if (response.url === baseUrl + assignmentPath)
        assignmentStatuses.push(response.status);
      return;
    }
    if (message.method !== "Fetch.requestPaused") return;
    const { requestId, request } = message.params;
    const path = new URL(request.url).pathname;
    const id = path.split("/").at(-1);
    if (
      (request.method === "GET" && holdDetail && allowedIds.has(id)) ||
      (request.method === "GET" &&
        holdCustomerId &&
        path === "/api/customers/" + holdCustomerId) ||
      (request.method === "POST" && holdAssignment && path === assignmentPath)
    ) {
      paused.add(requestId);
      return;
    }
    let operation;
    if (
      request.method === "POST" &&
      path === assignmentPath &&
      writeFault &&
      JSON.parse(request.postData).shipments.some(
        ({ id }) => id === writeFault.id,
      )
    ) {
      const { status } = writeFault;
      writeFault = null;
      operation =
        status === 403
          ? send("Fetch.fulfillRequest", {
              requestId,
              responseCode: 403,
              responseHeaders: [
                { name: "content-type", value: "application/json" },
              ],
              body: Buffer.from(JSON.stringify({ code: "FORBIDDEN" })).toString(
                "base64",
              ),
            })
          : send("Fetch.failRequest", { requestId, errorReason: "Failed" });
    } else if (request.method === "GET" && readFault?.id === id) {
      const { status } = readFault;
      readFault = null;
      const code =
        status === 403
          ? "FORBIDDEN"
          : status === 404
            ? "NOT_FOUND"
            : "INTERNAL_ERROR";
      operation =
        status === 0
          ? send("Fetch.failRequest", { requestId, errorReason: "Failed" })
          : send("Fetch.fulfillRequest", {
              requestId,
              responseCode: status,
              responseHeaders: [
                { name: "content-type", value: "application/json" },
              ],
              body: Buffer.from(JSON.stringify({ code })).toString("base64"),
            });
    } else operation = send("Fetch.continueRequest", { requestId });
    handling.add(operation);
    operation
      .catch((error) => {
        operationError ??= error;
      })
      .finally(() => handling.delete(operation));
  };
  async function releasePausedRequests() {
    holdDetail = false;
    holdCustomerId = null;
    holdAssignment = false;
    await Promise.all(
      [...paused].map(async (requestId) => {
        try {
          await send("Fetch.continueRequest", { requestId });
        } catch (error) {
          if (!String(error).includes("Invalid InterceptionId")) throw error;
        }
      }),
    );
    paused.clear();
  }
  async function until(expression) {
    for (let i = 0; i < 100; ++i) {
      if (operationError) throw operationError;
      if (await evaluate(`Boolean(${expression})`)) return;
      await delay(100);
    }
    const snapshot = await evaluate(`(() => ({
      read: document.querySelector("[data-read-state]")?.dataset.readState,
      selection: document.querySelector("[data-retail-selected-count]")?.dataset.retailSelectedCount,
      dialogs: document.querySelectorAll("dialog[open]").length,
      sharing: Boolean(document.querySelector("[data-sharing-summary]")),
      shareDisabled: ${query(share)}?.disabled,
    }))()`);
    throw Error(
      `Retail sharing state did not settle: ${expression} ${JSON.stringify(snapshot)}`,
    );
  }
  async function click(selector) {
    await until(`${query(selector)} && !${query(selector)}.disabled`);
    await evaluate(
      `Promise.all((${query(dialog)}?.getAnimations() ?? []).filter(animation => animation.effect?.getTiming().iterations !== Infinity).map(animation => animation.finished.catch(() => {}))).then(() => true)`,
    );
    await until(`(() => {
      const element = ${query(selector)};
      if (!element || element.disabled) return false;
      element.scrollIntoView({ block: "nearest" });
      const box = element.getBoundingClientRect();
      return element.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
    })()`);
    await pickerPointer(send, evaluate, selector);
  }
  async function button(label, within = dialog) {
    const marker = "data-retail-sharing-check-button";
    await until(`(() => {
      document.querySelector('[${marker}]')?.removeAttribute('${marker}');
      const root = ${query(within)};
      const button = [...(root?.querySelectorAll('button') ?? [])].find(node =>
        !node.disabled && (node.innerText.trim() === ${JSON.stringify(label)} ||
          node.getAttribute('aria-label') === ${JSON.stringify(label)}));
      button?.setAttribute('${marker}', '');
      return Boolean(button);
    })()`);
    await click(`[${marker}]`);
  }
  async function capture(name, settleMs = 160) {
    if (!evidenceDir) return;
    await evaluate("document.fonts.ready.then(() => true)");
    if (settleMs) await delay(settleMs);
    const { data } = await send("Page.captureScreenshot", { format: "png" });
    await writeFile(
      resolve(evidenceDir, name + ".png"),
      Buffer.from(data, "base64"),
    );
  }
  async function prepareSharing(
    entry,
    trigger,
    expectedRequests,
    competingTrigger,
  ) {
    const buttonGeometry = `(() => {
      const button = ${query(trigger)};
      const { width, height, x, y } = button.getBoundingClientRect();
      return { width, height, x, y };
    })()`;
    const original = await evaluate(buttonGeometry);
    await capture(`prep-${entry}-before`);
    initialRequests = [];
    await evaluate(`(() => {
      window.__shareFirstFrame = null;
      const observer = new MutationObserver(() => {
        const dialog = document.querySelector('dialog[open] [data-sharing-view]');
        if (!dialog) return;
        const modal = dialog.closest('dialog');
        window.__shareFirstFrame = {
          summary: Boolean(modal.querySelector('[data-sharing-summary]')),
          footer: Boolean(modal.querySelector('footer')),
          size: [modal.offsetWidth, modal.offsetHeight],
          edges: [modal.querySelector('header').offsetTop, modal.querySelector('header').offsetHeight, modal.querySelector('footer')?.offsetTop, modal.querySelector('footer')?.offsetHeight],
        };
        observer.disconnect();
      });
      observer.observe(document.documentElement, {childList:true,subtree:true,attributes:true,attributeFilter:['open']});
      return true;
    })()`);
    const started = performance.now();
    await click(trigger);
    await until(
      `!document.querySelector('dialog[open]') && ${query(trigger)}?.getAttribute('aria-busy') === 'true'`,
    );
    for (let wait = 0; !paused.size && wait < 100; wait++) await delay(20);
    assert.ok(paused.size > 0, "Initial requests are held in the browser");
    const loading = await evaluate(buttonGeometry);
    assert.deepEqual(loading, original);
    if (competingTrigger) {
      await until(
        `${query(competingTrigger)}?.disabled && ${query(competingTrigger)}?.getAttribute('aria-busy') !== 'true'`,
      );
      await evaluate(`${query(competingTrigger)}.click(); true`);
    }
    assert.equal(
      await evaluate(
        "document.querySelectorAll('button[aria-busy=true]').length",
      ),
      1,
    );
    for (const key of ["Enter", " "]) {
      await send("Input.dispatchKeyEvent", {
        type: "keyDown",
        key,
        code: key === "Enter" ? "Enter" : "Space",
      });
      await send("Input.dispatchKeyEvent", {
        type: "keyUp",
        key,
        code: key === "Enter" ? "Enter" : "Space",
      });
    }
    await evaluate(
      `(() => { ${query(trigger)}.click(); ${query(trigger)}.click(); return true; })()`,
    );
    assert.equal(await evaluate("window.__shareFirstFrame"), null);
    await capture(`prep-${entry}-loading`);
    const released = performance.now();
    await releasePausedRequests();
    await until(
      "window.__shareFirstFrame?.summary && window.__shareFirstFrame?.footer",
    );
    const elapsedMs = Math.round(performance.now() - started);
    const fromReleaseMs = Math.round(performance.now() - released);
    await capture(`prep-${entry}-first-visible`, 0);
    await until(`Boolean(${query(dialog + " [data-sharing-groups]")})`);
    const frames = await evaluate(`(() => {
      const modal = ${query(dialog)};
      return { initial: window.__shareFirstFrame, settled: {
        size: [modal.offsetWidth, modal.offsetHeight],
        edges: [modal.querySelector('header').offsetTop, modal.querySelector('header').offsetHeight, modal.querySelector('footer').offsetTop, modal.querySelector('footer').offsetHeight],
      }};
    })()`);
    assert.deepEqual(frames.initial.size, frames.settled.size);
    assert.deepEqual(frames.initial.edges, frames.settled.edges);
    await capture(`prep-${entry}-settled`);
    assert.equal(initialRequests.length, expectedRequests);
    assert.equal(new Set(initialRequests).size, expectedRequests);
    assert.ok(
      initialRequests.every(
        (path) =>
          !path.startsWith(shipmentSearchPath + "?") ||
          new URL(path, baseUrl).searchParams.get("pageSize") === "1",
      ),
    );
    const after = await evaluate(buttonGeometry);
    assert.deepEqual(after, original);
    const evidence = {
      entry,
      requests: initialRequests.length,
      elapsedMs,
      fromReleaseMs,
      button: { before: original, loading, after },
      frames,
    };
    if (evidenceDir)
      await writeFile(
        resolve(evidenceDir, `prep-${entry}.json`),
        JSON.stringify(evidence, null, 2) + "\n",
      );
    console.log("SHARING_PREPARATION_PASS", JSON.stringify(evidence));
  }
  async function navigate(search, pageSize = 5) {
    const url =
      baseUrl +
      "/shipments/retail?" +
      new URLSearchParams({ search, pageSize: String(pageSize) });
    const previous = await evaluate("performance.timeOrigin");
    await send("Page.navigate", { url });
    await until(
      `performance.timeOrigin !== ${previous} && ${query("[data-read-state=ready]")}`,
    );
  }
  async function escape() {
    for (const type of ["keyDown", "keyUp"])
      await send("Input.dispatchKeyEvent", {
        type,
        key: "Escape",
        code: "Escape",
        windowsVirtualKeyCode: 27,
      });
  }
  async function close(label = "Đóng chia sẻ") {
    if (label === "Escape") await escape();
    else await button(label);
    await until(`!${query(dialog)}`);
  }
  const discard = "dialog[open] [role=alertdialog]";
  async function closeUnsavedAssignment(count) {
    const sent = posts.length;
    await button("Đóng chia sẻ");
    await until(text(discard, `đã chọn khách hàng cho ${count} kiện hàng`));
    await button("Hủy thay đổi", discard);
    await until(`!${query(dialog)}`);
    assert.equal(posts.length, sent, "Discard never sends an Assignment POST");
  }
  async function typeValue(selector, value) {
    await until(query(selector));
    await evaluate(`(() => {
      const input = ${query(selector)};
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, ${JSON.stringify(value)});
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    })()`);
  }
  async function checkCustomExpiry(name) {
    const selector = 'input[aria-label="Ngày hết hạn tại Việt Nam"]';
    const next = new Date(Date.now() + 35 * 86400000);
    const date = next.toISOString().slice(0, 10);
    const display = date.split("-").reverse().join("/");
    await button("Tùy chỉnh", 'dialog [aria-label="Thời hạn hiệu lực"]');
    await typeValue(selector, date);
    await until(text(dialog, display + " · 23:59"));
    await evaluate(
      `${query(selector)}.scrollIntoView({ block: "center" }); true`,
    );
    await capture(name);
  }
  async function chooseCustomer(label, customer) {
    const trigger = `button[aria-label=${JSON.stringify("Mở " + label)}]`;
    await click(trigger);
    const search = `input[role=combobox][aria-expanded=true]`;
    await typeValue(search, customer.name);
    await click(`[role=option]:has([data-customer-id="${customer.id}"])`);
  }
  const rowIds = () =>
    evaluate(
      "[...document.querySelectorAll('tbody tr[data-package-id]')].map(row=>row.dataset.packageId)",
    );
  try {
    checks.step("RETAIL_SHARING_APPLICATION");
    if (evidenceDir) await mkdir(evidenceDir, { recursive: true });
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1366,
      height: 768,
      deviceScaleFactor: 1,
      mobile: false,
    });
    socket.addEventListener("message", listener);
    await send("Network.enable");
    await send("Fetch.enable", {
      patterns: [
        {
          urlPattern: baseUrl + "/api/shipments/*",
          requestStage: "Request",
        },
        {
          urlPattern: baseUrl + "/api/customers/*",
          requestStage: "Request",
        },
      ],
    });
    await navigate(prefix);
    await until(`${query(share)}?.disabled`);
    await capture("01-no-selection");
    const originalById = new Map(
      shipments.map((shipment) => [shipment.id, shipment]),
    );
    const first = (await rowIds())
      .map((id) => originalById.get(id))
      .find((item) => item?.customer);
    assert.ok(first);
    await click(checkbox(first.id));
    await until(chosen(1));
    await capture("02-cross-page-first-selection");
    await button("Trang sau", "body");
    await until(
      "new URLSearchParams(location.search).get('page') === '2' && !!document.querySelector('[data-read-state=ready]')",
    );
    const second = (await rowIds())
      .map((id) => originalById.get(id))
      .find((item) => item?.customer && item.customer !== first.customer);
    assert.ok(second, "Cross-page selection has a distinct linked Customer");
    await click(checkbox(second.id));
    await until(chosen(2));
    await capture("03-enabled");
    await button("Xem chi tiết kiện " + second.tracking, "body");
    await until(
      `${query("dialog[open] [data-detail-state=ready]")} && ${query(share)}?.disabled`,
    );
    assert.equal(
      await evaluate(`Boolean(${query("[data-sharing-summary]")})`),
      false,
    );
    await button("Đóng chi tiết");
    await until(
      `!${query(dialog)} && ${query(share)} && !${query(share)}.disabled`,
    );
    holdDetail = true;
    await prepareSharing("retail-toolbar", share, 6);
    await until(text("[data-sharing-summary]", "2/2 khách hàng"));
    assert.ok(reads.has(first.id) && reads.has(second.id));
    const globalScope = 'dialog [role=group][aria-label="Phạm vi chung"]';
    await until(`!${query(globalScope + " button:last-child")}.disabled`);
    const group = (id) => `[data-share-customer-id="${id}"]`;
    for (const customerId of [first.customer, second.customer])
      await until(
        text(group(customerId), "1/" + customerShipmentCount(customerId)),
      );
    await until(text(dialog, "Phát hành liên kết chưa khả dụng"));
    await capture("05-fixed");
    const firstGroup = group(first.customer);
    const firstRow = firstGroup + " [data-sharing-customer-row]";
    const firstDisclosure = firstRow + " button[aria-expanded]";
    await click(firstRow + " strong[title]");
    await until(
      `${query(firstDisclosure)}?.getAttribute("aria-expanded") === "true"`,
    );
    await click(firstRow + " input[type=checkbox]");
    await until(text(firstRow, "Không chia sẻ"));
    assert.equal(
      await evaluate(`${query(firstDisclosure)}.getAttribute("aria-expanded")`),
      "true",
    );
    await click(firstRow + " input[type=checkbox]");
    await until(text("[data-sharing-summary]", "2/2 khách hàng"));
    await capture("06-expanded");
    await button("Xem danh sách 1 kiện hàng");
    await capture("07-preview");
    await button("Toàn bộ kiện", globalScope);
    const dynamicCount =
      customerShipmentCount(first.customer) +
      customerShipmentCount(second.customer);
    await until(
      text("[data-sharing-summary]", "Sẽ chia sẻ " + dynamicCount + " kiện"),
    );
    await until(text(dialog, "ngoài lựa chọn ban đầu"));
    await capture("17-retail-all");
    await button("Đã chọn", group(first.customer));
    await until(
      text(
        "[data-sharing-summary]",
        "Sẽ chia sẻ " + (1 + customerShipmentCount(second.customer)) + " kiện",
      ),
    );
    await until(text(dialog, "Tùy từng khách"));
    await capture("18-retail-mixed");
    await button("Kiện đã chọn", globalScope);
    const scopeConfirmation = '[data-sharing-scope-confirmation="global"]';
    await until(
      `${query(scopeConfirmation)}?.previousElementSibling.querySelector('[aria-label="Phạm vi chung"]')`,
    );
    await capture("30-retail-contextual-confirmation");
    await button("Hủy thay đổi", scopeConfirmation);
    await until(`!${query(scopeConfirmation)}`);
    await button("Tùy chỉnh");
    await until(text(dialog, "Thông tin hiển thị với khách hàng"));
    await evaluate(
      `${query('[aria-label="Cấu hình chia sẻ"]')}.scrollIntoView({ block: "end" }); true`,
    );
    await capture("08-settings");
    await checkCustomExpiry("19-retail-custom");
    await close("Hủy");
    await until(chosen(2));
    await until("document.activeElement.dataset.retailBulkAction === 'share'");
    await capture("09-selection-preserved");

    holdDetail = true;
    await click(share);
    await until(`${query(share)}?.getAttribute("aria-busy") === "true"`);
    await typeValue('input[aria-label="Tìm kiếm kiện lẻ"]', first.tracking);
    await until(`${query(share)}?.getAttribute("aria-busy") === "false"`);
    await releasePausedRequests();
    await until(`!${query(dialog)} && ${query("[data-read-state=ready]")}`);
    await navigate(prefix);
    await click(checkbox(first.id));
    const pageOfSecond = (await rowIds()).includes(second.id) ? 1 : 2;
    if (pageOfSecond === 2) {
      await button("Trang sau", "body");
      await until(
        "new URLSearchParams(location.search).get('page') === '2' && !!document.querySelector('[data-read-state=ready]')",
      );
    }
    await click(checkbox(second.id));
    await until(chosen(2));
    readFault = { status: 404, id: first.id };
    await click(share);
    await until(text(dialog, "1 kiện hàng không còn khả dụng"));
    await until(text("[data-sharing-summary]", "1/1 khách hàng"));
    await capture("prep-retail-partial-missing");
    await close();
    await until(chosen(2));

    await navigate(first.tracking, 10);
    await click(checkbox(first.id));
    const message = "[data-toast-message]";
    async function initialFailure(fault, reason, captureName) {
      readFault = { ...fault, id: first.id };
      await click(share);
      await until(text(message, reason));
      await until(
        `!${query(dialog)} && ${query(share)} && !${query(share)}.disabled`,
      );
      await until(chosen(1));
      await capture(captureName);
    }
    await initialFailure(
      { status: 500 },
      "Chưa thể tải dữ liệu chia sẻ",
      "10-read-retry",
    );
    await click(share);
    await until(text(dialog, "Bản xem cấu hình cho một khách hàng"));
    await button("Tùy chỉnh");
    await button("7 ngày");
    await close();
    await initialFailure(
      { status: 404 },
      "Dữ liệu đã chọn không còn khả dụng",
      "14-missing",
    );
    await initialFailure(
      { status: 403 },
      "Bạn không còn quyền xem",
      "15-read-denied",
    );
    await initialFailure(
      { status: 0 },
      "Chưa thể tải dữ liệu chia sẻ",
      "prep-network-failure",
    );
    await click(share);
    await until(text(dialog, "Bản xem cấu hình cho một khách hàng"));
    await close();

    await navigate(prefix + "U", 10);
    const unlinked = shipments.filter((shipment) =>
      shipment.tracking.startsWith(prefix + "U"),
    );
    assert.equal(unlinked.length, 3);
    await click("thead [data-column=selection] input");
    await until(chosen(3));
    await click(share);
    await until(text(dialog, "3 kiện chưa liên kết"));
    await button("Tùy chỉnh");
    await button("7 ngày");
    await button("Xử lý ngay");
    await capture("11-resolve");
    await click('dialog input[aria-label="Chọn tất cả kiện chưa liên kết"]');
    await chooseCustomer("Chọn khách hàng áp dụng", customers[0]);
    await button("Áp dụng");
    await chooseCustomer(
      "Chọn khách hàng cho " + unlinked[2].tracking,
      customers[1],
    );
    await capture("12-assignment-draft");
    assert.equal(posts.length, 0);
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1366,
      height: 430,
      deviceScaleFactor: 1,
      mobile: false,
    });
    const assignmentScroll = await evaluate(`(() => {
      const body = document.querySelector('dialog [aria-busy]');
      body.scrollTop = body.scrollHeight;
      return body.scrollTop;
    })()`);
    assert.ok(assignmentScroll > 0);
    await button("Quay lại", "dialog footer");
    await until(text(discard, "đã chọn khách hàng cho 3 kiện hàng"));
    await capture("20-retail-assignment-discard-at-bottom");
    await escape();
    await until(`!${query(discard)} && ${query(dialog)}`);
    await until("document.activeElement.textContent.trim() === 'Quay lại'");
    assert.equal(
      await evaluate("document.querySelector('dialog [aria-busy]').scrollTop"),
      assignmentScroll,
    );
    assert.equal(posts.length, 0);
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1366,
      height: 768,
      deviceScaleFactor: 1,
      mobile: false,
    });
    holdAssignment = true;
    await button("Lưu và tiếp tục");
    await until(`${query('button[aria-label="Đóng chia sẻ"]')}.disabled`);
    for (let i = 0; paused.size === 0 && i < 50; ++i) await delay(50);
    assert.equal(paused.size, 1, "Authenticated Assignment POST is in flight");
    await escape();
    assert.equal(await evaluate(`Boolean(${query(dialog)})`), true);
    assert.equal(await evaluate(`Boolean(${query(discard)})`), false);
    await releasePausedRequests();
    await until(text("[data-sharing-summary]", "2/2 khách hàng"));
    await until(text(dialog, "Hiệu lực 7 ngày"));
    assert.equal(posts.length, 2);
    assert.equal(posts[0].shipments.length + posts[1].shipments.length, 3);
    for (const body of posts) {
      assert.equal(body.confirmReassignment, false);
      assert.ok(
        body.shipments.every(
          ({ id, expectedCustomerId }) =>
            allowedIds.has(id) && expectedCustomerId === null,
        ),
      );
    }
    for (const [index, row] of unlinked.entries())
      assert.equal(
        readShipment(row.id).customer_id,
        customers[index === 2 ? 1 : 0].id,
      );
    await capture("13-assignment-confirmed");
    await close();
    await until(chosen(3));
    for (const [index, row] of unlinked.entries())
      await until(
        text(
          `[data-package-id="${row.id}"] [data-column=customer]`,
          customers[index === 2 ? 1 : 0].name,
        ),
      );
    async function resolveSelection(tracking, ids) {
      await navigate(prefix + tracking, 10);
      for (const id of ids) await click(checkbox(id));
      await until(chosen(ids.length));
      await click(share);
      await button("Xử lý ngay");
    }
    const testShipment = (suffix) =>
      shipments.find((shipment) => shipment.tracking === prefix + suffix);
    const committed = testShipment("X1");
    const uncertain = testShipment("X2");
    await resolveSelection("X", [committed.id, uncertain.id]);
    await chooseCustomer(
      "Chọn khách hàng cho " + committed.tracking,
      customers[0],
    );
    await chooseCustomer(
      "Chọn khách hàng cho " + uncertain.tracking,
      customers[1],
    );
    // The Resolve rows and save groups retain the selection order.
    writeFault = { id: uncertain.id, status: null };
    await button("Lưu và tiếp tục");
    await until(text(dialog, "1 kiện đã lưu · 1 kiện chưa xác minh"));
    await until(text(dialog, "Chờ xác minh kết quả gắn khách hàng"));
    assert.equal(readShipment(committed.id).customer_id, customers[0].id);
    assert.equal(readShipment(uncertain.id).customer_id, null);
    assert.equal(posts.length, 4);
    await capture("16-partial-and-unknown");
    await closeUnsavedAssignment(1);
    assert.equal(readShipment(committed.id).customer_id, customers[0].id);
    const singleAction = `[data-package-id="${uncertain.id}"] [data-column=customer] button`;
    await until(text(singleAction, "Kiểm tra cập nhật"));
    await click(singleAction);
    await until(
      `${query("dialog[open] form")} && !${query("dialog[open] form button[type=submit]")}`,
    );
    await button("Tải lại dữ liệu");
    await until(
      `${query("dialog[open] form")} && !${query("dialog[open] form button[type=submit]")}`,
    );
    await button("Đóng");
    await until(`!${query(dialog)}`);
    await click(share);
    await button("Xử lý ngay");
    await until(text(dialog, "Chờ xác minh kết quả gắn khách hàng"));
    await close();
    assert.equal(
      posts.length,
      4,
      "Neither recovery workflow may replay an unknown write",
    );

    const conflict = testShipment("C1");
    await resolveSelection("C", [conflict.id]);
    await chooseCustomer(
      "Chọn khách hàng cho " + conflict.tracking,
      customers[0],
    );
    await competeAssignment(conflict.id, customers[1].id);
    await button("Lưu và tiếp tục");
    await until(text(dialog, "1 kiện đã đổi liên kết"));
    assert.ok(assignmentStatuses.includes(409));
    assert.equal(readShipment(conflict.id).customer_id, customers[1].id);
    assert.equal(posts.length, 5);
    await close();

    const denied = testShipment("D1");
    await resolveSelection("D", [denied.id]);
    await chooseCustomer(
      "Chọn khách hàng cho " + denied.tracking,
      customers[0],
    );
    writeFault = { id: denied.id, status: 403 };
    await button("Lưu và tiếp tục");
    await until(text(dialog, "quyền truy cập đã thay đổi"));
    assert.equal(readShipment(denied.id).customer_id, null);
    await closeUnsavedAssignment(1);
    await click(share);
    await until(
      text(dialog, "Bạn không có quyền cập nhật liên kết khách hàng"),
    );
    await close();
    assert.equal(posts.length, 6);

    await navigate(prefix + "U", 10);
    await click(checkbox(unlinked[0].id));
    await until(chosen(1));
    holdDetail = true;
    await click(share);
    await until(
      `!document.querySelector('dialog[open]') && ${query(share)}?.getAttribute('aria-busy') === 'true'`,
    );
    await revokeSession();
    await releasePausedRequests();
    await until(
      'location.pathname === "/login" && !document.querySelector("[data-sharing-summary]")',
    );
    await loginAgain();
    await navigate(prefix + "U", 10);
    await until(`${query(share)}?.disabled`);
    assert.equal(posts.length, 6);
    console.log(
      "RETAIL_SHARING_APPLICATION_PASS",
      JSON.stringify({
        selectedAcrossPages: 2,
        attempts: posts.length,
        committed: 4,
        unknownReplays: 0,
      }),
    );
    checks.step("CUSTOMER_SHARING_APPLICATION");
    const customerToolbar = "button[data-customer-share]";
    const customerRow = (id) => `[data-customer-id="${id}"]`;
    const customerSelection = (id) =>
      customerRow(id) + " [data-column=selection] input";
    const customerSelected = (count) =>
      `Number(document.querySelector("[data-customer-selected-count]")?.dataset.customerSelectedCount) === ${count}`;
    const customerReady = `${query('[data-read-outcome="success"]')} && ${query("tbody tr[data-customer-id]")}`;
    const customerLocation =
      "/customers?" +
      new URLSearchParams({ q: customerListPrefix, pageSize: "5" });
    const previousPage = await evaluate("performance.timeOrigin");
    await send("Page.navigate", { url: baseUrl + customerLocation });
    await until(
      `performance.timeOrigin !== ${previousPage} && ${customerReady}`,
    );
    await until(`${query(customerToolbar)}?.disabled`);
    await capture("21-customer-no-selection");
    await click(customerSelection(zeroCustomerId));
    await until(customerSelected(1));
    await until(`${query('thead input[type="checkbox"]')}.indeterminate`);
    holdCustomerId = zeroCustomerId;
    await prepareSharing(
      "customer-toolbar",
      customerToolbar,
      2,
      customerRow(zeroCustomerId) + ' button[aria-label^="Chia sẻ theo dõi"]',
    );
    await until(text(dialog, "Bản xem cấu hình cho một khách hàng"));
    await until(text(group(zeroCustomerId), "0 kiện"));
    await until(text(group(zeroCustomerId), "Chưa có kiện hàng"));
    await until(
      `!${query('dialog input[aria-label="Tìm khách hàng, mã vận đơn, sản phẩm"]')}`,
    );
    await capture("22-customer-single-zero");
    await close();
    await until(
      `document.activeElement.matches(${JSON.stringify(customerToolbar)})`,
    );
    await button("Trang sau", "body");
    await until(
      `new URLSearchParams(location.search).get("page") === "2" && ${customerReady}`,
    );
    const linked = customers[0].id;
    await click(customerSelection(linked));
    await until(customerSelected(2));
    await until(text("[data-list-pagination-footer]", "1 ngoài trang này"));
    await capture("23-customer-cross-page");
    await button("Thêm khách hàng", "body");
    await until(`${query(dialog)} && ${query(customerToolbar)}?.disabled`);
    await button("Đóng biểu mẫu");
    await until(`!${query(dialog)}`);
    const additional = await evaluate(
      `Array.from(document.querySelectorAll('tbody tr[data-customer-id]')).map(row=>row.dataset.customerId).filter(id=>id!==${JSON.stringify(linked)}).slice(0,2)`,
    );
    assert.equal(additional.length, 2);
    for (const id of additional) await click(customerSelection(id));
    await until(customerSelected(4));
    await click(customerToolbar);
    await until(text("[data-sharing-summary]", "Đã chọn: 4/4 khách hàng"));
    await until(
      text(
        "[data-sharing-summary]",
        "Toàn bộ kiện hiện có và kiện mới phát sinh",
      ),
    );
    assert.equal(
      await evaluate(
        `Boolean(${query('dialog [role=group][aria-label^="Phạm vi"]')})`,
      ),
      false,
    );
    await until(text(group(zeroCustomerId), "0 kiện"));
    await until(text(group(linked), customerShipmentCount(linked) + " kiện"));
    await capture("24-customer-all");
    const groupSearch =
      'dialog input[aria-label="Tìm khách hàng, mã vận đơn, sản phẩm"]';
    const linkedTracking = shipments.find(
      (shipment) => shipment.customer === linked,
    ).tracking;
    await typeValue(groupSearch, linkedTracking);
    await until(`${query(group(linked))} && !${query(group(zeroCustomerId))}`);
    await until(text("[data-sharing-summary]", "4/4 khách hàng"));
    await button("Xóa tìm kiếm");
    await until(query(group(zeroCustomerId)));
    await click(group(linked) + " [data-sharing-customer-row] strong[title]");
    await until(
      `${query(group(linked) + " button[aria-controls][aria-expanded=true]")}`,
    );
    await capture("25-customer-expanded");
    await button(
      `Xem danh sách ${customerShipmentCount(linked)} kiện hàng`,
      group(linked),
    );
    await until(text(dialog, "Hiển thị 1"));
    await capture("26-customer-preview");
    await button("Tùy chỉnh");
    await until(text(dialog, "Thông tin hiển thị với khách hàng"));
    await until(text(dialog, "Hiệu lực 30 ngày"));
    await evaluate(
      `${query('[aria-label="Cấu hình chia sẻ"]')}.scrollIntoView({ block: "end" }); true`,
    );
    await capture("27-customer-settings");
    await checkCustomExpiry("29-customer-custom");
    await close("Escape");
    await until(customerSelected(4));
    await until(
      `document.activeElement.matches(${JSON.stringify(customerToolbar)})`,
    );
    const rowShare =
      customerRow(linked) + ' button[aria-label^="Chia sẻ theo dõi"]';
    holdCustomerId = linked;
    await prepareSharing("customer-row", rowShare, 2, customerToolbar);
    await until(text(dialog, "Bản xem cấu hình cho một khách hàng"));
    await until(text(group(linked), customerShipmentCount(linked) + " kiện"));
    await capture("28-customer-row-share");
    await button("Tùy chỉnh");
    await button("7 ngày");
    await close("Escape");
    await until(customerSelected(4));
    await until(`document.activeElement.matches(${JSON.stringify(rowShare)})`);
    const largePage = await evaluate("performance.timeOrigin");
    await send("Page.navigate", {
      url:
        baseUrl +
        "/customers?" +
        new URLSearchParams({ q: customerListPrefix, pageSize: "20" }),
    });
    await until(`performance.timeOrigin !== ${largePage} && ${customerReady}`);
    const largeSelection = await evaluate(
      "document.querySelectorAll('tbody tr[data-customer-id]').length",
    );
    assert.ok(largeSelection >= 8 && largeSelection <= 10);
    await click('thead input[type="checkbox"]');
    await until(customerSelected(largeSelection));
    holdCustomerId = linked;
    await prepareSharing("customer-large", customerToolbar, largeSelection * 2);
    await until(
      text(
        "[data-sharing-summary]",
        `${largeSelection}/${largeSelection} khách hàng`,
      ),
    );
    await close("Escape");
    await until(customerSelected(largeSelection));
    await button("Bỏ chọn", "body");
    await until(`${query(customerToolbar)}?.disabled`);
    await click(customerSelection(linked));
    await until(customerSelected(1));
    await typeValue("#customer-search", customerListPrefix + " Z");
    await until(
      `new URLSearchParams(location.search).get("q") === ${JSON.stringify(customerListPrefix + " Z")} && ${customerReady}`,
    );
    await until(
      `${query(customerToolbar)}?.disabled && !${query("[data-customer-selected-count]")}`,
    );
    console.log(
      "CUSTOMER_SHARING_APPLICATION_PASS",
      JSON.stringify({
        selectedAcrossPages: 2,
        knownZero: true,
        positiveCount: customerShipmentCount(linked),
        assignmentPosts: posts.length,
      }),
    );
  } finally {
    holdDetail = false;
    for (const requestId of paused)
      await send("Fetch.continueRequest", { requestId }).catch(() => {});
    await send("Fetch.disable");
    await Promise.allSettled(handling);
    socket.removeEventListener("message", listener);
    await send("Emulation.clearDeviceMetricsOverride");
  }
}
