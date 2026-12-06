import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  loadComponent,
  React,
  render,
} from "../../../scripts/test-helpers/render-component.mjs";

const uiRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ui = () => loadComponent(new URL("../src/index.tsx", import.meta.url));

test("Button ghost-on-dark variant uses dark-surface semantic tokens and keeps existing variants intact", () => {
  const { Button, buttonClassName } = ui();

  const html = render(
    React.createElement(Button, {
      variant: "ghost-on-dark",
      icon: true,
      "aria-label": "Đóng cửa sổ gắn khách hàng",
    }),
  );
  assert.match(html, /data-variant="ghost-on-dark"/);
  assert.match(html, /data-size="default"/);
  assert.match(html, /type="button"/);

  for (const size of ["default", "medium", "large"]) {
    const sizedHtml = render(
      React.createElement(Button, {
        variant: "ghost-on-dark",
        size,
        icon: true,
        "aria-label": `Đóng (${size})`,
      }),
    );
    assert.match(sizedHtml, new RegExp(`data-size="${size}"`));
    assert.match(sizedHtml, /data-variant="ghost-on-dark"/);
    assert.match(sizedHtml, /type="button"/);
    assert.match(sizedHtml, /\bghostOnDark\b/);
    assert.match(sizedHtml, /\bicon\b/);
  }

  const disabledHtml = render(
    React.createElement(Button, {
      variant: "ghost-on-dark",
      icon: true,
      disabled: true,
      "aria-label": "Đóng",
    }),
  );
  assert.match(disabledHtml, /disabled=""/);
  assert.match(disabledHtml, /data-variant="ghost-on-dark"/);

  // Existing variants remain unchanged
  for (const variant of ["primary", "secondary", "ghost", "emphasis"]) {
    const rendered = render(
      React.createElement(Button, { variant }, `Action ${variant}`),
    );
    assert.doesNotMatch(rendered, /ghost-on-dark/);
    assert.doesNotMatch(rendered, /\bghostOnDark\b/);
  }
  assert.match(buttonClassName("ghost-on-dark", true), /\bghostOnDark\b/);
  assert.match(buttonClassName("ghost-on-dark", true), /\bicon\b/);

  const css = readFileSync(resolve(uiRoot, "src/Controls.module.css"), "utf8");
  assert.match(
    css,
    /\.ghostOnDark\s*\{[^}]*background-color:\s*transparent;[^}]*color:\s*var\(--color-text-on-dark-muted\);/s,
  );
  assert.match(
    css,
    /\.ghostOnDark:hover:not\(:disabled\)\s*\{[^}]*background-color:\s*var\(--color-surface-on-dark-hover\);[^}]*color:\s*var\(--color-text-on-dark\);/s,
  );
  assert.match(
    css,
    /\.ghostOnDark:focus-visible\s*\{[^}]*outline-color:\s*var\(--focus-ring-on-dark\);/s,
  );
  for (const size of ["default", "medium", "large"]) {
    assert.match(
      css,
      new RegExp(
        `\\.size\\[data-size="${size}"\\]\\s*\\{[^}]*--_control-height:\\s*var\\(--control-size-${size}\\);[^}]*--_control-icon:\\s*var\\(--icon-control-${size}\\);`,
        "s",
      ),
    );
  }
  assert.match(
    css,
    /\.icon\s*\{[^}]*width:\s*var\(--_control-height\);[^}]*min-width:\s*var\(--_control-height\);/s,
  );
  assert.match(
    css,
    /\.button:disabled\s*\{[^}]*opacity:\s*0\.65;[^}]*cursor:\s*not-allowed;/s,
  );
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b|rgba?\(/);
});
