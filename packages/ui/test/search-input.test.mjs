import test from "node:test";
import assert from "node:assert/strict";
import {
  loadComponent,
  React,
  render,
} from "../../../scripts/test-helpers/render-component.mjs";
const ui = () => loadComponent(new URL("../src/index.tsx", import.meta.url));
const props = (extra = {}) => ({
  value: "query",
  onChange: () => {},
  leadingIcon: React.createElement("svg", { "data-leading": true }),
  "aria-label": "Search",
  ...extra,
});
test("SearchInput is a public controlled native composition, forwarding refs/events and separating wrapper props", () => {
  const { SearchInput, TextInput, Button } = ui();
  assert.equal(typeof SearchInput, "function");
  const ref = React.createRef(),
    onChange = () => {},
    onKeyDown = () => {},
    onBlur = () => {},
    clear = () => {};
  const tree = SearchInput(
    props({
      id: "search",
      name: "q",
      maxLength: 200,
      ref,
      onChange,
      onKeyDown,
      onBlur,
      wrapperClassName: "layout",
      className: "native",
      clearAction: {
        label: "Clear search",
        icon: React.createElement("svg"),
        onClick: clear,
      },
    }),
  );
  const children = React.Children.toArray(tree.props.children),
    input = children.find((c) => c.type === TextInput),
    button = children.find((c) => c.type === Button);
  assert.ok(tree.props.className.includes("layout"));
  assert.ok(!tree.props.className.includes("native"));
  assert.equal(input.props.ref, ref);
  assert.equal(input.props.onChange, onChange);
  assert.equal(input.props.onKeyDown, onKeyDown);
  assert.equal(input.props.onBlur, onBlur);
  assert.equal(input.props.id, "search");
  assert.equal(input.props.name, "q");
  assert.equal(input.props.maxLength, 200);
  assert.equal(input.props["aria-label"], "Search");
  assert.ok(input.props.className.includes("native"));
  assert.equal(button.props.type, "button");
  assert.equal(button.props.pressEffect, "none");
  assert.equal(button.props["aria-label"], "Clear search");
  assert.equal(button.props.onClick, clear);
  for (const name of [
    "leadingIcon",
    "clearAction",
    "density",
    "wrapperClassName",
  ])
    assert.equal(input.props[name], undefined);
  const html = render(
    React.createElement(
      SearchInput,
      props({
        id: "search",
        name: "q",
        maxLength: 200,
        clearAction: {
          label: "Clear search",
          icon: React.createElement("svg"),
          onClick: clear,
        },
      }),
    ),
  );
  assert.match(html, /type="search"/);
  assert.match(html, /value="query"/);
  assert.match(html, /aria-label="Search"/);
  assert.doesNotMatch(
    html,
    /leadingIcon|clearAction|wrapperClassName|defaultValue/,
  );
});
test("SearchInput clear availability is consumer controlled, read-only/disabled safe and stable-reserved", () => {
  const { SearchInput, Button } = ui();
  assert.equal(typeof SearchInput, "function");
  for (const [value, configured, disabled, readOnly, expected] of [
    ["", true, false, false, false],
    ["x", false, false, false, false],
    ["x", true, false, false, true],
    ["x", true, true, false, false],
    ["x", true, false, true, false],
  ]) {
    const p = props({
      value,
      disabled,
      readOnly,
      ...(configured
        ? {
            clearAction: {
              label: "Clear",
              icon: React.createElement("svg"),
              onClick: () => {},
            },
          }
        : {}),
    });
    const tree = SearchInput(p);
    assert.equal(
      React.Children.toArray(tree.props.children).some(
        (c) => c.type === Button,
      ),
      expected,
    );
    assert.equal(tree.props["data-custom-clear"], configured);
  }
});
test("SearchInput retains native type/label association and all shared sizes/densities", () => {
  const { SearchInput, TextInput } = ui();
  assert.equal(typeof SearchInput, "function");
  for (const size of ["default", "medium", "large"])
    for (const density of ["standard", "compact"]) {
      const tree = SearchInput(
        props({ size, density, type: "text", id: "customer-search" }),
      );
      assert.equal(tree.props["data-size"], size);
      assert.equal(tree.props["data-density"], density);
      const input = React.Children.toArray(tree.props.children).find(
        (c) => c.type === TextInput,
      );
      assert.equal(input.props.size, size);
      assert.equal(input.props.type, "text");
      const html = render(
        React.createElement(
          "div",
          null,
          React.createElement(
            "label",
            { htmlFor: "customer-search" },
            "Customer search",
          ),
          React.createElement(
            SearchInput,
            props({ size, density, type: "text", id: "customer-search" }),
          ),
        ),
      );
      assert.match(html, /for="customer-search"/);
      assert.match(html, /id="customer-search"/);
      assert.match(html, /type="text"/);
      assert.doesNotMatch(html, /\ssize="/);
    }
});
