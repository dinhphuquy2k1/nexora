/* global document, getComputedStyle, innerWidth */
import assert from "node:assert/strict";
import { pickerPointer } from "./retail-column-picker-checks.mjs";

export const listFrames = (evaluate) =>
  evaluate(
    "new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))",
  );
export async function listKey(send, key, code, modifiers = 0) {
  await send("Input.dispatchKeyEvent", {
    type: "keyDown",
    key,
    code: { " ": "Space", a: "KeyA" }[key] ?? key,
    windowsVirtualKeyCode: code,
    modifiers,
  });
  await send("Input.dispatchKeyEvent", {
    type: "keyUp",
    key,
    code: { " ": "Space", a: "KeyA" }[key] ?? key,
    windowsVirtualKeyCode: code,
    modifiers,
  });
}
export async function listInput(send, evaluate, selector, value) {
  await pickerPointer(send, evaluate, selector);
  await listKey(send, "a", 65, 2);
  if (value) await send("Input.insertText", { text: value });
  else await listKey(send, "Backspace", 8);
}
function presentation() {
  const deck = document.querySelector("[data-list-command-deck]"),
    title = deck?.querySelector("[data-list-title-row]"),
    heading = title?.querySelector("h1"),
    toolbar = deck?.querySelector("[data-list-toolbar]"),
    table = document.querySelector("table"),
    th = table?.querySelector("th");
  if (!deck || !title || !heading || !toolbar || !th)
    throw Error("ACTUAL_LIST_PRESENTATION_REQUIRED");
  const cs = getComputedStyle,
    root = cs(document.documentElement),
    token = (name) => parseFloat(root.getPropertyValue(name));
  const footer = document.querySelector("[data-list-pagination-footer]"),
    f = cs(footer),
    brand = title.querySelector("[aria-hidden=true]"),
    icon = brand.querySelector("svg");
  const h = cs(heading),
    t = cs(title),
    bar = cs(toolbar),
    head = cs(th);
  const customer = Boolean(table.closest("#customer-results"));
  const retail = Boolean(table.closest("#retail-packages-list-page"));
  if (!customer && !retail) throw Error("KNOWN_LIST_SURFACE_REQUIRED");
  const tracking = table.querySelector('th[data-column="trackingCode"]');
  const trackingStyle = tracking ? cs(tracking) : null;
  const row = table.querySelector(
      customer ? "tbody tr[data-customer-id]" : "tbody tr[data-package-id]",
    ),
    cells = row ? [...row.cells] : [];
  return {
    customer,
    brand: {
      width: brand.getBoundingClientRect().width,
      height: brand.getBoundingClientRect().height,
      iconWidth: icon.getBoundingClientRect().width,
      iconHeight: icon.getBoundingClientRect().height,
    },
    footer: {
      block: parseFloat(f.paddingTop),
      inline: parseFloat(f.paddingLeft),
      border: parseFloat(f.borderTopWidth),
    },
    title: {
      block: parseFloat(t.paddingTop),
      inline: parseFloat(t.paddingLeft),
      size: parseFloat(h.fontSize),
      weight: h.fontWeight,
      line: parseFloat(h.lineHeight),
    },
    toolbar: {
      block: parseFloat(bar.paddingTop),
      inline: parseFloat(bar.paddingLeft),
      gap: parseFloat(bar.gap),
    },
    table: {
      size: parseFloat(cs(table).fontSize),
      heading: parseFloat(head.fontSize),
      block: parseFloat(head.paddingTop),
      inline: parseFloat(head.paddingLeft),
      collapse: cs(table).borderCollapse,
    },
    trackingHeading: trackingStyle
      ? {
          block: parseFloat(trackingStyle.paddingTop),
          inline: parseFloat(trackingStyle.paddingLeft),
        }
      : null,
    body: cells.map((c) => ({
      column: c.dataset.column,
      block: parseFloat(cs(c).paddingTop),
      inline: parseFloat(cs(c).paddingLeft),
    })),
    badges: [
      ...deck.querySelectorAll(
        '[data-tab-count-badge][data-reserve-digits="3"]',
      ),
    ].map((b) => ({
      height: b.getBoundingClientRect().height,
      width: b.getBoundingClientRect().width,
      minimum: parseFloat(cs(b).minWidth),
      font: cs(b).fontFamily,
      weight: cs(b).fontWeight,
      numbers: cs(b).fontVariantNumeric,
      shrink: cs(b).flexShrink,
    })),
    controls: [...title.querySelectorAll("button")].map(
      (b) => b.getBoundingClientRect().height,
    ),
    expected: {
      brand: token("--space-8"),
      block: token("--space-3"),
      inline: token("--space-4"),
      gap: token("--space-2"),
      compact: token("--space-1"),
      title: token("--type-page-title-size"),
      line: token("--type-page-title-line-height"),
      body: token("--type-table-cell-size"),
      heading: token("--type-table-heading-size"),
      control: token("--control-size-default"),
      weight: root.getPropertyValue("--font-weight-semibold").trim(),
    },
    noOverflow: document.documentElement.scrollWidth <= innerWidth,
  };
}
export async function verifyListPresentation(
  evaluate,
  { requireRow = false } = {},
) {
  await evaluate("document.fonts.ready");
  const m = await evaluate(`(${presentation.toString()})()`);
  assert.equal(m.noOverflow, true);
  assert.deepEqual(m.brand, {
    width: m.expected.brand,
    height: m.expected.brand,
    iconWidth: 18,
    iconHeight: 18,
  });
  assert.deepEqual(m.footer, {
    block: m.expected.block,
    inline: m.expected.inline,
    border: 1,
  });
  assert.deepEqual(m.title, {
    block: m.expected.block,
    inline: m.expected.inline,
    size: m.expected.title,
    weight: m.expected.weight,
    line: m.expected.line,
  });
  assert.deepEqual(m.toolbar, {
    block: m.expected.block,
    inline: m.expected.inline,
    gap: m.expected.gap,
  });
  assert.deepEqual(m.table, {
    size: m.expected.body,
    heading: m.expected.heading,
    block: m.customer ? m.expected.gap : 0,
    inline: m.customer ? m.expected.compact : 0,
    collapse: "separate",
  });
  if (!m.customer) {
    assert.deepEqual(m.trackingHeading, {
      block: m.expected.gap,
      inline: m.expected.block,
    });
  }
  if (requireRow) assert.ok(m.body.length > 0, "a loaded list row is required");
  for (const cell of m.body) {
    const systemCheckbox = !m.customer && cell.column === "selection";
    let inline = m.expected.block;
    if (systemCheckbox) inline = 0;
    if (cell.column === "actions") {
      inline = m.customer ? m.expected.compact : m.expected.gap;
    }
    if (m.customer && cell.column === "selection") inline = m.expected.compact;
    assert.equal(cell.block, systemCheckbox ? 0 : m.expected.gap, cell.column);
    assert.equal(cell.inline, inline, cell.column);
  }
  for (const height of m.controls) assert.equal(height, m.expected.control);
  assert.ok(m.badges.length >= 3);
  for (const badge of m.badges) {
    assert.equal(badge.height, 20);
    assert.ok(badge.width >= badge.minimum - 0.1);
    assert.equal(badge.weight, m.expected.weight);
    assert.equal(badge.shrink, "0");
    assert.match(badge.numbers, /tabular-nums/);
    assert.doesNotMatch(badge.font, /^monospace$/);
  }
  console.log("LIST_PRESENTATION_GEOMETRY", JSON.stringify(m));
  return m;
}
function emptyGeometry() {
  const state = [...document.querySelectorAll("[data-empty-state]")].find(
    (e) => e.getClientRects().length,
  );
  if (!state) throw Error("VISIBLE_EMPTY_STATE_REQUIRED");
  const table = document.querySelector("table"),
    visibleTable = !!table?.getBoundingClientRect().width,
    viewport = visibleTable ? table.parentElement : state.parentElement;
  const r = state.getBoundingClientRect(),
    v = viewport.getBoundingClientRect(),
    headerCells = Array.from(table?.tHead?.rows[0]?.cells ?? []);
  function naturalCellHeight(cell) {
    const style = getComputedStyle(cell);
    const contentHeight = Math.max(
      parseFloat(style.lineHeight),
      ...Array.from(
        cell.children,
        (child) => child.getBoundingClientRect().height,
      ),
    );
    return (
      contentHeight +
      parseFloat(style.paddingTop) +
      parseFloat(style.paddingBottom) +
      parseFloat(style.borderTopWidth) +
      parseFloat(style.borderBottomWidth)
    );
  }
  return {
    center: r.left + r.width / 2,
    viewportCenter: v.left + viewport.clientLeft + viewport.clientWidth / 2,
    width: r.width,
    viewportWidth: viewport.clientWidth,
    scroll: viewport.scrollLeft,
    max: viewport.scrollWidth - viewport.clientWidth,
    header: visibleTable ? headerCells[0].getBoundingClientRect().height : null,
    naturalHeader: visibleTable
      ? Math.max(...headerCells.map(naturalCellHeight))
      : null,
    noOverflow: document.documentElement.scrollWidth <= innerWidth,
  };
}
export async function verifyEmptyViewport({ evaluate }) {
  const rows = [];
  for (const portion of [0, 0.5, 1]) {
    await evaluate(
      `(()=>{const t=document.querySelector('table');if(t?.getBoundingClientRect().width){const v=t.parentElement;v.scrollLeft=(v.scrollWidth-v.clientWidth)*${portion};}return true;})()`,
    );
    await listFrames(evaluate);
    const m = await evaluate(`(${emptyGeometry.toString()})()`);
    assert.ok(
      Math.abs(m.center - m.viewportCenter) < 2,
      `state content centers in the visible viewport (${JSON.stringify(m)})`,
    );
    assert.ok(m.width <= m.viewportWidth + 1);
    assert.equal(m.noOverflow, true);
    if (m.header !== null)
      assert.ok(
        Math.abs(m.header - m.naturalHeader) < 1,
        "empty state must not inflate header height",
      );
    if (portion && m.max > 0)
      assert.ok(
        m.scroll > 0,
        "empty geometry must exercise actual horizontal scroll",
      );
    rows.push(m);
  }
  console.log("LIST_EMPTY_VIEWPORT", JSON.stringify(rows));
  return rows;
}

export async function verifyListOverrides(evaluate) {
  const m = await evaluate(`(()=>{
    const measure=${presentation.toString()},root=document.documentElement;
    const changes=[['--type-page-title-size','22px'],['--type-table-cell-size','13px']];
    const saved=changes.map(([name])=>[root.style.getPropertyValue(name),root.style.getPropertyPriority(name)]);
    const baseline=measure();let override;
    try {for(const [name,value] of changes)root.style.setProperty(name,value,'important');override=measure();}
    finally {changes.forEach(([name],i)=>saved[i][0]?root.style.setProperty(name,...saved[i]):root.style.removeProperty(name));}
    return{baseline,override,restored:measure(),inlineRestored:changes.every(([name],i)=>root.style.getPropertyValue(name)===saved[i][0]&&root.style.getPropertyPriority(name)===saved[i][1])};
  })()`);
  assert.equal(m.override.title.size, 22);
  assert.equal(m.override.table.size, 13);
  assert.deepEqual(m.restored, m.baseline);
  assert.equal(m.inlineRestored, true);
  console.log(
    "LIST_RUNTIME_OVERRIDE_PASS",
    JSON.stringify({
      title: m.override.title.size,
      table: m.override.table.size,
      restored: true,
    }),
  );
}
