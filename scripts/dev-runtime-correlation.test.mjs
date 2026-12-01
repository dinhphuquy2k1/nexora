import test from "node:test";
import assert from "node:assert/strict";
import {
  observeDevelopmentHealth,
  parseDevelopmentCompilerLine,
  classifyDevelopmentHttpFailure,
  observeDevelopmentOutputs,
  createDevelopmentTraceWriter,
  formatDevelopmentTraceRecord,
} from "./dev-runtime-correlation.mjs";
import { observeDevelopmentRuntime } from "./dev-runtime-environment-probe.mjs";
const { Response } = globalThis;
test("compiler parser emits closed lifecycle categories and never raw sensitive lines", () => {
  const prefix = "api-1 | 2026-11-30T08:00:00.000Z @nexora/api:dev: ";
  assert.equal(
    parseDevelopmentCompilerLine(
      prefix + "Starting compilation in watch mode...",
    ).event,
    "compile_start",
  );
  assert.equal(
    parseDevelopmentCompilerLine(
      prefix + "Found 0 errors. Watching for file changes.",
    ).event,
    "compile_success",
  );
  for (const category of ["shared", "database", "api"]) {
    assert.deepEqual(
      parseDevelopmentCompilerLine(
        prefix +
          `[nexora-compiler:${category}] Found 0 errors. Watching for file changes.`,
      ),
      {
        event: "compile_success",
        category,
        timestamp: "2026-11-30T08:00:00.000Z",
      },
    );
  }
  assert.equal(
    parseDevelopmentCompilerLine(prefix + "Restarting 'dist/main.js'").event,
    "node_watch_restart",
  );
  assert.equal(
    parseDevelopmentCompilerLine(
      "sync-worker-1 | 2026-11-30T08:00:00.000Z Restarting 'apps/api/dist/worker/main.js'",
    ).category,
    "worker",
  );
  assert.equal(
    parseDevelopmentCompilerLine("private cookie token ENV password"),
    null,
  );
  assert.equal(parseDevelopmentCompilerLine("x".repeat(8193)), null);
  assert.doesNotMatch(
    JSON.stringify(
      parseDevelopmentCompilerLine(
        prefix + "Found 3 errors. Watching for file changes. password=private",
      ),
    ),
    /password|private/,
  );
});
test("HTTP failure classifier distinguishes API envelope from proxy and retains original readable body", async () => {
  const response = new Response(
    JSON.stringify({
      code: "INTERNAL_ERROR",
      message: "private message",
      requestId: "private-id",
      token: "secret",
    }),
    { status: 500, headers: { "content-type": "application/json" } },
  );
  assert.deepEqual(await classifyDevelopmentHttpFailure(response), {
    status: 500,
    json: true,
    apiEnvelope: true,
    code: "INTERNAL_ERROR",
  });
  assert.equal((await response.json()).requestId, "private-id");
  assert.equal(
    (
      await classifyDevelopmentHttpFailure(
        new Response("Internal Server Error", { status: 500 }),
      )
    ).apiEnvelope,
    false,
  );
  const huge = new Response('"' + "private".repeat(1000) + '"', {
    status: 500,
    headers: { "content-type": "application/json" },
  });
  assert.equal(
    (await classifyDevelopmentHttpFailure(huge)).code,
    "UNAVAILABLE",
  );
});
test("trace writer caps records and reserializes only allowlisted fields", () => {
  const lines = [];
  const w = createDevelopmentTraceWriter((l) => lines.push(l), 2);
  for (let i = 0; i < 4; i++)
    w.emit({
      event: "trace_start",
      mode: "sample",
      phase: "restart",
      password: "private",
      headers: { cookie: "private" },
    });
  w.finish();
  assert.equal(lines.length, 3);
  assert.equal(JSON.parse(lines[2]).dropped, 2);
  assert.doesNotMatch(lines.join(""), /private|password|cookie|headers/);
  assert.equal(
    formatDevelopmentTraceRecord({ event: "unknown", secret: "private" }),
    null,
  );
  const safe = formatDevelopmentTraceRecord({
    event: "process_snapshot",
    serving: [
      { pid: 4, startTicks: "100", listener: true, environ: "private" },
    ],
    writers: [],
    supervisors: [],
    listenerCount: 1,
    unavailable: 0,
    dropped: 0,
  });
  assert.equal(safe.serving[0].startTicks, "100");
  assert.doesNotMatch(JSON.stringify(safe), /private|environ/);
});
test("output observations emit only categories/counts/mtime and detect the next generation", () => {
  let time = 1;
  const fsOps = {
    readdirSync: () => [
      { name: "private.js", isDirectory: () => false, isFile: () => true },
    ],
    statSync: () => ({ mtimeMs: time }),
  };
  const first = observeDevelopmentOutputs(
    new Map(),
    [["api", "private-path"]],
    fsOps,
  );
  time = 2;
  const second = observeDevelopmentOutputs(
    first.next,
    [["api", "private-path"]],
    fsOps,
  );
  assert.equal(first.events[0].changed, 0);
  assert.equal(second.events[0].changed, 1);
  assert.doesNotMatch(JSON.stringify(second.events), /private/);
});
test("runtime observation reuses actual child/listener matching and start ticks without environ", () => {
  const stat = (ticks) =>
    "1 (node) " + ["S", ...Array(18).fill("0"), ticks].join(" ");
  const fsOps = {
    readdirSync: (path) => (path === "/proc" ? ["1", "2", "3"] : ["9"]),
    readFileSync: (path) => {
      if (path === "/proc/net/tcp" || path === "/proc/net/tcp6")
        return "header\n0: 00000000:0FA0 00000000:0000 0A 0 0 0 0 0 777";
      if (path.endsWith("/stat"))
        return stat(path.includes("/1/") ? "100" : "200");
      if (path === "/proc/1/cmdline") return "node\0dist/main.js\0";
      if (path === "/proc/2/cmdline") return "node\0--watch\0dist/main.js\0";
      if (path === "/proc/3/cmdline")
        return "node\0/private/bin/tsc\0--watch\0";
      throw Error("must not read environ");
    },
    readlinkSync: (path) =>
      path.endsWith("/cwd") ? "/workspace/apps/api" : "socket:[777]",
  };
  const s = observeDevelopmentRuntime(4000, fsOps);
  assert.deepEqual(s.serving, [{ pid: 1, startTicks: "100", listener: true }]);
  assert.equal(s.supervisors[0].pid, 2);
  assert.equal(s.writers[0].category, "api");
  assert.doesNotMatch(JSON.stringify(s), /private|cmdline|environ/);
});

test("collector reports missing Docker safely and closes its bounded child", async () => {
  const { mkdtempSync, readFileSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { spawnSync } = await import("node:child_process");
  const directory = mkdtempSync(join(tmpdir(), "nexora075-test-"));
  try {
    const file = join(directory, "trace.jsonl");
    const child = spawnSync(
      process.execPath,
      [
        "scripts/dev-runtime-correlation.mjs",
        "logs",
        file,
        "2026-11-30T00:00:00Z",
        "restart",
        "snapshot",
      ],
      {
        env: { ...process.env, PATH: directory },
        encoding: "utf8",
        timeout: 8000,
      },
    );
    assert.equal(child.status, 0);
    const records = readFileSync(file, "utf8")
      .trim()
      .split("\n")
      .map(JSON.parse);
    assert.ok(records.some((row) => row.event === "log_observer_unavailable"));
    assert.ok(
      records.some((row) => row.event === "log_observer_cleanup" && row.exited),
    );
    assert.equal(records.at(-1).event, "trace_summary");
    assert.doesNotMatch(
      JSON.stringify(records),
      /ENAMETOOLONG|ENOENT|cmdline|cookie|password/,
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("sample stop acknowledges final summary before phase collection", async () => {
  const { mkdtempSync, existsSync, readFileSync, rmSync } = await import(
    "node:fs"
  );
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { spawn, spawnSync } = await import("node:child_process");
  const { setTimeout: pause } = await import("node:timers/promises");
  const directory = mkdtempSync(join(tmpdir(), "nexora075-stop-"));
  const file = join(directory, "sample.jsonl");
  const child = spawn(
    process.execPath,
    [
      "scripts/dev-runtime-correlation.mjs",
      "sample",
      file,
      "http://fixture.invalid:3000",
      "restart",
    ],
    { stdio: "ignore" },
  );
  try {
    const deadline = Date.now() + 3000;
    while (!existsSync(file) && Date.now() < deadline) await pause(20);
    assert.ok(existsSync(file));
    const stopped = spawnSync(
      process.execPath,
      ["scripts/dev-runtime-correlation.mjs", "stop", file],
      { encoding: "utf8", timeout: 5000 },
    );
    assert.equal(stopped.status, 0, stopped.stderr);
    const rows = readFileSync(file, "utf8").trim().split("\n").map(JSON.parse);
    assert.equal(rows.at(-1).event, "trace_summary");
    const exited = Date.now() + 1000;
    while (child.exitCode === null && Date.now() < exited) await pause(20);
    assert.equal(child.exitCode, 0, `sampler exit signal=${child.signalCode}`);
  } finally {
    if (child.exitCode === null) child.kill("SIGTERM");
    rmSync(directory, { recursive: true, force: true });
  }
});

test("recreate attachment starts at replacement identity without waiting for health", async () => {
  const { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } =
    await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { spawnSync } = await import("node:child_process");
  const directory = mkdtempSync(join(tmpdir(), "nexora075-attach-"));
  const state = join(directory, "seen"),
    marker = join(directory, "attached");
  try {
    writeFileSync(
      join(directory, "docker"),
      `#!${process.execPath}\nconst fs=require('node:fs'); const args=process.argv.slice(2); if(args.includes('ps')) {const old=!fs.existsSync(${JSON.stringify(state)});fs.writeFileSync(${JSON.stringify(state)},'seen');console.log((old?'a':'b').repeat(64));} else if(args.includes('exec')) {fs.writeFileSync(${JSON.stringify(marker)},JSON.stringify(args.slice(args.indexOf('exec'))));} else process.exitCode=1;\n`,
      { mode: 0o700 },
    );
    const child = spawnSync(
      process.execPath,
      [
        "scripts/dev-runtime-correlation.mjs",
        "attach",
        "/tmp/owned-sample.jsonl",
        "http://fixture.invalid:3000",
        "recreate",
        "a".repeat(64),
      ],
      {
        env: { ...process.env, PATH: directory },
        encoding: "utf8",
        timeout: 5000,
      },
    );
    assert.equal(child.status, 0, child.stderr);
    assert.ok(existsSync(marker));
    const args = JSON.parse(readFileSync(marker, "utf8"));
    assert.ok(args.includes("sample"));
    assert.ok(!args.some((arg) => arg.includes("health") || arg === "--wait"));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("proxy diagnostic preserves synthetic Host and aborts a stalled response", async () => {
  const { createServer } = await import("node:http");
  const { hostStatus } = await import("./smoke-checks.mjs");
  let host, connection;
  const server = createServer((request, response) => {
    host = request.headers.host;
    connection = request.headers.connection;
    if (request.url === "/hang") {
      response.writeHead(200).write("pending");
      return;
    }
    response.writeHead(503).end("private response");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const url = `http://127.0.0.1:${server.address().port}`;
    assert.equal(
      await hostStatus(url, "fixture.invalid:3000", {
        signal: globalThis.AbortSignal.timeout(700),
      }),
      503,
    );
    assert.equal(host, "fixture.invalid:3000");
    assert.equal(
      await hostStatus(url, "fixture.invalid:3000", {
        signal: globalThis.AbortSignal.timeout(700),
        connectionClose: true,
      }),
      503,
    );
    assert.equal(connection, "close");
    await assert.rejects(
      hostStatus(url + "/hang", "fixture.invalid:3000", {
        signal: globalThis.AbortSignal.timeout(30),
      }),
      { name: "AbortError" },
    );
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});

for (const target of ["direct", "proxy"])
  test(`${target} diagnostic does not keep a closing generation alive`, async () => {
    const { spawn } = await import("node:child_process");
    const { setTimeout: pause } = await import("node:timers/promises");
    const { terminateChildProcess } = await import("./browser-teardown.mjs");
    const source = `const http=require('node:http');let held;const server=http.createServer((req,res)=>{held=res;process.send({event:'held',connection:req.headers.connection});});server.listen(0,'127.0.0.1',()=>process.send({event:'ready',port:server.address().port}));process.on('SIGTERM',()=>{server.close(()=>process.exit(0));process.send({event:'closing',listening:server.listening});});process.on('message',m=>{if(m==='release'&&held){held.setHeader('content-type','application/json');held.end(JSON.stringify({checks:{database:true,storage:true}}));}});`;
    const child = spawn(process.execPath, ["-e", source], {
      stdio: ["ignore", "ignore", "ignore", "ipc"],
    });
    const events = [];
    child.on("message", (event) => events.push(event));
    const until = async (event) => {
      const deadline = Date.now() + 3000;
      while (!events.some((e) => e.event === event) && Date.now() < deadline)
        await pause(10);
      assert.ok(
        events.some((e) => e.event === event),
        "controlled HTTP fixture must reach " + event,
      );
      return events.find((e) => e.event === event);
    };
    let pending;
    try {
      const { port } = await until("ready");
      const base = `http://127.0.0.1:${port}`;
      pending = observeDevelopmentHealth(target, base, base).catch(() => null);
      const held = await until("held");
      assert.equal(
        held.connection,
        "close",
        "observer must not retain a keepalive connection",
      );
      child.kill("SIGTERM");
      assert.equal((await until("closing")).listening, false);
      child.send("release");
      assert.equal(
        (await pending)?.status,
        200,
        "already accepted request completes once",
      );
      const deadline = Date.now() + 1000;
      while (child.exitCode === null && Date.now() < deadline) await pause(10);
      assert.equal(
        child.exitCode,
        0,
        "closing child must exit without forced termination",
      );
      await assert.rejects(observeDevelopmentHealth(target, base, base));
    } finally {
      if (child.connected) child.send("release");
      await pending;
      const result = await terminateChildProcess(child);
      assert.equal(result.exited, true);
    }
  });
