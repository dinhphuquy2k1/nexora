import assert from "node:assert/strict";
import { resolve } from "node:path";
import test from "node:test";
import { parseWorkspaceBrowserArgs } from "./workspace-session-browser-checks.mjs";

test("selects independent checkout or a positional baseline", () => {
  assert.deepEqual(parseWorkspaceBrowserArgs(["--head-only"]), {
    mode: "head-only",
  });
  assert.deepEqual(parseWorkspaceBrowserArgs(["../baseline"]), {
    mode: "comparison",
    baselineDirectory: resolve("../baseline"),
  });
});

test("rejects missing, empty, unknown and mixed arguments", () => {
  for (const args of [
    [],
    [""],
    ["--unknown"],
    ["-h"],
    ["--head-only", "../baseline"],
    ["baseline", "extra"],
  ])
    assert.throws(() => parseWorkspaceBrowserArgs(args));
});
