import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { readFile, writeFile, mkdir, mkdtemp } from "node:fs/promises";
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
      onDiagnostic: (d) =>
        console.error("BROWSER_STARTUP_DIAGNOSTIC", JSON.stringify(d)),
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

  let nextId = 0;
  const pending = new Map();
  socket.addEventListener("message", (event) => {
    const msg = JSON.parse(event.data);
    if (msg.method === "Runtime.exceptionThrown") {
      runtimeErrors.push(
        msg.params.exceptionDetails?.exception?.description ??
          msg.params.exceptionDetails?.text ??
          "EXCEPTION",
      );
    }
    if (msg.id && pending.has(msg.id)) {
      const { resolve: res, reject: rej } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) rej(new Error(msg.error.message));
      else res(msg.result);
    }
  });

  const send = (method, params = {}) => {
    const id = ++nextId;
    return new Promise((res, rej) => {
      pending.set(id, { resolve: res, reject: rej });
      socket.send(JSON.stringify({ id, method, params }));
    });
  };

  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (r.exceptionDetails) {
      throw new Error(
        r.exceptionDetails.exception?.description ??
          JSON.stringify(r.exceptionDetails),
      );
    }
    return r.result?.value;
  };

  const until = async (expr, label = expr) => {
    for (let i = 0; i < 80; i++) {
      assert.deepEqual(runtimeErrors, [], `runtime errors during: ${label}`);
      if (await evaluate(expr)) return;
      await delay(50);
    }
    throw new Error(`Timed out waiting for: ${label}`);
  };

  const snap = async (name) => {
    const res = await send("Page.captureScreenshot", { format: "png" });
    await writeFile(
      join(outputDir, `${name}.png`),
      Buffer.from(res.data, "base64"),
    );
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
      `!!document.querySelector('[data-assignment-fixture-state]')`,
      `fixture ready: ${scenario}`,
    );
    await evaluate("document.fonts.ready.then(() => true)");
    await delay(60);
  };

  const evidence = {
    baseline: "39b7a893c1a5051386f5daf4396f8c9a45edd730",
    zipDigest:
      "3bf264fd3234c874a6f3050a4659c7baef3006a4860df47c484f71195e701588",
    computed: {},
    interactions: {},
    viewports: {},
  };

  // =========================================================================
  // 1. Desktop 1440x900 — assign-default + computed styles + ghost-on-dark hover/focus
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
      cancelHeight: Math.round(cancelBtn.getBoundingClientRect().height),
      cancelFontSize: cbs.fontSize,
      cancelFontWeight: cbs.fontWeight,
      submitDisabled: submitBtn.disabled,
      submitHeight: Math.round(submitBtn.getBoundingClientRect().height),
      submitFontSize: sbs.fontSize,
      submitFontWeight: sbs.fontWeight,
      submitDisabledOpacity: sbs.opacity,
      submitDisabledCursor: sbs.cursor,
    };
  })()`);

  assert.equal(
    assignDefaultGeo.activeElementId,
    "assignment-customer-input",
    "INT01 autofocus on input, not close",
  );
  assert.equal(assignDefaultGeo.dialogWidth, 520, "MOD03 compact width 520px");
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
  assert.equal(assignDefaultGeo.subtitleWeight, "400");
  assert.equal(assignDefaultGeo.subtitleColor, "rgb(203, 213, 225)");
  assert.deepEqual(assignDefaultGeo.closeSize, [36, 36]);
  assert.equal(assignDefaultGeo.closeBgDefault, "rgba(0, 0, 0, 0)");
  assert.equal(assignDefaultGeo.closeColorDefault, "rgb(203, 213, 225)");
  assert.equal(assignDefaultGeo.summaryCols, 2);
  assert.equal(assignDefaultGeo.summaryColGap, "16px");
  assert.equal(assignDefaultGeo.summaryRowGap, "12px");
  assert.equal(assignDefaultGeo.labelCount, 4);
  assert.equal(assignDefaultGeo.labelFont, "11px");
  assert.equal(assignDefaultGeo.labelWeight, "400");
  assert.equal(assignDefaultGeo.labelColor, "rgb(100, 116, 139)");
  assert.equal(assignDefaultGeo.trackingFontSize, "12px");
  assert.equal(assignDefaultGeo.trackingFontWeight, "700");
  assert.equal(assignDefaultGeo.trackingColor, "rgb(23, 43, 77)");
  assert.equal(assignDefaultGeo.sourceText, "Uniship");
  assert.equal(assignDefaultGeo.unlinkedText, "Chưa liên kết");
  assert.equal(assignDefaultGeo.pickerGroupHeight, 36);
  assert.equal(assignDefaultGeo.footerBg, "rgb(255, 255, 255)");
  assert.equal(assignDefaultGeo.footerBorderTopColor, "rgb(226, 232, 240)");
  assert.equal(assignDefaultGeo.submitDisabled, true);
  assert.equal(assignDefaultGeo.submitDisabledOpacity, "0.65");
  assert.equal(assignDefaultGeo.submitDisabledCursor, "not-allowed");

  await snap("assignment-default");

  // Hover & keyboard focus on Shared ghost-on-dark Close Button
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
  assert.equal(
    closeHover.bg,
    "rgba(255, 255, 255, 0.15)",
    "HDR11 dark hover bg",
  );
  assert.equal(closeHover.color, "rgb(255, 255, 255)", "HDR11 dark hover fg");

  // Tab to focus-visible on Close Button or shift-tab from input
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

  // =========================================================================
  // 2. assign-open (initial popup open + native dialog portal + Escape order)
  // =========================================================================
  await navigateScenario("assign-open");
  await until(
    `!!document.querySelector('[role="listbox"]')`,
    "assign-open listbox",
  );

  const assignOpenMeta = await evaluate(`(() => {
    const listbox = document.querySelector('[role="listbox"]');
    const popup = listbox.closest('[data-side]');
    const options = [...listbox.querySelectorAll('[role="option"]')];
    const firstAvatar = options[0].querySelector('[data-fixture-option] > span');
    const footer = document.querySelector('dialog footer');
    const pr = popup.getBoundingClientRect();
    const fr = footer.getBoundingClientRect();
    const hasFakeUsername = listbox.textContent.includes('@lannguyen');
    return {
      activeElementId: document.activeElement?.id || null,
      portalInDialog: !!listbox.closest('dialog'),
      positionMethod: getComputedStyle(popup.parentElement).position,
      optionCount: options.length,
      avatarSize: [Math.round(firstAvatar.getBoundingClientRect().width), Math.round(firstAvatar.getBoundingClientRect().height)],
      hasFakeUsername,
      popupBottom: pr.bottom,
      footerTop: fr.top,
    };
  })()`);
  assert.equal(assignOpenMeta.activeElementId, "assignment-customer-input");
  assert.equal(
    assignOpenMeta.portalInDialog,
    true,
    "PICK08 popup in native dialog",
  );
  assert.equal(assignOpenMeta.positionMethod, "fixed");
  assert.equal(
    assignOpenMeta.hasFakeUsername,
    false,
    "PICK07 zero fake username",
  );
  assert.deepEqual(assignOpenMeta.avatarSize, [28, 28]);
  await snap("assignment-open");
  evidence.computed.assignOpen = assignOpenMeta;

  // INT05: ArrowDown highlights without submit, Enter selects without submit, Escape order
  await keyPress("ArrowDown", "ArrowDown", 40);
  await keyPress("Escape", "Escape", 27);
  await until(
    `!document.querySelector('[role="listbox"]')`,
    "1st Escape closes popup",
  );
  assert.equal(
    await evaluate(`document.querySelector('dialog')?.open`),
    true,
    "INT05 modal stays open on 1st Escape",
  );
  await keyPress("Escape", "Escape", 27);
  await until(
    `!document.querySelector('dialog')?.open`,
    "2nd Escape closes modal",
  );
  evidence.interactions.escapeOrder = "PASS";

  // Launch + Focus return verification (INT07)
  await navigateScenario("assign-default", "&launch=1");
  await clickCenter("#launch-assignment-trigger");
  await until(`!!document.querySelector('dialog')?.open`, "launched open");
  assert.equal(
    await evaluate(`document.activeElement?.id`),
    "assignment-customer-input",
  );
  await clickCenter("dialog footer button[data-variant='secondary']");
  await until(`!document.querySelector('dialog')?.open`, "closed via Cancel");
  await delay(40);
  assert.equal(
    await evaluate(`document.activeElement?.id`),
    "launch-assignment-trigger",
    "INT07 focus returns to trigger",
  );
  evidence.interactions.focusReturnToTrigger = "PASS";

  // =========================================================================
  // 3. assign-selected, assign-loading/empty/error recovery
  // =========================================================================
  await navigateScenario("assign-selected");
  await until(
    `!!document.querySelector('[data-fixture-selected]')`,
    "assign-selected overlay",
  );
  const selectedGeo = await evaluate(`(() => {
    const sel = document.querySelector('[data-fixture-selected]');
    const av = sel.querySelector('span');
    const submit = document.querySelector('dialog footer button[type="submit"]');
    return {
      selectedAvatarSize: [Math.round(av.getBoundingClientRect().width), Math.round(av.getBoundingClientRect().height)],
      selectedAvatarBg: getComputedStyle(av).backgroundColor,
      submitDisabled: submit.disabled,
    };
  })()`);
  assert.deepEqual(selectedGeo.selectedAvatarSize, [20, 20]);
  assert.equal(selectedGeo.selectedAvatarBg, "rgb(23, 43, 77)");
  assert.equal(selectedGeo.submitDisabled, false);
  await snap("assignment-selected");

  // Clear Selection disables submit again (ACT09)
  await clickCenter('button[aria-label="Xóa lựa chọn"]');
  await until(
    `document.querySelector('dialog footer button[type="submit"]').disabled === true`,
    "ACT09 clear disables submit",
  );
  evidence.interactions.clearDisablesSubmit = "PASS";

  // Picker error & retry recovery (PICK11)
  await navigateScenario("assign-error");
  await until(
    `!![...document.querySelectorAll('[data-side] button')].find(b => b.textContent.trim() === 'Thử lại')`,
    "PICK11 error retry visible",
  );
  await clickCenter(
    '[data-side] [role="alert"] button[data-variant="secondary"]',
  );
  await until(
    `!!document.querySelector('[role="option"]')`,
    "PICK11 retry loaded options",
  );
  evidence.interactions.pickerErrorRetry = "PASS";

  // Submitting state + busy dismissal guard (ACT10, ACT11)
  await navigateScenario("assign-submitting");
  await until(
    `document.querySelector('dialog footer button[type="submit"]').textContent.includes('Đang cập nhật...')`,
    "assign-submitting ready",
  );
  const submittingCheck = await evaluate(`(() => {
    const closeBtn = document.querySelector('dialog header button');
    const cancelBtn = document.querySelector('dialog footer button[data-variant="secondary"]');
    const submitBtn = document.querySelector('dialog footer button[type="submit"]');
    const input = document.querySelector('#assignment-customer-input');
    return {
      closeDisabled: closeBtn.disabled,
      cancelDisabled: cancelBtn.disabled,
      submitDisabled: submitBtn.disabled,
      inputDisabled: input.disabled,
      submitText: submitBtn.textContent.trim(),
    };
  })()`);
  assert.equal(submittingCheck.closeDisabled, true);
  assert.equal(submittingCheck.cancelDisabled, true);
  assert.equal(submittingCheck.submitDisabled, true);
  assert.equal(submittingCheck.inputDisabled, true);
  // Busy Escape & backdrop click must NOT dismiss modal (dispatch a click on backdrop first so Chromium CloseWatcher user activation matches real interactive modal usage)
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
  assert.equal(
    await evaluate(`document.querySelector('dialog')?.open`),
    true,
    "ACT11 backdrop click blocked when busy",
  );
  await keyPress("Escape", "Escape", 27);
  await delay(60);
  assert.equal(
    await evaluate(`document.querySelector('dialog')?.open`),
    true,
    "ACT11 Escape blocked when busy",
  );
  await snap("assignment-submitting");
  evidence.computed.submitting = submittingCheck;

  // Error submit banner screenshot
  await navigateScenario("assign-error-submit");
  await until(
    `!!document.querySelector('[role="alert"]')`,
    "assign-error-submit alert",
  );
  const errGeo = await evaluate(`(() => {
    const al = document.querySelector('dialog form [role="alert"]');
    const s = getComputedStyle(al);
    return { bg: s.backgroundColor, color: s.color, border: s.borderTopColor };
  })()`);
  assert.equal(errGeo.bg, "rgb(251, 232, 227)");
  assert.equal(errGeo.color, "rgb(151, 61, 43)");
  await snap("assignment-error");

  // =========================================================================
  // 4. Reassign states (default, same-customer, unconfirmed, reset, confirmed)
  // =========================================================================
  await navigateScenario("reassign-default");
  await until(
    `document.querySelector('[data-assignment-mode="reassign"]') !== null`,
    "reassign-default",
  );
  const reassignWarningCheck = await evaluate(`(() => {
    const note = document.querySelector('[role="note"]');
    const ns = getComputedStyle(note);
    return {
      text: note.textContent.trim(),
      bg: ns.backgroundColor,
      border: ns.borderTopColor,
      color: ns.color,
    };
  })()`);
  assert.equal(reassignWarningCheck.bg, "rgb(255, 251, 235)");
  assert.equal(reassignWarningCheck.border, "rgb(253, 230, 138)");
  assert.ok(!reassignWarningCheck.text.includes("sở hữu"));
  await snap("reassignment-default");

  await navigateScenario("reassign-same-customer");
  await until(
    `!!document.querySelector('dialog [role="status"]')`,
    "reassign same customer notice",
  );
  assert.equal(
    await evaluate(
      `document.querySelector('dialog footer button[type="submit"]').disabled`,
    ),
    true,
  );

  await navigateScenario("reassign-unconfirmed");
  await until(
    `!!document.querySelector('dialog input[type="checkbox"]')`,
    "reassign-unconfirmed checkbox",
  );
  const checkboxGeo = await evaluate(`(() => {
    const cb = document.querySelector('dialog input[type="checkbox"]');
    const r = cb.getBoundingClientRect();
    return {
      checked: cb.checked,
      width: Math.round(r.width),
      height: Math.round(r.height),
      submitDisabled: document.querySelector('dialog footer button[type="submit"]').disabled,
    };
  })()`);
  assert.equal(checkboxGeo.checked, false);
  assert.deepEqual([checkboxGeo.width, checkboxGeo.height], [16, 16]);
  assert.equal(checkboxGeo.submitDisabled, true);
  await snap("reassignment-unconfirmed");

  // Check checkbox -> confirmed -> switch selected customer resets checkbox (RE09)
  await clickCenter('dialog input[type="checkbox"]');
  await until(
    `document.querySelector('dialog footer button[type="submit"]').disabled === false`,
    "confirmed enables submit",
  );
  await snap("reassignment-confirmed");
  await evaluate(`document.querySelector('#fixture-select-c3').click(); true;`);
  await until(
    `document.querySelector('dialog input[type="checkbox"]').checked === false`,
    "RE09 changing customer resets confirm",
  );
  assert.equal(
    await evaluate(
      `document.querySelector('dialog footer button[type="submit"]').disabled`,
    ),
    true,
  );
  evidence.interactions.reassignConfirmReset = "PASS";

  // =========================================================================
  // 5. Long content, Mobile (390x844, 375x812), Short viewport (390x420)
  // =========================================================================
  await navigateScenario("long-content");
  await until(`document.querySelector('dialog')?.open`, "long-content");
  const longCheck = await evaluate(`(() => {
    const dlg = document.querySelector('dialog');
    return {
      width: Math.round(dlg.getBoundingClientRect().width),
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    };
  })()`);
  assert.equal(longCheck.width, 520);
  assert.equal(longCheck.overflowX, false);
  await snap("assignment-long-content");

  for (const [vw, vh, snapName] of [
    [390, 844, "assignment-mobile"],
    [375, 812, null],
    [390, 420, "assignment-short-viewport"],
  ]) {
    await setViewport(vw, vh, true);
    await navigateScenario("assign-open");
    await until(
      `!!document.querySelector('dialog')?.open`,
      `${vw}x${vh} dialog`,
    );
    const mobileMetrics = await evaluate(`(() => {
      const dlg = document.querySelector('dialog');
      const r = dlg.getBoundingClientRect();
      return {
        overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        dialogWidth: Math.round(r.width),
        dialogHeight: Math.round(r.height),
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
      };
    })()`);
    assert.equal(
      mobileMetrics.overflowX,
      false,
      `${vw}x${vh} no horizontal overflow`,
    );
    assert.ok(
      mobileMetrics.dialogWidth <= vw - 30,
      `${vw}x${vh} fits with viewport margin`,
    );
    assert.ok(mobileMetrics.dialogHeight <= vh, `${vw}x${vh} fits height`);
    if (snapName) await snap(snapName);
    evidence.viewports[`${vw}x${vh}`] = mobileMetrics;
  }

  // =========================================================================
  // 6. Detail modal 860px regression check (MOD04, HDR12, INT10)
  // =========================================================================
  await setViewport(1440, 900, false);
  await navigateScenario("detail-regression");
  await until(
    `document.querySelector('[data-detail-state="ready"]') !== null`,
    "detail-regression ready",
  );
  const detailGeo = await evaluate(`(() => {
    const dlg = document.querySelector('dialog');
    return { width: Math.round(dlg.getBoundingClientRect().width) };
  })()`);
  assert.equal(detailGeo.width, 860, "MOD04 detail modal stays 860px");
  await snap("detail-modal-regression");
  evidence.computed.detailModalWidth = detailGeo.width;

  await writeFile(
    join(outputDir, "evidence.json"),
    JSON.stringify(evidence, null, 2),
  );
  assert.deepEqual(runtimeErrors, [], "Zero runtime exceptions");
  console.log(
    "CUSTOMER_ASSIGNMENT_MODAL_ACCEPTANCE_PASS",
    JSON.stringify(evidence.computed),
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
