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
function main() {
  const [operation, mode, receipt] = process.argv.slice(2);
  if (!["development", "release"].includes(mode) || !receipt)
    throw Error("Invalid CI image request");
  const checkout = run("git", ["rev-parse", "HEAD"], true).trim();
  run("git", ["diff", "--quiet", "HEAD", "--", "."]);
  if (operation === "verify") {
    const proof = JSON.parse(readFileSync(receipt, "utf8"));
    if (
      proof.checkout !== checkout ||
      proof.mode !== mode ||
      !proof.images?.length
    )
      throw Error("Stale image provenance");
    for (const image of proof.images)
      if (
        run(
          "docker",
          ["image", "inspect", "--format", "{{.Id}}", image.tag],
          true,
        ).trim() !== image.id
      )
        throw Error("Image identity changed");
    console.log(
      `CI_IMAGES_VERIFIED ${mode}: exact checkout and local image IDs`,
    );
    return;
  }
  if (operation !== "build") throw Error("Unknown CI image operation");
  const privateDir = mkdtempSync(
    join(process.env.RUNNER_TEMP ?? tmpdir(), "nexora-build-"),
  );
  try {
    const args = ["compose", "--env-file", "/dev/null", "-f", "compose.yml"];
    if (mode === "development") args.push("-f", "compose.dev.yml");
    args.push("build", "--print");
    const graph = JSON.parse(run("docker", args, true));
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
      throw Error("Absolute runner-private cache path required");
    const output = `${input}-new`;
    const present = new Set(
      Object.keys(graph.target).filter((name) =>
        existsSync(join(input, name, "index.json")),
      ),
    );
    const cached = cacheGraph(graph, input, output, present);
    // Buildx filesystem entitlements stay enforced; grant only this owned export.
    mkdirSync(input, { recursive: true });
    mkdirSync(output, { recursive: true });
    const path = join(privateDir, "bake.json");
    writeFileSync(path, JSON.stringify(cached), { mode: 0o600 });
    // Compose, not a hand-maintained CI Dockerfile, owns contexts/targets/args/tags.
    run("docker", bakeArguments(path, input, output));
    const tags = [
      ...new Set(
        Object.values(graph.target).flatMap((target) => target.tags ?? []),
      ),
    ];
    const images = tags.map((tag) => ({
      tag,
      id: run(
        "docker",
        ["image", "inspect", "--format", "{{.Id}}", tag],
        true,
      ).trim(),
    }));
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
    );
    // Replace only the disposable runner-owned build cache, never Docker resources.
    mkdirSync(input, { recursive: true });
    for (const name of Object.keys(graph.target))
      if (existsSync(join(output, name, "index.json"))) {
        rmSync(join(input, name), { recursive: true, force: true });
        renameSync(join(output, name), join(input, name));
      }
    console.log(
      `CI_BUILD_CACHE ${mode} restoredTargets=${present.size}/${Object.keys(graph.target).length}`,
    );
  } finally {
    rmSync(privateDir, { recursive: true, force: true });
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  try {
    main();
  } catch {
    console.error("CI_IMAGES_FAILED");
    process.exitCode = 1;
  }
