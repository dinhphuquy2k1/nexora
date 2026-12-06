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
  ["chromium", "google-chrome", "chromium-browser"].find(
    (name) => spawnSync(name, ["--version"]).status === 0,
  );
assert.ok(executable, "Chromium is required");
await mkdir(output, { recursive: true });
await rm(evidencePath, { force: true });
execFileSync(process.execPath, build, { cwd: root, stdio: "inherit" });
const bundle = await readFile(join(bundleDir, "bundle.js"));
const html = await readFile(join(bundleDir, "index.html"));
const digest = await sha256File(join(bundleDir, "bundle.js"));
const server = createServer((request, response) => {
  const path = new URL(request.url, "http://127.0.0.1").pathname;
  if (path === "/")
    response.writeHead(200, { "content-type": "text/html" }).end(html);
  else if (path === "/bundle.js")
    response.writeHead(200, { "content-type": "text/javascript" }).end(bundle);
  else response.writeHead(404).end();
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
  async function start(name) {
    await send("Page.navigate", { url: `${origin}/?scenario=${++scenario}` });
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt += 1) {
      try {
        ready = await evaluate(
          `location.search === "?scenario=${scenario}" && !!window.assignmentFixture`,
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
    confirmed.toast.filter((text) => text.includes("Đã gắn khách hàng")).length,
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
  assert.match(failed.errorMessage, /Đã cập nhật/);
  assert.deepEqual(failed.toast, []);
  const hidden = (await run("close")).state;
  assert.equal(hidden.isOpen, false);
  assert.deepEqual(hidden.unresolvedOperation, failed.unresolvedOperation);
  assert.equal((await run("open", 1, null)).result, false);
  const resumed = (await run("resume")).state;
  assert.deepEqual(resumed.unresolvedOperation, failed.unresolvedOperation);
  assert.deepEqual((await run("retry")).result, [true, false]);
  const recovered = (await run("read-ok", 1, 1)).state;
  assert.equal(recovered.posts.length, 1);
  assert.equal(recovered.reads[1].id, recovered.shipmentId);
  assert.equal(recovered.completions.length, 1);
  assert.equal(recovered.completion.modalSessionId, resumed.modalSessionId);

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
  await run("confirm");
  const renewed = (await run("submit")).state;
  assert.equal(renewed.posts[0].shipments[0].expectedCustomerId, ids[0]);
  assert.equal(renewed.posts[1].shipments[0].expectedCustomerId, ids[1]);

  await start("unknown acknowledgement requires stable fresh read");
  await openSelect(0, 1);
  await run("confirm");
  await run("submit");
  const unknown = (await run("post-ok", 0, null, "malformed")).state;
  assert.equal(unknown.writeOutcome, "unknown");
  assert.deepEqual((await run("ack")).result, [false, false]);
  const observed = (await run("read-ok", 0, 1)).state;
  assert.equal(observed.phase, "blocked");
  assert.equal(observed.observation, "target-observed");
  assert.deepEqual(observed.toast, []);
  await run("retain");
  assert.deepEqual((await run("ack")).result, [true, false]);
  const changed = (await run("read-ok", 1, 2)).state;
  assert.equal(changed.observation, "different-observed");
  assert.equal(changed.phase, "blocked");
  assert.equal((await run("stale-ack")).result, false);
  assert.deepEqual((await run("ack")).result, [true, false]);
  const failedAck = (await run("read-fail", 2, null)).state;
  assert.equal(failedAck.canAcknowledgeReconciliation, false);
  await run("retry");
  assert.equal(
    (await run("read-ok", 3, 0)).state.observation,
    "original-observed",
  );
  await run("ack");
  const acknowledged = (await run("read-ok", 4, 0)).state;
  assert.equal(acknowledged.phase, "idle");
  assert.equal(acknowledged.writeOutcome, "unknown");
  assert.equal(acknowledged.completion.writeOutcome, "unknown");
  assert.equal(acknowledged.posts.length, 1);
  assert.deepEqual(acknowledged.toast, []);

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
    if (status === 404 || (status === 409 && code === "CUSTOMER_INACTIVE"))
      assert.equal(settled.target, null, name);
    if (status === 409 && code === "CUSTOMER_INACTIVE")
      assert.equal((await run("select", 1)).result, false);
    if (readStatus === 404) assert.equal(settled.shipmentId, undefined);
    if (status === null || status >= 500)
      assert.equal(settled.canAcknowledgeReconciliation, true);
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

  assert.deepEqual(runtimeErrors, []);
  assert.deepEqual(consoleErrors, []);
  assert.deepEqual(readGitSourceIdentity(root), source);
  assert.equal(await sha256File(join(bundleDir, "bundle.js")), digest);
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
        cases,
      },
      null,
      2,
    ),
  );
  console.log(
    `SHIPMENT_CUSTOMER_ASSIGNMENT_BROWSER_PASS (${Object.keys(cases).length} scenarios)`,
  );
} finally {
  websocket?.close();
  await terminateChildProcess(child);
  await cleanupBrowserProfile(profile);
  await new Promise((resolve) => server.close(resolve));
}
