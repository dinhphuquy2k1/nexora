import { createWorkspaceApiClient } from "../../lib/api/workspace-client.ts";
import { registerWorkspaceAuthBoundary } from "../../lib/api/workspace-auth.ts";

const assert = {
  equal(actual: unknown, expected: unknown, description: string) {
    if (!Object.is(actual, expected))
      throw new Error(`Workspace transport assertion failed: ${description}`);
  },
  async rejected(action: () => Promise<unknown>) {
    try {
      await action();
    } catch (error) {
      return error;
    }
    throw new Error("Workspace transport request unexpectedly succeeded");
  },
};

async function runWorkspaceTransportProbe() {
  const nativeFetch = globalThis.fetch;
  const nativeTimeout = AbortSignal.timeout;
  const budgets: number[] = [];
  let signal: AbortSignal | null | undefined;
  let onHeaders: (() => void) | undefined;
  let expirations = 0;
  const unregister = registerWorkspaceAuthBoundary(() => expirations++);
  const client = createWorkspaceApiClient(location.origin);
  const get = (name: string, caller?: AbortSignal) =>
    client.GET("/api/customers", {
      params: { query: { q: "workspace-native-" + name } },
      signal: caller,
    });

  // Use a shorter native deadline while checking the duration requested by production.
  AbortSignal.timeout = (ms) => {
    budgets.push(ms);
    return nativeTimeout(ms === 30_000 ? 900 : ms);
  };
  globalThis.fetch = async (request, options) => {
    signal = options?.signal;
    const response = await nativeFetch(request, options);
    onHeaders?.();
    return response;
  };

  try {
    const caller = new AbortController();
    const headersError = await assert.rejected(() =>
      get("headers-timeout", caller.signal),
    );
    assert.equal(
      signal?.reason?.name,
      "TimeoutError",
      "headers timeout reason (fetch rejected with " +
        (headersError instanceof Error
          ? headersError.name
          : typeof headersError) +
        ")",
    );
    assert.equal(caller.signal.aborted, false, "timeout leaves caller intact");

    let receivedHeaders = false;
    onHeaders = () => {
      receivedHeaders = true;
    };
    await assert.rejected(() => get("body-timeout"));
    assert.equal(receivedHeaders, true, "headers received before body timeout");
    assert.equal(signal?.reason?.name, "TimeoutError", "body timeout reason");

    const preAborted = new AbortController();
    const preAbortReason = new DOMException("Fixture pre-abort", "AbortError");
    preAborted.abort(preAbortReason);
    await assert.rejected(() => get("pre-abort", preAborted.signal));
    assert.equal(signal?.reason, preAbortReason, "pre-aborted caller reason");

    const midBody = new AbortController();
    const bodyReason = new DOMException("Fixture body abort", "AbortError");
    onHeaders = () => {
      setTimeout(() => midBody.abort(bodyReason), 100);
    };
    await assert.rejected(() => get("body-cancel", midBody.signal));
    assert.equal(signal?.reason, bodyReason, "body caller reason");

    onHeaders = undefined;
    assert.equal(
      (await get("independent")).response.status,
      200,
      "independent request",
    );
    const malformed = await get("malformed-401");
    assert.equal(malformed.response.status, 401, "malformed 401 status");
    assert.equal(
      malformed.error,
      "{",
      "malformed response remains visible to the caller",
    );
    await assert.rejected(() => get("held-401"));
    assert.equal(signal?.reason?.name, "TimeoutError", "held 401 timeout");
    assert.equal(expirations, 0, "invalid 401 does not expire the session");
    assert.equal(
      (await get("valid-401")).response.status,
      401,
      "valid 401 status",
    );
    assert.equal(expirations, 1, "valid 401 observed after invalid responses");
    assert.equal(budgets.length, 8, "budget invocations");
    assert.equal(
      budgets.every((ms) => ms === 30_000),
      true,
      "production budget",
    );
    return {
      budgets,
      expirations,
      headersTimeout: true,
      bodyTimeout: true,
      callerIsolation: true,
      preAbort: true,
      bodyCancel: true,
      independentRequest: true,
      invalid401: true,
    };
  } finally {
    unregister();
    globalThis.fetch = nativeFetch;
    AbortSignal.timeout = nativeTimeout;
  }
}

Object.assign(globalThis, { runWorkspaceTransportProbe });
