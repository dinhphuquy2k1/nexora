import { spawn } from "node:child_process";
import { mkdir, appendFile, readFile } from "node:fs/promises";
import { dirname } from "node:path";

const file = process.env.CI_TIMING_FILE ?? "artifacts/ci/timing.jsonl";
if (process.argv[2] === "summary") {
  const steps = JSON.parse(process.env.CI_STEPS ?? "{}");
  const identities = ["CI_SOURCE_HEAD", "GITHUB_SHA", "CI_BASE_SHA"].map(
    (key) =>
      /^[a-f0-9]{40}$/.test(process.env[key] ?? "")
        ? process.env[key]
        : "UNAVAILABLE",
  );
  let timings = [];
  try {
    timings = (await readFile(file, "utf8"))
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
  } catch {
    /* Prerequisite failure may precede timings. */
  }
  const clean = (value) =>
    typeof value === "string" && /^[\w .:/()-]{1,160}$/.test(value)
      ? value
      : "UNAVAILABLE";
  const lines = [
    "## CI execution receipt",
    "",
    `Job: ${clean(process.env.GITHUB_JOB)}`,
    `Source HEAD: ${identities[0]}`,
    `Actual checkout: ${identities[1]}`,
    `Base: ${identities[2]}`,
    `Run/attempt: ${clean(process.env.GITHUB_RUN_ID)}/${clean(process.env.GITHUB_RUN_ATTEMPT)}`,
    "",
    "| Step | Native outcome |",
    "| --- | --- |",
  ];
  for (const [name, step] of Object.entries(steps))
    lines.push(`| ${clean(name)} | ${clean(step.outcome ?? "NOT RUN")} |`);
  const failures = Object.entries(steps)
    .filter(([, step]) => step.outcome === "failure")
    .map(([name]) => clean(name));
  lines.push(
    "",
    `Failing steps: ${failures.join(", ") || "none observed"}. Failure category: ${failures.length ? "UNCLASSIFIED (consult fixed diagnostics)" : "none observed"}.`,
  );
  lines.push(
    "",
    "| Timed phase | Result | Milliseconds |",
    "| --- | --- | ---: |",
  );
  for (const row of timings)
    lines.push(
      `| ${clean(row.label)} | ${clean(row.result)} | ${Number.isFinite(row.elapsedMs) ? row.elapsedMs : "UNAVAILABLE"} |`,
    );
  lines.push(
    "",
    `Cache: ${clean(process.env.CI_CACHE_STATE ?? "NOT OBSERVED")}. Test count: not aggregated; consult executed test-runner output.`,
    "Artifact contracts are lane-owned; artifact existence does not establish PASS.",
    "",
  );
  const artifacts = {
    "development-quality":
      "pager-filter-browser-evidence, ci-development-quality",
    "release-operations":
      "m1-browser-evidence, customer-ui-evidence, retail-m3-browser-evidence, account-menu-evidence, carrier-ui-browser-evidence, public-https-diagnostics (failure), ci-release-operations",
    "fast-static": "ci-fast-static",
  };
  lines.push(
    `Expected artifact references (creation status is independent): ${artifacts[process.env.GITHUB_JOB] ?? "consult workflow"}.\n`,
  );
  if (process.env.GITHUB_STEP_SUMMARY)
    await appendFile(process.env.GITHUB_STEP_SUMMARY, lines.join("\n"));
} else {
  const [label, command, ...args] = process.argv.slice(2);
  if (!/^[a-z][a-z0-9-]{0,63}$/.test(label ?? "") || !command)
    throw Error("Invalid CI phase");
  const started = Date.now();
  const child = spawn(command, args, { stdio: "inherit" });
  for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"])
    process.on(signal, () => child.kill(signal));
  let error = false;
  child.on("error", () => {
    error = true;
  });
  child.on("close", async (code, signal) => {
    const exitCode = error || signal ? 1 : (code ?? 1);
    const row = {
      label,
      startedAt: new Date(started).toISOString(),
      elapsedMs: Date.now() - started,
      exitCode,
      result: exitCode === 0 ? "PASS" : "FAIL",
    };
    try {
      await mkdir(dirname(file), { recursive: true });
      await appendFile(file, `${JSON.stringify(row)}\n`);
    } catch {
      process.exitCode = 1;
      return;
    }
    console.log("CI_PHASE_TIMING", JSON.stringify(row));
    process.exitCode = exitCode;
  });
}
