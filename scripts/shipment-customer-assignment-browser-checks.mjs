import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import {
  readGitSourceIdentity,
  sha256File,
} from "./customer-assignment-modal-checks.mjs";
import { waitForBrowserDevTools } from "./browser-startup-diagnostics.mjs";
import {
  cleanupBrowserProfile,
  terminateChildProcess,
} from "./browser-teardown.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const output = join(root, "artifacts/shipment-customer-assignment");
const evidencePath = join(output, "evidence.json");
const bundleDir = join(output, "fixture");
const entry = "apps/web/test/fixtures/shipment-customer-assignment-entry.tsx";
const build = ["scripts/build-retail-fixture.mjs", bundleDir, entry];
const source = readGitSourceIdentity(root);
assert.ok(
  !source.dirtyWorktree || process.argv.includes("--allow-dirty"),
  "Exact-HEAD browser evidence requires a clean checkout",
);
const executable =
  process.env.CHROME_BIN ??
  [
    "chromium",
    "google-chrome",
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
assert.ok(executable, "Chromium is required");
await mkdir(output, { recursive: true });
await rm(evidencePath, { force: true });
execFileSync(process.execPath, build, { cwd: root, stdio: "inherit" });
const bundle = await readFile(join(bundleDir, "bundle.js"));
const html = await readFile(join(bundleDir, "index.html"));
const digest = await sha256File(join(bundleDir, "bundle.js"));
const httpRequests = [];
let httpPlan = [];
let releaseHttp;
const server = createServer(async (request, response) => {
  const path = new URL(request.url, "http://127.0.0.1").pathname;
  if (path === "/")
    response.writeHead(200, { "content-type": "text/html" }).end(html);
  else if (path === "/bundle.js")
    response.writeHead(200, { "content-type": "text/javascript" }).end(bundle);
  else if (path.startsWith("/api/shipments/")) {
    const buffers = [];
    for await (const buffer of request) buffers.push(buffer);
    const body = buffers.length
      ? JSON.parse(Buffer.concat(buffers).toString())
      : null;
    httpRequests.push({ method: request.method, path, body });
    const planned = httpPlan.shift();
    if (planned?.stall) return;
    if (planned?.hold)
      await new Promise((resolve) => {
        releaseHttp = resolve;
      });
    response
      .writeHead(planned?.status ?? 500, {
        "content-type": "application/json",
        ...planned?.headers,
      })
      .end(JSON.stringify(planned?.body ?? { code: "UNEXPECTED_REQUEST" }));
  } else response.writeHead(404).end();
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const profile = await mkdtemp(join(tmpdir(), "nexora-assignment-"));
const child = spawn(
  executable,
  [
    "--headless",
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "about:blank",
  ],
  { stdio: "ignore" },
);
let websocket;

try {
  const { wsUrl } = await waitForBrowserDevTools({
    profileDir: profile,
    child,
  });
  websocket = new globalThis.WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    websocket.addEventListener("open", resolve, { once: true });
    websocket.addEventListener("error", reject, { once: true });
  });
  let nextId = 0;
  const pending = new Map();
  const runtimeErrors = [];
  const consoleErrors = [];
  websocket.addEventListener("message", (event) => {
    const msg = JSON.parse(event.data);
    if (msg.method === "Runtime.exceptionThrown")
      runtimeErrors.push(
        msg.params.exceptionDetails.exception?.description ??
          msg.params.exceptionDetails.text,
      );
    if (
      msg.method === "Runtime.consoleAPICalled" &&
      msg.params.type === "error"
    )
      consoleErrors.push(
        msg.params.args.map((value) => value.value ?? value.description),
      );
    const receive = pending.get(msg.id);
    if (receive) {
      pending.delete(msg.id);
      receive(msg);
    }
  });
  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++nextId;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(Error(`CDP timed out: ${method}`));
      }, 12000);
      pending.set(id, (message) => {
        globalThis.clearTimeout(timer);
        if (message.error) reject(Error(message.error.message));
        else resolve(message.result);
      });
      websocket.send(JSON.stringify({ id, method, params }));
    });
  }
  await send("Runtime.enable");
  await send("Page.enable");
  async function evaluate(expression) {
    const result = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (result.exceptionDetails)
      throw Error(
        result.exceptionDetails.exception?.description ??
          result.exceptionDetails.text,
      );
    return result.result.value;
  }

  const cases = {};
  let trace;
  let scenario = 0;
  let ids;
  async function start(name, http = false) {
    await send("Page.navigate", {
      url: `${origin}/?scenario=${++scenario}${http ? "&mode=http" : ""}`,
    });
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt += 1) {
      try {
        ready = await evaluate(
          `new URLSearchParams(location.search).get("scenario") === "${scenario}" && !!window.assignmentFixture`,
        );
      } catch (error) {
        if (!/context|navigation/i.test(error.message)) throw error;
      }
      if (ready) break;
      await delay(40);
    }
    assert.equal(ready, true, name);
    ids = await evaluate("window.assignmentFixture.customers");
    const initial = await evaluate("window.assignmentFixture.state");
    assert.equal(
      initial.posts.length,
      0,
      "Strict Mode mount performs no writes",
    );
    trace = cases[name] = [];
  }
  async function run(name, ...args) {
    const result = await evaluate(
      `window.assignmentFixture.run(${[name, ...args].map((value) => JSON.stringify(value)).join(",")})`,
    );
    trace.push({ step: name, ...result });
    return result;
  }
  async function openSelect(current = null, target = 1) {
    assert.equal((await run("open", 0, current)).result, true);
    assert.equal((await run("select", target)).result, true);
  }

  await start("assignment and synchronous ownership");
  assert.equal((await run("open-mutated-input", 0, null)).result, true);
  assert.equal((await run("submit")).result, false);
  await run("select", 3);
  assert.equal((await run("submit")).result, false);
  await run("select", 1);
  const double = await run("double-submit");
  assert.deepEqual(double.result, [true, false, false]);
  assert.deepEqual(double.state.posts, [
    {
      customerId: ids[1],
      shipments: [{ id: double.state.shipmentId, expectedCustomerId: null }],
      confirmReassignment: false,
    },
  ]);
  assert.equal(double.state.phase, "writing");
  assert.match(double.state.shipmentId, /000000000010$/);
  const writing = await run("post-ok", 0);
  assert.equal(writing.state.phase, "reconciling");
  assert.equal(writing.state.writeOutcome, "confirmed");
  assert.equal((await run("close")).result, false);
  assert.equal((await run("submit")).result, false);
  const beforeCommit = await run("read-and-submit-before-commit", 0, 1);
  assert.equal(beforeCommit.result, false);
  const confirmed = beforeCommit.state;
  assert.equal(confirmed.customerId, ids[1]);
  assert.equal(confirmed.completions.length, 1);
  assert.equal(confirmed.completion.action, "ASSIGNED");
  assert.equal(
    confirmed.toast.filter((text) =>
      text.includes("Cập nhật khách hàng thành công"),
    ).length,
    1,
  );

  await start("reassignment admission and retained editor callbacks");
  await openSelect(3);
  assert.equal((await run("submit")).result, false);
  assert.equal((await run("confirm")).result, true);
  await run("retain");
  assert.deepEqual((await run("change-submit", 2)).result, [true, false]);
  assert.equal((await run("stale-submit")).result, false);
  assert.equal((await run("select", 1)).state.confirmation, null);
  assert.equal((await run("submit")).result, false);
  await run("close");
  await run("open", 1, 0);
  assert.equal((await run("stale-select", 1)).result, false);
  assert.equal((await run("stale-close")).result, false);
  await run("select", 1);
  assert.equal((await run("stale-confirm")).result, false);
  await run("confirm");
  const reassignment = (await run("submit")).state;
  assert.deepEqual(reassignment.posts[0], {
    customerId: ids[1],
    shipments: [{ id: reassignment.shipmentId, expectedCustomerId: ids[0] }],
    confirmReassignment: true,
  });
  await run("post-ok", 0);
  const different = (await run("read-ok", 0, 2, "1")).state;
  assert.equal(different.writeOutcome, "confirmed");
  assert.equal(different.customerId, ids[2]);
  assert.equal(different.observation, "different-observed");
  assert.equal(different.completion.action, "REASSIGNED");

  await start("confirmed recovery is read only and survives modal close");
  await openSelect();
  await run("submit");
  await run("post-ok", 0);
  const failed = (await run("read-fail", 0, null)).state;
  assert.equal(failed.writeOutcome, "confirmed");
  assert.equal(failed.phase, "blocked");
  assert.match(failed.errorMessage, /Đã xác nhận thao tác cập nhật/);
  assert.deepEqual(failed.toast, []);
  const hidden = (await run("close")).state;
  assert.equal(hidden.isOpen, false);
  assert.deepEqual(hidden.pendingShipmentIds, [failed.shipmentId]);
  assert.equal((await run("open", 1, null)).result, true);
  await run("close");
  const resumed = (await run("open", 0, null)).state;
  assert.deepEqual(resumed.unresolvedOperation, failed.unresolvedOperation);
  assert.deepEqual((await run("retry")).result, [true, false]);
  const recovered = (await run("read-ok", 1, 1)).state;
  assert.equal(recovered.posts.length, 1);
  assert.equal(recovered.reads[1].id, recovered.shipmentId);
  assert.equal(recovered.completions.length, 1);
  assert.equal(
    recovered.completion.presentationSessionId,
    resumed.modalSessionId,
  );
  assert.equal(
    recovered.completion.originModalSessionId,
    failed.unresolvedOperation.modalSessionId,
  );

  await start("two dismissed recoveries keep independent operation ownership");
  await openSelect();
  await run("submit");
  await run("post-fail", 0, null);
  await run("read-fail", 0, null);
  const firstParked = (await run("close")).state;
  await run("open", 1, null);
  await run("select", 2);
  await run("submit");
  await run("post-fail", 1, null);
  await run("read-fail", 1, null);
  const bothParked = (await run("close")).state;
  assert.equal(bothParked.pendingShipmentIds.length, 2);
  assert.equal(
    bothParked.pendingShipmentIds[0],
    firstParked.pendingShipmentIds[0],
  );
  await run("open", 0, null);
  await run("retain");
  await run("retry");
  const firstRecovered = (await run("read-ok", 2, 1)).state;
  assert.deepEqual(firstRecovered.pendingShipmentIds, [
    bothParked.pendingShipmentIds[1],
  ]);
  await run("retain");
  await run("consume");
  await run("close");
  const secondResumed = (await run("open", 1, null)).state;
  assert.notEqual(
    secondResumed.modalSessionId,
    firstRecovered.completion.presentationSessionId,
  );
  assert.equal((await run("stale-consume")).result, false);
  assert.equal((await run("submit")).result, false);
  await run("retry");
  const secondRecovered = (await run("read-ok", 3, 2, "1")).state;
  assert.equal(
    secondRecovered.completion.shipmentId,
    bothParked.pendingShipmentIds[1],
  );
  assert.equal(secondRecovered.posts.length, 2);
  assert.equal(secondRecovered.reads.length, 4);

  await start("single and sharing share unresolved Shipment protection");
  await openSelect();
  await run("submit");
  await run("post-fail", 0, null);
  await run("read-ok", 0, null);
  const parkedSingle = (await run("close")).state;
  assert.equal((await run("reserve-sharing", 0, 1)).result, false);
  const parkedSharing = await run("reserve-sharing", 1, 1);
  assert.equal(parkedSharing.result, true);
  assert.equal(parkedSharing.state.pendingShipmentIds.length, 2);
  assert.ok(
    parkedSharing.state.pendingShipmentIds.includes(
      parkedSingle.pendingShipmentIds[0],
    ),
  );
  assert.equal((await run("open", 2, null)).result, true);
  assert.equal((await run("close")).result, true);
  assert.equal((await run("open", 1, null)).state.phase, "blocked");
  assert.equal((await run("submit")).result, false);
  assert.deepEqual((await run("retry")).result, [true, false]);
  const sharedOriginal = (await run("read-ok", 1, null, "1")).state;
  assert.equal(sharedOriginal.phase, "blocked");
  assert.equal(sharedOriginal.posts.length, 1);
  await run("close");
  assert.equal((await run("reserve-sharing", 1, 1)).result, false);
  await run("open", 1, null);
  await run("retry");
  const sharedObserved = (await run("read-ok", 2, 1, "1")).state;
  assert.equal(sharedObserved.completion.writeOutcome, "unknown");
  assert.equal(sharedObserved.completion.observation, "target-observed");
  assert.equal(sharedObserved.posts.length, 1);
  await run("consume");
  await run("close");
  await run("deny-sharing", 0, 403);
  assert.equal(
    (await run("open", 2, null)).state.accessBlock,
    "write-forbidden",
  );
  assert.equal((await run("reserve-sharing", 2, 1)).result, false);
  assert.equal((await run("switch-epoch")).state.accessBlock, null);

  await start("same customer completes through one no-op POST");
  await openSelect(1, 1);
  const noOp = (await run("submit")).state;
  assert.equal(noOp.posts[0].confirmReassignment, false);
  assert.equal(noOp.posts[0].shipments[0].expectedCustomerId, ids[1]);
  await run("post-ok", 0);
  const noOpComplete = (await run("read-ok", 0, 1)).state;
  assert.equal(noOpComplete.completion.action, "UNCHANGED");
  assert.equal(noOpComplete.toast.length, 1);

  await start("conflict adopts a fresh snapshot before a new explicit POST");
  await openSelect(0, 2);
  await run("confirm");
  await run("submit");
  await run("post-fail", 0, 409, "SHIPMENT_CUSTOMER_ASSIGNMENT_CONFLICT");
  const conflict = (await run("read-ok", 0, 1)).state;
  assert.equal(conflict.writeOutcome, "rejected");
  assert.equal(conflict.confirmation, null);
  assert.equal(conflict.customerId, ids[1]);
  assert.equal((await run("submit")).result, false);
  assert.deepEqual((await run("consume")).result, [false, true, false]);
  await run("confirm");
  const renewed = (await run("submit")).state;
  assert.equal(renewed.posts[0].shipments[0].expectedCustomerId, ids[0]);
  assert.equal(renewed.posts[1].shipments[0].expectedCustomerId, ids[1]);

  await start("unknown target observation settles with exactly one notice");
  await openSelect(0, 1);
  await run("confirm");
  await run("submit");
  const unknown = (await run("post-ok", 0, null, "malformed")).state;
  assert.equal(unknown.writeOutcome, "unknown");
  const observed = (await run("read-ok", 0, 1)).state;
  assert.equal(observed.phase, "idle");
  assert.equal(observed.observation, "target-observed");
  assert.equal(observed.completion.writeOutcome, "unknown");
  assert.equal(observed.completion.action, undefined);
  assert.equal(observed.toast.length, 1);
  assert.equal(observed.posts.length, 1);
  assert.equal(observed.reads.length, 1);
  assert.deepEqual((await run("consume")).result, [false, true, false]);

  await start(
    "original observation keeps local protection until linkage changes",
  );
  await openSelect();
  await run("submit");
  await run("post-fail", 0, null);
  const original = (await run("read-ok", 0, null)).state;
  assert.equal(original.phase, "blocked");
  assert.equal(original.observation, "original-observed");
  assert.equal(original.canRetryReconciliation, true);
  assert.equal(original.completion, null);
  assert.deepEqual(original.toast, []);
  assert.deepEqual((await run("retry")).result, [true, false]);
  const changed = (await run("read-ok", 1, 2)).state;
  assert.equal(changed.phase, "idle");
  assert.equal(changed.observation, "different-observed");
  assert.equal(changed.writeOutcome, "unknown");
  assert.equal(changed.completion.action, undefined);
  assert.equal(changed.confirmation, null);
  assert.equal(changed.posts.length, 1);
  assert.equal(changed.reads.length, 2);
  await run("consume");
  assert.equal((await run("submit")).result, false);
  await run("confirm");
  const renewedAfterObservation = (await run("submit")).state;
  assert.equal(
    renewedAfterObservation.posts[1].shipments[0].expectedCustomerId,
    ids[2],
  );

  for (const [name, status, code, readStatus] of [
    ["inactive target", 409, "CUSTOMER_INACTIVE", null],
    [
      "confirmation required",
      409,
      "CUSTOMER_REASSIGNMENT_CONFIRMATION_REQUIRED",
      null,
    ],
    ["shipment unavailable", 404, "NOT_FOUND", 404],
    ["ambiguous not found", 404, "NOT_FOUND", null],
    ["forbidden", 403, "FORBIDDEN", null],
    ["expired", 401, "UNAUTHORIZED", null],
    ["unknown server response", 503, "CUSTOMER_INACTIVE", null],
    ["unknown network response", null, null, null],
  ]) {
    await start(name);
    await openSelect(0, 1);
    await run("confirm");
    await run("submit");
    const post = (await run("post-fail", 0, status, code)).state;
    assert.equal(post.confirmation, null);
    assert.equal(post.posts.length, 1);
    assert.equal(post.reads.length, status === 401 ? 0 : 1);
    assert.equal(
      post.writeOutcome,
      status === null || status >= 500 ? "unknown" : "rejected",
    );
    if (status === 401) {
      assert.equal(post.blocked, true);
      assert.equal(post.unresolvedOperation, null);
      assert.equal(post.accessBlock, "authentication-required");
      assert.equal(
        (await run("close")).state.accessBlock,
        "authentication-required",
      );
      continue;
    }
    const settled = (
      await (readStatus
        ? run("read-fail", 0, readStatus)
        : run("read-ok", 0, 0))
    ).state;
    assert.equal(settled.posts.length, 1);
    if (status === 403 || readStatus === 404) {
      assert.equal(settled.blocked, true);
      assert.equal((await run("submit")).result, false);
    }
    if (status === 403) {
      assert.equal(settled.accessBlock, "write-forbidden");
      assert.equal(settled.unresolvedOperation, null);
      assert.equal(settled.completion.writeOutcome, "rejected");
      await run("close");
      assert.deepEqual((await run("consume")).result, [false, true, false]);
      assert.equal((await run("open", 1, null)).result, false);
    }
    if (status === 404 || (status === 409 && code === "CUSTOMER_INACTIVE"))
      assert.equal(settled.target, null, name);
    if (status === 409 && code === "CUSTOMER_INACTIVE")
      assert.equal((await run("select", 1)).result, false);
    if (readStatus === 404) assert.equal(settled.shipmentId, undefined);
    if (status === null || status >= 500)
      assert.equal(settled.canRetryReconciliation, true);
  }

  await start(
    "wrong shipment read and conflict read failure keep the write guard",
  );
  await openSelect(0, 2);
  await run("confirm");
  await run("submit");
  await run("post-fail", 0, 409, "SHIPMENT_CUSTOMER_ASSIGNMENT_CONFLICT");
  const wrong = (await run("read-ok", 0, 1, "1")).state;
  assert.equal(wrong.customerId, ids[0]);
  assert.equal(wrong.phase, "blocked");
  assert.equal(wrong.observation, null);
  await run("retry");
  const retryFailure = (await run("malformed-read", 1, 1)).state;
  assert.equal(retryFailure.phase, "blocked");
  assert.equal(retryFailure.posts.length, 1);

  await start(
    "workspace replacement and owner unmount fence non-cancellable GET and POST",
  );
  await openSelect();
  await run("submit");
  await run("post-ok", 0);
  await run("switch-epoch");
  await openSelect();
  await run("submit");
  const staleRead = (await run("read-ok", 0, 1)).state;
  assert.equal(staleRead.reads[0].aborted, true);
  assert.equal(staleRead.phase, "writing");
  assert.equal(staleRead.posts.length, 2);
  assert.equal(staleRead.completions.length, 0);
  await run("switch-epoch");
  await openSelect();
  await run("submit");
  const stale401 = (await run("post-fail", 1, 401, "UNAUTHORIZED")).state;
  assert.equal(stale401.phase, "writing");
  assert.deepEqual(stale401.toast, []);
  await run("post-ok", 2);
  await run("toggle-owner");
  const unmounted = (await run("read-ok", 1, 1)).state;
  assert.equal(unmounted.reads[1].aborted, true);
  assert.deepEqual(unmounted.toast, []);
  assert.equal(unmounted.completions.length, 0);
  await run("toggle-owner");
  assert.equal((await run("open", 1, null)).result, true);

  await start("owner unmount before POST settlement suppresses reconciliation");
  await openSelect();
  await run("submit");
  await run("toggle-owner");
  const orphaned = (await run("post-ok", 0)).state;
  assert.equal(orphaned.reads.length, 0);
  assert.deepEqual(orphaned.toast, []);
  assert.deepEqual(orphaned.completions, []);

  await start("receipt persists through close before and after commit");
  await openSelect();
  await run("submit");
  await run("post-ok", 0);
  const closedBefore = await run("close-before-commit", 0, 1);
  assert.equal(closedBefore.result, true);
  assert.ok(closedBefore.state.completion);
  assert.equal(closedBefore.state.isOpen, false);
  assert.equal((await run("open", 1, null)).result, false);
  await run("retain");
  assert.deepEqual((await run("consume")).result, [false, true, false]);
  await openSelect();
  await run("submit");
  await run("post-ok", 1);
  const settledReceipt = (await run("read-ok", 1, 1)).state.completion;
  assert.equal((await run("select", 2)).result, false);
  assert.equal((await run("submit")).result, false);
  assert.equal((await run("stale-consume")).result, false);
  assert.deepEqual((await run("close")).state.completion, settledReceipt);
  assert.equal((await run("open", 1, null)).result, false);
  await run("retain");
  const epoch = (await run("switch-epoch")).state;
  assert.equal((await run("stale-consume")).result, false);
  assert.deepEqual(epoch.epochViews[0], {
    isOpen: false,
    shipment: null,
    selectedCustomer: null,
    confirmation: null,
    completion: null,
    unresolvedOperation: null,
    observation: null,
    errorMessage: null,
    blocked: true,
    canSubmit: false,
    canClose: false,
    canRetryReconciliation: false,
    pendingShipmentIds: [],
  });

  for (const [outcome, status] of [
    ["confirmed", 401],
    ["confirmed", 403],
    ["confirmed", 404],
    ["unknown", 403],
    ["unknown", 404],
    ["rejected", 403],
  ]) {
    await start(`read access failure preserves ${outcome} ${status}`);
    await openSelect();
    await run("submit");
    if (outcome === "confirmed") await run("post-ok", 0);
    else if (outcome === "unknown") await run("post-fail", 0, null);
    else await run("post-fail", 0, 403, "FORBIDDEN");
    const failedRead = (await run("read-fail", 0, status)).state;
    assert.equal(failedRead.writeOutcome, outcome);
    assert.equal(failedRead.shipmentId, undefined);
    assert.equal(failedRead.target, null);
    assert.equal(failedRead.phase, "blocked");
    assert.ok(failedRead.unresolvedOperation);
    assert.match(
      failedRead.errorMessage,
      outcome === "confirmed"
        ? /Đã xác nhận/
        : outcome === "unknown"
          ? /Chưa xác định/
          : /đã bị từ chối/,
    );
    assert.match(
      failedRead.errorMessage,
      status === 401
        ? /xác thực lại/
        : status === 403
          ? /quyền truy cập/
          : /không khả dụng/,
    );
    assert.deepEqual(failedRead.toast, []);
    assert.deepEqual((await run("retry")).result, [status !== 401, false]);
    if (status !== 401) {
      const retry = (await run("read-ok", 1, 1)).state;
      assert.equal(retry.posts.length, 1);
      assert.equal(retry.writeOutcome, outcome);
      if (outcome === "rejected") {
        assert.equal(retry.phase, "blocked");
        assert.equal(retry.accessBlock, "write-forbidden");
        assert.equal(retry.unresolvedOperation, null);
        assert.equal(retry.completion.writeOutcome, "rejected");
        assert.match(retry.errorMessage, /Yêu cầu bị từ chối/);
      }
    }
  }

  async function waitHttp(count) {
    let state;
    for (let attempt = 0; attempt < 100; attempt += 1) {
      state = await evaluate("window.assignmentFixture.state");
      if (state.httpSettled >= count && !state.busy) return state;
      await delay(30);
    }
    assert.fail(
      `HTTP settlement timed out at ${count}: ${JSON.stringify(state)}`,
    );
  }
  const observedHttp = {};
  for (const name of [
    "success",
    "malformed POST",
    "conflict",
    "recognized 401",
    "unrecognized 401",
    "stale 401",
    "malformed GET",
  ]) {
    await start(`HTTP ${name}`, true);
    const linked = name === "conflict";
    await openSelect(linked ? 0 : null);
    if (linked) await run("confirm");
    const shipmentId = (await evaluate("window.assignmentFixture.state"))
      .shipmentId;
    const target = await evaluate("window.assignmentFixture.detail(0, 1)");
    const original = await evaluate("window.assignmentFixture.detail(0, 0)");
    const success = {
      customer: target.customer,
      requestedCount: 1,
      assignedCount: 1,
      reassignedCount: 0,
      unchangedCount: 0,
      updatedCount: 1,
      results: [{ shipmentId, action: "ASSIGNED" }],
    };
    const post = name.endsWith("401")
      ? {
          status: 401,
          body: {
            code: name === "unrecognized 401" ? "OTHER" : "UNAUTHORIZED",
          },
          hold: name === "stale 401",
        }
      : linked
        ? {
            status: 409,
            body: { code: "SHIPMENT_CUSTOMER_ASSIGNMENT_CONFLICT" },
          }
        : {
            status: 200,
            body:
              name === "malformed POST"
                ? { ...success, updatedCount: 0 }
                : success,
          };
    const startIndex = httpRequests.length;
    httpPlan = [post];
    if (post.status !== 401)
      httpPlan.push({
        status: 200,
        body:
          name === "malformed GET"
            ? { shipment: { id: shipmentId } }
            : { shipment: linked ? original : target },
      });
    releaseHttp = undefined;
    await run("submit");
    if (name === "stale 401") {
      for (let attempt = 0; attempt < 100 && !releaseHttp; attempt += 1)
        await delay(30);
      assert.ok(releaseHttp);
      await run("switch-epoch");
      await openSelect();
      releaseHttp();
    }
    const state = await waitHttp(post.status === 401 ? 1 : 2);
    if (name === "success")
      assert.equal(state.completion.writeOutcome, "confirmed");
    if (name === "malformed POST") {
      assert.equal(state.writeOutcome, "unknown");
      assert.equal(state.canRetryReconciliation, false);
      assert.equal(state.completion.writeOutcome, "unknown");
      assert.equal(state.completion.observation, "target-observed");
    }
    if (linked) {
      assert.equal(state.completion.writeOutcome, "rejected");
      assert.equal(state.customerId, original.customerId);
      assert.equal(state.confirmation, null);
    }
    if (name.endsWith("401")) {
      assert.equal(state.notifications, name === "recognized 401" ? 1 : 0);
      assert.equal(state.unresolvedOperation, null);
      assert.equal(
        state.accessBlock,
        name === "stale 401" ? null : "authentication-required",
      );
      if (name === "unrecognized 401")
        assert.match(state.errorMessage, /Cần xác thực lại/);
      if (name === "stale 401") {
        assert.equal(state.isOpen, true);
        assert.equal(state.target, ids[1]);
        assert.equal(state.writeOutcome, null);
      }
    }
    if (name === "malformed GET") {
      assert.equal(state.writeOutcome, "confirmed");
      assert.ok(state.unresolvedOperation);
      assert.match(state.errorMessage, /Đã xác nhận/);
      httpPlan.push({ status: 200, body: { shipment: target } });
      assert.deepEqual((await run("retry")).result, [true, false]);
      assert.equal((await waitHttp(3)).completion.writeOutcome, "confirmed");
    }
    const expectedPost = {
      method: "POST",
      path: "/api/shipments/customer-assignment",
      body: {
        customerId: ids[1],
        shipments: [
          { id: shipmentId, expectedCustomerId: linked ? ids[0] : null },
        ],
        confirmReassignment: linked,
      },
    };
    const get = {
      method: "GET",
      path: `/api/shipments/${shipmentId}`,
      body: null,
    };
    const requests = httpRequests.slice(startIndex);
    assert.deepEqual(
      requests,
      post.status === 401
        ? [expectedPost]
        : name === "malformed GET"
          ? [expectedPost, get, get]
          : [expectedPost, get],
      name,
    );
    assert.deepEqual(httpPlan, []);
    observedHttp[name] = { requests, state };
  }

  for (const matched of [true, false]) {
    const name = matched ? "HTTP returned Nexora 500" : "HTTP uncorrelated 500";
    await start(name, true);
    await openSelect();
    const shipmentId = (await evaluate("window.assignmentFixture.state"))
      .shipmentId;
    const original = await evaluate("window.assignmentFixture.detail(0, null)");
    const requestId = "31e3781b-eeb1-4559-8a49-d72e4a1e7d8a";
    httpPlan = [
      {
        status: 500,
        body: { code: "INTERNAL_ERROR", message: "Lỗi hệ thống", requestId },
        headers: {
          "x-request-id": matched
            ? requestId
            : "f375c325-d181-4c51-b29d-d6f2ad45a65f",
        },
      },
      { status: 200, body: { shipment: original } },
    ];
    const startIndex = httpRequests.length;
    await run("submit");
    const state = await waitHttp(2);
    assert.equal(state.writeOutcome, "unknown");
    assert.equal(state.observation, "original-observed");
    assert.deepEqual(state.toast, []);
    if (matched) {
      assert.equal(state.phase, "idle");
      assert.equal(state.completion.writeOutcome, "unknown");
      assert.equal(state.completion.action, undefined);
      assert.equal(
        state.errorMessage,
        "Không thể cập nhật khách hàng. Vui lòng thử lại.",
      );
      assert.ok(!state.errorMessage.includes(requestId));
      assert.deepEqual((await run("consume")).result, [false, true, false]);
      assert.equal(
        (await evaluate("window.assignmentFixture.state")).canSubmit,
        true,
      );
    } else {
      assert.equal(state.phase, "blocked");
      assert.equal(state.completion, null);
      assert.equal(state.canRetryReconciliation, true);
      assert.match(state.errorMessage, /Hãy tải lại dữ liệu trước khi thử lại/);
      assert.ok(!state.errorMessage.includes(requestId));
    }
    const requests = httpRequests.slice(startIndex);
    assert.deepEqual(
      requests.map(({ method, path }) => [method, path]),
      [
        ["POST", "/api/shipments/customer-assignment"],
        ["GET", `/api/shipments/${shipmentId}`],
      ],
    );
    assert.deepEqual(httpPlan, []);
    observedHttp[name] = { requests, state };
  }

  for (const outcome of ["confirmed", "unknown", "rejected"]) {
    const name = `HTTP reconciliation timeout after ${outcome} write`;
    await start(name, true);
    const rejected = outcome === "rejected";
    await openSelect(rejected ? 0 : null);
    if (rejected) await run("confirm");
    const shipmentId = (await evaluate("window.assignmentFixture.state"))
      .shipmentId;
    const target = await evaluate("window.assignmentFixture.detail(0, 1)");
    await evaluate(`(() => {
      const nativeTimeout = AbortSignal.timeout;
      window.fixtureDeadlines = [];
      window.restoreFixtureTimeout = () => { AbortSignal.timeout = nativeTimeout; };
      AbortSignal.timeout = (ms) => {
        window.fixtureDeadlines.push(ms);
        return nativeTimeout(ms === 30000 ? 700 : ms);
      };
    })()`);
    try {
      httpPlan = [
        rejected
          ? {
              status: 409,
              body: { code: "SHIPMENT_CUSTOMER_ASSIGNMENT_CONFLICT" },
            }
          : {
              status: 200,
              body: {
                customer: target.customer,
                requestedCount: 1,
                updatedCount: outcome === "unknown" ? 0 : 1,
                assignedCount: 1,
                reassignedCount: 0,
                unchangedCount: 0,
                results: [{ shipmentId, action: "ASSIGNED" }],
              },
            },
        { stall: true },
      ];
      const startIndex = httpRequests.length;
      await run("submit");
      const state = await waitHttp(2);
      assert.equal(state.writeOutcome, outcome);
      assert.equal(state.phase, "blocked");
      assert.equal(state.canRetryReconciliation, true);
      assert.equal(state.completion, null);
      assert.equal(state.notifications, 0);
      assert.match(
        state.errorMessage,
        outcome === "unknown"
          ? /Hãy tải lại dữ liệu trước khi thử lại/
          : /Chưa thể tải dữ liệu đối chiếu/,
      );
      assert.deepEqual(state.toast, []);
      const requests = httpRequests.slice(startIndex);
      assert.deepEqual(
        requests.map(({ method }) => method),
        ["POST", "GET"],
      );
      assert.deepEqual(await evaluate("window.fixtureDeadlines"), [30_000]);
      assert.deepEqual(httpPlan, []);
      observedHttp[name] = { requests, state };
    } finally {
      await evaluate("window.restoreFixtureTimeout()");
    }
  }

  assert.deepEqual(runtimeErrors, []);
  assert.deepEqual(consoleErrors, []);
  assert.equal(httpRequests.length > 0, true);
  assert.deepEqual(readGitSourceIdentity(root), source);
  assert.equal(await sha256File(join(bundleDir, "bundle.js")), digest);
  const deferredEntries = Object.entries(cases).filter(
    ([name]) => !name.startsWith("HTTP "),
  );
  let deferredPosts = 0;
  let deferredGets = 0;
  for (const [, traceSteps] of deferredEntries) {
    const finalStep = traceSteps[traceSteps.length - 1];
    if (finalStep) {
      deferredPosts += finalStep.state.posts.length;
      deferredGets += finalStep.state.reads.length;
    }
  }
  const actualHttpPosts = httpRequests.filter(
    (entry) => entry.method === "POST",
  ).length;
  const actualHttpGets = httpRequests.filter(
    (entry) => entry.method === "GET",
  ).length;
  const transportCounts = {
    deferredScenarios: deferredEntries.length,
    deferredPosts,
    deferredGets,
    httpScenarios: Object.keys(observedHttp).length,
    actualHttpPosts,
    actualHttpGets,
  };
  await writeFile(
    evidencePath,
    JSON.stringify(
      {
        ...source,
        exactHead: !source.dirtyWorktree,
        runtimeErrors,
        consoleErrors,
        bundleSha256: digest,
        build: [process.execPath, ...build],
        browser: spawnSync(executable, ["--version"], {
          encoding: "utf8",
        }).stdout.trim(),
        transportCounts,
        cases,
        httpCases: observedHttp,
        httpRequests,
      },
      null,
      2,
    ),
  );
  console.log(
    `SHIPMENT_CUSTOMER_ASSIGNMENT_BROWSER_PASS (${Object.keys(cases).length} scenarios: ${transportCounts.deferredScenarios} deferred [POST=${deferredPosts}, GET=${deferredGets}], ${transportCounts.httpScenarios} HTTP [POST=${actualHttpPosts}, GET=${actualHttpGets}])`,
  );
} finally {
  releaseHttp?.();
  websocket?.close();
  await terminateChildProcess(child);
  await cleanupBrowserProfile(profile);
  await new Promise((resolve) => server.close(resolve));
}
