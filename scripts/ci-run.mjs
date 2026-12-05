import { spawn, execFileSync } from "node:child_process";
import { mkdir, appendFile, readFile } from "node:fs/promises";
import { dirname } from "node:path";

const file = process.env.CI_TIMING_FILE ?? "artifacts/ci/timing.jsonl";
if (process.argv[2] === "summary") {
  let steps = {},
    stepData = "available";
  try {
    const value = JSON.parse(process.env.CI_STEPS ?? "{}");
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw Error("Invalid steps");
    steps = value;
  } catch {
    stepData = "UNAVAILABLE";
  }
  const safeSha = (value) =>
    typeof value === "string" && /^[a-f0-9]{40}$/.test(value)
      ? value
      : "UNAVAILABLE";
  let checkout = "UNAVAILABLE";
  if (steps.checkout?.outcome === "success") {
    if (steps.provenance?.outcome === "success")
      checkout = safeSha(steps.provenance.outputs?.checkout);
    if (checkout === "UNAVAILABLE")
      try {
        checkout = safeSha(
          execFileSync("git", ["rev-parse", "HEAD"], {
            encoding: "utf8",
            stdio: ["ignore", "pipe", "ignore"],
          }).trim(),
        );
      } catch {
        /* Never substitute an expected SHA for unreadable Git. */
      }
  }
  const statuses = {
    success: "SUCCESS",
    failure: "FAILURE",
    cancelled: "CANCELLED",
  };
  const native = Object.hasOwn(statuses, process.env.CI_JOB_STATUS ?? "")
    ? statuses[process.env.CI_JOB_STATUS]
    : "STATUS UNAVAILABLE";
  const clean = (value) =>
    typeof value === "string" && /^[\w .:/()-]{1,160}$/.test(value)
      ? value
      : "UNAVAILABLE";
  const identifier = (value) =>
    /^\d{1,20}$/.test(value ?? "") ? value : "UNAVAILABLE";
  const observed = new Set(["success", "failure", "cancelled", "skipped"]);
  let timings = [],
    timingData = "available";
  try {
    const value = (await readFile(file, "utf8"))
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    if (
      value.some(
        (row) =>
          !row ||
          typeof row !== "object" ||
          !/^[a-z][a-z0-9-]{0,63}$/.test(row.label ?? "") ||
          !["PASS", "FAIL"].includes(row.result) ||
          !Number.isFinite(row.elapsedMs) ||
          row.elapsedMs < 0 ||
          !Number.isInteger(row.exitCode) ||
          row.exitCode < 0 ||
          row.exitCode > 255 ||
          typeof row.startedAt !== "string" ||
          !Number.isFinite(Date.parse(row.startedAt)),
      )
    )
      throw Error("Invalid timing data");
    timings = value;
  } catch {
    timingData = "UNAVAILABLE";
  }
  const failures = Object.entries(steps)
    .filter(([, step]) => step?.outcome === "failure")
    .map(([name]) => clean(name));
  let failedSteps = failures.join(", ") || "none observed";
  let category = failures.length
    ? "consult fixed diagnostics"
    : "none observed at summary generation";
  if (native === "FAILURE" && !failures.length) {
    failedSteps = "unidentified";
    category = "UNCLASSIFIED";
  }
  const lines = [
    "## CI execution receipt (summary snapshot)",
    "",
    `Native job status at summary generation: ${native}`,
    `Job: ${clean(process.env.GITHUB_JOB)}`,
    `Source HEAD: ${safeSha(process.env.CI_SOURCE_HEAD)}`,
    `Actual checkout: ${checkout}`,
    `Base: ${safeSha(process.env.CI_BASE_SHA)}`,
    `Run/attempt: ${identifier(process.env.GITHUB_RUN_ID)}/${identifier(process.env.GITHUB_RUN_ATTEMPT)}`,
    `Step data: ${stepData}`,
    "",
    "| Step | Native outcome |",
    "| --- | --- |",
  ];
  for (const [name, step] of Object.entries(steps))
    lines.push(
      `| ${clean(name)} | ${observed.has(step?.outcome) ? step.outcome : "UNAVAILABLE"} |`,
    );
  lines.push(
    "",
    `Failing steps: ${failedSteps}. Failure category: ${category}.`,
  );
  if (native === "SUCCESS" && failures.length)
    lines.push(
      "Inconsistency: native success with observed failed step outcomes; failures are retained above.",
    );
  lines.push(
    "",
    `Timing data: ${timingData}`,
    "| Timed phase | Result | Milliseconds |",
    "| --- | --- | ---: |",
  );
  for (const row of timings)
    lines.push(`| ${row.label} | ${row.result} | ${row.elapsedMs} |`);
  lines.push(
    "",
    `Cache: ${clean(process.env.CI_CACHE_STATE ?? "NOT OBSERVED")}. Test count: not aggregated; consult executed test-runner output.`,
    "Artifact contracts are lane-owned; artifact existence does not establish PASS.",
    "This is a snapshot before later uploads/post-actions; GitHub determines the final job conclusion.",
    "",
  );
  const artifacts = {
    "development-quality":
      "pager-filter-browser-evidence, searchable-combobox-browser-evidence, ci-development-quality",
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
