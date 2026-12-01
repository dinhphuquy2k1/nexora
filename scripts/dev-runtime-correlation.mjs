import {
  readdirSync,
  statSync,
  openSync,
  writeSync,
  closeSync,
  readFileSync,
  existsSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { Resolver } from "node:dns/promises";
import { hostStatus } from "./smoke-checks.mjs";
import { clearTimeout } from "node:timers";
import { stripVTControlCharacters } from "node:util";
import { setTimeout as delay } from "node:timers/promises";
import { observeDevelopmentRuntime } from "./dev-runtime-environment-probe.mjs";
import { terminateChildProcess } from "./browser-teardown.mjs";
const { fetch, AbortSignal, TextDecoder } = globalThis;

/** Read-only diagnostic transport; original security requests use their own owner. */
export async function observeDevelopmentHealth(target, endpoint, origin) {
  if (target === "proxy")
    return {
      target,
      status: await hostStatus(
        endpoint + "/api/health/ready",
        new URL(origin).host,
        { signal: AbortSignal.timeout(700), connectionClose: true },
      ),
      database: null,
      storage: null,
    };
  const response = await fetch(endpoint + "/api/health/ready", {
    headers: { connection: "close" },
    signal: AbortSignal.timeout(700),
  });
  const body = await response.json().catch(() => null);
  return {
    target,
    status: response.status,
    database:
      typeof body?.checks?.database === "boolean" ? body.checks.database : null,
    storage:
      typeof body?.checks?.storage === "boolean" ? body.checks.storage : null,
  };
}

/** Parse only closed public lifecycle categories, never arbitrary log text. */
export function parseDevelopmentCompilerLine(raw) {
  if (typeof raw !== "string" || raw.length > 8192) return null;
  const line = stripVTControlCharacters(raw);
  const stamp = line.match(/\b[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+Z\b/)?.[0];
  const compiler = line.match(/\[nexora-compiler:(api|shared|database)\]/)?.[1];
  const task = line.match(/@nexora\/(api|shared|database):dev:/)?.[1];
  let event = null;
  if (
    (compiler || task) &&
    /Starting compilation in watch mode|Starting incremental compilation/.test(
      line,
    )
  )
    event = "compile_start";
  const errors =
    compiler || task
      ? line.match(/Found ([0-9]+) errors?\. Watching for file changes/)
      : null;
  if (errors)
    event = Number(errors[1]) === 0 ? "compile_success" : "compile_failure";
  if (task === "api" && /Restarting ['"]dist\/main\.js['"]/.test(line))
    event = "node_watch_restart";
  if (task === "api" && /Failed running ['"]dist\/main\.js['"]/.test(line))
    event = "node_run_failed";
  if (task === "api" && /"event":"started"/.test(line)) event = "api_started";
  if (task === "api" && /"event":"startup_failed"/.test(line))
    event = "api_startup_failed";
  let category = compiler ?? task;
  if (/Restarting ['"]apps\/api\/dist\/worker\/main\.js['"]/.test(line)) {
    event = "node_watch_restart";
    category = "worker";
  }
  if (!event) return null;
  return { event, category, timestamp: stamp ?? null };
}

/** Inspect a bounded clone on failure, leaving the single security assertion unchanged. */
export async function classifyDevelopmentHttpFailure(response) {
  const result = {
    status: Number.isInteger(response?.status) ? response.status : null,
    json: false,
    apiEnvelope: false,
    code: "UNAVAILABLE",
  };
  let reader, timer;
  try {
    result.json = (response.headers.get("content-type") ?? "").includes(
      "application/json",
    );
    if (!result.json || !response.clone) return result;
    reader = response.clone().body?.getReader();
    if (!reader) return result;
    const read = async () => {
      let size = 0,
        text = "";
      const decoder = new TextDecoder();
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 4096) return null;
        text += decoder.decode(value, { stream: true });
      }
      return text + decoder.decode();
    };
    const text = await Promise.race([
      read(),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve(null), 700);
      }),
    ]);
    if (text === null) return result;
    const body = JSON.parse(text);
    result.apiEnvelope =
      typeof body?.code === "string" &&
      typeof body?.message === "string" &&
      typeof body?.requestId === "string";
    result.code = body?.code === "INTERNAL_ERROR" ? "INTERNAL_ERROR" : "OTHER";
  } catch {
    /* No body, URL, headers or error message escapes. */
  } finally {
    clearTimeout(timer);
    void reader?.cancel().catch(() => {});
  }
  return result;
}

export function observeDevelopmentOutputs(
  previous = new Map(),
  directories = [
    ["api", "apps/api/dist"],
    ["shared", "packages/shared/dist"],
    ["database", "packages/database/dist"],
  ],
  fsOps = { readdirSync, statSync },
) {
  const next = new Map(),
    events = [];
  let visited = 0,
    dropped = 0;
  for (const [category, root] of directories) {
    let changed = 0,
      files = 0,
      latestMtimeMs = 0,
      available = true;
    function walk(path) {
      for (const entry of fsOps.readdirSync(path, { withFileTypes: true })) {
        if (++visited > 4000) {
          dropped++;
          continue;
        }
        const name = path + "/" + entry.name;
        if (entry.isDirectory()) walk(name);
        else if (entry.isFile() && /\.(?:js|json)$/.test(entry.name)) {
          const time = fsOps.statSync(name).mtimeMs;
          next.set(name, time);
          files++;
          latestMtimeMs = Math.max(latestMtimeMs, time);
          if (previous.size && previous.get(name) !== time) changed++;
        }
      }
    }
    try {
      walk(root);
    } catch {
      available = false;
    }
    events.push({ category, changed, files, latestMtimeMs, available });
  }
  return { next, events, dropped };
}

const eventNames = new Set([
  "trace_start",
  "trace_summary",
  "process_snapshot",
  "output_write",
  "health_snapshot",
  "compile_start",
  "compile_success",
  "compile_failure",
  "node_watch_restart",
  "node_run_failed",
  "api_started",
  "api_startup_failed",
  "log_observer_unavailable",
  "log_observer_closed",
  "log_observer_cleanup",
  "process_observer_unavailable",
]);
const timestamp = (value) =>
  typeof value === "string" &&
  /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+Z$/.test(value)
    ? value
    : null;
const count = (value) =>
  Number.isSafeInteger(value) && value >= 0 ? value : null;
const category = (value) =>
  ["api", "shared", "database", "worker", "other"].includes(value)
    ? value
    : "other";
/** Closed reserialization boundary, also applied before reporting private collector files. */
export function formatDevelopmentTraceRecord(input) {
  if (!input || !eventNames.has(input.event)) return null;
  const out = { event: input.event, observedAt: timestamp(input.observedAt) };
  if (input.event === "process_snapshot") {
    const identities = (rows, kind) =>
      Array.isArray(rows)
        ? rows.slice(0, kind === "writer" ? 8 : 4).map((row) => ({
            pid: count(row.pid),
            startTicks:
              typeof row.startTicks === "string" &&
              /^[0-9]+$/.test(row.startTicks)
                ? row.startTicks
                : null,
            ...(kind === "serving" ? { listener: row.listener === true } : {}),
            ...(kind === "writer" ? { category: category(row.category) } : {}),
          }))
        : [];
    Object.assign(out, {
      serving: identities(input.serving, "serving"),
      supervisors: identities(input.supervisors, "supervisor"),
      writers: identities(input.writers, "writer"),
      listenerCount: count(input.listenerCount),
      unavailable: count(input.unavailable),
      dropped: count(input.dropped),
    });
  } else if (input.event === "health_snapshot") {
    out.results = Array.isArray(input.results)
      ? input.results.slice(0, 2).map((r) => ({
          target: r.target === "direct" ? "direct" : "proxy",
          status:
            Number.isInteger(r.status) && r.status >= 100 && r.status <= 599
              ? r.status
              : null,
          database: typeof r.database === "boolean" ? r.database : null,
          storage: typeof r.storage === "boolean" ? r.storage : null,
        }))
      : [];
  } else if (input.event === "output_write")
    Object.assign(out, {
      category: category(input.category),
      changed: count(input.changed),
      files: count(input.files),
      latestMtimeMs: Number.isFinite(input.latestMtimeMs)
        ? input.latestMtimeMs
        : null,
      available: input.available === true,
    });
  else if (input.event === "trace_start")
    Object.assign(out, {
      mode: input.mode === "sample" ? "sample" : "logs",
      phase: ["restart", "recreate"].includes(input.phase)
        ? input.phase
        : "unavailable",
    });
  else if (input.event === "trace_summary")
    Object.assign(out, {
      records: count(input.records),
      dropped: count(input.dropped),
    });
  else if (input.event === "log_observer_closed")
    out.exitCode = count(input.exitCode);
  else if (input.event === "log_observer_cleanup")
    out.exited = input.exited === true;
  else if (
    input.event.startsWith("compile_") ||
    input.event.startsWith("node_") ||
    input.event.startsWith("api_")
  )
    Object.assign(out, {
      category: category(input.category),
      timestamp: timestamp(input.timestamp),
    });
  return out;
}

export function createDevelopmentTraceWriter(write, limit = 200) {
  let records = 0,
    dropped = 0;
  return {
    emit(record) {
      const safe = formatDevelopmentTraceRecord(record);
      if (!safe || records >= limit) {
        dropped++;
        return;
      }
      records++;
      write(JSON.stringify(safe) + "\n");
    },
    finish() {
      write(
        JSON.stringify({ event: "trace_summary", records, dropped }) + "\n",
      );
    },
  };
}

async function run() {
  const [mode, path, origin, phase, option] = process.argv.slice(2);
  if (mode === "stop") {
    writeFileSync(path + ".stop", "", { mode: 0o600 });
    const deadline = Date.now() + 2500;
    while (Date.now() < deadline) {
      try {
        if (
          readFileSync(path, "utf8")
            .trim()
            .split("\n")
            .some((line) => JSON.parse(line).event === "trace_summary")
        )
          return;
      } catch {
        /* Partial final line or unavailable sampler. */
      }
      await delay(50);
    }
    throw Error("DEV_RUNTIME_TRACE_STOP_UNAVAILABLE");
  }
  if (mode === "attach") {
    const args = ["compose", "-f", "compose.yml", "-f", "compose.dev.yml"];
    if (process.env.NEXORA_COMPOSE_OVERRIDE)
      args.push("-f", process.env.NEXORA_COMPOSE_OVERRIDE);
    let stopped = false,
      child;
    const stop = () => {
      stopped = true;
    };
    process.once("SIGTERM", stop);
    process.once("SIGINT", stop);
    const command = async (extra) => {
      child = spawn("docker", [...args, ...extra], {
        stdio: ["ignore", "pipe", "ignore"],
      });
      let output = "",
        closed = false,
        status = null;
      child.stdout.on("data", (chunk) => {
        if (output.length < 256)
          output += chunk.toString().slice(0, 256 - output.length);
      });
      child.on("error", () => {
        closed = true;
      });
      child.on("close", (code) => {
        closed = true;
        status = code;
      });
      try {
        while (!closed && !stopped) await delay(50);
      } finally {
        await terminateChildProcess(child);
      }
      return { output: output.trim(), status };
    };
    try {
      const deadline = Date.now() + 180000;
      while (!stopped && Date.now() < deadline) {
        const identity = await command(["ps", "-a", "-q", "api"]);
        if (
          /^[a-f0-9]{12,64}$/.test(identity.output) &&
          identity.output !== option
        ) {
          const result = await command([
            "exec",
            "-T",
            "api",
            "sh",
            "/workspace/scripts/dev-entrypoint.sh",
            "node",
            "scripts/dev-runtime-correlation.mjs",
            "sample",
            path,
            origin,
            phase,
          ]);
          if (result.status === 0) return;
        }
        await delay(100);
      }
    } finally {
      process.removeListener("SIGTERM", stop);
      process.removeListener("SIGINT", stop);
    }
    return;
  }
  if (mode === "report") {
    const bytes = readFileSync(path);
    if (bytes.byteLength > 512000) throw Error("DEV_RUNTIME_TRACE_LIMIT");
    let records = 0,
      invalid = 0,
      complete = false;
    for (const line of bytes.toString().split("\n").filter(Boolean)) {
      try {
        const safe = formatDevelopmentTraceRecord(JSON.parse(line));
        if (!safe || ++records > 201) {
          invalid++;
          continue;
        }
        if (safe.event === "trace_summary") complete = true;
        console.log("DEV_RUNTIME_CORRELATION", JSON.stringify(safe));
      } catch {
        invalid++;
      }
    }
    console.log(
      "DEV_RUNTIME_CORRELATION_SUMMARY",
      JSON.stringify({ records, invalid, complete }),
    );
    return;
  }
  if (!["logs", "sample"].includes(mode) || !path)
    throw Error("DEV_RUNTIME_TRACE_ARGUMENTS");
  const fd = openSync(path, "wx", 0o600),
    writer = createDevelopmentTraceWriter((line) => writeSync(fd, line));
  let stopped = false;
  const stop = () => {
    stopped = true;
  };
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
  const emit = (record) =>
    writer.emit({ observedAt: new Date().toISOString(), ...record });
  emit({
    event: "trace_start",
    mode,
    phase: ["restart", "recreate"].includes(phase) ? phase : "unavailable",
  });
  try {
    if (mode === "logs") {
      const args = ["compose", "-f", "compose.yml", "-f", "compose.dev.yml"];
      if (process.env.NEXORA_COMPOSE_OVERRIDE)
        args.push("-f", process.env.NEXORA_COMPOSE_OVERRIDE);
      args.push(
        "logs",
        ...(option === "snapshot" ? [] : ["--follow"]),
        "--no-color",
        "--timestamps",
        "--since",
        origin,
        "api",
        "sync-worker",
      );
      const child = spawn("docker", args, {
        stdio: ["ignore", "pipe", "ignore"],
      });
      let buffer = "";
      child.on("error", () => {
        emit({ event: "log_observer_unavailable" });
        stopped = true;
      });
      child.on("close", (code) => {
        emit({ event: "log_observer_closed", exitCode: code });
        stopped = true;
      });
      child.stdout.on("data", (chunk) => {
        buffer += chunk.toString();
        let index;
        while ((index = buffer.indexOf("\n")) !== -1) {
          const line = buffer.slice(0, index);
          buffer = buffer.slice(index + 1);
          const event = parseDevelopmentCompilerLine(line);
          if (event) emit(event);
        }
        if (buffer.length > 8192) buffer = "";
      });
      const deadline = Date.now() + (option === "snapshot" ? 5000 : 180000);
      try {
        while (!stopped && Date.now() < deadline) await delay(100);
      } finally {
        const result = await terminateChildProcess(child);
        emit({ event: "log_observer_cleanup", exited: result.exited });
      }
    } else {
      let prior = "",
        outputs = new Map();
      const deadline = Date.now() + 45000;
      let healthAt = 0;
      while (!stopped && !existsSync(path + ".stop") && Date.now() < deadline) {
        try {
          const state = observeDevelopmentRuntime();
          const serial = JSON.stringify(state);
          if (serial !== prior) {
            emit({ event: "process_snapshot", ...state });
            prior = serial;
          }
          const files = observeDevelopmentOutputs(outputs);
          outputs = files.next;
          for (const file of files.events)
            if (file.changed) emit({ event: "output_write", ...file });
          if (Date.now() - healthAt >= 1000) {
            healthAt = Date.now();
            const requests = [
              ["direct", "http://127.0.0.1:4000"],
              ["proxy", "http://web:3000"],
            ];
            const results = await Promise.all(
              requests.map(async ([target, base]) => {
                try {
                  // Cancellable c-ares lookup avoids an unbounded libuv getaddrinfo
                  // handle after a diagnostic fetch is aborted outside Docker.
                  let endpoint = base;
                  if (target === "proxy") {
                    const resolver = new Resolver({ timeout: 500, tries: 1 });
                    const timer = setTimeout(() => resolver.cancel(), 700);
                    try {
                      const addresses = await resolver.resolve4("web");
                      endpoint = `http://${addresses[0]}:3000`;
                    } finally {
                      clearTimeout(timer);
                    }
                  }
                  return await observeDevelopmentHealth(
                    target,
                    endpoint,
                    origin,
                  );
                } catch {
                  return {
                    target,
                    status: null,
                    database: null,
                    storage: null,
                  };
                }
              }),
            );
            emit({ event: "health_snapshot", results });
          }
        } catch {
          emit({ event: "process_observer_unavailable" });
        }
        await delay(250);
      }
    }
  } finally {
    writer.finish();
    closeSync(fd);
    process.removeListener("SIGTERM", stop);
    process.removeListener("SIGINT", stop);
  }
  // A completed standalone sampler must not outlive its phase on fetch DNS handles.
  if (mode === "sample") process.exit(0);
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  run().catch(() => {
    console.error("DEV_RUNTIME_TRACE_UNAVAILABLE");
    process.exitCode = 1;
  });
