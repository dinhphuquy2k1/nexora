const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { setTimeout: delay } = require("node:timers/promises");

module.exports = async function verifyShipmentCustomerAssignment(
  t,
  { db, owner, other, base, req, token, otherToken, updateProvider },
) {
  await t.test(
    "Shipment Customer assignment over HTTP with owner scope and atomic optimistic updates",
    async (suite) => {
      let phoneSuffix = 567;
      const customer = (actor, name, status = "ACTIVE") =>
        db.customer.create({
          data: {
            ownerUserId: actor.id,
            createdByUserId: actor.id,
            phone: "+84901234" + phoneSuffix++,
            name,
            status,
          },
        });
      const target = await customer(owner, "Assignment Target");
      const former = await customer(owner, "Assignment Former", "INACTIVE");
      const foreign = await customer(other, "Foreign Assignment");
      const shipment = (
        actor,
        trackingCode,
        initialCustomerId = null,
        hidden = false,
      ) =>
        db.shipment.create({
          data: {
            ownerUserId: actor.id,
            trackingCode,
            customerId: initialCustomerId,
            ...(hidden ? { syncHiddenAt: new Date(), missingStreak: 1 } : {}),
          },
        });
      const fresh = await shipment(owner, "assignment-fixture-fresh");
      const relink = await shipment(
        owner,
        "assignment-fixture-relink",
        former.id,
      );
      const same = await shipment(owner, "assignment-fixture-same", target.id);
      const hidden = await shipment(
        owner,
        "assignment-fixture-hidden",
        null,
        true,
      );
      const foreignShipment = await shipment(
        other,
        "assignment-fixture-foreign",
      );
      const item = (row, expectedCustomerId = row.customerId) => ({
        id: row.id,
        expectedCustomerId,
      });
      async function post(
        body,
        origin = "http://localhost:3001",
        session = token,
      ) {
        const response = await fetch(
          base + "/api/shipments/customer-assignment",
          {
            method: "POST",
            headers: {
              origin,
              ...(session ? { cookie: "nexora_session=" + session } : {}),
              "content-type": "application/json",
            },
            body: JSON.stringify(body),
          },
        );
        return {
          status: response.status,
          body: await response.json(),
          requestId: response.headers.get("x-request-id"),
        };
      }
      const command = (
        shipments,
        customerId = target.id,
        confirmReassignment = false,
      ) => ({ customerId, shipments, confirmReassignment });
      const read = (id) => db.shipment.findUniqueOrThrow({ where: { id } });
      const mixed = [item(fresh), item(relink), item(same)];
      assert.equal(
        (await post(command([item(fresh)]), "http://localhost:3001", null))
          .status,
        401,
      );
      assert.equal(
        (await post(command([item(fresh)]), "https://wrong.invalid")).status,
        403,
      );
      assert.equal(
        (await post(command([item(fresh), item(fresh)]))).status,
        400,
      );
      assert.equal(
        (await post(command([item(fresh)], former.id))).body.code,
        "CUSTOMER_INACTIVE",
      );
      for (const invalid of [
        item(hidden),
        item(foreignShipment),
        { id: randomUUID(), expectedCustomerId: null },
      ])
        assert.equal((await post(command([item(fresh), invalid]))).status, 404);
      assert.equal(
        (await post(command([item(fresh)], foreign.id))).status,
        404,
      );
      assert.equal(
        (await post(command(mixed))).body.code,
        "CUSTOMER_REASSIGNMENT_CONFIRMATION_REQUIRED",
      );
      assert.equal(
        (
          await post(
            command([item(fresh), item(relink, null)], target.id, true),
          )
        ).body.code,
        "SHIPMENT_CUSTOMER_ASSIGNMENT_CONFLICT",
      );
      assert.equal((await read(fresh.id)).customerId, null);
      assert.equal((await read(relink.id)).customerId, former.id);

      const batch = await post(command(mixed, target.id, true));
      assert.equal(batch.status, 200, JSON.stringify(batch.body));
      assert.deepEqual(batch.body, {
        requestedCount: 3,
        assignedCount: 1,
        reassignedCount: 1,
        unchangedCount: 1,
        updatedCount: 2,
        customer: {
          id: target.id,
          code: target.code,
          name: target.name,
          status: target.status,
        },
        results: [
          { shipmentId: fresh.id, action: "ASSIGNED" },
          { shipmentId: relink.id, action: "REASSIGNED" },
          { shipmentId: same.id, action: "UNCHANGED" },
        ],
      });
      const unchanged = await read(same.id);
      assert.deepEqual(unchanged.updatedAt, same.updatedAt);
      assert.equal(unchanged.updatedByUserId, same.updatedByUserId);
      assert.equal((await read(fresh.id)).updatedByUserId, owner.id);
      assert.equal(
        (await post(command([item(fresh)]))).body.code,
        "SHIPMENT_CUSTOMER_ASSIGNMENT_CONFLICT",
      );

      const noOpBefore = await read(fresh.id);
      const noOp = await post(command([item(noOpBefore)]));
      assert.equal(noOp.status, 200);
      assert.equal(noOp.body.updatedCount, 0);
      assert.deepEqual(await read(fresh.id), noOpBefore);

      const race = await shipment(owner, "assignment-fixture-race");
      const second = await customer(owner, "Assignment Second");
      const concurrent = await Promise.all([
        post(command([item(race)])),
        post(command([item(race)], second.id)),
      ]);
      assert.deepEqual(
        concurrent.map((result) => result.status).sort(),
        [200, 409],
      );
      assert.equal(
        (await read(race.id)).customerId,
        concurrent.find((result) => result.status === 200).body.customer.id,
      );

      const unlinked = await shipment(owner, "assignment-fixture-unlinked");
      await db.shipmentItem.createMany({
        data: [1, 2].map((lineNo) => ({
          shipmentId: unlinked.id,
          lineNo,
          name: "unique-assignment-product",
        })),
      });
      const filtered = await req(
        "?q=assignment-fixture&quickFilter=unlinked&pageSize=1",
      );
      assert.equal(filtered.response.status, 200);
      assert.equal(filtered.body.pagination.total, 1);
      assert.equal(filtered.body.stats.total, 1);
      assert.deepEqual(Object.keys(filtered.body.stats).sort(), [
        "byStage",
        "claims",
        "total",
      ]);
      assert.equal(filtered.body.shipments[0].id, unlinked.id);
      assert.equal(filtered.body.shipments[0].customer, null);
      const product = await req("?q=unique-assignment-product");
      assert.equal(product.body.pagination.total, 1);
      assert.equal(product.body.shipments[0].id, unlinked.id);
      for (const q of ["Assignment Target", target.code, "0901234567"]) {
        const search = await req(
          "?quickFilter=linked&q=" + encodeURIComponent(q),
        );
        assert.equal(search.response.status, 200);
        assert.ok(search.body.shipments.some((entry) => entry.id === fresh.id));
      }
      await db.customer.update({
        where: { id: target.id },
        data: { name: "Assignment Renamed", status: "INACTIVE" },
      });
      const detail = await req("/" + fresh.id);
      assert.equal(detail.response.status, 200);
      assert.equal(detail.body.shipment.customerId, target.id);
      assert.equal(detail.body.shipment.customer.name, "Assignment Renamed");
      assert.equal(detail.body.shipment.customer.status, "INACTIVE");
      assert.equal(
        (await post(command([item(fresh, target.id)]))).body.code,
        "CUSTOMER_INACTIVE",
      );
      assert.equal(
        (await post(command([item(fresh, target.id)], second.id, true))).status,
        200,
      );

      const providerKey = "assignment-provider";
      await updateProvider(providerKey, "assignment-provider-original");
      const providerRoot = await db.shipment.findFirstOrThrow({
        where: {
          ownerUserId: owner.id,
          trackingCode: "assignment-provider-original",
        },
      });
      assert.equal(providerRoot.customerId, null);
      assert.ok(providerRoot.sourceIdentityId);
      assert.equal(providerRoot.provider, "uniship");
      const [firstAssignment, competingAssignment] = await Promise.all([
        post(command([item(providerRoot)], second.id)),
        post(command([item(providerRoot)], second.id)),
        updateProvider(providerKey, "assignment-provider-updated"),
      ]);
      const providerRace = [firstAssignment, competingAssignment];
      assert.deepEqual(
        providerRace.map(({ status }) => status).sort(),
        [200, 409],
      );
      const assignedProvider = providerRace.find(
        ({ status }) => status === 200,
      );
      assert.deepEqual(assignedProvider.body.results, [
        { shipmentId: providerRoot.id, action: "ASSIGNED" },
      ]);
      assert.equal(
        providerRace.find(({ status }) => status === 409).body.code,
        "SHIPMENT_CUSTOMER_ASSIGNMENT_CONFLICT",
      );
      const providerAssigned = await read(providerRoot.id);
      assert.equal(providerAssigned.customerId, second.id);
      assert.equal(providerAssigned.updatedByUserId, owner.id);
      const noOpProvider = await post(
        command([item(providerAssigned)], second.id),
      );
      assert.equal(noOpProvider.status, 200);
      assert.equal(noOpProvider.body.updatedCount, 0);
      assert.deepEqual(noOpProvider.body.results, [
        { shipmentId: providerRoot.id, action: "UNCHANGED" },
      ]);
      assert.deepEqual(await read(providerRoot.id), providerAssigned);

      let providerAfter = providerAssigned;
      assert.equal(providerAfter.trackingCode, "assignment-provider-updated");

      async function changeWhileAssignmentWaits(input, lockOwner, change) {
        let waiting;
        try {
          await db.$transaction(async (tx) => {
            const [held] =
              await tx.$queryRaw`SELECT pg_backend_pid() AS pid FROM users WHERE id = ${lockOwner.id}::uuid FOR UPDATE`;
            waiting = input();
            const deadline = Date.now() + 2500;
            let blocked = false;
            while (Date.now() < deadline && !blocked) {
              const [result] = await db.$queryRaw`
              SELECT EXISTS (
                SELECT 1
                FROM pg_stat_activity
                WHERE ${held.pid}::int = ANY(pg_blocking_pids(pid))
              ) AS blocked
            `;
              blocked = result.blocked;
              if (!blocked) await delay(20);
            }
            assert.equal(
              blocked,
              true,
              "assignment must wait behind the held owner lock",
            );
            await change(tx);
          });
        } finally {
          if (waiting) await waiting.catch(() => {});
        }
        return waiting;
      }

      const lifecycle = await changeWhileAssignmentWaits(
        () => post(command([item(unlinked)], second.id)),
        owner,
        (tx) =>
          tx.customer.update({
            where: { id: second.id },
            data: { status: "INACTIVE" },
          }),
      );
      assert.equal(lifecycle.body.code, "CUSTOMER_INACTIVE");
      assert.equal((await read(unlinked.id)).customerId, null);
      await db.customer.update({
        where: { id: second.id },
        data: { status: "ACTIVE" },
      });

      const visibility = await changeWhileAssignmentWaits(
        () => post(command([item(providerAfter)], target.id, true)),
        owner,
        (tx) =>
          tx.shipment.update({
            where: { id: providerRoot.id },
            data: { syncHiddenAt: new Date(), missingStreak: 1 },
          }),
      );
      assert.equal(visibility.status, 404);
      providerAfter = await read(providerRoot.id);
      assert.equal(providerAfter.customerId, second.id);
      await db.shipment.update({
        where: { id: providerRoot.id },
        data: { syncHiddenAt: null, missingStreak: 0 },
      });
      assert.equal(
        (await req("/" + providerRoot.id)).body.shipment.customerId,
        second.id,
      );

      await require("./shipment-assignment-remediation.cjs")(suite, {
        db,
        owner,
        other,
        customer,
        post,
        command,
        req,
      });
      await suite.test(
        "Search waits behind Assignment and reads the committed link",
        async () => {
          const blockedBy = async (blocker) => {
            const deadline = Date.now() + 1500;
            while (Date.now() < deadline) {
              const [waiting] = await db.$queryRaw`
              SELECT pid FROM pg_stat_activity
              WHERE usename = 'nexora_app'
                AND ${blocker}::int = ANY(pg_blocking_pids(pid))
            `;
              if (waiting) return waiting.pid;
              await delay(20);
            }
            assert.fail(
              "expected PostgreSQL to observe the blocked transaction",
            );
          };
          let assignment;
          let search;
          try {
            await db.$transaction(async (tx) => {
              const [{ pid }] = await tx.$queryRaw`
              SELECT pg_backend_pid() AS pid FROM shipments
              WHERE id = ${unlinked.id}::uuid FOR UPDATE
            `;
              assignment = post(command([item(unlinked)], second.id));
              const assignmentPid = await blockedBy(pid);
              search = req(
                "?quickFilter=linked&q=" +
                  encodeURIComponent(unlinked.trackingCode),
              );
              await blockedBy(assignmentPid);
            });
          } finally {
            await Promise.allSettled([assignment, search]);
          }
          assert.equal((await assignment).status, 200);
          const result = await search;
          assert.equal(result.response.status, 200);
          assert.equal(result.body.stats.total, 1);
          assert.deepEqual(
            result.body.shipments.map(({ id, customerId }) => ({
              id,
              customerId,
            })),
            [{ id: unlinked.id, customerId: second.id }],
          );
        },
      );
      const disabled = await changeWhileAssignmentWaits(
        () =>
          post(
            command([item(foreignShipment)], foreign.id),
            "http://localhost:3001",
            otherToken,
          ),
        other,
        (tx) =>
          tx.user.update({
            where: { id: other.id },
            data: { status: "DISABLED" },
          }),
      );
      assert.equal(disabled.status, 401);
      assert.equal((await read(foreignShipment.id)).customerId, null);
      await db.shipment.update({
        where: { id: same.id },
        data: { customerId: foreign.id },
      });
      assert.equal(
        (await req("?q=Foreign%20Assignment")).body.pagination.total,
        0,
      );
      assert.equal((await req("/" + same.id)).response.status, 500);
    },
  );
};
