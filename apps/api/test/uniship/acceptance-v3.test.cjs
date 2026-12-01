require("reflect-metadata");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { AbortController } = globalThis;
const http = require("node:http");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { createHash } = require("node:crypto");
const { stores, job } = require("../helpers/uniship-fixture.cjs");
const {
  parseUnishipPage,
  parseUnishipWarehouses,
} = require("../../dist/shipment/infrastructure/uniship/uniship-normalizer");
const {
  UnishipHttpClient,
} = require("../../dist/carrier/infrastructure/uniship/uniship-http.client");
const {
  UnishipShipmentProvider,
} = require("../../dist/shipment/infrastructure/uniship/uniship-shipment.provider");
const {
  validateScanPage,
} = require("../../dist/sync/infrastructure/sync-scan-observation");
const {
  UNISHIP_SCAN,
} = require("../../dist/shipment/infrastructure/uniship/uniship-full-scan");

const capturedV3Path = resolve(
  __dirname,
  "../fixtures/uniship/acceptance-v3/captured-page-15.json",
);
const capturedV3Text = readFileSync(capturedV3Path, "utf8");
const warehouses = () => parseUnishipWarehouses(stores);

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

async function withLoopbackProvider(t, handler) {
  const requests = [];
  const server = http.createServer((req, res) => {
    requests.push(req.url);
    handler(req, res);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(
    () =>
      new Promise((r) => {
        server.closeAllConnections();
        server.close(r);
      }),
  );
  const client = new UnishipHttpClient({
    apiUrl: `http://127.0.0.1:${server.address().port}`,
  });
  const lifecycle = {
    withToken: async (_owner, _id, op) => op("synthetic-v3-token"),
  };
  const store = {
    read: async () => ({
      connection: {
        id: "connection",
        provider: "uniship",
        externalAccountId: "account",
      },
      generation: 0,
      version: 0,
    }),
  };
  const provider = new UnishipShipmentProvider(
    client,
    lifecycle,
    store,
    () => {},
  );
  return { provider, requests };
}

test("Test A: acceptance-v3 captured-page-15 contract, monetary/milestone mapping, and size-mismatch guard", () => {
  assert.equal(
    createHash("sha256").update(capturedV3Text).digest("hex"),
    "b1379d50b321f9e864489a1cfd969a0ab423d3e20cd32acde37416ceb97cf9d3",
  );

  const warnings = [];
  const parsed = parseUnishipPage(capturedV3Text, 1, 15, warehouses(), (code) =>
    warnings.push(code),
  );
  assert.equal(parsed.records.length, 15);
  assert.equal(parsed.done, false);
  assert.equal(parsed.nextPage, 2);
  assert.equal(parsed.scan.reportedTotal, 303);
  assert.equal(warnings.length, 0);

  // 15 unique uniship-parcel-v1 identities & status distribution (2, 4, 5)
  const keys = new Set(parsed.records.map((r) => r.identity.key));
  assert.equal(keys.size, 15);
  const statusCounts = {};
  for (const r of parsed.records) {
    const s = r.payload.shipment.providerStatus;
    statusCounts[s] = (statusCounts[s] || 0) + 1;
  }
  assert.deepEqual(statusCounts, { 2: 2, 4: 8, 5: 5 });

  // Monetary coverage: 2 absent-charge rows + 13 rows with 5 VND charges (65 total)
  const chargeCounts = parsed.records.map(
    (r) => r.payload.shipment.chargePatch?.lines.length ?? 0,
  );
  assert.equal(chargeCounts.filter((c) => c === 0).length, 2);
  assert.equal(chargeCounts.filter((c) => c === 5).length, 13);
  assert.equal(
    chargeCounts.reduce((a, b) => a + b, 0),
    65,
  );

  // Sample row with Weight 0.48, PriceAmount 23500.0, FeeWeightAmount 11280.0, 4 zero extras, ExchangeRate 3980.0
  const rawRows = JSON.parse(capturedV3Text).data;
  const sampleIdx = rawRows.findIndex(
    (r) => r.Weight === 0.48 && r.PriceAmount === 23500,
  );
  assert.ok(sampleIdx >= 0, "expected 0.48kg / 23500 sample row");
  const sample = parsed.records[sampleIdx].payload.shipment;
  assert.equal(sample.weightKg, "0.480");
  assert.deepEqual(sample.providerAttributesPatch.values.freightUnitPrice, {
    amount: "23500.00",
    currency: "VND",
    unit: "kg",
  });
  assert.equal(sample.totalAmount, "11280.00");
  assert.equal(sample.providerPaidAmount, "0.00");
  assert.equal(sample.providerRemainingAmount, "11280.00");
  assert.equal(sample.exchangeRate, "3980.000000");
  assert.deepEqual(sample.chargePatch.lines, [
    { chargeCode: "WEIGHT_FREIGHT", amount: "11280.00", currency: "VND" },
    { chargeCode: "INSURANCE", amount: "0.00", currency: "VND" },
    { chargeCode: "COUNTING", amount: "0.00", currency: "VND" },
    { chargeCode: "WOOD_PACKING", amount: "0.00", currency: "VND" },
    { chargeCode: "BUBBLE_WRAP", amount: "0.00", currency: "VND" },
  ]);

  // Milestone counts: 15 ORIGIN_RECEIVED, 13 ORIGIN_DISPATCHED, 13 DEST_RECEIVED, 5 DEST_DISPATCHED (46 total)
  const mCounts = {};
  for (const r of parsed.records) {
    for (const m of r.payload.shipment.milestonePatch?.entries ?? []) {
      mCounts[m.milestoneCode] = (mCounts[m.milestoneCode] || 0) + 1;
    }
  }
  assert.deepEqual(mCounts, {
    ORIGIN_RECEIVED: 15,
    ORIGIN_DISPATCHED: 13,
    DEST_RECEIVED: 13,
    DEST_DISPATCHED: 5,
  });

  // Independent UTC+7 -> UTC milestone verification on 3 distinct parcels
  const fullMilestoneIdxs = rawRows
    .map((r, i) => ({ r, i }))
    .filter(
      ({ r }) =>
        r.StoreCNImportDate &&
        r.StoreCNExportDate &&
        r.StoreVNImportDate &&
        r.StoreVNExportDate,
    );
  assert.equal(fullMilestoneIdxs.length, 5);
  const toExpectedUtc = (localStr) => {
    const wall = localStr.includes(".") ? localStr + "Z" : localStr + ".000Z";
    return new Date(new Date(wall).getTime() - 7 * 3600 * 1000).toISOString();
  };
  for (const { r, i } of fullMilestoneIdxs.slice(0, 3)) {
    const entries = parsed.records[i].payload.shipment.milestonePatch.entries;
    const byCode = Object.fromEntries(
      entries.map((e) => [e.milestoneCode, e.occurredAt]),
    );
    assert.equal(byCode.ORIGIN_RECEIVED, toExpectedUtc(r.StoreCNImportDate));
    assert.equal(byCode.ORIGIN_DISPATCHED, toExpectedUtc(r.StoreCNExportDate));
    assert.equal(byCode.DEST_RECEIVED, toExpectedUtc(r.StoreVNImportDate));
    assert.equal(byCode.DEST_DISPATCHED, toExpectedUtc(r.StoreVNExportDate));
  }

  // ShippingInfo is never parsed/exposed; lastMileMethod maps only from ShippingMethod
  assert.equal(
    JSON.stringify(parsed.records).includes("REDACTED-SHIPPING-INFO"),
    false,
  );
  const withMethod = parsed.records.filter(
    (r) => r.payload.shipment.providerAttributesPatch?.values.lastMileMethod,
  );
  assert.equal(withMethod.length, 5);

  // Page-15 captured response must NOT be accepted as FULL100
  assert.throws(() => parseUnishipPage(capturedV3Text, 1, 100, warehouses()), {
    code: "SOURCE_INVALID",
  });
});

test("Test B & Phase I: derived FULL100 15-row replay and 303-row multi-page pagination via loopback UnishipShipmentProvider", async (t) => {
  const baseRows = JSON.parse(capturedV3Text).data;
  const rows303 = buildDerived303Rows();

  let mode = "derived15";
  const { provider, requests } = await withLoopbackProvider(t, (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    res.setHeader("content-type", "application/json");
    if (url.pathname === "/client/api/chinaStores/") {
      res.end(stores);
      return;
    }
    const pageNum = Number(url.searchParams.get("page") || "1");
    const size = Number(url.searchParams.get("rowsPerPage") || "100");
    assert.equal(size, 100);
    assert.equal(url.searchParams.get("ecommerce"), "true");
    assert.equal(url.searchParams.get("q"), "");
    if (mode === "derived15") {
      res.end(
        JSON.stringify({
          status: 200,
          message: "Success",
          data: baseRows,
          total: 15,
          offset: 0,
          rowsPerPage: 100,
          summary: buildDerivedSummary(baseRows, 15),
        }),
      );
      return;
    }
    const offset = (pageNum - 1) * 100;
    const slice = rows303.slice(offset, offset + 100);
    res.end(
      JSON.stringify({
        status: 200,
        message: "Success",
        data: slice,
        total: 303,
        offset,
        rowsPerPage: 100,
        summary: buildDerivedSummary(rows303, 303),
      }),
    );
  });

  // 1. Derived 15-row FULL100
  const res15 = await provider.fetch(job(), new AbortController().signal);
  assert.equal(res15.done, true);
  assert.equal(res15.records.length, 15);
  assert.equal(res15.scan.reportedTotal, 15);

  // 2. Derived 303-row FULL100 across 4 pages (100, 100, 100, 3)
  mode = "derived303";
  requests.length = 0;
  const observed = new Set();
  let page = 1;
  let done = false;
  let seenPages = 0;
  while (!done) {
    const currentJob = job({ next_page: page });
    const out = await provider.fetch(currentJob, new AbortController().signal);
    seenPages++;
    validateScanPage(UNISHIP_SCAN.contract, currentJob, out);
    for (const rec of out.records) observed.add(rec.identity.key);
    done = out.done;
    if (!done) page = out.nextPage;
  }
  assert.equal(seenPages, 4);
  assert.equal(observed.size, 303);
  assert.equal(
    requests.filter((u) => u.startsWith("/client/api/transition/")).length,
    4,
  );
});
