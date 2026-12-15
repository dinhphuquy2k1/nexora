const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const {
  capturedV3Text,
  warehouseEnvelope,
  buildDerivedSummary,
  buildDerived303Rows,
} = require("../../test/helpers/uniship-acceptance-v3.cjs");

const criteria = {
  maxNewlyMissing: 20,
  maxMissingRatioBps: 500,
  maxObservedDropRatioBps: 1000,
};
const chargeCodes = [
  "WEIGHT_FREIGHT",
  "INSURANCE",
  "COUNTING",
  "WOOD_PACKING",
  "BUBBLE_WRAP",
];
const services = ["insurance", "counting", "woodPacking", "bubbleWrap"];
const milestones = {
  ORIGIN_RECEIVED: "StoreCNImportDate",
  ORIGIN_DISPATCHED: "StoreCNExportDate",
  DEST_RECEIVED: "StoreVNImportDate",
  DEST_DISPATCHED: "StoreVNExportDate",
};

module.exports = {
  summary: buildDerivedSummary,
  warehouseEnvelope,
  async verify({
    db,
    owner,
    id,
    request,
    manual,
    restartWithPolicy,
    setRecords,
    events,
  }) {
    const { data: captured } = JSON.parse(capturedV3Text);
    const full = buildDerived303Rows();
    const where = { ownerUserId: owner.id, carrierConnectionId: id };
    const snapshot = () =>
      db.shipment.findMany({
        where,
        orderBy: { trackingCode: "asc" },
        include: {
          source: true,
          _count: {
            select: {
              charges: true,
              milestones: true,
              items: true,
              services: true,
            },
          },
        },
      });
    const identity = (rows) =>
      rows.map(({ id: shipmentId, sourceIdentityId, trackingCode, _count }) => [
        shipmentId,
        sourceIdentityId,
        trackingCode,
        _count,
      ]);
    async function scan(rows) {
      const start = events.length;
      setRecords(rows);
      const job = await manual();
      assert.equal(job.status, "SUCCEEDED");
      assert.equal(job.fetched_count, rows.length);
      assert.equal(job.rejected_count, 0);
      assert.equal(job.scanIntegrityStatus, "VALIDATED");
      assert.equal(job.scanReportedTotal, rows.length);
      assert.equal(job.scanObservedCount, rows.length);
      assert.deepEqual(
        events
          .slice(start)
          .filter(({ path }) => path === "/client/api/transition/")
          .map(({ page }) => page),
        Array.from({ length: Math.ceil(rows.length / 100) }, (_, i) =>
          String(i + 1),
        ),
      );
      return job;
    }
    async function read(path, status = 200) {
      const { response, result } = await request(path);
      assert.equal(response.status, status);
      return result;
    }
    async function search(body) {
      const { response, result } = await request(
        "/shipments/search",
        "POST",
        body,
      );
      assert.equal(response.status, 200);
      return result.shipments;
    }
    const first = await scan(captured);
    assert.equal(first.applied_count, 15);
    assert.equal(first.reconciliationStatus, "SKIPPED");
    assert.equal(first.reconciliationReason, "POLICY_NOT_CONFIGURED");
    const original = await snapshot();
    assert.equal(original.length, 15);
    assert.equal(new Set(original.map((row) => row.sourceIdentityId)).size, 15);
    assert.equal(
      original.reduce((sum, row) => sum + row._count.charges, 0),
      65,
    );
    assert.equal(
      original.reduce((sum, row) => sum + row._count.milestones, 0),
      46,
    );
    const stages = {
      2: "AT_ORIGIN_WAREHOUSE",
      4: "AT_DEST_WAREHOUSE",
      5: "DELIVERED",
    };
    assert.equal(original.filter((row) => row._count.charges === 0).length, 2);
    for (const row of original) {
      assert.equal(row.logisticsStage, stages[row.providerStatus]);
      assert.equal(row.originWarehouse, "Synthetic origin warehouse");
    }
    const sample = original.find((row) => row.trackingCode === "v3-cap-03");
    assert.equal(sample.weightKg.toFixed(3), "0.480");
    assert.equal(sample.exchangeRate.toFixed(6), "3980.000000");
    assert.equal(sample.totalAmount.toFixed(2), "11280.00");
    assert.equal(sample.providerPaidAmount.toFixed(2), "0.00");
    assert.equal(sample.providerRemainingAmount.toFixed(2), "11280.00");
    const charges = await db.shipmentCharge.findMany({
      where: { shipmentId: sample.id },
      orderBy: { lineNo: "asc" },
    });
    const expectedCharges = chargeCodes.map((code, i) => [
      code,
      i === 0 ? "11280.00" : "0.00",
      "VND",
    ]);
    assert.deepEqual(
      charges.map((c) => [c.chargeCode, c.amount.toFixed(2), c.currency]),
      expectedCharges,
    );
    const list = await search({ page: 1, pageSize: 20 });
    assert.equal(list.length, 15);
    for (const row of list)
      assert.equal(
        row.logisticsStage,
        original.find((stored) => stored.id === row.id).logisticsStage,
      );
    const summary = list.find((row) => row.id === sample.id);
    assert.deepEqual(summary.freightUnitPrice, {
      amount: "23500.00",
      currency: "VND",
      unit: "kg",
    });
    assert.deepEqual(
      sample.providerAttributes.values.freightUnitPrice,
      summary.freightUnitPrice,
    );
    const absent = list.find((row) => row.trackingCode === "v3-cap-01");
    const unknownServices = {
      insurance: null,
      counting: null,
      fragileGoods: null,
      foam: null,
    };
    assert.deepEqual(summary.serviceSummary, unknownServices);
    assert.deepEqual(absent.serviceSummary, unknownServices);
    for (const key of services) {
      for (const [actual, expected] of [
        [
          summary.chargeSummary[key],
          { state: "SINGLE", amount: "0.00", currency: "VND" },
        ],
        [
          absent.chargeSummary[key],
          { state: "NONE", amount: null, currency: null },
        ],
      ]) {
        assert.deepEqual(
          {
            state: actual.state,
            amount: actual.amount,
            currency: actual.currency,
          },
          expected,
        );
      }
    }
    const detail = (await read("/shipments/" + sample.id)).shipment;
    assert.deepEqual(detail.serviceSummary, unknownServices);
    assert.equal(detail.totalAmount, "11280.00");
    assert.equal(detail.providerPaidAmount, "0.00");
    assert.equal(detail.providerRemainingAmount, "11280.00");
    assert.deepEqual(
      detail.charges.map((c) => [c.chargeCode, c.amount, c.currency]),
      expectedCharges,
    );
    assert.equal(
      (await read("/shipments/" + absent.id)).shipment.charges.length,
      0,
    );
    for (const row of captured
      .filter((row) => row.StoreVNExportDate)
      .slice(0, 3)) {
      const shipment = original.find(
        (entry) => entry.trackingCode === row.TransactionCode,
      );
      const stored = await db.shipmentMilestone.findMany({
        where: { shipmentId: shipment.id },
      });
      const response = (await read("/shipments/" + shipment.id)).shipment;
      for (const [code, field] of Object.entries(milestones)) {
        const utc = new Date(row[field] + "+07:00").toISOString();
        assert.equal(
          stored
            .find((m) => m.milestoneCode === code)
            ?.occurredAt.toISOString(),
          utc,
        );
        assert.equal(
          response.milestones.find((m) => m.milestoneCode === code)?.occurredAt,
          utc,
        );
      }
    }
    const unchanged = await scan(captured);
    assert.equal(unchanged.unchanged_count, 15);
    assert.equal(unchanged.applied_count, 0);
    assert.deepEqual(identity(await snapshot()), identity(original));

    const assignee = await db.user.create({
      data: { username: "v3-staff-" + randomUUID(), role: "OPERATOR" },
    });
    const customer = await db.customer.create({
      data: {
        ownerUserId: owner.id,
        createdByUserId: owner.id,
        name: "Synthetic Customer V3",
        phone: "+84901234567",
      },
    });
    await db.shipment.update({
      where: { id: sample.id },
      data: {
        customerId: customer.id,
        assigneeUserId: assignee.id,
        internalNote: "Synthetic operator note",
      },
    });
    const modifiedDate = new Date(
      Date.parse(sample.providerUpdatedAt.toISOString()) + 8 * 3600_000,
    )
      .toISOString()
      .slice(0, -1);
    const changedRows = captured.map((row) =>
      row.TransactionCode === sample.trackingCode
        ? {
            ...row,
            Weight: 0.96,
            FeeWeightAmount: 22560,
            TotalAmount: 22560,
            TotalRemainAmount: 22560,
            ModifiedDate: modifiedDate,
          }
        : row,
    );
    const changed = await scan(changedRows);
    assert.equal(changed.changed_count, 1);
    assert.equal(changed.applied_count, 1);
    const updated = await snapshot();
    assert.deepEqual(identity(updated), identity(original));
    const updatedSample = updated.find((row) => row.id === sample.id);
    assert.equal(updatedSample.weightKg.toFixed(3), "0.960");
    assert.equal(updatedSample.totalAmount.toFixed(2), "22560.00");
    assert.equal(updatedSample.customerId, customer.id);
    assert.equal(updatedSample.assigneeUserId, assignee.id);
    assert.equal(updatedSample.internalNote, "Synthetic operator note");
    assert.ok(updatedSample.providerUpdatedAt > sample.providerUpdatedAt);
    assert.equal(
      updatedSample.source.observed_source_version,
      sample.source.observed_source_version + 1,
    );
    const changedDetail = (await read("/shipments/" + sample.id)).shipment;
    assert.equal(
      changedDetail.charges.find((line) => line.chargeCode === "WEIGHT_FREIGHT")
        .amount,
      "22560.00",
    );

    full[full.findIndex((row) => row.TransactionCode === sample.trackingCode)] =
      changedRows.find((row) => row.TransactionCode === sample.trackingCode);
    await restartWithPolicy(criteria);
    const baseline = await scan(full);
    assert.equal(baseline.reconciliationStatus, "BASELINE_ESTABLISHED");
    const all = await snapshot();
    assert.equal(all.length, 303);
    assert.equal(new Set(all.map((row) => row.sourceIdentityId)).size, 303);
    assert.ok(all.every((row) => row.syncHiddenAt === null));
    const identical = await scan(full);
    assert.equal(identical.reconciliationStatus, "APPLIED");
    assert.equal(identical.reconciliationNewlyHiddenCount, 0);
    assert.equal(identical.scanScopeFingerprint, baseline.scanScopeFingerprint);

    const omitted = all.find(
      (row) => row.trackingCode === full.at(-1).TransactionCode,
    );
    const hidden = await scan(full.slice(0, -1));
    assert.equal(hidden.reconciliationStatus, "APPLIED");
    assert.equal(hidden.reconciliationNewlyHiddenCount, 1);
    const invisible = (await snapshot()).filter((row) => row.syncHiddenAt);
    assert.deepEqual(
      invisible.map((row) => row.id),
      [omitted.id],
    );
    assert.equal(invisible[0].missingStreak, 1);
    const omittedQuery = { q: omitted.trackingCode };
    assert.equal((await search(omittedQuery)).length, 0);
    await read("/shipments/" + omitted.id, 404);
    const restored = await scan(full);
    assert.equal(restored.reconciliationStatus, "APPLIED");
    assert.equal(restored.reconciliationRestoredCount, 1);
    await read("/shipments/" + omitted.id);
    assert.ok(
      (await search(omittedQuery)).some((row) => row.id === omitted.id),
    );
    assert.deepEqual(identity(await snapshot()), identity(all));
    const massDrop = await scan(full.slice(0, 250));
    assert.equal(massDrop.reconciliationStatus, "SKIPPED");
    assert.equal(massDrop.reconciliationReason, "MASS_HIDE_THRESHOLD_EXCEEDED");
    const latestTrusted = await db.syncJob.findFirst({
      where: {
        carrier_connection_id: id,
        status: "SUCCEEDED",
        scanIntegrityStatus: "VALIDATED",
        reconciliationStatus: { in: ["BASELINE_ESTABLISHED", "APPLIED"] },
      },
      orderBy: [{ finished_at: "desc" }, { id: "desc" }],
    });
    assert.equal(latestTrusted.id, restored.id);
    assert.equal(latestTrusted.scanObservedCount, 303);
    assert.equal(
      latestTrusted.scanScopeFingerprint,
      baseline.scanScopeFingerprint,
    );
    const after = await snapshot();
    assert.deepEqual(identity(after), identity(all));
    assert.ok(after.every((row) => row.syncHiddenAt === null));
  },
};
