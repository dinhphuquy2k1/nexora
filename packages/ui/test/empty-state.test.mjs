import test from "node:test";
import assert from "node:assert/strict";
import {
  loadComponent,
  React,
  render,
} from "../../../scripts/test-helpers/render-component.mjs";
const { EmptyState } = loadComponent(
  new URL("../src/EmptyState.tsx", import.meta.url),
);
test("EmptyState composes neutral safe slots without creating a live region", () => {
  const html = render(
    React.createElement(EmptyState, {
      icon: React.createElement("svg", { "data-fixture-icon": true }),
      title: "<Synthetic>",
      description: React.createElement("p", null, "Description"),
      action: React.createElement("button", { type: "button" }, "Retry"),
      className: "consumer",
    }),
  );
  assert.match(html, /data-empty-state/);
  assert.match(html, /aria-hidden="true"><svg/);
  assert.match(html, /<h2[^>]*>&lt;Synthetic&gt;<\/h2>/);
  assert.match(html, /<p>Description<\/p>/);
  assert.match(html, /<button type="button">Retry<\/button>/);
  assert.doesNotMatch(
    html,
    /\s(?:role|aria-live|description|action|icon|title)=/,
  );
  assert.match(html, /emptyState consumer/);
});
test("EmptyState title-only has no invented icon, action or description", () => {
  const html = render(
    React.createElement(EmptyState, { title: "Unavailable" }),
  );
  assert.match(html, />Unavailable<\/h2>/);
  assert.doesNotMatch(
    html,
    /class="icon"|class="description"|class="action"|role=/,
  );
});
