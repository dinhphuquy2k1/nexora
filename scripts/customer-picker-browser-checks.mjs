import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, extname, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { waitForBrowserDevTools } from "./browser-startup-diagnostics.mjs";
import {
  cleanupBrowserProfile,
  terminateChildProcess,
} from "./browser-teardown.mjs";

const scriptsDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptsDir, "..");

function makeUuid(index) {
  return `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
}

function makeCustomer(index, overrides = {}) {
  return {
    id: makeUuid(index),
    code: `KH${String(index).padStart(6, "0")}`,
    name: `Khách hàng mẫu ${String(index).padStart(2, "0")}`,
    phone: `0900${String(index).padStart(6, "0")}`,
    email: null,
    note: null,
    status: "ACTIVE",
    statusLabel: "Đang hoạt động",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

const DATASET_ALL = Array.from({ length: 45 }, (_, i) =>
  i === 18
    ? makeCustomer(i + 1, {
        status: "INACTIVE",
        statusLabel: "Ngừng hoạt động",
        name: "Khách đã ngừng hoạt động 19",
      })
    : makeCustomer(i + 1),
);

const DUPLICATE_LANS = [
  makeCustomer(125, {
    id: "00000000-0000-4000-8000-000000000125",
    code: "KH000125",
    name: "Nguyễn Thị Lan",
    phone: "0988 123 456",
  }),
  makeCustomer(137, {
    id: "00000000-0000-4000-8000-000000000137",
    code: "KH000137",
    name: "Nguyễn Thị Lan",
    phone: "",
  }),
];

function readGitIdentity() {
  const runGit = (args) =>
    execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();
  return {
    sourceCommit: runGit(["rev-parse", "HEAD"]),
    sourceTree: runGit(["rev-parse", "HEAD^{tree}"]),
    dirtyWorktree:
      runGit(["status", "--porcelain", "--untracked-files=all"]).length > 0,
  };
}

export async function runCustomerPickerBrowserChecks({
  bundleDir = resolve(repoRoot, "artifacts/customer-picker-fixture"),
  outputDir = resolve(repoRoot, "artifacts/customer-picker"),
  fontPath = resolve(repoRoot, "apps/web/assets/fonts/InterVariable.woff2"),
} = {}) {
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
    "Chrome/Chromium executable is required for CustomerPicker browser acceptance",
  );

  await readFile(join(bundleDir, "bundle.js"));
  await readFile(join(bundleDir, "index.html"));
  await mkdir(outputDir, { recursive: true });

  const requests = [];
  const serverState = {
    failInitialOnce: false,
    failPage3Once: false,
    return401ForQuery: null,
    holdGates: new Map(),
  };

  function createGate(key) {
    let release;
    const promise = new Promise((res) => {
      release = res;
    });
    serverState.holdGates.set(key, { promise, release });
    return promise;
  }

  function releaseGate(key) {
    const gate = serverState.holdGates.get(key);
    if (gate) {
      serverState.holdGates.delete(key);
      gate.release();
    }
  }

  const mime = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".woff2": "font/woff2",
  };

  const server = createServer(async (req, res) => {
    try {
      const parsed = new URL(req.url, "http://127.0.0.1");
      const pathname = parsed.pathname;

      if (pathname === "/api/customers") {
        const q = parsed.searchParams.get("q");
        const status = parsed.searchParams.get("status");
        const page = Number(parsed.searchParams.get("page") ?? "1");
        const pageSize = Number(parsed.searchParams.get("pageSize") ?? "20");

        const entry = {
          url: parsed.pathname + parsed.search,
          q,
          status,
          page,
          pageSize,
          aborted: false,
        };
        requests.push(entry);
        req.on("close", () => {
          if (!res.writableEnded) {
            entry.aborted = true;
          }
        });

        if (q === "slow-old" && serverState.holdGates.has("slow-old")) {
          await serverState.holdGates.get("slow-old").promise;
        }
        if (
          q === "race-append" &&
          page === 2 &&
          serverState.holdGates.has("race-append-p2")
        ) {
          await serverState.holdGates.get("race-append-p2").promise;
        }

        if (entry.aborted || res.destroyed) {
          return;
        }

        if (
          serverState.return401ForQuery &&
          q === serverState.return401ForQuery
        ) {
          res.writeHead(401, { "content-type": "application/json" });
          res.end(
            JSON.stringify({ code: "UNAUTHORIZED", message: "Hết phiên" }),
          );
          return;
        }

        if (q === "fail-init" && serverState.failInitialOnce) {
          serverState.failInitialOnce = false;
          res.writeHead(503, { "content-type": "application/json" });
          res.end(
            JSON.stringify({ message: "Service temporarily unavailable" }),
          );
          return;
        }

        if (page === 3 && serverState.failPage3Once) {
          serverState.failPage3Once = false;
          res.writeHead(500, { "content-type": "application/json" });
          res.end(JSON.stringify({ message: "Failed page 3" }));
          return;
        }

        res.setHeader("content-type", "application/json; charset=utf-8");

        if (q === "Nguyễn Thị Lan") {
          res.end(
            JSON.stringify({
              customers: DUPLICATE_LANS,
              pagination: { page: 1, pageSize, total: 2, totalPages: 1 },
            }),
          );
          return;
        }

        if (q === "khongtontai") {
          res.end(
            JSON.stringify({
              customers: [],
              pagination: { page: 1, pageSize, total: 0, totalPages: 0 },
            }),
          );
          return;
        }

        if (q === "noprogress") {
          const items = DATASET_ALL.slice(0, 20);
          res.end(
            JSON.stringify({
              customers: items,
              pagination: { page, pageSize, total: 40, totalPages: 3 },
            }),
          );
          return;
        }

        if (q === "slow-old") {
          res.end(
            JSON.stringify({
              customers: [
                makeCustomer(901, { code: "KH900901", name: "STALE OLD ROW" }),
              ],
              pagination: { page: 1, pageSize, total: 1, totalPages: 1 },
            }),
          );
          return;
        }

        if (q === "race-append") {
          const raceItems = Array.from({ length: 40 }, (_, i) =>
            makeCustomer(500 + i + 1, {
              code: `KH500${String(i + 1).padStart(3, "0")}`,
              name: `Race Append Row ${String(i + 1).padStart(2, "0")}`,
            }),
          );
          const slice =
            page === 1 ? raceItems.slice(0, 20) : raceItems.slice(20, 40);
          res.end(
            JSON.stringify({
              customers: slice,
              pagination: { page, pageSize, total: 40, totalPages: 2 },
            }),
          );
          return;
        }

        if (q === "fast-new") {
          const fastItems = Array.from({ length: 40 }, (_, i) =>
            makeCustomer(600 + i + 1, {
              code: `KH600${String(i + 1).padStart(3, "0")}`,
              name: `Fast New Row ${String(i + 1).padStart(2, "0")}`,
            }),
          );
          const slice =
            page === 1 ? fastItems.slice(0, 20) : fastItems.slice(20, 40);
          res.end(
            JSON.stringify({
              customers: slice,
              pagination: { page, pageSize, total: 40, totalPages: 2 },
            }),
          );
          return;
        }

        if (q === "dataset-c") {
          const cItems = Array.from({ length: 40 }, (_, i) =>
            makeCustomer(700 + i + 1, {
              code: `KH700${String(i + 1).padStart(3, "0")}`,
              name: `Dataset C Row ${String(i + 1).padStart(2, "0")}`,
            }),
          );
          const slice = page === 1 ? cItems.slice(0, 20) : cItems.slice(20, 40);
          res.end(
            JSON.stringify({
              customers: slice,
              pagination: { page, pageSize, total: 40, totalPages: 2 },
            }),
          );
          return;
        }

        if (page === 1) {
          res.end(
            JSON.stringify({
              customers: DATASET_ALL.slice(0, 20),
              pagination: { page: 1, pageSize, total: 45, totalPages: 3 },
            }),
          );
          return;
        }
        if (page === 2) {
          // Include overlapping item 20 from page 1 to verify client UUID dedupe.
          res.end(
            JSON.stringify({
              customers: [DATASET_ALL[19], ...DATASET_ALL.slice(20, 40)],
              pagination: { page: 2, pageSize, total: 45, totalPages: 3 },
            }),
          );
          return;
        }
        res.end(
          JSON.stringify({
            customers: DATASET_ALL.slice(40, 45),
            pagination: { page: 3, pageSize, total: 45, totalPages: 3 },
          }),
        );
        return;
      }

      const file =
        pathname === "/inter.woff2"
          ? fontPath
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
  const profile = await mkdtemp(join(tmpdir(), "nexora-customer-picker-"));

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
    if (collectingStartup) {
      startupStderr = (startupStderr + chunk.toString("utf8")).slice(-16384);
    }
  });

  let socket;
  const runtimeErrors = [];
  const consoleErrors = [];
  const verified = [];

  try {
    const { wsUrl } = await waitForBrowserDevTools({
      profileDir: profile,
      child,
      timeoutMs: 20000,
    }).catch((err) => {
      throw new Error(
        `${err.message}\nChrome startup stderr:\n${startupStderr || "(empty)"}`,
        { cause: err },
      );
    });
    collectingStartup = false;

    socket = new globalThis.WebSocket(wsUrl);
    await new Promise((res, rej) => {
      socket.addEventListener("open", res, { once: true });
      socket.addEventListener("error", rej, { once: true });
    });

    let nextId = 1;
    const pending = new Map();
    socket.addEventListener("message", (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && pending.has(msg.id)) {
        const p = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) p.rej(new Error(msg.error.message));
        else p.res(msg.result);
      } else if (msg.method === "Runtime.exceptionThrown") {
        runtimeErrors.push(
          msg.params.exceptionDetails?.exception?.description ?? "Exception",
        );
      } else if (msg.method === "Runtime.consoleAPICalled") {
        if (msg.params.type === "error") {
          const text = msg.params.args
            .map((a) => a.value ?? a.description ?? "")
            .filter(Boolean)
            .join(" ");
          const formatted = text || "CONSOLE_ERROR";
          consoleErrors.push(formatted);
          runtimeErrors.push(formatted);
        }
      }
    });

    const send = (method, params = {}) =>
      new Promise((res, rej) => {
        const id = nextId++;
        pending.set(id, { res, rej });
        socket.send(JSON.stringify({ id, method, params }));
      });

    const evaluate = async (expression) => {
      const out = await send("Runtime.evaluate", {
        expression,
        returnByValue: true,
        awaitPromise: true,
      });
      if (out.exceptionDetails) {
        throw new Error(
          out.exceptionDetails.exception?.description ??
            JSON.stringify(out.exceptionDetails),
        );
      }
      return out.result?.value;
    };

    const until = async (expr, label = expr) => {
      for (let i = 0; i < 100; i++) {
        assert.deepEqual(runtimeErrors, [], `runtime errors during: ${label}`);
        if (await evaluate(expr)) return;
        await delay(50);
      }
      const diag = await evaluate(
        `document.querySelector("dialog[open]")?.innerText ?? document.body.innerText`,
      ).catch(() => "");
      throw new Error(
        `Timed out waiting for: ${label} (requests=${requests.length}, last=${JSON.stringify(requests.slice(-3))}, text=${JSON.stringify(diag.slice(0, 300))})`,
      );
    };

    const clickCenter = async (selectorExpression) => {
      const pt = await evaluate(`(() => {
        const el = ${selectorExpression};
        if (!el) throw Error("Missing target element");
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      })()`);
      await send("Input.dispatchMouseEvent", {
        type: "mouseMoved",
        x: pt.x,
        y: pt.y,
      });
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
    };

    const keyPress = async (key, code, keyCode) => {
      await send("Input.dispatchKeyEvent", {
        type: "keyDown",
        key,
        code,
        windowsVirtualKeyCode: keyCode,
      });
      await send("Input.dispatchKeyEvent", {
        type: "keyUp",
        key,
        code,
        windowsVirtualKeyCode: keyCode,
      });
    };

    const setSearchInput = async (value) => {
      await evaluate(`(() => {
        const input = document.getElementById("prod-customer-picker");
        input.focus();
        input.select();
      })()`);
      if (value === "") {
        await keyPress("Backspace", "Backspace", 8);
      } else {
        await keyPress("Backspace", "Backspace", 8);
        await send("Input.insertText", { text: value });
      }
    };

    const getState = () =>
      evaluate(
        `JSON.parse(document.querySelector('[data-picker-fixture-state]').textContent)`,
      );

    await send("Page.enable");
    await send("Runtime.enable");
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    });

    // 1. Closed at mount -> zero customer requests; open -> single StrictMode initial load + dialog portal.
    await send("Page.navigate", { url: `${origin}/?autoFocus=1` });
    await until(`Boolean(document.getElementById("prod-customer-picker"))`);
    await delay(150);
    assert.equal(
      requests.length,
      0,
      "Closed combobox at mount must dispatch 0 API requests",
    );
    verified.push("closed-mount-no-fetch");

    const openTrigger = `document.querySelector('button[aria-label="Mở Khách hàng cần liên kết"]')`;
    await clickCenter(openTrigger);
    await until(
      `document.querySelectorAll('[role="option"]').length === 20`,
      "Initial 20 ACTIVE customers loaded under StrictMode",
    );
    await delay(100);
    assert.equal(
      requests.length,
      1,
      "StrictMode initial open must emit exactly 1 HTTP request",
    );
    assert.equal(
      requests[0].url,
      "/api/customers?status=ACTIVE&page=1&pageSize=20",
    );
    const portalAndDisabledCheck = await evaluate(`(() => {
      const dialog = document.querySelector("dialog[open]");
      const listbox = document.querySelector('[role="listbox"]');
      const inactive = document.querySelector('[data-customer-id="${makeUuid(19)}"]')?.closest('[role="option"]');
      return {
        portalInsideDialog: Boolean(dialog && listbox && dialog.contains(listbox)),
        inactiveDisabled: inactive?.getAttribute("aria-disabled") === "true" || inactive?.hasAttribute("data-disabled"),
        footerText: document.querySelector("dialog[open]")?.innerText ?? "",
      };
    })()`);
    assert.equal(portalAndDisabledCheck.portalInsideDialog, true);
    assert.equal(portalAndDisabledCheck.inactiveDisabled, true);
    assert.match(portalAndDisabledCheck.footerText, /20\s*\/\s*45/);
    verified.push(
      "strictmode-single-initial-fetch",
      "dialog-portal",
      "inactive-row-disabled",
    );

    // 2. Infinite scroll Page 1 -> Page 2 via IntersectionObserver + UUID dedupe + scrollTop preserved.
    await evaluate(`(() => {
      const listbox = document.querySelector('[role="listbox"]');
      const vp = listbox.parentElement;
      vp.scrollTop = vp.scrollHeight;
      window.__scrollBeforePage2 = vp.scrollTop;
    })()`);
    await until(
      `document.querySelectorAll('[role="option"]').length === 40`,
      "Page 2 appended & overlapping UUID deduped (20 + 20 = 40)",
    );
    const afterPage2 = await evaluate(`(() => {
      const listbox = document.querySelector('[role="listbox"]');
      const vp = listbox.parentElement;
      const item20Matches = document.querySelectorAll('[data-customer-id="${makeUuid(20)}"]').length;
      return {
        scrollTop: vp.scrollTop,
        scrollBefore: window.__scrollBeforePage2,
        item20Matches,
        optionCount: document.querySelectorAll('[role="option"]').length,
        dialogText: document.querySelector("dialog[open]").innerText,
      };
    })()`);
    assert.equal(
      afterPage2.item20Matches,
      1,
      "Overlapping UUID must be deduped",
    );
    assert.ok(
      afterPage2.scrollTop > 0,
      "Scroll offset must not reset to 0 on append",
    );
    assert.match(afterPage2.dialogText, /40\s*\/\s*45/);
    verified.push(
      "infinite-scroll-intersection-observer",
      "uuid-dedupe",
      "scroll-preserved",
    );

    // 3. Append error on Page 3 keeps rows 1..40, then retry Load More completes 45 rows.
    serverState.failPage3Once = true;
    await evaluate(`(() => {
      const vp = document.querySelector('[role="listbox"]').parentElement;
      vp.scrollTop = vp.scrollHeight;
    })()`);
    await until(
      `[...document.querySelectorAll('dialog[open] button')].some((b) => b.textContent.trim() === 'Thử lại')`,
      "Page 3 append failure surfaces Retry button while retaining 40 loaded rows",
    );
    assert.equal(
      await evaluate(`document.querySelectorAll('[role="option"]').length`),
      40,
    );
    await clickCenter(
      `[...document.querySelectorAll('dialog[open] button')].find((b) => b.textContent.trim() === 'Thử lại')`,
    );
    await until(
      `document.querySelectorAll('[role="option"]').length === 45`,
      "Retry append loads final Page 3 (45 unique items)",
    );
    assert.match(
      await evaluate(`document.querySelector("dialog[open]").innerText`),
      /45 khách hàng hợp lệ/,
    );
    verified.push(
      "append-error-retains-items",
      "append-retry-completes-dataset",
    );

    // 4. No-progress append stops auto-trigger without Page 3 loop.
    await setSearchInput("noprogress");
    await until(
      `document.querySelectorAll('[data-customer-id]').length === 20 && document.querySelector('[data-customer-id]')?.getAttribute('data-customer-id') === '${makeUuid(1)}'`,
      "noprogress page 1 ready",
    );
    await evaluate(`(() => {
      const vp = document.querySelector('[role="listbox"]').parentElement;
      vp.scrollTop = vp.scrollHeight;
    })()`);
    await until(
      `[...document.querySelectorAll('dialog[open] button')].some((b) => b.textContent.trim() === 'Thử lại')`,
      "No-progress duplicate-only page 2 stops auto-append via load-more-error",
    );
    await delay(150);
    const noProgressPages = requests
      .filter((r) => r.q === "noprogress")
      .map((r) => r.page);
    assert.deepEqual(noProgressPages, [1, 2]);
    verified.push("no-progress-pagination-stop");

    // 5. Vietnamese search debounce (300ms) + duplicate names + selection + selected preserved across empty query + clear query.
    const countBeforeDebounce = requests.length;
    await setSearchInput("Nguyễn Thị Lan");
    await delay(180);
    assert.equal(
      requests.length,
      countBeforeDebounce,
      "Must wait ~300ms debounce before emitting search request",
    );
    await until(
      `document.querySelectorAll('[data-customer-id="00000000-0000-4000-8000-000000000125"]').length === 1 && document.querySelectorAll('[data-customer-id="00000000-0000-4000-8000-000000000137"]').length === 1`,
      "Duplicate Vietnamese customer names render distinctly",
    );
    const lanNoPhoneText = await evaluate(
      `document.querySelector('[data-customer-id="00000000-0000-4000-8000-000000000137"]').innerText`,
    );
    assert.doesNotMatch(lanNoPhoneText, /·/);
    await clickCenter(
      `document.querySelector('[data-customer-id="00000000-0000-4000-8000-000000000125"]')`,
    );
    await until(
      `JSON.parse(document.querySelector('[data-picker-fixture-state]').textContent).selectedId === '00000000-0000-4000-8000-000000000125'`,
      "Selected Nguyễn Thị Lan (KH000125)",
    );

    // Search non-matching query while selected -> selection preserved!
    await clickCenter(openTrigger);
    await until(`Boolean(document.querySelector('[role="listbox"]'))`);
    await setSearchInput("khongtontai");
    await until(
      `document.querySelector('dialog[open]').innerText.includes('Không tìm thấy khách hàng phù hợp.')`,
      "Empty result renders cleanly while selected remains set",
    );
    assert.equal(
      (await getState()).selectedId,
      "00000000-0000-4000-8000-000000000125",
    );

    // Clear query -> reloads page 1 without `q`.
    const beforeClear = requests.length;
    await setSearchInput("");
    await until(
      `document.querySelectorAll('[role="option"]').length === 20`,
      "Clearing query reloads default ACTIVE page 1",
    );
    assert.equal(
      requests.slice(beforeClear).some((r) => r.q === null && r.page === 1),
      true,
    );
    verified.push(
      "debounce-300ms",
      "duplicate-name-discrimination",
      "selection-preserved-across-empty-search",
      "clear-query-reload",
    );

    // 6. Initial Page 1 Error + Retry.
    serverState.failInitialOnce = true;
    await setSearchInput("fail-init");
    await until(
      `document.querySelector('[role="alert"]') && [...document.querySelectorAll('dialog[open] button')].some((b) => b.textContent.trim() === 'Thử lại')`,
      "Initial error + retry shown",
    );
    await clickCenter(
      `[...document.querySelectorAll('dialog[open] button')].find((b) => b.textContent.trim() === 'Thử lại')`,
    );
    await until(
      `document.querySelectorAll('[role="option"]').length === 20`,
      "Retry recovers Page 1 items",
    );
    verified.push("initial-error-and-retry");

    // 7. Non-cancellable stale response & append-lock isolation.
    await clickCenter(
      `document.querySelector('[data-picker-toggle-noncancellable]')`,
    );
    await until(
      `JSON.parse(document.querySelector('[data-picker-fixture-state]').textContent).nonCancellable === true`,
    );
    createGate("slow-old");
    await setSearchInput("slow-old");
    for (let i = 0; i < 60; i++) {
      if (requests.some((r) => r.q === "slow-old")) break;
      await delay(25);
    }
    assert.equal(
      requests.some((r) => r.q === "slow-old"),
      true,
    );

    await setSearchInput("fast-new");
    await until(
      `document.querySelector('dialog[open]').innerText.includes('Fast New Row 01')`,
      "fast-new renders while slow-old is still in flight",
    );
    releaseGate("slow-old");
    await delay(150);
    const afterSlowResolveText = await evaluate(
      `document.querySelector('dialog[open]').innerText`,
    );
    assert.doesNotMatch(afterSlowResolveText, /STALE OLD ROW/);
    assert.match(afterSlowResolveText, /Fast New Row 01/);

    // Verify fast-new's append lock was not poisoned by stale response: scroll -> appends page 2 cleanly!
    await evaluate(`(() => {
      const vp = document.querySelector('[role="listbox"]').parentElement;
      vp.scrollTop = vp.scrollHeight;
    })()`);
    await until(
      `document.querySelector('dialog[open]').innerText.includes('Fast New Row 21')`,
      "fast-new appends page 2 cleanly after discarded stale initial request",
    );

    // Delayed non-cancellable append from old dataset (`race-append` page 2) cannot hijack new dataset (`dataset-c`)!
    await setSearchInput("race-append");
    await until(
      `document.querySelector('dialog[open]').innerText.includes('Race Append Row 01')`,
    );
    createGate("race-append-p2");
    await evaluate(`(() => {
      const vp = document.querySelector('[role="listbox"]').parentElement;
      vp.scrollTop = vp.scrollHeight;
    })()`);
    for (let i = 0; i < 60; i++) {
      if (requests.some((r) => r.q === "race-append" && r.page === 2)) break;
      await delay(25);
    }
    await setSearchInput("dataset-c");
    await until(
      `document.querySelector('dialog[open]').innerText.includes('Dataset C Row 01')`,
    );
    releaseGate("race-append-p2");
    await delay(150);
    // Click manual Load More on dataset-c to verify both manual Load More and append lock isolation!
    await until(
      `[...document.querySelectorAll('dialog[open] button')].some((b) => b.textContent.trim() === 'Tải thêm')`,
      "Manual Load More button visible for dataset-c",
    );
    await clickCenter(
      `[...document.querySelectorAll('dialog[open] button')].find((b) => b.textContent.trim() === 'Tải thêm')`,
    );
    await until(
      `document.querySelector('dialog[open]').innerText.includes('Dataset C Row 21')`,
      "dataset-c appends page 2 cleanly after old non-cancellable append resolves",
    );
    verified.push(
      "manual-load-more-click",
      "non-cancellable-stale-initial-discard",
      "non-cancellable-stale-append-isolation",
    );

    // 8. 401 Unauthenticated clears cleanly without throwing uncaught error.
    serverState.return401ForQuery = "auth-401";
    await setSearchInput("auth-401");
    await until(
      `Boolean(document.querySelector('[role="alert"]'))`,
      "401 unauthenticated surfaces error alert safely",
    );
    verified.push("unauthenticated-401-safe");

    // 9. Reopen sessionEpoch + disabled state guard.
    await clickCenter(
      `document.querySelector('[data-picker-toggle-noncancellable]')`,
    );
    await clickCenter(
      `document.querySelector('[data-picker-toggle-disabled]')`,
    );
    await until(
      `document.getElementById("prod-customer-picker").disabled === true`,
    );
    const reqsBeforeDisabledClick = requests.length;
    await clickCenter(openTrigger);
    await delay(150);
    assert.equal(
      requests.length,
      reqsBeforeDisabledClick,
      "Disabled picker must not fetch",
    );
    await clickCenter(
      `document.querySelector('[data-picker-toggle-disabled]')`,
    );
    await clickCenter(`document.querySelector('[data-picker-reopen-session]')`);
    await until(
      `JSON.parse(document.querySelector('[data-picker-fixture-state]').textContent).sessionEpoch === 2`,
    );
    verified.push("disabled-blocks-fetch", "session-epoch-reset");

    // 10. initialOpen + autoFocus path on fresh load.
    const reqsBeforeInitialOpen = requests.length;
    await send("Page.navigate", {
      url: `${origin}/?initialOpen=1&autoFocus=1`,
    });
    await until(
      `document.querySelectorAll('[role="option"]').length === 20`,
      "initialOpen loads Page 1 under StrictMode",
    );
    assert.equal(
      requests.length - reqsBeforeInitialOpen,
      1,
      "initialOpen under StrictMode must emit exactly 1 HTTP request",
    );
    const autoFocusInDialog = await evaluate(`(() => {
      const dialog = document.querySelector("dialog[open]");
      const input = document.getElementById("prod-customer-picker");
      return Boolean(dialog && input && dialog.contains(document.activeElement));
    })()`);
    assert.equal(autoFocusInDialog, true);
    verified.push("initial-open-strictmode-autofocus");

    assert.deepEqual(runtimeErrors, [], "Expected zero runtime/console errors");

    const evidence = {
      schemaVersion: 1,
      gitIdentity: readGitIdentity(),
      verifiedCases: verified,
      requestCount: requests.length,
      runtimeErrorCount: runtimeErrors.length,
      consoleErrorCount: consoleErrors.length,
    };
    await writeFile(
      join(outputDir, "evidence.json"),
      JSON.stringify(evidence, null, 2),
    );
    console.log(
      `CUSTOMER_PICKER_BROWSER_ACCEPTANCE_PASS cases=${verified.length} requests=${requests.length}`,
    );
  } finally {
    if (socket && socket.readyState === globalThis.WebSocket.OPEN) {
      socket.close();
    }
    await terminateChildProcess(child);
    await cleanupBrowserProfile(profile);
    server.closeAllConnections?.();
    await new Promise((res) => server.close(res));
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  await runCustomerPickerBrowserChecks();
}
