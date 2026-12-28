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
    if (fault === "lost") throw new TypeError("Synthetic lost response");
    if (fault === "hold")
      await new Promise((resolve) => state.pending.push(resolve));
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
    await click("Tải phiên bản hiện tại");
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
  await type("Đến ngày", "31/04/2026");
  await evaluate(control("Lịch cho đến ngày") + ".focus()");
  assert.ok(await evaluate("!" + alert));
  await evaluate("document.querySelector('[data-editor-operator]').focus()");
  await targeted("Đến ngày");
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
  await click("Đặt lại tất cả");
  await until(searches + ".length===" + (n + 3) + "&&" + ready);
  assert.deepEqual(await last(), {
    page: 1,
    pageSize: 20,
    customerId: a.id,
    shipmentQ: "scoped",
  });
  assert.equal((await navigation()).status, "all");
  assert.ok(!(await evaluate(bar)));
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
  await evaluate(
    `Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(${quick},"stale");${quick}.dispatchEvent(new Event("input",{bubbles:true}));true`,
  );
  await bump();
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
  await evaluate("window.__retailFixture.hold()");
  n = await count();
  for (const term of ["FIXTURE0001", "FIXTURE0002", "FIXTURE0001"]) {
    await type("Tìm kiếm kiện lẻ", term);
    await key("Enter");
    await until(searches + ".length>" + n++);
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
      await click("Tải phiên bản hiện tại");
      await error("không còn khả dụng");
      await click("Làm mới danh sách");
      await closed();
      await until("!!" + action("Áp dụng Server"));
    } else {
      await reload();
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
    await click("Tải phiên bản hiện tại");
    await error("Không thể hoàn tất");
    await evaluate(modal + ".querySelector('form').requestSubmit()");
    if (verb === "Xóa") {
      await click("Tải phiên bản hiện tại");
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
  await until(
    "document.body.innerText.includes('Không tải được bộ lọc đã lưu')",
  );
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
