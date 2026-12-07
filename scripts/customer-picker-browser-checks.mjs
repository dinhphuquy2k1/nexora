import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, extname, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { waitForBrowserDevTools } from "./browser-startup-diagnostics.mjs";
import {
  cleanupBrowserProfile,
  terminateChildProcess,
} from "./browser-teardown.mjs";

import {
  readGitSourceIdentity,
  sha256File,
} from "./customer-assignment-modal-checks.mjs";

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

function makePagePayload(customers, page, total, pageSize = 20) {
  return {
    customers,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
    },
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

export async function runCustomerPickerBrowserChecks({
  bundleDir = resolve(repoRoot, "artifacts/customer-picker-fixture"),
  outputDir = resolve(repoRoot, "artifacts/customer-picker"),
  fontPath = resolve(repoRoot, "apps/web/assets/fonts/InterVariable.woff2"),
  buildProvenance = null,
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
    wrongPageOnAppendOnce: false,
    shrinkTotal: 45,
    shrinkPhase: 1,
    return401ForQuery: null,
    sessionGateHits: 0,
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

        if (q === "session-same" && page === 1) {
          serverState.sessionGateHits += 1;
          const hit = serverState.sessionGateHits;
          if (hit === 1 && serverState.holdGates.has("session-1-gate")) {
            await serverState.holdGates.get("session-1-gate").promise;
            res.writeHead(200, {
              "content-type": "application/json; charset=utf-8",
            });
            res.end(
              JSON.stringify(
                makePagePayload(
                  [
                    makeCustomer(880, {
                      name: "SESSION ONE STALE ROW",
                      code: "KH880000",
                    }),
                  ],
                  1,
                  1,
                ),
              ),
            );
            return;
          }
          res.writeHead(200, {
            "content-type": "application/json; charset=utf-8",
          });
          const session2Items = Array.from({ length: 40 }, (_, i) =>
            makeCustomer(800 + i + 1, {
              name: `Session Two Row ${String(i + 1).padStart(2, "0")}`,
              code: `KH800${String(i + 1).padStart(3, "0")}`,
            }),
          );
          res.end(
            JSON.stringify(
              makePagePayload(
                page === 1
                  ? session2Items.slice(0, 20)
                  : session2Items.slice(20, 40),
                page,
                40,
              ),
            ),
          );
          return;
        }

        if (q === "session-same" && page === 2) {
          res.writeHead(200, {
            "content-type": "application/json; charset=utf-8",
          });
          const session2Page2 = Array.from({ length: 20 }, (_, i) =>
            makeCustomer(820 + i + 1, {
              name: `Session Two Row ${String(21 + i).padStart(2, "0")}`,
              code: `KH800${String(21 + i).padStart(3, "0")}`,
            }),
          );
          res.end(JSON.stringify(makePagePayload(session2Page2, 2, 40)));
          return;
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

        if (
          q === "wrong-append" &&
          page === 2 &&
          serverState.wrongPageOnAppendOnce
        ) {
          serverState.wrongPageOnAppendOnce = false;
          res.writeHead(200, {
            "content-type": "application/json; charset=utf-8",
          });
          // Return page 5 WITH new incoming customers -> FIX-03 validate-before-commit must reject ALL incoming rows!
          res.end(
            JSON.stringify(
              makePagePayload(
                [
                  makeCustomer(950, {
                    name: "INVALID PAGE 5 LEAK ROW",
                    code: "KH950000",
                  }),
                ],
                5,
                120,
              ),
            ),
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
            JSON.stringify(makePagePayload(DUPLICATE_LANS, 1, 2, pageSize)),
          );
          return;
        }

        if (q === "khongtontai") {
          res.end(JSON.stringify(makePagePayload([], 1, 0, pageSize)));
          return;
        }

        if (q === "noprogress") {
          res.end(
            JSON.stringify(
              makePagePayload(DATASET_ALL.slice(0, 20), page, 40, pageSize),
            ),
          );
          return;
        }

        if (q === "wrong-append") {
          const items = Array.from({ length: 40 }, (_, i) =>
            makeCustomer(400 + i + 1, {
              name: `Valid Append Row ${String(i + 1).padStart(2, "0")}`,
              code: `KH400${String(i + 1).padStart(3, "0")}`,
            }),
          );
          res.end(
            JSON.stringify(
              makePagePayload(
                page === 1 ? items.slice(0, 20) : items.slice(20, 40),
                page,
                40,
                pageSize,
              ),
            ),
          );
          return;
        }

        if (q === "overlap-dedupe") {
          const items = Array.from({ length: 60 }, (_, i) =>
            makeCustomer(600 + i + 1, {
              name: `Overlap Dedupe Row ${String(i + 1).padStart(2, "0")}`,
              code: `KH600${String(i + 1).padStart(3, "0")}`,
            }),
          );
          if (page === 1) {
            res.end(
              JSON.stringify(
                makePagePayload(items.slice(0, 20), 1, 60, pageSize),
              ),
            );
            return;
          }
          if (page === 2) {
            res.end(
              JSON.stringify(
                makePagePayload(
                  [items[19], ...items.slice(20, 39)],
                  2,
                  60,
                  pageSize,
                ),
              ),
            );
            return;
          }
          res.end(
            JSON.stringify(
              makePagePayload(items.slice(39, 59), page, 60, pageSize),
            ),
          );
          return;
        }

        if (q === "terminal-short") {
          const items = Array.from({ length: 45 }, (_, i) =>
            makeCustomer(660 + i + 1, {
              name: `Terminal Short Row ${String(i + 1).padStart(2, "0")}`,
              code: `KH660${String(i + 1).padStart(3, "0")}`,
            }),
          );
          if (page === 1) {
            res.end(
              JSON.stringify(
                makePagePayload(items.slice(0, 20), 1, 45, pageSize),
              ),
            );
            return;
          }
          if (page === 2) {
            res.end(
              JSON.stringify(
                makePagePayload(
                  [items[19], ...items.slice(20, 39)],
                  2,
                  45,
                  pageSize,
                ),
              ),
            );
            return;
          }
          res.end(
            JSON.stringify(
              makePagePayload(items.slice(39, 44), page, 45, pageSize),
            ),
          );
          return;
        }

        if (q === "shrink-drift") {
          if (serverState.shrinkPhase === 1) {
            const items = Array.from({ length: 45 }, (_, i) =>
              makeCustomer(700 + i + 1, {
                name: `Shrink Phase1 Row ${String(i + 1).padStart(2, "0")}`,
                code: `KH700${String(i + 1).padStart(3, "0")}`,
              }),
            );
            res.end(
              JSON.stringify(
                makePagePayload(
                  items.slice((page - 1) * 20, page * 20),
                  page,
                  serverState.shrinkTotal,
                  pageSize,
                ),
              ),
            );
            return;
          }
          const freshItems = Array.from({ length: 35 }, (_, i) =>
            makeCustomer(750 + i + 1, {
              name: `Shrink Fresh Row ${String(i + 1).padStart(2, "0")}`,
              code: `KH750${String(i + 1).padStart(3, "0")}`,
            }),
          );
          res.end(
            JSON.stringify(
              makePagePayload(
                freshItems.slice((page - 1) * 20, page * 20),
                page,
                35,
                pageSize,
              ),
            ),
          );
          return;
        }

        if (page === 1) {
          res.end(
            JSON.stringify(
              makePagePayload(DATASET_ALL.slice(0, 20), 1, 45, pageSize),
            ),
          );
          return;
        }
        if (page === 2) {
          res.end(
            JSON.stringify(
              makePagePayload(DATASET_ALL.slice(20, 40), 2, 45, pageSize),
            ),
          );
          return;
        }
        res.end(
          JSON.stringify(
            makePagePayload(DATASET_ALL.slice(40, 45), 3, 45, pageSize),
          ),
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
        assert.deepEqual(consoleErrors, [], `console errors during: ${label}`);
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
      await keyPress("Backspace", "Backspace", 8);
      if (value !== "") {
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

    // =========================================================================
    // PART A: PRODUCTION CustomerPicker ACCEPTANCE (?mode=production)
    // Uses zero test props (`api`, `pageSize`, `debounceMs`, `initialOpen` absent).
    // =========================================================================
    await send("Page.navigate", { url: `${origin}/?autoFocus=1` });
    await until(`Boolean(document.getElementById("prod-customer-picker"))`);
    await delay(150);
    assert.equal(requests.length, 0, "Closed mount must dispatch 0 HTTP calls");
    const autoFocusInDialog = await evaluate(`(() => {
      const dialog = document.querySelector("dialog[open]");
      const input = document.getElementById("prod-customer-picker");
      return Boolean(dialog && input && dialog.contains(document.activeElement));
    })()`);
    assert.equal(autoFocusInDialog, true);
    verified.push("prod-closed-mount-no-fetch", "prod-autofocus-in-dialog");

    const openTrigger = `document.querySelector('button[aria-label="Mở Khách hàng cần liên kết"]')`;
    await clickCenter(openTrigger);
    await until(
      `document.querySelectorAll('[role="option"]').length === 20`,
      "Initial 20 ACTIVE customers loaded via production customerApi under StrictMode",
    );
    await delay(100);
    assert.equal(
      requests.length,
      1,
      "StrictMode open must emit strictly 1 request",
    );
    assert.equal(
      requests[0].url,
      "/api/customers?status=ACTIVE&page=1&pageSize=20",
    );
    const initialDomCheck = await evaluate(`(() => {
      const dialog = document.querySelector("dialog[open]");
      const listbox = document.querySelector('[role="listbox"]');
      const inactive = document.querySelector('[data-customer-id="${makeUuid(19)}"]')?.closest('[role="option"]');
      return {
        portalInsideDialog: Boolean(dialog && listbox && dialog.contains(listbox)),
        inactiveDisabled: inactive?.getAttribute("aria-disabled") === "true" || inactive?.hasAttribute("data-disabled"),
        dialogText: dialog?.innerText ?? "",
      };
    })()`);
    assert.equal(initialDomCheck.portalInsideDialog, true);
    assert.equal(initialDomCheck.inactiveDisabled, true);
    // FIX-11 neutral wording ("Hiển thị 20 / 45 khách hàng", never "hợp lệ")
    assert.match(initialDomCheck.dialogText, /Hiển thị 20 \/ 45 khách hàng/);
    assert.doesNotMatch(initialDomCheck.dialogText, /khách hàng hợp lệ/);
    verified.push(
      "prod-strictmode-single-initial-fetch",
      "prod-dialog-portal",
      "prod-inactive-row-disabled",
      "fix11-neutral-count-partial",
    );

    // Infinite scroll Page 1 -> Page 2 (clean 40/45) + scroll preservation
    await evaluate(`(() => {
      const vp = document.querySelector('[role="listbox"]').parentElement;
      vp.scrollTop = vp.scrollHeight;
    })()`);
    await until(
      `document.querySelectorAll('[role="option"]').length === 40`,
      "Page 2 appended cleanly (20 + 20 = 40)",
    );
    const afterPage2 = await evaluate(`(() => {
      const vp = document.querySelector('[role="listbox"]').parentElement;
      return {
        scrollTop: vp.scrollTop,
        item20Matches: document.querySelectorAll('[data-customer-id="${makeUuid(20)}"]').length,
        dialogText: document.querySelector("dialog[open]").innerText,
      };
    })()`);
    assert.equal(afterPage2.item20Matches, 1);
    assert.ok(afterPage2.scrollTop > 0);
    assert.match(afterPage2.dialogText, /Hiển thị 40 \/ 45 khách hàng/);
    verified.push("prod-infinite-scroll-clean-scroll-preserved");

    // Append error + retry Load More -> completes 45 rows with FIX-11 wording "Hiển thị 45 khách hàng"
    serverState.failPage3Once = true;
    await evaluate(`(() => {
      const vp = document.querySelector('[role="listbox"]').parentElement;
      vp.scrollTop = vp.scrollHeight;
    })()`);
    await until(
      `[...document.querySelectorAll('dialog[open] button')].some((b) => b.textContent.trim() === 'Thử lại')`,
      "Page 3 append error surfaces Retry",
    );
    await clickCenter(
      `[...document.querySelectorAll('dialog[open] button')].find((b) => b.textContent.trim() === 'Thử lại')`,
    );
    await until(
      `document.querySelectorAll('[role="option"]').length === 45`,
      "Retry completes 45 rows",
    );
    const fullCountText = await evaluate(
      `document.querySelector("dialog[open]").innerText`,
    );
    assert.match(fullCountText, /Hiển thị 45 khách hàng/);
    assert.doesNotMatch(fullCountText, /khách hàng hợp lệ/);
    verified.push("prod-append-retry", "fix11-neutral-count-complete");

    // V7-F02 separate scenario 1: overlap-dedupe continues (39 / 60 unique) with scroll preserved
    await setSearchInput("overlap-dedupe");
    await until(
      `document.querySelector('dialog[open]').innerText.includes('Overlap Dedupe Row 01')`,
    );
    await evaluate(`(() => {
      const vp = document.querySelector('[role="listbox"]').parentElement;
      vp.scrollTop = vp.scrollHeight;
    })()`);
    await until(
      `document.querySelectorAll('[role="option"]').length === 39`,
      "Overlap dedupe stops at 39 unique on page 2 while total is 60",
    );
    const overlapCheck = await evaluate(`({
      scrollTop: document.querySelector('[role="listbox"]').parentElement.scrollTop,
      item620Matches: document.querySelectorAll('[data-customer-id="${makeUuid(620)}"]').length,
      text: document.querySelector('dialog[open]').innerText,
      hasLoadMore: [...document.querySelectorAll('dialog[open] button')].some((b) => b.textContent.trim() === 'Tải thêm'),
    })`);
    assert.equal(overlapCheck.item620Matches, 1);
    assert.ok(overlapCheck.scrollTop > 0);
    assert.match(overlapCheck.text, /Hiển thị 39 \/ 60 khách hàng/);
    assert.equal(overlapCheck.hasLoadMore, true);
    verified.push("v7-f02-prod-overlap-dedupe-continues");

    // V7-F02 separate scenario 2: terminal-short (44 / 45 on page 3) refuses complete and surfaces refresh-dataset recovery
    await setSearchInput("terminal-short");
    await until(
      `document.querySelector('dialog[open]').innerText.includes('Terminal Short Row 01')`,
    );
    await clickCenter(
      `[...document.querySelectorAll('dialog[open] button')].find((b) => b.textContent.trim() === 'Tải thêm')`,
    );
    await until(`document.querySelectorAll('[role="option"]').length === 39`);
    await clickCenter(
      `[...document.querySelectorAll('dialog[open] button')].find((b) => b.textContent.trim() === 'Tải thêm')`,
    );
    await until(
      `document.querySelector('dialog[open]').innerText.includes('Danh sách khách hàng đã thay đổi. Vui lòng thử lại để tải dữ liệu mới nhất.')`,
      "Terminal incomplete final page triggers dataset-changed recovery instead of complete",
    );
    const terminalShortText = await evaluate(
      `document.querySelector('dialog[open]').innerText`,
    );
    assert.doesNotMatch(terminalShortText, /Hiển thị 44 khách hàng/);
    assert.equal(
      await evaluate(`document.querySelectorAll('[role="option"]').length`),
      39,
    );
    verified.push("v7-f02-prod-terminal-short-not-complete");

    // FIX-03 in browser: wrong returned page (page=5 WITH new incoming customer) commits ZERO rows + retry succeeds!
    serverState.wrongPageOnAppendOnce = true;
    await setSearchInput("wrong-append");
    await until(
      `document.querySelector('dialog[open]').innerText.includes('Valid Append Row 01')`,
    );
    await until(
      `[...document.querySelectorAll('dialog[open] button')].some((b) => b.textContent.trim() === 'Tải thêm')`,
    );
    await clickCenter(
      `[...document.querySelectorAll('dialog[open] button')].find((b) => b.textContent.trim() === 'Tải thêm')`,
    );
    await until(
      `[...document.querySelectorAll('dialog[open] button')].some((b) => b.textContent.trim() === 'Thử lại')`,
      "Wrong returned page rejected in browser",
    );
    const wrongAppendCheck = await evaluate(`({
      count: document.querySelectorAll('[role="option"]').length,
      text: document.querySelector('dialog[open]').innerText,
    })`);
    assert.equal(wrongAppendCheck.count, 20);
    assert.doesNotMatch(wrongAppendCheck.text, /INVALID PAGE 5 LEAK ROW/);
    // Retry loads valid Page 2 cleanly!
    await clickCenter(
      `[...document.querySelectorAll('dialog[open] button')].find((b) => b.textContent.trim() === 'Thử lại')`,
    );
    await until(
      `document.querySelectorAll('[role="option"]').length === 40 && document.querySelector('dialog[open]').innerText.includes('Valid Append Row 40')`,
      "Retry after invalid page commits valid Page 2",
    );
    verified.push("fix03-browser-wrong-page-no-partial-commit-and-retry");

    // No-progress duplicate append stop
    await setSearchInput("noprogress");
    await until(
      `document.querySelectorAll('[data-customer-id]').length === 20 && document.querySelector('[data-customer-id]')?.getAttribute('data-customer-id') === '${makeUuid(1)}'`,
    );
    await evaluate(`(() => {
      const vp = document.querySelector('[role="listbox"]').parentElement;
      vp.scrollTop = vp.scrollHeight;
    })()`);
    await until(
      `[...document.querySelectorAll('dialog[open] button')].some((b) => b.textContent.trim() === 'Thử lại')`,
    );
    await delay(120);
    assert.deepEqual(
      requests.filter((r) => r.q === "noprogress").map((r) => r.page),
      [1, 2],
    );
    verified.push("prod-no-progress-stop");

    // 300ms Vietnamese debounce, duplicate names, selection, preserved across empty query & clear query
    const countBeforeDebounce = requests.length;
    await setSearchInput("Nguyễn Thị Lan");
    await delay(180);
    assert.equal(requests.length, countBeforeDebounce);
    await until(
      `document.querySelectorAll('[data-customer-id="00000000-0000-4000-8000-000000000125"]').length === 1 && document.querySelectorAll('[data-customer-id="00000000-0000-4000-8000-000000000137"]').length === 1`,
    );
    assert.doesNotMatch(
      await evaluate(
        `document.querySelector('[data-customer-id="00000000-0000-4000-8000-000000000137"]').innerText`,
      ),
      /·/,
    );
    await clickCenter(
      `document.querySelector('[data-customer-id="00000000-0000-4000-8000-000000000125"]')`,
    );
    await until(
      `JSON.parse(document.querySelector('[data-picker-fixture-state]').textContent).selectedId === '00000000-0000-4000-8000-000000000125'`,
    );
    await clickCenter(openTrigger);
    await until(`Boolean(document.querySelector('[role="listbox"]'))`);
    await setSearchInput("khongtontai");
    await until(
      `document.querySelector('dialog[open]').innerText.includes('Không tìm thấy khách hàng phù hợp.')`,
    );
    assert.equal(
      (await getState()).selectedId,
      "00000000-0000-4000-8000-000000000125",
    );
    const beforeClear = requests.length;
    await setSearchInput("");
    await until(`document.querySelectorAll('[role="option"]').length === 20`);
    assert.equal(
      requests.slice(beforeClear).some((r) => r.q === null && r.page === 1),
      true,
    );
    verified.push(
      "prod-debounce-300ms",
      "prod-duplicate-names",
      "prod-selection-preserved-empty-and-clear",
    );

    // Initial error + Retry
    serverState.failInitialOnce = true;
    await setSearchInput("fail-init");
    await until(
      `document.querySelector('[role="alert"]') && [...document.querySelectorAll('dialog[open] button')].some((b) => b.textContent.trim() === 'Thử lại')`,
    );
    await clickCenter(
      `[...document.querySelectorAll('dialog[open] button')].find((b) => b.textContent.trim() === 'Thử lại')`,
    );
    await until(`document.querySelectorAll('[role="option"]').length === 20`);
    verified.push("prod-initial-error-and-retry");

    // V7-F01 Dataset Refresh in production UI:
    // Load 40/45 rows (shrink-drift) -> server shrinks dataset to 35 -> p3 fails with dataset-changed alert
    // retaining 40 rows & 0 auto-requests -> click "Thử lại" -> explicit page-1 refresh -> scrollTop=0 ->
    // selectedId preserved -> p2 completes 35/35 rows!
    serverState.shrinkPhase = 1;
    serverState.shrinkTotal = 45;
    await setSearchInput("shrink-drift");
    await until(
      `document.querySelector('dialog[open]').innerText.includes('Shrink Phase1 Row 01')`,
    );
    await evaluate(`(() => {
      const vp = document.querySelector('[role="listbox"]').parentElement;
      vp.scrollTop = vp.scrollHeight;
    })()`);
    await until(
      `document.querySelector('dialog[open]').innerText.includes('Shrink Phase1 Row 40')`,
    );
    serverState.shrinkPhase = 2;
    serverState.shrinkTotal = 35;
    const reqBeforeShrinkP3 = requests.length;
    await clickCenter(
      `[...document.querySelectorAll('dialog[open] button')].find((b) => b.textContent.trim() === 'Tải thêm')`,
    );
    await until(
      `document.querySelector('dialog[open]').innerText.includes('Danh sách khách hàng đã thay đổi. Vui lòng thử lại để tải dữ liệu mới nhất.')`,
      "Dataset shrink triggers dataset-changed recovery",
    );
    await delay(120);
    assert.deepEqual(
      requests.slice(reqBeforeShrinkP3).map((r) => r.page),
      [3],
      "Must NOT auto-refresh on dataset change",
    );
    assert.equal(
      await evaluate(`document.querySelectorAll('[role="option"]').length`),
      40,
      "Retains existing 40 rows until user confirms retry",
    );
    assert.equal(
      (await getState()).selectedId,
      "00000000-0000-4000-8000-000000000125",
    );
    const reqBeforeDatasetRefresh = requests.length;
    await clickCenter(
      `[...document.querySelectorAll('dialog[open] button')].find((b) => b.textContent.trim() === 'Thử lại')`,
    );
    await until(
      `document.querySelector('dialog[open]').innerText.includes('Shrink Fresh Row 01')`,
      "Retry performs explicit page-1 dataset refresh",
    );
    assert.deepEqual(
      requests
        .slice(reqBeforeDatasetRefresh)
        .map((r) => ({ q: r.q, page: r.page })),
      [{ q: "shrink-drift", page: 1 }],
    );
    const afterRefreshCheck = await evaluate(`({
      scrollTop: document.querySelector('[role="listbox"]').parentElement.scrollTop,
      count: document.querySelectorAll('[role="option"]').length,
    })`);
    assert.equal(afterRefreshCheck.scrollTop, 0);
    assert.equal(afterRefreshCheck.count, 20);
    assert.equal(
      (await getState()).selectedId,
      "00000000-0000-4000-8000-000000000125",
    );
    await clickCenter(
      `[...document.querySelectorAll('dialog[open] button')].find((b) => b.textContent.trim() === 'Tải thêm')`,
    );
    await until(
      `document.querySelectorAll('[role="option"]').length === 35 && document.querySelector('dialog[open]').innerText.includes('Hiển thị 35 khách hàng')`,
      "Fresh dataset completes at 35 rows",
    );
    verified.push(
      "v7-f01-prod-shrink-refresh-scroll-reset-and-selection-preserved",
    );

    // V7-F03 Invalid Search in production UI:
    // >200 chars -> error shown, 0 HTTP requests, "Thử lại" ABSENT -> edit back to valid -> succeeds -> 503 shows "Thử lại"
    const reqBeforeLongQuery = requests.length;
    await setSearchInput("x".repeat(201));
    await delay(360);
    assert.equal(requests.length, reqBeforeLongQuery);
    const tooLongDom = await evaluate(`({
      hasAlert: Boolean(document.querySelector('[role="alert"]')),
      hasRetry: [...document.querySelectorAll('dialog[open] button')].some((b) => b.textContent.trim() === 'Thử lại'),
    })`);
    assert.equal(tooLongDom.hasAlert, true);
    assert.equal(tooLongDom.hasRetry, false);
    await setSearchInput("Nguyễn Thị Lan");
    await until(
      `document.querySelectorAll('[role="option"]').length === 2`,
      "Editing back to valid query resumes normal search",
    );
    serverState.failInitialOnce = true;
    await setSearchInput("fail-init");
    await until(
      `Boolean(document.querySelector('[role="alert"]')) && [...document.querySelectorAll('dialog[open] button')].some((b) => b.textContent.trim() === 'Thử lại')`,
      "Valid query 503 shows Retry button",
    );
    verified.push("v7-f03-prod-too-long-suppresses-retry-then-recovers");

    // FIX-09 Identical-query session transition + gated stale rejection + session 2 pagination
    createGate("session-1-gate");
    await setSearchInput("session-same");
    for (let i = 0; i < 60; i++) {
      if (requests.some((r) => r.q === "session-same")) break;
      await delay(25);
    }
    assert.equal(
      requests.some((r) => r.q === "session-same"),
      true,
    );
    // Keep same query "session-same" open and bump sessionEpoch on parent without outside-click dismiss!
    await evaluate(`window.dispatchEvent(new Event("nexora-bump-session"))`);
    await until(
      `document.querySelector('dialog[open]').innerText.includes('Session Two Row 01')`,
      "Session 2 loads fresh dataset with same query",
    );
    releaseGate("session-1-gate");
    await delay(120);
    const session2Text = await evaluate(
      `document.querySelector('dialog[open]').innerText`,
    );
    assert.doesNotMatch(session2Text, /SESSION ONE STALE ROW/);
    assert.match(session2Text, /Session Two Row 01/);
    // Pagination on session 2 still works!
    await clickCenter(
      `[...document.querySelectorAll('dialog[open] button')].find((b) => b.textContent.trim() === 'Tải thêm')`,
    );
    await until(
      `document.querySelector('dialog[open]').innerText.includes('Session Two Row 21')`,
      "Session 2 appends Page 2 cleanly",
    );
    verified.push("fix09-prod-session-reset-same-query-behavior");

    // FIX-08 Production 401 Toast DOM clearing + alert
    await evaluate(`window.dispatchEvent(new Event("nexora-enqueue-toast"))`);
    await until(
      `document.body.innerText.includes('TOAST_ACTIVE_BEFORE_401')`,
      "Test toast visible before 401",
    );
    serverState.return401ForQuery = "auth-401";
    await setSearchInput("auth-401");
    await until(
      `Boolean(document.querySelector('[role="alert"]')) && !document.body.innerText.includes('TOAST_ACTIVE_BEFORE_401')`,
      "HTTP 401 clears active toast DOM and displays inline alert",
    );
    verified.push("fix08-prod-401-clears-toast-dom");

    // Disabled state blocks fetches
    await clickCenter(
      `document.querySelector('[data-picker-toggle-disabled]')`,
    );
    await until(
      `document.getElementById("prod-customer-picker").disabled === true`,
    );
    const reqBeforeDis = requests.length;
    await clickCenter(openTrigger);
    await delay(150);
    assert.equal(requests.length, reqBeforeDis);
    verified.push("prod-disabled-blocks-fetch");

    // =========================================================================
    // PART B: HOOK LIFECYCLE HARNESS (?mode=hook-harness) under React 19 StrictMode
    // Proves V7-F04 (active-on-mount), CB01-CB09, RC01-RC16, V7-F03, V7-F06,
    // FIX-05 (session/disable/close/unmount/re-enable), FIX-08 (401 current & stale)
    // =========================================================================
    const makeHookPage = (prefixIndex, page, total = 40, count = 20) =>
      makePagePayload(
        Array.from({ length: count }, (_, i) =>
          makeCustomer(prefixIndex * 100 + (page - 1) * 20 + i + 1),
        ),
        page,
        total,
        20,
      );

    // V7-F04 (Case 1): StrictMode mounted with initialOpen=1 & empty query -> strictly 1 request (0 post-settle duplicates)
    await send("Page.navigate", {
      url: `${origin}/?mode=hook-harness&initialOpen=1`,
    });
    await until(`Boolean(window.__pickerHookHarness)`);
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.length === 1`,
    );
    assert.equal(
      await evaluate(
        `window.__pickerHookHarness.getSnapshot().requestLog.length`,
      ),
      1,
    );
    assert.equal(
      await evaluate(
        `window.__pickerHookHarness.getSnapshot().pendingRequests[0].q`,
      ),
      null,
    );
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(1, ${JSON.stringify(makeHookPage(1, 1, 40))})`,
    );
    await until(`window.__pickerHookHarness.getSnapshot().itemsCount === 20`);
    await delay(80);
    assert.equal(
      await evaluate(
        `window.__pickerHookHarness.getSnapshot().requestLog.length`,
      ),
      1,
    );

    // V7-F04 (Case 2): StrictMode mounted with initialOpen=1&initialQuery=Lan -> strictly 1 request (0 post-settle duplicates)
    await send("Page.navigate", {
      url: `${origin}/?mode=hook-harness&initialOpen=1&initialQuery=Lan`,
    });
    await until(`Boolean(window.__pickerHookHarness)`);
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.length === 1`,
    );
    assert.equal(
      await evaluate(
        `window.__pickerHookHarness.getSnapshot().requestLog.length`,
      ),
      1,
    );
    assert.equal(
      await evaluate(
        `window.__pickerHookHarness.getSnapshot().pendingRequests[0].q`,
      ),
      "Lan",
    );
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(1, ${JSON.stringify(makeHookPage(2, 1, 40))})`,
    );
    await until(`window.__pickerHookHarness.getSnapshot().itemsCount === 20`);
    await delay(80);
    assert.equal(
      await evaluate(
        `window.__pickerHookHarness.getSnapshot().requestLog.length`,
      ),
      1,
    );
    verified.push("v7-f04-strictmode-active-on-mount");

    await send("Page.navigate", { url: `${origin}/?mode=hook-harness` });
    await until(`Boolean(window.__pickerHookHarness)`);

    // 1. StrictMode open initial load -> strictly 1 request!
    await evaluate(
      `window.__pickerHookHarness.setProps({ open: true, searchValue: "A" })`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.length === 1`,
    );
    assert.equal(
      await evaluate(
        `window.__pickerHookHarness.getSnapshot().requestLog.length`,
      ),
      1,
      "StrictMode hook mount+open must emit strictly 1 HTTP request",
    );
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(1, ${JSON.stringify(makeHookPage(1, 1, 60))})`,
    );
    await until(`window.__pickerHookHarness.getSnapshot().itemsCount === 20`);

    // CB01: Capture load-more on A -> switch to B -> call old load-more -> 0 new requests
    const cbA = await evaluate(`window.__pickerHookHarness.captureLoadMore()`);
    await evaluate(`window.__pickerHookHarness.setProps({ searchValue: "B" })`);
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "B")`,
    );
    const bReq1 = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "B").seq`,
    );
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(${bReq1}, ${JSON.stringify(makeHookPage(2, 1, 60))})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().datasetKey.endsWith(":B") && window.__pickerHookHarness.getSnapshot().itemsCount === 20`,
    );
    const countCB01 = await evaluate(
      `window.__pickerHookHarness.getSnapshot().requestLog.length`,
    );
    await evaluate(
      `window.__pickerHookHarness.callCaptured(${JSON.stringify(cbA)})`,
    );
    await delay(80);
    assert.equal(
      await evaluate(
        `window.__pickerHookHarness.getSnapshot().requestLog.length`,
      ),
      countCB01,
    );
    verified.push("CB01");

    // CB05: Call active B load-more 3 times rapidly -> strictly 1 request
    const cbB1 = await evaluate(`window.__pickerHookHarness.captureLoadMore()`);
    const countCB05 = await evaluate(
      `window.__pickerHookHarness.getSnapshot().requestLog.length`,
    );
    await evaluate(`
      window.__pickerHookHarness.callCaptured(${JSON.stringify(cbB1)});
      window.__pickerHookHarness.callCaptured(${JSON.stringify(cbB1)});
      window.__pickerHookHarness.callCaptured(${JSON.stringify(cbB1)});
    `);
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.length === 1`,
    );
    assert.equal(
      await evaluate(
        `window.__pickerHookHarness.getSnapshot().requestLog.length`,
      ),
      countCB05 + 1,
    );
    verified.push("CB05");

    // CB02: Reject B append 500 -> capture appendRetry -> switch to C -> invoke old appendRetry -> 0 new requests
    const bAppendSeq = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests[0].seq`,
    );
    await evaluate(
      `window.__pickerHookHarness.rejectRequest(${bAppendSeq}, { status: 500 })`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().paginationKind === "load-more-error"`,
    );
    const cbBRetry = await evaluate(
      `window.__pickerHookHarness.captureAppendRetry()`,
    );
    await evaluate(`window.__pickerHookHarness.setProps({ searchValue: "C" })`);
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "C")`,
    );
    const cSeq1 = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "C").seq`,
    );
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(${cSeq1}, ${JSON.stringify(makeHookPage(3, 1, 60))})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().datasetKey.endsWith(":C") && window.__pickerHookHarness.getSnapshot().itemsCount === 20`,
    );
    const countCB02 = await evaluate(
      `window.__pickerHookHarness.getSnapshot().requestLog.length`,
    );
    await evaluate(
      `window.__pickerHookHarness.callCaptured(${JSON.stringify(cbBRetry)})`,
    );
    await delay(80);
    assert.equal(
      await evaluate(
        `window.__pickerHookHarness.getSnapshot().requestLog.length`,
      ),
      countCB02,
    );
    verified.push("CB02");

    // CB06 & CB09: Capture page-1 loadMore -> resolve page 2 AND invoke same captured callback in settlement microtask before commit (CB09) -> call after page advance (CB06) -> 0 duplicates
    const cbC1 = await evaluate(`window.__pickerHookHarness.captureLoadMore()`);
    await evaluate(
      `window.__pickerHookHarness.callCaptured(${JSON.stringify(cbC1)})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.length === 1`,
    );
    const cPage2Seq = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests[0].seq`,
    );
    const countBeforeCB09 = await evaluate(
      `window.__pickerHookHarness.getSnapshot().requestLog.length`,
    );
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(${cPage2Seq}, ${JSON.stringify(makeHookPage(3, 2, 60))}, ${JSON.stringify(cbC1)})`,
    );
    await until(`window.__pickerHookHarness.getSnapshot().itemsCount === 40`);
    await delay(80);
    // Calling old page-1 loadMore again after advancing to page 3 (CB06) also emits 0 requests:
    await evaluate(
      `window.__pickerHookHarness.callCaptured(${JSON.stringify(cbC1)})`,
    );
    await delay(80);
    assert.equal(
      await evaluate(
        `window.__pickerHookHarness.getSnapshot().requestLog.length`,
      ),
      countBeforeCB09,
    );
    verified.push("CB06", "CB09");

    // CB03: Initial error -> capture initialRetry -> switch to D -> call old initialRetry -> D unaffected & 0 new requests
    await evaluate(
      `window.__pickerHookHarness.setProps({ searchValue: "ERR_X" })`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "ERR_X")`,
    );
    const errSeq = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "ERR_X").seq`,
    );
    await evaluate(
      `window.__pickerHookHarness.rejectRequest(${errSeq}, { status: 503 })`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().statusKind === "error"`,
    );
    const cbInitRetry = await evaluate(
      `window.__pickerHookHarness.captureInitialRetry()`,
    );
    await evaluate(`window.__pickerHookHarness.setProps({ searchValue: "D" })`);
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "D")`,
    );
    const dSeq = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "D").seq`,
    );
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(${dSeq}, ${JSON.stringify(makeHookPage(4, 1, 40))})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().datasetKey.endsWith(":D") && window.__pickerHookHarness.getSnapshot().itemsCount === 20`,
    );
    const countCB03 = await evaluate(
      `window.__pickerHookHarness.getSnapshot().requestLog.length`,
    );
    await evaluate(
      `window.__pickerHookHarness.callCaptured(${JSON.stringify(cbInitRetry)})`,
    );
    await delay(80);
    assert.equal(
      await evaluate(
        `window.__pickerHookHarness.getSnapshot().requestLog.length`,
      ),
      countCB03,
    );
    assert.equal(
      await evaluate(`window.__pickerHookHarness.getSnapshot().itemsCount`),
      20,
    );
    verified.push("CB03");

    // CB04: Same query A ("D") -> B ("E") -> A ("D"): old gen callback from first "D" rejected
    const cbDFirstGen = await evaluate(
      `window.__pickerHookHarness.captureLoadMore()`,
    );
    await evaluate(`window.__pickerHookHarness.setProps({ searchValue: "E" })`);
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "E")`,
    );
    const eSeq = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "E").seq`,
    );
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(${eSeq}, ${JSON.stringify(makeHookPage(5, 1, 40))})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().datasetKey.endsWith(":E")`,
    );
    await evaluate(`window.__pickerHookHarness.setProps({ searchValue: "D" })`);
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "D")`,
    );
    const dSeq2 = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "D").seq`,
    );
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(${dSeq2}, ${JSON.stringify(makeHookPage(4, 1, 40))})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().datasetKey.endsWith(":D") && window.__pickerHookHarness.getSnapshot().itemsCount === 20`,
    );
    const countCB04 = await evaluate(
      `window.__pickerHookHarness.getSnapshot().requestLog.length`,
    );
    await evaluate(
      `window.__pickerHookHarness.callCaptured(${JSON.stringify(cbDFirstGen)})`,
    );
    await delay(80);
    assert.equal(
      await evaluate(
        `window.__pickerHookHarness.getSnapshot().requestLog.length`,
      ),
      countCB04,
    );
    verified.push("CB04");

    // CB08 + Stale 401 (FIX-08): Active request on "F" while non-cancellable old "D" append resolves 200 & initial 401 settles late -> "F" owner stays intact & unauthCount === 0!
    const cbDLoadMore2 = await evaluate(
      `window.__pickerHookHarness.captureLoadMore()`,
    );
    await evaluate(
      `window.__pickerHookHarness.callCaptured(${JSON.stringify(cbDLoadMore2)})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "D" && r.page === 2)`,
    );
    const staleDAppendSeq = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "D" && r.page === 2).seq`,
    );
    await evaluate(`window.__pickerHookHarness.setProps({ searchValue: "F" })`);
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "F")`,
    );
    const activeFSeq = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "F").seq`,
    );
    // Settle stale D append with 401 WHILE active F request is still pending:
    await evaluate(
      `window.__pickerHookHarness.rejectRequest(${staleDAppendSeq}, { status: 401, code: "UNAUTHORIZED" })`,
    );
    await delay(60);
    assert.equal(
      await evaluate(`window.__pickerHookHarness.getSnapshot().unauthCount`),
      0,
    );
    // Active F resolves cleanly afterward (proving stale settlement did NOT release F's owner):
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(${activeFSeq}, ${JSON.stringify(makeHookPage(6, 1, 40))})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().datasetKey.endsWith(":F") && window.__pickerHookHarness.getSnapshot().itemsCount === 20`,
    );
    verified.push("CB08", "FIX08-stale-append-401-ignored");

    // FIX-05 session transition while query stays "F": synchronous stale clear BEFORE effect completes + session 1 late 401 ignored!
    const fAppendCb = await evaluate(
      `window.__pickerHookHarness.captureLoadMore()`,
    );
    await evaluate(
      `window.__pickerHookHarness.callCaptured(${JSON.stringify(fAppendCb)})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "F" && r.page === 2)`,
    );
    const fSession1AppendSeq = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "F" && r.page === 2).seq`,
    );
    await evaluate(`window.__pickerHookHarness.setProps({ sessionEpoch: 2 })`);
    await until(
      `window.__pickerHookHarness.getSnapshot().itemsCount === 0 && window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "F" && r.page === 1)`,
    );
    const fSession2Seq = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "F" && r.page === 1).seq`,
    );
    // Stale 401 from old session 1 must NOT trigger current cleanup!
    await evaluate(
      `window.__pickerHookHarness.rejectRequest(${fSession1AppendSeq}, { status: 401, code: "UNAUTHORIZED" })`,
    );
    await delay(60);
    assert.equal(
      await evaluate(`window.__pickerHookHarness.getSnapshot().unauthCount`),
      0,
    );
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(${fSession2Seq}, ${JSON.stringify(makeHookPage(7, 1, 40))})`,
    );
    await until(`window.__pickerHookHarness.getSnapshot().itemsCount === 20`);
    verified.push("FIX05-session-same-query-and-stale-401");

    // FIX-08 Current initial 401 & current append 401 increment onUnauthenticated strictly for authorized current owner
    const cbF2LoadMore = await evaluate(
      `window.__pickerHookHarness.captureLoadMore()`,
    );
    await evaluate(
      `window.__pickerHookHarness.callCaptured(${JSON.stringify(cbF2LoadMore)})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.length === 1`,
    );
    const curAppend401Seq = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests[0].seq`,
    );
    await evaluate(
      `window.__pickerHookHarness.rejectRequest(${curAppend401Seq}, { status: 401, code: "UNAUTHORIZED" })`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().unauthCount === 1 && window.__pickerHookHarness.getSnapshot().paginationKind === "load-more-error"`,
    );
    assert.equal(
      await evaluate(`window.__pickerHookHarness.getSnapshot().itemsCount`),
      20,
    );

    await evaluate(
      `window.__pickerHookHarness.setProps({ searchValue: "AUTH_INIT" })`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "AUTH_INIT")`,
    );
    const curInit401Seq = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "AUTH_INIT").seq`,
    );
    await evaluate(
      `window.__pickerHookHarness.rejectRequest(${curInit401Seq}, { status: 401, code: "UNAUTHORIZED" })`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().unauthCount === 2 && window.__pickerHookHarness.getSnapshot().statusKind === "error"`,
    );
    verified.push("FIX08-current-initial-and-append-401");

    // FIX-05 disable during debounce window + disable while in-flight + re-enable immediate fetch + CB07 close/unmount
    await evaluate(
      `window.__pickerHookHarness.setProps({ searchValue: "G_ACTIVE" })`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "G_ACTIVE")`,
    );
    const gSeq = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "G_ACTIVE").seq`,
    );
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(${gSeq}, ${JSON.stringify(makeHookPage(8, 1, 40))})`,
    );
    await until(`window.__pickerHookHarness.getSnapshot().itemsCount === 20`);
    const cbBeforeClose = await evaluate(
      `window.__pickerHookHarness.captureLoadMore()`,
    );
    // Edit query then cancel mid-debounce (30ms < 120ms debounceMs):
    const countBeforeDebounceDisable = await evaluate(
      `window.__pickerHookHarness.getSnapshot().requestLog.length`,
    );
    await evaluate(
      `window.__pickerHookHarness.setProps({ searchValue: "DISABLED_DEBOUNCE" })`,
    );
    await delay(30);
    await evaluate(`window.__pickerHookHarness.setProps({ disabled: true })`);
    await delay(180);
    assert.equal(
      await evaluate(
        `window.__pickerHookHarness.getSnapshot().requestLog.length`,
      ),
      countBeforeDebounceDisable,
    );
    // Call cbBeforeClose while disabled/closed -> 0 requests (CB07)
    await evaluate(
      `window.__pickerHookHarness.callCaptured(${JSON.stringify(cbBeforeClose)})`,
    );
    assert.equal(
      await evaluate(
        `window.__pickerHookHarness.getSnapshot().requestLog.length`,
      ),
      countBeforeDebounceDisable,
    );

    // Re-enable -> fetches immediately (0ms delay), then disable while in-flight -> late settle ignored!
    await evaluate(`window.__pickerHookHarness.setProps({ disabled: false })`);
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "DISABLED_DEBOUNCE")`,
    );
    const disInflightSeq = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "DISABLED_DEBOUNCE").seq`,
    );
    await evaluate(`window.__pickerHookHarness.setProps({ disabled: true })`);
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(${disInflightSeq}, ${JSON.stringify(makeHookPage(9, 1, 40))})`,
    );
    await delay(60);
    assert.equal(
      await evaluate(`window.__pickerHookHarness.getSnapshot().itemsCount`),
      0,
    );

    // Close & unmount with in-flight request + stale 401 -> 0 unauth increments, CB07 zero calls!
    await evaluate(
      `window.__pickerHookHarness.setProps({ disabled: false, open: true, searchValue: "UNMOUNT_Q" })`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "UNMOUNT_Q")`,
    );
    const unmSeq = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "UNMOUNT_Q").seq`,
    );
    await evaluate(`window.__pickerHookHarness.setProps({ mounted: false })`);
    await until(
      `document.querySelector('[data-hook-harness-mounted="0"]') !== null`,
    );
    await evaluate(
      `window.__pickerHookHarness.rejectRequest(${unmSeq}, { status: 401, code: "UNAUTHORIZED" })`,
    );
    await evaluate(
      `window.__pickerHookHarness.callCaptured(${JSON.stringify(cbBeforeClose)})`,
    );
    await delay(60);
    assert.equal(
      await evaluate(
        `Number(document.querySelector('[data-hook-unauth-count]').textContent)`,
      ),
      2,
    );
    verified.push("CB07", "FIX05-disable-debounce-inflight-reenable-unmount");

    // V7-F03, V7-F06, and RC01-RC16: Pagination recovery & dataset refresh harness verification
    await send("Page.navigate", { url: `${origin}/?mode=hook-harness` });
    await until(`Boolean(window.__pickerHookHarness)`);

    // V7-F03: query exceeding limit -> error without Retry button & 0 HTTP requests
    const countBeforeTooLong = await evaluate(
      `window.__pickerHookHarness.getSnapshot().requestLog.length`,
    );
    await evaluate(
      `window.__pickerHookHarness.setProps({ open: true, disabled: false, searchValue: ${JSON.stringify("z".repeat(201))} })`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().statusKind === "error"`,
    );
    await delay(60);
    const snapTooLong = await evaluate(
      `window.__pickerHookHarness.getSnapshot()`,
    );
    assert.equal(snapTooLong.hasInitialRetry, false);
    assert.equal(snapTooLong.requestLog.length, countBeforeTooLong);
    verified.push("v7-f03-hook-too-long-no-retry");

    // RC01: Same-page 5xx retry -> retries page 2, NOT page 1, keeps hasAppendRetry (V7-F06)
    await evaluate(
      `window.__pickerHookHarness.setProps({ searchValue: "RC_SAME_PAGE" })`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "RC_SAME_PAGE")`,
    );
    const rc01P1 = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "RC_SAME_PAGE").seq`,
    );
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(${rc01P1}, ${JSON.stringify(makeHookPage(20, 1, 60))})`,
    );
    await until(`window.__pickerHookHarness.getSnapshot().itemsCount === 20`);
    const cbRc01LoadMore = await evaluate(
      `window.__pickerHookHarness.captureLoadMore()`,
    );
    await evaluate(
      `window.__pickerHookHarness.callCaptured(${JSON.stringify(cbRc01LoadMore)})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "RC_SAME_PAGE" && r.page === 2)`,
    );
    const rc01P2Fail = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "RC_SAME_PAGE" && r.page === 2).seq`,
    );
    await evaluate(
      `window.__pickerHookHarness.rejectRequest(${rc01P2Fail}, { status: 503 })`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().paginationKind === "load-more-error"`,
    );
    const snapRc01Err = await evaluate(
      `window.__pickerHookHarness.getSnapshot()`,
    );
    assert.equal(snapRc01Err.hasAppendRetry, true);
    assert.notEqual(
      snapRc01Err.statusMessage,
      "Danh sách khách hàng đã thay đổi. Vui lòng thử lại để tải dữ liệu mới nhất.",
    );
    const cbRc01Retry = await evaluate(
      `window.__pickerHookHarness.captureAppendRetry()`,
    );
    await evaluate(
      `window.__pickerHookHarness.callCaptured(${JSON.stringify(cbRc01Retry)})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "RC_SAME_PAGE" && r.page === 2)`,
    );
    const rc01P2Ok = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "RC_SAME_PAGE" && r.page === 2).seq`,
    );
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(${rc01P2Ok}, ${JSON.stringify(makeHookPage(20, 2, 60))})`,
    );
    await until(`window.__pickerHookHarness.getSnapshot().itemsCount === 40`);
    verified.push("RC01", "v7-f06-hook-append-retry-present");

    // RC02, RC05, RC06, RC07, RC08, RC09, RC15, RC16: Shrink triggers dataset refresh,
    // double-click -> 1 page-1 request, settlement microtask & old callbacks -> 0 extras,
    // preserves trimmed normalized query & sessionId prefix, clears old items on refresh
    await evaluate(
      `window.__pickerHookHarness.setProps({ searchValue: "  RC_SHRINK  " })`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "RC_SHRINK")`,
    );
    const rc02P1 = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "RC_SHRINK").seq`,
    );
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(${rc02P1}, ${JSON.stringify(makeHookPage(21, 1, 40))})`,
    );
    await until(`window.__pickerHookHarness.getSnapshot().itemsCount === 20`);
    const datasetKeyBeforeShrink = await evaluate(
      `window.__pickerHookHarness.getSnapshot().datasetKey`,
    );
    const oldLoadMoreBeforeShrink = await evaluate(
      `window.__pickerHookHarness.captureLoadMore()`,
    );
    await evaluate(
      `window.__pickerHookHarness.callCaptured(${JSON.stringify(oldLoadMoreBeforeShrink)})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "RC_SHRINK" && r.page === 2)`,
    );
    const rc02P2 = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "RC_SHRINK" && r.page === 2).seq`,
    );
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(${rc02P2}, ${JSON.stringify(makeHookPage(21, 2, 10, 0))})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().paginationKind === "load-more-error"`,
    );
    const snapRc02 = await evaluate(`window.__pickerHookHarness.getSnapshot()`);
    assert.equal(snapRc02.hasAppendRetry, true);
    assert.equal(
      snapRc02.statusMessage,
      "Danh sách khách hàng đã thay đổi. Vui lòng thử lại để tải dữ liệu mới nhất.",
    );
    assert.equal(snapRc02.itemsCount, 20);
    const cbRc02Refresh = await evaluate(
      `window.__pickerHookHarness.captureAppendRetry()`,
    );
    const countBeforeRefreshClick = snapRc02.requestLog.length;
    await evaluate(`
      window.__pickerHookHarness.callCaptured(${JSON.stringify(cbRc02Refresh)});
      window.__pickerHookHarness.callCaptured(${JSON.stringify(cbRc02Refresh)});
    `);
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "RC_SHRINK" && r.page === 1)`,
    );
    const snapMidRefresh = await evaluate(
      `window.__pickerHookHarness.getSnapshot()`,
    );
    assert.equal(snapMidRefresh.requestLog.length, countBeforeRefreshClick + 1);
    assert.equal(snapMidRefresh.statusKind, "loading");
    assert.equal(snapMidRefresh.itemsCount, 0);
    assert.equal(
      snapMidRefresh.datasetKey.split(":")[1],
      datasetKeyBeforeShrink.split(":")[1],
    );
    assert.notEqual(snapMidRefresh.datasetKey, datasetKeyBeforeShrink);
    const rc02RefreshSeq = snapMidRefresh.pendingRequests.find(
      (r) => r.q === "RC_SHRINK" && r.page === 1,
    ).seq;
    // RC08 settlement microtask invokes cbRc02Refresh before commit; RC05/RC06 test old callbacks afterwards
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(${rc02RefreshSeq}, ${JSON.stringify(makeHookPage(22, 1, 30))}, ${JSON.stringify(cbRc02Refresh)})`,
    );
    await until(`window.__pickerHookHarness.getSnapshot().itemsCount === 20`);
    const countAfterRefreshSettle = await evaluate(
      `window.__pickerHookHarness.getSnapshot().requestLog.length`,
    );
    await evaluate(`
      window.__pickerHookHarness.callCaptured(${JSON.stringify(cbRc02Refresh)});
      window.__pickerHookHarness.callCaptured(${JSON.stringify(oldLoadMoreBeforeShrink)});
    `);
    await delay(80);
    assert.equal(
      await evaluate(
        `window.__pickerHookHarness.getSnapshot().requestLog.length`,
      ),
      countAfterRefreshSettle,
    );
    verified.push(
      "RC02",
      "RC05",
      "RC06",
      "RC07",
      "RC08",
      "RC09",
      "RC15",
      "RC16",
    );

    // RC03 & RC10: Duplicate-only append with blank query -> preserves null q on refresh
    await evaluate(
      `window.__pickerHookHarness.setProps({ searchValue: "   " })`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === null && r.page === 1)`,
    );
    const rc03P1 = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === null && r.page === 1).seq`,
    );
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(${rc03P1}, ${JSON.stringify(makeHookPage(23, 1, 40))})`,
    );
    await until(`window.__pickerHookHarness.getSnapshot().itemsCount === 20`);
    const cbRc03Load = await evaluate(
      `window.__pickerHookHarness.captureLoadMore()`,
    );
    await evaluate(
      `window.__pickerHookHarness.callCaptured(${JSON.stringify(cbRc03Load)})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === null && r.page === 2)`,
    );
    const rc03P2 = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === null && r.page === 2).seq`,
    );
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(${rc03P2}, ${JSON.stringify({
        customers: makeHookPage(23, 1, 40).customers,
        pagination: { page: 2, pageSize: 20, total: 40, totalPages: 2 },
      })})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().paginationKind === "load-more-error"`,
    );
    assert.equal(
      await evaluate(`window.__pickerHookHarness.getSnapshot().statusMessage`),
      "Danh sách khách hàng đã thay đổi. Vui lòng thử lại để tải dữ liệu mới nhất.",
    );
    const cbRc03Refresh = await evaluate(
      `window.__pickerHookHarness.captureAppendRetry()`,
    );
    await evaluate(
      `window.__pickerHookHarness.callCaptured(${JSON.stringify(cbRc03Refresh)})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === null && r.page === 1)`,
    );
    const rc03RefreshSeq = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === null && r.page === 1).seq`,
    );
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(${rc03RefreshSeq}, ${JSON.stringify(makeHookPage(24, 1, 20))})`,
    );
    await until(`window.__pickerHookHarness.getSnapshot().itemsCount === 20`);
    verified.push("RC03", "RC10");

    // RC04, RC11, RC12: Terminal incomplete -> refresh -> initial 5xx -> wrong-page initial -> valid retry
    await evaluate(
      `window.__pickerHookHarness.setProps({ searchValue: "RC_TERM_ERR" })`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "RC_TERM_ERR")`,
    );
    const rc04P1 = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "RC_TERM_ERR").seq`,
    );
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(${rc04P1}, ${JSON.stringify(makeHookPage(25, 1, 40))})`,
    );
    await until(`window.__pickerHookHarness.getSnapshot().itemsCount === 20`);
    const cbRc04Load = await evaluate(
      `window.__pickerHookHarness.captureLoadMore()`,
    );
    await evaluate(
      `window.__pickerHookHarness.callCaptured(${JSON.stringify(cbRc04Load)})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "RC_TERM_ERR" && r.page === 2)`,
    );
    const rc04P2 = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "RC_TERM_ERR" && r.page === 2).seq`,
    );
    // Page 2 is terminal (total=40, totalPages=2) but only 19 items returned -> 39 < 40 -> refresh-dataset!
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(${rc04P2}, ${JSON.stringify(makeHookPage(25, 2, 40, 19))})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().paginationKind === "load-more-error"`,
    );
    const cbRc04Refresh = await evaluate(
      `window.__pickerHookHarness.captureAppendRetry()`,
    );
    await evaluate(
      `window.__pickerHookHarness.callCaptured(${JSON.stringify(cbRc04Refresh)})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "RC_TERM_ERR" && r.page === 1)`,
    );
    // RC11: refresh page 1 rejects 503 -> initial error + hasInitialRetry
    const rc11Seq = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "RC_TERM_ERR" && r.page === 1).seq`,
    );
    await evaluate(
      `window.__pickerHookHarness.rejectRequest(${rc11Seq}, { status: 503 })`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().statusKind === "error" && window.__pickerHookHarness.getSnapshot().hasInitialRetry === true`,
    );
    const cbRc11Retry = await evaluate(
      `window.__pickerHookHarness.captureInitialRetry()`,
    );
    await evaluate(
      `window.__pickerHookHarness.callCaptured(${JSON.stringify(cbRc11Retry)})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "RC_TERM_ERR" && r.page === 1)`,
    );
    // RC12: refresh retry resolves wrong initial page (page: 2 instead of 1) -> error + retryable again
    const rc12Seq = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "RC_TERM_ERR" && r.page === 1).seq`,
    );
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(${rc12Seq}, ${JSON.stringify(makeHookPage(25, 2, 40, 20))})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().statusKind === "error" && window.__pickerHookHarness.getSnapshot().hasInitialRetry === true`,
    );
    const cbRc12Retry = await evaluate(
      `window.__pickerHookHarness.captureInitialRetry()`,
    );
    await evaluate(
      `window.__pickerHookHarness.callCaptured(${JSON.stringify(cbRc12Retry)})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "RC_TERM_ERR" && r.page === 1)`,
    );
    const rc12OkSeq = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "RC_TERM_ERR" && r.page === 1).seq`,
    );
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(${rc12OkSeq}, ${JSON.stringify(makeHookPage(26, 1, 20))})`,
    );
    await until(`window.__pickerHookHarness.getSnapshot().itemsCount === 20`);
    verified.push("RC04", "RC11", "RC12");

    // RC13 & RC14: Query change or close mid-refresh discards stale refresh
    await evaluate(
      `window.__pickerHookHarness.setProps({ searchValue: "RC_DISCARD" })`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "RC_DISCARD")`,
    );
    const rc13P1 = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "RC_DISCARD").seq`,
    );
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(${rc13P1}, ${JSON.stringify(makeHookPage(27, 1, 40))})`,
    );
    await until(`window.__pickerHookHarness.getSnapshot().itemsCount === 20`);
    const cbRc13Load = await evaluate(
      `window.__pickerHookHarness.captureLoadMore()`,
    );
    await evaluate(
      `window.__pickerHookHarness.callCaptured(${JSON.stringify(cbRc13Load)})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "RC_DISCARD" && r.page === 2)`,
    );
    const rc13P2 = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "RC_DISCARD" && r.page === 2).seq`,
    );
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(${rc13P2}, ${JSON.stringify(makeHookPage(27, 2, 10, 0))})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().paginationKind === "load-more-error"`,
    );
    const cbRc13Refresh = await evaluate(
      `window.__pickerHookHarness.captureAppendRetry()`,
    );
    await evaluate(
      `window.__pickerHookHarness.callCaptured(${JSON.stringify(cbRc13Refresh)})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "RC_DISCARD" && r.page === 1)`,
    );
    const staleRefreshSeq = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "RC_DISCARD" && r.page === 1).seq`,
    );
    // RC13: switch query mid-refresh -> resolve stale refresh -> ignored!
    await evaluate(
      `window.__pickerHookHarness.setProps({ searchValue: "RC_AFTER_SWITCH" })`,
    );
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(${staleRefreshSeq}, ${JSON.stringify(makeHookPage(28, 1, 20))})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "RC_AFTER_SWITCH")`,
    );
    assert.equal(
      await evaluate(`window.__pickerHookHarness.getSnapshot().itemsCount`),
      0,
    );
    // Resolve RC_AFTER_SWITCH, shrink again, trigger refresh, then RC14 close (open=false) mid-refresh!
    const rc14SetupSeq = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "RC_AFTER_SWITCH").seq`,
    );
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(${rc14SetupSeq}, ${JSON.stringify(makeHookPage(29, 1, 40))})`,
    );
    await until(`window.__pickerHookHarness.getSnapshot().itemsCount === 20`);
    const cbRc14Load = await evaluate(
      `window.__pickerHookHarness.captureLoadMore()`,
    );
    await evaluate(
      `window.__pickerHookHarness.callCaptured(${JSON.stringify(cbRc14Load)})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "RC_AFTER_SWITCH" && r.page === 2)`,
    );
    const rc14P2 = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "RC_AFTER_SWITCH" && r.page === 2).seq`,
    );
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(${rc14P2}, ${JSON.stringify(makeHookPage(29, 2, 10, 0))})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().paginationKind === "load-more-error"`,
    );
    const cbRc14Refresh = await evaluate(
      `window.__pickerHookHarness.captureAppendRetry()`,
    );
    await evaluate(
      `window.__pickerHookHarness.callCaptured(${JSON.stringify(cbRc14Refresh)})`,
    );
    await until(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.some((r) => r.q === "RC_AFTER_SWITCH" && r.page === 1)`,
    );
    const rc14RefreshSeq = await evaluate(
      `window.__pickerHookHarness.getSnapshot().pendingRequests.find((r) => r.q === "RC_AFTER_SWITCH" && r.page === 1).seq`,
    );
    await evaluate(`window.__pickerHookHarness.setProps({ open: false })`);
    await evaluate(
      `window.__pickerHookHarness.resolveRequest(${rc14RefreshSeq}, ${JSON.stringify(makeHookPage(30, 1, 20))})`,
    );
    await delay(60);
    assert.equal(
      await evaluate(`window.__pickerHookHarness.getSnapshot().itemsCount`),
      0,
    );
    verified.push("RC13", "RC14");

    assert.deepEqual(runtimeErrors, [], "Expected zero runtime errors");
    assert.deepEqual(consoleErrors, [], "Expected zero console errors");

    if (buildProvenance) {
      assert.deepEqual(readGitSourceIdentity(repoRoot), buildProvenance.source);
      assert.deepEqual(
        await pickerDigests(bundleDir, fontPath),
        buildProvenance.digests,
      );
    }
    const evidence = {
      schemaVersion: 3,
      gitIdentity: readGitSourceIdentity(repoRoot),
      buildProvenance,
      verifiedCases: verified,
      productionRequestCount: requests.length,
      runtimeErrorCount: runtimeErrors.length,
      consoleErrorCount: consoleErrors.length,
    };
    await writeFile(
      join(outputDir, "evidence.json"),
      JSON.stringify(evidence, null, 2),
    );
    console.log(
      `CUSTOMER_PICKER_BROWSER_ACCEPTANCE_PASS cases=${verified.length} prodRequests=${requests.length} runtimeErrors=${runtimeErrors.length} consoleErrors=${consoleErrors.length}`,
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

async function pickerDigests(bundleDir, fontPath) {
  return {
    bundle: await sha256File(join(bundleDir, "bundle.js")),
    html: await sha256File(join(bundleDir, "index.html")),
    font: await sha256File(fontPath),
  };
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const bundleDir = resolve(repoRoot, "artifacts/customer-picker-fixture");
  const outputDir = resolve(repoRoot, "artifacts/customer-picker");
  const fontPath = resolve(
    repoRoot,
    "apps/web/assets/fonts/InterVariable.woff2",
  );
  await rm(join(outputDir, "evidence.json"), { force: true });
  await rm(join(bundleDir, "build-provenance.json"), { force: true });
  const source = readGitSourceIdentity(repoRoot);
  assert.equal(
    source.dirtyWorktree,
    false,
    "CustomerPicker canonical run requires clean source",
  );
  const fixtureEntry = "apps/web/test/fixtures/customer-picker-entry.tsx";
  const args = ["scripts/build-retail-fixture.mjs", bundleDir, fixtureEntry];
  execFileSync(process.execPath, args, { cwd: repoRoot, stdio: "inherit" });
  assert.deepEqual(readGitSourceIdentity(repoRoot), source);
  const buildProvenance = {
    source,
    fixtureEntry,
    buildCommand: ["node", ...args],
    digests: await pickerDigests(bundleDir, fontPath),
    checkoutSha: source.sourceCommit,
    prHead: process.env.NEXORA_PR_HEAD ?? null,
    workflowRunId: process.env.GITHUB_RUN_ID ?? null,
    verificationMode: "clean-source-build-and-run",
  };
  await runCustomerPickerBrowserChecks({
    bundleDir,
    outputDir,
    fontPath,
    buildProvenance,
  });
  await writeFile(
    join(bundleDir, "build-provenance.json"),
    JSON.stringify(buildProvenance, null, 2),
  );
}
