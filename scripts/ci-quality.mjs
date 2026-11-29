// Execute the canonical standalone quality script unchanged, with phase timings.
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
const { scripts } = JSON.parse(readFileSync("package.json", "utf8"));
for (const command of scripts.quality.split(" && ")) {
  const match = command.match(/^pnpm ([a-z][a-z:-]+)$/);
  if (!match)
    throw Error(
      "Unsupported canonical quality command; update CI timing ownership",
    );
  const label = match[1].replaceAll(":", "-");
  const result = spawnSync(
    process.execPath,
    ["scripts/ci-run.mjs", label, "pnpm", match[1]],
    { stdio: "inherit" },
  );
  if (result.error || result.signal || result.status !== 0) {
    process.exitCode = result.status || 1;
    break;
  }
}
