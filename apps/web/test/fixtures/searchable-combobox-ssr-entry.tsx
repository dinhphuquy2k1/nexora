import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { renderToString } from "react-dom/server";
import {
  HYDRATION_SCENARIOS,
  HydrationProbeApp,
} from "./searchable-combobox-hydration";

if (typeof window !== "undefined" || typeof document !== "undefined") {
  throw new Error("SSR fixture must execute without browser globals");
}
const output = process.argv[2];
if (!output) throw new Error("SSR fixture output directory is required");
const template = readFileSync(join(output, "index.html"), "utf8");
const root = '<div id="fixture-root"></div>';
if (!template.includes(root)) throw new Error("Fixture template missing root");
const manifestPath = join(output, "hydration-manifest.json");
rmSync(manifestPath, { force: true });
const scenarios = HYDRATION_SCENARIOS.map((id) => {
  const markup = renderToString(<HydrationProbeApp scenario={id} />);
  const filename = `hydration-${id}.html`;
  const html = template.replace(
    root,
    () =>
      `<div id="fixture-root" data-hydration-scenario="${id}">${markup}</div>`,
  );
  writeFileSync(join(output, filename), html);
  return {
    id,
    filename,
    bytes: Buffer.byteLength(html),
    sha256: createHash("sha256").update(html).digest("hex"),
    status: "PASS",
  };
});
writeFileSync(
  manifestPath,
  JSON.stringify(
    {
      renderer: "react-dom/server.renderToString",
      environment: "node",
      windowDefined: false,
      documentDefined: false,
      scenarios,
    },
    null,
    2,
  ),
);
