const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  shipmentQuery,
  shipmentCustomerAssignment,
} = require("../../dist/shipment/application/shipment.input");
const {
  planCustomerAssignment,
} = require("../../dist/shipment/domain/shipment-customer-assignment");

const target = "aaaaaaaa-0000-4000-8000-000000000001";
const previous = "aaaaaaaa-0000-4000-8000-000000000002";
const shipments = [null, previous, target].map((expectedCustomerId, i) => ({
  id: "bbbbbbbb-0000-4000-8000-00000000000" + (i + 1),
  expectedCustomerId,
}));
const command = { customerId: target, shipments, confirmReassignment: true };
const facts = shipments.map(({ id, expectedCustomerId }) => ({
  id,
  customerId: expectedCustomerId,
}));

test("strict linked filter and phone normalization", () => {
  assert.equal(shipmentQuery({ hasCustomer: "false" }).hasCustomer, false);
  assert.equal(shipmentQuery({ q: "0901234567" }).searchPhone, "+84901234567");
  for (const value of ["", "1", "TRUE", true, ["true", "false"], null])
    assert.throws(() => shipmentQuery({ hasCustomer: value }), {
      code: "VALIDATION_ERROR",
    });
  assert.throws(() => shipmentQuery({ hasCustomer: "true" }, true), {
    code: "VALIDATION_ERROR",
  });
});

test("strict assignment input canonicalizes and rejects duplicate or incomplete items", () => {
  assert.deepEqual(
    shipmentCustomerAssignment({
      ...command,
      customerId: target.toUpperCase(),
    }),
    command,
  );
  for (const invalid of [
    {
      ...command,
      shipments: [
        shipments[0],
        { ...shipments[0], id: shipments[0].id.toUpperCase() },
      ],
    },
    { ...command, shipments: [{ id: shipments[0].id }] },
    { ...command, confirmReassignment: "true" },
    { ...command, shipments: [] },
    { ...command, shipments: [{ ...shipments[0], ownerUserId: target }] },
  ])
    assert.throws(() => shipmentCustomerAssignment(invalid), {
      code: "VALIDATION_ERROR",
    });
});

test("assignment plans mixed outcomes, rejects conflict and requires confirmation", () => {
  const customer = { id: target, status: "ACTIVE" };
  assert.deepEqual(
    planCustomerAssignment(customer, facts, command).map((item) => item.action),
    ["ASSIGNED", "REASSIGNED", "UNCHANGED"],
  );
  assert.throws(
    () =>
      planCustomerAssignment(customer, facts, {
        ...command,
        confirmReassignment: false,
      }),
    { code: "CUSTOMER_REASSIGNMENT_CONFIRMATION_REQUIRED" },
  );
  assert.throws(
    () =>
      planCustomerAssignment(
        customer,
        facts.toReversed().map((row) => ({ ...row, customerId: target })),
        command,
      ),
    { code: "SHIPMENT_CUSTOMER_ASSIGNMENT_CONFLICT" },
  );
  assert.throws(
    () =>
      planCustomerAssignment(
        { ...customer, status: "INACTIVE" },
        facts,
        command,
      ),
    { code: "CUSTOMER_INACTIVE" },
  );
  assert.throws(
    () => planCustomerAssignment(customer, facts.slice(1), command),
    { code: "NOT_FOUND" },
  );
});
