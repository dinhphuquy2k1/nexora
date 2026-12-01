import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";

const system = {
  ...ts.sys,
  writeFile(file, text, writeByteOrderMark) {
    const bytes = Buffer.from(writeByteOrderMark ? "\uFEFF" + text : text);
    try {
      // Shared dist is watched by the independently running Worker as well as API.
      if (bytes.equals(readFileSync(file))) return;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    ts.sys.writeFile(file, text, writeByteOrderMark);
  },
};

const diagnosticHost = {
  getCurrentDirectory: system.getCurrentDirectory,
  getCanonicalFileName: (file) => file,
  getNewLine: () => system.newLine,
};

const projects = [
  ["shared", "../../packages/shared/tsconfig.json"],
  ["database", "../../packages/database/tsconfig.json"],
  ["api", "tsconfig.json"],
];

const watches = [];
const signals = ["SIGINT", "SIGTERM", "SIGHUP"];
let server;

function closeWatches() {
  for (const watch of watches.splice(0).reverse()) watch.close();
}

function shutdown(signal) {
  closeWatches();
  server?.kill(signal);
}

for (const signal of signals) process.on(signal, shutdown);

try {
  for (const [owner, config] of projects) {
    let initialErrors;
    const host = ts.createWatchCompilerHost(
      resolve(config),
      { noEmitOnError: true },
      system,
      ts.createEmitAndSemanticDiagnosticsBuilderProgram,
      (diagnostic) =>
        process.stderr.write(ts.formatDiagnostic(diagnostic, diagnosticHost)),
      (diagnostic, _newLine, _options, errorCount) => {
        console.log(
          `[nexora-compiler:${owner}] ${ts.flattenDiagnosticMessageText(diagnostic.messageText, system.newLine)}`,
        );
        initialErrors = errorCount;
      },
    );
    // createWatchProgram runs the first build synchronously and emits before reporting its result.
    watches.push(ts.createWatchProgram(host));
    if (initialErrors !== 0) throw new Error("DEV_INITIAL_COMPILATION_FAILED");
  }
  server = spawn(process.execPath, ["--watch", "dist/main.js"], {
    stdio: "inherit",
  });
  const [code, signal] = await once(server, "exit");
  process.exitCode = code ?? (signal ? 1 : 0);
} catch (error) {
  console.error(
    error.message === "DEV_INITIAL_COMPILATION_FAILED"
      ? error.message
      : "DEV_API_LIFECYCLE_FAILED",
  );
  process.exitCode = 1;
} finally {
  closeWatches();
  for (const signal of signals) process.removeListener(signal, shutdown);
}
