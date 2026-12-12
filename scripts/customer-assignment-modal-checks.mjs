import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import {
  readFile,
  readdir,
  rm,
  writeFile,
  mkdir,
  mkdtemp,
} from "node:fs/promises";
import { dirname, resolve, join, extname } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { waitForBrowserDevTools } from "./browser-startup-diagnostics.mjs";
import {
  terminateChildProcess,
  cleanupBrowserProfile,
} from "./browser-teardown.mjs";

const scriptsDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptsDir, "..");

export const EXPECTED_FIXTURE_ENTRY =
  "apps/web/test/fixtures/customer-assignment-modal-entry.tsx";
export const EXPECTED_BUILD_COMMAND = [
  "node",
  "scripts/build-retail-fixture.mjs",
  "artifacts/customer-assignment-modal-fixture",
  EXPECTED_FIXTURE_ENTRY,
];

const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/;
const GIT_SHA1_HEX_REGEX = /^[0-9a-f]{40}$/;

export async function sha256File(filePath) {
  return createHash("sha256")
    .update(await readFile(filePath))
    .digest("hex");
}

export function readGitSourceIdentity(cwd = repoRoot) {
  const runGit = (args) =>
    execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  return {
    sourceCommit: runGit(["rev-parse", "HEAD"]),
    sourceTree: runGit(["rev-parse", "HEAD^{tree}"]),
    dirtyWorktree:
      runGit(["status", "--porcelain", "--untracked-files=all"]).length > 0,
  };
}

export async function validateBuildProvenance({
  provenancePath,
  bundleDir,
  fontPath,
  gitIdentity,
  expectedFixtureEntry = EXPECTED_FIXTURE_ENTRY,
  expectedBuildCommand = EXPECTED_BUILD_COMMAND,
}) {
  let raw;
  try {
    raw = await readFile(provenancePath, "utf8");
  } catch (err) {
    throw new Error(
      `Missing ${provenancePath}. Run 'node scripts/run-customer-assignment-modal-checks.mjs' before executing browser checks.`,
      { cause: err },
    );
  }

  let buildProvenance;
  try {
    buildProvenance = JSON.parse(raw);
  } catch (err) {
    throw new Error(`Malformed JSON in ${provenancePath}`, { cause: err });
  }

  assert.ok(
    buildProvenance &&
      typeof buildProvenance === "object" &&
      !Array.isArray(buildProvenance),
    "build-provenance.json must be a JSON object",
  );
  assert.equal(
    buildProvenance.schemaVersion,
    1,
    "Unsupported build-provenance schemaVersion",
  );
  assert.equal(
    buildProvenance.verificationMode,
    "FINAL_DELIVERY",
    "build-provenance verificationMode must be FINAL_DELIVERY",
  );
  assert.equal(
    buildProvenance.dirtyWorktree,
    false,
    "build-provenance dirtyWorktree must be false for final delivery",
  );
  assert.equal(
    gitIdentity?.dirtyWorktree,
    false,
    "Current working tree must be clean (dirtyWorktree === false)",
  );
  assert.match(
    String(buildProvenance.sourceCommit ?? ""),
    GIT_SHA1_HEX_REGEX,
    "build-provenance sourceCommit must be a 40-char hex git SHA",
  );
  assert.equal(
    buildProvenance.sourceCommit,
    gitIdentity.sourceCommit,
    "build-provenance.json sourceCommit must match current git HEAD",
  );
  assert.match(
    String(buildProvenance.sourceTree ?? ""),
    GIT_SHA1_HEX_REGEX,
    "build-provenance sourceTree must be a 40-char hex git tree SHA",
  );
  assert.equal(
    buildProvenance.sourceTree,
    gitIdentity.sourceTree,
    "build-provenance.json sourceTree must match current git HEAD^{tree}",
  );
  assert.equal(
    buildProvenance.fixtureEntry,
    expectedFixtureEntry,
    "build-provenance.json fixtureEntry mismatch",
  );
  assert.deepEqual(
    buildProvenance.buildCommand,
    expectedBuildCommand,
    "build-provenance.json buildCommand mismatch",
  );

  for (const field of ["buildStartedAt", "buildCompletedAt"]) {
    assert.equal(
      typeof buildProvenance[field],
      "string",
      `build-provenance missing string timestamp: ${field}`,
    );
    assert.ok(
      !Number.isNaN(Date.parse(buildProvenance[field])),
      `Invalid ISO timestamp in ${field}`,
    );
  }
  assert.ok(
    Date.parse(buildProvenance.buildCompletedAt) >=
      Date.parse(buildProvenance.buildStartedAt),
    "buildCompletedAt must not precede buildStartedAt",
  );

  for (const digestField of ["bundleSha256", "htmlSha256", "fontSha256"]) {
    assert.match(
      String(buildProvenance[digestField] ?? ""),
      SHA256_HEX_REGEX,
      `build-provenance missing valid SHA-256 digest: ${digestField}`,
    );
  }

  const actualBundleSha256 = await sha256File(join(bundleDir, "bundle.js"));
  assert.equal(
    actualBundleSha256,
    buildProvenance.bundleSha256,
    "Fixture bundle digest mismatch",
  );
  const actualHtmlSha256 = await sha256File(join(bundleDir, "index.html"));
  assert.equal(
    actualHtmlSha256,
    buildProvenance.htmlSha256,
    "Fixture HTML digest mismatch",
  );
  const actualFontSha256 = await sha256File(fontPath);
  assert.equal(
    actualFontSha256,
    buildProvenance.fontSha256,
    "Fixture font digest mismatch",
  );

  return {
    buildProvenance,
    actualDigests: {
      bundleSha256: actualBundleSha256,
      htmlSha256: actualHtmlSha256,
      fontSha256: actualFontSha256,
    },
  };
}

export function createAcceptanceRecorder(targetEvidence) {
  assert.ok(
    targetEvidence &&
      typeof targetEvidence === "object" &&
      targetEvidence.acceptance &&
      typeof targetEvidence.acceptance === "object",
    "Target evidence must expose an acceptance map",
  );
  return (id, status, type, detail) => {
    assert.ok(
      !Object.hasOwn(targetEvidence.acceptance, id),
      `Duplicate acceptance evidence: ${id}`,
    );
    targetEvidence.acceptance[id] = { status, type, detail };
  };
}

export async function runCustomerAssignmentModalChecks({
  bundleDir = resolve(
    repoRoot,
    process.argv[2] ?? "artifacts/customer-assignment-modal-fixture",
  ),
  outputDir = resolve(
    repoRoot,
    process.argv[3] ?? "artifacts/customer-assignment-modal",
  ),
  fontPath = resolve(repoRoot, "apps/web/assets/fonts/InterVariable.woff2"),
} = {}) {
  const gitIdentity = readGitSourceIdentity(repoRoot);
  const {
    sourceCommit: headSha,
    sourceTree: headTree,
    dirtyWorktree,
  } = gitIdentity;

  // V3-F02: Validate schema, clean git source, and served artifact digests BEFORE browser startup.
  const provenancePath = join(outputDir, "build-provenance.json");
  const { buildProvenance, actualDigests } = await validateBuildProvenance({
    provenancePath,
    bundleDir,
    fontPath,
    gitIdentity,
  });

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

  // Clean only suite-owned generated PNG and evidence files from previous runs (F10).
  for (const entry of await readdir(outputDir)) {
    if (
      /\.png$/i.test(entry) ||
      entry === "evidence.json" ||
      entry === "acceptance-matrix.md"
    ) {
      await rm(join(outputDir, entry), { force: true });
    }
  }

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
  const consoleErrors = [];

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
        key === "Enter"
          ? { text: "\r", unmodifiedText: "\r" }
          : key === " "
            ? { text: " ", unmodifiedText: " " }
            : {};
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
    await send("Accessibility.enable");
    const versionInfo = await send("Browser.getVersion");

    const getAxCombobox = async (selector) => {
      const { root } = await send("DOM.getDocument", { depth: 0 });
      const { nodeId } = await send("DOM.querySelector", {
        nodeId: root.nodeId,
        selector,
      });
      const { nodes } = await send("Accessibility.getPartialAXTree", {
        nodeId,
        fetchRelatives: true,
      });
      return (
        nodes.find((n) => !n.ignored && n.role?.value === "combobox") ?? null
      );
    };

    const setViewport = (width, height, mobile = false) =>
      send("Emulation.setDeviceMetricsOverride", {
        width,
        height,
        deviceScaleFactor: 1,
        mobile,
        hasTouch: mobile,
      });

    let navigationSequence = 0;
    const navigateScenario = async (scenario, extraQuery = "") => {
      const expectedSeq = String(++navigationSequence);
      await send("Page.navigate", {
        url: `${origin}/?scenario=${scenario}&navigationSequence=${expectedSeq}${extraQuery}`,
      });
      await until(
        `(() => {
        const el = document.querySelector('[data-assignment-fixture-state]');
        if (!el) return false;
        try {
          const parsed = JSON.parse(el.textContent);
          return parsed.scenario === ${JSON.stringify(scenario)} && parsed.navigationSequence === ${JSON.stringify(expectedSeq)};
        }
        catch { return false; }
      })()`,
        `fixture ready: ${scenario} (seq=${expectedSeq})`,
      );
      await evaluate("document.fonts.ready.then(() => true)");
      await delay(50);
      return Number(expectedSeq);
    };

    const REQUIRED_BROWSER_EVIDENCE = [
      "V2-F01-LABEL-CONTRACT",
      "MOD01-MOD06",
      "SUM01-SUM05",
      "ACT06-ACT08",
      "HDR09-HDR12",
      "F07-ENTER",
      "V2-F02-SELECTED-HOVER",
      "INT05",
      "F09-SESSION",
      "PICK10-PICK12",
      "V2-F03-SELECTED-MATRIX",
      "ACT09-INT04",
      "V2-F04-KEYBOARD-TRAVERSAL",
      "F02-PROJECTION",
      "V2-F06-INCONSISTENT-RESET",
      "RE01-RE09",
      "F05-OVERFLOW",
      "MOD07-F04",
      "V2-F05-SHORT-VIEWPORT-ACTIONS",
      "V2-F07-NAVIGATION-SEQUENCE",
      "V2-F09-BUILD-PROVENANCE",
      "MOD04-INT10",
    ];
    assert.ok(
      REQUIRED_BROWSER_EVIDENCE.length > 0,
      "REQUIRED_BROWSER_EVIDENCE must not be empty",
    );
    assert.equal(
      new Set(REQUIRED_BROWSER_EVIDENCE).size,
      REQUIRED_BROWSER_EVIDENCE.length,
      "REQUIRED_BROWSER_EVIDENCE must not contain duplicates",
    );

    const capturedScreenshots = new Set();
    const evidence = {
      provenance: {
        testedCommitHead: headSha,
        testedCommitTree: headTree,
        dirtyWorktree,
        originalBaseline: "39b7a893c1a5051386f5daf4396f8c9a45edd730",
        designRevision: "rev-2026-12-06-shipment-customer-assignment-modal-v4",
        zipDigest:
          "3bf264fd3234c874a6f3050a4659c7baef3006a4860df47c484f71195e701588",
        browser: `${versionInfo.product} (${versionInfo.revision})`,
        executedAt: new Date().toISOString(),
        executionScope: "ASSIGNMENT_FIXTURE_CHROMIUM_CDP",
        buildProvenance,
      },
      computed: {},
      interactions: {},
      viewports: {},
      acceptance: {},
      consoleErrorCount: 0,
      screenshots: [],
    };

    const recordAcceptance = createAcceptanceRecorder(evidence);
    recordAcceptance(
      "V2-F09-BUILD-PROVENANCE",
      "PASS",
      "PROVENANCE_VERIFICATION",
      `Verified build-provenance.json bundleSha256=${actualDigests.bundleSha256.slice(0, 12)}, htmlSha256=${actualDigests.htmlSha256.slice(0, 12)}, fontSha256=${actualDigests.fontSha256.slice(0, 12)} on clean HEAD ${headSha.slice(0, 12)}`,
    );

    // =========================================================================
    // 1. Desktop 1440x900 — assign-default + Disabled Submit pointer + HDR11/12
    // =========================================================================
    await setViewport(1440, 900, false);
    await navigateScenario("assign-default");
    await until(
      `!!document.querySelector('dialog')?.open`,
      "assign-default dialog",
    );

    const readDialogShell = `(dlg, hdr) => {
      const style = getComputedStyle(dlg);
      const dialog = dlg.getBoundingClientRect();
      const header = hdr.getBoundingClientRect();
      return {
        width: dialog.width,
        borderColor: style.borderTopColor,
        dialogPadding: [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft],
        headerLeftGap: header.left - dialog.left - parseFloat(style.borderLeftWidth),
        headerRightGap: dialog.right - header.right - parseFloat(style.borderRightWidth),
        headerTopGap: header.top - dialog.top - parseFloat(style.borderTopWidth),
        overflowX: style.overflowX,
        overflowY: style.overflowY,
      };
    }`;
    function assertDialogShell(geo) {
      assert.deepEqual(geo.dialogPadding, ["0px", "0px", "0px", "0px"]);
      assert.ok(Math.abs(geo.headerLeftGap) <= 1);
      assert.ok(Math.abs(geo.headerRightGap) <= 1);
      assert.ok(Math.abs(geo.headerTopGap) <= 1);
      assert.equal(geo.overflowX, "hidden");
      assert.equal(geo.overflowY, "hidden");
    }
    async function readCascadeOrder(mode) {
      const styles = await evaluate(`(() => {
        const dlg = document.querySelector('dialog[open]');
        const hdr = dlg.querySelector('header, [class*="modalHeader"]');
        for (const sheet of document.styleSheets) {
          const index = [...sheet.cssRules].findIndex(rule =>
            rule.selectorText &&
            rule.style?.padding === 'var(--space-6)' &&
            rule.style?.maxHeight === 'calc(100dvh - 32px)' &&
            dlg.matches(rule.selectorText)
          );
          if (index < 0) continue;
          const rule = sheet.cssRules[index].cssText;
          const reordered = document.createElement('style');
          reordered.textContent = rule;
          sheet.deleteRule(index);
          try {
            document.head.prepend(reordered);
            const sharedFirst = (${readDialogShell})(dlg, hdr);
            document.head.append(reordered);
            const retailFirst = (${readDialogShell})(dlg, hdr);
            return { sharedFirst, retailFirst };
          } finally {
            reordered.remove();
            sheet.insertRule(rule, index);
          }
        }
        throw new Error('Shared Overlay rule missing from production fixture');
      })()`);
      console.log("RETAIL_OVERLAY_CSS_ORDER", mode, JSON.stringify(styles));
      return styles;
    }
    function assertCascadeOrder(styles, width, borderColor) {
      for (const geo of Object.values(styles)) {
        assertDialogShell(geo);
        assert.equal(geo.width, width);
        if (borderColor) assert.equal(geo.borderColor, borderColor);
      }
    }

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
      ...(${readDialogShell})(dlg, hdr),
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
    assertDialogShell(assignDefaultGeo);
    evidence.computed.compactCascadeOrder = await readCascadeOrder("assign");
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

    // V2-F01: Native <label htmlFor="assignment-customer-input">, pointer click focus, AX name & trigger aria-label
    const modalLabelCheck = await evaluate(`(() => {
    const input = document.querySelector('#assignment-customer-input');
    const label = document.querySelector('label[for="assignment-customer-input"]');
    const trigger = document.querySelector('button[aria-label*="Khách hàng cần liên kết"]');
    return {
      hasLabel: !!label,
      controlMatch: label?.control === input,
      inputLabelsMatch: input?.labels?.length === 1 && input.labels[0] === label,
      triggerLabelClosed: trigger?.getAttribute('aria-label') ?? null,
    };
  })()`);
    assert.equal(modalLabelCheck.hasLabel, true);
    assert.equal(modalLabelCheck.controlMatch, true);
    assert.equal(modalLabelCheck.inputLabelsMatch, true);
    assert.equal(
      modalLabelCheck.triggerLabelClosed,
      "Mở Khách hàng cần liên kết",
    );
    const modalInputAx = await getAxCombobox("#assignment-customer-input");
    assert.equal(
      modalInputAx?.name?.value,
      "Khách hàng cần liên kết",
      "modal combobox AX accessible name matches native label without * pollution",
    );
    await evaluate(
      `document.querySelector('dialog header button').focus(); true;`,
    );
    await clickCenter('label[for="assignment-customer-input"]');
    assert.equal(
      await evaluate(
        `document.activeElement?.id === 'assignment-customer-input'`,
      ),
      true,
      "clicking modal native <label> moves focus to Combobox.Input",
    );
    if (await evaluate(`!!document.querySelector('[role="listbox"]')`)) {
      await keyPress("Escape", "Escape", 27);
      await until(
        `!document.querySelector('[role="listbox"]')`,
        "close popup after modal label click",
      );
    }
    assert.equal(
      await evaluate(
        `document.activeElement?.id === 'assignment-customer-input'`,
      ),
      true,
      "assign-default input remains focused before snapshot",
    );
    recordAcceptance(
      "V2-F01-LABEL-CONTRACT",
      "PASS",
      "BROWSER_ASSERTION",
      "Modal combobox native <label for>, pointer click focus, AX name, trigger aria-label, and zero console errors verified",
    );

    await snap("assignment-default");

    // F08 §47 Disabled Submit genuine pointer interaction
    const submitPt = await moveMouseCenter(
      'dialog footer button[type="submit"]',
    );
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
    // 3. F03 v9 Option/Hover, V2-F07 Consecutive Navigate, F08 Overlap Hit Test, F07 Actual Enter & V2-F02 Selected Hover
    // =========================================================================
    const seqOpen1 = await navigateScenario("assign-open");
    const seqOpen2 = await navigateScenario("assign-open");
    assert.equal(
      seqOpen2,
      seqOpen1 + 1,
      "V2-F07 consecutive navigateScenario('assign-open') must advance navigationSequence cleanly",
    );
    recordAcceptance(
      "V2-F07-NAVIGATION-SEQUENCE",
      "PASS",
      "BROWSER_ASSERTION",
      `Consecutive assign-open navigation advanced navigationSequence ${seqOpen1} -> ${seqOpen2} cleanly`,
    );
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
    const opt1 = document.querySelector('[data-fixture-option="00000000-0000-4000-8000-000000000001"]');
    const av1 = opt1.querySelector('span');
    const name1 = opt1.querySelector('[class*="optionName"]');
    const code1 = opt1.querySelector('[class*="optionCode"]');
    const phone1 = opt1.querySelector('[class*="optionPhone"]');
    const dot1 = opt1.querySelector('[class*="metadataSeparator"]');
    const meta1 = opt1.querySelector('[class*="optionMetadata"]');
    const noPhoneOpt = document.querySelector('[data-fixture-option="00000000-0000-4000-8000-000000000012"]');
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
      Math.min(
        assignOpenMeta.popupRect.right,
        assignOpenMeta.footerRect.right,
      ) -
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
    assert.equal(
      hitInOverlap.inListbox,
      true,
      "F08 elementFromPoint hits popup",
    );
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

    // V2-F02 / V3-F03: Hover actual SELECTED option after reopening popup (selected bg, name color, visible check indicator, zero stripe)
    const reopenSelectedId = (await getFixtureState()).selectedId;
    assert.ok(
      typeof reopenSelectedId === "string" && reopenSelectedId.length > 0,
      "V3-F03 selectedId must be a valid non-empty string",
    );
    assert.equal(reopenSelectedId, highlightedMeta.highlightedCustomerId);
    await clickCenter("#assignment-customer-input");
    await until(
      `!!document.querySelector('[role="listbox"]')`,
      "reopen after select",
    );
    const selectedOptSelector = `[data-fixture-option="${reopenSelectedId}"]`;
    const readSelectedHoverState = () =>
      evaluate(`(() => {
      const selOpt = document.querySelector(${JSON.stringify(selectedOptSelector)});
      const roleOpt = selOpt.closest('[role="option"]');
      const av = selOpt.querySelector('span');
      const nameEl = selOpt.querySelector('[class*="optionName"]');
      const indicatorEl = roleOpt.querySelector('[class*="itemIndicator"]');
      const indicatorSvg = indicatorEl?.querySelector('svg') ?? null;
      const rs = getComputedStyle(roleOpt);
      const os = getComputedStyle(selOpt);
      const indStyle = indicatorEl ? getComputedStyle(indicatorEl) : null;
      const indRect = indicatorEl ? indicatorEl.getBoundingClientRect() : null;
      const probe = document.createElement('span');
      probe.style.backgroundColor = 'var(--color-accent-light)';
      probe.style.color = 'var(--color-accent-text)';
      document.body.appendChild(probe);
      const probeStyle = getComputedStyle(probe);
      const expectedSelectedBg = probeStyle.backgroundColor;
      const expectedSelectedNameColor = probeStyle.color;
      probe.remove();
      return {
        optionId: selOpt.getAttribute('data-fixture-option'),
        matchesHover: roleOpt.matches(':hover') || selOpt.matches(':hover'),
        dataHighlighted: roleOpt.hasAttribute('data-highlighted'),
        ariaSelected: roleOpt.getAttribute('aria-selected'),
        dataSelected: roleOpt.hasAttribute('data-selected'),
        roleBg: rs.backgroundColor,
        expectedSelectedBg,
        nameColor: nameEl ? getComputedStyle(nameEl).color : null,
        expectedSelectedNameColor,
        hasIndicator: !!indicatorEl,
        hasCheckSvg: !!indicatorSvg,
        indicatorVisible:
          !!indStyle &&
          indStyle.display !== 'none' &&
          indStyle.visibility !== 'hidden' &&
          Number(indStyle.opacity) > 0,
        indicatorWidth: indRect ? Math.round(indRect.width * 100) / 100 : 0,
        indicatorHeight: indRect ? Math.round(indRect.height * 100) / 100 : 0,
        borderLeftWidth: rs.borderLeftWidth,
        borderLeftColor: rs.borderLeftColor,
        innerBorderLeftWidth: os.borderLeftWidth,
        avatarBg: getComputedStyle(av).backgroundColor,
        avatarColor: getComputedStyle(av).color,
      };
    })()`);

    const preHoverSelected = await readSelectedHoverState();
    assert.equal(preHoverSelected.optionId, reopenSelectedId);
    assert.ok(
      preHoverSelected.ariaSelected === "true" || preHoverSelected.dataSelected,
      "V2-F02 target option is genuinely the selected option",
    );
    assert.equal(
      preHoverSelected.roleBg,
      preHoverSelected.expectedSelectedBg,
      "V3-F03 pre-hover selected background must match --color-accent-light",
    );
    assert.equal(
      preHoverSelected.nameColor,
      preHoverSelected.expectedSelectedNameColor,
      "V3-F03 pre-hover selected name color must match --color-accent-text",
    );
    assert.equal(preHoverSelected.hasIndicator, true);
    assert.equal(preHoverSelected.hasCheckSvg, true);
    assert.equal(preHoverSelected.indicatorVisible, true);
    assert.ok(
      preHoverSelected.indicatorWidth > 0 &&
        preHoverSelected.indicatorHeight > 0,
      "V3-F03 selected check indicator has positive visible bounds",
    );

    await moveMouseCenter(selectedOptSelector);
    await delay(100);
    const postHoverSelected = await readSelectedHoverState();
    assert.equal(postHoverSelected.optionId, reopenSelectedId);
    assert.equal(
      postHoverSelected.matchesHover,
      true,
      "V2-F02 pointer must hover the actual selected option",
    );
    assert.ok(
      postHoverSelected.ariaSelected === "true" ||
        postHoverSelected.dataSelected,
      "V2-F02 hovered option remains marked selected",
    );
    assert.equal(
      postHoverSelected.roleBg,
      preHoverSelected.roleBg,
      "V3-F03 selected option background must remain preserved on hover",
    );
    assert.equal(
      postHoverSelected.roleBg,
      postHoverSelected.expectedSelectedBg,
      "V3-F03 post-hover selected background matches --color-accent-light",
    );
    assert.equal(
      postHoverSelected.nameColor,
      preHoverSelected.nameColor,
      "V3-F03 selected customer name color must remain preserved on hover",
    );
    assert.equal(
      postHoverSelected.nameColor,
      postHoverSelected.expectedSelectedNameColor,
      "V3-F03 post-hover selected customer name color matches --color-accent-text",
    );
    assert.equal(postHoverSelected.hasIndicator, true);
    assert.equal(postHoverSelected.hasCheckSvg, true);
    assert.equal(postHoverSelected.indicatorVisible, true);
    assert.ok(
      postHoverSelected.indicatorWidth > 0 &&
        postHoverSelected.indicatorHeight > 0,
      "V3-F03 selected check indicator stays visible on hover",
    );
    assert.equal(postHoverSelected.borderLeftWidth, "0px");
    assert.equal(postHoverSelected.innerBorderLeftWidth, "0px");
    assert.equal(postHoverSelected.avatarBg, "rgb(245, 138, 36)");
    assert.equal(postHoverSelected.avatarColor, "rgb(255, 255, 255)");
    await snap("assignment-selected-option-hover");
    evidence.interactions.selectedOptionHover = {
      status: "PASS",
      selectedId: reopenSelectedId,
      preHoverSelected,
      postHoverSelected,
    };
    recordAcceptance(
      "V2-F02-SELECTED-HOVER",
      "PASS",
      "BROWSER_ASSERTION",
      `Hovered actual selected option (${reopenSelectedId}); verified :hover, preserved --color-accent-light bg & --color-accent-text name, visible ItemIndicator, zero left border stripe, and avatar highlight`,
    );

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
    assert.equal(
      await evaluate(`document.querySelector('dialog')?.open`),
      true,
    );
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
    await clickCenter(
      '[data-fixture-option="00000000-0000-4000-8000-000000000006"]',
    );
    await until(
      `JSON.parse(document.querySelector('[data-assignment-fixture-state]').textContent).selectedId === '00000000-0000-4000-8000-000000000006' && !document.querySelector('[role="listbox"]')`,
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
    assert.equal(
      reopenedState.selectedId,
      null,
      "F09 reopen resets selectedId",
    );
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
    assert.equal(
      loadingGeo.popupText.includes("Đang tải dữ liệu..."),
      true,
      `V2-F08 loading popup must display 'Đang tải dữ liệu...', got: ${loadingGeo.popupText}`,
    );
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

    const showUnfocusedSelection = async (label) => {
      const before = await getFixtureState();
      assert.ok(before.selectedId);
      await until(
        `document.activeElement?.id === "assignment-customer-input"`,
        `${label} initial autofocus`,
      );
      await keyPress("Tab", "Tab", 9, true);
      await until(`!!document.querySelector('[data-fixture-selected]')`, label);
      const after = await getFixtureState();
      assert.equal(after.selectedId, before.selectedId);
      assert.equal(after.pickerOpen, false);
      assert.equal(
        await evaluate(`!!document.activeElement?.closest('dialog[open]')`),
        true,
      );
    };

    // =========================================================================
    // 6. assign-selected (v9 markup + Tab/Shift+Tab containment) & Clear Selection
    // =========================================================================
    await navigateScenario("assign-selected");
    await showUnfocusedSelection("assign-selected");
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

    // V2-F04: 3 independent Tab/Shift+Tab keyboard traversals inside dialog + Space Checkbox toggle
    const classifyActiveStop = async () =>
      evaluate(`(() => {
      const a = document.activeElement;
      const dlg = document.querySelector('dialog');
      const inDialog = !!dlg?.contains(a);
      if (!a) return { inDialog: false, key: 'none' };
      if (a.closest('header') && a.tagName === 'BUTTON') return { inDialog, key: 'header-close' };
      if (a.id === 'assignment-customer-input') return { inDialog, key: 'combobox-input' };
      if (a.getAttribute('aria-label') === 'Xóa lựa chọn') return { inDialog, key: 'clear-selection' };
      if (a.tagName === 'INPUT' && a.type === 'checkbox') return { inDialog, key: 'checkbox' };
      if (a.closest('footer') && a.getAttribute('data-variant') === 'secondary') return { inDialog, key: 'footer-cancel' };
      if (a.closest('footer') && a.type === 'submit') return { inDialog, key: 'footer-submit' };
      return { inDialog, key: a.id || a.getAttribute('aria-label') || a.tagName };
    })()`);

    // Traversal 1: assign-default (disabled Submit skipped, wraps Cancel -> Close)
    await navigateScenario("assign-default");
    await until(
      `!!document.querySelector('dialog')?.open`,
      "V2-F04 traversal 1",
    );
    await evaluate(
      `document.querySelector('dialog header button').focus(); true;`,
    );
    const t1Forward = [];
    for (let i = 0; i < 4; i++) {
      const stop = await classifyActiveStop();
      assert.equal(stop.inDialog, true, "T1 focus stayed in dialog");
      t1Forward.push(stop.key);
      await keyPress("Tab", "Tab", 9);
    }
    assert.deepEqual(t1Forward, [
      "header-close",
      "combobox-input",
      "footer-cancel",
      "header-close",
    ]);
    assert.equal(
      t1Forward.includes("footer-submit"),
      false,
      "disabled Submit skipped",
    );

    // Traversal 2: assign-selected (enabled Submit reachable -> Shift+Tab -> Clear -> disabled Submit skipped)
    await navigateScenario("assign-selected");
    await showUnfocusedSelection("V2-F04 traversal 2");
    await evaluate(
      `document.querySelector('dialog header button').focus(); true;`,
    );
    const t2Forward = [];
    for (let i = 0; i < 6; i++) {
      const stop = await classifyActiveStop();
      assert.equal(stop.inDialog, true, "T2 focus stayed in dialog");
      t2Forward.push(stop.key);
      if (i < 5) {
        await keyPress("Tab", "Tab", 9);
      }
    }
    assert.deepEqual(t2Forward, [
      "header-close",
      "combobox-input",
      "clear-selection",
      "footer-cancel",
      "footer-submit",
      "header-close",
    ]);
    await keyPress("Tab", "Tab", 9, true);
    assert.equal((await classifyActiveStop()).key, "footer-submit");
    await keyPress("Tab", "Tab", 9, true);
    assert.equal((await classifyActiveStop()).key, "footer-cancel");
    await clickCenter('button[aria-label="Xóa lựa chọn"]');
    await until(
      `document.querySelector('dialog footer button[type="submit"]').disabled === true`,
      "ACT09 clear disables submit",
    );
    await evaluate(
      `document.querySelector('#assignment-customer-input').focus(); true;`,
    );
    await keyPress("Tab", "Tab", 9);
    assert.equal(
      (await classifyActiveStop()).key,
      "footer-cancel",
      "cleared Submit skipped",
    );
    await keyPress("Tab", "Tab", 9);
    assert.equal((await classifyActiveStop()).key, "header-close");

    // Traversal 3: reassign-unconfirmed (Tab to Checkbox -> actual Space toggle -> Tab Submit -> Shift+Tab)
    await navigateScenario("reassign-unconfirmed");
    await until(
      `!!document.querySelector('dialog input[type="checkbox"]')`,
      "V2-F04 traversal 3",
    );
    await evaluate(
      `document.querySelector('dialog header button').focus(); true;`,
    );
    const t3PreSpace = [];
    for (let i = 0; i < 4; i++) {
      const stop = await classifyActiveStop();
      assert.equal(stop.inDialog, true);
      t3PreSpace.push(stop.key);
      if (stop.key !== "checkbox") {
        await keyPress("Tab", "Tab", 9);
      }
    }
    assert.deepEqual(t3PreSpace, [
      "header-close",
      "combobox-input",
      "clear-selection",
      "checkbox",
    ]);
    await keyPress(" ", "Space", 32);
    await until(
      `(() => { const s = JSON.parse(document.querySelector('[data-assignment-fixture-state]').textContent); return document.querySelector('dialog input[type="checkbox"]').checked === true && !!s.confirmation && document.querySelector('dialog footer button[type="submit"]').disabled === false; })()`,
      "V2-F04 Space key toggles checkbox & enables Submit",
    );
    const t3PostSpaceForward = [];
    for (let i = 0; i < 2; i++) {
      await keyPress("Tab", "Tab", 9);
      t3PostSpaceForward.push((await classifyActiveStop()).key);
    }
    assert.deepEqual(t3PostSpaceForward, ["footer-cancel", "footer-submit"]);
    await keyPress("Tab", "Tab", 9, true);
    assert.equal((await classifyActiveStop()).key, "footer-cancel");
    await keyPress("Tab", "Tab", 9, true);
    assert.equal((await classifyActiveStop()).key, "checkbox");

    evidence.interactions.tabContainment = {
      status: "PASS",
      t1Forward,
      t2Forward,
      t3PreSpace,
      t3PostSpaceForward,
      checkboxToggledBySpace: true,
    };
    recordAcceptance(
      "ACT09-INT04",
      "PASS",
      "BROWSER_ASSERTION",
      "Native Tab/Shift+Tab cycle & Clear Selection verified",
    );
    recordAcceptance(
      "V2-F04-KEYBOARD-TRAVERSAL",
      "PASS",
      "BROWSER_ASSERTION",
      "3 independent Tab/Shift+Tab traversals (assign-default, assign-selected+clear, reassign-unconfirmed+Space toggle) verified",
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
      hasRawUuid: dlg.textContent.includes('00000000-0000-4000-8000-000000000001'),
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

    // V2-F06: Consistent confirmed -> Inconsistent projection (resets confirmation, disables checkbox & submit, hides comparison, shows alert) -> Restore consistent (stays null!) -> Re-confirm
    await navigateScenario("reassign-unconfirmed");
    await until(
      `!!document.querySelector('dialog input[type="checkbox"]')`,
      "V2-F06 start reassign-unconfirmed",
    );
    await clickCenter('dialog input[type="checkbox"]');
    await until(
      `!!JSON.parse(document.querySelector('[data-assignment-fixture-state]').textContent).confirmation && document.querySelector('dialog footer button[type="submit"]').disabled === false`,
      "V2-F06 confirmed before inconsistent toggle",
    );
    await evaluate(
      `document.querySelector('#fixture-toggle-inconsistent').click(); true;`,
    );
    await until(
      `!!document.querySelector('[data-customer-projection="inconsistent"]')`,
      "V2-F06 switched to inconsistent projection",
    );
    const v2f06InconsistentState = await evaluate(`(() => {
    const dlg = document.querySelector('dialog');
    const st = JSON.parse(document.querySelector('[data-assignment-fixture-state]').textContent);
    const cb = dlg.querySelector('input[type="checkbox"]');
    return {
      confirmation: st.confirmation,
      alertCount: dlg.querySelectorAll('[role="alert"]').length,
      hasComparison: !!dlg.querySelector('[class*="comparisonCard"]'),
      hasCheckbox: !!cb,
      checkboxDisabled: cb ? cb.disabled : null,
      submitDisabled: dlg.querySelector('footer button[type="submit"]').disabled,
    };
  })()`);
    assert.equal(v2f06InconsistentState.confirmation, null);
    assert.equal(v2f06InconsistentState.alertCount, 1);
    assert.equal(v2f06InconsistentState.hasComparison, false);
    assert.ok(
      !v2f06InconsistentState.hasCheckbox ||
        v2f06InconsistentState.checkboxDisabled === true,
    );
    assert.equal(v2f06InconsistentState.submitDisabled, true);

    await evaluate(
      `document.querySelector('#fixture-toggle-inconsistent').click(); true;`,
    );
    await until(
      `!document.querySelector('[data-customer-projection="inconsistent"]')`,
      "V2-F06 restored consistent projection",
    );
    const v2f06Restored = await getFixtureState();
    assert.equal(
      v2f06Restored.confirmation,
      null,
      "V2-F06 restored confirmation remains null",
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
    await clickCenter('dialog input[type="checkbox"]');
    await until(
      `document.querySelector('dialog input[type="checkbox"]').checked === true && document.querySelector('dialog footer button[type="submit"]').disabled === false`,
      "V2-F06 re-confirm enables submit",
    );
    evidence.interactions.inconsistentProjectionReset = v2f06InconsistentState;
    recordAcceptance(
      "V2-F06-INCONSISTENT-RESET",
      "PASS",
      "BROWSER_ASSERTION",
      "Confirmed -> inconsistent disables submit/hides comparison/clears confirmation -> restore keeps null -> re-confirm enables submit",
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
    assert.equal(
      await evaluate(`document.querySelector('dialog')?.open`),
      true,
    );
    await keyPress("Escape", "Escape", 27);
    await delay(60);
    assert.equal(
      await evaluate(`document.querySelector('dialog')?.open`),
      true,
    );
    await snap("assignment-submitting");

    await navigateScenario("assign-error-submit");
    await until(
      `!!document.querySelector('dialog [role="alert"]')`,
      "assign-error-submit alert",
    );
    await snap("assignment-error");

    // Reassign states & B confirmed -> C -> B stays null
    await navigateScenario("reassign-default");
    await until(
      `!!document.querySelector('dialog[open] [data-assignment-mode="reassign"] #assignment-customer-input')`,
      "reassign-default editor",
    );
    assert.equal(
      await evaluate(
        `!!document.querySelector('dialog[open] [role="note"], dialog[open] [role="alert"]')`,
      ),
      false,
    );
    const reassignShell = await evaluate(
      `(${readDialogShell})(document.querySelector('dialog[open]'), document.querySelector('dialog[open] header'))`,
    );
    assertDialogShell(reassignShell);
    assert.equal(reassignShell.width, 520);
    evidence.computed.reassignShell = reassignShell;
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
      `!!document.querySelector('[data-fixture-option="00000000-0000-4000-8000-000000000003"]')`,
      "reopen for 00000000-0000-4000-8000-000000000003",
    );
    await clickCenter(
      '[data-fixture-option="00000000-0000-4000-8000-000000000003"]',
    );
    await until(
      `JSON.parse(document.querySelector('[data-assignment-fixture-state]').textContent).confirmation === null && document.querySelector('dialog input[type="checkbox"]').checked === false`,
      "B -> C clears confirmation",
    );
    await clickCenter("#assignment-customer-input");
    await until(
      `!!document.querySelector('[data-fixture-option="00000000-0000-4000-8000-000000000002"]')`,
      "reopen for 00000000-0000-4000-8000-000000000002",
    );
    await clickCenter(
      '[data-fixture-option="00000000-0000-4000-8000-000000000002"]',
    );
    await until(
      `JSON.parse(document.querySelector('[data-assignment-fixture-state]').textContent).selectedId === '00000000-0000-4000-8000-000000000002' && !document.querySelector('[role="listbox"]')`,
      "reselected 00000000-0000-4000-8000-000000000002",
    );
    const afterBackToB = await getFixtureState();
    assert.equal(
      afterBackToB.selectedId,
      "00000000-0000-4000-8000-000000000002",
    );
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
    await showUnfocusedSelection("long-content selected presentation");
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

    // V2-F03: Rich Selected Presentation Matrix across 1440x900, 390x844, 375x812
    const selectedMatrixCases = [
      {
        vw: 1440,
        vh: 900,
        mobile: false,
        scenario: "assign-selected",
        expectNormalCode: true,
        hasPhone: true,
      },
      {
        vw: 1440,
        vh: 900,
        mobile: false,
        scenario: "assign-selected-long-name",
        expectNormalCode: true,
        hasPhone: true,
      },
      {
        vw: 1440,
        vh: 900,
        mobile: false,
        scenario: "assign-selected-long-customer",
        expectNormalCode: false,
        hasPhone: true,
      },
      {
        vw: 1440,
        vh: 900,
        mobile: false,
        scenario: "assign-selected-no-phone",
        expectNormalCode: true,
        hasPhone: false,
      },
      {
        vw: 390,
        vh: 844,
        mobile: true,
        scenario: "assign-selected",
        expectNormalCode: true,
        hasPhone: true,
      },
      {
        vw: 390,
        vh: 844,
        mobile: true,
        scenario: "assign-selected-long-name",
        expectNormalCode: true,
        hasPhone: true,
        snapName: "assignment-selected-long-390",
      },
      {
        vw: 390,
        vh: 844,
        mobile: true,
        scenario: "assign-selected-long-customer",
        expectNormalCode: false,
        hasPhone: true,
      },
      {
        vw: 390,
        vh: 844,
        mobile: true,
        scenario: "assign-selected-no-phone",
        expectNormalCode: true,
        hasPhone: false,
      },
      {
        vw: 375,
        vh: 812,
        mobile: true,
        scenario: "assign-selected",
        expectNormalCode: true,
        hasPhone: true,
        snapName: "assignment-selected-narrow",
      },
      {
        vw: 375,
        vh: 812,
        mobile: true,
        scenario: "assign-selected-long-name",
        expectNormalCode: true,
        hasPhone: true,
        snapName: "assignment-selected-long-375",
      },
      {
        vw: 375,
        vh: 812,
        mobile: true,
        scenario: "assign-selected-long-customer",
        expectNormalCode: false,
        hasPhone: true,
      },
      {
        vw: 375,
        vh: 812,
        mobile: true,
        scenario: "assign-selected-no-phone",
        expectNormalCode: true,
        hasPhone: false,
      },
    ];
    const selectedMatrixResults = [];
    for (const tc of selectedMatrixCases) {
      await setViewport(tc.vw, tc.vh, tc.mobile);
      await navigateScenario(tc.scenario);
      await showUnfocusedSelection(`V2-F03 ${tc.vw}x${tc.vh} ${tc.scenario}`);
      const m = await evaluate(`(() => {
      const dlg = document.querySelector('dialog');
      const host = dlg.querySelector('[class*="selectorHost"]');
      const group = dlg.querySelector('#assignment-customer-input')?.closest('[role="group"]');
      const sel = dlg.querySelector('[data-fixture-selected]');
      const av = sel.querySelector('span');
      const textWrap = sel.querySelector('[class*="selectedText"]');
      const nameEl = sel.querySelector('[data-fixture-selected-name]');
      const codeEl = sel.querySelector('[data-fixture-selected-code]');
      const phoneEl = sel.querySelector('[data-fixture-selected-phone]');
      const sepCount = sel.querySelectorAll('[class*="metadataSeparator"]').length;
      const clearBtn = dlg.querySelector('button[aria-label="Xóa lựa chọn"]');
      const triggerBtn = dlg.querySelector('button[aria-label*="Khách hàng cần liên kết"]');
      const hr = host.getBoundingClientRect();
      const gr = group.getBoundingClientRect();
      const avr = av.getBoundingClientRect();
      const sr = sel.getBoundingClientRect();
      const tr = textWrap.getBoundingClientRect();
      const nr = nameEl.getBoundingClientRect();
      const cr = codeEl.getBoundingClientRect();
      const cbr = clearBtn ? clearBtn.getBoundingClientRect() : null;
      const tbr = triggerBtn ? triggerBtn.getBoundingClientRect() : null;
      return {
        hostWidth: Math.round(hr.width * 100) / 100,
        hostLeft: Math.round(hr.left * 100) / 100,
        hostRight: Math.round(hr.right * 100) / 100,
        groupHeight: Math.round(gr.height * 100) / 100,
        avatarSize: [Math.round(avr.width), Math.round(avr.height)],
        identityWidth: Math.round(sr.width),
        textLeft: Math.round(tr.left * 100) / 100,
        textWidth: Math.round(tr.width),
        textRight: Math.round(tr.right * 100) / 100,
        nameWidth: Math.round(nr.width),
        nameClientWidth: nameEl.clientWidth,
        nameScrollWidth: nameEl.scrollWidth,
        codeLeft: Math.round(cr.left * 100) / 100,
        codeRight: Math.round(cr.right * 100) / 100,
        codeClientWidth: codeEl.clientWidth,
        codeScrollWidth: codeEl.scrollWidth,
        codeText: codeEl.textContent?.trim() ?? '',
        hasClearBtn: !!clearBtn,
        clearLeft: cbr ? Math.round(cbr.left * 100) / 100 : null,
        clearRight: cbr ? Math.round(cbr.right * 100) / 100 : null,
        clearSize: cbr ? [Math.round(cbr.width), Math.round(cbr.height)] : null,
        hasTriggerBtn: !!triggerBtn,
        triggerLeft: tbr ? Math.round(tbr.left * 100) / 100 : null,
        triggerSize: tbr ? [Math.round(tbr.width), Math.round(tbr.height)] : null,
        hasPhoneEl: !!phoneEl,
        phoneDisplay: phoneEl ? getComputedStyle(phoneEl).display : null,
        sepCount,
        overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      };
    })()`);
      assert.equal(
        m.overflowX,
        false,
        `V2-F03 no horizontal overflow (${tc.vw}x${tc.vh} ${tc.scenario})`,
      );
      assert.equal(
        m.groupHeight,
        36,
        `V3-F04 input group retains 36px height (${tc.vw}x${tc.vh} ${tc.scenario})`,
      );
      assert.deepEqual(
        m.avatarSize,
        [20, 20],
        `V3-F04 selected avatar retains 20x20 (${tc.vw}x${tc.vh} ${tc.scenario})`,
      );
      assert.ok(
        m.nameWidth > 0,
        `V2-F03 name visible (${tc.vw}x${tc.vh} ${tc.scenario})`,
      );
      assert.ok(
        m.codeClientWidth > 0,
        `V2-F03 code visible (${tc.vw}x${tc.vh} ${tc.scenario})`,
      );
      assert.ok(
        m.codeLeft >= m.textLeft - 1,
        `V3-F04 customer code clipped on left (${tc.vw}x${tc.vh} ${tc.scenario}): codeLeft=${m.codeLeft} textLeft=${m.textLeft}`,
      );
      assert.ok(
        m.codeRight <= m.textRight + 1,
        `Customer code exceeds its text container (${tc.vw}x${tc.vh} ${tc.scenario}): codeRight=${m.codeRight} textRight=${m.textRight}`,
      );
      if (m.hasClearBtn) {
        assert.ok(
          m.textRight <= m.clearLeft + 1,
          `V2-F03 selected text must not collide with clear button (${tc.vw}x${tc.vh} ${tc.scenario})`,
        );
        assert.ok(
          m.codeRight <= m.clearLeft + 1,
          `Customer code overlaps clear control (${tc.vw}x${tc.vh} ${tc.scenario})`,
        );
      }
      if (m.hasTriggerBtn) {
        assert.ok(
          m.codeRight <= m.triggerLeft + 1,
          `Customer code overlaps trigger (${tc.vw}x${tc.vh} ${tc.scenario})`,
        );
        if (m.hasClearBtn) {
          assert.ok(
            m.clearRight <= m.triggerLeft + 1,
            `V2-F03 clear & trigger buttons must not overlap (${tc.vw}x${tc.vh} ${tc.scenario})`,
          );
        }
      }
      if (tc.expectNormalCode) {
        assert.ok(
          m.codeScrollWidth <= m.codeClientWidth + 1,
          `V2-F03 normal customer code must not truncate (${tc.vw}x${tc.vh} ${tc.scenario}): scrollWidth=${m.codeScrollWidth} clientWidth=${m.codeClientWidth}`,
        );
        if (tc.scenario === "assign-selected-long-name" && tc.vw <= 390) {
          assert.ok(
            m.nameScrollWidth > m.nameClientWidth,
            `V3-F04 long customer name must ellipsize smoothly at ${tc.vw}x${tc.vh}`,
          );
        }
      } else {
        assert.ok(
          m.codeText.includes(
            "KH-2026-ENTERPRISE-EXTENDED-CODE-998877665544332211",
          ),
          `V3-F04 exceptional long code remains present in DOM (${tc.vw}x${tc.vh} ${tc.scenario})`,
        );
      }
      if (!tc.hasPhone) {
        assert.equal(
          m.hasPhoneEl,
          false,
          "V2-F03 no-phone omits selectedPhone element",
        );
        assert.equal(m.sepCount, 0, "V2-F03 no-phone omits dangling separator");
      } else if (m.hostWidth <= 340) {
        assert.equal(
          m.phoneDisplay,
          "none",
          `V2-F03 container query hides selectedPhone <= 340px (${tc.vw}x${tc.vh} ${tc.scenario})`,
        );
      } else {
        assert.notEqual(
          m.phoneDisplay,
          "none",
          `V2-F03 desktop shows selectedPhone (${tc.vw}x${tc.vh} ${tc.scenario})`,
        );
      }
      if (tc.snapName) {
        await snap(tc.snapName);
      }
      selectedMatrixResults.push({
        viewport: `${tc.vw}x${tc.vh}`,
        scenario: tc.scenario,
        ...m,
      });
    }
    evidence.computed.selectedMatrix = selectedMatrixResults;
    evidence.computed.narrowSelected = selectedMatrixResults.find(
      (r) => r.viewport === "375x812" && r.scenario === "assign-selected",
    );
    recordAcceptance(
      "V2-F03-SELECTED-MATRIX",
      "PASS",
      "BROWSER_ASSERTION",
      `Verified ${selectedMatrixResults.length} rich-selected geometry combinations across 1440x900, 390x844, 375x812`,
    );

    // 390x844 assign-open mobile + 390x420 assign-open upward flip + 390x420 F04 full reassign scroll
    for (const [vw, vh, snapName] of [
      [390, 844, "assignment-mobile"],
      [390, 420, "assignment-short-viewport"],
    ]) {
      await setViewport(vw, vh, true);
      await navigateScenario("assign-open");
      await until(
        `!!document.querySelector('dialog')?.open`,
        `${vw}x${vh} open`,
      );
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
      assertDialogShell(
        await evaluate(
          `(${readDialogShell})(document.querySelector('dialog[open]'), document.querySelector('dialog[open] header'))`,
        ),
      );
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
      bodyTop: Math.round(body.getBoundingClientRect().top),
      bodyBottom: Math.round(body.getBoundingClientRect().bottom),
      bodyClientHeight: body.clientHeight,
      bodyScrollHeight: body.scrollHeight,
      footerOutsideBody: footerRegion && footer.closest('[class*="body"]') === null,
      footerTopBefore: Math.round(fr.top),
      footerBottomBefore: Math.round(fr.bottom),
      cancelLeft: Math.round(cancel.left),
      cancelTop: Math.round(cancel.top),
      cancelBottom: Math.round(cancel.bottom),
      cancelHeight: Math.round(cancel.height),
      submitRight: Math.round(submit.right),
      submitTop: Math.round(submit.top),
      submitBottom: Math.round(submit.bottom),
      submitHeight: Math.round(submit.height),
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    };
  })()`);
    assert.equal(scrollMetricsBefore.overflowX, false);
    assert.equal(scrollMetricsBefore.footerOutsideBody, true);
    assert.ok(
      scrollMetricsBefore.bodyScrollHeight >
        scrollMetricsBefore.bodyClientHeight,
      "F04 short viewport body scrolls",
    );
    assert.ok(
      scrollMetricsBefore.headerTop >= 0,
      "V2-F05 header within viewport",
    );
    assert.ok(
      scrollMetricsBefore.headerBottom <= scrollMetricsBefore.footerTopBefore,
    );
    assert.ok(
      scrollMetricsBefore.bodyBottom <= scrollMetricsBefore.footerTopBefore + 1,
    );
    assert.ok(scrollMetricsBefore.cancelHeight >= 36);
    assert.ok(scrollMetricsBefore.submitHeight >= 36);
    assert.ok(scrollMetricsBefore.cancelLeft >= 0);
    assert.ok(
      scrollMetricsBefore.submitRight <= scrollMetricsBefore.viewportWidth,
    );
    assert.ok(
      scrollMetricsBefore.cancelTop >= scrollMetricsBefore.footerTopBefore,
    );
    assert.ok(
      scrollMetricsBefore.submitTop >= scrollMetricsBefore.footerTopBefore,
    );
    assert.ok(
      scrollMetricsBefore.footerBottomBefore <=
        scrollMetricsBefore.viewportHeight,
    );

    // Scroll body to max -> footer must remain stationary + checkbox visibly above footer + hit-testing & real Submit/Cancel click!
    const footerAfterScroll = await evaluate(`(() => {
    const body = document.querySelector('dialog [class*="body"]');
    body.scrollTop = body.scrollHeight;
    const footer = document.querySelector('dialog footer');
    const fr = footer.getBoundingClientRect();
    const cb = document.querySelector('dialog input[type="checkbox"]').getBoundingClientRect();
    const cancelBtn = footer.querySelector('button[data-variant="secondary"]');
    const submitBtn = footer.querySelector('button[type="submit"]');
    const cr = cancelBtn.getBoundingClientRect();
    const sr = submitBtn.getBoundingClientRect();
    const cancelHit = document.elementFromPoint(cr.left + cr.width / 2, cr.top + cr.height / 2);
    const submitHit = document.elementFromPoint(sr.left + sr.width / 2, sr.top + sr.height / 2);
    return {
      bodyScrollTop: body.scrollTop,
      footerTopAfter: Math.round(fr.top),
      footerBottomAfter: Math.round(fr.bottom),
      cbTop: Math.round(cb.top),
      cbBottom: Math.round(cb.bottom),
      cbVisibleAboveFooter: cb.top >= body.getBoundingClientRect().top - 1 && cb.bottom <= fr.top + 2,
      cancelHitMatches: cancelHit?.closest('button') === cancelBtn,
      submitHitMatches: submitHit?.closest('button') === submitBtn,
      submitDisabledInitially: submitBtn.disabled,
    };
  })()`);
    assert.ok(footerAfterScroll.bodyScrollTop > 0);
    assert.ok(
      Math.abs(
        footerAfterScroll.footerTopAfter - scrollMetricsBefore.footerTopBefore,
      ) <= 1,
      "F04 footer remains fixed while body scrolls",
    );
    assert.equal(
      footerAfterScroll.cbVisibleAboveFooter,
      true,
      "V2-F05 scrolled checkbox must sit cleanly inside body bounds above footer",
    );
    assert.equal(
      footerAfterScroll.cancelHitMatches,
      true,
      "V2-F05 elementFromPoint at Cancel center must hit Cancel button",
    );
    assert.equal(
      footerAfterScroll.submitHitMatches,
      true,
      "V2-F05 elementFromPoint at Submit center must hit Submit button",
    );
    assert.equal(footerAfterScroll.submitDisabledInitially, false);
    await snap("reassignment-short-viewport");

    // Actual Submit click while scrolled at 390x420 -> increments submitCount, then uncheck + Cancel click closes modal
    await clickCenter('dialog footer button[type="submit"]');
    await until(
      `JSON.parse(document.querySelector('[data-assignment-fixture-state]').textContent).submitCount === 1`,
      "V2-F05 actual Submit click succeeds on short viewport",
    );
    await clickCenter('dialog input[type="checkbox"]');
    await until(
      `document.querySelector('dialog input[type="checkbox"]').checked === false && document.querySelector('dialog footer button[type="submit"]').disabled === true`,
      "F04 checkbox interactive in scrolled short viewport",
    );
    await clickCenter('dialog footer button[data-variant="secondary"]');
    await until(
      `!document.querySelector('dialog')?.open && JSON.parse(document.querySelector('[data-assignment-fixture-state]').textContent).dismissCount === 1`,
      "V2-F05 actual Cancel click dismisses short viewport dialog",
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
    recordAcceptance(
      "V2-F05-SHORT-VIEWPORT-ACTIONS",
      "PASS",
      "BROWSER_ASSERTION",
      "390x420 full bounds, cbVisibleAboveFooter, elementFromPoint hit-testing, and real Submit/Cancel clicks verified",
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
    evidence.computed.detailCascadeOrder = await readCascadeOrder("detail");
    assertCascadeOrder(
      evidence.computed.compactCascadeOrder,
      520,
      "rgb(203, 213, 225)",
    );
    assertCascadeOrder(evidence.computed.detailCascadeOrder, 860);
    assert.ok(detailGeo.headingText.includes("SF294810293"));
    assert.equal(detailGeo.summaryPresent, true);
    assert.equal(detailGeo.bodyOverflowY, "auto");
    assert.ok(detailGeo.closeButtonCount >= 2);
    await snap("detail-modal-regression");

    // Close detail modal and confirm focus return
    await keyPress("Escape", "Escape", 27);
    await until(
      `!document.querySelector('dialog')?.open`,
      "detail modal closed",
    );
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
    assert.deepEqual(
      Object.keys(evidence.acceptance).sort(),
      [
        ...REQUIRED_BROWSER_EVIDENCE,
        "MANUAL-MOBILE-VKB",
        "MANUAL-SCREEN-READER",
      ].sort(),
      "The fixture matrix contains browser assertions, provenance and manual disclosures",
    );

    evidence.screenshots = [...capturedScreenshots].sort();
    evidence.consoleErrorCount = consoleErrors.length;
    assert.deepEqual(runtimeErrors, [], "Zero runtime exceptions");
    assert.deepEqual(
      consoleErrors,
      [],
      "Zero console errors (including Base UI Combobox.Label contract)",
    );

    // V2-F08: Strict completeness validator over REQUIRED_BROWSER_EVIDENCE before emitting PASS
    for (const requiredId of REQUIRED_BROWSER_EVIDENCE) {
      const entry = evidence.acceptance[requiredId];
      assert.ok(
        entry,
        `Missing required browser acceptance evidence ID: ${requiredId}`,
      );
      assert.equal(
        entry.status,
        "PASS",
        `Required browser acceptance ID ${requiredId} must have status PASS (got ${entry?.status})`,
      );
    }

    await writeFile(
      join(outputDir, "evidence.json"),
      JSON.stringify(evidence, null, 2),
    );

    // V2-F09: Emit human-readable acceptance-matrix.md generated strictly from evidence.json
    const matrixLines = [
      "# NEXORA-080 Task 01 v4 Browser Acceptance Matrix",
      "",
      `- **Design Revision**: \`${evidence.provenance.designRevision}\``,
      `- **Tested Commit**: \`${evidence.provenance.testedCommitHead}\``,
      `- **Dirty Worktree**: \`${String(evidence.provenance.dirtyWorktree)}\``,
      `- **Bundle SHA-256**: \`${buildProvenance.bundleSha256}\``,
      `- **HTML SHA-256**: \`${buildProvenance.htmlSha256}\``,
      `- **Font SHA-256**: \`${buildProvenance.fontSha256}\``,
      `- **Browser**: ${evidence.provenance.browser}`,
      `- **Console Errors**: ${evidence.consoleErrorCount}`,
      `- **Screenshots**: ${evidence.screenshots.length}`,
      "- **Scope**: Chromium assignment fixture. Hosted workflow and upload results are recorded by GitHub Actions.",
      "",
      "| Acceptance ID | Status | Evidence Type | Detail |",
      "| --- | --- | --- | --- |",
      ...Object.entries(evidence.acceptance).map(
        ([id, row]) =>
          `| \`${id}\` | ${row.status} | ${row.type} | ${String(row.detail).replace(/\|/g, "\\|")} |`,
      ),
      "",
      "## Screenshots",
      "",
      ...evidence.screenshots.map((file) => `- \`${file}\``),
      "",
    ];
    await writeFile(
      join(outputDir, "acceptance-matrix.md"),
      `${matrixLines.join("\n")}`,
    );

    console.log(
      "CUSTOMER_ASSIGNMENT_MODAL_ACCEPTANCE_PASS",
      JSON.stringify({
        screenshots: evidence.screenshots.length,
        acceptanceKeys: Object.keys(evidence.acceptance).length,
        requiredPassed: REQUIRED_BROWSER_EVIDENCE.length,
        requiredSummary: `${REQUIRED_BROWSER_EVIDENCE.length}/${REQUIRED_BROWSER_EVIDENCE.length} required browser evidence entries PASS`,
        consoleErrorCount: evidence.consoleErrorCount,
        dirtyWorktree,
        headSha,
      }),
    );
    return evidence;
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
}

const isMainModule =
  Boolean(process.argv[1]) &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMainModule) {
  await runCustomerAssignmentModalChecks();
}
