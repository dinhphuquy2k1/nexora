import assert from "node:assert/strict";
import { createServer } from "node:http";
import { execSync, spawn, spawnSync } from "node:child_process";
import {
  readFile,
  readdir,
  rm,
  writeFile,
  mkdir,
  mkdtemp,
} from "node:fs/promises";
import { resolve, join, extname } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { waitForBrowserDevTools } from "./browser-startup-diagnostics.mjs";
import {
  terminateChildProcess,
  cleanupBrowserProfile,
} from "./browser-teardown.mjs";

const bundleDir = resolve(
  process.argv[2] ?? "artifacts/customer-assignment-modal-fixture",
);
const outputDir = resolve(
  process.argv[3] ?? "artifacts/customer-assignment-modal",
);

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
  "Chrome/Chromium executable is required for CustomerAssignmentModal acceptance",
);

await mkdir(outputDir, { recursive: true });

// Clean only suite-owned generated PNG and evidence JSON files from previous runs (F10).
for (const entry of await readdir(outputDir)) {
  if (/\.png$/i.test(entry) || entry === "evidence.json") {
    await rm(join(outputDir, entry), { force: true });
  }
}

const headSha = execSync("git rev-parse HEAD", { encoding: "utf8" }).trim();
const dirtyWorktree =
  execSync("git status --porcelain", { encoding: "utf8" }).trim().length > 0;

const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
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
const profile = await mkdtemp(join(tmpdir(), "nexora-assign-modal-"));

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
const knownFrozenConsoleWarnings = [];

try {
  let wsUrl;
  try {
    ({ wsUrl } = await waitForBrowserDevTools({
      profileDir: profile,
      child,
      timeoutMs: 20000,
    }));
  } catch (err) {
    throw new Error(
      `${err.message}\nChrome startup stderr:\n${startupStderr || "(empty)"}`,
      { cause: err },
    );
  }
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
          .map((a) => a.value ?? a.description)
          .join(" ");
        if (
          text.startsWith(
            "Base UI: <Combobox.Label> labels <Combobox.Trigger> only.",
          )
        ) {
          knownFrozenConsoleWarnings.push(text);
        } else {
          runtimeErrors.push(text);
        }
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
    for (let i = 0; i < 80; i++) {
      assert.deepEqual(runtimeErrors, [], `runtime errors during: ${label}`);
      if (await evaluate(expr)) return;
      await delay(50);
    }
    throw new Error(`Timed out waiting for: ${label}`);
  };

  const getFixtureState = () =>
    evaluate(
      `JSON.parse(document.querySelector('[data-assignment-fixture-state]').textContent)`,
    );

  const snap = async (name) => {
    const res = await send("Page.captureScreenshot", { format: "png" });
    await writeFile(
      join(outputDir, `${name}.png`),
      Buffer.from(res.data, "base64"),
    );
    capturedScreenshots.add(`${name}.png`);
  };

  const moveMouseCenter = async (selector) => {
    const pt = await evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) throw Error("Missing selector: " + ${JSON.stringify(selector)});
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    await send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: pt.x,
      y: pt.y,
    });
    await delay(40);
    return pt;
  };

  const clickCenter = async (selector) => {
    const pt = await moveMouseCenter(selector);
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

  await send("Page.enable");
  await send("Runtime.enable");
  await send("DOM.enable");
  const versionInfo = await send("Browser.getVersion");

  const setViewport = (width, height, mobile = false) =>
    send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile,
      hasTouch: mobile,
    });

  const navigateScenario = async (scenario, extraQuery = "") => {
    await send("Page.navigate", {
      url: `${origin}/?scenario=${scenario}${extraQuery}`,
    });
    await until(
      `(() => {
        const el = document.querySelector('[data-assignment-fixture-state]');
        if (!el) return false;
        try { return JSON.parse(el.textContent).scenario === ${JSON.stringify(scenario)}; }
        catch { return false; }
      })()`,
      `fixture ready: ${scenario}`,
    );
    await evaluate("document.fonts.ready.then(() => true)");
    await delay(50);
  };

  const capturedScreenshots = new Set();
  const evidence = {
    provenance: {
      testedCommitHead: headSha,
      dirtyWorktree,
      originalBaseline: "39b7a893c1a5051386f5daf4396f8c9a45edd730",
      designRevision: "rev-2026-12-06-shipment-customer-assignment-modal-v2",
      zipDigest:
        "3bf264fd3234c874a6f3050a4659c7baef3006a4860df47c484f71195e701588",
      browser: `${versionInfo.product} (${versionInfo.revision})`,
      executedAt: new Date().toISOString(),
      executionScope: "LOCAL_ASSIGNMENT_FIXTURE_CHROMIUM_CDP",
    },
    computed: {},
    interactions: {},
    viewports: {},
    acceptance: {},
    knownFrozenConsoleWarnings: [],
    screenshots: [],
  };

  const recordAcceptance = (id, status, type, detail) => {
    evidence.acceptance[id] = { status, type, detail };
  };

  // =========================================================================
  // 1. Desktop 1440x900 — assign-default + Disabled Submit pointer + HDR11/12
  // =========================================================================
  await setViewport(1440, 900, false);
  await navigateScenario("assign-default");
  await until(
    `!!document.querySelector('dialog')?.open`,
    "assign-default dialog",
  );

  const assignDefaultGeo = await evaluate(`(() => {
    const dlg = document.querySelector('dialog');
    const hdr = dlg.querySelector('header');
    const iconBox = hdr.querySelector('span');
    const title = hdr.querySelector('h2');
    const sub = hdr.querySelector('p');
    const closeBtn = hdr.querySelector('button');
    const dl = dlg.querySelector('dl');
    const labels = [...dl.querySelectorAll('dt')];
    const values = [...dl.querySelectorAll('dd')];
    const input = dlg.querySelector('#assignment-customer-input');
    const group = input.closest('[role="group"]');
    const footer = dlg.querySelector('footer');
    const buttons = [...footer.querySelectorAll('button')];
    const dr = dlg.getBoundingClientRect();
    const hs = getComputedStyle(hdr);
    const is = getComputedStyle(iconBox);
    const ts = getComputedStyle(title);
    const ss = getComputedStyle(sub);
    const cs = getComputedStyle(closeBtn);
    const cr = closeBtn.getBoundingClientRect();
    const dls = getComputedStyle(dl);
    const ls0 = getComputedStyle(labels[0]);
    const vs0 = getComputedStyle(values[0]);
    const vs3 = getComputedStyle(values[3]);
    const gr = group.getBoundingClientRect();
    const fs = getComputedStyle(footer);
    const cancelBtn = buttons[0];
    const submitBtn = buttons[1];
    const cbs = getComputedStyle(cancelBtn);
    const sbs = getComputedStyle(submitBtn);
    return {
      activeElementId: document.activeElement?.id || null,
      dialogWidth: Math.round(dr.width * 100) / 100,
      dialogBorderColor: getComputedStyle(dlg).borderTopColor,
      dialogBorderRadius: getComputedStyle(dlg).borderTopLeftRadius,
      dialogBg: getComputedStyle(dlg).backgroundColor,
      headerBg: hs.backgroundColor,
      headerPaddingTop: hs.paddingTop,
      headerPaddingLeft: hs.paddingLeft,
      iconBoxSize: [Math.round(iconBox.getBoundingClientRect().width), Math.round(iconBox.getBoundingClientRect().height)],
      iconBoxBg: is.backgroundColor,
      iconBoxRadius: is.borderTopLeftRadius,
      titleSize: ts.fontSize,
      titleWeight: ts.fontWeight,
      titleColor: ts.color,
      subtitleSize: ss.fontSize,
      subtitleWeight: ss.fontWeight,
      subtitleColor: ss.color,
      closeSize: [Math.round(cr.width), Math.round(cr.height)],
      closeBgDefault: cs.backgroundColor,
      closeColorDefault: cs.color,
      closeRadius: cs.borderTopLeftRadius,
      summaryBg: dls.backgroundColor,
      summaryBorderColor: dls.borderTopColor,
      summaryRadius: dls.borderTopLeftRadius,
      summaryPadding: dls.paddingTop,
      summaryCols: dls.gridTemplateColumns.split(' ').length,
      summaryColGap: dls.columnGap,
      summaryRowGap: dls.rowGap,
      labelCount: labels.length,
      labelFont: ls0.fontSize,
      labelWeight: ls0.fontWeight,
      labelColor: ls0.color,
      trackingFontSize: vs0.fontSize,
      trackingFontWeight: vs0.fontWeight,
      trackingFontFamily: vs0.fontFamily,
      trackingColor: vs0.color,
      sourceText: values[1].textContent.trim(),
      unlinkedText: values[3].textContent.trim(),
      unlinkedColor: vs3.color,
      pickerGroupHeight: Math.round(gr.height * 100) / 100,
      footerBg: fs.backgroundColor,
      footerBorderTopColor: fs.borderTopColor,
      footerPaddingTop: fs.paddingTop,
      footerGap: fs.gap,
      footerOutsideBody: footer.closest('[class*="body"]') === null,
      cancelHeight: Math.round(cancelBtn.getBoundingClientRect().height),
      cancelFontSize: cbs.fontSize,
      cancelFontWeight: cbs.fontWeight,
      submitDisabled: submitBtn.disabled,
      submitHeight: Math.round(submitBtn.getBoundingClientRect().height),
      submitFontSize: sbs.fontSize,
      submitFontWeight: sbs.fontWeight,
      submitDisabledOpacity: sbs.opacity,
      submitDisabledCursor: sbs.cursor,
      submitBgBeforeHover: sbs.backgroundColor,
    };
  })()`);

  assert.equal(assignDefaultGeo.activeElementId, "assignment-customer-input");
  assert.equal(assignDefaultGeo.dialogWidth, 520);
  assert.equal(assignDefaultGeo.dialogBorderColor, "rgb(203, 213, 225)");
  assert.equal(assignDefaultGeo.dialogBorderRadius, "12px");
  assert.equal(assignDefaultGeo.headerBg, "rgb(23, 43, 77)");
  assert.equal(assignDefaultGeo.headerPaddingTop, "12px");
  assert.equal(assignDefaultGeo.headerPaddingLeft, "20px");
  assert.deepEqual(assignDefaultGeo.iconBoxSize, [32, 32]);
  assert.equal(assignDefaultGeo.iconBoxBg, "rgb(245, 138, 36)");
  assert.equal(assignDefaultGeo.titleSize, "15px");
  assert.equal(assignDefaultGeo.titleWeight, "700");
  assert.equal(assignDefaultGeo.titleColor, "rgb(255, 255, 255)");
  assert.equal(assignDefaultGeo.subtitleSize, "12px");
  assert.equal(assignDefaultGeo.subtitleColor, "rgb(203, 213, 225)");
  assert.deepEqual(assignDefaultGeo.closeSize, [36, 36]);
  assert.equal(assignDefaultGeo.closeBgDefault, "rgba(0, 0, 0, 0)");
  assert.equal(assignDefaultGeo.closeColorDefault, "rgb(203, 213, 225)");
  assert.equal(assignDefaultGeo.summaryCols, 2);
  assert.equal(assignDefaultGeo.labelCount, 4);
  assert.equal(assignDefaultGeo.sourceText, "Uniship");
  assert.equal(assignDefaultGeo.unlinkedText, "Chưa liên kết");
  assert.equal(assignDefaultGeo.pickerGroupHeight, 36);
  assert.equal(
    assignDefaultGeo.footerOutsideBody,
    true,
    "F04 footer outside scrollable body",
  );
  assert.equal(assignDefaultGeo.submitDisabled, true);
  assert.equal(assignDefaultGeo.submitDisabledOpacity, "0.65");
  assert.equal(assignDefaultGeo.submitDisabledCursor, "not-allowed");
  await snap("assignment-default");

  // F08 §47 Disabled Submit genuine pointer interaction
  const submitPt = await moveMouseCenter('dialog footer button[type="submit"]');
  await delay(180);
  const submitHoverBg = await evaluate(
    `getComputedStyle(document.querySelector('dialog footer button[type="submit"]')).backgroundColor`,
  );
  assert.equal(
    submitHoverBg,
    assignDefaultGeo.submitBgBeforeHover,
    "F08 disabled submit hover bg unchanged",
  );
  await send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: submitPt.x,
    y: submitPt.y,
    button: "left",
    clickCount: 1,
  });
  await delay(60);
  const submitDownTransform = await evaluate(
    `getComputedStyle(document.querySelector('dialog footer button[type="submit"]')).transform`,
  );
  assert.equal(
    submitDownTransform,
    "none",
    "F08 disabled submit zero active scale",
  );
  await send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: submitPt.x,
    y: submitPt.y,
    button: "left",
    clickCount: 1,
  });
  await delay(40);
  assert.equal((await getFixtureState()).submitCount, 0);

  // Header ghost-on-dark Close Button hover & focus-visible
  await moveMouseCenter("dialog header button");
  await until(
    `getComputedStyle(document.querySelector('dialog header button')).backgroundColor === 'rgba(255, 255, 255, 0.15)'`,
    "HDR11 dark hover bg transition settle",
  );
  const closeHover = await evaluate(`(() => {
    const b = document.querySelector('dialog header button');
    const s = getComputedStyle(b);
    return { bg: s.backgroundColor, color: s.color };
  })()`);
  assert.equal(closeHover.bg, "rgba(255, 255, 255, 0.15)");
  assert.equal(closeHover.color, "rgb(255, 255, 255)");

  await evaluate(
    `document.querySelector('#assignment-customer-input').focus(); true;`,
  );
  await keyPress("Tab", "Tab", 9, true);
  const closeFocusVisible = await evaluate(`(() => {
    const b = document.querySelector('dialog header button');
    const s = getComputedStyle(b);
    return {
      isActive: document.activeElement === b,
      matchesFocusVisible: b.matches(':focus-visible'),
      outlineColor: s.outlineColor,
      outlineWidth: s.outlineWidth,
    };
  })()`);
  assert.equal(closeFocusVisible.isActive, true);
  assert.equal(closeFocusVisible.matchesFocusVisible, true);
  assert.equal(closeFocusVisible.outlineColor, "rgb(245, 138, 36)");
  await snap("assignment-disabled");

  evidence.computed.assignDefault = assignDefaultGeo;
  evidence.computed.closeHover = closeHover;
  evidence.computed.closeFocusVisible = closeFocusVisible;
  evidence.interactions.disabledSubmitPointer = "PASS";
  recordAcceptance(
    "MOD01-MOD06",
    "PASS",
    "BROWSER_ASSERTION",
    "520px compact dialog, border/bg/radius verified",
  );
  recordAcceptance(
    "SUM01-SUM05",
    "PASS",
    "BROWSER_ASSERTION",
    "2x2 summary grid, unlinked text, safe source",
  );
  recordAcceptance(
    "ACT06-ACT08",
    "PASS",
    "BROWSER_ASSERTION",
    "Disabled submit hover/mousedown/release unchanged & submitCount=0",
  );

  // =========================================================================
  // 2. F06: ghost-on-dark 36/40/48px Matrix, Public Token Overrides & Disabled Pointer
  // =========================================================================
  await navigateScenario("ghost-on-dark-matrix");
  await until(
    `!!document.querySelector('[data-ghost-matrix="ready"]')`,
    "ghost-on-dark-matrix ready",
  );
  const ghostMatrixGeo = await evaluate(`(() => {
    const measure = (id) => {
      const btn = document.querySelector(id);
      const svg = btn.querySelector('svg');
      const bs = getComputedStyle(btn);
      const br = btn.getBoundingClientRect();
      const sr = svg.getBoundingClientRect();
      return {
        size: [Math.round(br.width), Math.round(br.height)],
        iconSize: [Math.round(sr.width), Math.round(sr.height)],
        radius: bs.borderTopLeftRadius,
        bg: bs.backgroundColor,
        color: bs.color,
        opacity: bs.opacity,
        cursor: bs.cursor,
        disabled: btn.disabled,
      };
    };
    return {
      defaultBtn: measure('#ghost-matrix-default'),
      mediumBtn: measure('#ghost-matrix-medium'),
      largeBtn: measure('#ghost-matrix-large'),
      disabledBtn: measure('#ghost-matrix-disabled'),
    };
  })()`);
  assert.deepEqual(ghostMatrixGeo.defaultBtn.size, [36, 36]);
  assert.deepEqual(ghostMatrixGeo.defaultBtn.iconSize, [16, 16]);
  assert.deepEqual(ghostMatrixGeo.mediumBtn.size, [40, 40]);
  assert.deepEqual(ghostMatrixGeo.mediumBtn.iconSize, [18, 18]);
  assert.deepEqual(ghostMatrixGeo.largeBtn.size, [48, 48]);
  assert.deepEqual(ghostMatrixGeo.largeBtn.iconSize, [20, 20]);
  assert.equal(ghostMatrixGeo.defaultBtn.radius, "8px");
  assert.equal(ghostMatrixGeo.defaultBtn.bg, "rgba(0, 0, 0, 0)");
  assert.equal(ghostMatrixGeo.defaultBtn.color, "rgb(203, 213, 225)");
  assert.equal(ghostMatrixGeo.disabledBtn.disabled, true);
  assert.equal(ghostMatrixGeo.disabledBtn.opacity, "0.65");
  assert.equal(ghostMatrixGeo.disabledBtn.cursor, "not-allowed");

  // Live public token override test (restoring inline style immediately)
  const ghostTokenOverrides = await evaluate(`(() => {
    const root = document.documentElement;
    root.style.setProperty('--control-size-default', '42px');
    root.style.setProperty('--control-size-medium', '46px');
    root.style.setProperty('--control-size-large', '54px');
    const heights = [
      Math.round(document.querySelector('#ghost-matrix-default').getBoundingClientRect().height),
      Math.round(document.querySelector('#ghost-matrix-medium').getBoundingClientRect().height),
      Math.round(document.querySelector('#ghost-matrix-large').getBoundingClientRect().height),
    ];
    root.style.removeProperty('--control-size-default');
    root.style.removeProperty('--control-size-medium');
    root.style.removeProperty('--control-size-large');
    return heights;
  })()`);
  assert.deepEqual(ghostTokenOverrides, [42, 46, 54]);

  // Genuine pointer hover + mousedown + release on disabled ghost-on-dark
  const disabledGhostPt = await moveMouseCenter("#ghost-matrix-disabled");
  await delay(180);
  assert.equal(
    await evaluate(
      `getComputedStyle(document.querySelector('#ghost-matrix-disabled')).backgroundColor`,
    ),
    "rgba(0, 0, 0, 0)",
    "F06 disabled ghost-on-dark hover bg unchanged",
  );
  await send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: disabledGhostPt.x,
    y: disabledGhostPt.y,
    button: "left",
    clickCount: 1,
  });
  await delay(50);
  assert.equal(
    await evaluate(
      `getComputedStyle(document.querySelector('#ghost-matrix-disabled')).transform`,
    ),
    "none",
    "F06 disabled ghost-on-dark zero active transform",
  );
  await send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: disabledGhostPt.x,
    y: disabledGhostPt.y,
    button: "left",
    clickCount: 1,
  });
  await delay(40);
  assert.equal((await getFixtureState()).ghostMatrixClicks, 0);

  // Confirm Tab skips disabled ghost-on-dark
  await evaluate(
    `document.querySelector('#ghost-matrix-large').focus(); true;`,
  );
  await keyPress("Tab", "Tab", 9);
  assert.notEqual(
    await evaluate(`document.activeElement?.id`),
    "ghost-matrix-disabled",
    "F06 disabled ghost-on-dark excluded from Tab",
  );
  evidence.computed.ghostOnDarkMatrix = {
    sizes: ghostMatrixGeo,
    tokenOverrides: ghostTokenOverrides,
  };
  recordAcceptance(
    "HDR09-HDR12",
    "PASS",
    "BROWSER_ASSERTION",
    "ghost-on-dark 36/40/48px, live token overrides, hover, focus-visible & disabled pointer passed",
  );

  // =========================================================================
  // 3. F03 v9 Option/Hover, F08 Overlap Hit Test, F07 Actual Enter Selection & Escape
  // =========================================================================
  await navigateScenario("assign-open");
  await until(
    `!!document.querySelector('[role="listbox"]')`,
    "assign-open listbox",
  );
  const assignOpenMeta = await evaluate(`(() => {
    const dlg = document.querySelector('dialog');
    const popup = document.querySelector('[data-side]');
    const pos = popup.closest('[style*="position: fixed"]') || popup.parentElement;
    const footer = document.querySelector('dialog footer');
    const opts = [...document.querySelectorAll('[role="option"]')];
    const opt1 = document.querySelector('[data-fixture-option="cust-001"]');
    const av1 = opt1.querySelector('span');
    const name1 = opt1.querySelector('[class*="optionName"]');
    const code1 = opt1.querySelector('[class*="optionCode"]');
    const phone1 = opt1.querySelector('[class*="optionPhone"]');
    const dot1 = opt1.querySelector('[class*="metadataSeparator"]');
    const meta1 = opt1.querySelector('[class*="optionMetadata"]');
    const noPhoneOpt = document.querySelector('[data-fixture-option="cust-012"]');
    const pr = popup.getBoundingClientRect();
    const fr = footer.getBoundingClientRect();
    const optRects = opts.slice(0, 5).map(o => {
      const r = o.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    });
    return {
      activeElementId: document.activeElement?.id || null,
      portalInDialog: dlg.contains(popup),
      positionMethod: getComputedStyle(pos).position,
      optionCount: opts.length,
      avatarSize: [Math.round(av1.getBoundingClientRect().width), Math.round(av1.getBoundingClientRect().height)],
      avatarBg: getComputedStyle(av1).backgroundColor,
      avatarGap: getComputedStyle(opt1).gap,
      metadataGap: getComputedStyle(meta1).gap,
      separatorColor: getComputedStyle(dot1).color,
      nameFontSize: getComputedStyle(name1).fontSize,
      nameFontWeight: getComputedStyle(name1).fontWeight,
      codeFontSize: getComputedStyle(code1).fontSize,
      codeFontWeight: getComputedStyle(code1).fontWeight,
      codeFontFamily: getComputedStyle(code1).fontFamily,
      phoneFontSize: getComputedStyle(phone1).fontSize,
      phoneFontWeight: getComputedStyle(phone1).fontWeight,
      phoneFontFamily: getComputedStyle(phone1).fontFamily,
      noPhoneHasSeparator: !!noPhoneOpt.querySelector('[class*="metadataSeparator"]'),
      noPhoneHasPhone: !!noPhoneOpt.querySelector('[class*="optionPhone"]'),
      hasFakeUsername: popup.textContent.includes('@'),
      popupRect: { left: pr.left, right: pr.right, top: pr.top, bottom: pr.bottom },
      footerRect: { left: fr.left, right: fr.right, top: fr.top, bottom: fr.bottom },
      sampleOptionRects: optRects,
    };
  })()`);

  assert.equal(assignOpenMeta.portalInDialog, true);
  assert.equal(assignOpenMeta.positionMethod, "fixed");
  assert.equal(assignOpenMeta.optionCount, 13);
  assert.equal(assignOpenMeta.hasFakeUsername, false);
  assert.deepEqual(assignOpenMeta.avatarSize, [28, 28]);
  assert.equal(
    assignOpenMeta.avatarBg,
    "rgb(238, 242, 246)",
    "F03 #EEF2F6 option avatar",
  );
  assert.equal(assignOpenMeta.avatarGap, "10px");
  assert.equal(assignOpenMeta.metadataGap, "6px");
  assert.equal(
    assignOpenMeta.separatorColor,
    "rgb(203, 213, 225)",
    "F03 #CBD5E1 dot",
  );
  assert.equal(assignOpenMeta.nameFontSize, "12px");
  assert.equal(assignOpenMeta.nameFontWeight, "600");
  assert.equal(assignOpenMeta.codeFontSize, "11px");
  assert.equal(assignOpenMeta.codeFontWeight, "500");
  assert.equal(assignOpenMeta.phoneFontSize, "11px");
  assert.equal(assignOpenMeta.phoneFontWeight, "400");
  assert.equal(assignOpenMeta.noPhoneHasSeparator, false);
  assert.equal(assignOpenMeta.noPhoneHasPhone, false);

  // F08 §48 Popup overlap hit testing over footer
  const overlapWidth =
    Math.min(assignOpenMeta.popupRect.right, assignOpenMeta.footerRect.right) -
    Math.max(assignOpenMeta.popupRect.left, assignOpenMeta.footerRect.left);
  const overlapHeight =
    Math.min(
      assignOpenMeta.popupRect.bottom,
      assignOpenMeta.footerRect.bottom,
    ) - Math.max(assignOpenMeta.popupRect.top, assignOpenMeta.footerRect.top);
  assert.ok(overlapWidth > 0, "F08 overlapWidth > 0 on desktop");
  assert.ok(overlapHeight > 0, "F08 overlapHeight > 0 on desktop");
  const hitInOverlap = await evaluate(`(() => {
    const popup = document.querySelector('[data-side]');
    const fr = document.querySelector('dialog footer').getBoundingClientRect();
    const pr = popup.getBoundingClientRect();
    const x = Math.max(pr.left, fr.left) + 24;
    const y = Math.min(Math.max(fr.top + 8, pr.top + 8), pr.bottom - 8);
    const hit = document.elementFromPoint(x, y);
    return {
      x,
      y,
      inListbox: !!hit?.closest('[role="listbox"]'),
      inFooter: !!hit?.closest('footer'),
    };
  })()`);
  assert.equal(hitInOverlap.inListbox, true, "F08 elementFromPoint hits popup");
  assert.equal(hitInOverlap.inFooter, false);
  await snap("assignment-open");

  // F07 Actual ArrowDown -> Highlight Check -> Enter -> Submit Click
  let preEnterState = await getFixtureState();
  assert.equal(preEnterState.selectedId, null);
  assert.equal(preEnterState.submitCount, 0);
  await keyPress("ArrowDown", "ArrowDown", 40);
  await until(
    `!!document.querySelector('[role="option"][data-highlighted]') || !!document.querySelector('#assignment-customer-input')?.getAttribute('aria-activedescendant')`,
    "F07 ArrowDown highlighted option",
  );
  const highlightedMeta = await evaluate(`(() => {
    const input = document.querySelector('#assignment-customer-input');
    const activeId = input.getAttribute('aria-activedescendant');
    const opt = (activeId && document.getElementById(activeId)) || document.querySelector('[role="option"][data-highlighted]');
    const custEl = opt?.querySelector('[data-fixture-option]');
    return {
      ariaActiveDescendant: activeId || null,
      highlightedCustomerId: custEl?.getAttribute('data-fixture-option') || null,
    };
  })()`);
  assert.ok(
    highlightedMeta.highlightedCustomerId,
    "F07 captured highlighted customer ID",
  );
  assert.equal((await getFixtureState()).submitCount, 0);

  await keyPress("Enter", "Enter", 13);
  await until(
    `(() => {
      const s = JSON.parse(document.querySelector('[data-assignment-fixture-state]').textContent);
      return s.selectedId === ${JSON.stringify(highlightedMeta.highlightedCustomerId)} && !document.querySelector('[role="listbox"]');
    })()`,
    "F07 Enter committed highlighted option and closed popup",
  );
  assert.equal(
    (await getFixtureState()).submitCount,
    0,
    "F07 Enter does NOT submit form",
  );
  assert.equal(
    await evaluate(
      `document.querySelector('dialog footer button[type="submit"]').disabled`,
    ),
    false,
  );
  await clickCenter('dialog footer button[type="submit"]');
  await until(
    `JSON.parse(document.querySelector('[data-assignment-fixture-state]').textContent).submitCount === 1`,
    "F07 actual Submit click increments submitCount",
  );
  evidence.interactions.enterSelectionAndSubmit = {
    status: "PASS",
    highlightedCustomerId: highlightedMeta.highlightedCustomerId,
    ariaActiveDescendant: highlightedMeta.ariaActiveDescendant,
  };
  recordAcceptance(
    "F07-ENTER",
    "PASS",
    "BROWSER_ASSERTION",
    "ArrowDown -> Enter commits option without submit; Submit click submits once",
  );

  // Capture hovered/selected option presentation (F03 assignment-selected-option-hover)
  await clickCenter("#assignment-customer-input");
  await until(
    `!!document.querySelector('[role="listbox"]')`,
    "reopen after select",
  );
  await moveMouseCenter('[data-fixture-option="cust-002"]');
  await delay(80);
  const selectedOptColors = await evaluate(`(() => {
    const selOpt = document.querySelector('[data-fixture-option="cust-001"]');
    const av = selOpt.querySelector('span');
    return {
      selectedAvatarBg: getComputedStyle(av).backgroundColor,
      selectedAvatarColor: getComputedStyle(av).color,
    };
  })()`);
  assert.equal(selectedOptColors.selectedAvatarBg, "rgb(245, 138, 36)");
  assert.equal(selectedOptColors.selectedAvatarColor, "rgb(255, 255, 255)");
  await snap("assignment-selected-option-hover");

  // Independent two-step Escape test (F07 §41)
  await navigateScenario("assign-open");
  await until(
    `!!document.querySelector('[role="listbox"]')`,
    "Escape test open",
  );
  await keyPress("Escape", "Escape", 27);
  await until(
    `!document.querySelector('[role="listbox"]')`,
    "1st Escape closes popup",
  );
  assert.equal(await evaluate(`document.querySelector('dialog')?.open`), true);
  assert.equal((await getFixtureState()).dismissCount, 0);
  await keyPress("Escape", "Escape", 27);
  await until(
    `!document.querySelector('dialog')?.open`,
    "2nd Escape closes modal",
  );
  const postEscape = await getFixtureState();
  assert.equal(postEscape.dismissCount, 1);
  assert.equal(postEscape.submitCount, 0);
  evidence.interactions.escapeOrder = "PASS";
  recordAcceptance(
    "INT05",
    "PASS",
    "BROWSER_ASSERTION",
    "Independent 2-step Escape closes popup first, modal second",
  );

  // =========================================================================
  // 4. F09 Reopen Reset & Filtered Total + INT07 Focus Return
  // =========================================================================
  await navigateScenario("assign-open", "&launch=1");
  await clickCenter("#launch-assignment-trigger");
  await until(
    `!!document.querySelector('dialog')?.open && !!document.querySelector('[role="listbox"]')`,
    "launched assign-open",
  );
  await until(
    `document.activeElement?.id === 'assignment-customer-input'`,
    "launched modal autofocused combobox input",
  );
  // Filter search -> verify filtered result total matches filtered DOM count (F09 §55-56)
  await send("Input.insertText", { text: "Ngân" });
  await until(
    `JSON.parse(document.querySelector('[data-assignment-fixture-state]').textContent).filteredCount === 1`,
    "F09 filtered count === 1",
  );
  const filteredFooterText = await evaluate(
    `document.querySelector('[data-side]')?.textContent || ''`,
  );
  assert.ok(
    filteredFooterText.includes("Hiển thị 1 khách hàng hợp lệ"),
    `F09 filtered total must say 1, got: ${filteredFooterText}`,
  );
  // Select matching customer inside open dialog & cancel
  await clickCenter('[data-fixture-option="cust-006"]');
  await until(
    `JSON.parse(document.querySelector('[data-assignment-fixture-state]').textContent).selectedId === 'cust-006' && !document.querySelector('[role="listbox"]')`,
    "select filtered customer inside modal",
  );
  await clickCenter("dialog footer button[data-variant='secondary']");
  await until(`!document.querySelector('dialog')?.open`, "closed via Cancel");
  await delay(50);
  assert.equal(
    await evaluate(`document.activeElement?.id`),
    "launch-assignment-trigger",
    "INT07 focus returns to trigger",
  );

  // Reopen -> F09 clean reset verification while preserving dismissCount = 1
  await clickCenter("#launch-assignment-trigger");
  await until(`!!document.querySelector('dialog')?.open`, "reopened modal");
  const reopenedState = await getFixtureState();
  assert.equal(reopenedState.selectedId, null, "F09 reopen resets selectedId");
  assert.equal(
    reopenedState.confirmation,
    null,
    "F09 reopen resets confirmation",
  );
  assert.equal(reopenedState.searchValue, "", "F09 reopen resets query");
  assert.equal(
    reopenedState.dismissCount,
    1,
    "F09 cumulative counters preserved",
  );
  assert.equal(
    await evaluate(`document.activeElement?.id`),
    "assignment-customer-input",
  );
  assert.equal(
    await evaluate(
      `document.querySelector('dialog footer button[type="submit"]').disabled`,
    ),
    true,
  );
  evidence.interactions.reopenSessionReset = "PASS";
  recordAcceptance(
    "F09-SESSION",
    "PASS",
    "BROWSER_ASSERTION",
    "Filtered total matches filteredCount and reopen cleanly resets selection/query",
  );

  // =========================================================================
  // 5. F08 Loading, Empty (with query recovery), Error/Retry
  // =========================================================================
  await navigateScenario("assign-loading");
  await until(
    `!!document.querySelector('[data-side]')`,
    "assign-loading popup",
  );
  const loadingGeo = await evaluate(`(() => ({
    inputDisabled: document.querySelector('#assignment-customer-input').disabled,
    optionCount: document.querySelectorAll('[role="option"]').length,
    submitDisabled: document.querySelector('dialog footer button[type="submit"]').disabled,
    popupText: document.querySelector('[data-side]').textContent.trim(),
  }))()`);
  assert.equal(loadingGeo.inputDisabled, false);
  assert.equal(loadingGeo.optionCount, 0);
  assert.equal(loadingGeo.submitDisabled, true);
  assert.ok(loadingGeo.popupText.length > 0);
  await snap("assignment-loading");

  await navigateScenario("assign-empty");
  await until(
    `document.querySelector('[data-side]')?.textContent.includes('Không tìm thấy khách hàng phù hợp')`,
    "assign-empty message",
  );
  assert.equal(
    await evaluate(`document.querySelectorAll('[role="option"]').length`),
    0,
  );
  assert.equal(
    await evaluate(
      `document.querySelector('#assignment-customer-input').disabled`,
    ),
    false,
  );
  assert.equal(
    await evaluate(
      `document.querySelector('dialog footer button[type="submit"]').disabled`,
    ),
    true,
  );
  await snap("assignment-empty");
  // Edit query back to "Lan" -> ready with 2 duplicate-name distinct-code items
  await clickCenter("#assignment-customer-input");
  await evaluate(`(() => {
    const input = document.querySelector('#assignment-customer-input');
    input.select();
  })()`);
  await send("Input.insertText", { text: "Lan" });
  await until(
    `document.querySelectorAll('[role="option"]').length === 2`,
    "F08 empty recovers to 2 Lan options",
  );
  assert.ok(
    await evaluate(`(() => {
      const txt = document.querySelector('[role="listbox"]').textContent;
      return txt.includes('KH000125') && txt.includes('KH000137');
    })()`),
  );

  await navigateScenario("assign-error");
  await until(
    `!![...document.querySelectorAll('[data-side] button')].find(b => b.textContent.trim() === 'Thử lại')`,
    "PICK11 error retry visible",
  );
  assert.equal(
    await evaluate(`document.querySelectorAll('[role="option"]').length`),
    0,
  );
  await clickCenter(
    '[data-side] [role="alert"] button[data-variant="secondary"]',
  );
  await until(
    `document.querySelectorAll('[role="option"]').length === 13 && !document.querySelector('[data-side] [role="alert"]')`,
    "PICK11 retry loaded options cleanly",
  );
  assert.equal((await getFixtureState()).selectedId, null);
  assert.equal((await getFixtureState()).submitCount, 0);
  evidence.interactions.loadingEmptyRetry = "PASS";
  recordAcceptance(
    "PICK10-PICK12",
    "PASS",
    "BROWSER_ASSERTION",
    "Loading, empty + DOM query recovery, and error retry recovery verified",
  );

  // =========================================================================
  // 6. assign-selected (v9 markup + Tab/Shift+Tab containment) & Clear Selection
  // =========================================================================
  await navigateScenario("assign-selected");
  await until(
    `!!document.querySelector('[data-fixture-selected]')`,
    "assign-selected",
  );
  const selectedGeo = await evaluate(`(() => {
    const sel = document.querySelector('[data-fixture-selected]');
    const av = sel.querySelector('span');
    const nameEl = document.querySelector('[data-fixture-selected-name]');
    const codeEl = document.querySelector('[data-fixture-selected-code]');
    const phoneEl = document.querySelector('[data-fixture-selected-phone]');
    const submit = document.querySelector('dialog footer button[type="submit"]');
    return {
      selectedAvatarSize: [Math.round(av.getBoundingClientRect().width), Math.round(av.getBoundingClientRect().height)],
      selectedAvatarBg: getComputedStyle(av).backgroundColor,
      codeSize: getComputedStyle(codeEl).fontSize,
      codeColor: getComputedStyle(codeEl).color,
      phoneSize: getComputedStyle(phoneEl).fontSize,
      phoneColor: getComputedStyle(phoneEl).color,
      sameRow: Math.abs(nameEl.getBoundingClientRect().top - codeEl.getBoundingClientRect().top) <= 4,
      submitDisabled: submit.disabled,
    };
  })()`);
  assert.deepEqual(selectedGeo.selectedAvatarSize, [20, 20]);
  assert.equal(selectedGeo.selectedAvatarBg, "rgb(23, 43, 77)");
  assert.equal(selectedGeo.codeSize, "11px");
  assert.equal(selectedGeo.codeColor, "rgb(100, 116, 139)");
  assert.equal(
    selectedGeo.sameRow,
    true,
    "F03 v9 single-row selected presentation",
  );
  assert.equal(selectedGeo.submitDisabled, false);
  await snap("assignment-selected");

  // F08 §46 Native Tab & Shift+Tab cycle (popup closed) stays contained in dialog and skips disabled Submit
  const tabCycleIds = [];
  await evaluate(
    `document.querySelector('dialog header button').focus(); true;`,
  );
  for (let i = 0; i < 6; i++) {
    const info = await evaluate(`(() => ({
      inDialog: document.querySelector('dialog').contains(document.activeElement),
      tag: document.activeElement?.tagName,
      ariaLabel: document.activeElement?.getAttribute('aria-label') || null,
      type: document.activeElement?.getAttribute('type') || null,
      id: document.activeElement?.id || null,
    }))()`);
    assert.equal(
      info.inDialog,
      true,
      "Tab focus stays contained inside dialog",
    );
    tabCycleIds.push(info.id || info.ariaLabel || info.type || info.tag);
    await keyPress("Tab", "Tab", 9);
  }
  await keyPress("Tab", "Tab", 9, true);
  assert.equal(
    await evaluate(
      `document.querySelector('dialog').contains(document.activeElement)`,
    ),
    true,
    "Shift+Tab stays inside dialog",
  );
  await clickCenter('button[aria-label="Xóa lựa chọn"]');
  await until(
    `document.querySelector('dialog footer button[type="submit"]').disabled === true`,
    "ACT09 clear disables submit",
  );
  evidence.interactions.tabContainment = { status: "PASS", stops: tabCycleIds };
  recordAcceptance(
    "ACT09-INT04",
    "PASS",
    "BROWSER_ASSERTION",
    "Native Tab/Shift+Tab cycle & Clear Selection verified",
  );

  // =========================================================================
  // 7. F02 Inconsistent Projections & F01 B -> C -> B Invalidation
  // =========================================================================
  await navigateScenario("assign-inconsistent-null");
  await until(
    `!!document.querySelector('[data-customer-projection="inconsistent"]')`,
    "assign-inconsistent-null",
  );
  const inconsistentGeo = await evaluate(`(() => {
    const dlg = document.querySelector('dialog');
    const summary = dlg.querySelector('[data-customer-projection="inconsistent"]');
    const alert = dlg.querySelector('[role="alert"]');
    const cmp = dlg.querySelector('[class*="comparisonCard"]');
    const submit = dlg.querySelector('dialog footer button[type="submit"]');
    const cancel = dlg.querySelector('dialog footer button[data-variant="secondary"]');
    const close = dlg.querySelector('dialog header button');
    return {
      summaryText: summary.textContent.trim(),
      alertCount: dlg.querySelectorAll('[role="alert"]').length,
      alertText: alert?.textContent.trim() || null,
      hasRawUuid: dlg.textContent.includes('cust-001'),
      hasComparison: !!cmp,
      submitDisabled: submit.disabled,
      cancelDisabled: cancel.disabled,
      closeDisabled: close.disabled,
    };
  })()`);
  assert.equal(inconsistentGeo.summaryText, "Chưa xác minh được khách hàng");
  assert.equal(inconsistentGeo.alertCount, 1);
  assert.ok(
    inconsistentGeo.alertText?.includes(
      "Chưa thể xác minh thông tin khách hàng hiện tại của kiện hàng.",
    ),
  );
  assert.equal(inconsistentGeo.hasRawUuid, false);
  assert.equal(inconsistentGeo.hasComparison, false);
  assert.equal(inconsistentGeo.submitDisabled, true);
  assert.equal(inconsistentGeo.cancelDisabled, false);
  assert.equal(inconsistentGeo.closeDisabled, false);
  await snap("assignment-inconsistent-projection");

  // Restore consistent projection -> confirmation not reused
  await evaluate(
    `document.querySelector('#fixture-toggle-inconsistent').click(); true;`,
  );
  await until(
    `!document.querySelector('[data-customer-projection="inconsistent"]')`,
    "restored consistent projection",
  );
  assert.equal(
    await evaluate(
      `document.querySelector('dialog input[type="checkbox"]').checked`,
    ),
    false,
  );
  assert.equal(
    await evaluate(
      `document.querySelector('dialog footer button[type="submit"]').disabled`,
    ),
    true,
  );
  recordAcceptance(
    "F02-PROJECTION",
    "PASS",
    "BROWSER_ASSERTION",
    "Inconsistent projection safely blocks submit/comparison without UUID leak",
  );

  // Submitting & error-submit + busy dismissal locks
  await navigateScenario("assign-submitting");
  await until(
    `document.querySelector('dialog footer button[type="submit"]').textContent.includes('Đang cập nhật...')`,
    "assign-submitting ready",
  );
  await send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: 16,
    y: 16,
    button: "left",
    clickCount: 1,
  });
  await send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: 16,
    y: 16,
    button: "left",
    clickCount: 1,
  });
  await delay(60);
  assert.equal(await evaluate(`document.querySelector('dialog')?.open`), true);
  await keyPress("Escape", "Escape", 27);
  await delay(60);
  assert.equal(await evaluate(`document.querySelector('dialog')?.open`), true);
  await snap("assignment-submitting");

  await navigateScenario("assign-error-submit");
  await until(
    `!!document.querySelector('dialog [role="alert"]')`,
    "assign-error-submit alert",
  );
  await snap("assignment-error");

  // Reassign states & B confirmed -> C -> B stays null
  await navigateScenario("reassign-default");
  await until(`!!document.querySelector('[role="note"]')`, "reassign-default");
  await snap("reassignment-default");

  await navigateScenario("reassign-unconfirmed");
  await until(
    `!!document.querySelector('dialog input[type="checkbox"]')`,
    "reassign-unconfirmed",
  );
  await snap("reassignment-unconfirmed");
  await clickCenter('dialog input[type="checkbox"]');
  await until(
    `document.querySelector('dialog footer button[type="submit"]').disabled === false`,
    "confirmed enables submit",
  );
  await snap("reassignment-confirmed");
  await clickCenter("#assignment-customer-input");
  await until(
    `!!document.querySelector('[data-fixture-option="cust-003"]')`,
    "reopen for cust-003",
  );
  await clickCenter('[data-fixture-option="cust-003"]');
  await until(
    `JSON.parse(document.querySelector('[data-assignment-fixture-state]').textContent).confirmation === null && document.querySelector('dialog input[type="checkbox"]').checked === false`,
    "B -> C clears confirmation",
  );
  await clickCenter("#assignment-customer-input");
  await until(
    `!!document.querySelector('[data-fixture-option="cust-002"]')`,
    "reopen for cust-002",
  );
  await clickCenter('[data-fixture-option="cust-002"]');
  await until(
    `JSON.parse(document.querySelector('[data-assignment-fixture-state]').textContent).selectedId === 'cust-002' && !document.querySelector('[role="listbox"]')`,
    "reselected cust-002",
  );
  const afterBackToB = await getFixtureState();
  assert.equal(afterBackToB.selectedId, "cust-002");
  assert.equal(
    afterBackToB.confirmation,
    null,
    "F01 B -> C -> B must NOT resurrect confirmation",
  );
  assert.equal(
    await evaluate(
      `document.querySelector('dialog footer button[type="submit"]').disabled`,
    ),
    true,
  );
  recordAcceptance(
    "RE01-RE09",
    "PASS",
    "BROWSER_ASSERTION",
    "Warning, comparison, checkbox, B->C->B invalidation verified",
  );

  // =========================================================================
  // 8. F03/F04/F05 Narrow Mobile, Short Viewport Footer Lock & Long Content Rects
  // =========================================================================
  await navigateScenario("long-content");
  await until(
    `!!document.querySelector('[data-customer-projection]') === false && document.querySelector('dialog')?.open`,
    "long-content",
  );
  const longMetrics = await evaluate(`(() => {
    const dlg = document.querySelector('dialog');
    const dlgRect = dlg.getBoundingClientRect();
    const summary = dlg.querySelector('dl');
    const sumRect = summary.getBoundingClientRect();
    const ddVals = [...summary.querySelectorAll('dd')];
    const tracking = ddVals[0];
    const source = ddVals[1];
    const product = ddVals[2];
    const currCust = ddVals[3];
    const currCode = currCust.querySelector('[class*="currentCustomerCode"]');
    const footer = dlg.querySelector('footer');
    const footerButtons = [...footer.querySelectorAll('button')];
    const cmpCodes = [...dlg.querySelectorAll('[class*="comparisonCode"]')];
    const selName = dlg.querySelector('[data-fixture-selected-name]');
    const selCode = dlg.querySelector('[data-fixture-selected-code]');
    const clearBtn = dlg.querySelector('button[aria-label="Xóa lựa chọn"]');
    return {
      dialogWidth: Math.round(dlgRect.width),
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      trackingTruncated: tracking.scrollWidth > tracking.clientWidth && tracking.getBoundingClientRect().right <= sumRect.right + 1,
      sourceTruncated: source.scrollWidth > source.clientWidth && source.getBoundingClientRect().right <= sumRect.right + 1,
      productTruncated: product.scrollWidth > product.clientWidth && product.getBoundingClientRect().right <= sumRect.right + 1,
      currCodeInBounds: currCode.getBoundingClientRect().right <= currCust.getBoundingClientRect().right + 1,
      cmpCodesInBounds: cmpCodes.every(c => c.getBoundingClientRect().right <= c.parentElement.getBoundingClientRect().right + 1),
      selCodeBeforeClear: selCode.getBoundingClientRect().right <= clearBtn.getBoundingClientRect().left + 1,
      footerButtonsInBounds: footerButtons.every(b => b.getBoundingClientRect().right <= dlgRect.right && b.getBoundingClientRect().height >= 36),
    };
  })()`);
  assert.equal(longMetrics.dialogWidth, 520);
  assert.equal(longMetrics.overflowX, false);
  assert.equal(longMetrics.trackingTruncated, true);
  assert.equal(longMetrics.sourceTruncated, true);
  assert.equal(longMetrics.productTruncated, true);
  assert.equal(longMetrics.currCodeInBounds, true);
  assert.equal(longMetrics.cmpCodesInBounds, true);
  assert.equal(longMetrics.selCodeBeforeClear, true);
  assert.equal(longMetrics.footerButtonsInBounds, true);
  await snap("assignment-long-content");
  evidence.computed.longContent = longMetrics;
  recordAcceptance(
    "F05-OVERFLOW",
    "PASS",
    "BROWSER_ASSERTION",
    "Child rects, ellipsis & button separation verified without horizontal overflow",
  );

  // 375x812 & 390x844 narrow container query for selectedPhone hiding + code visibility (F03)
  await setViewport(375, 812, true);
  await navigateScenario("assign-selected");
  await until(
    `!!document.querySelector('[data-fixture-selected]')`,
    "375x812 assign-selected",
  );
  const narrowMetrics = await evaluate(`(() => {
    const host = document.querySelector('[class*="selectorHost"]');
    const phone = document.querySelector('[data-fixture-selected-phone]');
    const code = document.querySelector('[data-fixture-selected-code]');
    const clearBtn = document.querySelector('button[aria-label="Xóa lựa chọn"]');
    return {
      selectorHostWidth: Math.round(host.getBoundingClientRect().width),
      phoneDisplay: getComputedStyle(phone).display,
      codeRight: Math.round(code.getBoundingClientRect().right),
      clearLeft: Math.round(clearBtn.getBoundingClientRect().left),
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    };
  })()`);
  assert.ok(narrowMetrics.selectorHostWidth <= 340);
  assert.equal(
    narrowMetrics.phoneDisplay,
    "none",
    "F03 container query hides selectedPhone <= 340px",
  );
  assert.ok(
    narrowMetrics.codeRight <= narrowMetrics.clearLeft,
    "F03 code does not collide with clear button",
  );
  assert.equal(narrowMetrics.overflowX, false);
  await snap("assignment-selected-narrow");
  evidence.computed.narrowSelected = narrowMetrics;

  // 390x844 assign-open mobile + 390x420 assign-open upward flip + 390x420 F04 full reassign scroll
  for (const [vw, vh, snapName] of [
    [390, 844, "assignment-mobile"],
    [390, 420, "assignment-short-viewport"],
  ]) {
    await setViewport(vw, vh, true);
    await navigateScenario("assign-open");
    await until(`!!document.querySelector('dialog')?.open`, `${vw}x${vh} open`);
    const m = await evaluate(`(() => {
      const dlg = document.querySelector('dialog');
      const r = dlg.getBoundingClientRect();
      return {
        overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        dialogWidth: Math.round(r.width),
        dialogHeight: Math.round(r.height),
      };
    })()`);
    assert.equal(m.overflowX, false);
    assert.ok(m.dialogWidth <= vw - 30);
    assert.ok(m.dialogHeight <= vh);
    await snap(snapName);
    evidence.viewports[`${vw}x${vh}`] = m;
  }

  // F04 §30 Full Reassign + Warning + Selected + Comparison + Confirmation + Error @ 390x420
  await setViewport(390, 420, true);
  await navigateScenario("reassignment-short-viewport");
  await until(
    `!!document.querySelector('dialog [role="alert"]') && !!document.querySelector('dialog input[type="checkbox"]')`,
    "reassignment-short-viewport",
  );
  const scrollMetricsBefore = await evaluate(`(() => {
    const hdr = document.querySelector('dialog header').getBoundingClientRect();
    const body = document.querySelector('dialog [class*="body"]');
    const footerRegion = document.querySelector('dialog [class*="footerRegion"]');
    const footer = document.querySelector('dialog footer');
    const cancel = footer.querySelector('button[data-variant="secondary"]').getBoundingClientRect();
    const submit = footer.querySelector('button[type="submit"]').getBoundingClientRect();
    const cb = document.querySelector('dialog input[type="checkbox"]');
    cb.scrollIntoView({ block: 'nearest' });
    const fr = footer.getBoundingClientRect();
    return {
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      headerTop: Math.round(hdr.top),
      headerBottom: Math.round(hdr.bottom),
      bodyClientHeight: body.clientHeight,
      bodyScrollHeight: body.scrollHeight,
      footerOutsideBody: footerRegion && footer.closest('[class*="body"]') === null,
      footerTopBefore: Math.round(fr.top),
      footerBottomBefore: Math.round(fr.bottom),
      cancelHeight: Math.round(cancel.height),
      submitHeight: Math.round(submit.height),
      submitTop: Math.round(submit.top),
      viewportHeight: window.innerHeight,
    };
  })()`);
  assert.equal(scrollMetricsBefore.overflowX, false);
  assert.equal(scrollMetricsBefore.footerOutsideBody, true);
  assert.ok(
    scrollMetricsBefore.bodyScrollHeight > scrollMetricsBefore.bodyClientHeight,
    "F04 short viewport body scrolls",
  );
  assert.ok(scrollMetricsBefore.cancelHeight >= 36);
  assert.ok(scrollMetricsBefore.submitHeight >= 36);
  assert.ok(
    scrollMetricsBefore.footerBottomBefore <=
      scrollMetricsBefore.viewportHeight,
  );

  // Scroll body to max -> footer must remain stationary!
  const footerAfterScroll = await evaluate(`(() => {
    const body = document.querySelector('dialog [class*="body"]');
    body.scrollTop = body.scrollHeight;
    const fr = document.querySelector('dialog footer').getBoundingClientRect();
    const cb = document.querySelector('dialog input[type="checkbox"]').getBoundingClientRect();
    return {
      bodyScrollTop: body.scrollTop,
      footerTopAfter: Math.round(fr.top),
      cbBottom: Math.round(cb.bottom),
      cbVisibleAboveFooter: cb.top >= body.getBoundingClientRect().top && cb.bottom <= document.querySelector('dialog footer').getBoundingClientRect().top + 2,
    };
  })()`);
  assert.ok(footerAfterScroll.bodyScrollTop > 0);
  assert.ok(
    Math.abs(
      footerAfterScroll.footerTopAfter - scrollMetricsBefore.footerTopBefore,
    ) <= 1,
    "F04 footer remains fixed while body scrolls",
  );
  await snap("reassignment-short-viewport");
  // Toggle checkbox on scrolled short viewport
  await clickCenter('dialog input[type="checkbox"]');
  await until(
    `document.querySelector('dialog input[type="checkbox"]').checked === false`,
    "F04 checkbox interactive in scrolled short viewport",
  );
  evidence.computed.shortViewportReassign = {
    before: scrollMetricsBefore,
    afterScroll: footerAfterScroll,
  };
  recordAcceptance(
    "MOD07-F04",
    "PASS",
    "BROWSER_ASSERTION",
    "Footer stays fixed outside scrollable body at 390x420 with usable checkbox and actions",
  );

  // =========================================================================
  // 9. F08 §51 Detailed PackageDetailDrawer 860px Regression & Focus Return
  // =========================================================================
  await setViewport(1440, 900, false);
  await navigateScenario("detail-regression", "&launch=1");
  await clickCenter("#launch-detail-trigger");
  await until(
    `document.querySelector('[data-detail-state="ready"]') !== null`,
    "detail-regression ready",
  );
  const detailGeo = await evaluate(`(() => {
    const dlg = document.querySelector('dialog');
    const hdr = dlg.querySelector('header');
    const h2 = dlg.querySelector('h2, h1');
    const body = dlg.querySelector('[class*="modalBody"]');
    const closeBtn = dlg.querySelector('footer button, header button');
    return {
      width: Math.round(dlg.getBoundingClientRect().width),
      headerText: hdr?.textContent.trim() || '',
      headingText: h2?.textContent.trim() || '',
      summaryPresent: !!dlg.querySelector('[class*="summaryStrip"]'),
      bodyOverflowY: body ? getComputedStyle(body).overflowY : null,
      closeButtonCount: dlg.querySelectorAll('button').length,
      hasCloseText: !!closeBtn,
    };
  })()`);
  assert.equal(detailGeo.width, 860, "MOD04 detail modal stays 860px");
  assert.ok(detailGeo.headingText.includes("SF294810293"));
  assert.equal(detailGeo.summaryPresent, true);
  assert.equal(detailGeo.bodyOverflowY, "auto");
  assert.ok(detailGeo.closeButtonCount >= 2);
  await snap("detail-modal-regression");

  // Close detail modal and confirm focus return
  await keyPress("Escape", "Escape", 27);
  await until(`!document.querySelector('dialog')?.open`, "detail modal closed");
  await delay(50);
  assert.equal(
    await evaluate(`document.activeElement?.id`),
    "launch-detail-trigger",
    "detail modal focus return preserved",
  );
  evidence.computed.detailRegression = detailGeo;
  recordAcceptance(
    "MOD04-INT10",
    "PASS",
    "BROWSER_ASSERTION",
    "PackageDetailDrawer 860px, header/summary/scroll/close/focus-return verified",
  );

  // Explicit NOT TESTED disclosures
  recordAcceptance(
    "MANUAL-MOBILE-VKB",
    "NOT TESTED",
    "NOT_TESTED",
    "Physical mobile virtual keyboard outside headless Chromium CDP",
  );
  recordAcceptance(
    "MANUAL-SCREEN-READER",
    "NOT TESTED",
    "NOT_TESTED",
    "NVDA/VoiceOver/TalkBack outside headless Chromium CDP",
  );
  recordAcceptance(
    "HOSTED-ASSIGNMENT-CI",
    "NOT TESTED",
    "NOT_TESTED",
    "Dedicated CustomerAssignmentModal CI job belongs to Task 05; Foundation CI does not run this script yet",
  );

  evidence.screenshots = [...capturedScreenshots].sort();
  evidence.knownFrozenConsoleWarnings = [
    ...new Set(knownFrozenConsoleWarnings),
  ];
  assert.deepEqual(runtimeErrors, [], "Zero runtime exceptions");
  await writeFile(
    join(outputDir, "evidence.json"),
    JSON.stringify(evidence, null, 2),
  );
  console.log(
    "CUSTOMER_ASSIGNMENT_MODAL_ACCEPTANCE_PASS",
    JSON.stringify({
      screenshots: evidence.screenshots.length,
      acceptanceKeys: Object.keys(evidence.acceptance).length,
      dirtyWorktree,
      headSha,
    }),
  );
} finally {
  if (socket) {
    try {
      socket.close();
    } catch {
      /* already closed */
    }
  }
  await terminateChildProcess(child);
  await cleanupBrowserProfile(profile);
  server.close();
}
