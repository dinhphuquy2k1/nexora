const assert = require("node:assert/strict");

function configurationOfSize(bytes) {
  const filters = Array.from({ length: 3 }, (_, group) => ({
    field: "trackingCode",
    operator: "notIn",
    value: Array.from(
      { length: 100 },
      (_, index) => `${group}-${index}-😀"\\\n${"漢".repeat(100)}`,
    ),
  }));
  const configuration = { filters };
  let remaining = bytes - Buffer.byteLength(JSON.stringify(configuration));
  for (const { value } of filters) {
    for (const [index, operand] of value.entries()) {
      const added = Math.min(remaining, 200 - operand.length);
      value[index] += "x".repeat(added);
      remaining -= added;
    }
  }
  assert.equal(Buffer.byteLength(JSON.stringify(configuration)), bytes);
  return configuration;
}

module.exports = { configurationOfSize };
