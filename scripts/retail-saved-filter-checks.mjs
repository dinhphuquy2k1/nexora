import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";

// Executed only in the existing loopback Retail fixture. Keep the Workspace
// client, SDK serialization and UI real. Never dispatch a fixture write.
function installPreferences(records) {
  const { Response, crypto, location } = globalThis;
  const original = globalThis.fetch;
  const state = { records, calls: [], pending: [], faults: [] };
  globalThis.__preferences = state;
  globalThis.fetch = async (request, ...options) => {
    const url = new URL(request.url ?? request, location.href);
    if (url.pathname.startsWith("/api/customers") && globalThis.__lookup) {
      const data = globalThis.__lookup;
      const params = Object.fromEntries(url.searchParams);
      data.calls.push({
        method: request.method,
        path: url.pathname,
        ...params,
      });
      const { page, pageSize, q = "" } = params;
      const rows = data.rows.filter((c) =>
        [c.name, c.code, c.phone].some((v) =>
          v.includes(q.replaceAll(" ", "")),
        ),
      );
      const start = (Number(page) - 1) * Number(pageSize);
      const response = Response.json({
        customers: rows.slice(start, start + Number(pageSize)),
        pagination: {
          page: Number(page),
          pageSize: Number(pageSize),
          total: rows.length,
          totalPages: Math.ceil(rows.length / Number(pageSize)),
        },
      });
      const fault = data.faults.shift();
      if (fault?.startsWith("hold"))
        await new Promise((resolve) => data.pending.push(resolve));
      if (fault?.endsWith("fail")) return Response.json({}, { status: 503 });
      return response;
    }
    const path = "/api/filter-preferences";
    if (!url.pathname.startsWith(path)) return original(request, ...options);
    const { method } = request;
    const id = url.pathname.slice(path.length + 1);
    const query = Object.fromEntries(url.searchParams);
    const body = request.body ? await request.json() : undefined;
    state.calls.push({ method, id, query, body });
    const fault = state.faults.shift();
    const result = (status, data) => Response.json(data, { status });
    if (typeof fault === "number") return result(fault, {});
    if (fault === "timeout")
      throw new globalThis.DOMException("Synthetic timeout", "TimeoutError");
    const current = state.records.find((row) => row.id === id);
    let response;
    if (method === "GET" && !id) {
      const page = Number(query.page),
        total = state.records.length;
      response = result(200, {
        preferences: state.records.slice((page - 1) * 10, page * 10),
        pagination: {
          page,
          pageSize: 10,
          total,
          totalPages: Math.ceil(total / 10),
        },
      });
    } else if (method === "POST") {
      const preference = {
        ...body,
        id: crypto.randomUUID(),
        schemaVersion: 1,
        revision: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      state.records.push(preference);
      response = result(201, { preference });
    } else if (!current) response = result(404, {});
    else if (method === "GET") response = result(200, { preference: current });
    else if (
      Number(body?.expectedRevision ?? query.expectedRevision) !==
      current.revision
    )
      response = result(409, {});
    else if (method === "PUT") {
      Object.assign(current, {
        name: body.name,
        configuration: body.configuration,
        revision: current.revision + 1,
      });
      response = result(200, { preference: current });
    } else if (method === "DELETE") {
      state.records = state.records.filter((row) => row !== current);
      response = new Response(null, { status: 204 });
    } else throw Error("Unexpected fixture verb");
    if (fault === "malformed" || fault === "late-malformed") {
      // Corrupt only the response. The write may already have committed.
      const data = await response.json();
      const item = data.preference ?? data.preferences.at(-1);
      item.configuration.filters = [
        { field: "logisticsStage", operator: "in", value: ["BAD_STAGE"] },
      ];
      if (fault === "late-malformed")
        await new Promise((resolve) => state.pending.push(resolve));
      return result(response.status, data);
    }
    if (fault === "lost") throw new TypeError("Synthetic lost response");
    if (fault === "hold" || fault === "hold-fail")
      await new Promise((resolve) => state.pending.push(resolve));
    if (fault === "hold-fail") return result(503, {});
    return response;
  };
}

const row = (number, name, configuration = { q: "FIXTURE" }) => ({
  id: "00000000-0000-4000-8000-" + String(number).padStart(12, "0"),
  feature: "retail",
  schemaVersion: 1,
  name,
  configuration,
  revision: 1,
  createdAt: "2026-12-16T00:00:00Z",
  updatedAt: "2026-12-16T00:00:00Z",
});
const bar =
  "document.querySelector('[aria-label=\"Bộ lọc đang áp dụng\"]')?.textContent";
const modal = 'document.querySelector("dialog[open]")';
const submit = 'document.querySelector("dialog[open] button[type=submit]")';
const input = 'document.querySelector("dialog[open] input")';
const searches = "window.__retailFixture.events.filter(e=>e.method==='list')";
const writes = "window.__preferences.calls.filter(e=>e.method!=='GET')";
const action = (label) =>
  `document.querySelector('button[aria-label="${label}"]')`;
const quick =
  "document.querySelector('input[aria-label=\"Tìm kiếm kiện lẻ\"]')";
const ready = "!!document.querySelector('[data-read-state=ready]')";
export async function verifyRetailSavedFilters({
  origin,
  navigate,
  click,
  type,
  until,
  evaluate,
  key,
  send,
  snapshot,
  checks,
}) {
  const a = row(1, "Alpha"),
    b = row(2, "Beta");
  async function start(records = [a, b], params = "search=FIXTURE") {
    await navigate(origin + "/fixture?" + params);
    await until(ready);
    await evaluate(`(${installPreferences})(${JSON.stringify(records)})`);
  }
  const faults = (...items) =>
    evaluate(`window.__preferences.faults.push(...${JSON.stringify(items)})`);
  const count = () => evaluate(searches + ".length");
  const written = () => evaluate(writes);
  const active = async (name, dirty = false) => {
    const text = await evaluate(bar);
    assert.equal(text?.includes(name) ?? false, true, "active " + name);
    assert.equal(text.includes("Có thay đổi chưa lưu"), dirty, "dirty " + name);
  };
  async function list(name) {
    await click("Bộ lọc đã lưu");
    await until("!!" + action("Áp dụng " + name));
  }
  async function apply(name) {
    await list(name);
    await click("Áp dụng " + name);
    await until("!" + action("Áp dụng " + name) + "&&" + ready);
    await active(name);
  }
  async function edit(name, verb) {
    await list(name);
    await click("Thao tác cho bộ lọc " + name);
    await click(
      verb + " " + name + (verb === "Cập nhật" ? " theo bộ lọc hiện tại" : ""),
    );
    await until("!!" + modal);
  }
  async function setName(name) {
    await until("!!" + input);
    await evaluate(input + ".select()");
    await send("Input.insertText", { text: name });
    assert.equal(await evaluate(input + ".value"), name);
  }
  const closed = () => until("!" + modal);
  async function save() {
    assert.equal(await evaluate(submit + ".disabled"), false);
    await evaluate(submit + ".click()");
    await closed();
  }
  async function change() {
    const n = await count();
    await click("Chưa liên kết");
    await until(searches + ".length>" + n + "&&" + ready);
    assert.equal(await count(), n + 1);
  }
  const error = async (text) => {
    await until(`${modal}?.innerText.includes(${JSON.stringify(text)})`);
    assert.equal(await evaluate(submit + ".disabled"), true);
  };
  const release = () => evaluate("window.__preferences.pending.shift()()");
  const pending = () => until("window.__preferences.pending.length===1");
  const bump = () => evaluate("window.__retailFixture.bumpWorkspaceEpoch()");
  const reload = async () => {
    await click("Tải bản mới nhất");
    await until("!" + submit + ".disabled");
  };
  const concurrent = (revision, name = "Server") =>
    evaluate(
      `Object.assign(window.__preferences.records[0],{revision:${revision},name:"${name}",configuration:{q:"FIXTURE0001"}});true`,
    );
  async function conflict() {
    await evaluate(submit + ".click()");
    await error("thay đổi ở nơi khác");
  }
  // Round 2 exercises the same mounted Retail editor and Preference transport.
  // D02 and D04 below cover UI05's stage/scope and linkage confirmation paths.
  const editor = "document.querySelector('[role=dialog] form')";
  const submitDraft = editor + ".querySelector('button[type=submit]')";
  const alert = editor + ".querySelector('[role=alert]')";
  const warning =
    "document.querySelector('[aria-label=\"Bộ lọc đang áp dụng\"] p[role=status]')";
  const lastSearch = () => evaluate(searches + ".at(-1).query");
  const control = (label) =>
    editor + ".querySelector('input[aria-label=\"" + label + "\"]')";
  async function field(label) {
    await click("Mở Trường lọc");
    const option =
      "[...document.querySelectorAll('[role=option]')].find(e=>e.textContent.trim().endsWith(" +
      JSON.stringify(label) +
      "))";
    await until("!!" + option);
    await evaluate(option + ".click()");
    await until("!document.querySelector('[role=option]')");
  }
  async function selectOperator(value) {
    assert.ok(
      await evaluate(
        `(() => {
          const op = document.querySelector('[data-editor-operator]');
          if (!(op instanceof HTMLSelectElement) || op.multiple ||
              op.dataset.picker !== "accent" || !op.labels.length) return false;
          if (!CSS.supports("appearance", "base-select") ||
              !CSS.supports("selector(select::picker(select))") ||
              matchMedia("(forced-colors: active)").matches) return true;
          return getComputedStyle(op).appearance === "base-select";
        })()`,
      ),
      "operator retains its label and uses the shared picker",
    );
    await evaluate(
      "(()=>{const op=document.querySelector('[data-editor-operator]');op.value=" +
        JSON.stringify(value) +
        ";op.dispatchEvent(new Event('change',{bubbles:true}));return op.value})()",
    );
    await until(
      "document.querySelector('[data-editor-operator]').value===" +
        JSON.stringify(value),
    );
  }
  async function oneSearch(actionName) {
    const before = await count();
    await click(actionName);
    await until(searches + ".length>" + before + "&&" + ready);
    assert.equal(await count(), before + 1);
  }
  async function targeted(label) {
    const item = control(label);
    assert.ok(
      await evaluate(
        item +
          ".getAttribute('aria-invalid')==='true'&&document.getElementById(" +
          item +
          ".getAttribute('aria-describedby'))===" +
          alert +
          "&&!!" +
          alert,
      ),
    );
  }
  const cid = (i) => "abcdef00-0000-4000-8000-" + String(i).padStart(12, "0");
  const people = Array.from({ length: 105 }, (_, i) => ({
    statusLabel: "Demo",
    email: null,
    note: null,
    createdAt: a.createdAt,
    updatedAt: a.updatedAt,
    id: cid(i + 1),
    name: i < 2 ? "Mẫu" : "Demo" + (i + 1),
    code: "DEMO" + String(i + 1).padStart(3, "0"),
    phone: "00000" + String(i + 1).padStart(3, "0"),
    status: i === 1 ? "INACTIVE" : "ACTIVE",
  }));
  async function lookup(records = []) {
    await start(records);
    await evaluate(
      "window.__lookup={rows:" +
        JSON.stringify(people) +
        ",calls:[],faults:[],pending:[]};true",
    );
  }
  const formText = editor + ".textContent";
  const boxes = editor + ".querySelectorAll('input[type=checkbox]')";
  const tick = async (i) => {
    await until(boxes + "[" + i + "]?.disabled===false");
    await evaluate(boxes + "[" + i + "].click()");
  };
  const showCode = (code) =>
    until(formText + ".includes(" + JSON.stringify(code) + ")");
  const chipButton = (i = 0, verb = "Sửa") =>
    'document.querySelectorAll(\'[aria-label="Bộ lọc đang áp dụng"] button[aria-label^="' +
    verb +
    ' "]:not([aria-label="Xóa từ khóa tìm kiếm nhanh"])\')[' +
    i +
    "]";
  const openChip = async (i = 0) => {
    await evaluate(chipButton(i) + ".click()");
    await until("!!" + editor);
  };
  const openCustomer = async () => {
    await click("Bộ lọc");
    await field("Khách hàng");
  };
  const paint = () =>
    evaluate(
      "new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))",
    );
  const focused = async (expr) => {
    await paint();
    assert.ok(
      await evaluate("document.activeElement===" + expr),
      "focus " +
        expr +
        " vs " +
        (await evaluate(
          "document.activeElement.outerHTML.split('>')[0].slice(0,130)",
        )),
    );
  };
  const editorTrigger = action("Bộ lọc");
  const target = editor + ".querySelector('[data-filter-focus]')";
  const combo = editor + ".querySelector('input[role=combobox]')";
  const dialog = "document.querySelector('[role=dialog]')";
  const mouse = async (expr) => {
    const { x, y } = await evaluate(
      "(()=>{const b=" +
        expr +
        ";b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()",
    );
    for (const type of ["mousePressed", "mouseReleased"])
      await send("Input.dispatchMouseEvent", {
        type,
        x,
        y,
        button: "left",
        clickCount: 1,
      });
  };
  const rangeLabels = async () => {
    for (const label of ["Giá trị từ", "Giá trị đến"]) {
      const name = await evaluate(control(label) + ".labels[0]?.innerText");
      assert.equal(name, label);
    }
  };
  const joins = async (expected) => {
    assert.equal((await evaluate(bar))?.match(/VÀ/g)?.length ?? 0, expected);
  };
  checks.step("RETAIL_A5_G01_G04");
  {
    const scope = { customerId: a.id, pageSize: 10, q: "FIXTURE" };
    await start(
      [],
      "filters=obsolete&page=2&pageSize=10&search=FIXTURE&shipmentQ=scoped&customerId=" +
        a.id,
    );
    const n = await count();
    assert.deepEqual(await lastSearch(), { ...scope, page: 2 });
    await click("Bộ lọc");
    await type("Mã vận đơn", "ABC");
    await selectOperator("in");
    assert.equal(
      await evaluate(editor + ".querySelector('textarea').value"),
      "ABC",
    );
    await selectOperator("eq");
    assert.equal(await evaluate(control("Mã vận đơn") + ".value"), "");
    await field("Cân nặng");
    await selectOperator("between");
    await type("Giá trị từ", "-1");
    await key("Tab");
    await targeted("Giá trị từ");
    await type("Giá trị đến", "-2");
    await key("Tab");
    await targeted("Giá trị đến");
    await type("Giá trị đến", "20");
    await targeted("Giá trị từ");
    await type("Giá trị từ", "1");
    await evaluate("window.__draftInput=" + control("Giá trị từ") + ";true");
    await send("Input.insertText", { text: "0" });
    await paint();
    assert.ok(
      await evaluate(
        "document.activeElement===window.__draftInput&&window.__draftInput.selectionStart===2&&!" +
          alert,
      ),
    );
    await selectOperator("gte");
    assert.equal(await evaluate(control("Giá trị") + ".value"), "10");
    await click("Hủy");
    assert.equal(await count(), n);
    await click("Bộ lọc");
    await field("Cân nặng");
    await selectOperator("between");
    await type("Giá trị từ", "10");
    await type("Giá trị đến", "20");
    await selectOperator("gte");
    await oneSearch("Thêm điều kiện");
    const expected = {
      ...scope,
      filters: [{ field: "weightKg", operator: "gte", value: "10" }],
    };
    assert.deepEqual(await lastSearch(), { ...expected, page: 1 });
    const url = await evaluate("location.href");
    assert.ok(!new URL(url).searchParams.has("filters"));
    for (const [direction, page] of [
      ["back", 2],
      ["forward", 1],
    ]) {
      await evaluate("history." + direction + "();true");
      await until(searches + ".at(-1).query.page===" + page + "&&" + ready);
      assert.deepEqual(await lastSearch(), { ...expected, page });
    }
    assert.equal(await count(), n + 3);
    assert.deepEqual(await written(), []);
    await navigate(url);
    await until(ready);
    assert.deepEqual(await lastSearch(), { ...scope, page: 1 });
  }
  checks.step("RETAIL_B5_STALE_CONFIRMATION");
  {
    const filters = [{ field: "customerId", operator: "notIn", value: [a.id] }];
    await start([row(8, "Scoped", { filters })]);
    await apply("Scoped");
    const n = await count();
    await click("Chưa liên kết");
    await until("!!" + modal);
    await evaluate(
      "history.pushState(null,'','?search=FIXTURE');dispatchEvent(new PopStateEvent('popstate'));true",
    );
    await until(searches + ".length===" + (n + 1) + "&&" + ready);
    await evaluate(modal + ".querySelectorAll('footer button')[1].click()");
    await closed();
    await paint();
    assert.equal(await count(), n + 1);
    assert.deepEqual((await lastSearch()).filters, filters);
    assert.equal((await lastSearch()).quickFilter, undefined);
    assert.deepEqual(await written(), []);
  }
  checks.step("RETAIL_C5_DETAIL_LIFETIME");
  for (const obsolete of ["hold", "hold-fail"]) {
    await start([a, row(2, "Beta", { q: "FIXTURE0001" })]);
    const n = await count();
    await list("Alpha");
    await faults(obsolete);
    await click("Áp dụng Alpha");
    await pending();
    await key("Escape");
    await list("Beta");
    await faults("hold");
    await click("Áp dụng Beta");
    await until("window.__preferences.pending.length===2");
    await release();
    await paint();
    assert.ok(await evaluate(action("Áp dụng Alpha") + ".disabled&&!" + modal));
    assert.equal(
      await evaluate("!!document.querySelector('[role=alert]')"),
      false,
      obsolete,
    );
    assert.equal(await count(), n);
    await release();
    await until(searches + ".length===" + (n + 1) + "&&" + ready);
    await active("Beta");
    assert.equal((await lastSearch()).q, "FIXTURE0001");
    assert.deepEqual(
      await evaluate("window.__preferences.calls.map(c=>[c.method,c.id])"),
      [
        ["GET", ""],
        ["GET", a.id],
        ["GET", ""],
        ["GET", b.id],
      ],
    );
  }
  checks.step("RETAIL_E5_BOUNDED_EDIT");
  {
    const filters = [
      ...[100, 100, 79].map((length, i) => ({
        field: "trackingCode",
        operator: "in",
        value: Array.from({ length }, (_, j) => i + "-" + j),
      })),
      ...Array.from({ length: 21 }, (_, i) => ({
        field: "weightKg",
        operator: "neq",
        value: String(i),
      })),
    ];
    await start([row(9, "Maximum", { filters })]);
    await apply("Maximum");
    const n = await count();
    assert.deepEqual((await lastSearch()).filters, filters);
    await click("+21 điều kiện");
    await joins(23);
    await openChip(23);
    await type("Giá trị", "25");
    await selectOperator("between");
    await type("Giá trị đến", "26");
    await evaluate(editor + ".requestSubmit()");
    assert.match(await evaluate(alert + ".textContent"), /300/);
    assert.equal(await evaluate(control("Giá trị từ") + ".value"), "25");
    await click("Hủy");
    await paint();
    await active("Maximum");
    assert.equal(await count(), n);
    assert.equal(await evaluate("window.__preferences.calls.length"), 2);
    assert.deepEqual(await written(), []);
  }
  checks.step("RETAIL_E5_LIST_DETAIL");
  {
    await start([
      a,
      b,
      ...Array.from({ length: 9 }, (_, i) => row(10 + i, "Page" + i)),
    ]);
    const n = await count();
    await list("Alpha");
    await faults("hold", "hold");
    await click("Tải thêm bộ lọc");
    await pending();
    await click("Áp dụng Alpha");
    await until("window.__preferences.pending.length===2");
    await release();
    await until("!!" + action("Áp dụng Page8"));
    assert.ok(await evaluate(action("Áp dụng Page8") + ".disabled"));
    await key("Escape");
    await release();
    await paint();
    assert.equal(await count(), n);
    assert.deepEqual(
      await evaluate("window.__preferences.calls.map(c=>c.id||c.query.page)"),
      ["1", "2", a.id],
    );
    assert.deepEqual(await written(), []);
    for (const fault of ["timeout", 408, 503]) {
      await start();
      await edit("Alpha", "Xóa");
      await faults(fault, 503);
      await evaluate(submit + ".click()");
      await error("Chưa xác định kết quả");
      await click("Tải bản mới nhất");
      await error("Không thể hoàn tất");
      assert.deepEqual(
        (await written()).map((c) => [c.method, c.id]),
        [["DELETE", a.id]],
      );
      await click("Hủy");
    }
  }
  checks.step("RETAIL_B5_LABEL_ADMISSION");
  {
    await lookup();
    // The default synthetic phone is also a suffix of its UUID.
    const phoneMarker = "00099988001";
    await evaluate(
      "window.__lookup.rows[0].phone=" + JSON.stringify(phoneMarker) + ";true",
    );
    await openCustomer();
    await tick(1);
    await oneSearch("Thêm điều kiện");
    await openCustomer();
    await selectOperator("notIn");
    await tick(1);
    await oneSearch("Thêm điều kiện");
    const n = await count();
    await openChip(1);
    await selectOperator("in");
    await evaluate(editor + ".requestSubmit()");
    assert.match(await evaluate(alert + ".textContent"), /đã được áp dụng/);
    await click("Hủy");
    assert.equal(await count(), n);
    for (const remaining of [1, 0]) {
      await oneSearch(
        await evaluate(chipButton(0, "Xóa") + ".getAttribute('aria-label')"),
      );
      const text = await evaluate(bar);
      assert.equal(Boolean(text?.includes("DEMO001")), remaining === 1);
    }
    assert.equal(await evaluate("window.__lookup.calls.length"), 3);
    const surfaces = await evaluate(
      "JSON.stringify([" +
        searches +
        ",location.href,localStorage,sessionStorage])",
    );
    assert.doesNotMatch(surfaces, /DEMO001|"phone"|"statusLabel"|"email"/);
    assert.ok(!surfaces.includes(phoneMarker));
    assert.deepEqual(await written(), []);
  }
  checks.step("RETAIL_C5_DRAFT_G06");
  {
    await start();
    await click("Lưu bộ lọc");
    await setName("Before navigation");
    const n = await count();
    await evaluate(
      "history.pushState(null,'','?search=changed');dispatchEvent(new PopStateEvent('popstate'));true",
    );
    await until(quick + ".value==='changed'&&" + ready);
    assert.equal(await evaluate(input + ".value"), "Before navigation");
    await faults("hold");
    await evaluate(submit + ".click()");
    await pending();
    await key("Escape");
    await paint();
    assert.ok(await evaluate("!!" + modal));
    await key("Enter");
    await release();
    await closed();
    assert.equal(await count(), n + 1);
    assert.deepEqual(
      (await written()).map((c) => [
        c.method,
        c.body.name,
        c.body.configuration,
      ]),
      [["POST", "Before navigation", { q: "FIXTURE" }]],
    );
    // Construct the Search envelope independently of the production encoder.
    const filters = Array.from({ length: 3 }, (_, i) => ({
      field: "trackingCode",
      operator: "in",
      value: Array.from(
        { length: 100 },
        (_, j) => i + "-" + j + "ệ".repeat(110),
      ),
    }));
    const exact = { page: 1, pageSize: 10, filters };
    const padding = 102400 - Buffer.byteLength(JSON.stringify(exact));
    for (let i = 0; i < padding; i++) filters[0].value[i % 100] += "x";
    assert.equal(Buffer.byteLength(JSON.stringify(exact)), 102400);
    const over = JSON.parse(JSON.stringify(exact));
    over.filters[0].value[0] += "x";
    assert.equal(Buffer.byteLength(JSON.stringify(over)), 102401);
    await start(
      [
        row(11, "Exact", { filters }),
        row(12, "Over", { filters: over.filters }),
      ],
      "pageSize=10&search=FIXTURE",
    );
    const before = await count();
    await apply("Exact");
    assert.deepEqual(await lastSearch(), exact);
    await list("Over");
    await click("Áp dụng Over");
    await until("!!document.querySelector('[role=dialog] [role=alert]')");
    await active("Exact");
    assert.equal(await count(), before + 1);
    assert.deepEqual(await written(), []);
    await key("Escape");
  }
  checks.step("RETAIL_K01_K06");
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  {
    await start();
    const n = await count();
    for (const method of ["mouse", "Enter", " "]) {
      if (method === "mouse") await mouse(editorTrigger);
      else {
        await evaluate(editorTrigger + ".focus()");
        await key(method);
      }
      await until("!!" + editor);
      await focused(control("Mã vận đơn"));
      assert.ok(
        await evaluate(
          editorTrigger +
            ".getAttribute('aria-controls')===" +
            dialog +
            ".id&&" +
            editorTrigger +
            ".getAttribute('aria-expanded')==='true'&&" +
            combo +
            ".getAttribute('aria-expanded')==='false'",
        ),
      );
      await send("Input.insertText", { text: "Đ" });
      assert.equal(await evaluate(control("Mã vận đơn") + ".value"), "Đ");
      if (method === "Enter") await click("Hủy");
      else if (method === " ") await click("Đóng bộ lọc");
      else await key("Escape");
      await focused(editorTrigger);
      assert.ok(
        await evaluate(
          "!" +
            editorTrigger +
            ".hasAttribute('aria-controls')&&" +
            editorTrigger +
            ".getAttribute('aria-expanded')==='false'",
        ),
      );
    }
    await click("Bộ lọc");
    await focused(control("Mã vận đơn"));
    await key("Tab", true);
    await focused(editor + ".querySelector('select')");
    await key("Tab");
    await focused(control("Mã vận đơn"));
    assert.ok(
      await evaluate("document.activeElement.matches(':focus-visible')"),
    );
    await mouse(action("Mở Trường lọc"));
    await focused(combo);
    await until("!!document.querySelector('[role=option]')");
    await key("Escape");
    await until("!document.querySelector('[role=option]')");
    await focused(combo);
    assert.ok(
      await evaluate(combo + ".getAttribute('aria-expanded')==='false'"),
    );
    await key("Escape");
    await focused(editorTrigger);
    await click("Bộ lọc");
    await focused(control("Mã vận đơn"));
    await mouse(quick);
    await focused(quick);
    await click("Bộ lọc");
    await selectOperator("in");
    await evaluate(editor + ".querySelector('textarea').focus()");
    await send("Input.insertText", { text: "A" });
    await key("Enter");
    assert.equal(
      await evaluate(editor + ".querySelector('textarea').value"),
      "A\n",
    );
    await key("Escape");
    await click("Bộ lọc");
    await focused(control("Mã vận đơn"));
    await key("Enter");
    await type("Mã vận đơn", "Đơn");
    await evaluate(
      "document.activeElement.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}))",
    );
    await key("Enter");
    await paint();
    assert.ok(await evaluate("!!" + editor));
    await evaluate(
      "document.activeElement.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}))",
    );
    assert.equal(await count(), n);
    await key("Enter");
    await until("!" + editor + "&&" + ready);
    assert.equal(await count(), n + 1);
    assert.deepEqual(await written(), []);
    await openChip();
    await field("Trạng thái liên kết khách hàng");
    await oneSearch("Lưu thay đổi");
    await focused(editorTrigger);
    const cases = [
      [
        { field: "trackingCode", operator: "contains", value: "TEST" },
        'input[aria-label="Mã vận đơn"]',
      ],
      [
        { field: "trackingCode", operator: "in", value: ["A", "B"] },
        "textarea",
      ],
      [
        {
          field: "lastSyncedAt",
          operator: "between",
          value: ["2024-02-29", "2024-03-01"],
        },
        'input[aria-label="Từ ngày"]',
      ],
      [
        { field: "lastSyncedAt", operator: "preset", value: "lastMonth" },
        "button[aria-pressed=true]",
      ],
      [
        { field: "logisticsStage", operator: "in", value: ["UNKNOWN"] },
        "input[type=checkbox]",
      ],
      [{ field: "weightKg", operator: "isPresent" }, "select"],
      [
        {
          field: "freightUnitPrice",
          operator: "eq",
          value: { amount: "12.50", currency: "EUR", unit: "kg" },
        },
        'input[aria-label="Giá trị"]',
      ],
      [
        { field: "customerId", operator: "in", value: [cid(1)] },
        'input[aria-label="Tìm khách hàng"]',
      ],
    ];
    await lookup(
      cases.map(([condition], i) =>
        row(30 + i, "Focus" + i, { filters: [condition] }),
      ),
    );
    for (const [i, [condition, selector]] of cases.entries()) {
      await apply("Focus" + i);
      const after = await count();
      if (condition.field === "customerId")
        await evaluate("window.__lookup.faults.push('hold')");
      await openChip();
      await focused(target);
      assert.ok(
        await evaluate(
          target +
            ".matches(" +
            JSON.stringify(selector) +
            ")&&" +
            editor +
            ".querySelectorAll('[data-filter-focus]').length===1",
        ),
      );
      if (condition.field === "customerId") {
        await until("window.__lookup.pending.length===1");
        await key("Tab", true);
        await evaluate("window.__lookup.pending.shift()()");
        await showCode("DEMO005");
        assert.ok(await evaluate("document.activeElement!==" + target));
      }
      await key("Escape");
      await focused(chipButton());
      await active("Focus" + i);
      assert.equal(await count(), after);
    }
    await click("Chưa liên kết");
    await until("!!" + modal);
    await key("Escape");
    await closed();
    await focused(
      "[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Chưa liên kết')",
    );
    await click("Bộ lọc");
    await field("Trạng thái liên kết khách hàng");
    await click("Thêm điều kiện");
    await until("!!" + modal);
    await key("Escape");
    await closed();
    await focused(submitDraft);
    await click("Thêm điều kiện");
    await until("!!" + modal);
    await oneSearch("Bật Chưa liên kết");
    await closed();
    await focused(editorTrigger);
    await start([row(40, "Link", { quickFilter: "linked" })]);
    await apply("Link");
    await click("Sửa trạng thái liên kết");
    await focused(editor + ".querySelector('input[type=radio]:checked')");
    await key("Escape");
    await focused(action("Sửa trạng thái liên kết"));
    assert.deepEqual(await written(), []);
  }
  await send("Emulation.clearDeviceMetricsOverride", {});
  {
    await start();
    const n = await count();
    await click("Bộ lọc");
    const op = "document.querySelector('[data-editor-operator]')";
    await until("!!" + op);
    const themed = "getComputedStyle(" + op + ").appearance==='base-select'";
    if (await evaluate(themed)) {
      await mouse(op);
      await until(op + ".matches(':open')");
      await key("Escape");
      await until("!!" + op + "&&!" + op + ".matches(':open')");
      await focused(op);
      await mouse(op);
      await until(op + ".matches(':open')");
      await key("ArrowDown");
      await key("Enter");
      await until(op + ".value==='notContains'&&!" + op + ".matches(':open')");
      assert.equal(await count(), n);
    }
    await key("Escape");
    await until("!" + editor);
  }
  checks.step("RETAIL_S01_S05");
  {
    await start();
    const n = await count();
    await click("Bộ lọc");
    await focused(target);
    const options = "document.querySelectorAll('[role=option]')";
    const searchFields = async (text, size) => {
      await evaluate(combo + ".focus();" + combo + ".select();true");
      await send("Input.insertText", { text });
      await until(options + ".length===" + size);
    };
    await mouse(action("Mở Trường lọc"));
    await until(options + ".length===13");
    assert.equal(await evaluate(combo + ".placeholder"), "Tìm trường lọc…");
    assert.ok(await evaluate("!" + alert));
    await searchFields("ma van don", 1);
    assert.ok(
      await evaluate(options + "[0].textContent.endsWith('Mã vận đơn')"),
    );
    for (const [q, size] of [
      ["thoi gian", 6],
      ["khach hang", 2],
      ["chi phi", 2],
    ]) {
      await searchFields(q, size);
      assert.equal(
        await evaluate(
          "document.querySelectorAll('[role=option] small').length",
        ),
        1,
      );
    }
    await searchFields("xyz", 0);
    await until(
      "document.body.innerText.includes('Không tìm thấy trường lọc')",
    );
    await key("Escape");
    await focused(combo);
    assert.ok(await evaluate("!!" + control("Mã vận đơn")));
    await mouse(action("Mở Trường lọc"));
    await until(options + ".length===13");
    await searchFields("don gia", 1);
    await evaluate(combo + ".select()");
    await key("Backspace");
    await until(options + ".length===13");
    await searchFields("don gia", 1);
    await key("ArrowDown");
    await until("!!" + combo + ".getAttribute('aria-activedescendant')");
    await key("Enter");
    await until("!!" + control("Giá trị từ") + "&&" + options + ".length===0");
    assert.equal(
      await evaluate(editor + ".querySelector('select').value"),
      "between",
    );
    await mouse(action("Mở Trường lọc"));
    await until(options + ".length===13");
    await focused(combo);
    await send("Input.imeSetComposition", {
      text: "đồng",
      selectionStart: 4,
      selectionEnd: 4,
    });
    await send("Input.insertText", { text: "đồng bộ" });
    await until(options + ".length===1");
    await mouse(options + "[0]");
    await until(
      editor +
        ".querySelector('select').value==='preset'&&" +
        options +
        ".length===0",
    );
    await key("Escape");
    await focused(editorTrigger);
    assert.equal(await count(), n);
    assert.deepEqual(await evaluate("window.__preferences.calls"), []);
    // Activation without pointer focus can remove the currently focused value.
    await click("Bộ lọc");
    await focused(control("Mã vận đơn"));
    await evaluate(action("Mở Trường lọc") + ".click()");
    await until(options + ".length===13");
    await evaluate(
      "[..." +
        options +
        "].find(o=>o.textContent.endsWith('Ngày đồng bộ gần nhất')).click()",
    );
    await until(options + ".length===0");
    await paint();
    assert.ok(
      await evaluate(
        "document.activeElement===" +
          combo +
          "||document.activeElement===" +
          target,
      ),
    );
    await key("Escape");
    await focused(editorTrigger);
    assert.equal(await count(), n);
  }
  const resize = async (width, height) => {
    await send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await paint();
  };
  const fits = async () => {
    await paint();
    assert.deepEqual(
      await evaluate(
        `[document.documentElement,${dialog},...${dialog}.querySelectorAll('form>div,footer,[role=group],[aria-busy]')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>[e.tagName,e.clientWidth,e.scrollWidth])`,
      ),
      [],
    );
  };
  checks.step("RETAIL_R12_OPTIONS");
  {
    await lookup();
    const initial = await count();
    await openCustomer();
    await showCode("DEMO002");
    const peopleRows =
      await evaluate(`Array.from(${boxes}).slice(1,3).map(box=>{
      const option=box.closest('label');
      const status=option.querySelector('strong').parentElement.nextElementSibling;
      return [option.querySelector('strong').textContent,option.querySelector('small').textContent.split(' · ')[0],status.tagName,status.textContent];
    })`);
    assert.deepEqual(peopleRows, [
      ["Mẫu", "DEMO001", "SMALL", "Đang hoạt động"],
      ["Mẫu", "DEMO002", "SPAN", "Ngừng hoạt động"],
    ]);
    await key("Escape");
    assert.equal(await count(), initial);
  }
  for (const operator of ["in", "notIn"]) {
    await start();
    const initial = await count();
    await click("Bộ lọc");
    await field("Trạng thái vận chuyển");
    await selectOperator(operator);
    assert.deepEqual(
      await evaluate(
        `Array.from(${boxes},b=>b.closest('label').textContent.trim())`,
      ),
      [
        "Đang đến kho gửi",
        "Đã về kho gửi",
        "Đang về kho nhận",
        "Đã về kho nhận",
        "Đã giao hàng",
        "Chưa xác định",
      ],
    );
    await tick(5);
    assert.equal(await count(), initial);
    await oneSearch("Thêm điều kiện");
    assert.deepEqual((await lastSearch()).filters, [
      { field: "logisticsStage", operator, value: ["UNKNOWN"] },
    ]);
    const label =
      "Trạng thái vận chuyển · " +
      (operator === "notIn" ? "Trừ " : "") +
      "Chưa xác định";
    assert.ok((await evaluate(bar)).includes(label));
    await openChip();
    assert.ok(await evaluate(boxes + "[5].checked"));
    await key("Escape");
    await until("!" + editor);
    await evaluate(chipButton(0, "Xóa") + ".click()");
    await until(searches + ".length>" + (initial + 1) + "&&" + ready);
    assert.equal((await lastSearch()).filters, undefined);
    assert.equal(await count(), initial + 2);
  }
  checks.step("RETAIL_R12_READ");
  {
    await start();
    const initial = await count();
    const applied = await evaluate(bar);
    await faults("malformed");
    await click("Bộ lọc đã lưu");
    await until("!!" + dialog + ".querySelector('[role=alert]')");
    assert.ok(await evaluate("!" + action("Áp dụng Alpha")));
    await snapshot("retail-r12-list");
    await click("Thử lại");
    await until("!!" + action("Áp dụng Alpha"));
    await faults("malformed");
    await click("Áp dụng Alpha");
    await until("!!" + dialog + ".querySelector('[role=alert]')");
    assert.equal(await evaluate(bar), applied);
    assert.equal(await evaluate(quick + ".value"), "FIXTURE");
    await snapshot("retail-r12-detail");
    await faults("late-malformed");
    await click("Áp dụng Alpha");
    await pending();
    await key("Escape");
    await apply("Beta");
    await release();
    await paint();
    await active("Beta");
    assert.equal(await count(), initial);
    assert.deepEqual(await written(), []);
    assert.deepEqual(
      await evaluate("window.__preferences.calls.map(c=>c.id?'Detail':'List')"),
      ["List", "List", "Detail", "Detail", "List", "Detail"],
    );
  }
  checks.step("RETAIL_R12_WRITE");
  for (const method of ["POST", "PUT"]) {
    await start();
    const initial = await count();
    if (method === "POST") await click("Lưu bộ lọc");
    else await edit("Alpha", "Đổi tên");
    await setName("Draft");
    await faults("malformed", 503);
    await evaluate(submit + ".click()");
    await error("Chưa xác định kết quả");
    await snapshot("retail-r12-" + method);
    const inspect =
      method === "POST" ? "Kiểm tra danh sách" : "Tải bản mới nhất";
    await click(inspect);
    await error("Không thể hoàn tất");
    assert.equal(await evaluate(input + ".value"), "Draft");
    assert.ok(!(await evaluate(bar)).includes("Draft"));
    await click(inspect);
    if (method === "POST") {
      await until("!!" + action("Xem chi tiết Draft"));
      await click("Xem chi tiết Draft");
      await until(modal + ".innerText.includes('Phiên bản 1')");
    } else await until(modal + ".innerText.includes('Phiên bản 2')");
    assert.equal(await evaluate(input + ".value"), "Draft");
    assert.deepEqual(
      (await written()).map((c) => c.method),
      [method],
    );
    assert.deepEqual(
      await evaluate(
        "window.__preferences.calls.map(c=>c.method==='GET'?(c.id?'Detail':'List'):c.method)",
      ),
      method === "POST"
        ? ["POST", "List", "List", "Detail"]
        : ["List", "Detail", "PUT", "Detail", "Detail"],
    );
    await click("Hủy");
    assert.equal(await count(), initial);
  }
  checks.step("RETAIL_R9_CUSTOMER");
  {
    await resize(390, 844);
    await lookup();
    const reads = await count();
    await openCustomer();
    await showCode("DEMO005");
    const more = action("+1 khách hàng");
    for (const n of [0, 1, 2]) {
      assert.equal(await evaluate(formText + ".includes('+1')"), false);
      await tick(n + 1);
    }
    await showCode("3 khách hàng · Tối đa 100");
    await showCode("105 kết quả");
    assert.deepEqual(
      await evaluate(
        "[" + boxes + "[0].indeterminate," + boxes + "[0].checked]",
      ),
      [true, false],
    );
    assert.ok(
      await evaluate(`(()=>{const b=${more}; if(!b || b.innerText.trim()!=="+1")return false;
    const r=b.getBoundingClientRect(),chip=b.previousElementSibling.getBoundingClientRect();
    return r.top<chip.bottom&&r.bottom>chip.top})()`),
      "compact +1 shares a row with DEMO002",
    );
    const pageButton = (label) =>
      `${editor}.querySelector('nav[aria-label="Phân trang khách hàng"] button[aria-label="${label}"]')`;
    const last = pageButton("Trang cuối");
    for (const width of [390, 1440, 768]) {
      await resize(width, width === 390 ? 844 : 900);
      if (width === 1440)
        assert.equal(
          await evaluate(more + ".innerText.trim()"),
          "+1 khách hàng",
        );
      if (width === 768) {
        await evaluate(last + ".focus()");
        await key("Tab", true);
        await key("Tab");
        await focused(last);
      }
      assert.ok(
        await evaluate(`(()=>{const b=${last},r=b.getBoundingClientRect(),body=${editor}.querySelector("footer").previousElementSibling.getBoundingClientRect();
      return r.top>=Math.max(body.top,0)&&r.bottom<=Math.min(body.bottom,innerHeight)&&b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})()`),
        "last Customer page reachable at " + width,
      );
    }
    await key("Enter");
    await showCode("DEMO105");
    await mouse(pageButton("Trang đầu"));
    await showCode("DEMO005");
    await resize(390, 844);
    for (const activation of ["Enter", " ", "click"]) {
      await evaluate(more + ".focus()");
      if (activation === "click") await mouse(more);
      else await key(activation);
      await focused(more);
      await until(
        `${editor}.querySelector('button[aria-pressed=true]').textContent.includes('Đã chọn (3)')`,
      );
      assert.match(await evaluate(formText), /DEMO001.*DEMO002.*DEMO003/);
      await evaluate(
        editor + ".querySelector('button[aria-pressed=false]').click()",
      );
      await showCode("DEMO005");
    }
    await key("Escape");
    assert.equal(await count(), reads);
    await send("Emulation.clearDeviceMetricsOverride", {});
  }
  checks.step("RETAIL_R9_JOINS");
  {
    const clauses = Array.from({ length: 24 }, (_, i) => ({
      field: "weightKg",
      operator: "neq",
      value: String(i),
    }));
    const layout = async (n) => {
      await joins(Math.max(0, n - 1));
      await paint();
      assert.ok(
        await evaluate(`(()=>{
      const bar=document.querySelector('[aria-label="Bộ lọc đang áp dụng"]');
      const labels=[...bar.querySelectorAll('button[aria-label^="Sửa Cân nặng"]')].map(b=>b.previousElementSibling);
      const ops=[...bar.querySelectorAll('strong')].filter(e=>e.textContent==="VÀ");
      return labels.length===${n}&&labels.every(e=>e.scrollWidth<=e.clientWidth+1)&&ops.every((op,i)=>{
        const a=op.getBoundingClientRect(),b=labels[i+1].getBoundingClientRect();
        return a.left<b.left&&a.top<b.bottom&&a.bottom>b.top;
      })&&document.documentElement.scrollWidth<=innerWidth})()`),
        "each VÀ must stay with the following weight",
      );
    };
    for (const n of [0, 1, 2, 3, 5, 24]) {
      await start([
        row(83, "Group", {
          q: "FIXTURE",
          quickFilter: "unlinked",
          ...(n ? { filters: clauses.slice(0, n) } : {}),
        }),
      ]);
      await apply("Group");
      const before = await count();
      for (const w of [375, 390, 768]) {
        await resize(w, 844);
        await layout(Math.min(n, 3));
        if (n > 3) {
          await click("+" + (n - 3) + " điều kiện");
          await layout(n);
          await click("Thu gọn");
        }
      }
      assert.equal(await count(), before);
    }
    await send("Emulation.clearDeviceMetricsOverride", {});
  }
  checks.step("RETAIL_R10_REMOVE_FOCUS");
  {
    await resize(390, 844);
    const filters = Array.from({ length: 5 }, (_, i) => ({
      field: "weightKg",
      operator: "neq",
      value: String(i + 1),
    }));
    async function remove(index, destination) {
      const before = await count();
      await evaluate(chipButton(index, "Xóa") + ".focus()");
      await key("Enter");
      await until(searches + ".length>" + before + "&&" + ready);
      await focused(destination);
      assert.equal(await count(), before + 1);
    }
    await start([row(84, "Remove", { q: "FIXTURE", filters })]);
    await apply("Remove");
    // The third visible slot survives when a hidden successor takes its place.
    await remove(2, chipButton(2, "Xóa"));
    assert.deepEqual(
      (await lastSearch()).filters,
      filters.filter((_, i) => i !== 2),
    );
    await click("+1 điều kiện");
    await remove(3, chipButton(2));
    await remove(1, chipButton(1, "Xóa"));
    await remove(0, chipButton(0, "Xóa"));
    await remove(0, editorTrigger);
    assert.equal((await lastSearch()).q, "FIXTURE");

    await start([], "");
    await click("Bộ lọc");
    await type("Mã vận đơn", "FIXTURE");
    await oneSearch("Thêm điều kiện");
    await remove(0, editorTrigger);
    assert.equal(await evaluate("!!" + bar), false);
    await send("Emulation.clearDeviceMetricsOverride", {});
  }
  checks.step("RETAIL_R10_EMPTY");
  {
    await start([
      row(85, "Conflict", {
        q: "FIXTURE-EMPTY",
        filters: [
          { field: "weightKg", operator: "between", value: ["10", "15"] },
          { field: "weightKg", operator: "gt", value: "20" },
        ],
      }),
    ]);
    await apply("Conflict");
    const results =
      "document.querySelector('#retail-packages-results').innerText";
    assert.ok(await evaluate("!!" + warning));
    assert.match(
      await evaluate(results),
      /sửa hoặc xóa.*điều kiện.*mâu thuẫn/i,
    );
    assert.doesNotMatch(await evaluate(results), /xóa từ khóa/i);
    const before = await count();
    await mouse(chipButton(1, "Xóa"));
    await until(searches + ".length>" + before + "&&" + ready);
    await focused(chipButton(0));
    assert.ok(await evaluate("!" + warning));
    assert.match(await evaluate(results), /Xóa từ khóa tìm kiếm/);
    assert.equal(await count(), before + 1);
  }
  checks.step("RETAIL_R9_LIST");
  {
    for (const outcome of ["one", "empty", "error"]) {
      await resize(390, 844);
      const fail = outcome === "error";
      await start(outcome === "empty" ? [] : [a]);
      await faults(fail ? "hold-fail" : "hold");
      await click("Bộ lọc đã lưu");
      await pending();
      const search =
        dialog +
        ".querySelector('input[type=search][aria-label=\"Tìm trong bộ lọc đã tải\"]')";
      await focused(search);
      await send("Input.insertText", { text: "Al" });
      const position = async () => {
        await paint();
        return evaluate(
          `(()=>{const i=${search};return [i.getBoundingClientRect().top,document.activeElement===i,i.value,i.selectionStart]})()`,
        );
      };
      const initial = await position();
      assert.deepEqual(initial.slice(1), [true, "Al", 2]);
      await release();
      if (outcome === "one") await until("!!" + action("Áp dụng Alpha"));
      else
        await until(
          dialog +
            ".innerText.includes('" +
            (fail ? "Chưa tải được danh sách" : "Chưa có bộ lọc đã lưu") +
            "')",
        );
      assert.deepEqual(await position(), initial);
      if (fail) {
        await faults("hold");
        await click("Thử lại");
        await pending();
        assert.deepEqual(await position(), initial);
        await release();
        await until("!!" + action("Áp dụng Alpha"));
        assert.deepEqual(await position(), initial);
        assert.deepEqual(
          await evaluate(
            "window.__preferences.calls.map(c=>[c.method,c.query.page])",
          ),
          [
            ["GET", "1"],
            ["GET", "1"],
          ],
        );
      }
      if (outcome !== "empty") {
        await send("Input.insertText", { text: "p" });
        assert.deepEqual(await position(), [initial[0], true, "Alp", 3]);
        await fits();
      }
      await key("Escape");
    }
    await send("Emulation.clearDeviceMetricsOverride", {});
  }
  checks.step("RETAIL_R9_FREIGHT");
  {
    await start();
    await click("Bộ lọc");
    await field("Đơn giá vận chuyển");
    for (const [lo, hi, unit] of [
      ["9.99", "10.00", "VND"],
      ["10.00", "10.00", "JPY"],
      ["9999999999999999.98", "9999999999999999.99", "EUR"],
    ]) {
      await type("Giá trị từ", lo);
      await type("Giá trị đến", hi);
      await type("Tiền tệ ISO", unit);
      await rangeLabels();
      for (const width of [375, 390, 1440]) {
        await resize(width, 844);
        await fits();
        const lines =
          await evaluate(`(()=>{const e=[...${editor}.querySelectorAll("strong")].find(e=>e.innerText.includes("/kg"));if(!e)return [];
        const range=document.createRange();range.selectNodeContents(e);
        return [e.innerText.replaceAll("\\u00a0"," "),range.getClientRects().length]})()`);
        assert.equal(lines[0], lo + " – " + hi + " " + unit + "/kg");
        if (hi === "10.00") assert.equal(lines[1], 1);
      }
    }
    await key("Escape");
    await send("Emulation.clearDeviceMetricsOverride", {});
  }
  checks.step("RETAIL_R9_COUNTER");
  {
    await start();
    const before = await count();
    await click("Lưu bộ lọc");
    await focused(input);
    for (const width of [375, 390]) {
      await resize(width, 844);
      for (const [name, n] of [
        ["   ", 0],
        ["  Đơn 😀  ", 5],
        ["Đ".repeat(99), 99],
        ["😀".repeat(100), 100],
        ["a".repeat(101), 101],
      ]) {
        await setName(name);
        const description =
          await evaluate(`(()=>{const p=document.getElementById(${input}.getAttribute("aria-describedby"));
          const range=document.createRange();
          range.selectNodeContents(p);
          const end=p.lastChild;
          if(end.nodeType===Node.TEXT_NODE)range.setStart(end.previousSibling,0);
          else range.selectNodeContents(end);
          return [p.innerText.trim().endsWith("${n}/100 ký tự"),new Set([...range.getClientRects()].map(r=>r.top)).size]})()`);
        assert.deepEqual(description, [true, 1]);
        assert.equal(await evaluate(submit + ".disabled"), n === 0 || n > 100);
      }
    }
    // A browser keyboard cannot type NUL. Exercise the controlled input
    // with a pasted/programmatic value that is short enough but malformed.
    await setName("ABC");
    assert.equal(await evaluate(submit + ".disabled"), false);
    await evaluate(`(() => {
      const field = ${input};
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(field, "A\\0B");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    })()`);
    await until(submit + ".disabled");
    assert.equal(await evaluate(input + ".value"), "A\0B");
    await key("Escape");
    await closed();
    assert.deepEqual(await written(), []);
    await click("Lưu bộ lọc");
    await setName("  Đơn 😀  ");
    await key("Enter");
    await closed();
    assert.deepEqual(
      (await written()).map((c) => [c.method, c.body.name]),
      [["POST", "Đơn 😀"]],
    );
    assert.equal(await count(), before);
    await send("Emulation.clearDeviceMetricsOverride", {});
  }
  checks.step("RETAIL_R8_WARNING_SCOPE");
  {
    await start([
      row(80, "Bound", {
        filters: [{ field: "weightKg", operator: "gt", value: "9999999.999" }],
      }),
    ]);
    await apply("Bound");
    const heading = await evaluate(
      warning + ".querySelector('strong').innerText",
    );
    await start([
      row(81, "Linked", {
        filters: [{ field: "customerId", operator: "in", value: [cid(1)] }],
      }),
    ]);
    await apply("Linked");
    await click("Chưa liên kết");
    await until("!!" + modal);
    assert.deepEqual(
      [
        heading,
        await evaluate(
          "getComputedStyle(" + modal + ".querySelector('footer')).display",
        ),
      ],
      ["Điều kiện cân nặng không thể thỏa mãn", "flex"],
    );
    await key("Escape");
    await closed();
  }
  checks.step("RETAIL_R8_PRESENTATION");
  {
    await start();
    const n = await count();
    for (const width of [375, 390, 768]) {
      await resize(width, width === 375 ? 812 : 844);
      assert.ok(
        await evaluate(
          `(()=>{const refresh=${action("Làm mới dữ liệu")}, saved=${action("Bộ lọc đã lưu")};return refresh.getBoundingClientRect().top===saved.getBoundingClientRect().top && document.documentElement.scrollWidth<=innerWidth})()`,
        ),
      );
    }
    await mouse(editorTrigger);
    await focused(target);
    assert.equal(await evaluate(target + ".placeholder"), "Ví dụ SF294810293");
    assert.match(
      await evaluate(formText),
      /%, _ và [*] được tìm như ký tự thường.*0\/200/,
    );
    for (const literal of ["%", "_", "*", "A".repeat(200), "B".repeat(201)]) {
      await type("Mã vận đơn", literal);
      assert.equal(await evaluate(target + ".value"), literal);
      assert.ok((await evaluate(formText)).includes(literal.length + "/200"));
      assert.equal(
        await evaluate(submitDraft + ".disabled"),
        literal.length > 200,
      );
    }
    await key("Escape");
    await focused(editorTrigger);
    await key("Enter");
    await focused(target);
    await field("Cân nặng");
    for (const value of ["0", "10", "1.0001", "1.001", "10"]) {
      await type("Giá trị", value);
      await key("Tab");
      const invalid = value === "1.0001";
      assert.equal(await evaluate(submitDraft + ".disabled"), invalid);
      assert.doesNotMatch(await evaluate(formText), /dấu chấm/);
      if (invalid) {
        await targeted("Giá trị");
        assert.equal((await evaluate(formText)).match(/3 chữ số/g)?.length, 1);
        assert.ok(await evaluate(alert + ".querySelector('svg')!==null"));
      } else assert.ok((await evaluate(formText)).includes(value + " kg"));
    }
    await key("Escape");
    assert.equal(await count(), n);
    await change();
    const withLinkage = await count();
    await evaluate(quick + ".focus()");
    await key("Escape");
    await until(searches + ".length>" + withLinkage + "&&" + ready);
    assert.equal(await count(), withLinkage + 1);
    assert.equal((await lastSearch()).quickFilter, "unlinked");
    assert.equal((await lastSearch()).q, undefined);
    await resize(375, 812);
    await lookup();
    const initial = await count();
    await openCustomer();
    await showCode("DEMO005");
    await showCode("105 kết quả");
    for (const i of [1, 2, 3]) await tick(i);
    await fits();
    assert.ok(await evaluate(boxes + "[0].indeterminate"));
    assert.doesNotMatch(await evaluate(formText), /3 giá trị/);
    const pager =
      editor + ".querySelector('nav[aria-label=\"Phân trang khách hàng\"]')";
    const next = pager + ".querySelector('[aria-label=\"Trang sau\"]')";
    const pagerInView = async () =>
      assert.ok(
        await evaluate(
          pager +
            ".getBoundingClientRect().bottom<=" +
            submitDraft +
            ".parentElement.getBoundingClientRect().top",
        ),
      );
    await pagerInView();
    await evaluate(next + ".focus()");
    await key("Tab", true);
    await key("Tab");
    await focused(next);
    await pagerInView();
    await key("Enter");
    await showCode("DEMO006");
    await tick(1);
    await evaluate(
      pager + ".querySelector('[aria-label=\"Trang cuối\"]').click()",
    );
    await showCode("DEMO105");
    await evaluate(
      pager + ".querySelector('[aria-label=\"Trang đầu\"]').click()",
    );
    await showCode("DEMO005");
    for (const checked of [true, false]) {
      await tick(0);
      assert.deepEqual(
        await evaluate(
          "[" + boxes + "[0].checked," + boxes + "[0].indeterminate]",
        ),
        [checked, false],
      );
    }
    await click("Đã chọn (1)");
    await showCode("DEMO006");
    await key("Escape");
    assert.equal(await count(), initial);
    await start();
    const before = await count();
    for (const keyName of ["Escape", "Enter"]) {
      await edit("Alpha", "Xóa");
      assert.match(
        await evaluate(modal + ".innerText"),
        /Chỉ xóa bộ lọc đã lưu. Kiện hàng và khách hàng được giữ nguyên/,
      );
      assert.equal(
        await evaluate("document.activeElement.textContent.trim()"),
        "Hủy",
      );
      await key(keyName);
      await closed();
    }
    await click("Lưu bộ lọc");
    assert.equal(
      await evaluate(input + ".labels[0].innerText.trim()"),
      "Tên bộ lọc (bắt buộc)",
    );
    assert.match(
      await evaluate(
        "document.getElementById(" +
          input +
          ".getAttribute('aria-describedby')).textContent",
      ),
      /từ khóa.*điều kiện/,
    );
    for (const name of ["   ", "A".repeat(100), "B".repeat(101)]) {
      await setName(name);
      assert.equal(await evaluate(submit + ".disabled"), name.length !== 100);
    }
    await key("Escape");
    await edit("Alpha", "Đổi tên");
    assert.equal(
      await evaluate(input + ".labels[0].innerText.trim()"),
      "Tên mới",
    );
    await setName("Beta");
    await setName("Alpha");
    assert.deepEqual(await written(), []);
    await save();
    assert.deepEqual(
      (await written()).map((w) => w.body),
      [{ name: "Alpha", expectedRevision: 1, configuration: a.configuration }],
    );
    assert.equal(await count(), before);
    await start();
    await edit("Alpha", "Đổi tên");
    await setName("Draft");
    for (const revision of [2, 3]) {
      await concurrent(revision);
      await conflict();
      await reload();
      assert.equal(await evaluate(input + ".value"), "Draft");
      assert.equal(
        await evaluate(submit + ".innerText.trim()"),
        "Xác nhận đổi tên",
      );
      assert.equal((await written()).length, revision - 1);
      assert.ok(
        await evaluate(
          submit +
            ".getBoundingClientRect().top===" +
            modal +
            ".querySelector('footer button').getBoundingClientRect().top",
        ),
      );
    }
    await click("Hủy");
    assert.deepEqual(
      (await written()).map((w) => w.body.expectedRevision),
      [1, 2],
    );
    await start();
    await edit("Alpha", "Đổi tên");
    await setName("Old draft");
    await concurrent(2);
    await conflict();
    await faults("hold");
    await click("Tải bản mới nhất");
    await pending();
    await bump();
    await closed();
    await until(ready);
    await edit("Beta", "Đổi tên");
    await setName("Fresh");
    await release();
    await paint();
    assert.equal(await evaluate(input + ".value"), "Fresh");
    assert.equal(await evaluate(submit + ".innerText.trim()"), "Đổi tên");
    assert.doesNotMatch(
      await evaluate(modal + ".innerText"),
      /Server|Phiên bản 2/,
    );
    assert.deepEqual(
      (await written()).map((w) => w.id),
      [a.id],
    );
    await key("Escape");
    await start([], "");
    await click("Bộ lọc đã lưu");
    await until(dialog + ".innerText.includes('Chưa có bộ lọc đã lưu')");
    assert.doesNotMatch(
      await evaluate(dialog + ".innerText"),
      /Chọn Lưu bộ lọc hiện tại/,
    );
    await key("Escape");
    await send("Emulation.clearDeviceMetricsOverride", {});
  }
  checks.step("RETAIL_P04");
  {
    await resize(320, 568);
    await lookup();
    const n = await count();
    await evaluate("window.__lookup.rows[0].name='A'.repeat(90)");
    await openCustomer();
    await showCode("DEMO005");
    await fits();
    await tick(1);
    await fits();
    await click("Đã chọn (1)");
    await fits();
    await mouse(
      editor + ".querySelector('button[aria-label^=\"Bỏ khách hàng\"]')",
    );
    await showCode("Chưa chọn khách hàng");
    await key("Escape");
    await click("Bộ lọc");
    await field("Trạng thái liên kết khách hàng");
    const radios = editor + ".querySelectorAll('input[type=radio]')";
    assert.equal(await evaluate(radios + ".length"), 2);
    await evaluate(radios + "[1].click()");
    assert.ok(
      await evaluate(radios + "[1].checked&&!" + radios + "[0].checked"),
    );
    assert.ok(
      await evaluate(
        radios +
          "[0].getBoundingClientRect().bottom<" +
          radios +
          "[1].getBoundingClientRect().top",
      ),
    );
    await key("Escape");
    assert.equal(await count(), n);
    assert.deepEqual(await written(), []);
  }
  checks.step("RETAIL_R01_R06");
  {
    const visible = async (expr) => {
      const hit = await evaluate(
        `(()=>{const el=${expr};const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return el.contains(hit)&&r.width>0&&r.height>0&&r.bottom<=innerHeight+1&&r.left>=-1&&r.right<=document.documentElement.clientWidth+1})()`,
      );
      assert.ok(
        hit,
        "hit test " +
          expr +
          " at " +
          (await evaluate("[innerWidth,innerHeight]")),
      );
    };
    const geometry = async (width) => {
      await fits();
      assert.ok(
        await evaluate(
          `(()=>{const p=${dialog}.getBoundingClientRect(),w=document.documentElement.clientWidth;return p.left>=11&&p.right<=w-11&&p.top>=11&&p.bottom<=innerHeight-11&&Math.abs(p.width-Math.min(${width},w-24))<=1})()`,
        ),
        "panel " +
          width +
          " at " +
          (await evaluate("[innerWidth,innerHeight]")),
      );
      await visible(action("Đóng bộ lọc"));
      await visible(dialog + ".querySelector('footer button')");
      if (await evaluate("!!" + editor)) await visible(submitDraft);
    };
    await resize(1440, 900);
    await lookup();
    const n = await count();
    // Move the fixture mount down to exercise the real bottom-edge flip.
    await evaluate(
      "document.getElementById('fixture-root').style.paddingTop='60vh'",
    );
    await mouse(editorTrigger);
    await focused(target);
    await geometry(440);
    assert.ok(
      await evaluate(
        dialog +
          ".getBoundingClientRect().bottom<" +
          editorTrigger +
          ".getBoundingClientRect().top",
      ),
    );
    await key("Escape");
    await evaluate(
      "document.getElementById('fixture-root').style.paddingTop=''",
    );
    await mouse(editorTrigger);
    await focused(target);
    await send("Input.insertText", { text: "Draft" });
    const sizes = [
      [1440, 900],
      [1280, 720],
      [1024, 768],
      ...[639, 640, 641, 650].flatMap((w) =>
        [599, 600, 601].map((h) => [w, h]),
      ),
      [390, 844],
      [375, 667],
      [320, 568],
      [844, 390],
    ];
    for (const [w, h] of sizes) {
      await resize(w, h);
      await geometry(440);
      assert.equal(await evaluate(target + ".value"), "Draft");
      await focused(target);
    }
    await mouse(dialog + ".querySelector('footer button')");
    await focused(editorTrigger);
    for (const [w, h] of [
      [1440, 900],
      [1280, 720],
      [1024, 768],
      [650, 601],
      [390, 844],
      [375, 667],
      [320, 568],
      [844, 390],
    ]) {
      await resize(w, h);
      for (const el of [editorTrigger, quick, action("Bộ lọc đã lưu")]) {
        await evaluate(el + ".scrollIntoView({block:'nearest'});true");
        await paint();
        await visible(el);
      }
      await mouse(action("Bộ lọc đã lưu"));
      await focused(dialog + ".querySelector('input[type=search]')");
      await geometry(400);
      await mouse(action("Đóng bộ lọc"));
      await focused(action("Bộ lọc đã lưu"));
    }
    await resize(1440, 900);
    await mouse(editorTrigger);
    await field("Khách hàng");
    await showCode("DEMO005");
    await geometry(500);
    await field("Đơn giá vận chuyển");
    await geometry(464);
    await type("Giá trị từ", "-1");
    await evaluate(editor + ".requestSubmit()");
    await until("!!" + alert);
    await resize(320, 568);
    await geometry(464);
    await evaluate(alert + ".scrollIntoView({block:'nearest'});true");
    await paint();
    await visible(alert);
    await field("Ngày đồng bộ gần nhất");
    await selectOperator("between");
    await geometry(480);
    await resize(844, 390);
    await geometry(480);
    await key("Escape");
    await resize(390, 844);
    await mouse(editorTrigger);
    await focused(target);
    await send("Input.insertText", { text: "T" });
    await geometry(440);
    await mouse(submitDraft);
    await until(
      "!" + editor + "&&" + ready + "&&" + searches + ".length===" + (n + 1),
    );
    assert.equal((await lastSearch()).page, 1);
    assert.deepEqual(await written(), []);
    await start([
      row(44, "Mobile", {
        filters: Array.from({ length: 24 }, (_, i) => ({
          field: "weightKg",
          operator: "neq",
          value: String(i),
        })),
      }),
    ]);
    await apply("Mobile");
    await click("+21 điều kiện");
    await mouse(chipButton(23));
    await focused(target);
    await geometry(440);
    await key("Escape");
    await focused(chipButton(23));
    await click("Thu gọn");
    const gutter = await evaluate("document.documentElement.clientWidth");
    const prev = await count();
    await click("Làm mới dữ liệu");
    await until(ready + "&&" + searches + ".length===" + (prev + 1));
    assert.equal(
      await evaluate("document.documentElement.clientWidth"),
      gutter,
    );
    assert.ok(
      await evaluate("document.documentElement.scrollWidth<=innerWidth+1"),
    );
    await send("Emulation.clearDeviceMetricsOverride", {});
  }
  checks.step("RETAIL_U01_U06");
  {
    const long = "T".repeat(100);
    const search = "Tìm trong bộ lọc đã tải";
    const actions = (name) => action("Thao tác cho bộ lọc " + name);
    const expanded = dialog + ".querySelectorAll('button[aria-expanded=true]')";
    const rows = [
      a,
      b,
      row(3, "Alpha", { quickFilter: "linked" }),
      row(4, long),
      ...Array.from({ length: 6 }, (_, i) => row(i + 5, "Demo" + i)),
      row(11, "Later"),
    ];
    await start(rows);
    const n = await count();
    await list("Alpha");
    await focused(dialog + ".querySelector('input[type=search]')");
    assert.match(
      await evaluate(dialog + ".innerText"),
      /Tìm trong các bộ lọc đã tải/,
    );
    await type(search, "Later");
    assert.equal(await evaluate("window.__preferences.calls.length"), 1);
    await click("Tải thêm bộ lọc");
    await until("!!" + action("Áp dụng Later"));
    assert.deepEqual(
      await evaluate(
        "window.__preferences.calls.map(c=>[c.query.page,c.query.pageSize])",
      ),
      [
        ["1", "10"],
        ["2", "10"],
      ],
    );
    await type(search, "Alpha");
    const duplicates =
      dialog + ".querySelectorAll('button[aria-label=\"Áp dụng Alpha\"]')";
    assert.equal(await evaluate(duplicates + ".length"), 2);
    assert.ok(
      await evaluate(
        `[...${duplicates}].every(b=>[b,b.nextElementSibling].every(el=>document.getElementById(el.getAttribute("aria-describedby"))===b.querySelector("small")))`,
      ),
    );
    assert.match(
      await evaluate(duplicates + "[0].innerText"),
      /0 điều kiện nâng cao.*Có từ khóa/s,
    );
    assert.match(await evaluate(duplicates + "[1].innerText"), /Đã liên kết/);
    await evaluate(duplicates + "[1].click()");
    await until("!" + dialog + "&&" + ready);
    await active("Alpha");
    assert.equal(
      await evaluate("window.__preferences.calls.at(-1).id"),
      rows[2].id,
    );
    assert.equal(await count(), n + 1);
    await change();
    await list("Alpha");
    assert.doesNotMatch(
      await evaluate(duplicates + "[0].innerText"),
      /Đang áp dụng|chưa lưu/,
    );
    assert.match(
      await evaluate(duplicates + "[1].innerText"),
      /Có thay đổi chưa lưu/,
    );
    await click("Thao tác cho bộ lọc Alpha");
    await click("Thao tác cho bộ lọc Beta");
    assert.equal(await evaluate(expanded + ".length"), 1);
    await type(search, "Alpha");
    await type(search, "Beta");
    assert.equal(await evaluate(expanded + ".length"), 0);
    await evaluate(actions("Beta") + ".focus()");
    await key("Enter");
    await until(expanded + ".length===1");
    assert.ok(
      await evaluate(
        "!!document.getElementById(" +
          actions("Beta") +
          ".getAttribute('aria-controls'))",
      ),
    );
    await key("Tab");
    await focused(action("Đổi tên Beta"));
    await key("Escape");
    await focused(actions("Beta"));
    assert.equal(await evaluate(expanded + ".length"), 0);
    await key("Escape");
    await list("Alpha");
    await resize(320, 568);
    await mouse(actions(long));
    await fits();
    assert.ok(
      await evaluate(
        "document.getElementById(" +
          actions(long) +
          ".getAttribute('aria-controls')).innerText.includes(" +
          JSON.stringify(long) +
          ")",
      ),
    );
    await key("Escape");
    await key("Escape");
    await resize(1440, 900);
    const after = await count();
    for (const [verb, title] of [
      ["", "Lưu bộ lọc mới"],
      ["Cập nhật", "Cập nhật bộ lọc đã lưu"],
      ["Sao chép", "Tạo bản sao bộ lọc"],
      ["Đổi tên", "Đổi tên bộ lọc"],
      ["Xóa", "Xóa bộ lọc đã lưu"],
    ]) {
      if (verb) await edit("Beta", verb);
      else {
        await list("Alpha");
        await click("Lưu bộ lọc hiện tại");
        await until("!!" + modal);
      }
      await paint();
      assert.equal(
        await evaluate(modal + ".getAttribute('aria-label')"),
        title,
      );
      const text = await evaluate(modal + ".innerText");
      if (verb) assert.match(text, /Beta/);
      assert.match(
        text,
        !verb || verb === "Cập nhật" ? /Chưa liên kết/ : /FIXTURE/,
      );
      if (verb === "Xóa") {
        await focused(modal + ".querySelector('footer button')");
        await key("Enter");
      } else await key("Escape");
      await closed();
      await focused(action("Bộ lọc đã lưu"));
      await active("Alpha", true);
    }
    assert.equal(await count(), after);
    assert.deepEqual(await written(), []);
    await list("Beta");
    await faults("hold");
    await click("Áp dụng Beta");
    await pending();
    assert.ok(
      await evaluate(
        actions("Alpha") +
          ".disabled&&" +
          dialog +
          ".querySelector('footer button').disabled",
      ),
    );
    await evaluate(action("Áp dụng Alpha") + ".click()");
    await key("Escape");
    await list("Beta");
    await release();
    await paint();
    await active("Alpha", true);
    assert.equal(await count(), after);
    assert.equal(
      await evaluate(
        "window.__preferences.calls.filter(c=>c.id===" +
          JSON.stringify(b.id) +
          ").length",
      ),
      3,
    );
    await key("Escape");
    await edit("Beta", "Đổi tên");
    await setName("Retained");
    await faults("hold");
    await key("Enter");
    await pending();
    await key("Enter");
    await release();
    await closed();
    assert.equal((await written()).length, 1);
    await resize(844, 390);
    await start([
      row(50, long, {
        q: "Q".repeat(200),
        quickFilter: "linked",
        filters: [
          {
            field: "trackingCode",
            operator: "in",
            value: ["A".repeat(180), "B".repeat(180)],
          },
        ],
      }),
    ]);
    await edit(long, "Xóa");
    await focused(modal + ".querySelector('footer button')");
    assert.ok(
      await evaluate(
        `(()=>{const d=${modal},body=d.querySelector('form>div'),b=${submit}.getBoundingClientRect();return d.scrollHeight<=d.clientHeight+1&&d.scrollWidth<=d.clientWidth+1&&body.scrollHeight>body.clientHeight&&${submit}.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))})()`,
      ),
    );
    await key("Escape");
    await focused(action("Bộ lọc đã lưu"));
    assert.deepEqual(await written(), []);
    await send("Emulation.clearDeviceMetricsOverride", {});
  }
  checks.step("RETAIL_L01_L03");
  {
    const search = "Tìm trong bộ lọc đã tải";
    const text = dialog + ".innerText";
    const status = dialog + ".querySelector('[role=status]')";
    const pages = () =>
      evaluate(
        "window.__preferences.calls.filter(c=>!c.id).map(c=>Number(c.query.page))",
      );
    const rows = Array.from({ length: 22 }, (_, i) =>
      row(i + 1, "Page" + (i + 1)),
    );
    await start(rows);
    const n = await count();
    await list("Page1");
    await type(search, "Page");
    await click("Tải thêm bộ lọc");
    await until("!!" + action("Áp dụng Page20"));
    await faults(503, "hold");
    await click("Tải thêm bộ lọc");
    await until("!!" + dialog + ".querySelector('[role=alert]')");
    await evaluate(
      "(()=>{const retry=[..." +
        dialog +
        ".querySelectorAll('button')].find(b=>b.textContent.trim()==='Thử lại');retry.scrollIntoView({block:'nearest'});return true})()",
    );
    await paint();
    await evaluate(
      "(()=>{const retry=[..." +
        dialog +
        ".querySelectorAll('button')].find(b=>b.textContent.trim()==='Thử lại');retry.click();retry.click();return true})()",
    );
    await pending();
    assert.deepEqual(await pages(), [1, 2, 3, 3]);
    assert.ok(
      await evaluate(
        "!!" +
          action("Áp dụng Page20") +
          "&&" +
          text +
          ".includes('Đang tải thêm')&&" +
          dialog +
          ".querySelector('[aria-busy=true]').scrollTop>0",
      ),
    );
    await release();
    await until("!!" + action("Áp dụng Page22"));
    assert.deepEqual(
      await evaluate(
        "[..." +
          dialog +
          ".querySelectorAll('button[aria-label^=\"Áp dụng \"]')].map(e=>e.ariaLabel)",
      ),
      rows.map((r) => "Áp dụng " + r.name),
    );
    assert.equal(
      await evaluate(dialog + ".querySelector('input').value"),
      "Page",
    );
    await type(search, "no match");
    assert.match(
      await evaluate(text),
      /Không tìm thấy.*trong các bộ lọc đã tải/,
    );
    assert.equal(await count(), n);
    assert.deepEqual(await written(), []);
    await key("Escape");
    await start([]);
    await faults("hold");
    await click("Bộ lọc đã lưu");
    await pending();
    assert.ok(await evaluate(status + ".textContent.includes('Đang tải')"));
    assert.doesNotMatch(await evaluate(text), /Tìm trong các bộ lọc đã tải/);
    assert.doesNotMatch(await evaluate(text), /Chưa có|Không tìm thấy/);
    await release();
    await until(text + ".includes('Chưa có bộ lọc đã lưu')");
    assert.match(
      await evaluate(text),
      /Chọn Lưu bộ lọc hiện tại để dùng lại lần sau/,
    );
    await key("Escape");
    await start();
    await faults(503, "hold");
    await click("Bộ lọc đã lưu");
    await until("!!" + dialog + ".querySelector('[role=alert]')");
    assert.match(await evaluate(text), /Thử lại để lấy các bộ lọc đã lưu/);
    await type(search, "Alpha");
    await click("Thử lại");
    await pending();
    await release();
    await until("!!" + action("Áp dụng Alpha"));
    assert.deepEqual(await pages(), [1, 1]);
    await focused(dialog + ".querySelector('input[type=search]')");
    for (const [fault, msg] of [
      [404, "không còn khả dụng"],
      ["timeout", "Không thể hoàn tất"],
    ]) {
      await faults(fault);
      await click("Áp dụng Alpha");
      await until(text + ".includes(" + JSON.stringify(msg) + ")");
      await focused(dialog + ".querySelector('input[type=search]')");
      assert.equal(
        await evaluate(dialog + ".querySelector('input').value"),
        "Alpha",
      );
      assert.ok(await evaluate("!!" + action("Áp dụng Alpha") + "&&!" + modal));
    }
    await faults("hold");
    await click("Áp dụng Alpha");
    await pending();
    await key("Escape");
    await list("Beta");
    await release();
    await paint();
    assert.doesNotMatch(
      await evaluate(text),
      /không còn khả dụng|Không thể hoàn tất/,
    );
    await key("Escape");
    assert.deepEqual(await written(), []);
  }
  checks.step("RETAIL_L04_L07");
  {
    await lookup();
    const n = await count();
    await openCustomer();
    await showCode("DEMO005");
    await tick(1);
    await evaluate("window.__lookup.faults.push('hold','hold-fail','fail')");
    for (const [q, i] of [
      ["DEMO006", 1],
      ["DEMO011", 2],
    ]) {
      await type("Tìm khách hàng", q);
      await until("window.__lookup.pending.length===" + i);
    }
    await type("Tìm khách hàng", "DEMO006");
    await until("!!" + alert);
    assert.equal(await evaluate(boxes + ".length"), 1);
    await click("Thử lại");
    await showCode("DEMO006");
    await evaluate(
      "window.__lookup.pending.pop()();window.__lookup.pending.pop()();true",
    );
    await paint();
    await showCode("DEMO006");
    assert.ok(await evaluate("!" + alert));
    await click("Đã chọn (1)");
    await showCode("DEMO001");
    await key("Escape");
    assert.equal(await count(), n);
    await start([], "fixtureMode=empty&search=FIXTURE");
    assert.match(await evaluate(bar), /0 kiện phù hợp/);
    await start();
    const base = await count();
    await evaluate(
      "document.querySelector('tbody [data-column=selection] input').click()",
    );
    await until(
      "!document.querySelector('[data-retail-bulk-action=share]').disabled",
    );
    await evaluate("window.__retailFixture.hold()");
    await click("Làm mới dữ liệu");
    await until(bar + ".includes('Đang cập nhật')");
    await evaluate(
      "window.__retailFixture.fail('timeout');window.__retailFixture.release()",
    );
    for (const [msg, next] of [
      ["Không thể tải dữ liệu kiện hàng", 503],
      ["Dịch vụ tìm kiếm đang tạm gián đoạn", false],
    ]) {
      await until(
        "document.body.innerText.includes(" + JSON.stringify(msg) + ")",
      );
      assert.match(await evaluate(bar), /Lỗi tải kết quả tìm kiếm/);
      assert.doesNotMatch(await evaluate(bar), /kiện phù hợp/);
      assert.ok(
        await evaluate(
          "document.querySelector('[data-retail-bulk-action=share]').disabled",
        ),
      );
      assert.equal(await evaluate(quick + ".value"), "FIXTURE");
      await evaluate("window.__retailFixture.fail(" + next + ")");
      await click("Thử lại");
    }
    await until(ready);
    assert.equal(await count(), base + 3);
    assert.match(await evaluate(bar), /30 kiện phù hợp/);
    await faults(503);
    await click("Bộ lọc đã lưu");
    await until("!!" + dialog + ".querySelector('[role=alert]')");
    await key("Escape");
    await change();
    assert.deepEqual(await written(), []);
    // C01–C05 below assert mutation status mapping, lost responses,
    // explicit List/Detail reconciliation and exact write counts.
  }
  checks.step("RETAIL_M07");
  await lookup();
  await openCustomer();
  await tick(1);
  await evaluate(
    editor + ".querySelector('button[aria-label=\"Trang sau\"]').click()",
  );
  await showCode("DEMO006");
  await tick(1);
  await type("Tìm khách hàng", "DEMO011");
  await showCode("DEMO011");
  await tick(1);
  await oneSearch("Thêm điều kiện");
  assert.deepEqual((await lastSearch()).filters, [
    { field: "customerId", operator: "in", value: [cid(1), cid(6), cid(11)] },
  ]);
  const afterApply = await count();
  await evaluate("window.__lookup.faults.push('hold')");
  await openChip();
  await until("window.__lookup.pending.length===1");
  await click("Đã chọn (3)");
  for (const code of ["DEMO001", "DEMO006", "DEMO011"])
    assert.ok(
      await evaluate(formText + ".includes('" + code + "')"),
      "retained " + code,
    );
  await evaluate("window.__lookup.pending.shift()()");
  await key("Escape");
  assert.equal(await count(), afterApply);
  assert.deepEqual(await written(), []);
  assert.ok(
    await evaluate(
      "window.__lookup.calls.every(c=>c.path==='/api/customers'&&c.method==='GET'&&!c.status)",
    ),
  );
  const savedPeople = (ids) =>
    row(7, "People", {
      filters: [{ field: "customerId", operator: "in", value: ids }],
    });
  const selectedView = (n) => click("Đã chọn (" + n + ")");
  const holdLookup = async (fault) => {
    await evaluate(
      "window.__lookup.faults.push(" + JSON.stringify(fault) + ")",
    );
  };
  const releaseLookup = () => evaluate("window.__lookup.pending.shift()()");
  const pendingLookup = () => until("window.__lookup.pending.length===1");
  await lookup([savedPeople([cid(11)])]);
  await apply("People");
  const beforeLabels = await count();
  await openChip();
  await showCode("DEMO001");
  await selectedView(1);
  assert.ok(
    await evaluate(
      formText +
        ".includes('Khách hàng chưa có thông tin')&&" +
        formText +
        ".includes('" +
        cid(11) +
        "')",
    ),
  );
  const allCustomers = () =>
    evaluate(editor + ".querySelector('button[aria-pressed]').click()");
  await allCustomers();
  await type("Tìm khách hàng", "DEMO011");
  await showCode("DEMO011");
  await selectedView(1);
  await showCode("DEMO011");
  await key("Escape");
  await active("People");
  assert.equal(await count(), beforeLabels);
  await openChip();
  await showCode("DEMO001");
  await selectedView(1);
  assert.ok(
    await evaluate(formText + ".includes('Khách hàng chưa có thông tin')"),
  );
  await click("Bỏ khách hàng " + cid(11));
  await evaluate(editor + ".requestSubmit()");
  assert.ok(await evaluate(submitDraft + ".disabled"));
  await key("Escape");
  await active("People");
  assert.equal(await count(), beforeLabels);
  await openChip();
  await showCode("DEMO001");
  await holdLookup("hold");
  await type("Tìm khách hàng", "DEMO011");
  await pendingLookup();
  await type("Tìm khách hàng", "DEMO006");
  await showCode("DEMO006");
  await evaluate("window.__lookup.rows[10].name='New label'");
  await type("Tìm khách hàng", "DEMO011");
  await showCode("New label");
  await releaseLookup();
  await delay(50);
  await selectedView(1);
  await showCode("New label");
  await key("Escape");
  await active("People");
  assert.equal(await count(), beforeLabels);
  assert.deepEqual(await written(), []);
  await openChip();
  await showCode("DEMO001");
  await holdLookup("hold-fail");
  await type("Tìm khách hàng", "DEMO011");
  await pendingLookup();
  await bump();
  await until("!" + editor);
  await releaseLookup();
  await bump();
  await until(ready);
  assert.ok(
    await evaluate(
      "!document.body.textContent.includes('New label')&&!document.querySelector('[role=alert]')",
    ),
  );
  assert.deepEqual(await written(), []);
  checks.step("RETAIL_M08");
  const pageNext = () =>
    evaluate(
      editor + ".querySelector('button[aria-label=\"Trang sau\"]').click()",
    );
  const selectedTotal = (n) =>
    until(formText + ".includes('" + n + " khách hàng · Tối đa 100')");
  const mixedState = () =>
    evaluate("[" + boxes + "[0].checked," + boxes + "[0].indeterminate]");
  const lookupCalls = "window.__lookup.calls";
  await lookup([savedPeople([cid(1).toUpperCase(), cid(6)])]);
  await apply("People");
  const capStart = await count();
  await openChip();
  await showCode("DEMO002");
  assert.deepEqual(await mixedState(), [false, true]);
  assert.ok(
    await evaluate(
      formText +
        ".includes('Ngừng hoạt động')&&" +
        formText +
        ".includes('00000002')",
    ),
  );
  await tick(0);
  await selectedTotal(6);
  assert.deepEqual(await mixedState(), [true, false]);
  await tick(0);
  await selectedTotal(1);
  assert.deepEqual(await mixedState(), [false, false]);
  await tick(0);
  await click("+4 khách hàng");
  await pageNext();
  await click("Bỏ khách hàng Demo5 (DEMO005)");
  await selectedTotal(5);
  await showCode(cid(6));
  await showCode("DEMO004");
  await click("Bỏ chọn tất cả");
  await selectedTotal(0);
  await showCode("Chưa chọn khách hàng nào.");
  await allCustomers();
  await showCode("DEMO005");
  await tick(1);
  await tick(2);
  await tick(3);
  await click("+1 khách hàng");
  assert.ok(await evaluate("!" + formText + ".includes('00000002')"));
  await click("Bỏ khách hàng Mẫu (DEMO002)");
  await selectedTotal(2);
  await showCode("DEMO001");
  assert.doesNotMatch(await evaluate(formText), /DEMO002/);
  await allCustomers();
  await showCode("DEMO005");
  assert.deepEqual(
    await evaluate("[" + boxes + "[1].checked," + boxes + "[2].checked]"),
    [true, false],
  );
  await tick(2);
  await pageNext();
  await showCode("DEMO010");
  for (const q of [" Mẫu ", " DEMO002 ", " 0000 0002 "]) {
    const old = await evaluate(lookupCalls + ".length");
    await holdLookup("hold");
    await type("Tìm khách hàng", q);
    await pendingLookup();
    assert.equal(await evaluate(boxes + ".length"), 1);
    await releaseLookup();
    await until(
      lookupCalls + ".length>" + old + "&&" + boxes + "[1]?.disabled===false",
    );
    const req = await evaluate(lookupCalls + ".at(-1)");
    assert.deepEqual(req, {
      path: "/api/customers",
      method: "GET",
      page: "1",
      pageSize: "5",
      q: q.trim(),
    });
    await selectedTotal(3);
  }
  await type("Tìm khách hàng", "none");
  await showCode("Không tìm thấy khách hàng.");
  await holdLookup("fail");
  await type("Tìm khách hàng", "DEMO010");
  await showCode("Thử lại");
  await click("Thử lại");
  await showCode("DEMO010");
  await selectedTotal(3);
  await key("Escape");
  await active("People");
  assert.equal(await count(), capStart);
  assert.deepEqual(await written(), []);
  await lookup([savedPeople(people.slice(2, 101).map((c) => c.id))]);
  await apply("People");
  const at99 = await count();
  await openChip();
  await showCode("DEMO002");
  for (let attempt = 0; attempt < 2; attempt++) {
    await tick(0);
    await selectedTotal(99);
    await showCode("Chỉ có thể chọn tối đa 100");
    assert.deepEqual(await mixedState(), [false, true]);
  }
  await tick(1);
  await selectedTotal(100);
  assert.ok(await evaluate("!!" + action("+98 khách hàng")));
  assert.ok(await evaluate("!" + alert));
  await tick(2);
  await selectedTotal(100);
  await showCode("Chỉ có thể chọn tối đa 100");
  await tick(1);
  await tick(2);
  await selectedTotal(100);
  assert.ok(await evaluate("!" + alert));
  await key("Escape");
  assert.equal(await count(), at99);
  assert.deepEqual(await written(), []);
  checks.step("RETAIL_M09_E05");
  const four = [
    { field: "trackingCode", operator: "in", value: ["A", "B"] },
    { field: "trackingCode", operator: "notIn", value: ["C", "D"] },
    { field: "weightKg", operator: "gt", value: "20" },
    { field: "weightKg", operator: "lt", value: "5" },
  ];
  await start([row(10, "Four", { filters: four })]);
  await apply("Four");
  await joins(2);
  const collapsed = await count();
  assert.match(await evaluate(bar), /Trừ 2 mã/);
  assert.match(await evaluate(warning + ".textContent"), /3, 4/);
  await click("+1 điều kiện");
  await joins(3);
  assert.equal(await count(), collapsed);
  await evaluate(chipButton(3) + ".focus()");
  await key("Enter");
  await until("!!" + editor);
  await type("Giá trị", "25");
  await oneSearch("Lưu thay đổi");
  assert.ok(await evaluate("!" + warning));
  assert.ok(await evaluate("document.activeElement===" + chipButton(3)));
  assert.deepEqual((await lastSearch()).filters, [
    ...four.slice(0, 3),
    { ...four[3], value: "25" },
  ]);
  await oneSearch(
    await evaluate(chipButton(1, "Xóa") + ".getAttribute('aria-label')"),
  );
  assert.ok(await evaluate("document.activeElement===" + chipButton(1, "Xóa")));
  assert.deepEqual((await lastSearch()).filters, [
    four[0],
    four[2],
    { ...four[3], value: "25" },
  ]);
  await active("Four", true);
  assert.deepEqual(await written(), []);
  const equalSets = [four[0], { ...four[0], value: ["B", "C"] }];
  await start([row(11, "Twin", { filters: equalSets })]);
  await apply("Twin");
  const twinCount = await count();
  const buttons = await evaluate(
    "[0,1].map(i=>document.querySelectorAll('[aria-label=\"Bộ lọc đang áp dụng\"] button[aria-label^=\"Sửa \"]')[i].getAttribute('aria-label'))",
  );
  assert.notEqual(buttons[0], buttons[1]);
  await evaluate(chipButton(1) + ".focus()");
  await key("Enter");
  await until("!!" + editor);
  assert.equal(
    await evaluate(editor + ".querySelector('textarea').value"),
    "B\nC",
  );
  await key("Escape");
  await active("Twin");
  assert.equal(await count(), twinCount);
  assert.deepEqual(await written(), []);
  checks.step("RETAIL_M10");
  const textarea = editor + ".querySelector('textarea')";
  async function paste(text) {
    await evaluate(textarea + ".focus();" + textarea + ".select();true");
    await send("Input.insertText", { text });
    assert.equal(
      await evaluate(textarea + ".value"),
      text.replaceAll("\r\n", "\n"),
    );
  }
  await start();
  const batchStart = await count();
  await click("Bộ lọc");
  await selectOperator("in");
  const codesText = " A1, a1\r\nB2\tC 3,,";
  await paste(codesText);
  assert.match(
    await evaluate(formText),
    /Đã nhập 4 · 3\/100 mã khác nhau · Đã loại 1 mã trùng/,
  );
  assert.ok(await evaluate(formText + ".includes('Tab')"));
  await selectOperator("notIn");
  assert.equal(
    await evaluate(textarea + ".value"),
    codesText.replaceAll("\r\n", "\n"),
  );
  await paste("first,,\t" + "X".repeat(201));
  assert.match(await evaluate(alert + ".textContent"), /Mã thứ 2/);
  await paste(Array(301).fill("X").join(","));
  assert.ok(await evaluate(submitDraft + ".disabled"));
  await paste(codesText);
  assert.equal(await count(), batchStart);
  await oneSearch("Thêm điều kiện");
  assert.deepEqual((await lastSearch()).filters, [
    { field: "trackingCode", operator: "notIn", value: ["A1", "B2", "C 3"] },
  ]);
  await openChip();
  await selectOperator("eq");
  assert.equal(await evaluate(control("Mã vận đơn") + ".value"), "");
  await key("Escape");
  const literal = {
    field: "trackingCode",
    operator: "in",
    value: ["A,B", "X"],
  };
  await start([row(12, "Literal", { filters: [literal] })]);
  await apply("Literal");
  const literalCount = await count();
  await openChip();
  await selectOperator("notIn");
  assert.deepEqual(
    JSON.parse(await evaluate(textarea + ".value")),
    literal.value,
  );
  await click("Thay danh sách mã vận đơn");
  await paste("other");
  await click("Hủy");
  await active("Literal");
  assert.equal(await count(), literalCount);
  await openChip();
  await selectOperator("notIn");
  await oneSearch("Lưu thay đổi");
  assert.deepEqual((await lastSearch()).filters, [
    { ...literal, operator: "notIn" },
  ]);
  await openChip();
  await click("Thay danh sách mã vận đơn");
  await paste("A;B,New");
  await oneSearch("Lưu thay đổi");
  assert.deepEqual((await lastSearch()).filters[0].value, ["A;B", "New"]);
  assert.deepEqual(await written(), []);
  checks.step("RETAIL_M11");
  await start([]);
  const dateStart = await count();
  await evaluate(
    "window.__clock='2026-12-31T16:59:59Z';window.Date=class extends Date{constructor(...args){if(args.length)super(...args);else super(window.__clock)}};true",
  );
  await click("Bộ lọc");
  await field("Ngày đồng bộ gần nhất");
  const pressed = editor + ".querySelector('[aria-pressed=true]')";
  assert.match(await evaluate(pressed + ".textContent"), /7 ngày qua/);
  await click("Hôm nay");
  assert.match(await evaluate(formText), /31\/12\/2026/);
  await selectOperator("between");
  await type("Từ ngày", "29/02/2024");
  await type("Đến hết ngày", "01/03/2024");
  assert.equal(
    await evaluate(control("Lịch cho từ ngày") + ".value"),
    "2024-02-29",
  );
  for (const label of ["Đến hết ngày", "Từ ngày"]) {
    await click("Xóa " + label.toLocaleLowerCase("vi"));
    assert.ok(
      await evaluate(
        "document.activeElement===" +
          control(label) +
          "&&" +
          control(label) +
          ".value===''&&!" +
          alert,
      ),
    );
    assert.equal(
      await evaluate(
        control(label === "Từ ngày" ? "Đến hết ngày" : "Từ ngày") + ".value",
      ),
      "29/02/2024",
    );
    const calendar = control("Lịch cho " + label.toLocaleLowerCase("vi"));
    await evaluate(
      "(()=>{const e=" +
        calendar +
        ";e.focus();Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'2024-02-29');e.dispatchEvent(new Event('change',{bubbles:true}));return true})()",
    );
    assert.equal(await evaluate(control(label) + ".value"), "29/02/2024");
  }
  assert.ok(await evaluate("!" + submitDraft + ".disabled"));
  await type("Đến hết ngày", "28/02/2024");
  await key("Enter");
  await targeted("Đến hết ngày");
  await selectOperator("eq");
  await type("Ngày", "31/04/2026");
  await key("Enter");
  assert.equal(await count(), dateStart);
  assert.ok(await evaluate(submitDraft + ".disabled"));
  await evaluate("document.querySelector('[data-editor-operator]').focus()");
  await targeted("Ngày");
  await click("Xóa ngày");
  assert.ok(await evaluate("document.activeElement===" + control("Ngày")));
  await selectOperator("preset");
  assert.match(await evaluate(pressed + ".textContent"), /7 ngày qua/);
  await click("Hôm nay");
  assert.equal(await count(), dateStart);
  await oneSearch("Thêm điều kiện");
  const dynamic = { field: "lastSyncedAt", operator: "preset", value: "today" };
  assert.deepEqual((await lastSearch()).filters, [dynamic]);
  await click("Lưu bộ lọc");
  await setName("Clock");
  await save();
  await active("Clock");
  assert.deepEqual((await written())[0].body.configuration.filters, [dynamic]);
  await evaluate("window.__clock='2026-12-31T17:00:00Z'");
  await openChip();
  assert.match(await evaluate(pressed + ".textContent"), /Hôm nay/);
  assert.match(await evaluate(formText), /01\/01\/2027/);
  await selectOperator("between");
  await selectOperator("isPresent");
  await click("Hủy");
  await active("Clock");
  assert.equal(await count(), dateStart + 1);
  assert.equal((await written()).length, 1);
  checks.step("RETAIL_M12_E06");
  await start();
  const moneyStart = await count();
  await click("Bộ lọc");
  await field("Đơn giá vận chuyển");
  const firstAmount = control("Giá trị từ"),
    endAmount = control("Giá trị đến");
  await rangeLabels();
  await type("Giá trị từ", "9.99");
  await type("Giá trị đến", "10.00");
  await type("Tiền tệ ISO", "VN");
  await key("Tab");
  await targeted("Tiền tệ ISO");
  await rangeLabels();
  assert.ok(await evaluate("!" + formText + ".includes('/kg')"));
  assert.match(await evaluate(formText), /dấu chấm.*2 chữ số/);
  await type("Tiền tệ ISO", "V1D");
  assert.ok(await evaluate(submitDraft + ".disabled"));
  const currencyInput = control("Tiền tệ ISO");
  assert.ok(await evaluate("!" + currencyInput + ".list"));
  await click("Chọn tiền tệ CNY");
  assert.equal(await evaluate(currencyInput + ".value"), "CNY");
  assert.equal(await count(), moneyStart);
  await evaluate(currencyInput + ".select()");
  await send("Input.insertText", { text: "usd" });
  assert.equal(await evaluate(currencyInput + ".value"), "USD");
  for (const currency of ["USD", "EUR"]) {
    if (currency === "EUR") await type("Tiền tệ ISO", currency);
    assert.deepEqual(
      await evaluate(
        "[" +
          firstAmount +
          "," +
          endAmount +
          "].map(e=>[e.value,e.parentElement.textContent,e.inputMode,e.type])",
      ),
      [
        ["9.99", currency + "/kg", "decimal", "text"],
        ["10.00", currency + "/kg", "decimal", "text"],
      ],
    );
  }
  await key("Tab");
  assert.ok(await evaluate("document.activeElement===" + firstAmount));
  await key("Tab", true);
  assert.ok(await evaluate("document.activeElement===" + currencyInput));
  assert.equal(await count(), moneyStart);
  await evaluate(endAmount + ".focus()");
  await key("Enter");
  await until("!" + editor + "&&" + ready);
  assert.equal(await count(), moneyStart + 1);
  assert.deepEqual((await lastSearch()).filters[0].value, {
    min: "9.99",
    max: "10.00",
    currency: "EUR",
    unit: "kg",
  });
  await openChip();
  await selectOperator("isPresent");
  assert.ok(
    await evaluate(
      "!" + currencyInput + "&&!" + firstAmount + "&&!" + endAmount,
    ),
  );
  await oneSearch("Lưu thay đổi");
  assert.deepEqual((await lastSearch()).filters, [
    { field: "freightUnitPrice", operator: "isPresent" },
  ]);
  await click("Bộ lọc");
  await field("Cân nặng");
  assert.match(await evaluate(formText), /dấu chấm.*3 chữ số/);
  for (const value of ["-1", "1e3", "1,25", "1."]) {
    await type("Giá trị", value);
    await key("Tab");
    await targeted("Giá trị");
    assert.equal(await evaluate(control("Giá trị") + ".value"), value);
  }
  await key("Escape");
  assert.equal(await count(), moneyStart + 2);
  assert.deepEqual(await written(), []);
  checks.step("RETAIL_E03");
  const composite = [
    { field: "customerId", operator: "in", value: [cid(103)] },
    { field: "trackingCode", operator: "in", value: ["A,B", "X"] },
    { field: "lastSyncedAt", operator: "preset", value: "lastMonth" },
    {
      field: "freightUnitPrice",
      operator: "eq",
      value: { amount: "9999999999999999.99", currency: "EUR", unit: "kg" },
    },
  ];
  await send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await lookup([row(15, "Composite", { filters: composite })]);
  await apply("Composite");
  const baseRead = await count(),
    baseHref = await evaluate("location.href");
  await click("+1 điều kiện");
  assert.ok(
    await evaluate("document.documentElement.scrollWidth <= innerWidth"),
  );
  assert.ok(
    await evaluate(
      chipButton(3) +
        ".previousElementSibling.scrollWidth <= " +
        chipButton(3) +
        ".previousElementSibling.clientWidth",
    ),
  );
  await send("Emulation.clearDeviceMetricsOverride");
  for (let i = 0; i < 4; i++) {
    await openChip(i);
    if (i === 0)
      assert.match(await evaluate(formText), /Khách hàng chưa có thông tin/);
    if (i === 1)
      assert.ok(await evaluate(editor + ".querySelector('textarea').readOnly"));
    if (i === 2)
      assert.match(
        await evaluate(
          editor + ".querySelector('[aria-pressed=true]').textContent",
        ),
        /Tháng trước/,
      );
    if (i === 3)
      assert.equal(
        await evaluate(control("Giá trị") + ".value"),
        "9999999999999999.99",
      );
    await click("Hủy");
    await active("Composite");
  }
  assert.equal(await count(), baseRead);
  assert.equal(await evaluate("location.href"), baseHref);
  assert.deepEqual(await written(), []);
  assert.deepEqual((await lastSearch()).filters, composite);
  await openChip(3);
  await type("Giá trị", "9999999999999999.98");
  await oneSearch("Lưu thay đổi");
  await active("Composite", true);
  await click("Lưu bộ lọc");
  await setName("Adjusted");
  await save();
  await active("Adjusted");
  const postID = await evaluate("window.__preferences.records.at(-1).id");
  await openChip(3);
  await type("Giá trị", "1.00");
  await oneSearch("Lưu thay đổi");
  await click("Cập nhật bộ lọc");
  await save();
  await active("Adjusted");
  await edit("Composite", "Sao chép");
  await setName("Original copy");
  await save();
  await active("Adjusted");
  const explicitWrites = await written();
  assert.deepEqual(
    explicitWrites.map((w) => w.method),
    ["POST", "PUT", "POST"],
  );
  assert.equal(explicitWrites[1].id, postID);
  assert.deepEqual(explicitWrites[2].body.configuration.filters, composite);
  assert.equal(await count(), baseRead + 2);
  checks.step("RETAIL_E05_LIMIT");
  const fullSet = Array.from({ length: 24 }, (_, i) => ({
    field: "weightKg",
    operator: "neq",
    value: String(i),
  }));
  await start([row(16, "Capacity", { filters: fullSet })]);
  await apply("Capacity");
  const fullReads = await count();
  await click("Bộ lọc");
  await type("Mã vận đơn", "extra");
  await evaluate(editor + ".requestSubmit()");
  assert.match(await evaluate(alert + ".textContent"), /24/);
  await key("Escape");
  assert.equal(await count(), fullReads);
  await active("Capacity");
  assert.deepEqual(await written(), []);
  checks.step("RETAIL_E01");
  const onePerson = { field: "customerId", operator: "in", value: [cid(1)] };
  const otherClause = {
    field: "customerId",
    operator: "notIn",
    value: [cid(1), cid(6)],
  };
  const unrelated = { field: "weightKg", operator: "gt", value: "2" };
  await lookup([row(17, "Reuse", { filters: [onePerson, unrelated] })]);
  await click("Bộ lọc");
  await field("Khách hàng");
  await tick(1);
  await oneSearch("Thêm điều kiện");
  assert.match(await evaluate(bar), /Mẫu \(DEMO001\)/);
  await openChip();
  await showCode("DEMO005");
  await tick(1);
  await tick(4);
  await evaluate(
    editor + ".querySelector('button[aria-label=\"Trang sau\"]').click()",
  );
  await showCode("DEMO010");
  await tick(1);
  await click("Hủy");
  assert.deepEqual((await lastSearch()).filters, [onePerson]);
  await click("Bộ lọc");
  await field("Khách hàng");
  await selectOperator("notIn");
  await tick(1);
  await evaluate(
    editor + ".querySelector('button[aria-label=\"Trang sau\"]').click()",
  );
  await showCode("DEMO010");
  await tick(1);
  await oneSearch("Thêm điều kiện");
  assert.deepEqual((await lastSearch()).filters, [onePerson, otherClause]);
  await oneSearch(
    await evaluate(chipButton(1, "Xóa") + ".getAttribute('aria-label')"),
  );
  assert.match(await evaluate(bar), /Mẫu \(DEMO001\)/);
  await apply("Reuse");
  const unlinkStart = await count();
  const oldBar = await evaluate(bar);
  await openChip();
  await showCode("DEMO005");
  await tick(1);
  await evaluate(editor + ".requestSubmit()");
  assert.ok(await evaluate(submitDraft + ".disabled"));
  await key("Escape");
  await active("Reuse");
  assert.equal(await evaluate(bar), oldBar);
  for (const confirm of [false, true]) {
    await click("Chưa liên kết");
    await until("!!" + modal);
    await evaluate(
      modal +
        ".querySelectorAll('footer button')[" +
        Number(confirm) +
        "].click()",
    );
    await closed();
    await until(ready);
    assert.equal(await count(), unlinkStart + Number(confirm));
    if (!confirm) assert.equal(await evaluate(bar), oldBar);
  }
  assert.deepEqual((await lastSearch()).filters, [unrelated]);
  await apply("Reuse");
  assert.match(await evaluate(bar), /Khách hàng chưa có thông tin/);
  const outsideStart = await count();
  await openChip();
  await showCode("DEMO005");
  for (const type of ["mousePressed", "mouseReleased"])
    await send("Input.dispatchMouseEvent", {
      type,
      x: 2,
      y: 2,
      button: "left",
      clickCount: 1,
    });
  await until("!" + editor);
  assert.equal(await count(), outsideStart);
  await active("Reuse");
  assert.deepEqual(await written(), []);
  checks.step("RETAIL_UI01_UI02");
  await start([a], "search=FIXTURE&pageSize=10&page=2");
  const initialCount = await count();
  await click("Bộ lọc");
  assert.ok(await evaluate(submitDraft + ".disabled&&!" + alert));
  await type("Mã vận đơn", "temporary");
  await evaluate(control("Mã vận đơn") + ".select()");
  await key("Backspace");
  assert.equal(await evaluate(control("Mã vận đơn") + ".value"), "");
  await key("Tab");
  await targeted("Mã vận đơn");
  await type("Mã vận đơn", "valid");
  assert.ok(await evaluate("!" + alert));
  await field("Đơn giá vận chuyển");
  await evaluate(control("Tiền tệ ISO") + ".select()");
  await key("Backspace");
  await key("Tab");
  await targeted("Tiền tệ ISO");
  await type("Tiền tệ ISO", "ABCD");
  assert.ok(await evaluate("!" + editor + ".innerText.includes('ABCD/kg')"));
  await type("Tiền tệ ISO", "JPY");
  await type("Giá trị đến", "20");
  await evaluate(control("Giá trị đến") + ".select()");
  await key("Backspace");
  await key("Tab");
  await targeted("Giá trị đến");
  await field("Ngày đồng bộ gần nhất");
  await selectOperator("between");
  await type("Đến hết ngày", "31/04/2026");
  await evaluate(control("Lịch cho đến hết ngày") + ".focus()");
  assert.ok(await evaluate("!" + alert));
  await evaluate("document.querySelector('[data-editor-operator]').focus()");
  await targeted("Đến hết ngày");
  await field("Cân nặng");
  assert.ok(await evaluate("!" + alert));
  await type("Giá trị", "1.0001");
  await key("Tab");
  await targeted("Giá trị");
  await selectOperator("between");
  await type("Giá trị từ", "10");
  await key("Tab");
  assert.ok(await evaluate("!" + alert + "&&" + submitDraft + ".disabled"));
  await type("Giá trị đến", "5");
  await evaluate(editor + ".requestSubmit()");
  await rangeLabels();
  await targeted("Giá trị đến");
  assert.ok(
    await evaluate(
      control("Giá trị từ") +
        ".getAttribute('aria-invalid')!=='true'&&" +
        control("Giá trị đến") +
        ".value==='5'&&" +
        submitDraft +
        ".disabled",
    ),
  );
  assert.equal(await count(), initialCount);
  assert.equal(
    await evaluate("new URLSearchParams(location.search).get('page')"),
    "2",
  );
  await snapshot("retail-filter-error");
  await type("Giá trị đến", "15");
  await oneSearch("Thêm điều kiện");
  const span = { field: "weightKg", operator: "between", value: ["10", "15"] };
  assert.deepEqual((await lastSearch()).filters, [span]);
  assert.equal((await lastSearch()).page, 1);
  checks.step("RETAIL_UI03");
  await joins(0);
  await click("Bộ lọc");
  await field("Cân nặng");
  await selectOperator("gt");
  await type("Giá trị", "20");
  assert.ok(await evaluate("!" + warning));
  await oneSearch("Thêm điều kiện");
  assert.deepEqual((await lastSearch()).filters, [
    span,
    { field: "weightKg", operator: "gt", value: "20" },
  ]);
  assert.match(await evaluate(warning + ".textContent"), /Cân nặng/);
  await snapshot("retail-filter-warning");
  await joins(1);
  assert.match(
    await evaluate(warning + ".innerText"),
    /Hai điều kiện cân nặng không thể cùng đúng/,
  );
  assert.ok(await evaluate(warning + ".querySelector('svg')!==null"));
  assert.equal(await count(), initialCount + 2);
  await oneSearch("Xóa Cân nặng · Lớn hơn 20 kg");
  assert.ok(await evaluate("!" + warning));
  await oneSearch("Đặt lại tất cả");
  assert.ok(await evaluate("!" + warning));
  checks.step("RETAIL_UI04");
  const clauses = [
    { field: "logisticsStage", operator: "in", value: ["UNKNOWN"] },
    ...Array.from({ length: 23 }, (_, i) => ({
      field: "weightKg",
      operator: "neq",
      value: String(i),
    })),
  ];
  await start([row(8, "Full", { q: "FIXTURE", filters: clauses })]);
  await apply("Full");
  const editLabel = "Sửa Cân nặng · Khác 0 kg";
  const atLimit = await count();
  await click(editLabel);
  await type("Giá trị", "1.000");
  await evaluate(editor + ".requestSubmit()");
  assert.match(await evaluate(alert + ".textContent"), /đã được áp dụng/);
  assert.ok(
    await evaluate(
      control("Giá trị") + ".getAttribute('aria-invalid')!=='true'",
    ),
  );
  await click("Hủy");
  await active("Full");
  assert.equal(await count(), atLimit);
  await click(editLabel);
  await type("Giá trị", "30");
  await oneSearch("Lưu thay đổi");
  const changed = await lastSearch();
  assert.deepEqual(
    changed.filters,
    clauses.map((c, i) => (i === 1 ? { ...c, value: "30" } : c)),
  );
  await click("Sửa Cân nặng · Khác 30 kg");
  await type("Giá trị", "31");
  await evaluate(
    "history.pushState(null,'','?status=delivered&search=FIXTURE');dispatchEvent(new PopStateEvent('popstate'));true",
  );
  await until(ready + "&&" + searches + ".length===" + (atLimit + 2));
  await evaluate(editor + ".requestSubmit()");
  assert.match(await evaluate(alert + ".textContent"), /đã thay đổi/);
  assert.equal(await count(), atLimit + 2);
  assert.deepEqual((await lastSearch()).filters, changed.filters.slice(1));
  await click("Hủy");
  checks.step("RETAIL_UI06");
  const today = { field: "lastSyncedAt", operator: "preset", value: "today" };
  await start(
    [row(9, "Dynamic", { filters: [today] })],
    "search=FIXTURE&pageSize=20",
  );
  await apply("Dynamic");
  const dynamicCount = await count();
  await click("Bộ lọc");
  await field("Ngày đồng bộ gần nhất");
  await click("Hôm qua");
  await oneSearch("Thêm điều kiện");
  assert.match(await evaluate(warning + ".textContent"), /Việt Nam/);
  assert.deepEqual(await lastSearch(), {
    filters: [today, { ...today, value: "yesterday" }],
    page: 1,
    pageSize: 20,
  });
  await click("Sửa Ngày đồng bộ gần nhất · Khoảng ngày nhanh Hôm qua");
  await selectOperator("isPresent");
  await oneSearch("Lưu thay đổi");
  assert.ok(await evaluate("!" + warning));
  assert.deepEqual((await lastSearch()).filters, [
    today,
    { field: "lastSyncedAt", operator: "isPresent" },
  ]);
  assert.deepEqual(await written(), []);
  assert.equal(await count(), dynamicCount + 2);
  assert.deepEqual(
    await evaluate("window.__preferences.calls.map(c=>c.method)"),
    ["GET", "GET"],
  );
  checks.step("RETAIL_SAVED_A01_D01");
  for (const usingA of [false, true]) {
    await start();
    if (usingA) {
      await apply("Alpha");
      await change();
      await active("Alpha", true);
    }
    const n = await count();
    await click("Lưu bộ lọc");
    await setName("Gamma");
    await save();
    await active("Gamma");
    assert.equal(await count(), n);
    const created = await evaluate("window.__preferences.records.at(-1)");
    assert.notEqual(created.id, a.id);
    await change();
    await active("Gamma", true);
    await click("Cập nhật bộ lọc");
    await save();
    const calls = await written();
    assert.deepEqual(
      calls.map((c) => c.method),
      ["POST", "PUT"],
    );
    assert.equal(calls[1].id, created.id);
    assert.equal(calls[1].body.expectedRevision, created.revision);
    assert.deepEqual(await evaluate("window.__preferences.records[0]"), a);
    assert.equal(await count(), n + 1);
    await active("Gamma");
  }
  await snapshot("retail-saved-active");
  checks.step("RETAIL_SAVED_A02_A03");
  for (const usingA of [false, true]) {
    await start([a, b], "search=FIXTURE&page=2&pageSize=10");
    if (usingA) {
      await apply("Alpha");
      await change();
    }
    const n = await count(),
      url = await evaluate("location.href");
    await edit("Beta", "Sao chép");
    await setName("Beta");
    await save();
    assert.equal(await evaluate("window.__preferences.records.length"), 3);
    assert.notEqual(
      await evaluate("window.__preferences.records.at(-1).id"),
      b.id,
    );
    assert.equal(await evaluate("location.href"), url);
    if (usingA) await active("Alpha", true);
    else assert.ok(!(await evaluate(bar)).includes("Beta"));
    assert.equal(await count(), n);
  }
  let n = await count();
  await edit("Beta", "Đổi tên");
  await setName("Other");
  await save();
  await active("Alpha", true);
  await edit("Alpha", "Đổi tên");
  await setName("Local");
  await save();
  await active("Local", true);
  await edit("Other", "Cập nhật");
  await save();
  await active("Other");
  await edit("Local", "Xóa");
  await save();
  await active("Other");
  await edit("Other", "Xóa");
  await save();
  assert.ok(!(await evaluate(bar)).includes("Other"));
  assert.equal(await count(), n);
  assert.ok((await evaluate(bar)).includes("Chưa liên kết"));

  checks.step("RETAIL_SAVED_A04");
  await start();
  await apply("Alpha");
  n = await count();
  await click("Bộ lọc");
  await type("Mã vận đơn", "pending");
  await click("Hủy");
  await click("Lưu bộ lọc");
  await setName("Discard");
  await click("Hủy");
  assert.deepEqual(await written(), []);
  await click("Lưu bộ lọc");
  await setName("😀".repeat(101));
  assert.ok(await evaluate(submit + ".disabled"));
  await setName("  " + "😀".repeat(100) + "  ");
  await faults("hold");
  await evaluate(
    `${submit}.click();${submit}.click();${modal}.querySelector('form').requestSubmit()`,
  );
  await pending();
  await key("Enter");
  await key("Enter");
  assert.equal((await written()).length, 1);
  assert.equal((await written())[0].body.name, "😀".repeat(100));
  await release();
  await closed();
  assert.equal(await count(), n);

  await start();
  await click("Lưu bộ lọc");
  await setName("Captured");
  await faults("hold");
  await evaluate(submit + ".click()");
  await pending();
  await evaluate(
    "history.pushState(null,'','?search=changed');dispatchEvent(new PopStateEvent('popstate'));true",
  );
  await until(quick + ".value==='changed' && " + ready);
  await release();
  await closed();
  await active("Captured", true);
  assert.equal((await written())[0].body.configuration.q, "FIXTURE");

  checks.step("RETAIL_SAVED_D02_D03_D04");
  await start();
  n = await count();
  await type("Tìm kiếm kiện lẻ", "FIXTURE0001");
  await list("Alpha");
  await until(searches + ".length===" + (n + 1) + "&&" + ready);
  await click("Áp dụng Alpha");
  await until(searches + ".length===" + (n + 2) + "&&" + ready);
  assert.deepEqual(await evaluate(searches + ".slice(-2).map(e=>e.query.q)"), [
    "FIXTURE0001",
    "FIXTURE",
  ]);
  const stage = {
    field: "logisticsStage",
    operator: "in",
    value: ["DELIVERED"],
  };
  const weight = { field: "weightKg", operator: "gt", value: "2" };
  const customer = { field: "customerId", operator: "in", value: [a.id] };
  const saved = row(3, "Staged", {
    q: "FIXTURE",
    quickFilter: "linked",
    filters: [stage, weight],
  });
  const scope = "customerId=" + a.id + "&shipmentQ=scoped&pageSize=20";
  await start([saved], "status=delivered&search=old&" + scope);
  const columns = () =>
    evaluate("[...document.querySelectorAll('thead th')].map(e=>e.innerText)");
  const beforeReset = await columns();
  assert.ok(beforeReset.length);
  await list("Staged");
  n = await count();
  // Input without focus leaves the pending timer alive. A real blur commits separately.
  await evaluate(
    `Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(${quick},"pending");${quick}.dispatchEvent(new Event("input",{bubbles:true}));${action("Áp dụng Staged")}.click();true`,
  );
  await until(`${bar}?.includes("Staged")&&${ready}`);
  await delay(400);
  const last = () => evaluate(searches + ".at(-1).query");
  assert.equal(await count(), n + 1);
  assert.deepEqual(await last(), {
    ...saved.configuration,
    customerId: a.id,
    page: 1,
    pageSize: 20,
  });
  assert.equal(await evaluate(quick + ".value"), "FIXTURE");
  const navigation = () =>
    evaluate("Object.fromEntries(new URLSearchParams(location.search))");
  assert.deepEqual(await navigation(), {
    status: "all",
    page: "1",
    pageSize: "20",
    search: "FIXTURE",
    customerId: a.id,
    shipmentQ: "scoped",
  });
  await apply("Staged");
  assert.equal(await count(), n + 1);
  await evaluate("document.querySelector('#retail-tab-delivered').click()");
  await until(searches + ".length===" + (n + 2) + "&&" + ready);
  assert.deepEqual((await last()).filters, [weight]);
  await active("Staged", true);
  await click("Bộ lọc");
  await type("Mã vận đơn", "FIXTURE");
  await oneSearch("Thêm điều kiện");
  assert.equal((await navigation()).status, "delivered");
  assert.equal((await last()).filters.length, 2);
  await click("Đặt lại tất cả");
  await until(searches + ".length===" + (n + 4) + "&&" + ready);
  assert.deepEqual(await last(), {
    page: 1,
    pageSize: 20,
    customerId: a.id,
    shipmentQ: "scoped",
  });
  assert.equal((await navigation()).status, "all");
  assert.ok(!(await evaluate(bar)));
  assert.deepEqual(await columns(), beforeReset);
  assert.deepEqual(await evaluate("window.__preferences.records[0]"), saved);
  const huge = {
    filters: Array.from({ length: 3 }, (_, i) => ({
      field: "trackingCode",
      operator: "in",
      value: Array.from(
        { length: 100 },
        (_, j) => i + "-" + j + "漢".repeat(110),
      ),
    })),
  };
  const missing = 102400 - Buffer.byteLength(JSON.stringify(huge));
  for (let i = 0; i < missing; i++) huge.filters[0].value[i % 100] += "a";
  assert.equal(Buffer.byteLength(JSON.stringify(huge)), 102400);
  await start([
    a,
    row(6, "Clash", { quickFilter: "unlinked", filters: [customer] }),
    row(4, "Large", huge),
    saved,
  ]);
  await apply("Alpha");
  n = await count();
  const url = await evaluate("location.href");
  for (const name of ["Clash", "Large"]) {
    await list(name);
    await click("Áp dụng " + name);
    await until("!!document.querySelector('[role=dialog] [role=alert]')");
    await active("Alpha");
    assert.equal(await count(), n);
    assert.equal(await evaluate("location.href"), url);
    await key("Escape");
  }
  await apply("Alpha");
  await evaluate(
    "document.querySelector('tbody [data-column=selection] input').click()",
  );
  await until(
    "!document.querySelector('[data-retail-bulk-action=share]').disabled",
  );
  await evaluate("window.__retailFixture.fail(true)");
  await list("Staged");
  await click("Áp dụng Staged");
  await until("!!document.querySelector('[data-read-state=error]')");
  await active("Staged");
  assert.deepEqual((await last()).filters, [stage, weight]);
  assert.ok(
    await evaluate(
      "document.querySelector('[data-retail-bulk-action=share]').disabled",
    ),
  );
  assert.equal(await count(), n + 1);
  const linked = row(5, "Linked", {
    quickFilter: "linked",
    filters: [customer, weight],
  });
  for (const editor of [false, true]) {
    await start([linked]);
    await apply("Linked");
    n = await count();
    for (const confirm of [false, true]) {
      if (editor) {
        if (!confirm) await click("Sửa trạng thái liên kết");
        await evaluate(
          `document.querySelector('input[aria-label="Chưa liên kết"]').click()`,
        );
        await click("Lưu thay đổi");
      } else await click("Chưa liên kết");
      await until("!!" + modal);
      await evaluate(
        `${modal}.querySelectorAll("footer button")[${Number(confirm)}].click()`,
      );
      await closed();
      await until(ready);
      await active("Linked", confirm);
      assert.equal(await count(), n + Number(confirm));
      assert.deepEqual(
        (await last()).filters,
        confirm ? [weight] : [customer, weight],
      );
      assert.equal((await last()).quickFilter, confirm ? "unlinked" : "linked");
    }
    assert.deepEqual(await evaluate("window.__preferences.records[0]"), linked);
  }
  // Negative Customer conditions cannot silently replace unlinked.
  n = await count();
  await click("Bộ lọc");
  await click("Mở Trường lọc");
  const option =
    "[...document.querySelectorAll('[role=option]')].find(e=>e.textContent.trim().endsWith('Khách hàng'))";
  await until("!!" + option);
  await evaluate(option + ".click()");
  const operator = "document.querySelector('[data-editor-operator]')";
  await until(
    "!!document.querySelector('[role=dialog] input[type=checkbox]:enabled')",
  );
  await evaluate(
    `${operator}.value="notIn";${operator}.dispatchEvent(new Event("change",{bubbles:true}));true`,
  );
  await evaluate(
    "document.querySelector('[role=dialog] input[type=checkbox]:enabled').click()",
  );
  await until(
    "document.body.innerText.includes('Hãy bỏ trạng thái Chưa liên kết')",
  );
  assert.ok(
    await evaluate(
      "document.querySelector('[role=dialog] button[type=submit]').disabled",
    ),
  );
  assert.equal(await count(), n);
  await evaluate(
    `${operator}.value="in";${operator}.dispatchEvent(new Event("change",{bubbles:true}));true`,
  );
  await click("Thêm điều kiện");
  await until(searches + ".length===" + (n + 1) + "&&" + ready);
  assert.equal((await last()).quickFilter, undefined);
  assert.equal((await last()).filters.at(-1).field, "customerId");

  checks.step("RETAIL_SAVED_D05");
  await start();
  await apply("Alpha");
  await faults("hold");
  await click("Bộ lọc đã lưu");
  await pending();
  await key("Escape");
  await evaluate('window.__preferences.records[1].name="Later"');
  await list("Later");
  await release();
  await delay(100);
  assert.ok(await evaluate("!!" + action("Áp dụng Later")));
  await faults("hold");
  await click("Áp dụng Later");
  await pending();
  await key("Escape");
  await apply("Alpha");
  await release();
  await delay(100);
  await active("Alpha");
  await list("Later");
  await faults("hold");
  await click("Áp dụng Later");
  await pending();
  const beforeSwitch = await count();
  // Switch after the input commit but before debounce, even on slow CDP links.
  await evaluate(
    `Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(${quick},"stale");${quick}.dispatchEvent(new Event("input",{bubbles:true}));queueMicrotask(()=>window.__retailFixture.bumpWorkspaceEpoch());true`,
  );
  await release();
  await until(ready);
  await delay(400);
  assert.equal(
    await evaluate(quick + ".value"),
    "FIXTURE",
    "quick draft must not survive epoch",
  );
  assert.ok(
    !(await evaluate(bar))?.includes("Alpha"),
    "active must not survive epoch",
  );
  assert.ok(!(await evaluate(bar))?.includes("Later"));
  // A valid criterion in the new workspace must survive browser navigation.
  await change();
  const unlinkedCount = await count();
  await type("Tìm kiếm kiện lẻ", "FIXTURE0002");
  await key("Enter");
  await until(searches + ".length===" + (unlinkedCount + 1) + "&&" + ready);
  for (const [direction, q] of [
    ["back", "FIXTURE"],
    ["forward", "FIXTURE0002"],
  ]) {
    await evaluate("history." + direction + "();true");
    await until(
      searches + ".at(-1).query.q===" + JSON.stringify(q) + "&&" + ready,
    );
    assert.equal(await evaluate(quick + ".value"), q);
  }
  const sessionReads = await evaluate(
    searches + ".slice(" + beforeSwitch + ").map(e=>e.query)",
  );
  const fresh = { q: "FIXTURE", page: 1, pageSize: 10 };
  const unlinked = { ...fresh, quickFilter: "unlinked" };
  const searched = { ...unlinked, q: "FIXTURE0002" };
  assert.deepEqual(sessionReads, [
    fresh,
    unlinked,
    searched,
    unlinked,
    searched,
  ]);
  assert.deepEqual(await written(), []);
  await apply("Alpha");
  await click("Lưu bộ lọc");
  await setName("Old draft");
  await faults("hold");
  await evaluate(submit + ".click()");
  await pending();
  await bump();
  await closed();
  await click("Lưu bộ lọc");
  await setName("Fresh");
  await release();
  await delay(100);
  assert.equal(await evaluate(input + ".value"), "Fresh");
  assert.ok(!(await evaluate(bar))?.includes("Old draft"));
  await click("Hủy");
  await evaluate(
    "document.querySelector('tbody [data-column=selection] input').click()",
  );
  const shareDisabled =
    "document.querySelector('[data-retail-bulk-action=share]').disabled";
  await until("!" + shareDisabled);
  await evaluate("window.__retailFixture.hold()");
  n = await count();
  for (const term of ["FIXTURE0001", "FIXTURE0002", "FIXTURE0001"]) {
    await type("Tìm kiếm kiện lẻ", term);
    await key("Enter");
    await until(searches + ".length>" + n++);
    assert.ok(await evaluate(shareDisabled));
  }
  await evaluate("window.__retailFixture.release()");
  await until(ready);
  assert.ok(
    await evaluate(
      "document.querySelector('tbody').innerText.includes('FIXTURE0001')",
    ),
  );
  assert.equal(await count(), n);
  checks.step("RETAIL_SAVED_C01");
  await start();
  await apply("Alpha");
  await change();
  n = await count();
  await click("Cập nhật bộ lọc");
  for (const revision of [2, 3]) {
    await concurrent(revision);
    await conflict();
    await active("Alpha", true);
    await reload();
    assert.equal(
      await evaluate(submit + ".innerText.trim()"),
      "Xác nhận cập nhật",
    );
    assert.equal(await evaluate(input + ".value"), "Server");
    assert.ok(await evaluate(modal + '.innerText.includes("FIXTURE0001")'));
    assert.equal((await written()).length, revision - 1);
  }
  await save();
  await active("Server");
  assert.deepEqual(
    (await written()).map((c) => c.body.expectedRevision),
    [1, 2, 3],
  );
  assert.equal(await count(), n);
  await change();
  await click("Cập nhật bộ lọc");
  await concurrent(5);
  await conflict();
  await reload();
  await click("Hủy");
  await active("Server", true);
  assert.equal((await written()).length, 4);
  checks.step("RETAIL_SAVED_C02");
  await start();
  await apply("Alpha");
  await change();
  await edit("Alpha", "Đổi tên");
  await setName("Draft");
  await concurrent(2);
  await conflict();
  await reload();
  assert.equal(
    await evaluate(submit + ".innerText.trim()"),
    "Xác nhận đổi tên",
  );
  assert.equal(await evaluate(input + ".value"), "Draft");
  assert.ok(await evaluate(modal + '.innerText.includes("Server")'));
  await snapshot("retail-saved-rename");
  await save();
  assert.deepEqual((await written())[1].body, {
    expectedRevision: 2,
    name: "Draft",
    configuration: { q: "FIXTURE0001" },
  });
  await active("Draft", true);
  await click("Cập nhật bộ lọc");
  await concurrent(4);
  await conflict();
  await click("Lưu thành bộ lọc mới");
  await setName("Independent");
  await save();
  await active("Independent");
  assert.equal(await evaluate("window.__preferences.records[0].revision"), 4);
  assert.equal((await written()).at(-1).method, "POST");

  checks.step("RETAIL_SAVED_C03");
  for (const decision of ["cancel", "confirm", "missing"]) {
    await start();
    await apply("Alpha");
    await edit("Alpha", "Xóa");
    await concurrent(2);
    await conflict();
    assert.ok(
      !(await evaluate(modal + '.innerText.includes("Lưu thành bộ lọc mới")')),
    );
    if (decision === "missing") {
      await faults(404);
      await click("Tải bản mới nhất");
      await error("không còn khả dụng");
      await click("Làm mới danh sách");
      await closed();
      await until("!!" + action("Áp dụng Server"));
    } else {
      await reload();
      assert.equal(
        await evaluate(submit + ".innerText.trim()"),
        "Xác nhận xóa",
      );
      assert.equal((await written()).length, 1);
      if (decision === "cancel") await click("Hủy");
      else await save();
    }
    const calls = await written();
    assert.ok(calls.every((c) => c.method === "DELETE" && c.id === a.id));
    assert.deepEqual(
      calls.map((c) => c.query.expectedRevision),
      decision === "confirm" ? ["1", "2"] : ["1"],
    );
    if (decision !== "confirm") await active("Alpha");
  }
  await start();
  await apply("Alpha");
  await edit("Alpha", "Xóa");
  await faults(404);
  await evaluate(submit + ".click()");
  await error("không còn khả dụng");
  await click("Làm mới danh sách");
  await closed();
  await active("Alpha");
  assert.equal((await written()).length, 1);
  checks.step("RETAIL_SAVED_C04_C05");
  await start([]);
  await click("Lưu bộ lọc");
  await setName("Draft");
  await faults(408, null, 500);
  await evaluate(submit + ".click()");
  await error("Chưa xác định kết quả");
  await click("Kiểm tra danh sách");
  await until(modal + '.innerText.includes("Chưa có bộ lọc")');
  await click("Kiểm tra danh sách");
  await error("Không thể hoàn tất");
  assert.ok(!(await evaluate(modal + '.innerText.includes("Chưa có bộ lọc")')));
  await click("Hủy");
  await start([
    a,
    ...Array.from({ length: 9 }, (_, i) => row(10 + i, "Sample")),
  ]);
  await click("Lưu bộ lọc");
  await setName("Alpha");
  await faults("lost", 500);
  await evaluate(submit + ".click()");
  await error("Chưa xác định kết quả");
  await click("Kiểm tra danh sách");
  await error("Không thể hoàn tất");
  assert.ok(!(await evaluate(modal + '.innerText.includes("Chưa có bộ lọc")')));
  await click("Kiểm tra danh sách");
  await until(modal + '.innerText.includes("Trang 1")');
  await click("Trang tiếp");
  await until(modal + '.innerText.includes("Trang 2")');
  await click("Xem chi tiết Alpha");
  await until(modal + '.innerText.includes("Phiên bản 1")');
  assert.equal(await evaluate(input + ".value"), "Alpha");
  assert.ok(await evaluate(modal + '.innerText.includes("trùng")'));
  assert.ok(!(await evaluate(bar)).includes("Alpha"));
  assert.equal((await written()).length, 1);
  await snapshot("retail-saved-uncertain");
  await click("Vẫn tạo thêm một bản");
  await closed();
  assert.equal((await written()).length, 2);
  await active("Alpha");
  for (const verb of ["Đổi tên", "Xóa"]) {
    await start();
    await apply("Alpha");
    await edit("Alpha", verb);
    await faults("lost", 503);
    await evaluate(submit + ".click()");
    await error("Chưa xác định kết quả");
    await click("Tải bản mới nhất");
    await error("Không thể hoàn tất");
    await evaluate(modal + ".querySelector('form').requestSubmit()");
    if (verb === "Xóa") {
      await click("Tải bản mới nhất");
      await error("không còn khả dụng");
    } else await reload();
    assert.equal((await written()).length, 1);
    assert.equal(
      await evaluate("window.__preferences.calls.at(-1).method"),
      "GET",
    );
    await active("Alpha");
    await click("Hủy");
  }
  for (const [status, message] of [
    [400, "không hợp lệ"],
    [401, "hết hạn"],
    [403, "không có quyền"],
    [413, "dung lượng"],
    [429, "quá nhiều"],
    [503, "Chưa xác định"],
  ]) {
    await start();
    await faults(status);
    await click("Lưu bộ lọc");
    await setName("Draft");
    await evaluate(submit + ".click()");
    await until(`${modal}?.innerText.includes("${message}")`);
    assert.equal(await evaluate(submit + ".disabled"), status === 503);
    assert.equal((await written()).length, 1);
    await click("Hủy");
  }
  await faults(500);
  await click("Bộ lọc đã lưu");
  await until("document.body.innerText.includes('Chưa tải được danh sách')");
  assert.ok(
    !(await evaluate(
      "document.body.innerText.includes('Chưa có bộ lọc đã lưu')",
    )),
  );
  await click("Thử lại");
  await until("!!" + action("Áp dụng Alpha"));
  await key("Escape");
  await change();
}
