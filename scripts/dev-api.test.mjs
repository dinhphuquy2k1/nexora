import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { terminateChildProcess } from "./browser-teardown.mjs";

const require = createRequire(import.meta.url);
const tsc = require.resolve("typescript/bin/tsc");
const compilerProjects = ["packages/shared", "packages/database", "apps/api"];
const manifest = (file) => JSON.parse(readFileSync(file, "utf8"));

function launchFixture(t) {
  const root = mkdtempSync(join(tmpdir(), "nexora-dev-generation-"));
  const children = [];
  t.after(async () => {
    writeFileSync(join(root, "release"), "");
    for (const child of children.reverse()) await terminateChildProcess(child);
    rmSync(root, { recursive: true, force: true });
  });
  function write(file, content) {
    mkdirSync(join(root, file, ".."), { recursive: true });
    writeFileSync(join(root, file), content);
  }
  for (const directory of compilerProjects) {
    write(
      directory + "/tsconfig.json",
      JSON.stringify({
        compilerOptions: {
          target: "ES2022",
          module: "CommonJS",
          outDir: "dist",
          rootDir: "src",
          declaration: true,
        },
        include: ["src/**/*.ts"],
      }),
    );
  }
  write("packages/shared/src/index.ts", 'export const value = "shared";');
  write("packages/database/src/index.ts", 'export const value = "database";');
  const imports = `
    // @ts-nocheck
    const shared = require("../../../packages/shared/dist/index.js");
    const database = require("../../../packages/database/dist/index.js");
  `;
  write(
    "apps/api/src/main.ts",
    imports +
      `
    require("node:http").createServer((_req, res) => res.end(shared.value))
      .listen(0, "127.0.0.1", function () {
        console.log("API", process.pid, this.address().port, shared.value, database.value);
      });
  `,
  );
  write(
    "apps/api/src/worker/main.ts",
    imports.replaceAll("../../../packages", "../../../../packages") +
      `
    console.log("WORKER", process.pid, shared.value, database.value);
    setInterval(() => {}, 1000);
  `,
  );
  for (const directory of compilerProjects)
    execFileSync(process.execPath, [tsc, "-p", "tsconfig.json"], {
      cwd: join(root, directory),
    });
  symlinkSync(resolve("scripts"), join(root, "scripts"), "dir");
  write(
    "bin/tsc",
    `#!/bin/sh
while [ ! -f "$NEXORA_TEST_GATE" ]; do sleep 0.02; done
exec "$NEXORA_TEST_NODE" "$NEXORA_TEST_TSC" "$@"
`,
  );
  const shell = join(root, "bin/tsc");
  chmodSync(shell, 0o755);
  const env = {
    ...process.env,
    PATH: [
      join(root, "bin"),
      join(process.execPath, ".."),
      process.env.PATH,
    ].join(":"),
    NEXORA_TEST_GATE: join(root, "release"),
    NEXORA_TEST_NODE: process.execPath,
    NEXORA_TEST_TSC: tsc,
  };
  function start(command, args, cwd = root) {
    const child = spawn(command, args, {
      cwd,
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    children.push(child);
    let output = "";
    for (const stream of [child.stdout, child.stderr])
      stream.on("data", (chunk) => {
        output += chunk;
      });
    return { child, output: () => output };
  }
  function startApi() {
    return start(
      "sh",
      ["-c", "exec " + manifest("apps/api/package.json").scripts.dev],
      join(root, "apps/api"),
    );
  }
  function startLegacyDependencies() {
    return compilerProjects.slice(0, 2).flatMap((directory) => {
      const command = manifest(directory + "/package.json").scripts.dev;
      return command
        ? [start("sh", ["-c", "exec " + command], join(root, directory))]
        : [];
    });
  }
  return { root, write, start, startApi, startLegacyDependencies };
}

async function waitFor(processes, predicate) {
  const deadline = Date.now() + 15000;
  do {
    const logs = processes.map((process) => process.output()).join("\n");
    const value = predicate(logs);
    if (value) return value;
    if (
      processes.some(({ child }) => child.exitCode !== null || child.signalCode)
    )
      assert.fail(logs);
    await delay(20);
  } while (Date.now() < deadline);
  assert.fail(processes.map((process) => process.output()).join("\n"));
}

function identity(pid) {
  const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
  return [pid, stat.slice(stat.lastIndexOf(")") + 2).split(" ")[19]];
}

test(
  "API-only recovery preserves identical output bytes and the live Worker generation, then reloads real edits",
  { skip: process.platform !== "linux", timeout: 45000 },
  async (t) => {
    const fixture = launchFixture(t);
    const outputs = compilerProjects.map((directory) =>
      join(
        fixture.root,
        directory,
        "dist",
        directory === "apps/api" ? "main.js" : "index.js",
      ),
    );
    const before = outputs.map((file) => ({
      bytes: readFileSync(file),
      mtime: statSync(file).mtimeMs,
    }));
    const worker = fixture.start(process.execPath, [
      "--watch",
      "apps/api/dist/worker/main.js",
    ]);
    const firstWorker = identity(
      (
        await waitFor([worker], (logs) =>
          logs.match(/WORKER (\d+) shared database/),
        )
      )[1],
    );
    const dependencies = fixture.startLegacyDependencies();
    let api = fixture.startApi();
    let firstApi = await waitFor([api], (logs) =>
      logs.match(/API (\d+) (\d+) shared database/),
    );
    assert.equal(
      await (await fetch(`http://127.0.0.1:${firstApi[2]}`)).text(),
      "shared",
    );
    fixture.write("release", "");
    await waitFor(
      [api, ...dependencies],
      (logs) =>
        (logs.match(/Found 0 errors?\. Watching for file changes/g) ?? [])
          .length === 3,
    );
    assert.deepEqual(
      outputs.map((file) => readFileSync(file)),
      before.map(({ bytes }) => bytes),
    );
    assert.deepEqual(
      outputs.map((file) => statSync(file).mtimeMs),
      before.map(({ mtime }) => mtime),
      "unchanged first compilation must not rewrite watched outputs",
    );
    assert.deepEqual(identity(firstWorker[0]), firstWorker);

    await terminateChildProcess(api.child);
    api = fixture.startApi();
    firstApi = await waitFor([api], (logs) =>
      logs.match(/API (\d+) (\d+) shared database/),
    );
    assert.deepEqual(
      outputs.map((file) => statSync(file).mtimeMs),
      before.map(({ mtime }) => mtime),
    );
    assert.deepEqual(identity(firstWorker[0]), firstWorker);

    fixture.write(
      "packages/shared/src/index.ts",
      'export const value = "updated";',
    );
    const nextApi = await waitFor([api], (logs) =>
      logs.match(/API (\d+) (\d+) updated database/),
    );
    const nextWorker = await waitFor([worker], (logs) =>
      logs.match(/WORKER (\d+) updated database/),
    );
    assert.notEqual(nextApi[1], firstApi[1]);
    assert.notDeepEqual(identity(nextWorker[1]), firstWorker);
    assert.equal(
      await (await fetch(`http://127.0.0.1:${nextApi[2]}`)).text(),
      "updated",
    );
    const exited = once(api.child, "exit");
    api.child.kill("SIGTERM");
    await exited;
    await assert.rejects(fetch(`http://127.0.0.1:${nextApi[2]}`));
  },
);

test(
  "API serves only after all initial projects succeed, including when old output exists",
  { skip: process.platform !== "linux", timeout: 45000 },
  async (t) => {
    const fixture = launchFixture(t);
    fixture.write("release", "");
    fixture.write(
      "packages/shared/src/index.ts",
      'export const value = "fresh";',
    );
    fixture.write(
      "packages/database/src/index.ts",
      'export const value = "new-database";',
    );
    const api = fixture.startApi();
    const first = await waitFor([api], (logs) =>
      logs.match(/API \d+ \d+ (\S+) (\S+)/),
    );
    assert.deepEqual(first.slice(1), ["fresh", "new-database"]);
  },
);

test(
  "failed initial compilation exits without starting a serving child from old output",
  { skip: process.platform !== "linux", timeout: 45000 },
  async (t) => {
    const fixture = launchFixture(t);
    fixture.write("release", "");
    fixture.write(
      "packages/database/src/index.ts",
      "export const value: string = 1;",
    );
    const api = fixture.startApi();
    const [code] = await once(api.child, "exit");
    assert.equal(code, 1);
    assert.match(api.output(), /TS2322/);
    assert.doesNotMatch(api.output(), /API \d+ \d+/);
  },
);
