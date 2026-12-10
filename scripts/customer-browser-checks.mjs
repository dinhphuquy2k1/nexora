import { verifyCustomerListPresentation } from "./customer-list-presentation-checks.mjs";
import {
  listKey,
  listFrames,
  verifyListPresentation,
  verifyEmptyViewport,
} from "./list-presentation-checks.mjs";
import { verifySearchInputGeometry } from "./search-input-checks.mjs";
// Extends the existing authenticated CDP session. Only owned disposable fixtures.
import {
  verifyWorkspaceGeometry,
  verifyCustomerTableGeometry,
  verifyCustomerDetailGeometry,
  verifyMainFocusOutlineContract,
} from "./workspace-geometry-checks.mjs";
import {
  verifyCustomerControls,
  verifyCustomerStatusContrast,
} from "./customer-control-checks.mjs";
import {
  verifyCustomerReadRaces,
  verifyCustomerPower,
  dismissCustomerToasts,
} from "./customer-read-races.mjs";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { M1_VIEWPORTS } from "./m1-visual-checks.mjs";
// CDP returnByValue must never serialize a React-owned DOM node/circular Fiber.
export function customerPredicate(expression) {
  return `Boolean(${expression})`;
}
export function customerFieldSelector(name, inDialog) {
  return `${inDialog ? "dialog[open] " : ""}[name=${JSON.stringify(name)}]`;
}
export async function verifyCustomerCreateLayout({ send, evaluate, capture }) {
  const measurements = [];
  for (const [width, height] of [
    [1440, 900],
    [1366, 768],
    [601, 650],
    [600, 650],
    [580, 650],
    [390, 844],
    [375, 667],
    [390, 420],
  ]) {
    await send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await listFrames(evaluate);
    const measure = await evaluate(`(() => {
      const dialog=document.querySelector('dialog[open]');
      const header=dialog.querySelector('header'), footer=dialog.querySelector('footer');
      const body=dialog.querySelector('[data-customer-form-body]');
      const bounds=element=>element.getBoundingClientRect();
      const inside=element=>{
        const {top,left,bottom,right,width,height}=bounds(element);
        return width>0&&height>0&&left>=-0.5&&top>=-0.5&&right<=innerWidth+0.5&&bottom<=innerHeight+0.5;
      };
      const buttons=[...footer.querySelectorAll('button:not([hidden])')];
      const field=dialog.querySelector('input[name=name]');
      const control=getComputedStyle(field);
      const initial=[bounds(header).top,bounds(footer).bottom], scrollTop=body.scrollTop;
      body.scrollTop=0;
      body.scrollTop=body.scrollHeight;
      const bodyScroll=body.scrollTop;
      const stationary=initial[0]===bounds(header).top&&initial[1]===bounds(footer).bottom;
      body.scrollTop=scrollTop;
      return {
        panelWidth:bounds(dialog).width, right:bounds(dialog).right, headerHeight:bounds(header).height,
        headerPadding:getComputedStyle(header).paddingLeft,
        inside:inside(header)&&inside(footer)&&buttons.every(button=>inside(button)&&!button.disabled),
        visibleActions:buttons.map(button=>button.textContent.trim()),
        bodyPadding:getComputedStyle(body).paddingInlineStart,
        horizontalOverflow:body.scrollWidth>body.clientWidth || document.documentElement.scrollWidth>innerWidth,
        controlHeight:bounds(field).height, controlFont:control.fontSize, controlRadius:control.borderRadius,
        bodyScroll, stationary,
      };
    })()`);
    assert.equal(measure.panelWidth, Math.min(580, width));
    assert.equal(measure.right, width);
    const padding = width <= 600 ? "16px" : "20px";
    assert.equal(measure.headerPadding, padding);
    assert.equal(measure.bodyPadding, padding);
    assert.equal(measure.horizontalOverflow, false);
    assert.equal(measure.controlHeight, 36);
    assert.equal(measure.controlFont, "14px");
    assert.equal(measure.controlRadius, "8px");
    assert.ok(
      measure.inside && measure.stationary,
      "header and actions stay visible while body scrolls",
    );
    assert.deepEqual(measure.visibleActions, ["Hủy", "Tạo khách hàng"]);
    if (height <= 420) assert.ok(measure.bodyScroll > 0);
    measurements.push({
      viewportWidth: width,
      viewportHeight: height,
      ...measure,
      ...(await capture?.(width, height)),
    });
  }
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  const header = await evaluate(`(() => {
    const header = document.querySelector('dialog[open] header');
    const title = header.querySelector('h2');
    const icon = header.querySelector('span');
    const brandSample = document.createElement('span');
    brandSample.style.color = 'var(--color-primary)';
    header.append(brandSample);
    try {
      const primary=getComputedStyle(brandSample).color;
      brandSample.style.color='var(--color-accent)';
      return {
        background: getComputedStyle(header).backgroundColor,
        iconBackground:getComputedStyle(icon).backgroundColor,
        accent:getComputedStyle(brandSample).color,
        primary,
        title: getComputedStyle(title).color,
        headerText: getComputedStyle(header).color,
      };
    } finally {
      brandSample.remove();
    }
  })()`);
  assert.equal(
    header.background,
    header.primary,
    "Create header uses the primary theme color",
  );
  assert.equal(
    header.title,
    header.headerText,
    "Create title uses the header foreground color",
  );
  assert.equal(header.iconBackground, header.accent);
  return measurements;
}

export async function verifyCustomerEditGeometry({ evaluate }) {
  const value = await evaluate(`(() => {
    const dialog=document.querySelector('dialog[open]'), header=dialog.querySelector('header'), footer=dialog.querySelector('footer');
    const body=dialog.querySelector('[data-customer-form-body]'), field=dialog.querySelector('input[name=name]');
    const bounds=e=>e.getBoundingClientRect();
    const before=[bounds(header).top,bounds(footer).bottom], position=body.scrollTop;
    body.scrollTop=body.scrollHeight;
    const after=[bounds(header).top,bounds(footer).bottom], scroll=body.scrollTop;
    body.scrollTop=position;
    const radio=dialog.querySelector('input[name=status]:checked');
    const choices=Array.from(dialog.querySelectorAll('input[name=status]'),input=>{
      const label=input.closest('label');
      return {status:input.value,height:bounds(label).height,radius:getComputedStyle(label).borderRadius};
    });
    const style=getComputedStyle(field);
    return {viewport:innerWidth,viewportHeight:innerHeight,width:bounds(dialog).width,right:bounds(dialog).right,header:bounds(header).height,
      footer:bounds(footer).height,anchors:after,stationary:before.every((item,i)=>item===after[i]),
      scroll,overflow:body.scrollWidth>body.clientWidth,control:bounds(field).height,font:style.fontSize,radius:style.borderRadius,
      choices,selected:radio.value,
      headerColor:getComputedStyle(header).backgroundColor};
  })()`);
  assert.equal(value.width, Math.min(580, value.viewport));
  assert.equal(value.right, value.viewport);
  assert.equal(value.overflow, false);
  assert.equal(value.stationary, true);
  assert.equal(value.anchors[0], 0);
  assert.equal(value.anchors[1], value.viewportHeight);
  if (value.viewportHeight <= 420) assert.ok(value.scroll > 0);
  assert.equal(value.control, 36);
  assert.equal(value.font, "14px");
  assert.equal(value.radius, "8px");
  assert.equal(value.choices.length, 2);
  for (const choice of value.choices) {
    assert.equal(
      choice.height,
      value.control,
      `${choice.status} at ${value.viewport}×${value.viewportHeight}`,
    );
    assert.equal(choice.radius, value.radius);
  }
  return value;
}

export async function verifyCustomerBrowser({
  send,
  evaluate,
  baseUrl,
  prefix,
  foreignId,
  phone = "0912345678",
  checks,
  socket,
}) {
  if (!process.env.M2_EVIDENCE_DIR) return;
  const step = (name) => checks?.step(`CUSTOMER_${prefix}_${name}`);
  const directory = process.env.M2_EVIDENCE_DIR;
  await mkdir(directory, { recursive: true });
  const records = [];
  const captureScreenshots = process.env.M2_SCREENSHOTS !== "0";
  let createPosts = 0;
  let profilePatches = 0;
  let expectedCustomerId;
  const createUrl = new URL("/api/customers", baseUrl).href;
  const observeCustomerRequests = ({ data }) => {
    const event = JSON.parse(data);
    if (event.method !== "Network.requestWillBeSent") return;
    const { method, url } = event.params.request;
    if (method === "POST" && url === createUrl) createPosts++;
    if (method === "PATCH" && url === `${createUrl}/${expectedCustomerId}`)
      profilePatches++;
  };
  socket.addEventListener("message", observeCustomerRequests);
  async function until(expression) {
    for (let n = 0; n < 100; n++) {
      try {
        if (await evaluate(customerPredicate(expression))) return;
      } catch (error) {
        const message = String(error?.message ?? "");
        const contextChanged =
          /Cannot find context|Execution context was destroyed|Inspected target navigated/.test(
            message,
          );
        if (!contextChanged) {
          console.error(
            "Customer protocol diagnostic",
            JSON.stringify({
              typeError: error?.name === "TypeError",
              missingValue: /undefined/.test(message),
              invalidSelector: /selector/i.test(message),
              commandTimeout: /timeout/i.test(message),
            }),
          );
          throw error;
        }
      }
      await delay(100);
    }
    throw Error("CUSTOMER_BROWSER_CONDITION");
  }
  async function loseOneCommittedResponse(method, run) {
    let responses = 0;
    let detailReads = 0;
    let dropped = 0;
    let interceptionError;
    const intercept = (event) => {
      const message = JSON.parse(event.data);
      if (message.method !== "Fetch.requestPaused") return;
      const paused = message.params;
      void (async () => {
        if (paused.responseStatusCode === undefined) {
          await send("Fetch.continueRequest", { requestId: paused.requestId });
          return;
        }
        if (
          expectedCustomerId &&
          paused.request.method === "GET" &&
          new URL(paused.request.url).pathname ===
            `/api/customers/${expectedCustomerId}`
        ) {
          detailReads++;
        }
        if (paused.request.method === method) {
          responses++;
          if (dropped === 0) {
            assert.equal(
              paused.responseStatusCode,
              200,
              "A response may be lost only after the genuine server write succeeds",
            );
            dropped++;
            await send("Fetch.failRequest", {
              requestId: paused.requestId,
              errorReason: "Failed",
            });
            return;
          }
        }
        await send("Fetch.continueResponse", { requestId: paused.requestId });
      })().catch((error) => {
        interceptionError = error;
      });
    };
    socket.addEventListener("message", intercept);
    await send("Fetch.enable", {
      patterns: [
        { urlPattern: baseUrl + "/api/customers/*", requestStage: "Response" },
      ],
    });
    try {
      const counts = () => {
        if (interceptionError) throw interceptionError;
        return { responses, dropped, detailReads };
      };
      await run(counts);
      assert.equal(counts().dropped, 1);
    } finally {
      try {
        await send("Fetch.disable");
      } finally {
        socket.removeEventListener("message", intercept);
      }
    }
  }
  const button = (text) =>
    `Array.from(document.querySelectorAll('button')).find(b=>b.getClientRects().length&&(b.getAttribute('aria-label')??b.textContent.trim())===${JSON.stringify(text)})`;
  async function clickPointer(text, expr = button(text)) {
    await until(
      `${expr} && !${expr}.disabled && !${expr}.matches(':disabled') && ${expr}.getAttribute('aria-disabled') !== 'true'`,
    );
    const loc = await evaluate(`(()=>{
      const el = ${expr};
      if (!el) return null;
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    assert.ok(loc, `Pointer target for "${text}" must be rendered and visible`);
    await send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: loc.x,
      y: loc.y,
    });
    await send("Input.dispatchMouseEvent", {
      type: "mousePressed",
      x: loc.x,
      y: loc.y,
      button: "left",
      clickCount: 1,
    });
    await send("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      x: loc.x,
      y: loc.y,
      button: "left",
      clickCount: 1,
    });
  }
  async function clickWithVerifiedFocus(text) {
    const expr = button(text);
    await until(
      `${expr} && !${expr}.disabled && !${expr}.matches(':disabled') && ${expr}.getAttribute('aria-disabled') !== 'true'`,
    );
    const check = await evaluate(`(()=>{
      const el = ${expr};
      if (!el) return { found: false, enabled: false, visible: false, active: false };
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const enabled = !el.disabled && !el.matches(':disabled') && el.getAttribute('aria-disabled') !== 'true';
      const visible = el.getClientRects().length > 0 && getComputedStyle(el).visibility === 'visible';
      el.focus();
      return {
        found: true,
        enabled,
        visible,
        active: document.activeElement === el,
      };
    })()`);
    assert.equal(check.found, true, `Trigger "${text}" must exist`);
    assert.equal(check.enabled, true, `Trigger "${text}" must be enabled`);
    assert.equal(check.visible, true, `Trigger "${text}" must be visible`);
    assert.equal(
      check.active,
      true,
      `Trigger "${text}" must have activeElement focus`,
    );
    await evaluate(`${expr}.click();true`);
  }
  async function dismissToastFeedback() {
    // Assert/capture feedback before this explicit user dismissal, never retry a write.
    console.log(
      "Customer Create pointer diagnostic",
      JSON.stringify(
        await evaluate(
          `(()=>{const el=${button("Thêm khách hàng")};if(!el)return{present:false};const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {present:true,toastOcclusion:!!hit?.closest('[data-toast-viewport]')};})()`,
        ),
      ),
    );
    await dismissCustomerToasts({ evaluate });
  }

  async function click(text) {
    const expr = button(text);
    await until(
      `${expr} && !${expr}.disabled && !${expr}.matches(':disabled') && ${expr}.getAttribute('aria-disabled') !== 'true'`,
    );
    const loc = await evaluate(`(()=>{
      const el = ${expr};
      if (!el) return null;
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    if (loc) {
      await send("Input.dispatchMouseEvent", {
        type: "mouseMoved",
        x: loc.x,
        y: loc.y,
      });
      await send("Input.dispatchMouseEvent", {
        type: "mousePressed",
        x: loc.x,
        y: loc.y,
        button: "left",
        clickCount: 1,
      });
      await send("Input.dispatchMouseEvent", {
        type: "mouseReleased",
        x: loc.x,
        y: loc.y,
        button: "left",
        clickCount: 1,
      });
    } else {
      await evaluate(`(()=>{
        const el = ${expr};
        if (el) {
          el.focus();
          el.click();
        }
        return true;
      })()`);
    }
  }
  async function fill(name, text) {
    const fieldSteps = {
      name: "FILL_NAME",
      phone: "FILL_PHONE",
      addressText: "FILL_ADDRESS",
      note: "FILL_NOTE",
      email: "FILL_EMAIL",
      q: "FILL_QUERY",
      label: "FILL_LABEL",
      recipientName: "FILL_RECIPIENT_NAME",
      recipientPhone: "FILL_RECIPIENT_PHONE",
    };
    if (!fieldSteps[name]) throw Error("FILL_UNKNOWN_FIELD");
    step(fieldSteps[name]);
    const selector = customerFieldSelector(
      name,
      await evaluate('!!document.querySelector("dialog[open]")'),
    );
    await until(`(()=>{
      const el = document.querySelector(${JSON.stringify(selector)});
      return !!el && !el.matches(":disabled") && el.getAttribute('aria-disabled') !== 'true';
    })()`);
    await evaluate(`(()=>{
      const el = document.querySelector(${JSON.stringify(selector)});
      if (el) el.focus();
      return true;
    })()`);
    const focusCheck = await evaluate(`(()=>{
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return { found: false, active: false, disabled: false };
      return {
        found: true,
        active: document.activeElement === el,
        disabled: el.matches(':disabled') || el.getAttribute('aria-disabled') === 'true',
      };
    })()`);
    if (!focusCheck.found) {
      const err = new Error("FILL_SELECTOR_NOT_FOUND");
      err.code = "SELECTOR_NOT_FOUND";
      throw err;
    }
    if (focusCheck.disabled) {
      const err = new Error("FILL_DISABLED");
      err.code = "CONTROL_DISABLED";
      throw err;
    }
    if (!focusCheck.active) {
      await send("Page.bringToFront");
      await evaluate(
        `document.querySelector(${JSON.stringify(selector)})?.focus();true`,
      );
      const retryActive = await evaluate(
        `document.activeElement === document.querySelector(${JSON.stringify(selector)})`,
      );
      if (!retryActive) {
        const err = new Error("FILL_FOCUS_MISMATCH");
        err.code = "FOCUS_MISMATCH";
        throw err;
      }
    }
    await send("Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "a",
      code: "KeyA",
      modifiers: 2,
      windowsVirtualKeyCode: 65,
    });
    await send("Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "a",
      code: "KeyA",
      modifiers: 2,
      windowsVirtualKeyCode: 65,
    });
    await send("Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "Backspace",
      code: "Backspace",
      windowsVirtualKeyCode: 8,
    });
    await send("Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "Backspace",
      code: "Backspace",
      windowsVirtualKeyCode: 8,
    });
    if (text) await send("Input.insertText", { text });
    for (let i = 0; i < 50; i++) {
      const matchCheck = await evaluate(`(()=>{
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return { found: false, matches: false };
        return {
          found: true,
          matches: el.value === ${JSON.stringify(text)},
        };
      })()`);
      if (!matchCheck.found) {
        const err = new Error("FILL_SELECTOR_NOT_FOUND");
        err.code = "SELECTOR_NOT_FOUND";
        throw err;
      }
      if (matchCheck.matches) break;
      if (i === 49) {
        console.error(
          "Customer native input diagnostic",
          JSON.stringify(
            await evaluate(
              `(()=>{const el=document.querySelector(${JSON.stringify(selector)});return{found:!!el,focused:document.activeElement===el,documentFocused:document.hasFocus(),disabled:el?.matches(':disabled')??false,actualLength:el?.value?.length??-1,expectedLength:${text.length}};})()`,
            ),
          ),
        );
        const err = new Error("FILL_VALUE_MISMATCH");
        err.code = "VALUE_MISMATCH";
        throw err;
      }
      await delay(50);
    }
  }
  async function ready(expectedAlert = false) {
    await until(
      `location.pathname.startsWith('/customers') && !!document.querySelector('h1#customer-heading') && !Array.from(document.querySelectorAll('[role=status]')).some(e=>e.textContent.startsWith('Đang tải')) && Boolean(document.querySelector('[data-customer-error], [role=alert]:not([data-toast-message])')) === ${expectedAlert} ${expectedAlert ? "&& Boolean(document.querySelector('[data-toast-viewport] [role=alert]'))" : ""}`,
    );
  }
  async function observeCreateSubmit() {
    await evaluate(`(()=>{
      const form=document.querySelector('dialog[open] form');
      window.nexoraCreateSubmissions=[];
      window.nexoraInvalidCreateFields=0;
      form.addEventListener('invalid',()=>window.nexoraInvalidCreateFields++,true);
      form.addEventListener('submit',event=>window.nexoraCreateSubmissions.push({
        label:event.submitter?.textContent.trim(),
        owned:event.submitter?.form===form,
      }));
      return true;
    })()`);
  }
  async function setAdditional(open, space = false) {
    const selector = "dialog[open] button[aria-expanded][aria-controls]";
    const control = `document.querySelector(${JSON.stringify(selector)})`;
    await until(`!!${control} && !${control}.matches(":disabled")`);
    if (
      await evaluate(
        `${control}.getAttribute("aria-expanded") === ${JSON.stringify(String(open))}`,
      )
    )
      return;
    assert.equal(
      await evaluate(
        `(()=>{const button=${control};button.focus();return document.activeElement===button;})()`,
      ),
      true,
    );
    if (space) await listKey(send, " ", 32);
    else await pressEnter();
    await until(
      `${control}.getAttribute("aria-expanded") === ${JSON.stringify(String(open))}`,
    );
  }
  async function pressEnter() {
    const enter = { key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 };
    await send("Input.dispatchKeyEvent", {
      ...enter,
      type: "keyDown",
      text: "\r",
      unmodifiedText: "\r",
    });
    await send("Input.dispatchKeyEvent", { ...enter, type: "keyUp" });
  }
  async function navigate(path) {
    const target = new URL(path, baseUrl);
    await send("Page.navigate", { url: target.href });
    await until(
      `location.pathname === ${JSON.stringify(target.pathname)} && location.search === ${JSON.stringify(target.search)}`,
    );
    await ready();
  }
  async function capturePng(file) {
    if (!captureScreenshots) return undefined;
    const shot = await send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: false,
    });
    const bytes = Buffer.from(shot.data, "base64");
    await writeFile(join(directory, file), bytes);
    return { file, sha256: createHash("sha256").update(bytes).digest("hex") };
  }
  async function snapshot(phase) {
    step("CAPTURE_" + phase);
    await evaluate(
      `(()=>{const dialog=document.querySelector('dialog[open]');if(dialog){dialog.querySelector('[aria-label="Đóng biểu mẫu"]')?.focus();const body=dialog.querySelector('[data-customer-form-body]');if(body)body.scrollTop=${phase.endsWith("-address") ? "body.scrollHeight" : "0"};}return true;})()`,
    );
    await send("DOM.enable");
    await send("CSS.enable");
    const { root } = await send("DOM.getDocument");
    const { nodeId } = await send("DOM.querySelector", {
      nodeId: root.nodeId,
      selector: "h1#customer-heading",
    });
    const { fonts } = await send("CSS.getPlatformFontsForNode", { nodeId });
    assert.ok(
      fonts.some(
        (f) =>
          f.isCustomFont && /inter/i.test(f.familyName) && f.glyphCount > 0,
      ),
    );
    let viewports = M1_VIEWPORTS;
    if (phase === "shared-list-presentation") {
      viewports = [{ width: 1400, height: 778 }, ...M1_VIEWPORTS];
    } else if (["detail", "detail-long", "edit"].includes(phase)) {
      viewports = [
        ...M1_VIEWPORTS,
        { width: 1366, height: 768 },
        { width: 600, height: 650 },
        { width: 375, height: 667 },
        { width: 390, height: 420 },
      ];
    }
    for (const viewport of viewports) {
      await send("Emulation.setDeviceMetricsOverride", {
        ...viewport,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await evaluate(
        "document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))).then(async()=>{await Promise.all(Array.from(document.querySelectorAll('aside')).flatMap(el=>el.getAnimations()).map(a=>a.finished.catch(()=>{})));return true;})",
      );
      await evaluate(
        `(()=>{const body=document.querySelector('dialog[open] [data-customer-form-body]');if(body)body.scrollTop=${phase.endsWith("-address") ? "body.scrollHeight" : "0"};return new Promise(r=>requestAnimationFrame(()=>r(true)));})()`,
      );
      assert.equal(
        await evaluate("document.documentElement.scrollWidth<=innerWidth"),
        true,
      );
      assert.equal(
        await evaluate(
          'Array.from(document.querySelectorAll("input[name=password],input[name=mfa-code]")).some(e=>e.value)',
        ),
        false,
      );
      const geometry = await verifyWorkspaceGeometry({
        evaluate,
        width: viewport.width,
      });
      await verifyMainFocusOutlineContract({ evaluate });
      const tableGeometry = (await evaluate(
        "Boolean(document.querySelector('main table'))",
      ))
        ? await verifyCustomerTableGeometry({ evaluate })
        : null;
      const detailGeometry = (await evaluate(
        "Boolean(document.querySelector('main dl'))",
      ))
        ? await verifyCustomerDetailGeometry({ evaluate })
        : null;
      const capture = await capturePng(
        `${prefix}-${phase}-${viewport.width}x${viewport.height}.png`,
      );
      const editGeometry =
        phase === "edit"
          ? await verifyCustomerEditGeometry({ evaluate })
          : null;
      records.push({
        ...capture,
        ...viewport,
        phase,
        fonts,
        geometry,
        tableGeometry,
        detailGeometry,
        editGeometry,
      });
    }
    await send("Emulation.clearDeviceMetricsOverride");
    await writeFile(
      join(directory, `${prefix}-captures.json`),
      JSON.stringify(
        {
          sourceCommit: process.env.GITHUB_SHA ?? null,
          captureOnly: true,
          records,
        },
        null,
        2,
      ) + "\n",
    );
  }
  try {
    step("LIST_NAVIGATE");
    await navigate("/customers");
    await verifySearchInputGeometry({
      evaluate,
      selector: "#customer-search",
      customClear: true,
    });
    step("LIST_RENDER");
    await until(`${button("Thêm khách hàng")}`);
    assert.equal(
      await evaluate(
        "document.querySelectorAll('[data-toast-message]').length",
      ),
      0,
      "new owner workspace has no previous notifications",
    );
    await verifyListPresentation(evaluate);
    await verifyEmptyViewport({ evaluate });
    await snapshot("empty-list");
    step("CREATE_DRAWER_OPEN");
    // Prove harmless create toggle is interactive before typing; never retry a mutation.
    for (let n = 0; n < 100; n++) {
      if (await evaluate('!!document.querySelector("dialog[open]")')) break;
      await evaluate(`${button("Thêm khách hàng")}.click();true`);
      await delay(100);
    }
    step("CREATE_FIELDS_READY");
    await until('!!document.querySelector("dialog[open] input[name=name]")');
    await until('!!document.querySelector("dialog[open] input[name=phone]")');
    await until(
      '!!document.querySelector("dialog[open] textarea[name=addressText]")',
    );
    await until(
      '!document.querySelector("dialog[open] fieldset[disabled]") && !document.querySelector("dialog[open] [role=status]")',
    );
    step("CREATE_RESPONSIVE_GEOMETRY");
    assert.deepEqual(
      await evaluate(
        `[...document.querySelectorAll('dialog[open] input,dialog[open] textarea')].filter(field=>field.getClientRects().length).map(field=>field.name)`,
      ),
      ["name", "phone", "addressText"],
    );
    const createGeometry = await verifyCustomerCreateLayout({
      send,
      evaluate,
      capture: (width, height) =>
        capturePng(`${prefix}-create-collapsed-${width}x${height}.png`),
    });

    const beforeCreatePosts = createPosts;
    await observeCreateSubmit();
    step("CREATE_NATIVE_VALIDATION");
    await click("Tạo khách hàng");
    await until("window.nexoraInvalidCreateFields > 0");
    assert.deepEqual(await evaluate("window.nexoraCreateSubmissions"), []);
    assert.equal(
      createPosts,
      beforeCreatePosts,
      "invalid Create sends no POST",
    );
    step("CREATE_FILL_FORM");
    await fill("name", "12312");
    await fill("phone", "3123123");
    await fill("addressText", "12312321321213");
    step("CREATE_OPTIONAL_DISCLOSURE_AND_NATIVE_EMAIL");
    await setAdditional(true, true);
    await fill("email", "not-an-email");
    await setAdditional(false);
    await click("Tạo khách hàng");
    await until(
      "document.activeElement?.name === 'email' && document.querySelector('dialog[open] button[aria-controls]').ariaExpanded === 'true'",
    );
    assert.equal(
      createPosts,
      beforeCreatePosts,
      "collapsed invalid email sends no POST",
    );
    assert.deepEqual(await evaluate("window.nexoraCreateSubmissions"), []);
    await capturePng(`${prefix}-create-native-email-invalid.png`);
    await fill("email", "");
    await click("Nhà riêng");
    await until(`${button("Nhà riêng")}.getAttribute('aria-pressed')==='true'`);
    await capturePng(`${prefix}-create-label-preset.png`);
    await click("Nhà riêng");
    assert.equal(
      await evaluate(
        `document.querySelectorAll('dialog[open] button[aria-pressed=true]').length`,
      ),
      0,
    );
    await click("Khác");
    await fill("label", "12312312");
    await capturePng(`${prefix}-create-label-custom.png`);
    await fill("recipientName", "12312");
    await fill("recipientPhone", "12321");
    await fill("note", "12312312");
    await setAdditional(false);
    assert.equal(
      await evaluate(
        `document.querySelector('dialog[open] [name=note]').getClientRects().length`,
      ),
      0,
    );
    step("CREATE_SERVER_FIELD_ERRORS");
    await send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 420,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await listFrames(evaluate);
    await click("Tạo khách hàng");
    await until(
      "document.activeElement?.name === 'phone' && document.activeElement.getAttribute('aria-invalid') === 'true'",
    );
    const inline = await evaluate(`(() => {
      const form = document.querySelector('dialog[open] form');
      const phone = form.elements.namedItem('phone');
      const recipient = form.elements.namedItem('recipientPhone');
      const describe = field => document.getElementById(field.getAttribute('aria-describedby'));
      const frame = form.querySelector('[data-customer-form-body]').getBoundingClientRect();
      return {
        values: ['name','phone','label','recipientName','recipientPhone','countryCode','addressText','note'].map(name=>form.elements.namedItem(name).value),
        phone: describe(phone)?.textContent,
        recipient: describe(recipient)?.textContent,
        recipientInvalid: recipient.getAttribute('aria-invalid'),
        summary: form.querySelector('[role=status]')?.textContent,
        focusedRegion: phone.closest('label').getBoundingClientRect().top >= frame.top &&
          describe(phone)?.getBoundingClientRect().bottom <= frame.bottom,
        genericFeedback: !!form.querySelector('[data-customer-error]'),
        pageScroll: window.scrollY,
        toast: !!document.querySelector('[data-toast-message]'),
      };
    })()`);
    assert.deepEqual(inline.values, [
      "12312",
      "3123123",
      "12312312",
      "12312",
      "12321",
      "VN",
      "12312321321213",
      "12312312",
    ]);
    assert.match(inline.phone, /số quốc tế có mã quốc gia/);
    assert.match(
      inline.recipient,
      /để trống để sử dụng số điện thoại khách hàng/,
    );
    assert.equal(inline.recipientInvalid, "true");
    assert.match(inline.summary, /Có 2 trường cần kiểm tra/);
    assert.equal(inline.focusedRegion, true);
    assert.equal(inline.pageScroll, 0);
    assert.equal(inline.genericFeedback || inline.toast, false);
    assert.equal(
      createPosts - beforeCreatePosts,
      1,
      "the rejected activation sends one POST",
    );
    assert.deepEqual(await evaluate("window.nexoraCreateSubmissions"), [
      { label: "Tạo khách hàng", owned: true },
    ]);

    const { root: validationDocument } = await send("DOM.getDocument");
    for (const [name, label, description] of [
      ["phone", /^Số điện thoại/, inline.phone],
      ["recipientPhone", /^SĐT người nhận/, inline.recipient],
    ]) {
      const { nodeId } = await send("DOM.querySelector", {
        nodeId: validationDocument.nodeId,
        selector: customerFieldSelector(name, true),
      });
      const { nodes } = await send("Accessibility.getPartialAXTree", {
        nodeId,
        fetchRelatives: false,
      });
      assert.equal(nodes[0].role.value, "textbox");
      assert.match(nodes[0].name.value, label);
      assert.equal(nodes[0].description.value, description);
    }

    const createValidationCapture = await capturePng(
      `${prefix}-create-validation-390x420.png`,
    );

    await fill("phone", phone);
    assert.equal(
      await evaluate(`(() => {
      const active = document.activeElement;
      const recipient = active.form?.elements.namedItem('recipientPhone');
      return active.name === 'phone' && !active.hasAttribute('aria-describedby') &&
        active.getAttribute('aria-invalid') === 'false' &&
        recipient?.getAttribute('aria-invalid') === 'true' && recipient.value === '12321';
    })()`),
      true,
    );
    await fill("recipientPhone", "+442079460018");
    assert.equal(
      await evaluate(
        "document.querySelectorAll('dialog[open] [aria-invalid=true]').length",
      ),
      0,
    );
    assert.equal(
      createPosts - beforeCreatePosts,
      1,
      "editing does not send another POST",
    );

    await evaluate("window.nexoraCreateSubmissions=[];true");
    const beforeRetryPosts = createPosts;
    await fill("name", `Khách kiểm thử ${prefix}`);
    await fill("addressText", "Địa chỉ tổng hợp dùng một lần");
    await fill("note", "");
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await evaluate(
      "document.querySelector('dialog[open] textarea[name=note]').focus();true",
    );
    await pressEnter();
    assert.equal(
      await evaluate(
        "document.querySelector('dialog[open] textarea[name=note]').value",
      ),
      "\n",
    );
    assert.deepEqual(await evaluate("window.nexoraCreateSubmissions"), []);
    assert.equal(createPosts, beforeRetryPosts, "Textarea Enter sends no POST");
    await fill("note", "");
    await snapshot("create");
    await snapshot("create-address");
    await verifyCustomerControls({ send, evaluate, checks });
    step("CREATE_SUBMIT");
    await evaluate(
      "document.querySelector('dialog[open] input[name=name]').focus();true",
    );
    await pressEnter();
    await until("window.nexoraCreateSubmissions.length > 0");
    assert.deepEqual(await evaluate("window.nexoraCreateSubmissions"), [
      { label: "Tạo khách hàng", owned: true },
    ]);
    await until('!document.querySelector("dialog[open]")');
    await ready();
    assert.equal(
      createPosts - beforeRetryPosts,
      1,
      "the valid retry sends one POST",
    );
    const list = await evaluate(
      'fetch("/api/customers").then(async r=>({status:r.status,data:await r.json()}))',
    );
    assert.equal(list.status, 200);
    const customer = list.data.customers.find(
      (c) => c.name === `Khách kiểm thử ${prefix}`,
    );
    assert.ok(customer);
    const createHref = "/customers/" + encodeURIComponent(customer.id);
    assert.equal(await evaluate("location.pathname"), "/customers");
    assert.deepEqual(
      await evaluate(
        `[...document.querySelectorAll('[data-toast-action] a')].map(link=>[link.textContent.trim(),link.getAttribute('href')])`,
      ),
      [["Xem hồ sơ", createHref]],
    );
    step("CREATE_NEXT_WRITE_ISOLATES_PREVIOUS_ACTION");
    await clickWithVerifiedFocus("Thêm khách hàng");
    await until(
      '!!document.querySelector("dialog[open] [data-toast-viewport=modal]")',
    );
    await fill("name", "Kiểm thử sửa nhãn");
    await fill("phone", phone);
    await fill("addressText", "Địa chỉ tổng hợp");
    let heldLabelRequest;
    let labelRequestError;
    const holdLabelRequest = ({ data }) => {
      const event = JSON.parse(data);
      if (event.method !== "Fetch.requestPaused") return;
      const { requestId, request } = event.params;
      if (request.method === "POST") {
        heldLabelRequest = requestId;
        return;
      }
      void send("Fetch.continueRequest", { requestId }).catch((error) => {
        labelRequestError = error;
      });
    };
    socket.addEventListener("message", holdLabelRequest);
    await send("Fetch.enable", {
      patterns: [
        { urlPattern: baseUrl + "/api/customers", requestStage: "Request" },
      ],
    });
    try {
      await click("Tạo khách hàng");
      for (
        let attempt = 0;
        attempt < 100 && !heldLabelRequest && !labelRequestError;
        attempt++
      )
        await delay(50);
      assert.ok(heldLabelRequest && !labelRequestError);
      await until('!!document.querySelector("dialog[open] fieldset:disabled")');
      assert.equal(
        await evaluate(
          'document.querySelectorAll("[data-toast-action]").length',
        ),
        0,
      );
      assert.equal(await evaluate("location.pathname"), "/customers");
      await send("Fetch.fulfillRequest", {
        requestId: heldLabelRequest,
        responseCode: 400,
        responseHeaders: [{ name: "content-type", value: "application/json" }],
        body: Buffer.from(
          JSON.stringify({
            code: "VALIDATION_ERROR",
            issues: [{ field: "address.label", code: "INVALID_VALUE" }],
          }),
        ).toString("base64"),
      });
      await until(
        'document.activeElement?.name === "label" && document.activeElement.getAttribute("aria-invalid") === "true"',
      );
    } finally {
      socket.removeEventListener("message", holdLabelRequest);
      await send("Fetch.disable");
    }
    step("CREATE_REPAIRS_LABEL_WITHOUT_UNMOUNTING");
    await send("Input.insertText", { text: "N" });
    await until(
      'document.activeElement?.name === "label" && document.activeElement.value === "N" && !document.activeElement.matches("[aria-invalid=true]")',
    );
    await fill("label", "Nhãn đã sửa");
    await setAdditional(false);
    await setAdditional(true);
    assert.equal(
      await evaluate(
        'document.querySelector("dialog[open] input[name=label]").value',
      ),
      "Nhãn đã sửa",
    );
    await click("Đóng biểu mẫu");
    await until(
      `document.querySelector('[data-toast-action] a')?.getAttribute('href') === ${JSON.stringify(createHref)}`,
    );
    expectedCustomerId = customer.id;
    assert.ok(Number.isSafeInteger(list.data.stats.total));
    assert.equal(
      list.data.stats.total,
      list.data.stats.active + list.data.stats.inactive,
    );
    if (foreignId) {
      const missing = await evaluate(
        `fetch('/api/customers/'+${JSON.stringify(foreignId)}).then(r=>r.status)`,
      );
      assert.equal(missing, 404);
      assert.equal(
        list.data.customers.some((c) => c.id === foreignId),
        false,
      );
    }
    await verifyCustomerStatusContrast({ evaluate, checks });
    await snapshot("list");
    step("WIDE_MANUAL_SIDEBAR_COLLAPSE");
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await until(
      "Boolean(document.querySelector('header button[aria-expanded=true]'))",
    );
    await evaluate(
      "document.querySelector('header button[aria-expanded=true]').click();true",
    );
    await until(
      "Math.round(document.querySelector('aside').getBoundingClientRect().width)===72",
    );
    await snapshot("list-manual-collapsed");
    step("DUPLICATE_PHONE_FORM");
    await dismissToastFeedback();
    await click("Thêm khách hàng");
    step("DUPLICATE_PHONE_FIELDS_READY");
    await until('!!document.querySelector("dialog[open] input[name=name]")');
    await fill("name", "Bản ghi trùng thử nghiệm");
    await fill("phone", phone);
    await fill("addressText", "Địa chỉ tổng hợp");
    step("DUPLICATE_PHONE_SUBMIT");
    await click("Tạo khách hàng");
    step("DUPLICATE_PHONE_FIELD_ERROR");
    await until(
      '!!document.querySelector("dialog[open] input[name=phone][aria-invalid=true]")',
    );
    assert.equal(
      await evaluate(
        'document.querySelector("dialog[open] input[name=name]").value==="Bản ghi trùng thử nghiệm"',
      ),
      true,
    );
    step("DUPLICATE_PHONE_NOTICE_SETTLED");
    await ready(true);
    await snapshot("validation-error");
    await click("Đóng biểu mẫu");
    await until('!document.querySelector("dialog[open]")');
    // Same-key URL normalization and Back/Forward must restart, not deadlock.
    step("CLEAR_QUERY");
    await fill("q", " "); // Visible whitespace draft exercises same-key clear before debounce.
    await click("Xóa từ khóa tìm kiếm");
    await ready();
    await evaluate(
      'history.pushState(null,"","/customers?pageSize=20&page=1");history.back();true',
    );
    await delay(100);
    await ready();
    await fill("q", "không có kết quả");
    await delay(350);
    await until('location.search.includes("q=")');
    await ready();
    await snapshot("filtered-empty");
    await click("Xóa từ khóa tìm kiếm");
    await ready();
    assert.equal(
      await evaluate('new URLSearchParams(location.search).has("q")'),
      false,
    );
    await verifyCustomerReadRaces({
      send,
      evaluate,
      socket,
      baseUrl,
      fill,
      click,
      ready,
      snapshot,
      customer,
      list: list.data,
      checks,
    });
    step("LIST_MUTATION_QUERY_SCOPE");
    await navigate("/customers");
    await ready();
    // The preceding read-race fixture may leave a retained read error in the
    // mounted list. Require a fresh successful read before opening the editor.
    const beforeReloadGeneration = await evaluate(
      'Number(document.getElementById("customer-results")?.getAttribute("data-read-settled-id") ?? 0)',
    );
    await click("Làm mới");
    // A false aria-busy from the previous frame is not a completed new GET.
    await until(
      `(()=>{const panel=document.getElementById("customer-results");return Number(panel?.dataset.readSettledId)>${beforeReloadGeneration}&&panel.dataset.readOutcome==="success";})()`,
    );
    await ready();
    await until(
      `(()=>{const edit=document.querySelector('main tbody button[aria-label="Sửa ${customer.code}"]');const reload=document.querySelector('main button[aria-label="Làm mới"]');return !!edit&&!edit.matches(':disabled')&&reload?.getAttribute('aria-busy')==='false'&&!document.querySelector('main [data-customer-error]');})()`,
    );
    await evaluate(
      `document.querySelector('main tbody button[aria-label="Sửa ${customer.code}"]').click();true`,
    );
    await until(
      '!!document.querySelector("dialog[open] textarea[name=note]") && !document.querySelector("dialog[open] fieldset[disabled]")',
    );
    try {
      await setAdditional(true);
      await fill("note", "Kiểm tra đối chiếu theo bộ lọc");
    } catch (error) {
      console.error(
        "Customer note fill error",
        JSON.stringify({ code: error?.code ?? "UNKNOWN" }),
      );
      try {
        const state = await evaluate(
          `(()=>{const el=document.querySelector('dialog[open] textarea[name=note]');const panel=document.getElementById('customer-results');return{dialog:!!document.querySelector('dialog[open]'),found:!!el,disabled:el?.matches(':disabled')??false,focused:document.activeElement===el,readOutcome:panel?.dataset.readOutcome??null,settledId:panel?.dataset.readSettledId??null};})()`,
        );
        console.error("Customer note fill state", JSON.stringify(state));
      } catch {
        console.error("Customer note fill state unavailable");
      }
      throw error;
    }
    step("LIST_MUTATION_PATCH_RESPONSE_LOSS");
    await loseOneCommittedResponse("PATCH", async (counts) => {
      step("LIST_MUTATION_PATCH_SUBMIT");
      await click("Lưu khách hàng");
      step("LIST_MUTATION_PATCH_RECOVERY_READY");
      try {
        await until(
          'Array.from(document.querySelectorAll("dialog[open] button")).some(b=>b.textContent.trim()==="Thử lưu lại"&&!b.disabled)',
        );
      } catch (error) {
        console.error(
          "Customer PATCH recovery error",
          JSON.stringify({ code: error?.code ?? "UNKNOWN" }),
        );
        try {
          const state = await evaluate(
            `(()=>{const d=document.querySelector('dialog[open]');const p=document.getElementById('customer-results');return{dialog:!!d,notice:d?.querySelector('[role=status]')?.textContent?.slice(0,120)??null,writeDisabled:d?.querySelector('button[type=submit]')?.disabled??null,readOutcome:p?.dataset.readOutcome??null,settledId:p?.dataset.readSettledId??null,recoverButtons:Array.from(d?.querySelectorAll('button')??[]).filter(b=>['Thử lưu lại','Đã lưu thành công'].includes(b.textContent.trim())).map(b=>({label:b.textContent.trim(),disabled:b.disabled}))};})()`,
          );
          console.error("Customer PATCH recovery state", JSON.stringify(state));
        } catch {
          console.error("Customer PATCH recovery state unavailable");
        }
        throw error;
      }
      assert.equal(counts().responses, 1);
      assert.equal(
        await evaluate(
          'Array.from(document.querySelectorAll("dialog[open] button")).find(b=>b.textContent.trim()==="Lưu khách hàng")?.disabled === true',
        ),
        true,
      );
      step("LIST_MUTATION_PATCH_RECOVERY_DRAWER_CLOSE");
      // Native showModal() makes the page inert. Close the Drawer before changing filters.
      await click("Đóng biểu mẫu");
      await until('!document.querySelector("dialog[open]")');
      step("LIST_MUTATION_PATCH_RECOVERY_FILTER_INACTIVE");
      await until('!!document.getElementById("customer-tab-INACTIVE")');
      await evaluate(
        'document.getElementById("customer-tab-INACTIVE").click();true',
      );
      await until(
        'new URLSearchParams(location.search).get("status")==="INACTIVE"',
      );
      await ready();
      assert.equal(
        await evaluate(
          'Array.from(document.querySelectorAll("main button")).some(b=>b.textContent.trim()==="Đã kiểm tra xong"&&!b.disabled)',
        ),
        false,
        "An unrelated filtered GET must not unlock the page-level write guard",
      );
      step("LIST_MUTATION_PATCH_RECOVERY_FILTER_ALL");
      await evaluate(
        'document.getElementById("customer-tab-all").click();true',
      );
      await until('!new URLSearchParams(location.search).has("status")');
      await ready();
      await until(
        'Array.from(document.querySelectorAll("main button")).some(b=>b.textContent.trim()==="Đã kiểm tra xong"&&!b.disabled)',
      );
      assert.equal(counts().responses, 1, "No duplicated PATCH");
      step("LIST_MUTATION_PATCH_RECOVERY_ACKNOWLEDGE");
      await click("Đã kiểm tra xong");
      await until(
        '!Array.from(document.querySelectorAll("main button")).some(b=>b.textContent.trim()==="Đã kiểm tra xong")',
      );
      assert.equal(
        counts().detailReads,
        1,
        "Recovery reads the exact Customer ID",
      );
    });
    await ready();
    step("DETAIL_RENDER");
    await navigate("/customers?q=" + encodeURIComponent(customer.code));
    const href = "/customers/" + encodeURIComponent(customer.id);
    const identityLink = `tbody tr[data-customer-id] [data-column=customer] a[href="${href}"]`;
    await until(
      `Boolean(document.querySelector(${JSON.stringify(identityLink)}))`,
    );
    assert.equal(
      await evaluate(
        `(() => {const a=document.querySelector(${JSON.stringify(identityLink)});a.focus();return document.activeElement===a && a.textContent.includes(${JSON.stringify(customer.code)});})()`,
      ),
      true,
    );
    await pressEnter();
    await until(
      `location.pathname === ${JSON.stringify(href)} && ${button("Thêm địa chỉ")}`,
    );
    step("DETAIL_PROFILE_FIELDS");
    const profileLayout = await evaluate(
      `(()=>{const profile=document.querySelector('main dl');return {labels:Array.from(profile?.children??[]).map(row=>row.querySelector('dt')?.textContent.trim()),fullWidth:!!profile&&Array.from(profile.children).every(row=>Math.abs(row.getBoundingClientRect().width-profile.getBoundingClientRect().width)<1)};})()`,
    );
    assert.deepEqual(profileLayout.labels, [
      "Số điện thoại",
      "Email",
      "Ngày tạo",
      "Số địa chỉ nhận hàng",
    ]);
    step("DETAIL_PROFILE_GEOMETRY");
    assert.equal(profileLayout.fullWidth, true);
    assert.equal(
      await evaluate(
        `[...document.querySelectorAll("main button")].filter(b=>b.textContent.trim()==="Sửa thông tin khách hàng" || b.textContent.trim()==="Sửa" && !b.closest("article")).length`,
      ),
      1,
    );
    const detailUrl = "/api/customers/" + encodeURIComponent(customer.id);
    const readDetail = () =>
      evaluate(`fetch(${JSON.stringify(detailUrl)}).then(r=>r.json())`);
    const baselineDetail = (await readDetail()).customer;
    assert.equal(baselineDetail.id, customer.id);
    assert.equal(baselineDetail.status, "ACTIVE");
    await snapshot("detail");
    step("EDIT_PROFILE");
    await click("Sửa thông tin khách hàng");
    await until('!!document.querySelector("dialog[open] input[name=name]")');
    const beforeDraft = profilePatches;
    const selectedStatus =
      'document.querySelector("dialog[open] input[name=status]:checked")';
    const assertDeactivationDraft = async (deactivating) => {
      const state = await evaluate(`(()=>{
        const drawer=document.querySelector('dialog[open]');
        const advisory=drawer.querySelector('[role=status][aria-atomic=true]');
        return {submit:drawer.querySelector('footer button[type=submit]').textContent.trim(),
          heading:advisory?.querySelector('strong')?.textContent ?? null,
          text:advisory?.querySelector('span')?.textContent ?? null};
      })()`);
      assert.deepEqual(
        state,
        deactivating
          ? {
              submit: "Lưu và ngừng hoạt động",
              heading: "Thay đổi chưa được lưu",
              text: "Sau khi lưu, khách hàng sẽ không thể được chọn để gắn cho kiện hàng mới. Hồ sơ, địa chỉ và các liên kết hiện có vẫn được giữ nguyên.",
            }
          : { submit: "Lưu khách hàng", heading: null, text: null },
      );
    };
    await until(`${selectedStatus}?.value === "ACTIVE"`);
    await assertDeactivationDraft(false);
    await capturePng(`${prefix}-edit-collapsed.png`);
    await setAdditional(true);
    await fill("note", "Ghi chú thử nghiệm");
    await fill("email", "invalid-email");
    await setAdditional(false);
    await click("Lưu khách hàng");
    await until(
      'document.activeElement?.name === "email" && document.querySelector("dialog[open] button[aria-expanded]").ariaExpanded === "true"',
    );
    assert.equal(
      profilePatches,
      beforeDraft,
      "native invalid Edit sends no PATCH",
    );
    await capturePng(`${prefix}-edit-native-email-invalid.png`);
    await fill("email", baselineDetail.email ?? "");
    await setAdditional(false);
    await setAdditional(true);
    assert.equal(
      await evaluate(
        'document.querySelector("dialog[open] textarea[name=note]").value',
      ),
      "Ghi chú thử nghiệm",
    );

    await evaluate(`${selectedStatus}.focus();true`);
    await listKey(send, "ArrowRight", 39);
    await until(
      `${selectedStatus}?.value === "INACTIVE" && document.activeElement === ${selectedStatus}`,
    );
    assert.equal(
      profilePatches,
      beforeDraft,
      "status selection changes only the draft",
    );
    assert.equal((await readDetail()).customer.status, "ACTIVE");
    await assertDeactivationDraft(true);
    await listKey(send, "ArrowLeft", 37);
    await until(`${selectedStatus}?.value === "ACTIVE"`);
    await assertDeactivationDraft(false);
    await clickPointer(
      "Ngừng hoạt động",
      `document.querySelector('dialog[open] label:has(input[name=status][value=INACTIVE])')`,
    );
    await until(`${selectedStatus}?.value === "INACTIVE"`);
    await assertDeactivationDraft(true);
    assert.equal(
      profilePatches,
      beforeDraft,
      "Reverting and changing the draft again sends no PATCH",
    );
    await snapshot("edit");
    step("PROFILE_LOST_RESPONSE_RECOVERY");
    await loseOneCommittedResponse("PATCH", async (counts) => {
      await click("Lưu và ngừng hoạt động");
      await until(
        'Array.from(document.querySelectorAll("dialog[open] button")).some(b=>b.textContent.trim()==="Thử lưu lại"&&!b.disabled)',
      );
      assert.equal(counts().responses, 1);
      assert.equal(profilePatches - beforeDraft, 1);
      assert.equal(
        await evaluate(
          'document.querySelector("dialog[open] footer button[type=submit]")?.disabled === true',
        ),
        true,
      );
      assert.equal(
        await evaluate(
          'document.querySelector("dialog[open] [role=status][aria-atomic=true]").textContent.trim()',
        ),
        "",
        "Unknown writes are explained by the recovery notice, not by the draft advisory",
      );
      await capturePng(`${prefix}-edit-recovery-disabled.png`);
      await click("Thử lưu lại");
      await until(
        'document.querySelector("dialog[open] footer button[type=submit]")?.disabled === false',
      );
      assert.ok(
        counts().detailReads >= 2,
        "A lost profile PATCH is reconciled and its Customer ID is verified",
      );
      assert.equal(
        counts().responses,
        1,
        "No automatic retry of the committed PATCH",
      );
      const retryLabel = await evaluate(
        'document.querySelector("dialog[open] footer button[type=submit]").textContent.trim()',
      );
      await click(retryLabel);
      await until('!document.querySelector("dialog[open]")');
      await ready();
      assert.equal(counts().responses, 2, "Exactly one explicit user retry");
      assert.equal(profilePatches - beforeDraft, 2);
    });
    const inactive = (await readDetail()).customer;
    assert.equal(inactive.status, "INACTIVE");
    assert.equal(inactive.note, "Ghi chú thử nghiệm");
    for (const field of ["id", "code", "name", "phone", "email"]) {
      assert.equal(
        inactive[field],
        baselineDetail[field],
        `Preserves ${field}`,
      );
    }
    assert.deepEqual(
      inactive.addresses,
      baselineDetail.addresses,
      "Profile PATCH preserves every saved address",
    );
    step("PROFILE_REACTIVATION");
    await dismissCustomerToasts({ evaluate });
    await click("Sửa thông tin khách hàng");
    await until(`${selectedStatus}?.value === "INACTIVE"`);
    await assertDeactivationDraft(false);
    await evaluate(`${selectedStatus}.focus();true`);
    await listKey(send, "ArrowLeft", 37);
    await until(`${selectedStatus}?.value === "ACTIVE"`);
    await assertDeactivationDraft(false);
    const beforeReactivation = profilePatches;
    await click("Lưu khách hàng");
    await until('!document.querySelector("dialog[open]")');
    await ready();
    assert.equal(profilePatches - beforeReactivation, 1);
    const reactivated = (await readDetail()).customer;
    assert.equal(reactivated.status, "ACTIVE");
    assert.deepEqual(reactivated.addresses, baselineDetail.addresses);
    step("ADD_ADDRESS");
    await dismissCustomerToasts({ evaluate });
    await click("Thêm địa chỉ");
    await until(
      '!!document.querySelector("dialog[open] textarea[name=addressText]")',
    );
    await fill("addressText", "Địa chỉ thay thế tổng hợp");
    await snapshot("address");
    await click("Lưu địa chỉ");
    await until('!document.querySelector("dialog[open]")');
    await ready();
    let detail = await evaluate(
      `fetch('/api/customers/'+${JSON.stringify(customer.id)}).then(r=>r.json())`,
    );
    assert.equal(detail.customer.addresses.length, 2);
    const added = detail.customer.addresses.find((a) => !a.isDefault);
    assert.ok(added);
    const addressEditSelector = `article[data-address-id="${added.id}"] button[aria-label^="Sửa địa chỉ "]`;
    const editName = await evaluate(
      `document.querySelector(${JSON.stringify(addressEditSelector)}).getAttribute("aria-label")`,
    );
    await click(editName);
    await until('!!document.querySelector("dialog[open]")');
    assert.equal(
      await evaluate(
        'document.querySelector("dialog[open] textarea[name=addressText]").value',
      ),
      added.addressText,
    );
    await capturePng(`${prefix}-edit-address.png`);
    await fill("label", "Nhãn thử nghiệm");
    await click("Lưu địa chỉ");
    await until('!document.querySelector("dialog[open]")');
    await ready();
    step("SET_DEFAULT");
    const setDefaultSelector = `article[data-address-id="${added.id}"] button[aria-label^="Đặt làm mặc định: "]`;
    const setDefaultName = await evaluate(
      `document.querySelector(${JSON.stringify(setDefaultSelector)}).getAttribute("aria-label")`,
    );
    assert.equal(setDefaultName, "Đặt làm mặc định: Nhãn thử nghiệm");
    step("SET_DEFAULT_LOST_RESPONSE_RECOVERY");
    await loseOneCommittedResponse("PUT", async (counts) => {
      await click(setDefaultName);
      await until(
        'Array.from(document.querySelectorAll("main button")).some(b=>b.textContent.trim()==="Đã kiểm tra xong"&&!b.disabled)',
      );
      assert.equal(counts().responses, 1);
      assert.equal(
        await evaluate(
          'Array.from(document.querySelectorAll("main button")).find(b=>b.textContent.trim()==="Sửa thông tin khách hàng")?.disabled === true',
        ),
        true,
      );
      await click("Đã kiểm tra xong");
      await until(
        'Array.from(document.querySelectorAll("main button")).some(b=>b.textContent.trim()==="Sửa thông tin khách hàng"&&!b.disabled)',
      );
      assert.equal(
        counts().responses,
        1,
        "Acknowledging the GET must not repeat PUT",
      );
    });
    await ready();
    await until(
      `!document.querySelector('dialog[open]')&&document.querySelector('h1')`,
    );
    detail = await evaluate(
      `fetch('/api/customers/'+${JSON.stringify(customer.id)}).then(r=>r.json())`,
    );
    assert.equal(
      detail.customer.addresses.find((a) => a.id === added.id).isDefault,
      true,
    );
    // Delete current default through explicit replacement then DELETE.
    step("DELETE_DEFAULT");
    const currentDefault = added.id;
    step("DELETE_DEFAULT_READY");
    await until(
      `(()=>{const card=document.querySelector('article[aria-label="Địa chỉ mặc định"]');const action=card?.querySelector('button[aria-label^="Xóa địa chỉ "]');return !!action&&!action.disabled&&card.textContent.includes('Địa chỉ thay thế tổng hợp');})()`,
    );
    step("DELETE_DEFAULT_OPEN");
    await evaluate(
      `document.querySelector('article[aria-label="Địa chỉ mặc định"] button[aria-label^="Xóa địa chỉ "]').click();true`,
    );
    await until(
      '!!document.querySelector("dialog[open] select[name=replacement]")',
    );
    const replacement = detail.customer.addresses.find(
      (a) => a.id !== currentDefault,
    ).id;
    step("DELETE_DEFAULT_REPLACEMENT");
    await evaluate(
      `(()=>{const s=document.querySelector('select[name=replacement]');s.value=${JSON.stringify(replacement)};s.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`,
    );
    await snapshot("delete");
    step("DELETE_FAULT_RECONCILIATION");
    let failPut = true,
      failDelete = true,
      deleteRequests = 0,
      interceptError;
    const intercept = (event) => {
      const message = JSON.parse(event.data);
      if (message.method !== "Fetch.requestPaused") return;
      const p = message.params;
      void (async () => {
        const method = p.request.method;
        let fail = false;
        if (method === "PUT" && failPut) {
          failPut = false;
          fail = true;
        } else if (method === "DELETE") {
          deleteRequests++;
          if (failDelete) {
            failDelete = false;
            fail = true;
          }
        }
        if (fail)
          await send("Fetch.fulfillRequest", {
            requestId: p.requestId,
            responseCode: 500,
            responseHeaders: [
              { name: "content-type", value: "application/json" },
            ],
            body: Buffer.from(
              JSON.stringify({
                code: "INTERNAL_ERROR",
                message: "Controlled failure",
                requestId: "m2-fault",
              }),
            ).toString("base64"),
          });
        else await send("Fetch.continueRequest", { requestId: p.requestId });
      })().catch((error) => {
        interceptError = error;
      });
    };
    socket.addEventListener("message", intercept);
    await send("Fetch.enable", {
      patterns: [
        { urlPattern: baseUrl + "/api/customers/*", requestStage: "Request" },
      ],
    });
    try {
      await click("Xác nhận xóa");
      await until('!!document.querySelector("dialog[open] [role=alert]")');
      await ready(true);
      assert.equal(deleteRequests, 0, "Failed PUT must not send DELETE");
      await until(
        'Array.from(document.querySelectorAll("dialog[open] button")).some(b=>b.textContent.trim()==="Bỏ qua và đóng"&&!b.disabled)',
      );
      await click("Bỏ qua và đóng");
      await until('!document.querySelector("dialog[open]")');
      await until(
        'Array.from(document.querySelectorAll("button[aria-label]")).some(b=>b.getAttribute("aria-label")?.startsWith("Xóa địa chỉ ")&&!b.disabled)',
      );
      await evaluate(
        `document.querySelector('article[aria-label="Địa chỉ mặc định"] button[aria-label^="Xóa địa chỉ "]').click();true`,
      );
      await until(
        '!!document.querySelector("dialog[open] select[name=replacement]")',
      );
      await evaluate(
        `(()=>{const s=document.querySelector('select[name=replacement]');s.value=${JSON.stringify(replacement)};s.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`,
      );
      await click("Xác nhận xóa");
      await until(
        'document.querySelector("dialog[open]")?.textContent.includes("Đã chuyển mặc định")',
      );
      await ready(true);
      const partial = await evaluate(
        `fetch('/api/customers/'+${JSON.stringify(customer.id)}).then(r=>r.json())`,
      );
      assert.equal(partial.customer.addresses.length, 2);
      assert.equal(
        partial.customer.addresses.find((a) => a.id === replacement).isDefault,
        true,
      );
      step("DELETE_PARTIAL_REQUIRES_ACKNOWLEDGEMENT");
      assert.equal(
        await evaluate(
          'Array.from(document.querySelectorAll("dialog[open] button")).find(b=>b.textContent.trim()==="Xác nhận xóa")?.disabled === true',
        ),
        true,
      );
      await until(
        'Array.from(document.querySelectorAll("dialog[open] button")).some(b=>b.textContent.trim()==="Bỏ qua và đóng"&&!b.disabled)',
      );
      assert.equal(deleteRequests, 1, "GET cannot repeat the failed DELETE");
      await click("Bỏ qua và đóng");
      await until('!document.querySelector("dialog[open]")');
      await until(
        `!document.querySelector('article[data-address-id="${currentDefault}"] button[aria-label^="Xóa địa chỉ "]').disabled`,
      );
      await evaluate(
        `document.querySelector('article[data-address-id="${currentDefault}"] button[aria-label^="Xóa địa chỉ "]').click();true`,
      );
      await until('!!document.querySelector("dialog[open]")');
      await click("Xác nhận xóa");
      await until('!document.querySelector("dialog[open]")');
      assert.equal(deleteRequests, 2);
      assert.equal(interceptError, undefined);
    } finally {
      try {
        await send("Fetch.disable");
      } finally {
        socket.removeEventListener("message", intercept);
      }
    }
    step("DELETE_DIALOG_CLOSED");
    await until('!document.querySelector("dialog[open]")');
    await ready();

    step("DELETE_SERVER_CONFIRMED");
    detail = await evaluate(
      `fetch('/api/customers/'+${JSON.stringify(customer.id)}).then(r=>r.json())`,
    );
    assert.equal(detail.customer.addresses.length, 1);
    assert.equal(detail.customer.addresses[0].id, replacement);
    assert.equal(detail.customer.addresses[0].isDefault, true);

    step("DELETE_UI_RECONCILED");
    // Await UI settlement: Customer route, idle status, single address card with replacement ID and default flag, disabled delete button
    await until(`(()=>{
      if (location.pathname !== '/customers/' + ${JSON.stringify(customer.id)}) return false;
      if (document.querySelector('dialog[open]')) return false;
      const statuses = Array.from(document.querySelectorAll('[role=status]'));
      if (statuses.some(e => e.textContent.includes('Đang tải') || e.textContent.includes('Chưa đối chiếu'))) return false;
      const cards = Array.from(document.querySelectorAll('main article[data-address-id]'));
      if (cards.length !== 1) return false;
      const card = cards[0];
      if (card.getAttribute('data-address-id') !== ${JSON.stringify(replacement)}) return false;
      if (card.getAttribute('aria-label') !== 'Địa chỉ mặc định') return false;
      const delButtons = Array.from(document.querySelectorAll('button[aria-label^="Xóa địa chỉ "]'));
      if (delButtons.length !== 1) return false;
      return delButtons[0].disabled === true;
    })()`);

    step("DELETE_LAST_ACTION_DISABLED");
    const uiStatus = await evaluate(`(()=>{
      const cards = Array.from(document.querySelectorAll('main article[data-address-id]'));
      const delButtons = Array.from(document.querySelectorAll('button[aria-label^="Xóa địa chỉ "]'));
      const card = cards[0];
      return {
        cardCount: cards.length,
        remainingId: card?.getAttribute('data-address-id') ?? null,
        isDefault: card?.getAttribute('aria-label') === 'Địa chỉ mặc định',
        buttonCount: delButtons.length,
        buttonDisabled: delButtons[0]?.disabled === true,
      };
    })()`);
    assert.equal(uiStatus.cardCount, 1);
    assert.equal(uiStatus.remainingId, replacement);
    assert.equal(uiStatus.isDefault, true);
    assert.equal(uiStatus.buttonCount, 1);
    assert.equal(uiStatus.buttonDisabled, true);

    step("DELETE_COMMITTED_RESPONSE_LOSS");
    await click("Thêm địa chỉ");
    await until(
      '!!document.querySelector("dialog[open] textarea[name=addressText]")',
    );
    await fill("addressText", "Địa chỉ kiểm thử mất phản hồi DELETE");
    await click("Lưu địa chỉ");
    await until('!document.querySelector("dialog[open]")');
    await ready();
    step("DELETE_LOST_RESPONSE_ADDRESS_READY");
    const deletionFixture = await evaluate(
      `fetch('/api/customers/'+${JSON.stringify(customer.id)}).then(r=>r.json())`,
    );
    const toDelete = deletionFixture.customer.addresses.find(
      (a) => !a.isDefault,
    );
    assert.ok(
      toDelete,
      "A nondefault address is available for a committed DELETE",
    );
    step("DELETE_LOST_RESPONSE_DRAWER_OPEN");
    await evaluate(
      `document.querySelector('article[data-address-id="${toDelete.id}"] button[aria-label^="Xóa địa chỉ "]').click();true`,
    );
    await until('!!document.querySelector("dialog[open]")');
    await loseOneCommittedResponse("DELETE", async (counts) => {
      await click("Xác nhận xóa");
      await until(
        'Array.from(document.querySelectorAll("main button")).some(b=>b.textContent.trim()==="Đã kiểm tra xong"&&!b.disabled)',
      );
      step("DELETE_LOST_RESPONSE_RECONCILE_READY");
      assert.equal(counts().responses, 1, "Only one committed DELETE was sent");
      const deleted = await evaluate(
        `fetch('/api/customers/'+${JSON.stringify(customer.id)}).then(r=>r.json())`,
      );
      assert.equal(
        deleted.customer.addresses.some((a) => a.id === toDelete.id),
        false,
        "Server committed the DELETE before its response was lost",
      );
      assert.equal(
        await evaluate(
          'Array.from(document.querySelectorAll("main button")).find(b=>b.textContent.trim()==="Thêm địa chỉ")?.disabled === true',
        ),
        true,
        "Parent mutations stay blocked pending user acknowledgement",
      );
      step("DELETE_LOST_RESPONSE_ACKNOWLEDGE");
      await click("Đã kiểm tra xong");
      await until(
        'Array.from(document.querySelectorAll("main button")).some(b=>b.textContent.trim()==="Thêm địa chỉ"&&!b.disabled)',
      );
      assert.equal(
        counts().responses,
        1,
        "GET and acknowledgement never repeat DELETE",
      );
    });
    await ready();

    step("FOCUS_ADD_ADDRESS_OPENED");
    // Ensure initial focus is on another control (heading) before user clicks trigger
    await evaluate(`(()=>{
      const h1 = document.querySelector('h1#customer-heading');
      if (h1) h1.focus();
      return document.activeElement === h1;
    })()`);
    // Click trigger with real CDP pointer interaction
    await clickPointer("Thêm địa chỉ");
    await until('!!document.querySelector("dialog[open]")');
    // Ensure focus moved inside modal dialog
    await until(
      'document.querySelector("dialog[open]").contains(document.activeElement)',
    );
    assert.equal(
      await evaluate(
        'document.querySelector("dialog[open]").contains(document.activeElement)',
      ),
      true,
    );

    step("FOCUS_FORWARD_TAB_CONTAINMENT");
    for (let i = 0; i < 12; i++) {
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
        await evaluate(
          'document.querySelector("dialog[open]").contains(document.activeElement)',
        ),
        true,
      );
    }

    step("FOCUS_REVERSE_TAB_CONTAINMENT");
    for (let i = 0; i < 12; i++) {
      await send("Input.dispatchKeyEvent", {
        type: "keyDown",
        key: "Tab",
        code: "Tab",
        windowsVirtualKeyCode: 9,
        modifiers: 8,
      });
      await send("Input.dispatchKeyEvent", {
        type: "keyUp",
        key: "Tab",
        code: "Tab",
        windowsVirtualKeyCode: 9,
        modifiers: 8,
      });
      assert.equal(
        await evaluate(
          'document.querySelector("dialog[open]").contains(document.activeElement)',
        ),
        true,
      );
    }

    step("FOCUS_ESCAPE_CLOSED");
    await send("Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "Escape",
      code: "Escape",
      windowsVirtualKeyCode: 27,
    });
    await send("Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "Escape",
      code: "Escape",
      windowsVirtualKeyCode: 27,
    });
    await until('!document.querySelector("dialog[open]")');

    step("FOCUS_TRIGGER_RESTORED");
    await until(`(()=>{
      const trigger = ${button("Thêm địa chỉ")};
      const active = document.activeElement;
      return active === trigger && (active.getAttribute('aria-label') ?? active.textContent.trim()) === "Thêm địa chỉ";
    })()`);
    assert.equal(
      await evaluate(`document.activeElement === ${button("Thêm địa chỉ")}`),
      true,
    );

    step("FOCUS_FALLBACK_REMOVED_TRIGGER");
    // Open dialog using verified focus + click helper
    await clickWithVerifiedFocus("Thêm địa chỉ");
    await until('!!document.querySelector("dialog[open]")');
    // Simulate removed trigger by disconnecting the button while dialog is open
    await evaluate(`(()=>{
      const btn = ${button("Thêm địa chỉ")};
      if (btn) btn.remove();
      return true;
    })()`);
    // Close with Escape
    await send("Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "Escape",
      code: "Escape",
      windowsVirtualKeyCode: 27,
    });
    await send("Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "Escape",
      code: "Escape",
      windowsVirtualKeyCode: 27,
    });
    await until('!document.querySelector("dialog[open]")');
    // Focus must fall back to live heading
    await until(
      'document.activeElement === document.querySelector("h1#customer-heading")',
    );
    assert.equal(
      await evaluate(
        'document.activeElement === document.querySelector("h1#customer-heading")',
      ),
      true,
    );
    step("SAVE_OPEN_LONG_CONTENT");
    await navigate("/customers");
    await dismissToastFeedback();
    await click("Thêm khách hàng");
    await until('!!document.querySelector("dialog[open] input[name=name]")');
    const longName = "Tên khách hàng dài ".repeat(20).slice(0, 199) + "Z";
    const longAddress =
      "Địa chỉ giao nhận tổng hợp dài ".repeat(100).slice(0, 1999) + "Z";
    await fill("name", longName);
    await fill("phone", "0912345679");
    await fill("addressText", longAddress);
    const beforeOpenPosts = createPosts;
    await observeCreateSubmit();
    let submitted = false;
    let heldRead;
    let holdError;
    const holdCreateRead = ({ data }) => {
      const event = JSON.parse(data);
      if (event.method !== "Fetch.requestPaused") return;
      const { requestId, request } = event.params;
      if (new URL(request.url).pathname === "/api/customers") {
        if (request.method === "POST") submitted = true;
        if (submitted && request.method === "GET" && !heldRead) {
          heldRead = requestId;
          return;
        }
      }
      void send("Fetch.continueRequest", { requestId }).catch((error) => {
        holdError = error;
      });
    };
    socket.addEventListener("message", holdCreateRead);
    await send("Fetch.enable", {
      patterns: [
        { urlPattern: baseUrl + "/api/customers*", requestStage: "Request" },
      ],
    });
    try {
      await click("Tạo khách hàng");
      for (let attempt = 0; attempt < 100 && !heldRead && !holdError; attempt++)
        await delay(50);
      assert.ok(
        heldRead && !holdError,
        "Create schedules a genuine reconciliation read",
      );
      await until(
        `!!document.querySelector('dialog[open] form[aria-busy=true] fieldset:disabled')`,
      );
      assert.equal(
        await evaluate(
          `document.querySelectorAll('[data-toast-action]').length`,
        ),
        0,
      );
      await capturePng(`${prefix}-create-reconciling.png`);
      await send("Fetch.continueRequest", { requestId: heldRead });
    } finally {
      socket.removeEventListener("message", holdCreateRead);
      await send("Fetch.disable");
    }
    await until(
      '!document.querySelector("dialog[open]") && !!document.querySelector("[data-toast-action] a")',
    );
    assert.equal(await evaluate("location.pathname"), "/customers");
    const viewHref = await evaluate(
      `document.querySelector("[data-toast-action] a").getAttribute("href")`,
    );
    assert.match(viewHref, /^\/customers\/[^/]+$/);
    assert.equal(
      await evaluate(
        `(()=>{const link=document.querySelector("[data-toast-action] a");link.focus();return document.activeElement===link;})()`,
      ),
      true,
    );
    await pressEnter();
    await until(`location.pathname === ${JSON.stringify(viewHref)}`);
    await ready();
    assert.deepEqual(await evaluate("window.nexoraCreateSubmissions"), [
      { label: "Tạo khách hàng", owned: true },
    ]);
    assert.equal(
      createPosts - beforeOpenPosts,
      1,
      "open-profile Create sends one POST",
    );
    const stressId = await evaluate('location.pathname.split("/").at(-1)');
    const stress = await evaluate(
      `fetch('/api/customers/'+${JSON.stringify(stressId)}).then(r=>r.json())`,
    );
    assert.equal(stress.customer.name.length, 200);
    assert.equal(stress.customer.addresses[0].addressText.length, 2000);
    await snapshot("detail-long");
    await click("Sửa thông tin khách hàng");
    await until(
      '!!document.querySelector("dialog[open] input[name=status]:checked")',
    );
    await capturePng(`${prefix}-edit-long-data.png`);
    await click("Đóng biểu mẫu");
    await until('!document.querySelector("dialog[open]")');
    step("CUSTOMER_MOBILE_NAVIGATION");
    await send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await until(
      `document.querySelector('header button[aria-expanded]')?.getAttribute('aria-label')==='Mở menu di động'`,
    );
    const previousScroll = await evaluate("document.body.style.overflow");
    await evaluate(
      `document.querySelector('header button[aria-expanded]').click();true`,
    );
    await until(
      `!!document.querySelector('dialog[open] a[href="/customers"]')`,
    );
    await evaluate(
      `document.querySelector('dialog[open] a[href="/customers"]').click();true`,
    );
    await until(
      'location.pathname==="/customers"&&!document.querySelector("dialog[open]")',
    );
    await ready();
    assert.equal(
      await evaluate("document.body.style.overflow"),
      previousScroll,
    );
    await evaluate(
      `document.querySelector('header button[aria-expanded]').click();true`,
    );
    await until('!!document.querySelector("dialog[open]")');
    assert.equal(
      await evaluate(
        `document.querySelector('dialog[open] a[href="/customers"]').getAttribute('aria-current')`,
      ),
      "page",
    );
    await send("Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "Escape",
      code: "Escape",
      windowsVirtualKeyCode: 27,
    });
    await send("Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "Escape",
      code: "Escape",
      windowsVirtualKeyCode: 27,
    });
    await until('!document.querySelector("dialog[open]")');
    await send("Emulation.clearDeviceMetricsOverride");
    step("CUSTOMER_MANUAL_LINE_STATUS");
    await evaluate(
      `document.querySelector('#customer-tab-ACTIVE').focus();document.querySelector('#customer-tab-ACTIVE').click();true`,
    );
    await ready();
    assert.equal(
      await evaluate('new URLSearchParams(location.search).get("status")'),
      "ACTIVE",
    );
    const filtered = await evaluate(
      'fetch("/api/customers?status=ACTIVE").then(r=>r.json())',
    );
    assert.equal(
      await evaluate('document.querySelectorAll("tbody tr").length'),
      filtered.customers.length,
    );
    assert.equal(
      await evaluate(
        `document.querySelector('#customer-tab-all').textContent.trim().endsWith(${JSON.stringify(String(filtered.stats.total))})`,
      ),
      true,
    );
    await listKey(send, "End", 35);
    assert.equal(
      await evaluate("document.activeElement.id"),
      "customer-tab-INACTIVE",
    );
    assert.equal(
      await evaluate('new URLSearchParams(location.search).get("status")'),
      "ACTIVE",
      "End moves focus without changing the accepted filter",
    );
    await listKey(send, "Enter", 13);
    await until(
      'new URLSearchParams(location.search).get("status")==="INACTIVE"',
    );
    await ready();
    assert.equal(
      await evaluate('new URLSearchParams(location.search).get("status")'),
      "INACTIVE",
    );
    await listKey(send, "Home", 36);
    assert.equal(
      await evaluate("document.activeElement.id"),
      "customer-tab-all",
    );
    assert.equal(
      await evaluate('new URLSearchParams(location.search).get("status")'),
      "INACTIVE",
      "Home moves focus without changing the accepted filter",
    );
    await listKey(send, " ", 32);
    await until('!new URLSearchParams(location.search).has("status")');
    await ready();
    assert.equal(
      await evaluate('new URLSearchParams(location.search).has("status")'),
      false,
    );
    await verifyCustomerPower({
      send,
      evaluate,
      socket,
      baseUrl,
      ready,
      snapshot,
      click,
      checks,
    });
    step("TABLE_KEYBOARD_FOCUS_RING");
    await evaluate(
      "document.querySelector('main [role=region][tabindex]').focus();true",
    );
    await send("Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "ArrowRight",
      code: "ArrowRight",
      windowsVirtualKeyCode: 39,
    });
    await send("Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "ArrowRight",
      code: "ArrowRight",
      windowsVirtualKeyCode: 39,
    });
    const focusRing = await evaluate(
      "(()=>{const el=document.querySelector('main [role=region][tabindex]'),s=getComputedStyle(el);return {active:document.activeElement===el,visible:el.matches(':focus-visible'),width:s.outlineWidth,style:s.outlineStyle};})()",
    );
    assert.deepEqual(focusRing, {
      active: true,
      visible: true,
      width: "2px",
      style: "solid",
    });
    await snapshot("table-keyboard-focus");
    await snapshot("populated-final");
    step("SHARED_LIST_STANDARDIZATION");
    await verifyCustomerListPresentation({
      send,
      evaluate,
      socket,
      baseUrl,
      until,
      snapshot,
    });
    await writeFile(
      join(directory, `${prefix}.json`),
      JSON.stringify(
        {
          sourceCommit: process.env.GITHUB_SHA ?? null,
          records,
          createGeometry,
          createValidationCapture,
        },
        null,
        2,
      ) + "\n",
    );
    console.log(
      `Customer ${prefix} real API/UI CRUD, default/delete, history, keyboard and ten viewport evidence PASS`,
    );
    return customer.id;
  } finally {
    socket.removeEventListener("message", observeCustomerRequests);
    await send("Emulation.clearDeviceMetricsOverride").catch(() => {});
  }
}
