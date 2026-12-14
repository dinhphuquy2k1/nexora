import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import * as sdk from "@nexora/sdk";
import { createWorkspaceApiClient } from "../lib/api/workspace-client.ts";

test("SDK signal composition and factory preserve the caller and injected transport", async () => {
  const controller = new globalThis.AbortController();
  const reason = new globalThis.DOMException("caller stopped", "AbortError");
  controller.abort(reason);
  assert.equal(
    sdk.createRequestSignal(30_000, controller.signal).reason,
    reason,
  );

  const first = sdk.createRequestSignal(30_000);
  const second = sdk.createRequestSignal(30_000);
  assert.notEqual(first, second);
  assert.equal(first.aborted, false);

  const calls = [];
  const base = sdk.createNexoraClient("http://sdk.invalid", {
    fetch: async (request) => {
      calls.push(request);
      return globalThis.Response.json({ customers: [] });
    },
  });
  const result = await base.GET("/api/customers");
  assert.deepEqual(result.data, { customers: [] });
  assert.equal(calls[0].url, "http://sdk.invalid/api/customers");
  assert.ok(sdk.createNexoraClient());
});

test("Workspace read policy runs through the production SDK and native HTTP", async (t) => {
  const calls = [];
  const network = [];
  const server = createServer(async (request, response) => {
    const mode = request.headers["x-fixture-mode"];
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    network.push({
      method: request.method,
      url: request.url,
      marker: request.headers["x-marker"],
      contentType: request.headers["content-type"],
      body: Buffer.concat(chunks).toString(),
      mode,
    });
    server.emit("fixture-request", mode);

    if (mode === "network") {
      request.socket.destroy();
      return;
    }
    response.setHeader("x-marker", "response");
    response.setHeader("content-type", "application/json");
    if (mode === "headers" || mode === "caller") return;
    if (mode === "body") {
      response.write('{"customers":');
      return;
    }
    response.end(JSON.stringify({ customers: [] }));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const nativeFetch = globalThis.fetch;
  const nativeTimeout = AbortSignal.timeout;
  const budgets = [];
  AbortSignal.timeout = (ms) => {
    budgets.push(ms);
    return nativeTimeout(250);
  };
  globalThis.fetch = (request, init) => {
    calls.push({ request, init });
    return nativeFetch(request, init);
  };

  try {
    const client = createWorkspaceApiClient(baseUrl);
    const options = (mode, extra = {}) => ({
      headers: { "x-fixture-mode": mode, "x-marker": "request" },
      ...extra,
    });
    const get = (mode, extra) =>
      client.GET("/api/customers", options(mode, extra));
    const timeout = { name: "TimeoutError" };

    await t.test(
      "GET and HEAD preserve data, status, URL, headers and credentials",
      async () => {
        const { data, response } = await get("ok", {
          params: { query: { page: 2 } },
          credentials: "include",
        });
        assert.deepEqual(data, { customers: [] });
        assert.equal(response.status, 200);
        assert.equal(response.headers.get("x-marker"), "response");
        assert.equal(calls.at(-1).request.credentials, "include");
        assert.deepEqual(network.at(-1), {
          method: "GET",
          url: "/api/customers?page=2",
          marker: "request",
          contentType: undefined,
          body: "",
          mode: "ok",
        });
        const head = await client.HEAD("/api/customers", options("ok"));
        assert.equal(head.response.status, 200);
        assert.equal(head.data, undefined);
        assert.equal(network.at(-1).method, "HEAD");
        assert.deepEqual(budgets, [30_000, 30_000]);
      },
    );

    await t.test(
      "no headers and stalled response body are both bounded",
      async () => {
        await assert.rejects(get("headers"), timeout);
        const { data } = await get("body", { parseAs: "stream" });
        const reader = data.getReader();
        assert.equal((await reader.read()).done, false);
        await assert.rejects(reader.read(), (error) =>
          ["AbortError", "TimeoutError"].includes(error.name),
        );
        assert.equal(budgets.at(-1), 30_000);
        assert.equal((await get("after-timeout")).response.status, 200);
      },
    );

    await t.test(
      "caller cancellation is independent and pre-abort never reaches HTTP",
      async () => {
        const controller = new globalThis.AbortController();
        try {
          const received = once(server, "fixture-request");
          const pending = get("caller", { signal: controller.signal });
          const reason = new globalThis.DOMException(
            "cancelled by caller",
            "AbortError",
          );
          const cancelled = assert.rejects(
            pending,
            (error) => error === reason,
          );
          assert.deepEqual(await received, ["caller"]);
          const other = get("independent");
          controller.abort(reason);
          await cancelled;
          assert.equal((await other).response.status, 200);
          const otherSignal = calls.at(-1).init.signal;
          assert.notEqual(otherSignal, calls.at(-2).init.signal);
          assert.equal(otherSignal.aborted, false);

          await assert.rejects(
            get("pre-aborted", { signal: controller.signal }),
            (error) => error === reason,
          );
          await get("after-pre-abort");
          assert.equal(
            network.some((entry) => entry.mode === "pre-aborted"),
            false,
          );
        } finally {
          controller.abort();
        }
      },
    );

    await t.test(
      "Shipment POST Search keeps the Workspace read deadline",
      async () => {
        const caller = new globalThis.AbortController();
        const fallback = setTimeout(() => caller.abort(), 1400);
        try {
          await assert.rejects(
            client.POST(
              "/api/shipments/search",
              options("headers", {
                body: { page: 1, pageSize: 20 },
                signal: caller.signal,
              }),
            ),
            timeout,
          );
          assert.equal(caller.signal.aborted, false);
          assert.equal(budgets.at(-1), 30_000);
          assert.equal(network.at(-1).url, "/api/shipments/search");
        } finally {
          globalThis.clearTimeout(fallback);
          caller.abort();
        }
      },
    );

    await t.test(
      "the Shipment POST read policy is limited to the browser origin",
      async () => {
        const descriptor = Object.getOwnPropertyDescriptor(
          globalThis,
          "location",
        );
        Object.defineProperty(globalThis, "location", {
          configurable: true,
          value: new URL("https://workspace.invalid"),
        });
        try {
          const count = budgets.length;
          const result = await client.POST(
            "/api/shipments/search",
            options("cross-origin", {
              body: { page: 1 },
            }),
          );
          assert.equal(result.response.status, 200);
          assert.equal(budgets.length, count);
          assert.equal(calls.at(-1).init, undefined);
        } finally {
          if (descriptor)
            Object.defineProperty(globalThis, "location", descriptor);
          else delete globalThis.location;
        }
      },
    );

    await t.test(
      "mutations and default Base SDK never request a deadline",
      async () => {
        const count = budgets.length;
        for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
          const result = await client[method](
            "/api/customers",
            options("mutation", {
              body: { name: "transport fixture" },
              credentials: "omit",
            }),
          );
          assert.equal(result.response.status, 200);
          assert.equal(calls.at(-1).init, undefined);
          assert.equal(calls.at(-1).request.credentials, "omit");
          assert.deepEqual(network.at(-1), {
            method,
            url: "/api/customers",
            marker: "request",
            contentType: "application/json",
            body: '{"name":"transport fixture"}',
            mode: "mutation",
          });
        }

        const base = sdk.createNexoraClient(baseUrl);
        assert.equal(
          (await base.GET("/api/customers", options("base"))).response.status,
          200,
        );
        assert.equal(calls.at(-1).init, undefined);
        assert.equal(budgets.length, count);
      },
    );

    await t.test(
      "network errors stay native and the SDK sends one request",
      async () => {
        await assert.rejects(get("network"), TypeError);
        assert.equal(
          network.filter((entry) => entry.mode === "network").length,
          1,
        );
        assert.equal(
          network.filter(
            (entry) => entry.mode === "headers" && entry.method === "GET",
          ).length,
          1,
        );
      },
    );
  } finally {
    AbortSignal.timeout = nativeTimeout;
    globalThis.fetch = nativeFetch;
    server.close();
    server.closeAllConnections();
    await once(server, "close");
  }
});
