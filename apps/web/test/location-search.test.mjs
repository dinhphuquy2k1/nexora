import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import ts from "typescript";
const { EventTarget, Event, queueMicrotask } = globalThis;

test("location search preserves repeated server params, orders native cancellation before notification and cleans pending listeners", async () => {
  let subscribe, snapshot, server;
  const window = new EventTarget();
  window.location = { search: "?q=one&q=two&phone=%2B84900000001" };
  const module = { exports: {} };
  const source = readFileSync(
    new URL("../lib/navigation/useLocationSearch.ts", import.meta.url),
    "utf8",
  );
  const code = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  vm.runInNewContext(code, {
    module,
    exports: module.exports,
    window,
    Event,
    queueMicrotask,
    require: () => ({
      useSyncExternalStore: (sub, get, initial) => {
        subscribe = sub;
        snapshot = get;
        server = initial;
        return initial();
      },
    }),
  });
  assert.equal(
    module.exports.useLocationSearch("?q=one&q=two&phone=%2B84900000001"),
    "?q=one&q=two&phone=%2B84900000001",
  );
  assert.equal(server(), window.location.search);
  assert.equal(snapshot(), window.location.search);
  const events = [];
  const cleanup = subscribe(() => events.push("notify:" + snapshot()));
  const cancel = () => events.push("cancel");
  window.addEventListener("popstate", cancel);
  window.location.search = "?page=2";
  window.dispatchEvent(new Event("popstate"));
  assert.deepEqual(events, ["cancel"]);
  await Promise.resolve();
  assert.deepEqual(events, ["cancel", "notify:?page=2"]);
  module.exports.notifyLocationSearchChanged();
  assert.equal(events.length, 3);
  window.dispatchEvent(new Event("popstate"));
  cleanup();
  await Promise.resolve();
  assert.equal(
    events.length,
    4,
    "queued pop notification does not survive unsubscribe",
  );
  module.exports.notifyLocationSearchChanged();
  assert.equal(events.length, 4);
  window.removeEventListener("popstate", cancel);
  assert.doesNotMatch(source, /history\.(pushState|replaceState)\s*=/);
});
