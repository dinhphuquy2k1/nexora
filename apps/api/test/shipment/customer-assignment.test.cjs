const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  shipmentHistoryQuery,
  shipmentCustomerAssignment,
} = require("../../dist/shipment/application/shipment.input");
const {
  shipmentSearchInput,
} = require("../../dist/shipment/application/shipment-search-input");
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
  assert.equal(
    shipmentSearchInput({ quickFilter: "unlinked" }).hasCustomer,
    false,
  );
  assert.equal(
    shipmentSearchInput({ q: "0901234567" }).searchPhone,
    "+84901234567",
  );
  for (const value of ["", "1", "TRUE", true, ["true", "false"], null])
    assert.throws(() => shipmentSearchInput({ quickFilter: value }), {
      code: "VALIDATION_ERROR",
    });
  assert.throws(() => shipmentHistoryQuery({ quickFilter: "linked" }), {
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

test("assignment parser enforces the literal 100-shipment upper boundary", () => {
  const makeBatch = (size) => ({
    ...command,
    shipments: Array.from({ length: size }, (_, i) => ({
      id: "bbbbbbbb-0000-4000-8000-" + String(i + 1).padStart(12, "0"),
      expectedCustomerId: null,
    })),
  });
  for (const size of [1, 99, 100])
    assert.equal(
      shipmentCustomerAssignment(makeBatch(size)).shipments.length,
      size,
    );
  for (const size of [0, 101])
    assert.throws(() => shipmentCustomerAssignment(makeBatch(size)), {
      code: "VALIDATION_ERROR",
    });
});

test("ShipmentService passes trusted owner and actor separately and rejects forged attribution", async () => {
  const {
    ShipmentService,
  } = require("../../dist/shipment/application/shipment.service");
  const calls = [];
  const service = new ShipmentService(
    {},
    {
      assignCustomer: async (...args) => {
        calls.push(args);
      },
    },
  );
  await service.assignCustomer(
    { id: previous },
    { ...command, customerId: target.toUpperCase() },
  );
  assert.deepEqual(calls, [[previous, previous, command]]);
  for (const field of [
    "actorId",
    "owner",
    "ownerId",
    "ownerUserId",
    "updatedByUserId",
  ])
    await assert.rejects(
      service.assignCustomer({ id: previous }, { ...command, [field]: target }),
      (error) => error.getStatus() === 400,
    );
  assert.equal(calls.length, 1);
});

test("assignment SQL binds updater to trusted actor independently from owner scope", async () => {
  const { Prisma } = require("@nexora/database");
  const {
    ShipmentAdapter,
  } = require("../../dist/shipment/infrastructure/shipment.adapter");
  const adapter = new ShipmentAdapter("unused");
  const queries = [];
  adapter.instance = {
    $transaction: (fn) =>
      fn({
        async $queryRaw(parts, ...values) {
          const query = Prisma.sql(parts, ...values);
          queries.push(query);
          if (query.sql.includes("FROM users")) return [{ status: "ACTIVE" }];
          if (query.sql.includes("FROM customers"))
            return [
              { id: target, code: "KH1", name: "Fixture", status: "ACTIVE" },
            ];
          if (query.sql.includes("FROM shipments")) return [facts[0]];
          return [{ id: facts[0].id }];
        },
      }),
  };
  // Distinct IDs test SQL binding in isolation. The HTTP owner resolver keeps them equal.
  const owner = previous;
  const actorId = shipments[2].id;
  await adapter.assignCustomer(owner, actorId, {
    ...command,
    shipments: [shipments[0]],
  });
  assert.equal(queries.length, 4);
  assert.deepEqual(queries[0].values, [owner]);
  assert.deepEqual(queries[1].values, [target, owner]);
  assert.deepEqual(queries[2].values, [owner, [shipments[0].id]]);
  assert.match(queries[3].sql, /updated_by_user_id = \?::uuid/);
  assert.deepEqual(queries[3].values, [
    target,
    actorId,
    owner,
    [shipments[0].id],
    target,
  ]);
});

test("Shipment read accepts exact Customer identity and literal preview query", () => {
  const customerId = "ABCDEF00-0000-4000-8000-000000000001";
  assert.deepEqual(shipmentSearchInput({ customerId, shipmentQ: "BOX_%" }), {
    page: 1,
    pageSize: 20,
    customerId: customerId.toLowerCase(),
    shipmentQ: "BOX_%",
    filters: [],
  });
  for (const query of [
    { customerId: "foreign-name" },
    { customerId: [customerId] },
    { shipmentQ: "box" },
    { customerId, q: "box", shipmentQ: "two" },
    { customerId, shipmentQ: "x\0" },
  ])
    assert.throws(() => shipmentSearchInput(query), {
      code: "VALIDATION_ERROR",
    });
});
