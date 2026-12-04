import assert from "node:assert/strict";
import { createWorkspaceApiClient } from "../apps/web/lib/api/workspace-client.ts";
import { createCustomerApi } from "../apps/web/features/customers/api.ts";
import { createShipmentApi } from "../apps/web/features/retail-packages/api.ts";

export async function verifyWebShipmentAssignment({
  base,
  origin,
  token,
  ownerShipments,
  foreignShipment,
  targetId,
  targetQuery,
  inactiveId,
  replacementId,
}) {
  const client = (session, requestOrigin) => {
    const sdk = createWorkspaceApiClient(base);
    sdk.use({
      onRequest({ request }) {
        request.headers.set("origin", requestOrigin);
        if (session) request.headers.set("cookie", "nexora_session=" + session);
      },
    });
    return sdk;
  };
  const sdk = client(token, origin);
  const api = createShipmentApi(sdk);
  const customers = createCustomerApi(sdk);
  const page = await customers.list({
    q: targetQuery,
    status: "ACTIVE",
    page: 1,
    pageSize: 10,
  });
  assert.ok(page.customers.some(({ id }) => id === targetId));
  assert.ok(page.customers.every(({ status }) => status === "ACTIVE"));
  const [first, second, third] = ownerShipments;
  const input = (ids, customerId = targetId, confirmReassignment = false) => ({
    customerId,
    shipments: ids.map(([id, expectedCustomerId]) => ({
      id,
      expectedCustomerId,
    })),
    confirmReassignment,
  });
  const reject = async (command, status, code, adapter = api) =>
    assert.rejects(
      adapter.assignCustomer(command),
      (error) =>
        error.status === status && (code === undefined || error.code === code),
    );

  await reject(
    input([[first, null]]),
    401,
    undefined,
    createShipmentApi(client(null, origin)),
  );
  await reject(
    input([[first, null]]),
    403,
    undefined,
    createShipmentApi(client(token, "https://wrong.invalid")),
  );
  await reject(input([[first, null]], inactiveId), 409, "CUSTOMER_INACTIVE");
  await reject(
    input([
      [first, null],
      [foreignShipment, null],
    ]),
    404,
  );
  assert.equal((await api.get(first)).customerId, null);

  const unlinked = await api.list({
    q: "web-assignment-proof",
    page: 1,
    pageSize: 10,
    hasCustomer: false,
  });
  assert.equal(unlinked.pagination.total, 3);
  const attached = await api.assignCustomer(input([[first, null]]));
  assert.equal(attached.assignedCount, 1);
  assert.equal((await api.get(first)).customerId, targetId);

  await reject(
    input(
      [
        [first, null],
        [second, null],
      ],
      replacementId,
      true,
    ),
    409,
    "SHIPMENT_CUSTOMER_ASSIGNMENT_CONFLICT",
  );
  assert.equal((await api.get(second)).customerId, null);
  const reassigned = await api.assignCustomer(
    input([[first, targetId]], replacementId, true),
  );
  assert.equal(reassigned.reassignedCount, 1);

  const bulk = await api.assignCustomer(
    input(
      [
        [first, replacementId],
        [second, null],
        [third, null],
      ],
      targetId,
      true,
    ),
  );
  assert.deepEqual(
    bulk.results.map(({ action }) => action),
    ["REASSIGNED", "ASSIGNED", "ASSIGNED"],
  );
  const linked = await api.list({
    q: "web-assignment-proof",
    page: 1,
    pageSize: 10,
    hasCustomer: true,
  });
  assert.equal(linked.pagination.total, 3);
  assert.deepEqual(linked.stats, unlinked.stats);
  assert.ok(
    linked.shipments.every(({ customerId }) => customerId === targetId),
  );
  assert.equal((await api.get(first)).customerId, targetId);
  const remaining = await api.list({
    q: "web-assignment-proof",
    page: 1,
    pageSize: 10,
    hasCustomer: false,
  });
  assert.equal(remaining.pagination.total, 0);
}
