import test from "node:test";
import assert from "node:assert/strict";
import {
  cacheGraph,
  bakeArguments,
  imageFailureDiagnostic,
  ImagePreparationError,
  withImageCleanup,
} from "./ci-images.mjs";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

for (const [scenario, operation, mode, category] of [
  ["invalid-operation", "private-operation", "development", "INVALID_REQUEST"],
  ["invalid-mode", "build", "private-mode", "INVALID_REQUEST"],
  ["source", "build", "development", "SOURCE_CHECKOUT_UNAVAILABLE"],
  ["worktree", "build", "development", "SOURCE_WORKTREE_CHANGED"],
  ["compose", "build", "development", "COMPOSE_GRAPH_RESOLUTION_FAILED"],
  ["graph", "build", "development", "INVALID_BUILD_GRAPH"],
  ["cache", "build", "development", "INVALID_CACHE_PATH"],
  ["receipt", "verify", "development", "IMAGE_RECEIPT_READ_FAILED"],
  ["checkout", "verify", "development", "IMAGE_PROVENANCE_MISMATCH"],
  ["mode", "verify", "development", "IMAGE_PROVENANCE_MISMATCH"],
  ["image-id", "verify", "development", "IMAGE_ID_MISMATCH"],
  ["inspect", "verify", "development", "IMAGE_INSPECTION_FAILED"],
  ["build", "build", "development", "BUILDKIT_BUILD_FAILED"],
  ["receipt-write", "build", "development", "IMAGE_RECEIPT_WRITE_FAILED"],
  ["promotion", "build", "development", "CACHE_PROMOTION_FAILED"],
])
  test(`image CLI boundary ${scenario}: ${category}`, () => {
    const dir = mkdtempSync(join(tmpdir(), "ci-image-private-marker-")),
      bin = join(dir, "bin");
    mkdirSync(bin);
    try {
      const stub = `#!/usr/bin/env node
const fs=require('node:fs'),path=require('node:path');const scenario=process.env.IMAGE_CASE;const args=process.argv.slice(2);const name=path.basename(process.argv[1]);
const fail=(n)=>{process.stderr.write('private-captured-stderr-marker');process.exit(n);};
if(name==='git'){if(args[0]==='rev-parse'){if(scenario==='source')fail(8);console.log('a'.repeat(40));}else if(scenario==='worktree')fail(1);}
else if(args[0]==='compose'){if(scenario==='compose')fail(13);console.log(scenario==='graph'?'private-invalid-json':JSON.stringify({group:{default:{targets:['builder']}},target:{builder:{tags:['synthetic:1'],target:'deps'}}}));}
else if(args[0]==='buildx'){if(scenario==='build')process.exit(17);if(scenario==='promotion'){fs.mkdirSync(process.env.CI_BUILD_CACHE+'-new/builder',{recursive:true});fs.writeFileSync(process.env.CI_BUILD_CACHE+'-new/builder/index.json','synthetic');fs.rmSync(process.env.CI_BUILD_CACHE,{recursive:true});fs.writeFileSync(process.env.CI_BUILD_CACHE,'blocked');}}
else {if(scenario==='inspect')fail(19);console.log('sha256:'+'b'.repeat(64));}
`;
      for (const name of ["git", "docker"])
        writeFileSync(join(bin, name), stub, { mode: 0o755 });
      const receipt = join(dir, "receipt.json");
      writeFileSync(
        receipt,
        scenario === "receipt"
          ? "private-malformed-receipt"
          : JSON.stringify({
              checkout: (scenario === "checkout" ? "c" : "a").repeat(40),
              mode: scenario === "mode" ? "release" : "development",
              images: [
                {
                  tag: "synthetic:1",
                  id:
                    "sha256:" +
                    (scenario === "image-id" ? "c" : "b").repeat(64),
                },
              ],
            }),
      );
      const result = spawnSync(
        process.execPath,
        [
          resolve("scripts/ci-images.mjs"),
          operation,
          mode,
          scenario === "receipt-write" ? dir : receipt,
        ],
        {
          cwd: dir,
          env: {
            ...process.env,
            PATH: bin + ":" + process.env.PATH,
            RUNNER_TEMP: dir,
            CI_BUILD_CACHE:
              scenario === "cache"
                ? "/private-cache-marker"
                : join(dir, "nexora-build-development-quality"),
            IMAGE_CASE: scenario,
          },
          encoding: "utf8",
        },
      );
      assert.notEqual(result.status, 0);
      const lines = result.stderr
        .split("\n")
        .filter((l) => l.startsWith("CI_IMAGES_FAILED "));
      assert.ok(lines.length);
      const diagnostic = JSON.parse(
        lines.at(-1).slice("CI_IMAGES_FAILED ".length),
      );
      assert.equal(diagnostic.category, category);
      assert.ok(
        !result.stderr.includes("private-captured-stderr-marker") &&
          !result.stderr.includes("private-invalid-json") &&
          !result.stderr.includes("private-malformed-receipt") &&
          !result.stderr.includes("private-cache-marker"),
      );
      assert.ok(
        Object.keys(diagnostic).every((key) =>
          ["category", "operation", "mode", "exitStatus"].includes(key),
        ),
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
test("image diagnostics whitelist category/context and never print private exception fields", () => {
  const secret = "private-command-token";
  const diagnostic = imageFailureDiagnostic(new Error(secret), secret, secret);
  assert.deepEqual(diagnostic, {
    category: "UNCLASSIFIED",
    operation: "unknown",
    mode: "unknown",
  });
  assert.deepEqual(
    imageFailureDiagnostic(
      new ImagePreparationError("IMAGE_ID_MISMATCH"),
      "verify",
      "release",
    ),
    { category: "IMAGE_ID_MISMATCH", operation: "verify", mode: "release" },
  );
  assert.ok(!JSON.stringify(diagnostic).includes(secret));
});
test("cleanup cannot replace primary image failure, and standalone cleanup still fails", () => {
  const primary = new ImagePreparationError("BUILDKIT_BUILD_FAILED"),
    secondary = new ImagePreparationError("CLEANUP_FAILED"),
    reports = [];
  assert.throws(
    () =>
      withImageCleanup(
        () => {
          throw primary;
        },
        () => {
          throw secondary;
        },
        (e) => reports.push(e),
      ),
    (e) => e === primary,
  );
  assert.deepEqual(reports, [secondary]);
  assert.throws(
    () =>
      withImageCleanup(
        () => {},
        () => {
          throw secondary;
        },
        () => {},
      ),
    (e) => e === secondary,
  );
});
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
