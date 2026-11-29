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
  if (typeof raw !== "string") throw Error("Incomplete changed-file data");
  const fields = raw.split("\0");
  if (fields.pop() !== "") throw Error("Incomplete changed-file data");
  const changes = [];
  while (fields.length) {
    const status = fields.shift();
    if (!validStatus(status)) throw Error("Unknown file status");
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
const record = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const validStatus = (value) =>
  typeof value === "string" &&
  (/^[AMDT]$/.test(value) ||
    (/^[RC]\d{1,3}$/.test(value) && Number(value.slice(1)) <= 100));
const packageSuites = Object.freeze({
  api: ["backend"],
  web: ["frontend"],
  database: ["database"],
  sdk: ["contracts"],
  ui: ["frontend"],
  shared: ["full"],
});
function validGraph(graph) {
  if (!record(graph) || !Object.keys(graph).length) return false;
  const names = Object.keys(graph);
  if (
    names.some(
      (name) =>
        !/^[a-z][a-z0-9-]*$/.test(name) ||
        !Array.isArray(graph[name]) ||
        graph[name].some(
          (d) => typeof d !== "string" || !Object.hasOwn(graph, d),
        ),
    )
  )
    return false;
  const visiting = new Set(),
    visited = new Set();
  function visit(name) {
    if (visiting.has(name)) return false;
    if (visited.has(name)) return true;
    visiting.add(name);
    if (!graph[name].every(visit)) return false;
    visiting.delete(name);
    visited.add(name);
    return true;
  }
  return names.every(visit);
}
export function workspaceGraphFromManifests(manifests) {
  if (!Array.isArray(manifests) || !manifests.length)
    throw Error("Invalid workspace manifests");
  const graph = {};
  for (const manifest of manifests) {
    if (
      !record(manifest) ||
      typeof manifest.name !== "string" ||
      !/^@nexora\/[a-z][a-z0-9-]*$/.test(manifest.name)
    )
      throw Error("Invalid workspace name");
    const name = manifest.name.slice("@nexora/".length);
    if (Object.hasOwn(graph, name)) throw Error("Duplicate workspace name");
    const dependencies = new Set();
    for (const section of [
      "dependencies",
      "devDependencies",
      "peerDependencies",
      "optionalDependencies",
    ]) {
      if (manifest[section] === undefined) continue;
      if (!record(manifest[section])) throw Error("Invalid dependency section");
      for (const [dependency, version] of Object.entries(manifest[section])) {
        if (typeof version !== "string")
          throw Error("Invalid dependency version");
        if (dependency.startsWith("@nexora/"))
          dependencies.add(dependency.slice("@nexora/".length));
        else if (version.startsWith("workspace:"))
          throw Error("Unknown workspace dependency");
      }
    }
    graph[name] = [...dependencies].sort();
  }
  if (!validGraph(graph)) throw Error("Invalid workspace graph");
  return graph;
}
export function verificationPlan(rawInput) {
  const input = record(rawInput) ? rawInput : {};
  const scopes = new Set(["governance"]),
    affected = new Set(),
    reasons = new Set(),
    fallback = new Set();
  if (![input.base, input.head, input.checkout].every(isSha))
    fallback.add("Missing source identity");
  if (!input.complete) fallback.add("Incomplete changed-file data");
  const graph = validGraph(input.graph) ? input.graph : null;
  if (!graph) fallback.add("Invalid workspace graph");
  if (!Array.isArray(input.changes) || !input.changes.length)
    fallback.add("Empty or invalid changed-file data");
  for (const change of Array.isArray(input.changes) ? input.changes : []) {
    if (
      !record(change) ||
      !validStatus(change.status) ||
      !safePath(change.path) ||
      (/^[RC]/.test(change.status) && !safePath(change.oldPath)) ||
      (!/^[RC]/.test(change.status) && change.oldPath !== undefined)
    ) {
      fallback.add("Malformed changed-file record");
      continue;
    }
    for (const path of [change.oldPath, change.path].filter(
      (p) => p !== undefined,
    )) {
      let scope;
      if (/^docs\/.*\.md$/.test(path) || /^(README|AGENTS)\.md$/.test(path))
        scope = "documentation";
      else if (/^apps\/web\//.test(path)) scope = "frontend";
      else if (/^apps\/api\//.test(path)) scope = "backend";
      else if (/^packages\/database\//.test(path)) scope = "database";
      else if (/^packages\/(sdk|ui)\//.test(path)) scope = "frontend";
      else scope = "full";
      scopes.add(scope);
      reasons.add(`${scope}: ${path}`);
      const match = path.match(/^(?:apps|packages)\/([^/]+)\//);
      if (match) {
        if (graph && Object.hasOwn(graph, match[1])) affected.add(match[1]);
        else fallback.add("Unknown workspace");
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
        /^apps\/web\/(next\.config|middleware|proxy)/.test(path) ||
        /package\.json$/.test(path) ||
        /^packages\/shared\//.test(path)
      )
        scopes.add("full");
    }
  }
  if (graph) {
    let changed = true;
    while (changed) {
      changed = false;
      for (const [name, deps] of Object.entries(graph))
        if (!affected.has(name) && deps.some((d) => affected.has(d))) {
          affected.add(name);
          changed = true;
        }
    }
  }
  const selected = new Set(scopes);
  for (const name of affected) {
    if (!Object.hasOwn(packageSuites, name)) {
      fallback.add("Unmapped workspace");
      continue;
    }
    for (const suite of packageSuites[name]) {
      selected.add(suite);
      reasons.add(`${suite}: affected package ${name}`);
    }
  }
  if (scopes.has("security"))
    for (const suite of [
      "backend",
      "frontend",
      "release-operations",
      "development-runtime",
    ]) {
      selected.add(suite);
      reasons.add(`${suite}: security scope`);
    }
  if (fallback.size) {
    scopes.add("full");
    selected.add("full");
  }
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
    selectedSuites: selected.has("full") ? ["full"] : [...selected].sort(),
    reasons: [...reasons].sort(),
    fallbackReasons: [...fallback].sort(),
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
  return workspaceGraphFromManifests(manifests);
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
