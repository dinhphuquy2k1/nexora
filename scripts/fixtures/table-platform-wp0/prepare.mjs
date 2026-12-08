import { readFile, mkdir, cp, copyFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const source = dirname(fileURLToPath(import.meta.url));
const root = resolve(source, "../../..");
const target = join(root, "artifacts/table-spike/build");
const engine = process.argv[2] ?? "native";
if (!["native", "v8", "v9"].includes(engine)) throw new Error("Unknown engine");

await mkdir(join(target, "public"), { recursive: true });
await cp(join(source, "app"), join(target, "app"), { recursive: true });
for (const file of [
  "package.json",
  "pnpm-lock.yaml",
  "tsconfig.json",
  "next.config.mjs",
])
  await copyFile(join(source, file), join(target, file));

const registry = await readFile(
  join(root, "apps/web/features/retail-packages/columns.ts"),
  "utf8",
);
const literal = registry.match(
  /export const RETAIL_PACKAGE_COLUMNS: readonly ColumnConfig\[\] = (\[[\s\S]*?\]) as const;/,
)?.[1];
if (!literal || (literal.match(/\bid:/g) ?? []).length !== 21)
  throw new Error("Expected 20 Retail data columns and one index");
await writeFile(
  join(target, "app/registry.ts"),
  `export const retailColumns = ${literal} as const;\n`,
);

for (const file of ["Controls.tsx", "Controls.module.css"])
  await copyFile(
    join(root, "packages/ui/src", file),
    join(target, "app", file),
  );
await copyFile(
  join(root, "apps/web/styles/tokens.css"),
  join(target, "app/tokens.css"),
);
await copyFile(
  join(root, "apps/web/assets/fonts/InterVariable.woff2"),
  join(target, "public/Inter.woff2"),
);
await copyFile(
  join(source, "engines", engine + ".ts"),
  join(target, "app/engine.ts"),
);
console.log(target);
