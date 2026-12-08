import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  readGitSourceIdentity,
  sha256File,
} from "./customer-assignment-modal-checks.mjs";

export const workspaceBuildReceipt = "artifacts/workspace-session/build.json";

export async function workspaceSourceIdentity(cwd = process.cwd()) {
  const identity = readGitSourceIdentity(cwd);
  if (!identity.dirtyWorktree) return identity;
  const git = (args) => execFileSync("git", args, { cwd });
  const digest = createHash("sha256").update(
    git(["diff", "--binary", "--no-ext-diff", "HEAD"]),
  );
  const untracked = git(["ls-files", "--others", "--exclude-standard", "-z"])
    .toString()
    .split("\0")
    .filter(Boolean);
  for (const file of untracked) {
    digest.update(JSON.stringify([file, await sha256File(resolve(cwd, file))]));
  }
  return { ...identity, dirtyDigest: digest.digest("hex") };
}

async function compiledWebIdentity(cwd) {
  const dist = resolve(cwd, "apps/web/.next");
  return {
    buildId: (await readFile(resolve(dist, "BUILD_ID"), "utf8")).trim(),
    requiredServerFiles: await sha256File(
      resolve(dist, "required-server-files.json"),
    ),
    appPathsManifest: await sha256File(
      resolve(dist, "server/app-paths-manifest.json"),
    ),
  };
}

export async function verifyWorkspaceBuild(cwd, source, apiOrigin) {
  const receipt = await readFile(
    resolve(cwd, workspaceBuildReceipt),
    "utf8",
  ).catch((error) => {
    if (error.code === "ENOENT" && !process.env.CI) return null;
    throw error;
  });
  if (receipt === null) return null;
  const build = JSON.parse(receipt);
  assert.deepEqual(
    build.source,
    source,
    "Workspace source changed after host Web build",
  );
  assert.equal(
    build.apiOrigin,
    apiOrigin,
    "Workspace build and probe origins differ",
  );
  assert.deepEqual(
    build.web,
    await compiledWebIdentity(cwd),
    "Workspace compiled output changed after host Web build",
  );
  return build;
}

async function main() {
  const cwd = process.cwd();
  const apiOrigin = process.env.API_INTERNAL_URL;
  assert.match(apiOrigin ?? "", /^http:\/\/127\.0\.0\.1:\d+$/);
  await mkdir("artifacts/workspace-session", { recursive: true });
  await rm(workspaceBuildReceipt, { force: true });
  await rm("artifacts/workspace-session/evidence.json", { force: true });
  const source = await workspaceSourceIdentity(cwd);
  execFileSync("pnpm", ["--filter", "@nexora/web", "build"], {
    stdio: "inherit",
  });
  assert.deepEqual(
    await workspaceSourceIdentity(cwd),
    source,
    "Workspace source changed during host Web build",
  );
  const receipt = {
    source,
    apiOrigin,
    web: await compiledWebIdentity(cwd),
    timestamp: new Date().toISOString(),
  };
  await writeFile(
    workspaceBuildReceipt,
    JSON.stringify(receipt, null, 2) + "\n",
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await main();
