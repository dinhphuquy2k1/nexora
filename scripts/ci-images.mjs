import { execFileSync } from "node:child_process";
import {
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  renameSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";

export function cacheGraph(graph, input, output, present) {
  const copy = globalThis.structuredClone(graph);
  const exportedTags = new Set();
  for (const [name, target] of Object.entries(copy.target)) {
    if (!/^[a-z][a-z0-9-]*$/.test(name))
      throw Error("Invalid Compose build target");
    if (present.has(name))
      target["cache-from"] = [`type=local,src=${join(input, name)}`];
    // Compose aliases share tags (api/worker, migrate/db-runtime); export once.
    if (!(target.tags ?? []).some((tag) => exportedTags.has(tag))) {
      target["cache-to"] = [`type=local,dest=${join(output, name)},mode=max`];
      for (const tag of target.tags ?? []) exportedTags.add(tag);
    }
    target.output = ["type=docker"];
  }
  return copy;
}
export function bakeArguments(path, input, output) {
  return [
    "buildx",
    "bake",
    `--allow=fs.read=${input}`,
    `--allow=fs.write=${output}`,
    "-f",
    path,
    "--load",
    "--progress",
    "plain",
  ];
}
const run = (command, args, capture = false) =>
  execFileSync(command, args, {
    encoding: "utf8",
    stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
    maxBuffer: 8 * 1024 * 1024,
  });
const categories = new Set([
  "INVALID_REQUEST",
  "SOURCE_CHECKOUT_UNAVAILABLE",
  "SOURCE_WORKTREE_CHANGED",
  "COMPOSE_GRAPH_RESOLUTION_FAILED",
  "INVALID_BUILD_GRAPH",
  "INVALID_CACHE_PATH",
  "CACHE_PREPARATION_FAILED",
  "BUILDKIT_BUILD_FAILED",
  "IMAGE_INSPECTION_FAILED",
  "IMAGE_RECEIPT_READ_FAILED",
  "IMAGE_RECEIPT_WRITE_FAILED",
  "IMAGE_PROVENANCE_MISMATCH",
  "IMAGE_ID_MISMATCH",
  "CACHE_PROMOTION_FAILED",
  "CLEANUP_FAILED",
  "UNCLASSIFIED",
]);
export class ImagePreparationError extends Error {
  constructor(category, exitStatus) {
    super("CI image preparation failed");
    this.category = categories.has(category) ? category : "UNCLASSIFIED";
    if (Number.isInteger(exitStatus) && exitStatus >= 0 && exitStatus <= 255)
      this.exitStatus = exitStatus;
  }
}
const boundary = (category, action) => {
  try {
    return action();
  } catch (error) {
    if (error instanceof ImagePreparationError) throw error;
    throw new ImagePreparationError(category, error?.status);
  }
};
export function imageFailureDiagnostic(error, operation, mode) {
  const known = error instanceof ImagePreparationError;
  return {
    category:
      known && categories.has(error.category) ? error.category : "UNCLASSIFIED",
    operation: ["build", "verify"].includes(operation) ? operation : "unknown",
    mode: ["development", "release"].includes(mode) ? mode : "unknown",
    ...(known &&
    Number.isInteger(error.exitStatus) &&
    error.exitStatus >= 0 &&
    error.exitStatus <= 255
      ? { exitStatus: error.exitStatus }
      : {}),
  };
}
export function withImageCleanup(work, cleanup, reportSecondary) {
  let primaryFailed = false,
    primary,
    result;
  try {
    result = work();
  } catch (error) {
    primaryFailed = true;
    primary = error;
  }
  try {
    cleanup();
  } catch (error) {
    if (!primaryFailed) throw error;
    try {
      reportSecondary(error);
    } catch {
      /* Secondary reporting must not replace the primary failure. */
    }
  }
  if (primaryFailed) throw primary;
  return result;
}

const report = (error, operation, mode) =>
  console.error(
    "CI_IMAGES_FAILED",
    JSON.stringify(imageFailureDiagnostic(error, operation, mode)),
  );
function main() {
  const [operation, mode, receipt] = process.argv.slice(2);
  if (
    !["build", "verify"].includes(operation) ||
    !["development", "release"].includes(mode) ||
    !receipt
  )
    throw new ImagePreparationError("INVALID_REQUEST");
  const checkout = boundary("SOURCE_CHECKOUT_UNAVAILABLE", () => {
    const value = run("git", ["rev-parse", "HEAD"], true).trim();
    if (!/^[a-f0-9]{40}$/.test(value))
      throw new ImagePreparationError("SOURCE_CHECKOUT_UNAVAILABLE");
    return value;
  });
  boundary("SOURCE_WORKTREE_CHANGED", () =>
    run("git", ["diff", "--quiet", "HEAD", "--", "."], true),
  );
  if (operation === "verify") {
    const proof = boundary("IMAGE_RECEIPT_READ_FAILED", () => {
      const value = JSON.parse(readFileSync(receipt, "utf8"));
      if (
        !value ||
        typeof value !== "object" ||
        typeof value.checkout !== "string" ||
        typeof value.mode !== "string" ||
        !Array.isArray(value.images) ||
        value.images.some(
          (image) =>
            !image ||
            typeof image.tag !== "string" ||
            typeof image.id !== "string",
        )
      )
        throw new Error("Invalid receipt shape");
      return value;
    });
    if (
      proof.checkout !== checkout ||
      proof.mode !== mode ||
      !proof.images.length
    )
      throw new ImagePreparationError("IMAGE_PROVENANCE_MISMATCH");
    for (const image of proof.images) {
      const id = boundary("IMAGE_INSPECTION_FAILED", () =>
        run(
          "docker",
          ["image", "inspect", "--format", "{{.Id}}", image.tag],
          true,
        ).trim(),
      );
      if (id !== image.id) throw new ImagePreparationError("IMAGE_ID_MISMATCH");
    }
    console.log(
      `CI_IMAGES_VERIFIED ${mode}: exact checkout and local image IDs`,
    );
    return;
  }
  const privateDir = boundary("CACHE_PREPARATION_FAILED", () =>
    mkdtempSync(join(process.env.RUNNER_TEMP ?? tmpdir(), "nexora-build-")),
  );
  return withImageCleanup(
    () => {
      const args = ["compose", "--env-file", "/dev/null", "-f", "compose.yml"];
      if (mode === "development") args.push("-f", "compose.dev.yml");
      args.push("build", "--print");
      const rawGraph = boundary("COMPOSE_GRAPH_RESOLUTION_FAILED", () =>
        run("docker", args, true),
      );
      const graph = boundary("INVALID_BUILD_GRAPH", () => {
        const value = JSON.parse(rawGraph);
        if (
          !value ||
          typeof value !== "object" ||
          !value.target ||
          typeof value.target !== "object" ||
          Array.isArray(value.target) ||
          !Object.keys(value.target).length
        )
          throw new Error("Invalid graph shape");
        return value;
      });
      const input = process.env.CI_BUILD_CACHE;
      if (
        !input ||
        !process.env.RUNNER_TEMP ||
        input !==
          join(
            process.env.RUNNER_TEMP,
            `nexora-build-${mode === "development" ? "development-quality" : "release-operations"}`,
          )
      )
        throw new ImagePreparationError("INVALID_CACHE_PATH");
      const output = `${input}-new`;
      const present = boundary(
        "CACHE_PREPARATION_FAILED",
        () =>
          new Set(
            Object.keys(graph.target).filter((name) =>
              existsSync(join(input, name, "index.json")),
            ),
          ),
      );
      const cached = boundary("INVALID_BUILD_GRAPH", () =>
        cacheGraph(graph, input, output, present),
      );
      const path = join(privateDir, "bake.json");
      boundary("CACHE_PREPARATION_FAILED", () => {
        // Filesystem entitlements and runner-private cache ownership are unchanged.
        mkdirSync(input, { recursive: true });
        mkdirSync(output, { recursive: true });
        writeFileSync(path, JSON.stringify(cached), { mode: 0o600 });
      });
      // Keep canonical BuildKit streaming; captured graph/inspection errors stay private.
      boundary("BUILDKIT_BUILD_FAILED", () =>
        run("docker", bakeArguments(path, input, output)),
      );
      const tags = [
        ...new Set(
          Object.values(graph.target).flatMap((target) => target.tags ?? []),
        ),
      ];
      const images = tags.map((tag) => ({
        tag,
        id: boundary("IMAGE_INSPECTION_FAILED", () =>
          run(
            "docker",
            ["image", "inspect", "--format", "{{.Id}}", tag],
            true,
          ).trim(),
        ),
      }));
      boundary("IMAGE_RECEIPT_WRITE_FAILED", () =>
        writeFileSync(
          receipt,
          JSON.stringify({
            checkout,
            mode,
            images,
            cacheTargetsRestored: present.size,
            cacheTargetsTotal: Object.keys(graph.target).length,
          }),
          { mode: 0o600 },
        ),
      );
      boundary("CACHE_PROMOTION_FAILED", () => {
        mkdirSync(input, { recursive: true });
        for (const name of Object.keys(graph.target))
          if (existsSync(join(output, name, "index.json"))) {
            rmSync(join(input, name), { recursive: true, force: true });
            renameSync(join(output, name), join(input, name));
          }
      });
      console.log(
        `CI_BUILD_CACHE ${mode} restoredTargets=${present.size}/${Object.keys(graph.target).length}`,
      );
    },
    () =>
      boundary("CLEANUP_FAILED", () =>
        rmSync(privateDir, { recursive: true, force: true }),
      ),
    (error) => report(error, operation, mode),
  );
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  try {
    main();
  } catch (error) {
    report(error, process.argv[2], process.argv[3]);
    process.exitCode = 1;
  }
