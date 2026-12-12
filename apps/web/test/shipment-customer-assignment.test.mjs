import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import { createWorkspaceApiClient } from "../lib/api/workspace-client.ts";
import { createShipmentApi } from "../features/retail-packages/api.ts";
import {
  assignmentFailure,
  formatAssignmentReconciliationError,
  ShipmentApiError,
} from "../features/retail-packages/errors.ts";
import { readShipmentCustomerAssignment } from "../features/retail-packages/response.ts";
import {
  buildAssignmentCommand,
  classifyAssignmentObservation,
} from "../features/retail-packages/shipment-assignment-policy.ts";

const shipmentId = "aaaaaaaa-1111-4111-8111-111111111111";
const target = {
  id: "bbbbbbbb-2222-4222-8222-222222222222",
  code: "C1",
  name: "Customer",
  status: "ACTIVE",
};
const original = {
  ...target,
  id: "cccccccc-3333-4333-8333-333333333333",
  status: "INACTIVE",
};
const command = {
  customerId: target.id,
  shipments: [{ id: shipmentId, expectedCustomerId: null }],
  confirmReassignment: false,
};
const result = {
  customer: target,
  requestedCount: 1,
  assignedCount: 1,
  reassignedCount: 0,
  unchangedCount: 0,
  updatedCount: 1,
  results: [{ shipmentId, action: "ASSIGNED" }],
};

test("SDK dispatches the generated endpoint with the exact body and rejects HTTP failures", async (t) => {
  const seen = [];
  const server = createServer(async (req, res) => {
    let buffer = "";
    for await (const chunk of req) buffer += chunk;
    seen.push([req.method, req.url, JSON.parse(buffer)]);
    res.setHeader("content-type", "application/json");
    if (seen.length === 3) {
      res.statusCode = 409;
      res.end(JSON.stringify({ code: "CUSTOMER_INACTIVE" }));
    } else {
      res.end(
        JSON.stringify(
          seen.length === 1
            ? result
            : {
                ...result,
                assignedCount: 0,
                reassignedCount: 1,
                results: [{ shipmentId, action: "REASSIGNED" }],
              },
        ),
      );
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const api = createShipmentApi(
    createWorkspaceApiClient(`http://127.0.0.1:${server.address().port}`),
  );
  const reassign = {
    ...command,
    shipments: [{ id: shipmentId, expectedCustomerId: original.id }],
    confirmReassignment: true,
  };
  assert.deepEqual(await api.assignCustomer(command), result);
  assert.equal(
    (await api.assignCustomer(reassign)).results[0].action,
    "REASSIGNED",
  );
  await assert.rejects(api.assignCustomer(command), {
    status: 409,
    code: "CUSTOMER_INACTIVE",
  });
  assert.deepEqual(
    seen.map((row) => row.slice(0, 2)),
    Array(3).fill(["POST", "/api/shipments/customer-assignment"]),
  );
  assert.deepEqual(
    seen.map((row) => row[2]),
    [command, reassign, command],
  );
});

test("result validation rejects malformed identities, shapes and contradictory counts", () => {
  for (const invalid of [
    null,
    { ...result, customer: { ...target, id: original.id } },
    { ...result, customer: { ...target, id: "invalid" } },
    { ...result, customer: { ...target, status: "INACTIVE" } },
    { ...result, customer: { ...target, name: " " } },
    { ...result, customer: { ...target, code: "" } },
    { ...result, results: [] },
    { ...result, results: [result.results[0], result.results[0]] },
    { ...result, results: [{ shipmentId: target.id, action: "ASSIGNED" }] },
    { ...result, results: [{ shipmentId, action: "REASSIGNED" }] },
    { ...result, results: [{ shipmentId, action: "OTHER" }] },
    { ...result, assignedCount: -1 },
    { ...result, requestedCount: 1.5 },
    { ...result, requestedCount: 2 },
    { ...result, updatedCount: Number.MAX_SAFE_INTEGER + 1 },
    { ...result, updatedCount: 0 },
    { ...result, assignedCount: 0, reassignedCount: 1 },
  ])
    assert.throws(
      () => readShipmentCustomerAssignment(invalid, command),
      /MALFORMED_RESPONSE/,
    );
  assert.equal(
    readShipmentCustomerAssignment(result, {
      ...command,
      customerId: target.id.toUpperCase(),
      shipments: [{ id: shipmentId.toUpperCase(), expectedCustomerId: null }],
    }),
    result,
  );
  const unchanged = {
    ...result,
    assignedCount: 0,
    unchangedCount: 1,
    updatedCount: 0,
    results: [{ shipmentId, action: "UNCHANGED" }],
  };
  assert.equal(
    readShipmentCustomerAssignment(unchanged, {
      ...command,
      shipments: [{ id: shipmentId, expectedCustomerId: target.id }],
    }),
    unchanged,
  );
});

test("only exact eligible assignment or tuple-confirmed reassignment produces a command", () => {
  const unlinked = { id: shipmentId, customerId: null, customer: null };
  assert.deepEqual(buildAssignmentCommand(unlinked, target, null), {
    ok: true,
    command,
  });
  for (const [shipment, customer] of [
    [unlinked, null],
    [{ ...unlinked, id: "TRACKING" }, target],
    [unlinked, { ...target, id: "invalid" }],
    [unlinked, { ...target, status: "INACTIVE" }],
    [{ ...unlinked, customer: target }, target],
  ])
    assert.equal(buildAssignmentCommand(shipment, customer, null).ok, false);
  const same = { ...unlinked, customerId: target.id, customer: target };
  assert.deepEqual(buildAssignmentCommand(same, target, null), {
    ok: true,
    command: {
      ...command,
      shipments: [{ id: shipmentId, expectedCustomerId: target.id }],
    },
  });
  const linked = { ...unlinked, customerId: original.id, customer: original };
  const tuple = {
    shipmentId,
    expectedCustomerId: original.id,
    targetCustomerId: target.id,
  };
  for (const confirmation of [
    null,
    { ...tuple, shipmentId: target.id },
    { ...tuple, expectedCustomerId: target.id },
    { ...tuple, targetCustomerId: original.id },
  ])
    assert.equal(
      buildAssignmentCommand(linked, target, confirmation).ok,
      false,
    );
  assert.deepEqual(buildAssignmentCommand(linked, target, tuple), {
    ok: true,
    command: {
      ...command,
      shipments: [{ id: shipmentId, expectedCustomerId: original.id }],
      confirmReassignment: true,
    },
  });
  assert.equal(
    classifyAssignmentObservation(command, unlinked),
    "original-observed",
  );
  assert.equal(
    classifyAssignmentObservation(command, { customerId: target.id }),
    "target-observed",
  );
  assert.equal(
    classifyAssignmentObservation(command, linked),
    "different-observed",
  );
});

test("failure classification uses status and code with safe messages", () => {
  for (const [status, code, reason] of [
    [400, "VALIDATION_ERROR", "validation"],
    [401, "", "unauthenticated"],
    [403, "", "forbidden"],
    [404, "", "not-found"],
    [409, "CUSTOMER_INACTIVE", "customer-inactive"],
    [
      409,
      "CUSTOMER_REASSIGNMENT_CONFIRMATION_REQUIRED",
      "confirmation-required",
    ],
    [409, "SHIPMENT_CUSTOMER_ASSIGNMENT_CONFLICT", "conflict"],
    [409, "OTHER", "rejected"],
    [422, "OTHER", "rejected"],
    [503, "CUSTOMER_INACTIVE", "unknown"],
  ]) {
    const failure = assignmentFailure(
      new ShipmentApiError(status, {
        code,
        requestId: "req-1",
        message: "secret",
      }),
    );
    assert.equal(failure.reason, reason);
    assert.equal(
      failure.outcome,
      reason === "unknown" ? "unknown" : "rejected",
    );
    assert.equal(failure.requestId, "req-1");
    assert.doesNotMatch(failure.message, /secret/);
  }
  assert.equal(
    assignmentFailure(new globalThis.DOMException("Aborted", "AbortError"))
      .outcome,
    "unknown",
  );
  assert.equal(
    assignmentFailure(new Error("MALFORMED_RESPONSE")).outcome,
    "unknown",
  );
});

test("batch validation uses ordered unique IDs, expected action and actual histogram", () => {
  const second = "dddddddd-4444-4444-8444-444444444444";
  const third = "eeeeeeee-5555-4555-8555-555555555555";
  const batch = {
    ...command,
    confirmReassignment: true,
    shipments: [
      ...command.shipments,
      { id: second, expectedCustomerId: original.id },
      { id: third, expectedCustomerId: target.id },
    ],
  };
  const batchResult = {
    ...result,
    requestedCount: 3,
    assignedCount: 1,
    reassignedCount: 1,
    unchangedCount: 1,
    updatedCount: 2,
    results: [
      ...result.results,
      { shipmentId: second, action: "REASSIGNED" },
      { shipmentId: third, action: "UNCHANGED" },
    ],
  };
  assert.equal(readShipmentCustomerAssignment(batchResult, batch), batchResult);
  assert.throws(
    () =>
      readShipmentCustomerAssignment(
        { ...batchResult, results: batchResult.results.toReversed() },
        batch,
      ),
    /MALFORMED_RESPONSE/,
  );
  assert.throws(
    () =>
      readShipmentCustomerAssignment(batchResult, {
        ...batch,
        confirmReassignment: false,
      }),
    /MALFORMED_RESPONSE/,
  );
  assert.throws(
    () =>
      readShipmentCustomerAssignment(
        {
          ...batchResult,
          results: [
            batchResult.results[0],
            batchResult.results[0],
            batchResult.results[2],
          ],
        },
        batch,
      ),
    /MALFORMED_RESPONSE/,
  );
});

test("reconciliation feedback distinguishes the write outcome from the read failure", () => {
  const prefixes = {
    confirmed: "Đã xác nhận thao tác cập nhật.",
    rejected: "Yêu cầu cập nhật đã bị từ chối.",
    unknown: "Chưa xác định được kết quả cập nhật.",
  };
  for (const [outcome, prefix] of Object.entries(prefixes)) {
    for (const [status, suffix] of [
      [401, "Cần xác thực lại để tiếp tục đối chiếu."],
      [403, "Không thể đối chiếu dữ liệu do quyền truy cập."],
      [404, "Kiện hàng hiện không khả dụng để đối chiếu."],
      [500, "Chưa thể tải dữ liệu đối chiếu."],
    ]) {
      assert.equal(
        formatAssignmentReconciliationError(
          outcome,
          new ShipmentApiError(status, { message: "private" }),
        ),
        outcome === "unknown" && status === 500
          ? "Chưa thể xác nhận kết quả cập nhật của kiện hàng này."
          : `${prefix} ${suffix}`,
      );
    }
  }
  assert.equal(
    assignmentFailure(new ShipmentApiError(401, {})).message,
    "Cần xác thực lại để tiếp tục.",
  );
});
