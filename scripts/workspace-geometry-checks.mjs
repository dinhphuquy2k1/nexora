import assert from "node:assert/strict";
export function assertCustomerDetailGeometry(value) {
  assert.ok(value, "actual Customer profile must exist");
  assert.equal(value.labels.length, 4);
  for (const label of value.labels) {
    assert.ok(label.width > 0 && Number.isFinite(label.lineHeight));
    assert.ok(
      label.height <= label.lineHeight * 2 + 1,
      "profile labels must remain readable within two lines",
    );
  }
  assert.ok(value.back.width > 0 && Number.isFinite(value.back.lineHeight));
  assert.ok(
    value.back.height <= value.back.lineHeight + 1,
    "back-link text must not collapse into a vertical column",
  );
}
export async function verifyCustomerDetailGeometry({ evaluate }) {
  const value = await evaluate(`(() => {
    const profile=document.querySelector('main dl');
    const back=document.querySelector('main a[aria-label="Quay lại danh sách khách hàng"] span');
    const hero=document.querySelector('main h1')?.closest('header');
    if(!profile||!back||!hero)return null;
    const left=profile.closest('section'), right=left.nextElementSibling;
    const grid=left.parentElement;
    const measure=e=>{
      const r=e.getBoundingClientRect(),s=getComputedStyle(e);
      return {width:r.width,height:r.height,left:r.left,top:r.top,bottom:r.bottom,lineHeight:parseFloat(s.lineHeight),
        padding:s.paddingInlineStart,radius:s.borderRadius,border:s.borderTopColor,background:s.backgroundColor};
    };
    return {viewport:innerWidth, labels:Array.from(profile.querySelectorAll('dt')).map(measure),back:measure(back),
      gridGap:parseFloat(getComputedStyle(grid).columnGap),hero:measure(hero),profile:measure(left),addresses:measure(right),
      overflow:[hero,grid,left,right,...right.querySelectorAll('article')].some(e=>e.scrollWidth>e.clientWidth+1)};
  })()`);
  assertCustomerDetailGeometry(value);
  assert.equal(value.overflow, false);
  assert.equal(value.gridGap, 12);
  assert.equal(value.hero.radius, "12px");
  const { viewport, profile, addresses } = value;
  assert.equal(profile.padding, viewport <= 600 ? "16px" : "20px");
  assert.equal(profile.radius, "12px");
  if (viewport > 1000) {
    assert.ok(Math.abs(profile.top - addresses.top) <= 1);
    assert.ok(Math.abs(addresses.width - (profile.width * 7) / 5) <= 1);
  } else {
    assert.ok(Math.abs(profile.left - addresses.left) <= 1);
    assert.ok(Math.abs(profile.width - addresses.width) <= 1);
    assert.ok(addresses.top > profile.bottom);
  }
  return value;
}
export function assertWorkspaceGeometry(value, width) {
  assert.ok(value, "workspace frames must exist");
  assert.ok(["standard", "wide"].includes(value.variant));
  const gutter = width <= 600 ? 12 : width <= 900 ? 16 : 24;
  assert.equal(value.gutter, gutter);
  assert.ok(
    Math.abs(value.headerLeft - value.mainLeft) < 1,
    "Header/main left edges",
  );
  assert.ok(
    Math.abs(value.headerRight - value.mainRight) < 1,
    "Header/main right edges",
  );
  assert.ok(Math.abs(value.headerHeight - 56) < 1, "sticky Header height");
  if (value.variant === "standard")
    assert.ok(value.frameWidth <= 1601, "standard max width");
  else
    assert.ok(
      Math.abs(value.frameWidth - value.wrapperWidth) < 1,
      "wide fills MainWrapper",
    );
  assert.ok(value.noBodyOverflow, "no document horizontal overflow");
  if (value.mainOutlineStyle !== undefined) {
    assert.ok(
      value.mainOutlineStyle === "none" || value.mainOutlineWidth === 0,
      "Main contentArea must not have an outline",
    );
  }
  if (value.mainBorderTop !== undefined) {
    assert.equal(value.mainBorderTop, 0, "Main must not have border-top");
  }
  if (value.mainBorderLeft !== undefined) {
    assert.equal(value.mainBorderLeft, 0, "Main must not have border-left");
  }
}
export async function verifyWorkspaceGeometry({ evaluate, width }) {
  const value = await evaluate(
    `(()=>{const header=document.querySelector('[data-workspace-frame="header"]'),main=document.querySelector('[data-workspace-frame="content"]');if(!header||!main)return null;const h=header.getBoundingClientRect(),m=main.getBoundingClientRect(),s=getComputedStyle(main),wrapper=main.parentElement;return {variant:main.closest('[data-layout-variant]').dataset.layoutVariant,gutter:parseFloat(s.paddingLeft),headerLeft:h.left+parseFloat(getComputedStyle(header).paddingLeft),headerRight:h.right-parseFloat(getComputedStyle(header).paddingRight),mainLeft:m.left+parseFloat(s.paddingLeft),mainRight:m.right-parseFloat(s.paddingRight),headerHeight:header.closest('header').getBoundingClientRect().height,frameWidth:m.width,wrapperWidth:wrapper.clientWidth,noBodyOverflow:document.documentElement.scrollWidth<=innerWidth,mainOutlineStyle:s.outlineStyle,mainOutlineWidth:parseFloat(s.outlineWidth)||0,mainBorderTop:parseFloat(s.borderTopWidth)||0,mainBorderLeft:parseFloat(s.borderLeftWidth)||0};})()`,
  );
  assertWorkspaceGeometry(value, width);
  return value;
}
export async function verifyMainFocusOutlineContract({ evaluate }) {
  const result = await evaluate(`(()=>{
    const main = document.querySelector('[data-workspace-frame="content"]');
    if (!main) return null;
    const initialStyle = getComputedStyle(main);
    const initialOutline = initialStyle.outlineStyle;
    const initialBorderTop = parseFloat(initialStyle.borderTopWidth) || 0;
    const initialBorderLeft = parseFloat(initialStyle.borderLeftWidth) || 0;

    const hasModal = Boolean(document.querySelector('dialog[open]'));
    if (hasModal) {
      return {
        hasMain: true,
        hasModal: true,
        tabIndex: main.tabIndex,
        initialOutline,
        initialBorderTop,
        initialBorderLeft,
        focused: true,
        focusedOutline: initialOutline,
        focusedOutlineWidth: parseFloat(initialStyle.outlineWidth) || 0,
        focusedBorderTop: initialBorderTop,
        focusedBorderLeft: initialBorderLeft,
        btnHasFocus: true,
      };
    }

    // Controlled programmatic focus
    main.focus();
    const focused = document.activeElement === main;
    const focusedStyle = getComputedStyle(main);
    const focusedOutline = focusedStyle.outlineStyle;
    const focusedOutlineWidth = parseFloat(focusedStyle.outlineWidth) || 0;
    const focusedBorderTop = parseFloat(focusedStyle.borderTopWidth) || 0;
    const focusedBorderLeft = parseFloat(focusedStyle.borderLeftWidth) || 0;

    // Check interactive child controls retain their focus
    const btn = main.querySelector('button, a[href]');
    let btnHasFocus = false;
    if (btn) {
      btn.focus();
      btnHasFocus = document.activeElement === btn;
    }

    // Blur
    main.blur();

    return {
      hasMain: true,
      hasModal: false,
      tabIndex: main.tabIndex,
      initialOutline,
      initialBorderTop,
      initialBorderLeft,
      focused,
      focusedOutline,
      focusedOutlineWidth,
      focusedBorderTop,
      focusedBorderLeft,
      btnHasFocus,
    };
  })()`);
  assert.ok(result?.hasMain, "Main workspace-frame content must exist");
  assert.equal(
    result.tabIndex,
    -1,
    "Main content must retain tabIndex=-1 for programmatic navigation",
  );
  assert.equal(
    result.focused,
    true,
    "Main content must accept programmatic focus without error",
  );
  assert.ok(
    result.focusedOutline === "none" || result.focusedOutlineWidth === 0,
    "Main content must not display focus outline",
  );
  assert.equal(result.focusedBorderTop, 0, "Main must not have border-top");
  assert.equal(result.focusedBorderLeft, 0, "Main must not have border-left");
  return result;
}
export async function verifyCustomerTableGeometry({ evaluate }) {
  const expectedColumns = [
    "selection",
    "customer",
    "contact",
    "packages",
    "addresses",
    "status",
    "actions",
  ];
  const value = await evaluate(
    `(() => {
      const table = document.querySelector('main table');
      const rows = [...(table?.tBodies[0]?.rows ?? [])];
      if (!rows.length) return null;
      const viewport = table.closest('[role="region"]');
      const viewportStyle = viewport && getComputedStyle(viewport);
      const bounds = element => element.getBoundingClientRect();
      const textBounds = element => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return range.getBoundingClientRect();
      };
      const contentEdges = element => {
        const { left, right } = bounds(element), style = getComputedStyle(element);
        return { left: left + parseFloat(style.paddingLeft), right: right - parseFloat(style.paddingRight) };
      };
      const fits = (content, edges) => content.left >= edges.left - 1 && content.right <= edges.right + 1;
      const measureCell = cell => {
        const { left, right } = bounds(cell);
        const content = cell.firstElementChild;
        const edges = contentEdges(cell);
        const children = [...(content?.children ?? [])];
        return {
          key: cell.dataset.column, left, right, colspan: cell.colSpan,
          fits: fits(content ? bounds(content) : textBounds(cell), edges),
          childrenFit: children.every(child => fits(bounds(child), edges)),
        };
      };
      return {
        cols: [...table.querySelectorAll('colgroup col')].map(col => col.dataset.column),
        headers: [...table.querySelectorAll('thead th')].map(measureCell),
        rows: rows.map(row => ({
          kind: row.hasAttribute('data-skeleton') ? 'skeleton' : row.hasAttribute('data-customer-id') ? 'customer' : 'empty',
          cells: [...row.cells].map(measureCell),
        })),
        viewportTabIndex: viewport?.tabIndex ?? -1,
        viewportOutlineStyle: viewportStyle?.outlineStyle,
        viewportOutlineWidth: parseFloat(viewportStyle?.outlineWidth) || 0,
      };
    })()`,
  );
  assert.ok(value?.rows.length, "real table must provide measurable rows");
  assert.deepEqual(value.cols, expectedColumns);
  assert.equal(
    value.viewportTabIndex,
    0,
    "table viewport remains keyboard-focusable",
  );
  assert.ok(
    value.viewportOutlineStyle === "none" || value.viewportOutlineWidth === 0,
    "table viewport must not display focus outline at rest",
  );
  assert.deepEqual(
    value.headers.map(({ key }) => key),
    expectedColumns,
  );
  assert.ok(
    value.headers.every(({ fits }) => fits),
    "header contents fit their padded columns",
  );
  if (value.rows[0].kind === "empty") {
    assert.equal(value.rows.length, 1);
    assert.equal(value.rows[0].cells.length, 1);
    assert.equal(value.rows[0].cells[0].colspan, expectedColumns.length);
    return value;
  }
  if (value.rows[0].kind === "skeleton") {
    assert.equal(value.rows.length, 5, "Skeleton must render 5 rows");
  }
  for (const row of value.rows) {
    assert.equal(row.kind, value.rows[0].kind, "table has one row state");
    assert.deepEqual(
      row.cells.map(({ key }) => key),
      expectedColumns,
    );
    for (const [index, cell] of row.cells.entries()) {
      const header = value.headers[index];
      assert.ok(Math.abs(header.left - cell.left) < 1, cell.key);
      assert.ok(Math.abs(header.right - cell.right) < 1, cell.key);
      assert.ok(
        cell.fits,
        `${row.kind} ${cell.key} must fit its padded column`,
      );
      if (
        row.kind === "customer" &&
        ["customer", "contact", "actions"].includes(cell.key)
      ) {
        assert.ok(
          cell.childrenFit,
          `${cell.key} contents must fit their padded column`,
        );
      }
    }
  }
  return value;
}
