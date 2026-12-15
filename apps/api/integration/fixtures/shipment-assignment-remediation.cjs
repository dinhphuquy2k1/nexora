const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { URLSearchParams } = require("node:url");
const { LogisticsStage } = require("@nexora/shared/shipment");

module.exports = async function verifyAssignmentRemediation(
  t,
  { db, owner, other, customer, post, command, req },
) {
  const target = await customer(owner, "Review active assignment");
  const readRows = (rows) =>
    db.shipment.findMany({
      where: { id: { in: rows.map(({ id }) => id) } },
      orderBy: { id: "asc" },
    });
  const entry = ({ id, customerId = null }) => ({
    id,
    expectedCustomerId: customerId,
  });

  await t.test(
    "assignment accepts 100 in request order and rejects 101 without writes",
    async () => {
      const rows = Array.from({ length: 101 }, (_, i) => ({
        id: randomUUID(),
        ownerUserId: owner.id,
        trackingCode: "remediation-batch-" + i,
        customerId: null,
      }));
      await db.shipment.createMany({ data: rows });
      const before = await readRows(rows);
      const oversized = await post(command(rows.map(entry), target.id));
      assert.equal(oversized.status, 400);
      assert.equal(oversized.body.code, "VALIDATION_ERROR");
      assert.deepEqual(await readRows(rows), before);

      const selected = rows.slice(0, 100);
      const accepted = await post(command(selected.map(entry), target.id));
      assert.equal(accepted.status, 200, JSON.stringify(accepted.body));
      const { results, customer: actualCustomer, ...counts } = accepted.body;
      assert.deepEqual(counts, {
        requestedCount: 100,
        assignedCount: 100,
        reassignedCount: 0,
        unchangedCount: 0,
        updatedCount: 100,
      });
      assert.equal(actualCustomer.id, target.id);
      assert.deepEqual(
        results,
        selected.map(({ id }) => ({ shipmentId: id, action: "ASSIGNED" })),
      );
      const chosen = new Set(selected.map(({ id }) => id));
      const after = await readRows(rows);
      assert.equal(after.length, 101);
      for (const [i, row] of after.entries()) {
        if (!chosen.has(row.id)) {
          assert.deepEqual(row, before[i]);
        } else {
          assert.equal(row.customerId, target.id);
          assert.equal(row.updatedByUserId, owner.id);
          assert.deepEqual(
            {
              ...row,
              customerId: null,
              updatedByUserId: before[i].updatedByUserId,
              updatedAt: before[i].updatedAt,
            },
            before[i],
          );
        }
      }
    },
  );

  await t.test(
    "PostgreSQL AFTER UPDATE failure rolls back every assignment and keeps the HTTP error safe",
    async (context) => {
      const diagnostic = context.mock.method(console, "error");
      const former = await customer(owner, "Review rollback former");
      const rows = [null, former.id, null].map((customerId, i) => ({
        id: randomUUID(),
        ownerUserId: owner.id,
        trackingCode: "remediation-rollback-" + i,
        customerId,
      }));
      await db.shipment.createMany({ data: rows });
      const before = await readRows(rows);
      const assignment = command(rows.map(entry), target.id, true);
      try {
        await db.$executeRawUnsafe(`
        CREATE FUNCTION test_assignment_persistence_failure()
        RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          RAISE EXCEPTION 'TEST_ASSIGNMENT_PERSISTENCE_FAILURE';
        END;
        $$
      `);
        // The owned test DB formats a typed fixture UUID as a SQL literal for trigger DDL.
        const [{ sql }] = await db.$queryRaw`
        SELECT format(
          'CREATE TRIGGER test_assignment_persistence_failure AFTER UPDATE OF customer_id ON shipments
           FOR EACH ROW WHEN (NEW.id = %L::uuid) EXECUTE FUNCTION test_assignment_persistence_failure()',
          ${rows[1].id}::uuid
        ) AS sql
      `;
        await db.$executeRawUnsafe(sql);
        const failed = await post(assignment);
        assert.equal(failed.status, 500);
        assert.deepEqual(Object.keys(failed.body).sort(), [
          "code",
          "message",
          "requestId",
        ]);
        assert.equal(failed.body.code, "INTERNAL_ERROR");
        assert.equal(failed.body.message, "Lỗi hệ thống");
        assert.match(failed.body.requestId, /^[\da-f-]{36}$/i);
        assert.equal(failed.body.requestId, failed.requestId);
        assert.deepEqual(
          diagnostic.mock.calls
            .map(({ arguments: [log] }) => JSON.parse(log))
            .find(({ requestId }) => requestId === failed.requestId),
          {
            level: "error",
            event: "http_error",
            requestId: failed.requestId,
            status: 500,
            errorCode: "P2010",
            sqlState: "P0001",
          },
        );
        assert.deepEqual(await readRows(rows), before);
      } finally {
        try {
          await db.$executeRawUnsafe(
            "DROP TRIGGER IF EXISTS test_assignment_persistence_failure ON shipments",
          );
        } finally {
          await db.$executeRawUnsafe(
            "DROP FUNCTION IF EXISTS test_assignment_persistence_failure()",
          );
        }
      }
      const recovered = await post(assignment);
      assert.equal(recovered.status, 200);
      assert.equal(recovered.body.updatedCount, 3);
    },
  );

  await t.test(
    "search, stage and linkage compose with stable stats, exact pagination and literal matching",
    async () => {
      const origin = LogisticsStage.AT_ORIGIN_WAREHOUSE;
      const delivered = LogisticsStage.DELIVERED;
      const prefix = "remediation-filter-";
      const data = (i, overrides = {}) => ({
        id: randomUUID(),
        ownerUserId: owner.id,
        trackingCode: prefix + i,
        logisticsStage: i < 4 ? origin : delivered,
        customerId: [0, 3, 4, 7].includes(i) ? target.id : null,
        createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, i)),
        ...overrides,
      });
      const visible = Array.from({ length: 8 }, (_, i) => data(i));
      await db.shipment.createMany({
        data: [
          ...visible,
          data(8, { ownerUserId: other.id }),
          data(9, { syncHiddenAt: new Date(), missingStreak: 1 }),
        ],
      });
      const list = async (params) => {
        const result = await req("?" + new URLSearchParams(params));
        assert.equal(result.response.status, 200, JSON.stringify(result.body));
        return result.body;
      };
      for (const [params, total, indexes] of [
        [{}, 8, [7, 6, 5, 4, 3, 2, 1, 0]],
        [{ quickFilter: "linked" }, 4, [7, 4, 3, 0]],
        [{ quickFilter: "unlinked" }, 4, [6, 5, 2, 1]],
        [{ stage: origin }, 4, [3, 2, 1, 0]],
        [{ stage: origin, quickFilter: "linked" }, 2, [3, 0]],
        [{ stage: origin, quickFilter: "unlinked" }, 2, [2, 1]],
        [{ quickFilter: "unlinked", pageSize: 2 }, 4, [6, 5]],
        [{ quickFilter: "unlinked", pageSize: 2, page: 2 }, 4, [2, 1]],
        [{ quickFilter: "unlinked", pageSize: 2, page: 3 }, 4, []],
      ]) {
        const page = await list({ q: prefix, ...params });
        assert.equal(page.pagination.total, total);
        assert.equal(
          page.pagination.totalPages,
          Math.ceil(total / page.pagination.pageSize),
        );
        assert.deepEqual(
          page.shipments.map(({ id }) => id),
          indexes.map((i) => visible[i].id),
        );
        assert.deepEqual(Object.keys(page.stats).sort(), [
          "byStage",
          "claims",
          "total",
        ]);
        const perStage = params.quickFilter ? 2 : 4;
        assert.equal(page.stats.total, 2 * perStage);
        assert.equal(page.stats.byStage[origin], perStage);
        assert.equal(page.stats.byStage[delivered], perStage);
        assert.equal(page.stats.claims, null);
        assert.equal(page.claimFilterAvailable, false);
      }
      const empty = await list({ q: "remediation-absent-" + randomUUID() });
      assert.equal(empty.pagination.total, 0);
      assert.equal(empty.stats.total, 0);
      assert.deepEqual(empty.shipments, []);

      const literalCustomer = await customer(owner, "ReviewCustomer\\Needle");
      const controlCustomer = await customer(owner, "ReviewCustomerNeedle");
      const literal = data(10, {
        trackingCode: "ReviewTrack%Needle",
        customerId: literalCustomer.id,
      });
      const control = data(11, {
        trackingCode: "ReviewTrackXNeedle",
        customerId: controlCustomer.id,
      });
      await db.shipment.createMany({ data: [literal, control] });
      await db.shipmentItem.createMany({
        data: [
          { shipmentId: literal.id, lineNo: 1, name: "ReviewProduct_Needle" },
          { shipmentId: literal.id, lineNo: 2, name: "ReviewProduct_Needle" },
          { shipmentId: control.id, lineNo: 1, name: "ReviewProductXNeedle" },
        ],
      });
      for (const q of [
        "ReviewTrack%Needle",
        "ReviewProduct_Needle",
        "ReviewCustomer\\Needle",
      ]) {
        const page = await list({ q });
        assert.equal(page.pagination.total, 1);
        assert.equal(page.stats.total, 1);
        assert.deepEqual(
          page.shipments.map(({ id }) => id),
          [literal.id],
        );
      }

      const sameCustomer = data(12, { customerId: literalCustomer.id });
      const hidden = data(13, {
        customerId: literalCustomer.id,
        syncHiddenAt: new Date(),
        missingStreak: 1,
      });
      const foreignCustomer = await customer(other, "Other owner");
      const foreign = data(14, {
        ownerUserId: other.id,
        customerId: foreignCustomer.id,
      });
      const zeroCustomer = await customer(owner, "Zero shipments");
      await db.shipment.createMany({ data: [sameCustomer, hidden, foreign] });
      const first = await list({
        customerId: literalCustomer.id.toUpperCase(),
        pageSize: 1,
      });
      const second = await list({
        customerId: literalCustomer.id,
        pageSize: 1,
        page: 2,
      });
      assert.deepEqual(
        first.shipments.map(({ id }) => id),
        [sameCustomer.id],
      );
      assert.deepEqual(
        second.shipments.map(({ id }) => id),
        [literal.id],
      );
      assert.equal(first.pagination.total, 2);
      assert.equal(second.pagination.total, 2);
      assert.equal(first.stats.total, 2);
      const filtered = await list({
        customerId: literalCustomer.id,
        shipmentQ: "ReviewProduct_Needle",
      });
      assert.equal(filtered.pagination.total, 1);
      assert.deepEqual(
        filtered.shipments.map(({ id }) => id),
        [literal.id],
      );
      const customerName = await list({
        customerId: literalCustomer.id,
        shipmentQ: "ReviewCustomer",
      });
      assert.equal(customerName.pagination.total, 0);
      for (const customerId of [
        zeroCustomer.id,
        foreignCustomer.id,
        randomUUID(),
      ]) {
        const absent = await list({ customerId });
        assert.equal(absent.pagination.total, 0);
        assert.equal(absent.stats.total, 0);
        assert.deepEqual(absent.shipments, []);
      }
      for (const search of [
        "?customerId=invalid",
        "?shipmentQ=box",
        `?customerId=${literalCustomer.id}&customerId=${zeroCustomer.id}`,
      ]) {
        const invalid = await req(search);
        assert.equal(invalid.response.status, 400);
        assert.equal(invalid.body.code, "VALIDATION_ERROR");
      }
    },
  );
};
