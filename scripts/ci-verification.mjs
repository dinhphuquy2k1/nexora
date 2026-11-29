import { readFile, writeFile, readdir, appendFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const isSha = (value) =>
  typeof value === "string" && /^[a-f0-9]{40}$/.test(value);
const safePath = (value) =>
  typeof value === "string" &&
  /^[\w./-]+$/.test(value) &&
  !value.startsWith("/") &&
  !value.split("/").includes("..");
export function parseChanges(raw) {
  const fields = raw.split("\0");
  if (fields.pop() !== "") throw Error("Incomplete changed-file data");
  const changes = [];
  while (fields.length) {
    const status = fields.shift();
    if (!/^(A|M|D|T|R\d+|C\d+)$/.test(status))
      throw Error("Unknown file status");
    const oldPath = /^[RC]/.test(status) ? fields.shift() : undefined;
    const path = fields.shift();
    if (!path || (oldPath !== undefined && !oldPath))
      throw Error("Incomplete rename");
    changes.push({
      status,
      ...(oldPath === undefined ? {} : { oldPath }),
      path,
    });
  }
  return changes;
}
export function verificationPlan(input) {
  const scopes = new Set(["governance"]),
    affected = new Set(),
    reasons = [],
    fallback = [];
  if (![input.base, input.head, input.checkout].every(isSha))
    fallback.push("Missing source identity");
  if (!input.complete) fallback.push("Incomplete changed-file data");
  const graph = input.graph ?? {};
  const names = Object.keys(graph);
  if (
    !names.length ||
    names.some(
      (name) =>
        !Array.isArray(graph[name]) ||
        graph[name].some((d) => !names.includes(d)),
    )
  )
    fallback.push("Invalid workspace graph");
  // A cycle cannot provide a trustworthy downstream impact closure.
  function visit(name, stack = new Set()) {
    if (stack.has(name)) return false;
    return graph[name].every((dep) => visit(dep, new Set([...stack, name])));
  }
  if (
    !fallback.includes("Invalid workspace graph") &&
    names.some((name) => !visit(name))
  )
    fallback.push("Invalid workspace graph");
  for (const change of input.changes ?? []) {
    if (!/^(A|M|D|T|R\d+|C\d+)$/.test(change.status))
      fallback.push("Unknown file status");
    for (const path of [change.oldPath, change.path].filter(
      (p) => p !== undefined,
    )) {
      if (!safePath(path)) {
        fallback.push("Invalid file path");
        continue;
      }
      let scope;
      if (/^docs\/.*\.md$/.test(path) || /^(README|AGENTS)\.md$/.test(path))
        scope = "documentation";
      else if (/^apps\/web\//.test(path)) scope = "frontend";
      else if (/^apps\/api\//.test(path)) scope = "backend";
      else if (/^packages\/database\//.test(path)) scope = "database";
      else if (/^packages\/(sdk|ui)\//.test(path)) scope = "frontend";
      else scope = "full";
      scopes.add(scope);
      const match = path.match(/^(?:apps|packages)\/([^/]+)\//);
      if (match) {
        if (names.includes(match[1])) affected.add(match[1]);
        else fallback.push("Unknown workspace");
      }
      if (/identity|mfa|security|\.env/.test(path)) scopes.add("security");
      if (/sync|carrier|uniship|shipment/.test(path))
        scopes.add("sync-carrier");
      if (/prisma|migration/.test(path)) {
        scopes.add("database");
        scopes.add("backend");
        scopes.add("release-operations");
      }
      if (/contract|openapi|sdk/.test(path)) scopes.add("contracts");
      if (
        /(^|\/)Dockerfile[^/]*$/.test(path) ||
        /^apps\/web\/(next\.config|middleware|proxy)/.test(path)
      )
        scopes.add("full");
      if (/package\.json$/.test(path) || /^packages\/shared\//.test(path))
        scopes.add("full");
      reasons.push(`${scope}: ${path}`);
    }
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const name of names)
      if (
        !affected.has(name) &&
        Array.isArray(graph[name]) &&
        graph[name].some((d) => affected.has(d))
      ) {
        affected.add(name);
        changed = true;
      }
  }
  if (fallback.length) scopes.add("full");
  return {
    mode: "advisory",
    mandatoryFull: true,
    source: {
      pr: input.pr ?? null,
      event: input.event,
      base: input.base ?? null,
      head: input.head ?? null,
      checkout: input.checkout ?? null,
    },
    scopes: [...scopes].sort(),
    affectedPackages: [...affected].sort(),
    selectedSuites: scopes.has("full") ? ["full"] : [...scopes].sort(),
    reasons,
    fallbackReasons: [...new Set(fallback)],
    requiredChecks: [
      "docker-foundation",
      "Preflight Governance & Duplication Check",
      "sync-postgres when triggered",
    ],
  };
}
export function gateAccepted(needs, mandatory, checkout) {
  return (
    isSha(checkout) &&
    mandatory.length > 0 &&
    mandatory.every(
      (name) =>
        needs[name]?.result === "success" &&
        needs[name]?.outputs?.checkout === checkout,
    )
  );
}

async function workspaceGraph() {
  const manifests = [];
  for (const root of ["apps", "packages"])
    for (const entry of await readdir(root, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      manifests.push(
        JSON.parse(
          await readFile(`${root}/${entry.name}/package.json`, "utf8"),
        ),
      );
    }
  return Object.fromEntries(
    manifests.map((m) => [
      m.name.replace("@nexora/", ""),
      Object.keys({ ...m.dependencies, ...m.devDependencies })
        .filter((d) => d.startsWith("@nexora/"))
        .map((d) => d.replace("@nexora/", "")),
    ]),
  );
}
async function main() {
  if (process.argv[2] === "gate") {
    const needs = JSON.parse(process.env.CI_NEEDS);
    const sequential = process.env.CI_SEQUENTIAL === "true";
    const required = sequential
      ? ["sequential-foundation"]
      : ["fast-static", "development-quality", "release-operations"];
    if (!gateAccepted(needs, required, process.env.GITHUB_SHA))
      throw Error("Mandatory Foundation result/source rejected");
    console.log(
      "Foundation gate PASS: native mandatory outcomes and checkout identities verified",
    );
    return;
  }
  const checkout = execFileSync("git", ["rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim();
  const event = JSON.parse(
    await readFile(process.env.GITHUB_EVENT_PATH, "utf8"),
  );
  const base = event.pull_request?.base?.sha ?? event.before;
  const head = event.pull_request?.head?.sha ?? process.env.GITHUB_SHA;
  let changes = [],
    graph = {},
    complete = false;
  try {
    graph = await workspaceGraph();
    if (!isSha(base) || !isSha(head)) throw Error("Missing base");
    const mergeBase = execFileSync("git", ["merge-base", base, head], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    changes = parseChanges(
      execFileSync(
        "git",
        ["diff", "--name-status", "-z", "--find-renames", mergeBase, head],
        { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 },
      ),
    );
    complete = true;
  } catch {
    /* Advisory uncertainty never disables canonical full verification. */
  }
  const plan = verificationPlan({
    event: process.env.GITHUB_EVENT_NAME,
    pr: event.number,
    base,
    head,
    checkout,
    graph,
    changes,
    complete,
  });
  await writeFile(
    process.argv[3] ?? "artifacts/verification-plan.json",
    JSON.stringify(plan, null, 2),
  );
  if (process.env.GITHUB_STEP_SUMMARY)
    await appendFile(
      process.env.GITHUB_STEP_SUMMARY,
      `\n### Advisory verification plan\n\nFull Foundation remains mandatory. Scopes: ${plan.scopes.join(", ")}. Fallback: ${plan.fallbackReasons.join(", ") || "none"}.\n`,
    );
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch(() => {
    console.error("CI_VERIFICATION_FAILED");
    process.exitCode = 1;
  });
