import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { openSync, closeSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { terminateChildProcess } from "../../browser-teardown.mjs";

const source = dirname(fileURLToPath(import.meta.url));
const root = resolve(source, "../../..");
const output = join(root, "artifacts/table-spike");
const build = join(output, "build");
const variants = process.argv.slice(2);
if (!variants.length) variants.push("native", "v8", "v9");
const port = process.env.WP0_PORT ?? "3491";
const baseUrl = `http://127.0.0.1:${port}`;
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: "1" };
const log = (file) => join(output, file);
const git = (args) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const tree = git(["rev-parse", "HEAD^{tree}"]);
const status = git(["status", "--porcelain"]);
const revision = execFileSync("git", ["rev-parse", "HEAD"], {
  cwd: root,
  encoding: "utf8",
}).trim();
await mkdir(output, { recursive: true });
await rm(log("comparison.json"), { force: true });

function execute(file, command, args, cwd = build) {
  const fd = openSync(log(file), "w");
  try {
    execFileSync(command, args, { cwd, env, stdio: ["ignore", fd, fd] });
  } finally {
    closeSync(fd);
  }
}
async function browser(variant, mode) {
  const next = join(build, "node_modules/next/dist/bin/next");
  const file = log(`${variant}-server-${mode}.log`);
  const fd = openSync(file, "w");
  const args = [next, mode === "dev" ? "dev" : "start"];
  if (mode === "dev") args.push("--webpack");
  args.push("-H", "127.0.0.1", "-p", port);
  const server = spawn(process.execPath, args, {
    cwd: build,
    env,
    stdio: ["ignore", fd, fd],
  });
  closeSync(fd);
  try {
    for (let attempt = 0; attempt < 150; attempt++) {
      if (server.exitCode !== null) throw new Error(`Server exited: ${file}`);
      const response = await fetch(baseUrl, {
        signal: AbortSignal.timeout(1000),
      }).catch(() => null);
      if (response?.ok) {
        await response.body.cancel();
        break;
      }
      if (attempt === 149)
        throw new Error(`Server readiness timed out: ${file}`);
      await delay(120);
    }
    execute(`${variant}-browser-${mode}.log`, process.execPath, [
      join(source, "browser.mjs"),
      baseUrl,
      output,
      variant,
      mode,
    ]);
  } finally {
    await terminateChildProcess(server);
    await delay(200);
  }
}

for (const [index, variant] of variants.entries()) {
  assert.ok(["native", "v8", "v9"].includes(variant));
  await rm(log(`${variant}.json`), { force: true });
  console.log(`WP0 ${variant} starting`);
  execute(
    `${variant}-prepare.log`,
    process.execPath,
    [join(source, "prepare.mjs"), variant],
    root,
  );
  if (index === 0) {
    execute("install.log", "pnpm", [
      "--ignore-workspace",
      "install",
      "--frozen-lockfile",
      "--ignore-scripts",
    ]);
    execute("dependency-tree.log", "pnpm", [
      "--ignore-workspace",
      "list",
      "--depth",
      "2",
    ]);
  }
  execute(`${variant}-typecheck.log`, "pnpm", ["typecheck"]);
  const started = performance.now();
  execute(`${variant}-build.log`, "pnpm", ["build"]);
  const buildMs = Math.round(performance.now() - started);
  const buildId = (
    await readFile(join(build, ".next/BUILD_ID"), "utf8")
  ).trim();
  await browser(variant, "production");
  if (variant !== "native") await browser(variant, "dev");
  assert.equal(git(["rev-parse", "HEAD"]), revision);
  assert.equal(git(["status", "--porcelain"]), status);
  const manifest = JSON.parse(await readFile(log(`${variant}.json`), "utf8"));
  await writeFile(
    log(`${variant}.json`),
    JSON.stringify(
      {
        revision,
        tree,
        dirtyWorktree: !!status,
        buildId,
        buildMs,
        stack: {
          node: process.version,
          next: "16.3.8",
          react: "19.3.0",
          typescript: "5.9.3",
        },
        ...manifest,
      },
      null,
      2,
    ) + "\n",
  );
  console.log(`WP0 ${variant} typecheck/build/Chromium passed (${buildId})`);
}

if (new Set(variants).size === 3) {
  const manifests = await Promise.all(
    ["native", "v8", "v9"].map(async (engine) =>
      JSON.parse(await readFile(log(`${engine}.json`), "utf8")),
    ),
  );
  const [baseline] = manifests;
  for (const item of manifests) {
    assert.equal(item.revision, baseline.revision);
    assert.equal(item.tree, baseline.tree);
    assert.deepEqual(item.desktop, baseline.desktop);
    assert.deepEqual(item.sticky, baseline.sticky);
    assert.deepEqual(item.loading, baseline.loading);
    assert.deepEqual(item.mobile, baseline.mobile);
  }
  const summary = manifests.map((item) => ({
    engine: item.engine,
    revision: item.revision,
    buildId: item.buildId,
    buildMs: item.buildMs,
    jsDecoded: item.assets.jsFiles.reduce((sum, file) => sum + file.decoded, 0),
    jsTransfer: item.assets.jsFiles.reduce(
      (sum, file) => sum + file.transfer,
      0,
    ),
    screenshotHashes: item.screenshots.map(({ sha256 }) => sha256),
    observations: item.perf,
  }));
  await writeFile(
    log("comparison.json"),
    JSON.stringify(summary, null, 2) + "\n",
  );
  console.log("WP0: identical measured layout across native, v8 and v9");
}
