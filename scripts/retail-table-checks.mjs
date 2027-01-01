/* global document, getComputedStyle, innerWidth */
import assert from "node:assert/strict";
import { listFrames } from "./list-presentation-checks.mjs";
import { pickerPointer } from "./retail-column-picker-checks.mjs";

function tableGeometry() {
  const table = document.querySelector("table"),
    viewport = table.parentElement;
  const header = table.tHead.rows[0],
    row = table.querySelector(
      "tbody tr[data-package-id],tbody tr[data-skeleton]",
    );
  const rect = (e) => {
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return {
      left: r.left,
      right: r.right,
      top: r.top,
      bottom: r.bottom,
      width: r.width,
      height: r.height,
    };
  };
  const column = (id) =>
    [...header.cells].findIndex((c) => c.dataset.column === id);
  const selection = column("selection"),
    tracking = column("trackingCode");
  const ordinary = [...header.cells].findIndex(
    (c) => !["selection", "trackingCode"].includes(c.dataset.column),
  );
  const i = selection >= 0 ? row?.cells[selection] : null,
    t = row?.cells[tracking];
  return {
    visible: !!table.getBoundingClientRect().width,
    viewport: rect(viewport),
    scroll: viewport.scrollLeft,
    max: viewport.scrollWidth - viewport.clientWidth,
    maxY: viewport.scrollHeight - viewport.clientHeight,
    selection: rect(i),
    tracking: rect(t),
    selectionHeader: rect(selection >= 0 ? header.cells[selection] : null),
    trackingHeader: rect(header.cells[tracking]),
    ordinary: rect(row?.cells[ordinary]),
    selectionPosition: i ? getComputedStyle(i).position : null,
    trackingPosition: t ? getComputedStyle(t).position : null,
    selectionOpaque: i
      ? getComputedStyle(i).backgroundColor !== "rgba(0, 0, 0, 0)"
      : null,
    opaque: t
      ? getComputedStyle(t).backgroundColor !== "rgba(0, 0, 0, 0)"
      : null,
    headerShadow: getComputedStyle(header.cells[tracking]).boxShadow,
    noBodyOverflow: document.documentElement.scrollWidth <= innerWidth,
  };
}
const near = (actual, expected, label) =>
  assert.ok(Math.abs(actual - expected) < 2, label);
export async function inspectRetailStickyGeometry(evaluate) {
  const m = await evaluate(`(${tableGeometry.toString()})()`);
  if (!m.visible) return m; // Mobile cards own the display at hidden-table breakpoints.
  assert.ok(m.tracking && m.trackingHeader);
  assert.equal(m.trackingPosition, "sticky");
  assert.equal(m.opaque, true);
  assert.equal(m.headerShadow, "none");
  assert.equal(m.noBodyOverflow, true);
  near(
    m.tracking.left,
    m.trackingHeader.left,
    "tracking header/body alignment",
  );
  assert.ok(m.selection && m.selectionHeader);
  assert.equal(m.selectionOpaque, true);
  assert.equal(m.selectionPosition, "sticky");
  near(m.selection.left, m.viewport.left, "selection pinned at viewport");
  near(
    m.selection.left,
    m.selectionHeader.left,
    "selection header/body alignment",
  );
  near(
    m.tracking.left,
    m.selection.right,
    "tracking adjacent to actual selection",
  );
  if (m.max > 0) {
    near(m.selection.width, 40, "selection width in overflow");
    near(m.tracking.width, 184, "tracking width in overflow");
  }
  return m;
}
async function settleViewport(evaluate) {
  await listFrames(evaluate);
  // Resize can start finite AppShell transitions that change the scrollport.
  await evaluate(`Promise.all(document.getAnimations()
    .filter(animation => animation.playState === 'running' &&
      animation.effect?.getComputedTiming().endTime < Infinity)
    .map(animation => animation.finished.catch(() => {}))).then(() => true)`);
  await listFrames(evaluate);
}

async function hoverSample(evaluate) {
  return evaluate(
    `(async()=>{const row=document.querySelector('tbody tr[data-package-id]');if(!row)throw Error('ACTUAL_RETAIL_ROW_REQUIRED');await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));await Promise.all(row.getAnimations({subtree:true}).filter(a=>a.playState==='running'&&a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));const table=row.closest('table'),keys=[...table.tHead.rows[0].cells].map(c=>c.dataset.column),probe=document.createElement('span');document.body.append(probe);function token(t){probe.style.backgroundColor='var('+t+')';return getComputedStyle(probe).backgroundColor;}function effective(e){while(e){const color=getComputedStyle(e).backgroundColor;if(color!=='rgba(0, 0, 0, 0)'&&color!=='transparent')return color;e=e.parentElement;}return null;}try{return{hovered:row.matches(':hover'),row:getComputedStyle(row).backgroundColor,selection:effective(row.cells[keys.indexOf('selection')]),tracking:effective(row.cells[keys.indexOf('trackingCode')]),normal:effective(row.cells[keys.findIndex(k=>!['selection','trackingCode'].includes(k))]),trackingOpaque:getComputedStyle(row.cells[keys.indexOf('trackingCode')]).backgroundColor!=='rgba(0, 0, 0, 0)',expected:token(row.matches(':hover')?'--color-surface-subtle':'--color-surface')};}finally{probe.remove();}})()`,
  );
}
export async function verifyRetailSticky({
  send,
  evaluate,
  until,
  click,
  key,
  viewports,
  origin,
}) {
  const rows = [];
  for (const preset of ["Cơ bản", "Tất cả", "Mặc định"]) {
    await click("Tùy chỉnh cột hiển thị");
    await until("!!document.querySelector('[role=dialog]')");
    await click(preset);
    await click("Đã xong");
    for (const [width, height] of viewports) {
      await send("Emulation.setDeviceMetricsOverride", {
        width,
        height,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await settleViewport(evaluate);
      await evaluate(
        "document.querySelector('table').parentElement.scrollLeft=0;true",
      );
      await listFrames(evaluate);
      const start = await inspectRetailStickyGeometry(evaluate);
      if (!start.visible) continue;
      for (const portion of [0.5, 1]) {
        const requested = await evaluate(
          `(()=>{const v=document.querySelector('table').parentElement;const target=(v.scrollWidth-v.clientWidth)*${portion};v.scrollLeft=target;return target;})()`,
        );
        await listFrames(evaluate);
        const m = await inspectRetailStickyGeometry(evaluate);
        if (m.max > 0) {
          const travel = m.scroll - start.scroll;
          const ordinaryTravel =
            start.ordinary.left -
            start.viewport.left -
            (m.ordinary.left - m.viewport.left);
          assert.ok(
            Math.abs(m.scroll - Math.min(requested, m.max)) <= 0.5,
            `scroll settles at requested offset: ${JSON.stringify({ preset, width, requested, actual: m.scroll })}`,
          );
          assert.ok(
            Math.abs(ordinaryTravel - travel) <= 0.25,
            `ordinary cell tracks scroll delta: ${JSON.stringify({ preset, width, travel, ordinaryTravel })}`,
          );
        }
        rows.push({
          preset,
          width,
          scroll: m.scroll,
          max: m.max,
          selectionWidth: m.selection?.width,
          offset: m.tracking.left - m.viewport.left,
        });
      }
    }
  }
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1024,
    height: 768,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await listFrames(evaluate);
  // Actions visibility is changed through the picker while Selection stays pinned.
  await click("Tùy chỉnh cột hiển thị");
  await until("!!document.querySelector('[role=dialog]')");
  const checkbox =
    '[role=dialog] [aria-label="Danh sách cột hiển thị"] label:nth-child(2) input[type=checkbox]';
  assert.equal(
    await evaluate(
      `document.querySelector(${JSON.stringify(checkbox)}).checked`,
    ),
    true,
  );
  await pickerPointer(send, evaluate, checkbox);
  await click("Đã xong");
  await until("!document.querySelector('th[data-column=actions]')");
  await evaluate(
    "document.querySelector('table').parentElement.scrollLeft=400;true",
  );
  await listFrames(evaluate);
  const hidden = await inspectRetailStickyGeometry(evaluate);
  assert.ok(hidden.selection);
  await click("Làm mới");
  await until(
    "document.querySelector('[data-read-state]')?.dataset.readState==='ready'",
  );
  assert.equal(
    await evaluate("!!document.querySelector('th[data-column=actions]')"),
    false,
    "visibility survives refresh",
  );
  await click("Tùy chỉnh cột hiển thị");
  await pickerPointer(send, evaluate, checkbox);
  await click("Đã xong");
  await until("!!document.querySelector('th[data-column=actions]')");
  await listFrames(evaluate);
  await inspectRetailStickyGeometry(evaluate);
  // Both real sidebar states at a desktop viewport.
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await listFrames(evaluate);
  for (let n = 0; n < 2; n++) {
    const toggle = await evaluate(
      "(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.getClientRects().length&&/^(Thu gọn|Mở rộng) thanh điều hướng$/.test(b.getAttribute('aria-label')??''));if(!b)return null;b.click();return b.getAttribute('aria-label');})()",
    );
    if (!toggle) break;
    await listFrames(evaluate);
    await inspectRetailStickyGeometry(evaluate);
  }
  // Native pointer hover, opaque backgrounds and mouse leave in both horizontal states.
  for (const fraction of [0, 0.5]) {
    await evaluate(
      `(()=>{const v=document.querySelector('table').parentElement;v.scrollLeft=(v.scrollWidth-v.clientWidth)*${fraction};v.scrollTop=0;return true;})()`,
    );
    await listFrames(evaluate);
    for (const target of ["normal", "selection", "trackingCode"]) {
      const point = await evaluate(
        `(()=>{const table=document.querySelector('table'),v=table.parentElement,vr=v.getBoundingClientRect(),row=table.querySelector('tbody tr[data-package-id]'),keys=[...table.tHead.rows[0].cells].map(c=>c.dataset.column),sticky=row.cells[keys.indexOf('trackingCode')].getBoundingClientRect();let cell=targetPlaceholder;function point(c){const r=c.getBoundingClientRect();return{x:(Math.max(r.left,targetPlaceholder2)+Math.min(r.right,vr.right-2))/2,y:r.top+r.height/2};}return point(cell);})()`
          .replace(
            "targetPlaceholder2",
            target === "normal" ? "sticky.right+2" : "vr.left",
          )
          .replace(
            "targetPlaceholder",
            target === "normal"
              ? "[...row.cells].find((c,i)=>!['selection','trackingCode'].includes(keys[i])&&c.getBoundingClientRect().right>sticky.right+4&&c.getBoundingClientRect().left<vr.right-4)"
              : `row.cells[keys.indexOf(${JSON.stringify(target)})]`,
          ),
      );
      await send("Input.dispatchMouseEvent", { type: "mouseMoved", ...point });
      const m = await hoverSample(evaluate);
      assert.equal(m.hovered, true);
      for (const color of [m.row, m.selection, m.tracking, m.normal])
        assert.equal(
          color,
          m.expected,
          "row and both sticky backgrounds synchronize",
        );
      assert.equal(m.trackingOpaque, true);
    }
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 2, y: 2 });
    const m = await hoverSample(evaluate);
    assert.equal(m.hovered, false);
    for (const color of [m.row, m.selection, m.tracking, m.normal])
      assert.equal(color, m.expected);
  }
  // Header intersections remain on top after real vertical scrolling; no no-op PASS.
  const header = await evaluate(
    "(()=>{const t=document.querySelector('table'),v=t.parentElement;const max=v.scrollHeight-v.clientHeight;v.scrollTop=Math.min(100,max);return {max,top:v.scrollTop};})()",
  );
  assert.ok(
    header.max > 0 && header.top > 0,
    "populated sticky fixture must actually scroll vertically",
  );
  await listFrames(evaluate);
  assert.equal(
    await evaluate(
      "(()=>{const e=document.querySelector('th[data-column=trackingCode]'),r=e.getBoundingClientRect();return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('th')===e;})()",
    ),
    true,
  );
  await evaluate(
    "document.querySelector('table').parentElement.scrollTo(0, 0);true",
  );
  await listFrames(evaluate);
  await click("Tùy chỉnh cột hiển thị");
  await until("!!document.querySelector('[role=dialog]')");
  assert.equal(
    await evaluate(
      "(()=>{const p=document.querySelector('[role=dialog]'),r=p.getBoundingClientRect();return p.contains(document.elementFromPoint(r.left+20,r.top+20));})()",
    ),
    true,
    "picker above sticky table",
  );
  await click("Đã xong");
  for (const selector of [
    "tbody tr[data-package-id] td[data-column=actions] button:first-of-type",
    "tbody tr[data-package-id] td[data-column=trackingCode] button",
  ]) {
    const hit = await evaluate(`(()=>{
      const button=document.querySelector(${JSON.stringify(selector)}), rect=button.getBoundingClientRect();
      return button.contains(document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2));
    })()`);
    assert.equal(hit, true, `Detail pointer reaches ${selector}`);
    await pickerPointer(send, evaluate, selector);
    await until(
      "!!document.querySelector('dialog[open] [data-detail-state=ready]')",
    );
    assert.equal(
      await evaluate(
        "(()=>{const d=document.querySelector('dialog[open]'),r=d.getBoundingClientRect();return d.contains(document.elementFromPoint(r.left+r.width/2,r.top+20));})()",
      ),
      true,
      "native detail above table",
    );
    await key("Escape");
    await until("!document.querySelector('dialog[open]')");
  }
  await send("Browser.grantPermissions", {
    origin,
    permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"],
  });
  const trackingCell = "tbody tr[data-package-id] td[data-column=trackingCode]";
  const copy = trackingCell + ' button[data-presentation="compact"]';
  const expected = await evaluate(
    `document.querySelector(${JSON.stringify(trackingCell + ' button[data-presentation="inline"]')}).textContent.trim()`,
  );
  await pickerPointer(send, evaluate, copy);
  await until(
    `document.querySelector(${JSON.stringify(trackingCell + " [role=status]")})?.textContent === "Đã sao chép mã vận đơn"`,
  );
  assert.equal(
    await evaluate(
      `document.querySelector(${JSON.stringify(copy)}).getAttribute("aria-label")`,
    ),
    `Sao chép mã vận đơn ${expected}`,
  );
  assert.equal(await evaluate("navigator.clipboard.readText()"), expected);
  console.log(
    "RETAIL_STICKY_GEOMETRY",
    JSON.stringify({
      rows,
      hiddenOffset: hidden.tracking.left - hidden.viewport.left,
    }),
  );
  return rows;
}

export async function verifyRetailNumeric({
  send,
  evaluate,
  until,
  key,
  click,
}) {
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await listFrames(evaluate);
  const id = "00000000-0000-4000-8000-000000000102";
  const values = await evaluate(
    `(()=>{const row=document.querySelector('tr[data-package-id="${id}"]');if(!row)throw Error('FRACTIONAL_SOURCE_ROW_REQUIRED');const keys=[...row.closest('table').tHead.rows[0].cells].map(c=>c.dataset.column);return Object.fromEntries(keys.map((key,i)=>[key,row.cells[i].textContent.trim()]));})()`,
  );
  for (const [field, expected] of Object.entries({
    weightKg: "2",
    freightUnitPrice: "¥1,250/kg",
    domesticShipCNY: "¥22",
    valueCNY: "¥1,000",
    totalAmountVND: "25.000đ",
  }))
    assert.equal(values[field], expected, "fractional source list " + field);
  await click("Làm mới");
  await until(
    "document.querySelector('[data-read-state]')?.dataset.readState==='ready'",
  );
  assert.equal(
    await evaluate(`!!document.querySelector('tr[data-package-id="${id}"]')`),
    true,
    "refresh retains fractional source row",
  );
  await send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await listFrames(evaluate);
  const tracking = 'button[aria-label="Xem chi tiết kiện hàng FIXTURE0002"]';
  const card = `[data-mobile-shipment]:has(${tracking})`;
  const text = await evaluate(
    `document.querySelector(${JSON.stringify(card)}).textContent`,
  );
  assert.match(text, /2 kg/);
  assert.doesNotMatch(text, /2\.999 kg/);
  assert.ok(text.includes("25.000đ"));
  const assignment = `${card} [data-mobile-customer] button`;
  const assignmentState = await evaluate(
    `(() => { const b = document.querySelector(${JSON.stringify(assignment)}); return b ? [b.textContent.trim(), b.disabled] : null; })()`,
  );
  assert.deepEqual(assignmentState, ["Gắn khách hàng", false]);
  await pickerPointer(send, evaluate, assignment);
  await until(
    "!!document.querySelector('dialog[open][aria-label=\"Gắn khách hàng\"]')",
  );
  assert.equal(
    await evaluate("!!document.querySelector('[data-detail-state]')"),
    false,
    "mobile assign trigger must not simultaneously open shipment detail",
  );
  await key("Escape");
  await until("!document.querySelector('dialog[open]')");
  // Target the tracking display to verify the existing pointer-to-drawer path.
  await pickerPointer(send, evaluate, tracking);
  await until(
    "!!document.querySelector('dialog[open] [data-detail-state=ready]')",
  );
  const detail = await evaluate(
    "document.querySelector('dialog[open]').textContent",
  );
  assert.ok(detail.includes("2.999 kg"));
  assert.ok(detail.includes("¥1,250.99/kg"));
  assert.ok(detail.includes("25.000,5 đ"));
  for (const activation of ["Enter", " "]) {
    await key("Escape");
    await until("!document.querySelector('dialog[open]')");
    await evaluate(
      `document.querySelector(${JSON.stringify(tracking)}).focus();true`,
    );
    await key(activation);
    await until(
      "!!document.querySelector('dialog[open] [data-detail-state=ready]')",
    );
  }
  await key("Escape");
  await until("!document.querySelector('dialog[open]')");
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1024,
    height: 768,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await listFrames(evaluate);
  console.log(
    "RETAIL_NUMERIC_DISPLAY",
    JSON.stringify({
      list: values.weightKg,
      detailWeight: "2.999",
      mobileWeight: "2",
      currencyPreserved: true,
    }),
  );
}

export async function verifyRetailSelection({
  send,
  evaluate,
  until,
  navigate,
  click,
  select,
  type,
  key,
  origin,
  capture,
}) {
  const viewport = (width, height) =>
    send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });
  const node = (selector) =>
    `document.querySelector(${JSON.stringify(selector)})`;
  const header = node("thead [data-column=selection] input");
  const pageRows = "tbody tr[data-package-id]";
  const rowInput = (position) =>
    `${pageRows}:nth-child(${position}) [data-column=selection] input`;
  const count = node("[data-retail-selected-count]");
  const listState = node("[data-read-state]");
  const ready = (page) =>
    until(
      `${listState}?.dataset.readState==='ready' && Number(new URLSearchParams(location.search).get('page') ?? 1) === ${page}`,
    );
  const share = "button[data-retail-bulk-action=share]";
  const bulkCustomer = "button[data-retail-bulk-action=customer]";
  const expectCount = (number) => {
    const shareLabel = number ? `Chia sẻ (${number})` : "Chia sẻ kiện hàng";
    const bulkLabel = number
      ? `Cập nhật khách hàng hàng loạt (${number})`
      : "Cập nhật khách hàng hàng loạt";
    return until(`Number(${count}?.dataset.retailSelectedCount ?? 0)===${number}
      && ${node(share)}?.disabled === (${number} === 0 || ${header}.disabled) && ${node(share)}.textContent.trim()===${JSON.stringify(shareLabel)}
      && ${node(bulkCustomer)}?.disabled && ${node(bulkCustomer)}.textContent.trim()===${JSON.stringify(bulkLabel)}`);
  };
  const offPage = () =>
    evaluate(
      `${node("[data-retail-off-page-selected]")}?.dataset.retailOffPageSelected ?? null`,
    );
  const checkboxAppearance = (selector) =>
    evaluate(`(() => {
      const input = ${node(selector)};
      const style = getComputedStyle(input);
      const mark = getComputedStyle(input, "::before");
      const sample = document.createElement("span");
      document.body.append(sample);
      const token = (name) => {
        sample.style.color = "var(" + name + ")";
        return getComputedStyle(sample).color;
      };
      const pixel = document.createElement("canvas").getContext("2d");
      const luminance = (...colors) => {
        pixel.clearRect(0, 0, 1, 1);
        for (const color of colors) {
          pixel.fillStyle = color;
          pixel.fillRect(0, 0, 1, 1);
        }
        const rgb = [...pixel.getImageData(0, 0, 1, 1).data].slice(0, 3);
        return rgb.map(value => value / 255)
          .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
          .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
      };
      const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      const cell = getComputedStyle(input.closest("th, td")).backgroundColor;
      const adjacent = luminance("white", cell);
      const fills = ["white", cell, style.backgroundColor];
      const inside = luminance(...fills);
      const result = {
        boundaryContrast: contrast(luminance(...fills, style.borderColor), adjacent),
        markContrast: contrast(luminance(...fills, mark.borderBottomColor), inside),
        appearance: style.appearance, background: style.backgroundColor,
        radius: style.borderRadius, border: style.borderColor, opacity: style.opacity,
        mark: mark.content, markBottom: mark.borderBottomWidth, markRight: mark.borderRightWidth,
        markColor: mark.borderBottomColor, focus: style.outlineColor, outline: style.outlineStyle,
        expected: {
          dark: token("--color-surface-on-dark"), surface: token("--color-surface"),
          orange: token("--color-accent-hover"), mark: token("--color-text-on-accent"),
          focus: token("--focus-ring-on-dark"),
        },
      };
      sample.remove();
      return result;
    })()`);
  const selectedIds = () =>
    evaluate(
      `[...document.querySelectorAll('${pageRows}[data-selected=true]')].map(row=>row.dataset.packageId)`,
    );
  const press = (selector) => pickerPointer(send, evaluate, selector);
  const headerSelector = "thead [data-column=selection] input";
  const listCalls = () =>
    evaluate(
      "window.__retailFixture.events.filter(e=>e.method==='list').length",
    );

  await viewport(1440, 900);
  const legacyFilters = encodeURIComponent(
    JSON.stringify([
      { field: "originWarehouseDate", operator: "before", value: "2026-02-15" },
    ]),
  );
  await navigate(
    origin +
      "/fixture?fixtureMode=selection&pageSize=5&filters=" +
      legacyFilters,
  );
  await ready(1);
  await until(`${header}?.disabled===false`);
  await expectCount(0);
  assert.equal(await offPage(), null);
  const uncheckedHeader = await checkboxAppearance(headerSelector);
  const uncheckedRow = await checkboxAppearance(rowInput(1));
  assert.equal(uncheckedHeader.appearance, "none");
  assert.ok(parseFloat(uncheckedHeader.radius) > 0);
  assert.equal(uncheckedHeader.background, uncheckedHeader.expected.dark);
  assert.equal(uncheckedRow.background, uncheckedRow.expected.surface);
  assert.notEqual(uncheckedHeader.border, uncheckedRow.border);
  assert.equal(uncheckedRow.mark, "none");
  assert.ok(uncheckedHeader.boundaryContrast >= 3);
  assert.ok(
    uncheckedRow.boundaryContrast >= 3,
    "enabled body checkbox boundary must have 3:1 contrast",
  );
  await key("Tab");
  await evaluate(`${header}.focus();true`);
  const focusedHeader = await checkboxAppearance(headerSelector);
  assert.equal(focusedHeader.outline, "solid");
  assert.equal(focusedHeader.focus, focusedHeader.expected.focus);
  await capture?.("checkbox-focus", 1440, 900);
  await evaluate(`${header}.blur();true`);
  await capture?.("default", 1440, 900);
  const rowCenter = await evaluate(`(() => {
    const r = ${node(rowInput(1))}.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", ...rowCenter });
  const hoveredRow = await checkboxAppearance(rowInput(1));
  assert.notEqual(hoveredRow.border, uncheckedRow.border);
  assert.ok(hoveredRow.boundaryContrast >= 3);
  await send("Emulation.setEmulatedMedia", {
    features: [{ name: "forced-colors", value: "active" }],
  });
  assert.equal((await checkboxAppearance(headerSelector)).appearance, "auto");
  await send("Emulation.setEmulatedMedia", { features: [] });
  const checkedColumns = await evaluate(
    "[...document.querySelectorAll('thead th')].slice(0,4).map(th=>th.dataset.column)",
  );
  assert.deepEqual(checkedColumns, [
    "selection",
    "trackingCode",
    "actions",
    "customer",
  ]);
  const pageOneReads = await listCalls();
  await press(rowInput(1));
  await expectCount(1);
  await until(`${header}.indeterminate && !${header}.checked`);
  assert.equal(await offPage(), null);
  const mixedHeader = await checkboxAppearance(headerSelector);
  const checkedRow = await checkboxAppearance(rowInput(1));
  for (const style of [mixedHeader, checkedRow]) {
    assert.equal(style.background, style.expected.orange);
    assert.equal(style.markColor, style.expected.mark);
    assert.ok(parseFloat(style.markBottom) > 0);
    assert.ok(
      style.markContrast >= 3,
      "white mark must remain distinguishable from the fill",
    );
  }
  assert.equal(mixedHeader.markRight, "0px");
  assert.ok(parseFloat(checkedRow.markRight) > 0);
  const bulkSideEffects = await evaluate(`(() => {
    const eventCount = window.__retailFixture.events.length;
    const url = location.href;
    for (const button of [${node(bulkCustomer)}]) {
      button.focus();
      if (document.activeElement === button) return false;
      button.click();
    }
    return url === location.href && eventCount === window.__retailFixture.events.length
      && !document.querySelector('dialog[open], [role=alert]');
  })()`);
  assert.equal(bulkSideEffects, true);
  assert.equal(await evaluate(`${node(share)}.disabled`), false);
  await capture?.("one-and-native-mixed", 1440, 900);
  const { root } = await send("DOM.getDocument");
  const { nodeId } = await send("DOM.querySelector", {
    nodeId: root.nodeId,
    selector: headerSelector,
  });
  const {
    nodes: [accessibleHeader],
  } = await send("Accessibility.getPartialAXTree", {
    nodeId,
    fetchRelatives: false,
  });
  assert.equal(accessibleHeader.role.value, "checkbox");
  assert.equal(accessibleHeader.name.value, "Chọn tất cả kiện trên trang này");
  assert.equal(
    accessibleHeader.properties.find(({ name }) => name === "checked")?.value
      .value,
    "mixed",
  );
  await press(rowInput(2));
  await press(rowInput(3));
  await expectCount(3);
  const firstSelection = await selectedIds();
  assert.equal(firstSelection.length, 3);
  assert.equal(
    await listCalls(),
    pageOneReads,
    "Selecting rows makes no list requests",
  );
  assert.equal(
    await evaluate(
      "!!document.querySelector('[aria-label=\"Bộ lọc đang áp dụng\"]')",
    ),
    false,
    "Legacy URL clauses do not create applied chips",
  );
  await click("Bộ lọc");
  await click("Hủy");
  await ready(1);
  assert.deepEqual(await selectedIds(), firstSelection);
  assert.equal(
    await listCalls(),
    pageOneReads,
    "Canceling a draft does not reload the API",
  );
  const firstTracking = await evaluate(
    `${node(rowInput(1))}.getAttribute("aria-label")`,
  );
  await evaluate("window.__retailFixture.hold();true");
  await click("Trang sau");
  await until(
    `${listState}.dataset.readState==='loading' && ${header}.disabled`,
  );
  await expectCount(3);
  assert.equal(await offPage(), null);
  assert.ok(Number((await checkboxAppearance(headerSelector)).opacity) < 1);
  await capture?.("pending-page", 1440, 900);
  await evaluate("window.__retailFixture.release();true");
  await ready(2);
  assert.deepEqual(await selectedIds(), []);
  assert.equal(await offPage(), "3");
  assert.equal(
    await evaluate(`${node(rowInput(1))}.getAttribute("aria-label")`),
    firstTracking,
  );
  for (const position of [1, 2, 3, 4]) await press(rowInput(position));
  await expectCount(7);
  assert.equal(await offPage(), "3");
  assert.equal(await selectedIds().then((ids) => ids.length), 4);
  await capture?.("across-pages", 1440, 900);
  const viewportEvidence = [];
  for (const [width, height] of [
    [1440, 900],
    [1366, 768],
    [1280, 800],
    [1024, 768],
    [768, 1024],
    [650, 420],
    [600, 650],
    [390, 844],
    [375, 667],
    [390, 420],
    [320, 420],
  ]) {
    await viewport(width, height);
    await settleViewport(evaluate);
    const measured = await evaluate(`(()=>{
      const desktop=document.querySelector('table').getBoundingClientRect().width>0;
      const chosen = desktop
        ? document.querySelector('tr[data-selected=true][data-package-id]')
        : document.querySelector('[data-selected=true][data-mobile-shipment]');
      const checkbox=chosen.querySelector('input[type=checkbox]'), label=checkbox.closest('label'),
        footer=document.querySelector('[data-list-pagination-footer]'),
        summary=footer.querySelector('[data-retail-selected-count]'),
        rect=(e)=>e.getBoundingClientRect();
      const background=getComputedStyle(chosen).backgroundColor;
      const titleRect=rect(document.querySelector('[data-list-title-row]'));
      const tokens=getComputedStyle(document.documentElement);
      const search=document.querySelector('input[aria-label="Tìm kiếm kiện lẻ"]');
      const searchStyle=getComputedStyle(search);
      const fontProbe=document.createElement('canvas').getContext('2d');
      fontProbe.font=searchStyle.fontSize+' '+searchStyle.fontFamily;
      const textRoom=search.clientWidth-parseFloat(searchStyle.paddingLeft)-parseFloat(searchStyle.paddingRight);
      return {
        searchCodeFits:textRoom>=fontProbe.measureText('REFRESH-100').width,
        controlTarget:parseFloat(tokens.getPropertyValue('--control-size-default')),
        indicatorTarget:parseFloat(tokens.getPropertyValue('--checkbox-indicator-default')),
        desktop, background, rowHeight:rect(chosen).height,
        indicator:rect(checkbox).width, target:rect(label).height,
        footerWidth:rect(footer).width,
        summaryFits:rect(summary).left>=0 && rect(summary).right<=innerWidth,
        noOverflow:document.documentElement.scrollWidth<=innerWidth,
        headerControls: [...document.querySelectorAll('button[data-retail-bulk-action]')].map(button => ({
          height: rect(button).height,
          fits: button.scrollWidth <= button.clientWidth + 1
            && button.scrollHeight <= button.clientHeight + 1
            && rect(button).right <= titleRect.right,
        })),
        footerNumbers: getComputedStyle(summary).fontVariantNumeric,
        pinnedBackgrounds:desktop?[...chosen.querySelectorAll('[data-column=selection],[data-column=trackingCode]')].map(cell=>getComputedStyle(cell).backgroundColor):[],
      };
    })()`);
    assert.ok(
      measured.summaryFits && measured.noOverflow,
      `Retail reflow at ${width}×${height}`,
    );
    assert.ok(
      measured.searchCodeFits,
      `search has room for a tracking code at ${width} CSS px`,
    );
    assert.equal(measured.headerControls.length, 2);
    for (const control of measured.headerControls) {
      assert.ok(control.fits && control.height >= measured.controlTarget);
    }
    assert.equal(measured.footerNumbers, "tabular-nums");
    assert.equal(measured.indicator, measured.indicatorTarget);
    assert.equal(measured.target, measured.controlTarget);
    assert.ok(
      measured.pinnedBackgrounds.every(
        (color) => color === measured.background,
      ),
    );
    const sticky = await inspectRetailStickyGeometry(evaluate);
    viewportEvidence.push({ width, height, ...measured, sticky });
    await capture?.("selection-viewport", width, height);
  }
  await evaluate(
    `${node("[data-list-pagination-footer]")}.scrollIntoView({block:'end'});true`,
  );
  await settleViewport(evaluate);
  assert.equal(
    await evaluate(`(() => {
    const nav = ${node("[data-list-pagination-footer] nav")};
    const r = nav.getBoundingClientRect();
    const b = nav.querySelector('button:not(:disabled)').getBoundingClientRect();
    return r.top >= 0 && r.bottom <= innerHeight + 1
      && nav.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
  })()`),
    true,
    "pager remains reachable after scrolling at 320×420",
  );
  await capture?.("footer-mobile-low", 320, 420);
  await evaluate("window.scrollTo(0, 0);true");
  console.log("RETAIL_SELECTION_VIEWPORTS", JSON.stringify(viewportEvidence));
  await viewport(1440, 900);
  await press(headerSelector);
  await expectCount(8);
  await until(`${header}.checked && !${header}.indeterminate`);
  const checkedHeader = await checkboxAppearance(headerSelector);
  assert.ok(parseFloat(checkedHeader.markRight) > 0);
  assert.equal(checkedHeader.background, checkedHeader.expected.orange);
  await capture?.("full-page-left", 1440, 900);
  await evaluate(
    "document.querySelector('table').parentElement.scrollLeft=100000; true",
  );
  await inspectRetailStickyGeometry(evaluate);
  await capture?.("full-page-right", 1440, 900);
  await press(headerSelector);
  await expectCount(3);
  assert.deepEqual(await selectedIds(), []);
  await click("Trang trước");
  await ready(1);
  assert.deepEqual(await selectedIds(), firstSelection);
  await select("Số dòng mỗi trang", "10");
  await ready(1);
  await until(`document.querySelectorAll('${pageRows}').length===10`);
  assert.deepEqual(await selectedIds(), firstSelection);
  const axWithDuplicateTracking = await send("Accessibility.getFullAXTree");
  const duplicateNames = axWithDuplicateTracking.nodes
    .filter(
      (entry) =>
        entry.role?.value === "checkbox" &&
        entry.name?.value?.startsWith(firstTracking + " (dòng "),
    )
    .map((entry) => entry.name.value);
  assert.deepEqual(duplicateNames, [
    firstTracking + " (dòng 1)",
    firstTracking + " (dòng 6)",
  ]);

  await viewport(390, 420);
  await capture?.("mobile-low", 390, 420);
  const mobileCard = "[data-mobile-shipment]:first-child";
  const mobileLabel = `${mobileCard} [data-retail-row-selection] label`;
  const mobileInput = mobileLabel + " input";
  assert.ok(
    await evaluate(`${node(mobileInput)}.checked`),
    "same selection on mobile",
  );
  const point = await evaluate(`(()=>{
    const label=${node(mobileLabel)};label.scrollIntoView({block:'center'});const r=label.getBoundingClientRect();
    return {id:1,x:r.left+3,y:r.top+r.height/2};
  })()`);
  await send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [point],
  });
  await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expectCount(2);
  await evaluate(`${node(mobileInput)}.focus();true`);
  await key(" ");
  await expectCount(3);
  await key("Enter");
  assert.equal(
    await evaluate("!!document.querySelector('dialog[open]')"),
    false,
  );
  assert.ok(await evaluate("document.documentElement.scrollWidth<=innerWidth"));
  await viewport(1440, 900);

  await type("Tìm kiếm kiện lẻ", "REFRESH");
  await key("Enter");
  await until("new URLSearchParams(location.search).get('search')==='REFRESH'");
  await ready(1);
  await expectCount(0);
  for (const position of [1, 2, 3]) await press(rowInput(position));
  await expectCount(3);
  const searchInput = node('input[aria-label="Tìm kiếm kiện lẻ"]');
  const enterDrafts = (values) =>
    evaluate(`(() => {
    const input = ${searchInput};
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    for (const value of ${JSON.stringify(values)}) {
      set.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    return true;
  })()`);
  const readsBeforeRevert = await listCalls();
  await enterDrafts(["REFRESH"]);
  await press(rowInput(4));
  await expectCount(4);
  await press(rowInput(4));
  await expectCount(3);
  await enterDrafts(["REFRESH9"]);
  await until(`${header}.disabled && !${count}`);
  await enterDrafts(["REFRESH"]);
  await expectCount(3);
  await until(`!${header}.disabled`);
  await press(rowInput(4));
  await expectCount(4);
  await enterDrafts(["REFRESH8", "REFRESH7", "REFRESH"]);
  await press(rowInput(5));
  await expectCount(5);
  assert.equal(await listCalls(), readsBeforeRevert);
  await type("Tìm kiếm kiện lẻ", "REFRESH-0");
  await key("Enter");
  await until(
    "new URLSearchParams(location.search).get('search')==='REFRESH-0'",
  );
  await ready(1);
  await expectCount(0);
  await press(rowInput(1));
  await expectCount(1);
  console.log("RETAIL_SEARCH_ADMISSION_PASS");
  await press("#retail-tab-at_origin");
  await ready(1);
  await expectCount(0);
  await press(rowInput(1));
  await expectCount(1);
  await click("Làm mới dữ liệu");
  await ready(1);
  await expectCount(0);

  await press(rowInput(1));
  await expectCount(1);
  await evaluate("window.__retailFixture.fail('transport');true");
  await click("Trang sau");
  await until(`${listState}.dataset.readState==='error' && ${header}.disabled`);
  await expectCount(1);
  assert.equal(await offPage(), null);
  await capture?.("ordinary-error", 1440, 900);
  await evaluate("window.__retailFixture.fail(false);true");
  await click("Thử lại");
  await ready(2);
  await expectCount(1);
  assert.equal(await offPage(), "1");
  await click("Trang trước");
  await ready(1);
  assert.equal((await selectedIds()).length, 1);

  await evaluate("window.__retailFixture.fail('denied');true");
  await click("Trang sau");
  await until(`${listState}.dataset.readState==='error' && ${header}.disabled`);
  await expectCount(0);
  await evaluate(
    "window.__retailFixture.fail(false); window.__retailFixture.bumpWorkspaceEpoch();true",
  );
  await ready(2);
  await click("Trang trước");
  await ready(1);
  await press(rowInput(1));
  await expectCount(1);
  await evaluate("window.__retailFixture.bumpWorkspaceEpoch();true");
  await ready(1);
  await expectCount(0);
  await press(rowInput(1));
  await expectCount(1);
  await evaluate("window.__retailFixture.replaceApi();true");
  await ready(1);
  await expectCount(0);
  await press(rowInput(1));
  await expectCount(1);
  await click("Trang sau");
  await ready(2);
  await press(rowInput(1));
  await expectCount(2);
  await click("Bỏ chọn tất cả");
  await expectCount(0);
  await until(
    `document.activeElement.matches('select[aria-label="Số dòng mỗi trang"]') && document.querySelector('[data-retail-selection-announcement]').textContent === 'Chưa chọn kiện nào.'`,
  );
  assert.deepEqual(await selectedIds(), []);
  await click("Trang trước");
  await ready(1);
  assert.deepEqual(await selectedIds(), []);
  await select("Số dòng mỗi trang", "10");
  await ready(1);
  await until(`document.querySelectorAll('${pageRows}').length===10`);
  const countBeforeSelectingTen = await listCalls();
  await press(headerSelector);
  await expectCount(10);
  assert.equal(await offPage(), null);
  assert.equal(await listCalls(), countBeforeSelectingTen);
  await capture?.("ten-selected", 1440, 900);
  await press(headerSelector);
  await expectCount(0);
  await press(rowInput(1));
  await expectCount(1);
  await evaluate(
    "history.pushState(null, '', '?page=0');window.dispatchEvent(new PopStateEvent('popstate'));true",
  );
  await expectCount(0);
  await until("!document.querySelector('tbody tr[data-package-id]')");
  console.log("RETAIL_CROSS_PAGE_SELECTION_PASS");

  await navigate(origin + "/fixture?fixtureMode=selection-scale&pageSize=100");
  await ready(1);
  await until(`document.querySelectorAll('${pageRows}').length===100`);
  const disabledShares =
    await evaluate(`[...document.querySelectorAll('tbody [data-column=actions] button[aria-label^="Chia sẻ kiện"]')]
    .map(button => button.disabled && button.getBoundingClientRect().width > 0)`);
  assert.equal(disabledShares.length, 100);
  assert.ok(disabledShares.every(Boolean));
  for (const position of [1, 100]) {
    const current = `${pageRows}:nth-child(${position})`;
    await evaluate(
      `${node(current + " [data-column=actions] button:first-of-type")}.focus();true`,
    );
    await key("Tab");
    assert.equal(
      await evaluate(
        `document.activeElement===${node(current + " [data-column=customer] button")}`,
      ),
      true,
    );
  }
  const actionsToggle =
    '[role=dialog] [aria-label="Danh sách cột hiển thị"] label:nth-child(2) input[type=checkbox]';
  await click("Tùy chỉnh cột hiển thị");
  await press(actionsToggle);
  await click("Đã xong");
  await until("!document.querySelector('th[data-column=actions]')");
  const first = `${pageRows}:first-child`;
  await evaluate(
    `${node(first + " [data-column=trackingCode] button:nth-of-type(2)")}.focus();true`,
  );
  await key("Tab");
  assert.equal(
    await evaluate(
      `document.activeElement===${node(first + " [data-column=customer] button")}`,
    ),
    true,
  );
  await click("Tùy chỉnh cột hiển thị");
  await press(actionsToggle);
  await click("Đã xong");
  await until("!!document.querySelector('th[data-column=actions]')");

  await viewport(1440, 900);
  const measurements = [];
  const sample = async (operation, act, verify) => {
    const start = Date.now();
    await act();
    await verify();
    await settleViewport(evaluate);
    measurements.push({ operation, elapsedMs: Date.now() - start });
  };
  const heap = async () => {
    await send("HeapProfiler.collectGarbage");
    return (await send("Runtime.getHeapUsage")).usedSize;
  };
  const initialHeap = await heap();
  for (let page = 1; page <= 10; page++) {
    if (page > 1) {
      await click("Trang sau");
      await ready(page);
    }
    const listCount = await listCalls();
    await sample(
      `select current page ${page}`,
      () => press(headerSelector),
      () => expectCount(page * 100),
    );
    assert.equal(await listCalls(), listCount);
  }
  const fullHeap = await heap();
  const noSelectionReads = await listCalls();
  await sample(
    "toggle at 1000",
    () => press(rowInput(1)),
    () => expectCount(999),
  );
  await sample(
    "restore row",
    () => press(rowInput(1)),
    () => expectCount(1000),
  );
  await sample(
    "deselect page",
    () => press(headerSelector),
    () => expectCount(900),
  );
  await sample(
    "reselect page",
    () => press(headerSelector),
    () => expectCount(1000),
  );
  assert.equal(await listCalls(), noSelectionReads);
  await sample(
    "change page size",
    () => select("Số dòng mỗi trang", "50"),
    async () => {
      await until(
        `${listState}.dataset.readState==='ready' && document.querySelectorAll('${pageRows}').length===50`,
      );
      await expectCount(1000);
      assert.equal(await offPage(), "950");
    },
  );
  await sample(
    "mobile switch",
    () => viewport(320, 420),
    async () => {
      await until(
        "document.querySelector('[data-mobile-shipment][data-selected=true] input')?.checked===true",
      );
      await expectCount(1000);
      assert.equal(
        await evaluate(`(() => {
        const bulk = ${node(bulkCustomer)};
        return document.documentElement.scrollWidth <= innerWidth
          && bulk.getBoundingClientRect().right <= ${node("[data-list-title-row]")}.getBoundingClientRect().right
          && bulk.scrollWidth <= bulk.clientWidth + 1
          && bulk.scrollHeight <= bulk.clientHeight + 1;
      })()`),
        true,
        "four-digit selection count reflows at 320 CSS px",
      );
    },
  );
  console.log(
    "RETAIL_REVIEW_A11Y_PASS",
    JSON.stringify({
      headerBoundary: uncheckedHeader.boundaryContrast,
      bodyBoundary: uncheckedRow.boundaryContrast,
      hoverBoundary: hoveredRow.boundaryContrast,
      whiteMark: checkedRow.markContrast,
      narrowWidth: 320,
    }),
  );
  const beforeClearReads = await listCalls();
  await sample(
    "clear all",
    () => click("Bỏ chọn tất cả"),
    () => expectCount(0),
  );
  assert.equal(await listCalls(), beforeClearReads);
  const clearedHeap = await heap();
  console.log(
    "RETAIL_VISUAL_FOLLOW_UP_PASS checkbox, disabled header counts and accepted-page footer",
  );
  assert.ok(
    await evaluate(
      "window.__retailFixture.events.every(event => event.method==='list' || event.method==='abort')",
    ),
  );
  console.log(
    "RETAIL_SELECTION_SCALE_PASS",
    JSON.stringify({
      rowsPerPage: 100,
      peakSelection: 1000,
      measurements,
      heapUsedBytes: { initialHeap, fullHeap, clearedHeap },
    }),
  );
  await viewport(1440, 900);
}
