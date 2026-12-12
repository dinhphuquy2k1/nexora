import assert from "node:assert/strict";
import {
  customerListFixture,
  customerDetailFixture,
} from "../apps/web/test/fixtures/customer-list.ts";
import { pickerPointer } from "./retail-column-picker-checks.mjs";
import {
  listFrames,
  listKey,
  listInput,
  verifyListPresentation,
  verifyListOverrides,
  verifyEmptyViewport,
} from "./list-presentation-checks.mjs";
import { verifyCustomerTableGeometry } from "./workspace-geometry-checks.mjs";
import { dismissCustomerToasts } from "./customer-read-races.mjs";

async function sticky(evaluate) {
  const m = await evaluate(
    `(()=>{const t=document.querySelector('table'),v=t.parentElement,h=t.tHead.rows[0],r=t.querySelector('tbody tr[data-skeleton]')||t.querySelector('tbody tr[data-customer-id]'),rect=e=>{const x=e.getBoundingClientRect();return{left:x.left,right:x.right,top:x.top,bottom:x.bottom,width:x.width}},a=r.cells[0],b=r.cells[1],s=getComputedStyle;return{scroll:v.scrollLeft,top:v.scrollTop,max:v.scrollWidth-v.clientWidth,maxY:v.scrollHeight-v.clientHeight,v:rect(v),first:rect(a),second:rect(b),ordinary:rect(r.cells[2]),header:[rect(h.cells[0]),rect(h.cells[1])],position:[s(a).position,s(b).position],opaque:[s(a).backgroundColor,s(b).backgroundColor],offset:parseFloat(s(t).getPropertyValue('--_customer-selection-width'))}})()`,
  );
  assert.deepEqual(m.position, ["sticky", "sticky"]);
  assert.ok(Math.abs(m.first.left - m.v.left) < 1);
  assert.ok(Math.abs(m.second.left - m.first.right) < 0.5);
  assert.ok(Math.abs(m.offset - m.first.width) < 0.5);
  for (let i = 0; i < 2; i++)
    assert.ok(Math.abs(m.header[i].left - [m.first, m.second][i].left) < 0.5);
  for (const color of m.opaque) assert.notEqual(color, "rgba(0, 0, 0, 0)");
  return m;
}
async function hover(send, evaluate) {
  const sample = () =>
    evaluate(
      `(async()=>{const row=document.querySelector('tbody tr:not([data-skeleton])');await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));await Promise.all(row.getAnimations({subtree:true}).filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));const hovered=row.matches(':hover'),probe=document.createElement('span');probe.style.background=hovered?'var(--color-surface-subtle)':'var(--color-surface)';document.body.append(probe);const expected=getComputedStyle(probe).backgroundColor;probe.remove();return{hover:hovered,row:getComputedStyle(row).backgroundColor,cells:[0,1].map(i=>getComputedStyle(row.cells[i]).backgroundColor),expected};})()`,
    );
  for (const target of [0, 1, 2]) {
    const point = await evaluate(
      `(()=>{const row=document.querySelector('tbody tr:not([data-skeleton])'),v=row.closest('table').parentElement.getBoundingClientRect(),edge=row.cells[1].getBoundingClientRect().right,cell=${target}<2?row.cells[${target}]:[...row.cells].slice(2).find(c=>{const r=c.getBoundingClientRect();return r.right>edge+4&&r.left<v.right-4});if(!cell)throw Error('VISIBLE_NORMAL_CELL_REQUIRED');const r=cell.getBoundingClientRect(),left=${target}<2?r.left:Math.max(r.left,edge),x=(left+Math.min(r.right,v.right))/2,y=r.top+r.height/2;return{x,y,hit:document.elementFromPoint(x,y)?.closest('td')===cell};})()`,
    );
    assert.equal(
      point.hit,
      true,
      "pointer must reach the intended visible cell, not a sticky overlay",
    );
    await send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: point.x,
      y: point.y,
    });
    const m = await sample();
    assert.equal(m.hover, true);
    assert.equal(m.row, m.expected);
    for (const color of m.cells) assert.equal(color, m.expected);
  }
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 2, y: 2 });
  const normal = await sample();
  assert.equal(normal.hover, false);
  assert.equal(normal.row, normal.expected);
  for (const color of normal.cells) assert.equal(color, normal.expected);
}

/** GET-only synthetic population on the actual protected production route. */
export async function verifyCustomerListPresentation({
  send,
  evaluate,
  socket,
  baseUrl,
  until,
  snapshot = async () => {},
}) {
  let mode = "hold";
  const events = [],
    held = [],
    pending = new Set(),
    errors = [];
  async function fulfill(requestId, request) {
    const path = new URL(request.url).pathname;
    const u = new URL(request.url);
    const data =
      path === "/api/customers"
        ? customerListFixture({
            page: Number(u.searchParams.get("page") ?? 1),
            pageSize: Number(u.searchParams.get("pageSize") ?? 20),
            ...(u.searchParams.has("status")
              ? { status: u.searchParams.get("status") }
              : {}),
            ...(u.searchParams.has("q") ? { q: u.searchParams.get("q") } : {}),
          })
        : customerDetailFixture(path.split("/")[3]);
    if (mode === "transport") {
      await send("Fetch.failRequest", {
        requestId,
        errorReason: "ConnectionReset",
      });
      return;
    }
    await send("Fetch.fulfillRequest", {
      requestId,
      responseCode: mode === "denied" ? 403 : mode === "error" ? 500 : 200,
      responseHeaders: [{ name: "content-type", value: "application/json" }],
      body: Buffer.from(
        JSON.stringify(
          mode === "error"
            ? { code: "INTERNAL_ERROR", message: "Controlled read failure" }
            : mode === "denied"
              ? { code: "FORBIDDEN", message: "Controlled denied" }
              : mode === "malformed"
                ? { bad: true }
                : data,
        ),
      ).toString("base64"),
    });
  }
  const listener = (event) => {
    const m = JSON.parse(event.data);
    if (m.method !== "Fetch.requestPaused") return;
    const p = m.params;
    const task = (async () => {
      assert.equal(
        p.request.method,
        "GET",
        "presentation fixture never writes",
      );
      events.push({
        kind:
          new URL(p.request.url).pathname === "/api/customers"
            ? "list"
            : "detail",
      });
      if (mode === "hold" && events.at(-1).kind === "list") {
        held.push(p);
        return;
      }
      await fulfill(p.requestId, p.request);
    })();
    pending.add(task);
    task
      .catch(() => errors.push("CUSTOMER_PRESENTATION_GET_FAILED"))
      .finally(() => pending.delete(task));
  };
  const navigate = async (path) => {
    await send("Page.navigate", { url: baseUrl + path });
    await until(
      "location.pathname==='/customers'&&!!document.querySelector('#customer-heading')",
    );
  };
  const ready = () =>
    until(
      "document.querySelectorAll('tbody tr[data-customer-id]').length===20",
    );
  async function verifyAcceptedPage(page) {
    const expected = customerListFixture({ page, pageSize: 20 }).customers.map(
      ({ id }) => id,
    );
    assert.equal(expected.length, 20);
    await until(
      `document.querySelector('table')?.getAttribute('aria-busy')==='false'&&document.querySelector('tbody tr[data-customer-id]')?.dataset.customerId===${JSON.stringify(expected[0])}`,
    );
    const ids = await evaluate(
      "Array.from(document.querySelectorAll('tbody tr[data-customer-id]'), row => row.dataset.customerId)",
    );
    assert.deepEqual(ids, expected, `accepted server order on page ${page}`);
  }
  socket.addEventListener("message", listener);
  await send("Fetch.enable", {
    patterns: [
      { urlPattern: baseUrl + "/api/customers*", requestStage: "Request" },
    ],
  });
  // Page lifecycle must be enabled in the canonical login runner too.
  await send("Page.enable");
  const { identifier: loadingProbeScript } = await send(
    "Page.addScriptToEvaluateOnNewDocument",
    {
      source: `window.customerLoadingProbe={fallbackSeen:false};new MutationObserver(()=>{if(document.body?.innerText.includes('Đang tải bộ lọc'))window.customerLoadingProbe.fallbackSeen=true;}).observe(document,{childList:true,subtree:true});`,
    },
  );
  try {
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1024,
      height: 768,
      deviceScaleFactor: 1,
      mobile: false,
    });
    const pendingLayout = async (manual) => {
      await until("document.querySelectorAll('tr[data-skeleton]').length===5");
      await verifyCustomerTableGeometry({ evaluate });
      const m = await evaluate(
        `(()=>{const b=document.querySelector('button[aria-label="Làm mới"]'),svg=b.querySelector('svg');return {probeInstalled:!!window.customerLoadingProbe,fallback:window.customerLoadingProbe?.fallbackSeen??false,title:!!document.querySelector('#customer-heading'),tabs:!!document.querySelector('[role=tablist]'),toolbar:!!document.querySelector('[data-list-toolbar]'),search:!!document.querySelector('#customer-search'),header:!!document.querySelector('thead'),pager:!!document.querySelector('[data-list-pagination-footer]'),rows:document.querySelectorAll('tbody tr[data-customer-id]').length,empty:!!document.querySelector('[data-empty-state]'),busy:b.getAttribute('aria-busy'),disabled:b.disabled,animation:getComputedStyle(svg).animationName,height:b.getBoundingClientRect().height,text:b.textContent}})()`,
      );
      assert.equal(
        m.probeInstalled,
        true,
        "document-start observer must be installed",
      );
      assert.equal(m.fallback, false);
      assert.ok(
        m.title && m.tabs && m.toolbar && m.search && m.header && m.pager,
      );
      assert.equal(m.rows, 0);
      assert.equal(m.empty, false);
      assert.equal(m.height, 36);
      assert.equal(m.text, "Làm mới");
      assert.equal(m.busy, String(manual));
      if (manual) {
        assert.equal(m.disabled, true);
        assert.notEqual(m.animation, "none");
      } else assert.equal(m.animation, "none");
      return m;
    };
    const waitHeld = async () => {
      for (let i = 0; i < 150 && held.length === 0; i++)
        await new Promise((r) => setTimeout(r, 100));
      assert.ok(held.length > 0, "controlled GET must actually be held");
    };
    const releaseHeld = async () => {
      mode = "ready";
      for (const p of held.splice(0)) await fulfill(p.requestId, p.request);
      await until("!document.querySelector('[data-skeleton]')");
    };
    const initialReceipts = [];
    for (const path of [
      "/customers",
      "/customers?q=Synthetic&status=ACTIVE&phone=%2B84900000001&page=1&pageSize=10",
    ]) {
      mode = "hold";
      const before = events.length;
      await navigate(path);
      await waitHeld();
      const m = await pendingLayout(false);
      assert.equal(events.length, before + 1);
      await releaseHeld();
      initialReceipts.push({ path, layout: m });
    }
    mode = "hold";
    const reloadBefore = events.length;
    await send("Page.reload", { ignoreCache: true });
    await until("!!document.querySelector('#customer-heading')");
    await waitHeld();
    await pendingLayout(false);
    assert.equal(events.length, reloadBefore + 1);
    await releaseHeld();
    for (const path of ["/customers?page=bad", "/customers?q=one&q=two"]) {
      mode = "ready";
      const before = events.length;
      await navigate(path);
      await until(
        "document.querySelector('[role=alert]')?.textContent.includes('Bộ lọc URL không hợp lệ')",
      );
      await listFrames(evaluate);
      assert.equal(events.length, before);
      assert.equal(
        await evaluate("window.customerLoadingProbe.fallbackSeen"),
        false,
      );
    }
    await send("Page.navigate", { url: baseUrl + "/shipments/retail" });
    await until("!!document.querySelector('#retail-packages-heading')");
    mode = "hold";
    const clientBefore = events.length;
    await pickerPointer(send, evaluate, 'a[href="/customers"]');
    await until("!!document.querySelector('#customer-heading')");
    await waitHeld();
    await pendingLayout(false);
    assert.equal(events.length, clientBefore + 1);
    await releaseHeld();
    const manualReceipts = [];
    for (const width of [1440, 390])
      for (const empty of [false, true]) {
        await send("Emulation.setDeviceMetricsOverride", {
          width,
          height: 844,
          deviceScaleFactor: 1,
          mobile: false,
        });
        mode = "ready";
        await navigate(empty ? "/customers?q=missing-074" : "/customers");
        await until("!document.querySelector('[data-skeleton]')");
        mode = "hold";
        const before = events.length;
        await pickerPointer(send, evaluate, 'button[aria-label="Làm mới"]');
        await waitHeld();
        const layout = await pendingLayout(true);
        await evaluate(
          "document.querySelector('button[aria-label=\"Làm mới\"]').click();true",
        );
        assert.equal(events.length, before + 1);
        await releaseHeld();
        await until(
          "document.querySelector('button[aria-label=\"Làm mới\"]').getAttribute('aria-busy')==='false'",
        );
        assert.equal(
          await evaluate(
            "getComputedStyle(document.querySelector('button[aria-label=\"Làm mới\"] svg')).animationName",
          ),
          "none",
        );
        manualReceipts.push({ width, empty, layout });
      }
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1024,
      height: 768,
      deviceScaleFactor: 1,
      mobile: false,
    });
    mode = "ready";
    await navigate("/customers?page=2");
    await ready();
    // A genuine same-key history event rereads once, without becoming a manual cycle.
    await evaluate("history.pushState(null,'',location.href);true");
    mode = "hold";
    const sameBefore = events.length;
    await evaluate("history.back();true");
    await waitHeld();
    assert.equal(events.length, sameBefore + 1);
    assert.equal(
      await evaluate(
        "document.querySelector('button[aria-label=\"Làm mới\"]').getAttribute('aria-busy')",
      ),
      "false",
    );
    assert.equal(
      await evaluate(
        "document.querySelectorAll('tbody tr[data-customer-id]').length",
      ),
      20,
    );
    await releaseHeld();
    // Pending draft is committed by toolbar refresh, once, without the debounce firing again.
    mode = "hold";
    const draftBefore = events.length;
    await listInput(send, evaluate, "#customer-search", "  Synthetic  ");
    await pickerPointer(send, evaluate, 'button[aria-label="Làm mới"]');
    await waitHeld();
    await pendingLayout(true);
    assert.equal(
      await evaluate("new URLSearchParams(location.search).get('q')"),
      "Synthetic",
    );
    assert.equal(events.length, draftBefore + 1);
    await releaseHeld();
    // Query supersession stops the manual icon; the aborted old request cannot restore rows.
    mode = "ready";
    await navigate("/customers");
    await ready();
    mode = "hold";
    await pickerPointer(send, evaluate, 'button[aria-label="Làm mới"]');
    await waitHeld();
    await pendingLayout(true);
    const abandoned = held.splice(0);
    mode = "ready";
    const changeBefore = events.length;
    await pickerPointer(send, evaluate, "#customer-tab-ACTIVE");
    await ready();
    await until(
      "document.querySelector('button[aria-label=\"Làm mới\"]').getAttribute('aria-busy')==='false'",
    );
    assert.equal(events.length, changeBefore + 1);
    for (const p of abandoned)
      await send("Fetch.continueRequest", { requestId: p.requestId }).catch(
        () => {},
      );
    const backBefore = events.length;
    await evaluate("history.back();true");
    await until("!new URLSearchParams(location.search).has('status')");
    await ready();
    assert.equal(events.length, backBefore + 1);
    const forwardBefore = events.length;
    await evaluate("history.forward();true");
    await until(
      "new URLSearchParams(location.search).get('status')==='ACTIVE'",
    );
    await ready();
    assert.equal(events.length, forwardBefore + 1);
    for (const kind of ["error", "transport", "malformed", "denied"]) {
      mode = "ready";
      await navigate("/customers");
      await ready();
      mode = "hold";
      await pickerPointer(send, evaluate, 'button[aria-label="Làm mới"]');
      await waitHeld();
      await pendingLayout(true);
      mode = kind;
      for (const p of held.splice(0)) await fulfill(p.requestId, p.request);
      await until(
        "document.querySelector('button[aria-label=\"Làm mới\"]').getAttribute('aria-busy')==='false'&&!document.querySelector('[data-skeleton]')",
      );
      assert.equal(
        await evaluate(
          "document.querySelectorAll('tbody tr[data-customer-id]').length",
        ),
        kind === "denied" ? 0 : 20,
      );
      mode = "ready";
      await pickerPointer(
        send,
        evaluate,
        kind === "denied"
          ? "[data-empty-state] button"
          : "[class*=staleFeedback] button",
      );
      await ready();
    }
    console.log(
      "CUSTOMER_LOADING_REFRESH_PASS",
      JSON.stringify({
        initialReceipts,
        manualReceipts,
        sameKeyReread: true,
        changedKeyHistory: true,
        draftCommit: true,
        superseded: true,
      }),
    );
    await send("Emulation.setDeviceMetricsOverride", {
      width: 768,
      height: 768,
      deviceScaleFactor: 1,
      mobile: false,
    });
    mode = "hold";
    await navigate("/customers?page=2");
    await waitHeld();
    await until(
      "document.querySelectorAll('tbody tr[data-skeleton]').length===5",
    );
    await until(
      "document.querySelector('table').getAttribute('aria-busy')==='true'",
    );
    await until(
      "(()=>{const v=document.querySelector('table').parentElement;return v.scrollWidth-v.clientWidth>=160})()",
    );
    await evaluate(
      "document.querySelector('table').parentElement.scrollLeft=160;true",
    );
    await listFrames(evaluate);
    const scrolledSkeleton = await sticky(evaluate);
    assert.ok(
      scrolledSkeleton.scroll > 0,
      "skeleton must actually scroll horizontally",
    );
    const loadingColumns = await verifyCustomerTableGeometry({ evaluate });
    mode = "ready";
    for (const p of held.splice(0)) await fulfill(p.requestId, p.request);
    await ready();
    await listFrames(evaluate);
    const scrolledLoaded = await sticky(evaluate);
    assert.equal(scrolledLoaded.scroll, scrolledSkeleton.scroll);
    assert.ok(scrolledLoaded.scroll > 0);
    const loadedColumns = await verifyCustomerTableGeometry({ evaluate });
    const trackWidths = ({ headers }) =>
      headers.map(({ left, right }) => right - left);
    assert.deepEqual(trackWidths(loadedColumns), trackWidths(loadingColumns));
    for (const [index, header] of loadedColumns.headers.entries()) {
      const loading = loadingColumns.headers[index];
      assert.ok(
        Math.abs(header.left - loading.left) < 0.5,
        `${header.key} left boundary`,
      );
      assert.ok(
        Math.abs(header.right - loading.right) < 0.5,
        `${header.key} right boundary`,
      );
    }
    await verifyAcceptedPage(2);
    for (const [page, label] of [
      [1, "Trang trước"],
      [2, "Trang sau"],
    ]) {
      const before = events.length;
      await pickerPointer(send, evaluate, `button[aria-label="${label}"]`);
      await until(
        `Number(new URLSearchParams(location.search).get('page') ?? 1) === ${page}`,
      );
      await verifyAcceptedPage(page);
      assert.deepEqual(
        events.slice(before),
        [{ kind: "list" }],
        `page ${page} needs one list GET`,
      );
    }
    await verifyListOverrides(evaluate);
    const [firstCustomer] = customerListFixture({
      page: 2,
      pageSize: 20,
    }).customers;
    const measurements = [];
    for (const [width, height] of [
      [1440, 900],
      [1280, 800],
      [1024, 768],
      [768, 1024],
      [390, 844],
      [375, 812],
    ]) {
      await send("Emulation.setDeviceMetricsOverride", {
        width,
        height,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await listFrames(evaluate);
      await verifyListPresentation(evaluate, { requireRow: true });
      await verifyCustomerTableGeometry({ evaluate });
      const clippedLines = await evaluate(`(() => {
        const row = document.querySelector('tbody tr[data-customer-id]');
        const lines = [row.querySelector('[data-column=customer] a > span'), row.querySelector('[data-column=contact] > div > span:last-child')];
        return lines.map(line => {
          const style = getComputedStyle(line);
          return {
            text: line.textContent,
            clipped: line.scrollWidth > line.clientWidth && style.overflowX === 'hidden' && style.textOverflow === 'ellipsis' && style.whiteSpace === 'nowrap',
          };
        });
      })()`);
      assert.deepEqual(clippedLines, [
        { text: firstCustomer.name, clipped: true },
        { text: firstCustomer.email, clipped: true },
      ]);
      await evaluate(
        "document.querySelector('table').parentElement.scrollLeft=0;document.querySelector('table').parentElement.scrollTop=0;true",
      );
      const start = await sticky(evaluate);
      for (const part of [0.5, 1]) {
        await evaluate(
          `(()=>{const v=document.querySelector('table').parentElement;v.scrollLeft=(v.scrollWidth-v.clientWidth)*${part};return true;})()`,
        );
        await listFrames(evaluate);
        const m = await sticky(evaluate);
        if (m.max > 0) {
          assert.ok(m.scroll > 0);
          assert.ok(Math.abs(m.ordinary.left - start.ordinary.left) > 1);
        }
        measurements.push({ width, height, ...m });
      }
    }
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1024,
      height: 768,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await listFrames(evaluate);
    await evaluate(
      "document.querySelector('table').parentElement.scrollLeft=160;document.querySelector('table').parentElement.scrollTop=100;true",
    );
    await listFrames(evaluate);
    const scrolled = await sticky(evaluate);
    assert.ok(
      scrolled.max > 0 &&
        scrolled.scroll > 0 &&
        scrolled.maxY > 0 &&
        scrolled.top > 0,
      "sticky test needs real horizontal AND vertical movement",
    );
    assert.ok(
      Math.abs(scrolled.header[0].top - scrolled.v.top) < 1 &&
        Math.abs(
          scrolled.first.top + scrolled.top - scrolled.header[0].bottom,
        ) < 1,
      "header stays pinned while body rows move vertically",
    );
    assert.equal(
      await evaluate(
        "(()=>{const e=document.querySelector('th[data-column=customer]'),r=e.getBoundingClientRect();return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('th')===e})()",
      ),
      true,
    );
    await evaluate(
      "document.querySelector('table').parentElement.scrollTop=0;document.querySelector('table').parentElement.scrollLeft=0;true",
    );
    for (const offset of [0, 160]) {
      await evaluate(
        `document.querySelector('table').parentElement.scrollLeft=${offset};true`,
      );
      await listFrames(evaluate);
      await hover(send, evaluate);
    }
    await evaluate(
      "document.querySelector('table').parentElement.scrollLeft=0;true",
    );
    await send("Emulation.setDeviceMetricsOverride", {
      width: 1400,
      height: 778,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await listFrames(evaluate);
    const loadedContract = await evaluate(`(() => {
      const row = document.querySelector('tbody tr[data-customer-id]');
      const header = document.querySelector('thead input[type=checkbox]');
      const actions = [...row.querySelectorAll('[data-column=actions] button')];
      const select = row.querySelector('input[type=checkbox]');
      const identity = row.querySelector('[data-column=customer] a');
      const details = [...document.querySelectorAll('[data-list-command-deck] button:disabled')]
        .filter(button => button.hasAttribute('aria-describedby'));
      return {
        id: row.dataset.customerId, href: identity.getAttribute('href'),
        count: document.querySelectorAll('tbody tr[data-customer-id]').length,
        identityLines: identity.children.length,
        contactLines: row.querySelector('[data-column=contact] > div').children.length,
        selectionEnabled: [header, select, actions[0]].every(control => !control.disabled),
        disabled: details.map(control => ({
          disabled: control.disabled,
          description: document.getElementById(control.getAttribute('aria-describedby'))?.textContent.trim(),
        })),
        unknowns: ['packages','addresses'].map(key => row.querySelector('[data-column=' + key + ']').textContent.trim()),
        actionCount: actions.length,
      };
    })()`);
    assert.equal(loadedContract.count, 20);
    assert.equal(
      loadedContract.href,
      `/customers/${encodeURIComponent(loadedContract.id)}`,
    );
    assert.equal(loadedContract.identityLines, 2);
    assert.equal(loadedContract.contactLines, 2);
    assert.equal(loadedContract.actionCount, 3);
    assert.equal(loadedContract.selectionEnabled, true);
    assert.ok(
      loadedContract.disabled.length >= 2,
      "Share and Export remain disabled without a selection",
    );
    assert.ok(
      loadedContract.disabled.every((c) => c.disabled && c.description),
    );
    assert.deepEqual(loadedContract.unknowns, [
      "—Số kiện hàng chưa khả dụng",
      "—Số địa chỉ chưa khả dụng",
    ]);
    // The desktop sidebar transition can move the sticky checkbox under the pointer after a resize.
    await evaluate(
      "Promise.all(document.getAnimations().filter(animation => animation instanceof CSSTransition).map(animation => animation.finished.catch(() => {}))).then(() => true)",
    );
    const beforeSelection = events.length;
    await pickerPointer(send, evaluate, "thead [data-column=selection] input");
    await listFrames(evaluate);
    assert.equal(
      await evaluate(
        "document.querySelector('[data-customer-selected-count]')?.dataset.customerSelectedCount",
      ),
      "20",
    );
    const rowSelectionLabel =
      "tbody tr[data-customer-id] [data-column=selection] label";
    // A pointer on the native label toggles selection without row navigation.
    await pickerPointer(send, evaluate, rowSelectionLabel);
    await listFrames(evaluate);
    assert.equal(
      await evaluate(
        "document.querySelector('thead input[type=checkbox]').indeterminate",
      ),
      true,
    );
    assert.equal(await evaluate("location.pathname"), "/customers");
    assert.equal(
      events.length,
      beforeSelection,
      "Selection is a page-local interaction without requests",
    );
    await pickerPointer(
      send,
      evaluate,
      "[data-customer-selected-count] ~ button",
    );
    // Existing genuine Customer checks exercise Edit/Power writes and native detail navigation.
    // Here only geometry/focus is changed on synthetic rows.
    await evaluate(
      "document.querySelector('td[data-column=customer] a').focus();true",
    );
    assert.equal(
      await evaluate(
        "document.activeElement.matches('a[href^=\"/customers/\"]')",
      ),
      true,
    );
    const before = events.length;
    await evaluate("document.querySelector('#customer-tab-all').focus();true");
    await listKey(send, "ArrowRight", 39);
    assert.equal(
      await evaluate("document.activeElement.id"),
      "customer-tab-ACTIVE",
    );
    assert.equal(
      await evaluate(
        "document.querySelector('#customer-tab-all').getAttribute('aria-selected')",
      ),
      "true",
    );
    await listKey(send, "End", 35);
    assert.equal(
      await evaluate("document.activeElement.id"),
      "customer-tab-INACTIVE",
    );
    await listKey(send, "Home", 36);
    assert.equal(
      await evaluate("document.activeElement.id"),
      "customer-tab-all",
    );
    assert.equal(
      events.length,
      before,
      "focus-only keys must not request data",
    );
    await listKey(send, "ArrowRight", 39);
    await listKey(send, "Enter", 13);
    await until(
      "new URLSearchParams(location.search).get('status')==='ACTIVE'&&document.querySelector('#customer-tab-ACTIVE').getAttribute('aria-selected')==='true'",
    );
    await ready();
    assert.equal(
      await evaluate("new URLSearchParams(location.search).get('page')??'1'"),
      "1",
      "tab selection resets page",
    );
    const activeBefore = events.length;
    const activeBounds = await evaluate(
      "(()=>{const e=document.querySelector('#customer-tab-ACTIVE'),r=e.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2,width:r.width,height:r.height}})()",
    );
    await send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: activeBounds.x,
      y: activeBounds.y,
    });
    await send("Input.dispatchMouseEvent", {
      type: "mousePressed",
      button: "left",
      clickCount: 1,
      x: activeBounds.x,
      y: activeBounds.y,
    });
    try {
      const pressed = await evaluate(
        "(()=>{const e=document.querySelector('#customer-tab-ACTIVE'),r=e.getBoundingClientRect();return{active:e.matches(':active'),transform:getComputedStyle(e).transform,width:r.width,height:r.height}})()",
      );
      assert.equal(pressed.active, true);
      assert.equal(pressed.transform, "none");
      assert.equal(pressed.width, activeBounds.width);
      assert.equal(pressed.height, activeBounds.height);
    } finally {
      await send("Input.dispatchMouseEvent", {
        type: "mouseReleased",
        button: "left",
        clickCount: 1,
        x: activeBounds.x,
        y: activeBounds.y,
      });
    }
    await pickerPointer(send, evaluate, "#customer-tab-ACTIVE");
    await listFrames(evaluate);
    assert.equal(events.length, activeBefore, "active click is no-op");
    await pickerPointer(send, evaluate, "#customer-tab-all");
    await until("!new URLSearchParams(location.search).has('status')");
    await ready();
    await evaluate("document.querySelector('#customer-tab-all').focus();true");
    await listKey(send, "ArrowLeft", 37);
    await listKey(send, " ", 32);
    await until(
      "new URLSearchParams(location.search).get('status')==='INACTIVE'",
    );
    await ready();
    await pickerPointer(send, evaluate, "#customer-tab-all");
    await until("!new URLSearchParams(location.search).has('status')");
    await ready();
    await snapshot("shared-list-presentation");
    await listInput(send, evaluate, "#customer-search", "missing-074");
    await until(
      "new URLSearchParams(location.search).get('q')==='missing-074'&&document.querySelector('[data-empty-state] h2')?.textContent==='Không tìm thấy khách hàng phù hợp'",
    );
    for (const [width, height] of [
      [1440, 900],
      [1024, 768],
      [390, 844],
      [375, 812],
    ]) {
      await send("Emulation.setDeviceMetricsOverride", {
        width,
        height,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await verifyEmptyViewport({ evaluate });
    }
    await pickerPointer(send, evaluate, "[data-empty-state] button");
    await until("!new URLSearchParams(location.search).has('q')");
    await ready();
    mode = "error";
    await pickerPointer(send, evaluate, "button[aria-label='Làm mới']");
    await until("!!document.querySelector('[data-customer-error]')");
    // Failed same-key refresh keeps rows; force a new query to exercise empty error state.
    await listInput(send, evaluate, "#customer-search", "failed-074");
    await until(
      "document.querySelector('[data-empty-state] h2')?.textContent==='Chưa tải được danh sách'",
    );
    await verifyEmptyViewport({ evaluate });
    mode = "ready";
    await pickerPointer(send, evaluate, "[data-empty-state] button");
    await until(
      "document.querySelector('[data-empty-state] h2')?.textContent==='Không tìm thấy khách hàng phù hợp'",
    );
    assert.deepEqual(errors, []);
    console.log(
      "CUSTOMER_LIST_STANDARDIZATION_PASS",
      JSON.stringify({
        measurements,
        transitionScroll: [scrolledSkeleton.scroll, scrolledLoaded.scroll],
        acceptedPages: [2, 1, 2],
        vertical: scrolled.top,
        keyboardRequests: activeBefore - before,
        queryOnly: true,
      }),
    );
  } finally {
    await send("Page.removeScriptToEvaluateOnNewDocument", {
      identifier: loadingProbeScript,
    });
    for (const p of held.splice(0))
      await send("Fetch.continueRequest", { requestId: p.requestId }).catch(
        () => {},
      );
    await Promise.allSettled([...pending]);
    await send("Fetch.disable");
    socket.removeEventListener("message", listener);
    await dismissCustomerToasts({ evaluate });
    await navigate("/customers");
    await until("!document.querySelector('tr[data-skeleton]')");
    await send("Emulation.clearDeviceMetricsOverride");
  }
}
