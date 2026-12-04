/* global document, getComputedStyle, innerWidth */
import assert from "node:assert/strict";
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
  const index = column("index"),
    tracking = column("trackingCode");
  const ordinary = [...header.cells].findIndex(
    (c) => !["index", "trackingCode"].includes(c.dataset.column),
  );
  const i = index >= 0 ? row?.cells[index] : null,
    t = row?.cells[tracking];
  return {
    visible: !!table.getBoundingClientRect().width,
    viewport: rect(viewport),
    scroll: viewport.scrollLeft,
    max: viewport.scrollWidth - viewport.clientWidth,
    maxY: viewport.scrollHeight - viewport.clientHeight,
    index: rect(i),
    tracking: rect(t),
    indexHeader: rect(index >= 0 ? header.cells[index] : null),
    trackingHeader: rect(header.cells[tracking]),
    ordinary: rect(row?.cells[ordinary]),
    indexPosition: i ? getComputedStyle(i).position : null,
    trackingPosition: t ? getComputedStyle(t).position : null,
    indexOpaque: i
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
  if (m.index) {
    assert.equal(m.indexOpaque, true);
    assert.equal(m.indexPosition, "sticky");
    near(m.index.left, m.viewport.left, "index pinned at viewport");
    near(m.index.left, m.indexHeader.left, "index header/body alignment");
    near(m.tracking.left, m.index.right, "tracking adjacent to actual index");
  } else
    near(
      m.tracking.left,
      m.viewport.left,
      "tracking pins at zero when index hidden",
    );
  if (m.max > 0) {
    if (m.index) near(m.index.width, 40, "existing index width in overflow");
    near(m.tracking.width, 150, "existing tracking width in overflow");
  }
  return m;
}
async function frames(evaluate) {
  await evaluate(
    "new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))",
  );
}
async function settleViewport(evaluate) {
  await frames(evaluate);
  // Resize can start finite AppShell transitions that change the scrollport.
  await evaluate(`Promise.all(document.getAnimations()
    .filter(animation => animation.playState === 'running' &&
      animation.effect?.getComputedTiming().endTime < Infinity)
    .map(animation => animation.finished.catch(() => {}))).then(() => true)`);
  await frames(evaluate);
}

async function hoverSample(evaluate) {
  return evaluate(
    `(async()=>{const row=document.querySelector('tbody tr[data-package-id]');if(!row)throw Error('ACTUAL_RETAIL_ROW_REQUIRED');await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));await Promise.all(row.getAnimations({subtree:true}).filter(a=>a.playState==='running'&&a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));const table=row.closest('table'),keys=[...table.tHead.rows[0].cells].map(c=>c.dataset.column),probe=document.createElement('span');document.body.append(probe);function token(t){probe.style.backgroundColor='var('+t+')';return getComputedStyle(probe).backgroundColor;}function effective(e){while(e){const color=getComputedStyle(e).backgroundColor;if(color!=='rgba(0, 0, 0, 0)'&&color!=='transparent')return color;e=e.parentElement;}return null;}try{return{hovered:row.matches(':hover'),row:getComputedStyle(row).backgroundColor,index:effective(row.cells[keys.indexOf('index')]),tracking:effective(row.cells[keys.indexOf('trackingCode')]),normal:effective(row.cells[keys.findIndex(k=>!['index','trackingCode'].includes(k))]),trackingOpaque:getComputedStyle(row.cells[keys.indexOf('trackingCode')]).backgroundColor!=='rgba(0, 0, 0, 0)',expected:token(row.matches(':hover')?'--color-surface-subtle':'--color-surface')};}finally{probe.remove();}})()`,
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
      await frames(evaluate);
      const start = await inspectRetailStickyGeometry(evaluate);
      if (!start.visible) continue;
      for (const portion of [0.5, 1]) {
        const requested = await evaluate(
          `(()=>{const v=document.querySelector('table').parentElement;const target=(v.scrollWidth-v.clientWidth)*${portion};v.scrollLeft=target;return target;})()`,
        );
        await frames(evaluate);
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
          indexWidth: m.index?.width,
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
  await frames(evaluate);
  // Optional index visibility is changed through the actual picker, not CSS mutation.
  await click("Tùy chỉnh cột hiển thị");
  await until("!!document.querySelector('[role=dialog]')");
  const checkbox =
    '[role=dialog] [aria-label="Danh sách cột hiển thị"] label:first-child input[type=checkbox]';
  assert.equal(
    await evaluate(
      `document.querySelector(${JSON.stringify(checkbox)}).checked`,
    ),
    true,
  );
  await pickerPointer(send, evaluate, checkbox);
  await click("Đã xong");
  await until("!document.querySelector('th[data-column=index]')");
  await evaluate(
    "document.querySelector('table').parentElement.scrollLeft=400;true",
  );
  await frames(evaluate);
  const hidden = await inspectRetailStickyGeometry(evaluate);
  assert.equal(hidden.index, null);
  await click("Làm mới");
  await until(
    "document.querySelector('[data-read-state]')?.dataset.readState==='ready'",
  );
  assert.equal(
    await evaluate("!!document.querySelector('th[data-column=index]')"),
    false,
    "visibility survives refresh",
  );
  await click("Tùy chỉnh cột hiển thị");
  await pickerPointer(send, evaluate, checkbox);
  await click("Đã xong");
  await until("!!document.querySelector('th[data-column=index]')");
  await frames(evaluate);
  await inspectRetailStickyGeometry(evaluate);
  // Both real sidebar states at a desktop viewport.
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await frames(evaluate);
  for (let n = 0; n < 2; n++) {
    const toggle = await evaluate(
      "(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.getClientRects().length&&/^(Thu gọn|Mở rộng) thanh điều hướng$/.test(b.getAttribute('aria-label')??''));if(!b)return null;b.click();return b.getAttribute('aria-label');})()",
    );
    if (!toggle) break;
    await frames(evaluate);
    await inspectRetailStickyGeometry(evaluate);
  }
  // Native pointer hover, opaque backgrounds and mouse leave in both horizontal states.
  for (const fraction of [0, 0.5]) {
    await evaluate(
      `(()=>{const v=document.querySelector('table').parentElement;v.scrollLeft=(v.scrollWidth-v.clientWidth)*${fraction};v.scrollTop=0;return true;})()`,
    );
    await frames(evaluate);
    for (const target of ["normal", "index", "trackingCode"]) {
      const point = await evaluate(
        `(()=>{const table=document.querySelector('table'),v=table.parentElement,vr=v.getBoundingClientRect(),row=table.querySelector('tbody tr[data-package-id]'),keys=[...table.tHead.rows[0].cells].map(c=>c.dataset.column),sticky=row.cells[keys.indexOf('trackingCode')].getBoundingClientRect();let cell=targetPlaceholder;function point(c){const r=c.getBoundingClientRect();return{x:(Math.max(r.left,targetPlaceholder2)+Math.min(r.right,vr.right-2))/2,y:r.top+r.height/2};}return point(cell);})()`
          .replace(
            "targetPlaceholder2",
            target === "normal" ? "sticky.right+2" : "vr.left",
          )
          .replace(
            "targetPlaceholder",
            target === "normal"
              ? "[...row.cells].find((c,i)=>!['index','trackingCode'].includes(keys[i])&&c.getBoundingClientRect().right>sticky.right+4&&c.getBoundingClientRect().left<vr.right-4)"
              : `row.cells[keys.indexOf(${JSON.stringify(target)})]`,
          ),
      );
      await send("Input.dispatchMouseEvent", { type: "mouseMoved", ...point });
      const m = await hoverSample(evaluate);
      assert.equal(m.hovered, true);
      for (const color of [m.row, m.index, m.tracking, m.normal])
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
    for (const color of [m.row, m.index, m.tracking, m.normal])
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
  await frames(evaluate);
  assert.equal(
    await evaluate(
      "(()=>{const e=document.querySelector('th[data-column=trackingCode]'),r=e.getBoundingClientRect();return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('th')===e;})()",
    ),
    true,
  );
  await evaluate(
    "document.querySelector('table').parentElement.scrollTop=0;true",
  );
  await frames(evaluate);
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
    "tbody tr[data-package-id] td[data-column=index] button",
    "tbody tr[data-package-id] td[data-column=trackingCode] button",
  ]) {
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
  await frames(evaluate);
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
  await frames(evaluate);
  const tracking = 'button[aria-label="Xem chi tiết kiện hàng FIXTURE0002"]';
  const card = `[data-mobile-shipment]:has(${tracking})`;
  const text = await evaluate(
    `document.querySelector(${JSON.stringify(card)}).textContent`,
  );
  assert.match(text, /2 kg/);
  assert.doesNotMatch(text, /2\.999 kg/);
  assert.ok(text.includes("25.000đ"));
  const assignment = `${card} [data-mobile-customer] button[data-presentation="inline"]`;
  assert.equal(
    await evaluate(
      `document.querySelector(${JSON.stringify(assignment)})?.textContent.trim()`,
    ),
    "Gắn khách hàng",
  );
  await pickerPointer(send, evaluate, assignment);
  await until(
    `!!document.querySelector('dialog[open][aria-label="Gắn khách hàng"]')`,
  );
  assert.equal(
    await evaluate(`(() => {
    const modal = document.querySelector("dialog[open]");
    const bounds = modal.getBoundingClientRect();
    return bounds.left >= 0 && bounds.right <= innerWidth && bounds.top >= 0 &&
      bounds.bottom <= innerHeight && modal.scrollWidth <= modal.clientWidth;
  })()`),
    true,
    "mobile assignment dialog fits the viewport",
  );
  assert.equal(
    await evaluate("!!document.querySelector('[data-detail-state]')"),
    false,
  );
  await key("Escape");
  await key("Escape");
  await until("!document.querySelector('dialog[open]')");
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
  await frames(evaluate);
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
