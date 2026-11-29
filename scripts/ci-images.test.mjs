import test from "node:test";
import assert from "node:assert/strict";
import { cacheGraph, bakeArguments } from "./ci-images.mjs";
test("Bake grants write only to the owned cache export, retaining entitlement enforcement", () => {
  const args = bakeArguments(
    "/tmp/private/bake.json",
    "/tmp/owned-cache",
    "/tmp/owned-cache-new",
  );
  assert.ok(args.includes("--allow=fs.write=/tmp/owned-cache-new"));
  assert.ok(
    !args.includes("--allow=fs.write=*") &&
      !args.includes("--allow=fs.write=/"),
  );
  assert.ok(args.includes("--load"));
});
test("Compose image aliases preserve both targets but do not export duplicate layer stores", () => {
  const graph = {
    target: { api: { tags: ["api:1"] }, worker: { tags: ["api:1"] } },
  };
  const cached = cacheGraph(graph, "/tmp/in", "/tmp/out", new Set());
  assert.ok(cached.target.api["cache-to"]);
  assert.equal(cached.target.worker["cache-to"], undefined);
  assert.deepEqual(cached.target.worker.tags, graph.target.worker.tags);
});
test("Compose-derived cache graph preserves named contexts, args, targets and tags with distinct exporters", () => {
  const graph = {
    group: { default: { targets: ["builder", "api"] } },
    target: {
      builder: {
        target: "deps",
        tags: ["builder:1"],
        dockerfile: "docker/Dockerfile.tools",
      },
      api: {
        contexts: { base: "target:builder" },
        args: { API_INTERNAL_URL: "http://api:4000" },
        tags: ["api:1"],
        target: "api-runtime",
      },
    },
  };
  const result = cacheGraph(
    graph,
    "/tmp/cache-in",
    "/tmp/cache-out",
    new Set(["builder"]),
  );
  assert.deepEqual(result.target.api.contexts, graph.target.api.contexts);
  assert.deepEqual(result.target.api.args, graph.target.api.args);
  assert.deepEqual(result.target.api.tags, graph.target.api.tags);
  assert.notDeepEqual(
    result.target.api["cache-to"],
    result.target.builder["cache-to"],
  );
  assert.equal(result.target.api["cache-from"], undefined);
  assert.ok(result.target.builder["cache-from"].length);
  for (const key of ["args", "target", "tags", "dockerfile"])
    assert.deepEqual(result.target.builder[key], graph.target.builder[key]);
});
