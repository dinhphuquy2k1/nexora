import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { clearTimeout, setTimeout } from "node:timers";
import { pathToFileURL } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import {
  verifyWorkspaceBuild,
  workspaceSourceIdentity,
} from "./workspace-session-browser-build.mjs";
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
const sessionFixture = "disposable-workspace-fixture";
const rejectedCustomerName = "Workspace fixture rejected row";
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
export function parseWorkspaceBrowserArgs(args) {
  assert.equal(
    args.length,
    1,
    "Usage: workspace-session-browser-checks.mjs --head-only | <baseline-checkout>",
  );
  if (args[0] === "--head-only") return { mode: "head-only" };
  assert.ok(
    args[0] && !args[0].startsWith("-"),
    "Expected a baseline checkout path or --head-only",
  );
  return { mode: "comparison", baselineDirectory: resolve(args[0]) };
}

function resolveBrowser() {
  const candidates = process.env.CHROME_BIN
    ? [process.env.CHROME_BIN]
    : ["google-chrome", "chromium", "chromium-browser"];
  for (const executable of candidates) {
    const result = spawnSync(executable, ["--version"], {
      encoding: "utf8",
      timeout: 5000,
    });
    if (result.status === 0 && result.stdout.trim())
      return { executable, version: result.stdout.trim() };
  }
  throw new Error(
    "A working Chrome/Chromium executable is required. Set CHROME_BIN.",
  );
}

let sessionMode = "active";
let serial = 0;
let customerReadHeld = false;
let sessionDelay = 0;
let protectedMode = "normal";
let loseCustomerWriteResponse = false;
let customerPath;

async function createUpstream() {
  const { customerDetailFixture, customerListFixture } = await import(
    "../apps/web/test/fixtures/customer-list.ts"
  );
  const { CustomerStatus, CustomerStatusLabelsVi } = await import(
    "../packages/shared/dist/index.js"
  );
  const customerQuery = { page: 1, pageSize: 20 };
  const customerRows = customerListFixture(customerQuery);
  const customer = customerRows.customers[0];
  customerPath = `/api/customers/${customer.id}`;
  const customerDetail = customerDetailFixture(customer.id);

  return createServer((request, response) => {
    const { pathname, searchParams } = new URL(request.url, upstreamOrigin);
    const probe = searchParams.get("q");
    const nativeCase =
      pathname === "/api/customers" && probe?.startsWith("workspace-native-")
        ? probe.slice("workspace-native-".length)
        : undefined;
    const browserProxy = request.headers["x-workspace-browser-probe"] === "1";
    const record = {
      pathname,
      method: request.method,
      browserProxy,
      nativeCase,
      status: null,
    };
    upstreamRequests.push(record);

    if (nativeCase) {
      if (nativeCase === "headers-timeout") return;
      if (
        nativeCase === "body-timeout" ||
        nativeCase === "body-cancel" ||
        nativeCase === "held-401"
      ) {
        record.status = nativeCase === "held-401" ? 401 : 200;
        response.writeHead(record.status, {
          "content-type": "application/json",
        });
        response.write("{");
        return;
      }
      if (nativeCase === "malformed-401" || nativeCase === "valid-401") {
        record.status = 401;
        response.writeHead(401, { "content-type": "application/json" });
        response.end(
          nativeCase === "valid-401" ? '{"code":"UNAUTHORIZED"}' : "{",
        );
        return;
      }
    }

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
      if (pathname === "/api/customers") {
        body = {
          ...customerRows,
          code: "UNAUTHORIZED",
          customers: [{ ...customer, name: rejectedCustomerName }],
        };
      }
    } else if (pathname === "/api/customers") {
      if (customerReadHeld) return;
      if (protectedMode === "unavailable") {
        status = 503;
      } else {
        body = customerRows;
      }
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
    } else if (pathname === "/api/shipments/search") {
      body = {
        items: [],
        pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
      };
    }
    const respond = () => {
      record.status = status;
      response.writeHead(status, { "content-type": "application/json" });
      response.end(JSON.stringify(body));
    };
    if (pathname === sessionPath && sessionDelay) {
      const timer = setTimeout(respond, sessionDelay);
      response.once("close", () => clearTimeout(timer));
    } else {
      respond();
    }
  });
}

async function until(check, description) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const result = await check();
    if (result) return result;
    await delay(50);
  }
  throw new Error(`Workspace browser probe did not reach ${description}`);
}

async function measure(
  directory,
  port,
  implemented,
  browser,
  evidence,
  nativeFixture = null,
) {
  const origin = `http://127.0.0.1:${port}`;
  let profileDir, app, chrome, socket;
  let scenarioFailed = false;
  const startupErrors = [];
  try {
    profileDir = await mkdtemp(join(tmpdir(), "nexora-workspace-session-"));
    app = spawn(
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
    chrome = spawn(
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
    for (const child of [app, chrome])
      child.on("error", (error) =>
        startupErrors.push(error.code ?? error.name),
      );

    await until(async () => {
      assert.deepEqual(startupErrors, [], "Child process launch failed");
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
    await once(socket, "open", { signal: AbortSignal.timeout(10_000) });
    const pending = new Map();
    const browserRequests = [];
    const networkById = new Map();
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
        const observed = {
          path: url.pathname,
          method: request.method,
          type,
          flight: headers.rsc === "1",
          prefetch: Boolean(
            headers["next-router-prefetch"] ||
              headers["next-router-segment-prefetch"],
          ),
        };
        browserRequests.push(observed);
        networkById.set(message.params.requestId, observed);
      }
      if (message.method === "Network.responseReceived") {
        const observed = networkById.get(message.params.requestId);
        if (observed) observed.status = message.params.response.status;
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
    const evaluate = async (expression, awaitPromise = false, contextId) => {
      const reply = await send("Runtime.evaluate", {
        expression,
        returnByValue: true,
        awaitPromise,
        contextId,
      });
      if (reply.exceptionDetails)
        throw new Error(
          reply.exceptionDetails.exception?.description ??
            reply.exceptionDetails.text,
        );
      return reply.result.value;
    };
    const ready = (path, extra, description = path) =>
      until(
        () =>
          evaluate(
            `window.location.pathname === ${JSON.stringify(path)} && (${extra})`,
          ),
        description,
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
      window.workspaceProbeDocument = Math.random();
      ${
        nativeFixture
          ? ""
          : `const NativeObserver = window.IntersectionObserver;
      window.IntersectionObserver = class extends NativeObserver {
        observe(target) {
          if (!(target instanceof HTMLAnchorElement)) super.observe(target);
        }
      };
      `
      }
    `,
    });

    await navigate("/customers");
    await ready(
      "/login",
      'new URLSearchParams(location.search).get("from") === "/customers"',
    );
    await send("Network.setCookie", {
      name: "nexora_session",
      value: sessionFixture,
      url: origin,
      httpOnly: true,
    });
    const countBrowserSession = (start) =>
      browserRequests
        .slice(start)
        .filter((entry) => entry.method === "GET" && entry.path === sessionPath)
        .length;
    const serverSessionRequests = (start) =>
      upstreamRequests
        .slice(start)
        .filter(
          (entry) =>
            entry.method === "GET" &&
            entry.pathname === sessionPath &&
            !entry.browserProxy,
        );
    const countServerSession = (start) => serverSessionRequests(start).length;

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
      if (!nativeFixture)
        assert.equal(
          countServerSession(upstreamStart),
          1,
          "Workspace bootstrap",
        );
      return countBrowserSession(browserStart);
    }

    if (nativeFixture) {
      const navigation = [];
      evidence.navigation = navigation;
      const link = (path) =>
        `document.querySelector(${JSON.stringify(`aside nav a[href="${path}"]`)})`;
      const record = async (name, path, action) => {
        const originalDocument = await evaluate(
          "window.workspaceProbeDocument",
        );
        const start = browserRequests.length;
        const upstreamStart = upstreamRequests.length;
        await action();
        const heading = routes.find(([href]) => href === path)[1];
        await ready(
          path,
          `${hasShell} && document.querySelector("main")?.textContent.includes(${JSON.stringify(heading)})`,
        );
        assert.equal(
          await evaluate("window.workspaceProbeDocument"),
          originalDocument,
        );
        const entries = browserRequests.slice(start);
        const relevant = entries.filter((entry) => entry.path === path);
        const prefetch = entries
          .filter((entry) => entry.prefetch)
          .map((entry) => entry.path);
        const freshFlight = relevant.filter(
          (entry) => entry.flight && !entry.prefetch,
        ).length;
        const document = relevant.filter(
          (entry) => entry.type === "Document",
        ).length;
        const result = {
          name,
          path,
          prefetch,
          freshFlight,
          document,
          serverSession: countServerSession(upstreamStart),
          browserApi: entries
            .filter((entry) => entry.path.startsWith("/api/"))
            .map(({ path, method, status }) => ({ path, method, status })),
          reused: freshFlight === 0 && document === 0,
        };
        navigation.push(result);
        return result;
      };

      const prefetchStart = browserRequests.length;
      await mount();
      const { x, y } = await evaluate(`(() => {
        const element = ${link("/customers")};
        element.scrollIntoView({ block: "nearest" });
        const rect = element.getBoundingClientRect();
        return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
      })()`);
      await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
      await delay(650);
      evidence.viewportPrefetch = browserRequests
        .slice(prefetchStart)
        .filter((entry) => entry.prefetch)
        .map(({ path, status }) => ({ path, status }));
      const click = (path) => evaluate(`${link(path)}.click()`);
      await record("visit Customers", "/customers", () => click("/customers"));
      await ready(
        "/customers",
        'Boolean(document.querySelector("main tbody tr"))',
      );
      await record("leave for Settings", "/settings", () => click("/settings"));
      const back = await record("Back to Customers", "/customers", () =>
        evaluate("history.back()"),
      );
      await record("Forward to Settings", "/settings", () =>
        evaluate("history.forward()"),
      );
      assert.ok(
        back.reused && back.serverSession === 0,
        "Expected observed Customers history reuse without server verification",
      );
      await record("Back to previously visited Customers", "/customers", () =>
        evaluate("history.back()"),
      );
      await ready(
        "/customers",
        'Boolean(document.querySelector("main tbody tr"))',
      );

      const { frameTree } = await send("Page.getFrameTree");
      // Instrument native globals in a separate JS world so production Link
      // prefetch and feature traffic cannot overwrite the fixture's signals.
      const { executionContextId } = await send("Page.createIsolatedWorld", {
        frameId: frameTree.frame.id,
        worldName: "nexora-workspace-transport",
      });
      await evaluate(nativeFixture, false, executionContextId);
      const nativeStart = upstreamRequests.length;
      evidence.nativeTransport = await evaluate(
        "runWorkspaceTransportProbe()",
        true,
        executionContextId,
      );
      assert.deepEqual(
        upstreamRequests
          .slice(nativeStart)
          .map(({ nativeCase }) => nativeCase)
          .filter(Boolean),
        [
          "headers-timeout",
          "body-timeout",
          "body-cancel",
          "independent",
          "malformed-401",
          "held-401",
          "valid-401",
        ],
        "A pre-aborted caller must never dispatch HTTP",
      );

      const refresh = () =>
        evaluate(
          `document.querySelector('button[aria-label="Làm mới"]').click()`,
        );
      const refreshEnabled = `Boolean(document.querySelector('button[aria-label="Làm mới"]:not(:disabled)'))`;
      protectedMode = "unavailable";
      try {
        await ready("/customers", refreshEnabled);
        await refresh();
        await ready(
          "/customers",
          `${hasShell} && Boolean(document.querySelector("[data-customer-error]"))`,
        );
      } finally {
        protectedMode = "normal";
      }
      await ready("/customers", refreshEnabled);
      await refresh();
      await ready(
        "/customers",
        'Boolean(document.querySelector("main tbody tr"))',
      );
      await ready("/customers", refreshEnabled);

      await evaluate(`(() => {
        window.workspaceExpiryMasks = 0;
        window.workspaceRejectedRowVisible = false;
        const main = document.querySelector("#workspace-content");
        new MutationObserver(() => {
          if (main.textContent.includes("Phiên làm việc đã hết hạn.")) window.workspaceExpiryMasks++;
          if (main.textContent.includes(${JSON.stringify(rejectedCustomerName)})) window.workspaceRejectedRowVisible = true;
        }).observe(main, { childList: true, subtree: true });
      })()`);
      sessionMode = "revoked";
      const netStart = browserRequests.length;
      const denialStart = upstreamRequests.length;
      await refresh();
      await ready(
        "/login",
        'new URLSearchParams(location.search).get("from") === "/customers"',
      );
      assert.equal(await evaluate("window.workspaceExpiryMasks"), 1);
      assert.equal(await evaluate("window.workspaceRejectedRowVisible"), false);
      assert.equal(
        await evaluate(
          'Boolean(document.querySelector("#workspace-content, main tbody tr"))',
        ),
        false,
      );
      assert.equal(
        browserRequests
          .slice(netStart)
          .filter(({ path, prefetch }) => path === "/login" && !prefetch)
          .length,
        1,
      );
      const deniedReads = upstreamRequests
        .slice(denialStart)
        .filter(({ pathname }) => pathname === "/api/customers");
      assert.equal(deniedReads.length, 1);
      assert.equal(deniedReads[0].status, 401);

      const freshStart = upstreamRequests.length;
      const freshResponse = await fetch(
        `${origin}/customers?probe=fresh-after-revoke`,
        {
          redirect: "manual",
          headers: { cookie: `nexora_session=${sessionFixture}` },
          signal: AbortSignal.timeout(10_000),
        },
      );
      assert.equal(
        freshResponse.status,
        307,
        "identity entry rejects before following Login",
      );
      const destination = new URL(
        freshResponse.headers.get("location"),
        origin,
      );
      assert.equal(destination.pathname, "/login");
      assert.equal(destination.searchParams.get("from"), "/customers");
      await freshResponse.body?.cancel();
      assert.equal(
        countServerSession(freshStart),
        1,
        "identity request verifies before redirect",
      );
      const priorDocument = await evaluate("window.workspaceProbeDocument");
      await navigate("/customers?probe=fresh-after-revoke");
      await ready(
        "/login",
        `window.workspaceProbeDocument !== ${priorDocument} && new URLSearchParams(location.search).get("from") === "/customers"`,
      );
      assert.ok(
        !upstreamRequests
          .slice(freshStart)
          .some(({ pathname }) => pathname === "/api/customers"),
      );
      evidence.revocation = {
        protectedStatus: 401,
        masks: 1,
        redirects: 1,
        freshServerAdmission: true,
        rejectedReadRendered: false,
        protected503Stayed: true,
      };
      return evidence;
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

    const counts = {
      bootstrap: 1,
      account: await mount(),
      server: {},
      direct: {},
    };
    evidence.counts = counts;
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
    evidence.geometry = geometry;
    evidence.fullScreenGeometry = [];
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
      evidence.fullScreenGeometry.push({ width, height, ...full });
    }

    for (const record of geometry) {
      assert.equal(record.mainCount, 1);
      assert.equal(record.contained, true);
      assert.equal(record.viewportWrapper, false);
      assert.equal(record.horizontalOverflow, false);
      assert.equal(record.headerHeight, 56);
    }

    const retryAction =
      'Array.from(document.querySelectorAll("[role=alert] button")).find(el => ["Thử lại", "Đang thử lại…"].includes(el.textContent.trim()))';
    const retryReady = `Boolean((${retryAction}) && !(${retryAction}).disabled)`;
    const retryBusy = `Boolean((${retryAction})?.disabled && (${retryAction})?.getAttribute("aria-busy") === "true" && (${retryAction})?.textContent.trim() === "Đang thử lại…")`;
    const retry = () => evaluate(`(${retryAction}).click()`);
    const assertIdentity = (path) =>
      ready(
        path,
        `${hasShell} && Boolean(document.querySelector('button[aria-label="Tài khoản người dùng: workspace-probe"]'))`,
      );
    const retryStart = upstreamRequests.length;
    const retryCases = [];
    evidence.retry = retryCases;

    sessionMode = "unavailable";
    await navigate("/customers?q=workspace-retry");
    await ready(
      "/customers",
      `document.readyState === "complete" && !${hasShell} && ${alertVisible} && ${retryReady}`,
      "full-screen retry control",
    );
    await evaluate(
      "new Promise(resolve => requestIdleCallback(resolve, { timeout: 1000 }))",
      true,
    );
    assert.equal(await evaluate(`(${retryAction}).type`), "button");
    await send("Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "Tab",
      code: "Tab",
      windowsVirtualKeyCode: 9,
    });
    await send("Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "Tab",
      code: "Tab",
      windowsVirtualKeyCode: 9,
    });
    assert.equal(
      await evaluate(`document.activeElement === (${retryAction})`),
      true,
    );
    await evaluate(`(() => {
      window.workspaceRetryInputs = [];
      for (const type of ["keydown", "keyup", "click"]) {
        (${retryAction}).addEventListener(type, (event) =>
          window.workspaceRetryInputs.push([event.type, event.key ?? "", event.isTrusted]));
      }
    })()`);
    const failedStart = upstreamRequests.length;
    sessionDelay = 2500;
    try {
      await send("Input.dispatchKeyEvent", {
        type: "rawKeyDown",
        key: " ",
        code: "Space",
        windowsVirtualKeyCode: 32,
      });
      await send("Input.dispatchKeyEvent", {
        type: "keyUp",
        key: " ",
        code: "Space",
        windowsVirtualKeyCode: 32,
      });
      evidence.keyboardActivation = await evaluate(
        "window.workspaceRetryInputs",
      );
      assert.deepEqual(evidence.keyboardActivation, [
        ["keydown", " ", true],
        ["keyup", " ", true],
        ["click", "", true],
      ]);
      await ready("/customers", retryBusy, "keyboard retry pending");
      await retry();
      await ready(
        "/customers",
        `!${hasShell} && ${alertVisible} && ${retryReady}`,
      );
    } finally {
      sessionDelay = 0;
    }
    assert.equal(
      countServerSession(failedStart),
      1,
      "pending activation and 503 must only verify once",
    );
    retryCases.push(
      "keyboard, pending duplicate guard and 503 remains recoverable",
    );

    sessionMode = "stalled";
    await retry();
    await ready("/customers", retryBusy, "stalled retry pending");
    await ready(
      "/customers",
      `!${hasShell} && ${alertVisible} && ${retryReady}`,
    );
    retryCases.push("server verification timeout leaves usable fallback");
    sessionMode = "active";
    await retry();
    await assertIdentity("/customers");
    await ready(
      "/customers",
      'document.querySelector("main")?.textContent.includes("QUẢN LÝ KHÁCH HÀNG")',
    );
    assert.equal(await evaluate("location.search"), "?q=workspace-retry");
    retryCases.push("full-screen recovery with identity and query");

    await mount();
    sessionMode = "unavailable";
    await softNavigate("/customers");
    await ready(
      "/customers",
      `${hasShell} && ${alertVisible} && ${retryReady}`,
    );
    await evaluate(
      'history.replaceState(null, "", "/customers?q=inline-retry")',
    );
    sessionMode = "active";
    await retry();
    await assertIdentity("/customers");
    await ready(
      "/customers",
      'document.querySelector("main")?.textContent.includes("QUẢN LÝ KHÁCH HÀNG")',
    );
    assert.equal(await evaluate("location.search"), "?q=inline-retry");
    retryCases.push("inline recovery with identity and query");

    const inlineOutageStart = upstreamRequests.length;
    const inlineOutageBrowserStart = browserRequests.length;
    const previousMode = sessionMode;
    const previousDelay = sessionDelay;
    try {
      await mount();
      sessionMode = "unavailable";
      const assertSoft = await softNavigate("/customers");
      await ready(
        "/customers",
        `${hasShell} && ${alertVisible} && ${retryReady}`,
      );
      await assertSoft();

      const query = "?q=inline-retry-outage";
      const documentId = await evaluate("window.workspaceProbeDocument");
      const sameDocumentAndQuery = `window.workspaceProbeDocument === ${documentId} && location.search === ${JSON.stringify(query)}`;
      await evaluate(
        `history.replaceState(null, "", ${JSON.stringify("/customers" + query)})`,
      );
      await ready(
        "/customers",
        `${sameDocumentAndQuery} && ${hasShell} && ${alertVisible} && ${retryReady}`,
      );

      sessionDelay = 2500;
      const networkStart = browserRequests.length;
      const outageRetryStart = upstreamRequests.length;
      await retry();
      await ready(
        "/customers",
        `${sameDocumentAndQuery} && ${hasShell} && ${retryBusy}`,
        "inline outage retry pending",
      );
      await until(
        () =>
          serverSessionRequests(outageRetryStart).some(
            ({ status }) => status === 503,
          ),
        "new server verification returning 503",
      );
      const customerHeadingVisible =
        'Boolean(document.querySelector("#customer-heading"))';
      const retryEnabled = `${retryReady} && (${retryAction}).getAttribute("aria-busy") === "false" && (${retryAction}).textContent.trim() === "Thử lại"`;
      await ready(
        "/customers",
        `${sameDocumentAndQuery} && !${hasShell} && !${customerHeadingVisible} && document.querySelectorAll("main").length === 1 && ${alertVisible} && ${retryEnabled}`,
        "inline outage retry settles on full-screen fallback",
      );
      const unavailableVerifications = serverSessionRequests(
        outageRetryStart,
      ).map(({ status }) => status);
      assert.deepEqual(
        unavailableVerifications,
        [503],
        "inline retry shares one 503 verification across Layout and Page",
      );
      assert.ok(
        !upstreamRequests
          .slice(outageRetryStart)
          .some(({ pathname }) => pathname === "/api/customers"),
        "unavailable retry must not load protected Customers",
      );

      sessionDelay = 0;
      sessionMode = "active";
      const recoveryRetryStart = upstreamRequests.length;
      await retry();
      await assertIdentity("/customers");
      await ready(
        "/customers",
        `${sameDocumentAndQuery} && ${customerHeadingVisible} && !${alertVisible}`,
        "full-screen retry restores the same Customers route",
      );
      const recoveredVerifications = serverSessionRequests(
        recoveryRetryStart,
      ).map(({ status }) => status);
      assert.deepEqual(
        recoveredVerifications,
        [200],
        "recovery shares one 200 verification across Layout and Page",
      );
      assert.ok(
        !browserRequests
          .slice(networkStart)
          .some(({ path, type }) => path === "/login" || type === "Document"),
        "both retries must stay in the same document without a login redirect",
      );
      const isWrite = ({ method }) =>
        ["POST", "PATCH", "PUT", "DELETE"].includes(method);
      const writes = upstreamRequests
        .slice(inlineOutageStart)
        .filter(isWrite).length;
      const browserWrites = browserRequests
        .slice(inlineOutageBrowserStart)
        .filter(isWrite).length;
      assert.equal(writes, 0, "admission retries must not write upstream");
      assert.equal(
        browserWrites,
        0,
        "admission retries must not dispatch browser writes",
      );

      retryCases.push({
        name: "inline retry during a continued outage",
        stages: [
          "inline",
          "pending",
          "full-screen unavailable",
          "retry enabled",
          "recovered",
        ],
        serverVerifications: [unavailableVerifications, recoveredVerifications],
        writes,
        browserWrites,
        pathname: "/customers",
        query,
        sameDocument: true,
      });
    } finally {
      sessionDelay = previousDelay;
      sessionMode = previousMode;
    }

    sessionMode = "unavailable";
    await navigate("/shipments/retail");
    await ready(
      "/shipments/retail",
      `document.readyState === "complete" && !${hasShell} && ${alertVisible} && ${retryReady}`,
    );
    await evaluate(
      "new Promise(resolve => requestIdleCallback(resolve, { timeout: 1000 }))",
      true,
    );
    const revokedRetryStart = upstreamRequests.length;
    sessionMode = "revoked";
    await retry();
    await ready("/login", '!document.querySelector("#workspace-content")');
    assert.ok(
      !upstreamRequests
        .slice(revokedRetryStart)
        .some(({ pathname }) => pathname === "/api/shipments/search"),
    );
    assert.ok(
      upstreamRequests
        .slice(retryStart)
        .every(({ method }) => method === "GET" || method === "HEAD"),
    );
    retryCases.push(
      "401 retry goes to Login without Retail read or replayed write",
    );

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
    evidence.customerReconciliation = customerReconciliation;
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
  } catch (error) {
    scenarioFailed = true;
    throw error;
  } finally {
    socket?.close();
    const shutdown = await Promise.allSettled([
      terminateChildProcess(chrome),
      terminateChildProcess(app),
    ]);
    await cleanupBrowserProfile(profileDir)
      .then(() => {
        assert.ok(
          shutdown.every(
            (result) => result.status === "fulfilled" && result.value.exited,
          ),
          "Owned process cleanup failed",
        );
      })
      .catch((error) => {
        evidence.cleanupFailure = error.message;
        if (!scenarioFailed) throw error;
      });
  }
}

async function main() {
  const { mode, baselineDirectory } = parseWorkspaceBrowserArgs(
    process.argv.slice(2),
  );
  const output = resolve("artifacts/workspace-session");
  await mkdir(output, { recursive: true });
  const evidence = {
    mode,
    timestamp: new Date().toISOString(),
    result: "FAIL",
    implementation: {},
    ...(baselineDirectory ? { baseline: {} } : {}),
  };
  let upstream, failure;
  try {
    assert.match(upstreamOrigin ?? "", /^http:\/\/127\.0\.0\.1:\d+$/);
    const browser = resolveBrowser();
    const identity = await workspaceSourceIdentity();
    evidence.tools = {
      browser: browser.version,
      engine: "Chromium",
      node: process.version,
      pnpm: spawnSync("pnpm", ["--version"], {
        encoding: "utf8",
        timeout: 5000,
      }).stdout?.trim(),
    };
    evidence.source = identity;
    evidence.prSourceHead = process.env.NEXORA_PR_HEAD ?? null;
    evidence.github = process.env.GITHUB_RUN_ID
      ? {
          run: process.env.GITHUB_RUN_ID,
          job: process.env.GITHUB_JOB,
          attempt: process.env.GITHUB_RUN_ATTEMPT,
        }
      : null;

    let baselineIdentity;
    if (baselineDirectory) {
      baselineIdentity = await workspaceSourceIdentity(baselineDirectory);
      assert.equal(
        baselineIdentity.sourceCommit,
        "030094f8650f9386d608f3d43f4eade99b8eac23",
      );
      evidence.baseline.source = baselineIdentity;
    }
    evidence.build = await verifyWorkspaceBuild(
      process.cwd(),
      identity,
      upstreamOrigin,
    );
    const fixtureDirectory = resolve("artifacts/workspace-session-fixture");
    execFileSync(
      process.execPath,
      [
        "scripts/build-retail-fixture.mjs",
        fixtureDirectory,
        "apps/web/test/fixtures/workspace-transport-entry.ts",
      ],
      { stdio: "inherit", timeout: 60_000 },
    );
    const nativeFixture = await readFile(
      join(fixtureDirectory, "bundle.js"),
      "utf8",
    );
    upstream = await createUpstream();
    upstream.listen(Number(new URL(upstreamOrigin).port), "127.0.0.1");
    await once(upstream, "listening", { signal: AbortSignal.timeout(5000) });
    if (baselineDirectory) {
      const baseline = await measure(
        baselineDirectory,
        3472,
        false,
        browser.executable,
        evidence.baseline,
      );
      assert.equal(baseline.counts.account, 1);
      assert.deepEqual(Object.values(baseline.counts.server), [1, 1, 1, 1, 1]);
      assert.deepEqual(
        await workspaceSourceIdentity(baselineDirectory),
        baselineIdentity,
      );
    }
    Object.assign(
      evidence.implementation,
      await measure(
        ".",
        3473,
        true,
        browser.executable,
        evidence.implementation,
      ),
    );
    evidence.defaultNavigation = {};
    sessionMode = "active";
    await measure(
      ".",
      3473,
      true,
      browser.executable,
      evidence.defaultNavigation,
      nativeFixture,
    );
    assert.deepEqual(await workspaceSourceIdentity(), identity);
    assert.deepEqual(
      await verifyWorkspaceBuild(process.cwd(), identity, upstreamOrigin),
      evidence.build,
    );
  } catch (error) {
    failure = error;
    evidence.failure = error.message;
  } finally {
    try {
      if (upstream?.listening) {
        const closed = once(upstream, "close", {
          signal: AbortSignal.timeout(5000),
        });
        upstream.close();
        upstream.closeAllConnections();
        await closed;
      }
    } catch (error) {
      failure ??= error;
      evidence.cleanupFailure = error.message;
    }
    evidence.result = failure ? "FAIL" : "PASS";
    evidence.finishedAt = new Date().toISOString();
    const json = JSON.stringify(evidence, null, 2);
    await writeFile(join(output, "evidence.json"), json + "\n");
    console.log(json);
  }
  if (failure) throw failure;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await main();
