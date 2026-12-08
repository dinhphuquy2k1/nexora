import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import {
  customerDetailFixture,
  customerListFixture,
} from "../apps/web/test/fixtures/customer-list.ts";
import {
  CustomerStatus,
  CustomerStatusLabelsVi,
} from "../packages/shared/dist/index.js";
import { waitForBrowserDevTools } from "./browser-startup-diagnostics.mjs";
import {
  cleanupBrowserProfile,
  isProcessExited,
  terminateChildProcess,
} from "./browser-teardown.mjs";

const health = {
  status: "ok",
  checks: { database: true, storage: true },
};
const sessionPath = "/api/auth/session";
const user = { id: "workspace-browser-fixture", username: "workspace-probe" };
const routes = [
  ["/", "Tổng quan"],
  ["/settings", "Cài đặt"],
  ["/system", "Trạng thái hệ thống"],
  ["/customers", "QUẢN LÝ KHÁCH HÀNG"],
  ["/shipments/retail", "QUẢN LÝ KIỆN HÀNG TMĐT"],
];
const identityRoutes = routes.slice(3);
const upstreamRequests = [];
const upstreamOrigin = process.env.API_INTERNAL_URL;
assert.match(upstreamOrigin ?? "", /^http:\/\/127\.0\.0\.1:\d+$/);
const baselineDirectory = process.argv[2];
assert.ok(
  baselineDirectory,
  "Pass the baseline checkout directory as an argument",
);
const browser = process.env.CHROME_BIN || "chromium";

let sessionMode = "active";
let serial = 0;
let customerReadHeld = false;
let loseCustomerWriteResponse = false;
const customerQuery = { page: 1, pageSize: 20 };
const customerRows = customerListFixture(customerQuery);
const customer = customerRows.customers[0];
const customerPath = `/api/customers/${customer.id}`;
const customerDetail = customerDetailFixture(customer.id);

const upstream = createServer((request, response) => {
  const { pathname } = new URL(request.url, upstreamOrigin);
  const browserProxy = request.headers["x-workspace-browser-probe"] === "1";
  upstreamRequests.push({ pathname, method: request.method, browserProxy });

  let status = 200;
  let body = {};
  if (pathname === sessionPath) {
    if (sessionMode === "stalled") return;
    if (sessionMode === "unavailable") status = 503;
    else if (sessionMode === "revoked") status = 401;
    else body = { authenticated: true, user };
  } else if (pathname.startsWith("/api/health/")) {
    body = health;
  } else if (sessionMode === "revoked") {
    status = 401;
    body = { code: "UNAUTHORIZED" };
  } else if (pathname === "/api/customers") {
    if (customerReadHeld) return;
    body = customerRows;
  } else if (pathname === customerPath && request.method === "PATCH") {
    const next =
      customer.status === CustomerStatus.ACTIVE
        ? CustomerStatus.INACTIVE
        : CustomerStatus.ACTIVE;
    customer.status = next;
    customer.statusLabel = CustomerStatusLabelsVi[next];
    body = { customer: { ...customerDetail.customer, ...customer } };
    if (loseCustomerWriteResponse) {
      request.socket.destroy();
      return;
    }
  } else if (pathname === "/api/carrier-connections") {
    body = { connections: [] };
  } else if (pathname === "/api/shipments") {
    body = {
      items: [],
      pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
    };
  }
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
});

async function until(check, description) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const result = await check();
    if (result) return result;
    await delay(50);
  }
  throw new Error(`Workspace browser probe did not reach ${description}`);
}

async function measure(directory, port, implemented) {
  const origin = `http://127.0.0.1:${port}`;
  const app = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      String(port),
    ],
    { cwd: resolve(directory, "apps/web"), stdio: "ignore" },
  );
  const profileDir = await mkdtemp(join(tmpdir(), "nexora-workspace-session-"));
  const chrome = spawn(
    browser,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--no-first-run",
      "--remote-debugging-port=0",
      `--user-data-dir=${profileDir}`,
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  let socket;

  try {
    await until(async () => {
      assert.equal(isProcessExited(app), false, "Compiled Next server exited");
      try {
        return (
          await fetch(`${origin}/login`, { signal: AbortSignal.timeout(700) })
        ).ok;
      } catch {
        return false;
      }
    }, "Next readiness");
    const { wsUrl } = await waitForBrowserDevTools({
      profileDir,
      child: chrome,
    });
    socket = new globalThis.WebSocket(wsUrl);
    await once(socket, "open");
    const pending = new Map();
    const browserRequests = [];
    let commandId = 0;

    socket.addEventListener("message", ({ data }) => {
      const message = JSON.parse(data);
      const command = pending.get(message.id);
      if (command) {
        pending.delete(message.id);
        if (message.error) command.reject(new Error(command.method));
        else command.resolve(message.result);
      }
      if (message.method === "Network.requestWillBeSent") {
        const { request, type } = message.params;
        const url = new URL(request.url);
        if (url.origin !== origin) return;
        const headers = Object.fromEntries(
          Object.entries(request.headers).map(([key, value]) => [
            key.toLowerCase(),
            value,
          ]),
        );
        browserRequests.push({
          path: url.pathname,
          method: request.method,
          type,
          flight: headers.rsc === "1",
          prefetch: Boolean(
            headers["next-router-prefetch"] ||
              headers["next-router-segment-prefetch"],
          ),
        });
      }
    });

    const send = (method, params = {}) =>
      new Promise((resolveCommand, reject) => {
        const id = ++commandId;
        const timer = AbortSignal.timeout(10_000);
        timer.addEventListener(
          "abort",
          () => {
            if (pending.delete(id))
              reject(new Error(`CDP timeout on ${method}`));
          },
          { once: true },
        );
        pending.set(id, { method, resolve: resolveCommand, reject });
        socket.send(JSON.stringify({ id, method, params }));
      });
    const evaluate = async (expression) => {
      const reply = await send("Runtime.evaluate", {
        expression,
        returnByValue: true,
      });
      assert.equal(Boolean(reply.exceptionDetails), false, expression);
      return reply.result.value;
    };
    const ready = (path, extra) =>
      until(
        () =>
          evaluate(
            `window.location.pathname === ${JSON.stringify(path)} && (${extra})`,
          ),
        path,
      );
    const navigate = (path) => send("Page.navigate", { url: origin + path });
    const hasShell = 'Boolean(document.querySelector("#workspace-content"))';
    const alertVisible =
      'Boolean([...document.querySelectorAll("[role=alert]")].find(el => el.textContent.includes("Dịch vụ không khả dụng") && el.getBoundingClientRect().width > 0))';
    const setViewport = (width, height) =>
      send("Emulation.setDeviceMetricsOverride", {
        width,
        height,
        deviceScaleFactor: 1,
        mobile: false,
      });

    await send("Page.enable");
    await send("Network.enable");
    await send("Network.setExtraHTTPHeaders", {
      headers: { "x-workspace-browser-probe": "1" },
    });
    // Keep Next Link clicks intact while suppressing viewport-triggered prefetch.
    await send("Page.addScriptToEvaluateOnNewDocument", {
      source: `
      const NativeObserver = window.IntersectionObserver;
      window.IntersectionObserver = class extends NativeObserver {
        observe(target) {
          if (!(target instanceof HTMLAnchorElement)) super.observe(target);
        }
      };
      window.workspaceProbeDocument = Math.random();
    `,
    });

    await navigate("/customers");
    await ready(
      "/login",
      'new URLSearchParams(location.search).get("from") === "/customers"',
    );
    await send("Network.setCookie", {
      name: "nexora_session",
      value: "disposable-workspace-fixture",
      url: origin,
      httpOnly: true,
    });
    const countBrowserSession = (start) =>
      browserRequests
        .slice(start)
        .filter((entry) => entry.method === "GET" && entry.path === sessionPath)
        .length;
    const countServerSession = (start) =>
      upstreamRequests
        .slice(start)
        .filter(
          (entry) =>
            entry.method === "GET" &&
            entry.pathname === sessionPath &&
            !entry.browserProxy,
        ).length;

    async function mount(width = 1280, height = 850) {
      sessionMode = "active";
      await setViewport(width, height);
      const browserStart = browserRequests.length;
      const upstreamStart = upstreamRequests.length;
      const probe = String(++serial);
      await navigate(`/settings/carrier-connections?probe=${probe}`);
      await ready(
        "/settings/carrier-connections",
        `${hasShell} && new URLSearchParams(location.search).get("probe") === "${probe}"`,
      );
      const accountSelector =
        'button[aria-label="Tài khoản người dùng: workspace-probe"]';
      const account = `document.querySelector(${JSON.stringify(accountSelector)})`;
      await until(async () => {
        await evaluate(`${account}?.click()`);
        return evaluate(`${account}?.getAttribute("aria-expanded") === "true"`);
      }, "AccountMenu hydration");
      await evaluate(`${account}.click()`);
      // The passive mounting effects have run once the AccountMenu can open.
      // Wait for a request known to originate in the hydrated Carrier Page too.
      await until(
        () =>
          browserRequests
            .slice(browserStart)
            .some((entry) => entry.path === "/api/carrier-connections"),
        "hydrated Carrier request",
      );
      assert.equal(countServerSession(upstreamStart), 1, "Workspace bootstrap");
      return countBrowserSession(browserStart);
    }

    async function softNavigate(path) {
      const documentId = await evaluate("window.workspaceProbeDocument");
      const first = browserRequests.length;
      await evaluate(
        `document.querySelector(${JSON.stringify(`aside nav a[href="${path}"]`)}).click()`,
      );
      await until(
        () =>
          browserRequests
            .slice(first)
            .some(
              (entry) => entry.path === path && entry.flight && !entry.prefetch,
            ),
        `fresh RSC request for ${path}`,
      );
      return async () => {
        assert.equal(
          await evaluate("window.workspaceProbeDocument"),
          documentId,
          path,
        );
        assert.ok(
          !browserRequests
            .slice(first)
            .some(
              (entry) =>
                entry.path === path &&
                (entry.type === "Document" || entry.prefetch),
            ),
          path,
        );
      };
    }

    const counts = { account: await mount(), server: {}, direct: {} };
    for (const [path, heading] of routes) {
      await mount();
      const start = upstreamRequests.length;
      const assertSoft = await softNavigate(path);
      await ready(
        path,
        `${hasShell} && document.querySelector("main")?.textContent.includes(${JSON.stringify(heading)})`,
      );
      await assertSoft();
      counts.server[path] = countServerSession(start);
    }

    for (const [path, heading] of identityRoutes) {
      const start = upstreamRequests.length;
      await navigate(`${path}?probe=${++serial}`);
      await ready(
        path,
        `${hasShell} && document.querySelector("main")?.textContent.includes(${JSON.stringify(heading)})`,
      );
      counts.direct[path] = countServerSession(start);
      assert.equal(
        counts.direct[path],
        1,
        `Layout and ${path} share verification`,
      );
    }

    if (!implemented) return { counts };
    assert.equal(counts.account, 0);
    assert.deepEqual(Object.values(counts.server), [0, 0, 0, 1, 1]);

    for (const [path] of identityRoutes) {
      await mount();
      sessionMode = "revoked";
      const start = upstreamRequests.length;
      const assertSoft = await softNavigate(path);
      await ready(
        "/login",
        `new URLSearchParams(location.search).get("from") === ${JSON.stringify(path)}`,
      );
      await assertSoft();
      assert.ok(countServerSession(start) >= 1);
    }

    const shellBounds = `["header", "aside"].map((selector) => {
      const { x, y, width, height } = document.querySelector(selector).getBoundingClientRect();
      return { x, y, width, height };
    })`;
    const geometry = [];
    for (const [width, height] of [
      [1280, 850],
      [390, 844],
    ]) {
      for (const [path] of identityRoutes) {
        await mount(width, height);
        const mountedBounds = await evaluate(shellBounds);
        sessionMode = "unavailable";
        const assertSoft = await softNavigate(path);
        await ready(path, `${hasShell} && ${alertVisible}`);
        await assertSoft();
        assert.deepEqual(await evaluate(shellBounds), mountedBounds);
        geometry.push(
          await evaluate(`(() => {
          const main = document.querySelector("main");
          const card = main.querySelector("[role=alert]");
          const rect = card.getBoundingClientRect();
          const heading = document.querySelector("header").getBoundingClientRect();
          const sidebar = document.querySelector("aside").getBoundingClientRect();
          return {
            viewport: window.innerWidth,
            mainCount: document.querySelectorAll("main").length,
            contained: rect.left >= main.getBoundingClientRect().left && rect.right <= main.getBoundingClientRect().right,
            viewportWrapper: card.parentElement.getBoundingClientRect().height >= window.innerHeight,
            horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
            headerHeight: heading.height,
            sidebarHeight: sidebar.height,
          };
        })()`),
        );
      }
      sessionMode = "unavailable";
      await navigate(`/?probe=${++serial}`);
      await ready("/", `!${hasShell} && ${alertVisible}`);
      const full = await evaluate(`({
        mainCount: document.querySelectorAll("main").length,
        fullHeight: document.querySelector("main").getBoundingClientRect().height >= window.innerHeight,
        horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
      })`);
      assert.deepEqual(full, {
        mainCount: 1,
        fullHeight: true,
        horizontalOverflow: false,
      });
    }

    for (const record of geometry) {
      assert.equal(record.mainCount, 1);
      assert.equal(record.contained, true);
      assert.equal(record.viewportWrapper, false);
      assert.equal(record.horizontalOverflow, false);
      assert.equal(record.headerHeight, 56);
    }

    sessionMode = "stalled";
    await navigate(`/login?probe=${++serial}`);
    await ready(
      "/login",
      'Boolean(document.querySelector("form")) && Boolean(document.querySelector("[role=alert]"))',
    );
    assert.equal(await evaluate(hasShell), false);

    sessionMode = "active";
    await navigate(`/customers?probe=${++serial}`);
    const power = "main tbody button[aria-busy]";
    const reload = 'button[aria-label="Làm mới"]';
    const enabled = (selector) =>
      `Boolean(document.querySelector(${JSON.stringify(selector + ":not(:disabled)")}))`;
    await ready("/customers", enabled(power));
    await evaluate(`(() => {
      const nativeTimeout = AbortSignal.timeout;
      window.fixtureDeadlines = [];
      window.restoreFixtureTimeout = () => { AbortSignal.timeout = nativeTimeout; };
      AbortSignal.timeout = (ms) => {
        window.fixtureDeadlines.push(ms);
        return nativeTimeout(ms === 30000 ? 700 : ms);
      };
    })()`);
    const confirmedWrite = "Đã cập nhật trạng thái khách hàng.";
    const unknownWrite = "Chưa xác định được kết quả";
    const customerReconciliation = {};
    try {
      for (const [outcome, message] of [
        ["confirmed", confirmedWrite],
        ["unknown", unknownWrite],
      ]) {
        customerReadHeld = true;
        loseCustomerWriteResponse = outcome === "unknown";
        const start = upstreamRequests.length;
        const budgetStart = await evaluate("window.fixtureDeadlines.length");
        await evaluate(
          `document.querySelector(${JSON.stringify(power)}).click()`,
        );
        await until(
          () =>
            evaluate(
              `Boolean(document.querySelector("main [data-customer-error]")) && !${enabled(power)}`,
            ),
          `Customer ${outcome} write reconciliation timeout`,
        );
        assert.equal(
          await evaluate(
            `Array.from(document.querySelectorAll("[data-toast-message]")).some(el => el.textContent.includes(${JSON.stringify(message)}))`,
          ),
          true,
        );
        assert.deepEqual(
          await evaluate(`window.fixtureDeadlines.slice(${budgetStart})`),
          [30_000],
        );
        const retry = `Array.from(document.querySelectorAll("main button")).find(el => el.textContent.includes("Đối chiếu lại dữ liệu"))`;
        customerReadHeld = false;
        await evaluate(`${retry}.click()`);
        await until(
          () => evaluate(enabled(power)),
          "Customer GET-only recovery",
        );
        const writes = upstreamRequests
          .slice(start)
          .filter(
            (entry) =>
              entry.pathname === customerPath && entry.method === "PATCH",
          ).length;
        const reads = upstreamRequests
          .slice(start)
          .filter(
            (entry) =>
              entry.pathname === "/api/customers" && entry.method === "GET",
          ).length;
        assert.equal(writes, 1);
        assert.equal(reads, 2);
        customerReconciliation[outcome] = { writes, reads };
      }
    } finally {
      customerReadHeld = false;
      loseCustomerWriteResponse = false;
      await evaluate("window.restoreFixtureTimeout()");
    }

    await ready("/customers", enabled(reload));
    sessionMode = "revoked";
    await evaluate(
      "document.querySelector('button[aria-label=\"Làm mới\"]').click()",
    );
    await ready(
      "/login",
      'new URLSearchParams(location.search).get("from").startsWith("/customers")',
    );

    return {
      counts,
      geometry,
      directAdmission: true,
      softRedirects: true,
      bootstrapUnavailable: true,
      loginTimeout: true,
      protected401: true,
      customerReconciliation,
    };
  } finally {
    socket?.close();
    const shutdown = await Promise.all([
      terminateChildProcess(chrome),
      terminateChildProcess(app),
    ]);
    assert.ok(shutdown.every(({ exited }) => exited));
    await cleanupBrowserProfile(profileDir);
  }
}

upstream.listen(Number(new URL(upstreamOrigin).port), "127.0.0.1");
await once(upstream, "listening");
try {
  const baseline = await measure(baselineDirectory, 3472, false);
  const implementation = await measure(".", 3473, true);
  assert.equal(baseline.counts.account, 1);
  assert.deepEqual(Object.values(baseline.counts.server), [1, 1, 1, 1, 1]);
  console.log(JSON.stringify({ baseline, implementation }, null, 2));
} finally {
  upstream.close();
  upstream.closeAllConnections();
  await once(upstream, "close");
}
