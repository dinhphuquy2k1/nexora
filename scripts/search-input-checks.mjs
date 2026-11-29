/* global document, getComputedStyle */
import assert from "node:assert/strict";

// Serialized into the existing CDP session. No query/value mutation or new launcher.
function inspectSearchInput({ selector, density, customClear }) {
  const input = document.querySelector(selector);
  if (!input) throw Error("SEARCH_INPUT_REQUIRED");
  const wrapper = input.parentElement;
  const icon = wrapper.querySelector("svg");
  if (!icon) throw Error("SEARCH_LEADING_ICON_REQUIRED");
  const root = document.documentElement;
  const rect = (element) => {
    const r = element.getBoundingClientRect();
    return {
      left: r.left,
      right: r.right,
      width: r.width,
      top: r.top,
      height: r.height,
    };
  };
  const measure = () => {
    const style = getComputedStyle(input),
      r = rect(input),
      i = rect(icon);
    const clear = wrapper.querySelector("button");
    const gap = parseFloat(
      getComputedStyle(root).getPropertyValue(
        density === "compact" ? "--space-1" : "--space-2",
      ),
    );
    return {
      input: r,
      icon: i,
      height: parseFloat(style.height),
      font: style.fontSize,
      clearance:
        r.left +
        parseFloat(style.borderLeftWidth) +
        parseFloat(style.paddingLeft) -
        i.right,
      clear: clear ? rect(clear) : null,
      clearGap: clear
        ? rect(clear).left -
          (r.right -
            parseFloat(style.borderRightWidth) -
            parseFloat(style.paddingRight))
        : null,
      gap,
      size: input.dataset.size,
    };
  };
  const token = `--icon-control-${input.dataset.size ?? "default"}`;
  const saved = [
    root.style.getPropertyValue(token),
    root.style.getPropertyPriority(token),
  ];
  // Replay the actual shared base rule alone AFTER all scopes. This deliberately
  // makes equal-specificity feature padding lose; no invented padding oracle.
  const baseClass = [...input.classList].find((name) =>
    name.includes("Controls_input"),
  );
  let baseRule;
  function find(rules) {
    for (const rule of rules) {
      if (rule.selectorText === "." + baseClass) baseRule = rule.cssText;
      else if (rule.cssRules) find(rule.cssRules);
    }
  }
  for (const sheet of document.styleSheets) {
    try {
      find(sheet.cssRules);
    } catch {
      /* Cross-origin sheets own no local modules. */
    }
  }
  if (!baseRule) throw Error("ACTUAL_SHARED_INPUT_RULE_REQUIRED");
  const late = document.createElement("style");
  late.textContent = baseRule;
  let result;
  const cancelHidden = (element) => {
    function hidden(rules) {
      return [...rules].some((rule) => {
        // Modern CSSStyleRule also exposes an empty cssRules list: inspect self first.
        const own =
          rule.selectorText?.includes("::-webkit-search-cancel-button") &&
          rule.style.display === "none" &&
          rule.selectorText
            .split(",")
            .some((selector) =>
              element.matches(
                selector.replace("::-webkit-search-cancel-button", "").trim(),
              ),
            );
        return own || (rule.cssRules ? hidden(rule.cssRules) : false);
      });
    }
    return [...document.styleSheets].some((sheet) => {
      try {
        return hidden(sheet.cssRules);
      } catch {
        return false;
      }
    });
  };
  try {
    const baseline = measure();
    document.head.append(late);
    const sharedLate = measure();
    root.style.setProperty(token, "24px", "important");
    const override = measure();
    result = {
      baseline,
      sharedLate,
      override,
      customClear: wrapper.dataset.customClear,
      cancelHidden: cancelHidden(input),
      density: wrapper.dataset.density,
      type: input.type,
    };
  } finally {
    late.remove();
    if (saved[0]) root.style.setProperty(token, ...saved);
    else root.style.removeProperty(token);
  }
  result.restored = measure();
  result.inlineRestored =
    root.style.getPropertyValue(token) === saved[0] &&
    root.style.getPropertyPriority(token) === saved[1];
  result.expectedCustomClear = customClear;
  return result;
}

export async function verifySearchInputGeometry({
  evaluate,
  selector,
  density = "standard",
  customClear = false,
}) {
  await evaluate("document.fonts.ready");
  const result = await evaluate(
    `(${inspectSearchInput.toString()})(${JSON.stringify({ selector, density, customClear })})`,
  );
  for (const record of [
    result.baseline,
    result.sharedLate,
    result.override,
    result.restored,
  ]) {
    assert.ok(
      Math.abs(record.clearance - record.gap) < 0.5,
      "search content gap follows spacing token in either CSS order",
    );
    assert.ok(record.input.width > 0 && record.icon.width > 0);
    if (record.clear)
      assert.ok(
        record.clearGap >= record.gap - 0.5,
        "custom clear must not overlap text",
      );
  }
  assert.equal(result.override.icon.width, 24);
  assert.equal(
    result.inlineRestored,
    true,
    "restore exact token value and priority",
  );
  assert.deepEqual(result.restored, result.baseline);
  assert.equal(result.density, density);
  assert.equal(result.customClear, String(customClear));
  assert.equal(
    result.cancelHidden,
    customClear,
    "only configured custom clear suppresses native cancel",
  );
  console.log(
    "SEARCH_INPUT_GEOMETRY",
    JSON.stringify({
      selector,
      density,
      baseline: result.baseline.clearance,
      sharedLate: result.sharedLate.clearance,
      override: result.override.clearance,
      restored: result.inlineRestored,
    }),
  );
  return result;
}
