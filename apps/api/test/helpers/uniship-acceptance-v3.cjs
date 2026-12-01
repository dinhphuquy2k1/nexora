const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const capturedV3Path = resolve(
  __dirname,
  "../fixtures/uniship/acceptance-v3/captured-page-15.json",
);
const capturedV3Text = readFileSync(capturedV3Path, "utf8");

function buildDerivedSummary(rows, total = rows.length) {
  const counts = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 13: 0 };
  for (const r of rows) counts[r.Status] = (counts[r.Status] || 0) + 1;
  return {
    TotalStatusAll: total,
    TotalStatus0: counts[0],
    TotalStatus1: counts[1],
    TotalStatus2: counts[2],
    TotalStatus3: counts[3],
    TotalStatus4: counts[4],
    TotalStatus5: counts[5],
    TotalStatus13: counts[13],
  };
}

function buildDerived303Rows() {
  const baseRows = JSON.parse(capturedV3Text).data;
  const rows = baseRows.map((r) => ({ ...r }));
  for (let i = 15; i < 303; i++) {
    const template = baseRows[i % baseRows.length];
    rows.push({
      ...template,
      ID: 920001 + i,
      TransactionCode: `v3-syn-${String(i + 1).padStart(3, "0")}`,
      Status: 5,
    });
  }
  return rows;
}

module.exports = {
  capturedV3Path,
  capturedV3Text,
  buildDerivedSummary,
  buildDerived303Rows,
};

module.exports.warehouseEnvelope = {
  status: 200,
  message: "Success",
  summary: null,
  offset: 0,
  rowsPerPage: 1,
  total: 1,
  data: [
    {
      ID: 9019,
      Name: "Synthetic origin warehouse",
      StoreType: 1,
      CountryCode: "C",
      IsHidden: 0,
    },
  ],
};
