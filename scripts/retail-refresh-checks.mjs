// Extends the existing Retail CDP session and synthetic read-only fixture.
import assert from "node:assert/strict";
export async function verifyRetailRefresh({
  send,
  evaluate,
  navigate,
  until,
  origin,
}) {
  const ready =
    "document.querySelector('[data-read-state]')?.dataset.readState==='ready'";
  const refresh = '[aria-label="Làm mới dữ liệu"]';
  const count = () =>
    evaluate("document.querySelector('[data-retail-count]').textContent");
  const page = () =>
    evaluate("new URLSearchParams(location.search).get('page')");
  const lists = () =>
    evaluate(
      "window.__retailFixture.events.filter(e=>e.method==='list').length",
    );
  async function click(selector) {
    const point = await evaluate(
      `(()=>{const b=document.querySelector(${JSON.stringify(selector)});if(!b||b.disabled)return null;b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`,
    );
    assert.ok(point, selector);
    await send("Input.dispatchMouseEvent", {
      type: "mousePressed",
      button: "left",
      clickCount: 1,
      ...point,
    });
    await send("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      button: "left",
      clickCount: 1,
      ...point,
    });
  }
  const start = async (current = 5) => {
    await navigate(
      origin +
        `/fixture?fixtureMode=refresh&search=REFRESH&page=${current}&pageSize=20`,
    );
    await until(ready);
    await evaluate(
      `window.reviewHistory={push:0,replace:0};for(const k of ['push','replace']){const fn=history[k+'State'].bind(history);history[k+'State']=(...args)=>{window.reviewHistory[k]++;return fn(...args)}};window.reviewDocument=document;true`,
    );
  };
  const replaceCount = (n) =>
    evaluate(`window.__retailFixture.replaceCount(${n});true`);
  const verifyQuery = async () =>
    assert.deepEqual(
      await evaluate(
        "(()=>{const p=new URLSearchParams(location.search);return[p.get('search'),p.get('pageSize')]})()",
      ),
      ["REFRESH", "20"],
    );

  async function manualPending() {
    await until(
      "document.querySelectorAll('tr[data-skeleton]').length===5&&document.querySelectorAll('[data-skeleton-card]').length===5",
    );
    const m = await evaluate(
      `(()=>{const b=document.querySelector('${refresh}'),s=b.querySelector('svg');return{rows:document.querySelectorAll('[data-package-id]').length,empty:!!document.querySelector('[data-empty-state]'),busy:b.getAttribute('aria-busy'),disabled:b.disabled,animation:getComputedStyle(s).animationName,height:b.getBoundingClientRect().height,text:b.textContent,header:!!document.querySelector('thead'),deck:!!document.querySelector('[data-list-command-deck]'),pager:!!document.querySelector('[data-list-pagination-footer]')}})()`,
    );
    assert.equal(m.rows, 0);
    assert.equal(m.empty, false);
    assert.equal(m.busy, "true");
    assert.equal(m.disabled, true);
    assert.notEqual(m.animation, "none");
    assert.equal(m.height, 36);
    assert.equal(m.text, "Làm mới");
    assert.ok(m.header && m.deck && m.pager);
    return m;
  }
  async function manualSettled() {
    await until(
      `document.querySelector('${refresh}').getAttribute('aria-busy')==='false'&&!document.querySelector('[data-skeleton]')`,
    );
    assert.equal(
      await evaluate(
        `getComputedStyle(document.querySelector('${refresh} svg')).animationName`,
      ),
      "none",
    );
  }
  const manualCases = [];
  for (const width of [1440, 390]) {
    await send("Emulation.setDeviceMetricsOverride", {
      width,
      height: 844,
      deviceScaleFactor: 1,
      mobile: false,
    });
    for (const empty of [false, true]) {
      await start(1);
      if (empty) {
        await replaceCount(0);
        await click(refresh);
        await until(ready);
        await manualSettled();
      }
      const before = await lists();
      const badge = await evaluate(
        "[...document.querySelectorAll('[data-tab-count-badge]')].map(e=>({text:e.textContent,color:getComputedStyle(e).color,background:getComputedStyle(e).backgroundColor,opacity:getComputedStyle(e).opacity,icons:e.querySelectorAll('svg').length}))",
      );
      await evaluate("window.__retailFixture.hold();true");
      await click(refresh);
      const pending = await manualPending();
      if (width === 1440 && !empty) {
        await send("Emulation.setEmulatedMedia", {
          features: [{ name: "prefers-reduced-motion", value: "reduce" }],
        });
        assert.equal(
          await evaluate(
            `getComputedStyle(document.querySelector('${refresh} svg')).animationName`,
          ),
          "none",
        );
        await send("Emulation.setEmulatedMedia", { features: [] });
      }
      // Disabled real control and synchronous lock must reject a duplicate DOM activation.
      await evaluate(`document.querySelector('${refresh}').click();true`);
      assert.equal(await lists(), before + 1);
      assert.deepEqual(
        await evaluate(
          "[...document.querySelectorAll('[data-tab-count-badge]')].map(e=>({text:e.textContent,color:getComputedStyle(e).color,background:getComputedStyle(e).backgroundColor,opacity:getComputedStyle(e).opacity,icons:e.querySelectorAll('svg').length}))",
        ),
        badge,
      );
      await evaluate("window.__retailFixture.release();true");
      await until(ready);
      await manualSettled();
      assert.equal(
        await evaluate(
          "document.querySelectorAll('tbody [data-package-id]').length",
        ),
        empty ? 0 : 20,
      );
      assert.deepEqual(await evaluate("window.reviewHistory"), {
        push: 0,
        replace: 0,
      });
      manualCases.push({ width, empty, pending });
    }
  }
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  for (const kind of ["transport", true, "denied", "malformed"]) {
    await start(1);
    await evaluate(
      `window.__retailFixture.hold();window.__retailFixture.fail(${JSON.stringify(kind)});true`,
    );
    await click(refresh);
    await manualPending();
    await evaluate("window.__retailFixture.release();true");
    await until(
      "document.querySelector('[data-read-state]').dataset.readState==='error'",
    );
    await manualSettled();
    assert.equal(
      await evaluate(
        "document.querySelectorAll('tbody [data-package-id]').length",
      ),
      kind === "denied" ? 0 : 20,
    );
    await evaluate("window.__retailFixture.fail(false);true");
    await click(
      kind === "denied" ? "[data-empty-state] button" : "[role=alert] button",
    );
    await until(ready);
    await manualSettled();
  }
  console.log(
    "RETAIL_MANUAL_REFRESH_PASS",
    JSON.stringify({
      manualCases,
      errors: ["transport", "ordinary", "denied", "malformed"],
      duplicateSuppressed: true,
    }),
  );

  // Regression must exercise the actual shared Button, not call the hook directly.
  await start();
  assert.equal(
    await evaluate(
      `document.querySelector(${JSON.stringify(refresh)})?.disabled`,
    ),
    false,
  );
  for (const [total, expectedPage, range] of [
    [78, 4, "61–78"],
    [15, 1, "1–15"],
    [0, 1, "0–0"],
  ]) {
    await start();
    const before = await lists();
    await replaceCount(total);
    await evaluate(
      `window.manualCycleProbe={armed:false,premature:false};window.manualCycleObserver=new MutationObserver(()=>{const b=document.querySelector('${refresh}'),busy=b?.getAttribute('aria-busy');if(busy==='true')window.manualCycleProbe.armed=true;if(window.manualCycleProbe.armed&&busy==='false'&&(document.querySelector('[data-read-state]').dataset.readState!=='ready'||new URLSearchParams(location.search).get('page')!=='${expectedPage}'))window.manualCycleProbe.premature=true;});window.manualCycleObserver.observe(document,{subtree:true,attributes:true,attributeFilter:['aria-busy','data-read-state']});true`,
    );
    await click(refresh);
    await until(
      `${ready} && new URLSearchParams(location.search).get('page')==='${expectedPage}' && document.querySelector('[data-retail-count]').textContent==='${total} kiện lẻ'`,
    );
    await manualSettled();
    assert.equal(
      await evaluate("window.manualCycleProbe.premature"),
      false,
      "manual cycle cannot settle before corrected-page read",
    );
    await evaluate("window.manualCycleObserver.disconnect();true");
    assert.equal(
      await lists(),
      before + 2,
      "one refresh and one corrected-page read",
    );
    assert.equal(
      await evaluate(
        "document.querySelector('[class*=paginationRange]').textContent",
      ),
      range,
    );
    assert.deepEqual(await evaluate("window.reviewHistory"), {
      push: 0,
      replace: 1,
    });
    assert.equal(await evaluate("window.reviewDocument===document"), true);
    await verifyQuery();
    assert.equal(
      await evaluate(
        "document.querySelector('#retail-tab-all [class*=badge]').textContent",
      ),
      String(total),
    );
    assert.equal(
      await evaluate(
        "document.querySelectorAll('tbody [data-package-id]').length",
      ),
      total === 78 ? 18 : total,
    );
  }
  // Page still valid, same-key loading retention, error retention and retry.
  await start(2);
  await replaceCount(95);
  await click(refresh);
  await until(
    `${ready} && document.querySelector('[data-retail-count]').textContent==='95 kiện lẻ'`,
  );
  assert.equal(await page(), "2");
  assert.deepEqual(await evaluate("window.reviewHistory"), {
    push: 0,
    replace: 0,
  });
  await evaluate(
    "window.__retailFixture.hold();window.__retailFixture.fail(true);true",
  );
  await click(refresh);
  await until(
    "document.querySelector('[data-read-state]').dataset.readState==='loading'",
  );
  assert.equal(await page(), "2");
  assert.equal(await count(), "95 kiện lẻ");
  assert.equal(
    await evaluate(
      `document.querySelector(${JSON.stringify(refresh)}).disabled`,
    ),
    true,
  );
  await evaluate("window.__retailFixture.release();true");
  await until(
    "document.querySelector('[data-read-state]').dataset.readState==='error'",
  );
  assert.equal(await page(), "2");
  assert.equal(
    await evaluate(
      `document.querySelector(${JSON.stringify(refresh)}).disabled`,
    ),
    false,
  );
  await evaluate(
    "window.__retailFixture.fail(false);window.__retailFixture.replaceCount(15);true",
  );
  await click("[role=alert] button");
  await until(
    `${ready} && new URLSearchParams(location.search).get('page')==='1'`,
  );

  // Open detail is remounted by the same refresh path; hidden identity returns404.
  await start(1);
  await click('tbody button[aria-label^="Xem"]');
  await until(
    "!!document.querySelector('dialog[open] [data-detail-state=ready]')",
  );
  // The native modal intentionally blocks pointer input to the toolbar. Dispatch
  // the real Button's DOM click while open to verify parent refresh plumbing.
  const detailsBefore = await evaluate(
    "window.__retailFixture.events.filter(e=>e.method==='get'||e.method==='history').length",
  );
  await replaceCount(0);
  await evaluate(
    `document.querySelector(${JSON.stringify(refresh)}).click();true`,
  );
  await until(
    "!!document.querySelector('dialog[open] [data-detail-state=error]')",
  );
  assert.equal(
    await evaluate(
      "window.__retailFixture.events.filter(e=>e.method==='get'||e.method==='history').length",
    ),
    detailsBefore + 2,
  );
  assert.equal(
    await evaluate(
      "!!document.querySelector('dialog [data-detail-state=ready]')",
    ),
    false,
  );
  await until(
    `${ready} && document.querySelector('[data-retail-count]').textContent==='0 kiện lẻ'`,
  );
  // Restore uses the exact same synthetic identity (backend restoration is tested in PG).
  await evaluate("document.querySelector('dialog[open]').close();true");
  await replaceCount(100);
  await click(refresh);
  await until(
    `${ready} && document.querySelectorAll('tbody [data-package-id]').length===20`,
  );

  // Non-all stage and the applied memory criteria survive pagination recovery.
  const filters = [
    { field: "trackingCode", operator: "contains", value: "REFRESH" },
  ];
  await navigate(
    origin +
      "/fixture?fixtureMode=refresh&status=at_origin&search=REFRESH&page=5&pageSize=20&filters=" +
      encodeURIComponent(JSON.stringify(filters)),
  );
  await until(ready);
  assert.equal(
    await evaluate(
      "window.__retailFixture.events.filter(e=>e.method==='list').some(e=>e.query.filters?.length)",
    ),
    false,
  );
  await click('button[aria-label="Bộ lọc"]');
  await click('input[aria-label="Mã vận đơn"]');
  await send("Input.insertText", { text: "REFRESH" });
  await click('[role=dialog] button[type="submit"]');
  await until(
    `${ready} && new URLSearchParams(location.search).get('page')==='1'`,
  );
  await click('button[aria-label="Trang cuối"]');
  await until(
    `${ready} && new URLSearchParams(location.search).get('page')==='5'`,
  );
  await replaceCount(78);
  const beforeKeyboard = await lists();
  await evaluate(
    `document.querySelector(${JSON.stringify(refresh)}).focus();true`,
  );
  await send("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Enter",
    code: "Enter",
    windowsVirtualKeyCode: 13,
    text: "\r",
  });
  await send("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "Enter",
    code: "Enter",
    windowsVirtualKeyCode: 13,
  });
  await until(
    `${ready} && new URLSearchParams(location.search).get('page')==='4'`,
  );
  assert.equal(await lists(), beforeKeyboard + 2);
  assert.equal(
    await evaluate("new URLSearchParams(location.search).get('status')"),
    "at_origin",
  );
  assert.equal(
    await evaluate("new URLSearchParams(location.search).has('filters')"),
    false,
  );
  assert.deepEqual(
    await evaluate(
      "window.__retailFixture.events.filter(e=>e.method==='list').slice(-2).map(e=>e.query.filters)",
    ),
    [filters, filters],
  );
  assert.equal(
    await evaluate(
      "document.querySelector('[role=tab][aria-selected=true]').id",
    ),
    "retail-tab-at_origin",
  );
  await verifyQuery();

  // A pending search must win over recovery based on the old query's new total.
  await start();
  await replaceCount(0);
  await evaluate("window.__retailFixture.hold();true");
  await click(refresh);
  await until(
    "document.querySelector('[data-read-state]').dataset.readState==='loading'",
  );
  await click("input[type=search]");
  await send("Input.insertText", { text: "-changed" });
  await replaceCount(0);
  await evaluate("window.__retailFixture.release();true");
  await until(
    "new URLSearchParams(location.search).get('search').includes('-changed')",
  );
  await until(ready);
  assert.equal(await page(), "1");
  assert.equal(await evaluate("window.reviewHistory.replace"), 0);
  await evaluate("history.back();true");
  await until("new URLSearchParams(location.search).get('search')==='REFRESH'");
  await until(ready);
  await evaluate("history.forward();true");
  await until(
    "new URLSearchParams(location.search).get('search').includes('-changed')",
  );
  await until(ready);
  for (const search of ["page=bad", "status=disputed&page=5"]) {
    await navigate(origin + "/fixture?fixtureMode=refresh&" + search);
    await until(`!!document.querySelector(${JSON.stringify(refresh)})`);
    assert.equal(
      await evaluate(
        `document.querySelector(${JSON.stringify(refresh)}).disabled`,
      ),
      true,
    );
    assert.equal(await lists(), 0);
  }
  console.log(
    "RETAIL_REFRESH_PAGINATION_PASS",
    JSON.stringify({
      recovery: ["5→4", "5→1", "5→empty"],
      toolbar: "pointer",
      retry: true,
      detail404: true,
      history: true,
      debounce: true,
    }),
  );
  // Restore the expected initial fixture for the existing checks that follow.
  await navigate(origin + "/fixture");
  await until(ready);
}
