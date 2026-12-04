import assert from "node:assert/strict";
import test from "node:test";
import {
  parseRetailQuery,
  retailQueryString,
} from "../features/retail-packages/query.ts";
import { shipmentListQuery } from "../features/retail-packages/presentation.ts";
import { readAssignmentResult } from "../features/retail-packages/response.ts";
import {
  assignmentPlan,
  assignmentCommand,
  updateSelection,
  reconcileAssignment,
} from "../features/retail-packages/assignment/assignment-plan.ts";

const target = "00000000-0000-4000-8000-000000000001";
const previous = "00000000-0000-4000-8000-000000000002";
const ids = [3, 4, 5].map((n) => "00000000-0000-4000-8000-00000000000" + n);
const draft = ids.map((id, i) => ({
  id,
  expectedCustomerId: [null, previous, target][i],
}));

test("link filter preserves false through URL and SDK query and rejects invalid input", () => {
  for (const value of [true, false]) {
    const query = parseRetailQuery(
      new globalThis.URLSearchParams({ hasCustomer: String(value) }),
    );
    assert.equal(shipmentListQuery(query).hasCustomer, value);
    assert.equal(
      new globalThis.URLSearchParams(retailQueryString(query)).get(
        "hasCustomer",
      ),
      String(value),
    );
  }
  for (const input of [
    "hasCustomer=",
    "hasCustomer=0",
    "hasCustomer=true&hasCustomer=false",
  ])
    assert.throws(() =>
      parseRetailQuery(new globalThis.URLSearchParams(input)),
    );
});

test("plan distinguishes unchanged and skipped and binds confirmation to the frozen command", () => {
  const only = assignmentPlan(draft, target, "unassigned-only");
  assert.deepEqual(
    only.submitted.map((row) => row.id),
    [ids[0]],
  );
  assert.equal(only.skipped.length, 2);
  assert.equal(assignmentCommand(only, "")?.confirmReassignment, false);
  const all = assignmentPlan(draft, target, "assign-and-reassign");
  assert.equal(all.reassigned.length, 1);
  assert.equal(all.unchanged.length, 1);
  assert.equal(assignmentCommand(all, only.key), null);
  const command = assignmentCommand(all, all.key);
  assert.equal(command.confirmReassignment, true);
  assert.deepEqual(command.shipments, draft.slice(0, 2));
  assert.notEqual(
    assignmentPlan(
      [{ ...draft[1], expectedCustomerId: target }],
      previous,
      "assign-and-reassign",
    ).key,
    all.key,
  );
  assert.equal(
    assignmentCommand(
      assignmentPlan([draft[0], draft[0]], target, "unassigned-only"),
      "",
    ),
    null,
  );
});

test("4/5/1 preview submits 4 or 9 UUIDs and never resubmits the current target", () => {
  const rows = Array.from({ length: 10 }, (_, i) => ({
    id: `00000000-0000-4000-8000-${(i + 10).toString().padStart(12, "0")}`,
    expectedCustomerId: i < 4 ? null : i < 9 ? previous : target,
  }));
  const fresh = assignmentPlan(rows, target, "unassigned-only");
  const replace = assignmentPlan(rows, target, "assign-and-reassign");
  assert.equal(assignmentCommand(fresh, "")?.shipments.length, 4);
  assert.equal(assignmentCommand(replace, replace.key)?.shipments.length, 9);
  assert.equal(
    assignmentCommand(
      assignmentPlan(rows.slice(-1), target, "assign-and-reassign"),
      "",
    ),
    null,
  );
});

test("selection is atomic at the cap and reconciliation distinguishes observed outcomes", () => {
  const existing = new Map(
    Array.from({ length: 99 }, (_, i) => [String(i), { id: String(i) }]),
  );
  assert.equal(updateSelection(existing, draft.slice(0, 2), true), null);
  const selected = updateSelection(existing, draft.slice(0, 1), true);
  assert.equal(selected.size, 100);
  assert.equal(updateSelection(selected, draft.slice(0, 1), false).size, 99);
  const command = assignmentCommand(
    assignmentPlan(draft, target, "assign-and-reassign"),
    assignmentPlan(draft, target, "assign-and-reassign").key,
  );
  assert.equal(reconcileAssignment(command, [target, target]), "target");
  assert.equal(reconcileAssignment(command, [null, previous]), "original");
  assert.equal(reconcileAssignment(command, [target, previous]), "changed");
  assert.equal(reconcileAssignment(command, [target]), "unknown");
});

test("strict assignment decoder rejects reordered, substituted and impossible HTTP success", () => {
  const plan = assignmentPlan(draft, target, "assign-and-reassign");
  const command = assignmentCommand(plan, plan.key);
  const body = {
    requestedCount: 2,
    assignedCount: 1,
    reassignedCount: 1,
    unchangedCount: 0,
    updatedCount: 2,
    customer: { id: target, name: "Customer", code: "KH1", status: "ACTIVE" },
    results: [
      { shipmentId: ids[0], action: "ASSIGNED" },
      { shipmentId: ids[1], action: "REASSIGNED" },
    ],
  };
  assert.deepEqual(readAssignmentResult(body, command), body);
  for (const bad of [
    { ...body, results: [...body.results].reverse() },
    { ...body, updatedCount: 0 },
    {
      ...body,
      results: body.results.map((r) => ({ ...r, shipmentId: ids[0] })),
    },
    { ...body, customer: { ...body.customer, status: "INACTIVE" } },
    { ...body, customer: { ...body.customer, id: previous } },
    {
      ...body,
      results: body.results.map((r) => ({ ...r, action: "UNCHANGED" })),
    },
  ])
    assert.throws(() => readAssignmentResult(bad, command));
});

test("assignment uses the generated client and propagates literal false and structured errors", async () => {
  const { createShipmentApi } = await import(
    "../features/retail-packages/api.ts"
  );
  const seen = [];
  const command = {
    customerId: target,
    shipments: [draft[0]],
    confirmReassignment: false,
  };
  const api = createShipmentApi({
    POST: async (path, input) => {
      seen.push([path, input]);
      return {
        response: new globalThis.Response(null, { status: 409 }),
        error: { code: "SHIPMENT_CUSTOMER_ASSIGNMENT_CONFLICT" },
      };
    },
    GET: async (path, input) => {
      seen.push([path, input.params.query]);
      return {
        response: new globalThis.Response(null, { status: 200 }),
        data: {},
      };
    },
  });
  await assert.rejects(
    api.assignCustomer(command),
    (error) =>
      error.status === 409 &&
      error.code === "SHIPMENT_CUSTOMER_ASSIGNMENT_CONFLICT",
  );
  await assert.rejects(
    api.list({ page: 1, pageSize: 10, hasCustomer: false }),
    /MALFORMED_RESPONSE/,
  );
  assert.deepEqual(seen, [
    ["/api/shipments/customer-assignment", { body: command }],
    ["/api/shipments", { page: 1, pageSize: 10, hasCustomer: false }],
  ]);
});
