const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { cpus, totalmem } = require("node:os");
const { performance } = require("node:perf_hooks");
const { setTimeout: delay } = require("node:timers/promises");
const { Prisma } = require("@nexora/database");
const {
  shipmentSearchInput,
} = require("../../dist/shipment/application/shipment-search-input");
const {
  shipmentSearch,
  normalizeShipmentSearchText,
  shipmentAdvancedFilters,
  shipmentCustomerFilter,
  shipmentLinkFilter,
} = require("../../dist/shipment/infrastructure/queries/shipment-search.queries");
const {
  shipmentSearchAttributes,
} = require("../../dist/shipment/infrastructure/queries/shipment-search-attributes.queries");

const rowsPerOwner = 10000;
const sampleCount = 20;
const cond = (field, operator, value) => ({ field, operator, value });

async function seed(db, actor, tag, size) {
  await db.$executeRaw`
    INSERT INTO customers (
      owner_user_id, created_by_user_id, name, phone_normalized, note, status, updated_at
    )
    SELECT
      ${actor.id}::uuid,
      ${actor.id}::uuid,
      'Đặng Khánh ' || n,
      '+848302' || lpad(n::text, 5, '0'),
      ${tag},
      CASE WHEN n % 5 = 0 THEN 'INACTIVE' ELSE 'ACTIVE' END,
      now()
    FROM generate_series(1, 100) n
  `;
  await db.$executeRaw`
    WITH owners AS (
      SELECT id, row_number() OVER (ORDER BY code) AS customer_number
      FROM customers
      WHERE owner_user_id = ${actor.id}::uuid
        AND note = ${tag}
    ), sources AS (
      INSERT INTO sync_source_identities (
        owner_user_id, provider, external_account_id, sync_type, source_key_scheme, source_key, source_key_hash
      )
      SELECT
        ${actor.id}::uuid, 'uniship', ${tag}, 'SHIPMENT', 'fixture:v1',
        n::text, encode(sha256(convert_to(n::text, 'UTF8')), 'hex')
      FROM generate_series(150, ${size}::int, 150) n
      RETURNING id, source_key
    )
    INSERT INTO shipments (
      owner_user_id, tracking_code, logistics_stage, customer_id,
      weight_kg, last_synced_at, sync_hidden_at, missing_streak, created_at,
      source_identity_id, provider, provider_attributes
    )
    SELECT
      ${actor.id}::uuid,
      ${tag} || '-' || n,
      CASE WHEN n % 100 < 60 THEN 'DELIVERED'
           WHEN n % 100 < 80 THEN 'AT_ORIGIN_WAREHOUSE'
           WHEN n % 100 < 94 THEN 'TO_DEST_WAREHOUSE'
           ELSE 'UNKNOWN' END,
      c.id,
      CASE WHEN n % 11 = 0 THEN NULL ELSE (n % 100) / 10.0 END,
      CASE WHEN n % 9 = 0 THEN NULL ELSE now() - n * interval '1 minute' END,
      CASE WHEN n % 100 = 0 THEN now() END,
      CASE WHEN n % 100 = 0 THEN 1 ELSE 0 END,
      now() - n * interval '1 second',
      s.id,
      CASE WHEN s.id IS NOT NULL THEN 'uniship' END,
      CASE WHEN s.id IS NOT NULL THEN jsonb_build_object(
        'schemaVersion', 1, 'provider', 'uniship', 'values', jsonb_build_object(
          'providerCreatedAt', '2024-02-28T17:00:00.000Z',
          'freightUnitPrice', jsonb_build_object(
            'amount', (n % 28)::text, 'unit', 'kg',
            'currency', CASE WHEN n % 300 = 0 THEN 'CNY' ELSE 'VND' END
          )
        )
      ) END
    FROM generate_series(1, ${size}::int) n
    LEFT JOIN owners c ON c.customer_number = 1 + ((n / 5) % 100) AND n % 5 <> 0
    LEFT JOIN sources s ON s.source_key = n::text
  `;
  await db.$executeRaw`
    INSERT INTO shipment_items (shipment_id, line_no, name)
    SELECT id, l, CASE WHEN l = 2 THEN 'Đồ dùng 100%_A' ELSE 'Điện thoại mẫu ' || (split_part(tracking_code, '-', 3)::int % 250) END
    FROM shipments CROSS JOIN generate_series(1, 2) l
    WHERE owner_user_id = ${actor.id}::uuid
      AND tracking_code LIKE ${tag + "-%"}
  `;
  await db.$executeRaw`
    INSERT INTO shipment_milestones (shipment_id, milestone_code, occurred_at)
    SELECT shipments.id, m.milestone_code, shipments.created_at
    FROM shipments
    CROSS JOIN unnest(ARRAY['ORIGIN_RECEIVED', 'ORIGIN_DISPATCHED', 'DEST_RECEIVED', 'DEST_DISPATCHED']) AS m(milestone_code)
    WHERE owner_user_id = ${actor.id}::uuid
      AND tracking_code LIKE ${tag + "-%"}
      AND weight_kg > 5
  `;
  const customers = await db.customer.findMany({
    where: { ownerUserId: actor.id, note: tag },
    select: { id: true },
    orderBy: { code: "asc" },
  });
  return customers.map(({ id }) => id);
}

function summarize(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const percentile = (p) =>
    Math.round(sorted[Math.ceil(p * sorted.length) - 1] * 100) / 100;
  return { n: sorted.length, p50Ms: percentile(0.5), p95Ms: percentile(0.95) };
}

async function explain(db, owner, input) {
  const q = shipmentSearchInput(input);
  const filters = await normalizeShipmentSearchText(db, q.filters);
  const [{ "QUERY PLAN": plan }] = await db.$queryRaw(Prisma.sql`
    EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)
    SELECT s.logistics_stage, count(*)
    FROM shipments s
    ${shipmentSearchAttributes(q.filters)}
    WHERE s.owner_user_id = ${owner}::uuid
      AND s.sync_hidden_at IS NULL
      ${shipmentSearch(q, owner)}
      ${shipmentCustomerFilter(q.customerId)}
      ${shipmentLinkFilter(q.hasCustomer)}
      ${shipmentAdvancedFilters(filters)}
    GROUP BY s.logistics_stage
  `);
  function node(row) {
    return {
      kind: row["Node Type"],
      rows: row["Actual Rows"],
      filtered: row["Rows Removed by Filter"] ?? 0,
      hits: row["Shared Hit Blocks"] ?? 0,
      reads: row["Shared Read Blocks"] ?? 0,
      children: row.Plans?.map(node),
    };
  }
  return { executionMs: plan[0]["Execution Time"], plan: node(plan[0].Plan) };
}

async function benchmarkShipmentSearch({ db, owner, other, base, tokens }) {
  const tag = "AS97-" + randomBytes(4).toString("hex");
  const customers = await seed(db, owner, tag, rowsPerOwner);
  await seed(db, other, tag + "B", 1000);
  await db.$executeRaw`ANALYZE shipments`;
  await db.$executeRaw`ANALYZE shipment_items`;
  await db.$executeRaw`ANALYZE shipment_milestones`;

  const common = [
    ["default", {}, {}],
    ["tracking-quick", { q: tag + "-189" }, { q: tag + "-189" }],
    ["active-stage", { stage: "DELIVERED" }, { stage: "DELIVERED" }],
    [
      "customer-scope",
      { customerId: customers[0] },
      { customerId: customers[0] },
    ],
    ["deep-page", { page: 350, pageSize: 20 }, { page: 350, pageSize: 20 }],
  ];
  const advanced = [
    ["tracking-exact", { filters: [cond("trackingCode", "eq", tag + "-9")] }],
    ...[10, 50, 100].map((n) => [
      "tracking-" + n,
      {
        filters: [
          cond(
            "trackingCode",
            "in",
            Array.from({ length: n }, (_, i) => tag + "-" + (i + 1)),
          ),
        ],
      },
    ]),
    ...["contains", "startsWith", "endsWith", "notContains"].map((op) => [
      "tracking-" + op,
      { filters: [cond("trackingCode", op, op === "endsWith" ? "19" : tag)] },
    ]),
    ["folded-name", { q: "dien thoai" }],
    ...[1, 10, 50, 100].map((n) => [
      "customers-" + n,
      { filters: [cond("customerId", "in", customers.slice(0, n))] },
    ]),
    ["date", { filters: [cond("originReceivedAt", "from", "2026-12-14")] }],
    ["preset", { filters: [cond("lastSyncedAt", "preset", "last7Days")] }],
    ["weight", { filters: [cond("weightKg", "between", ["5", "7"])] }],
    [
      "price",
      {
        filters: [
          cond("freightUnitPrice", "gte", {
            amount: "5",
            currency: "VND",
            unit: "kg",
          }),
        ],
      },
    ],
    [
      "mixed",
      {
        q: "do dung",
        quickFilter: "linked",
        filters: [
          cond("weightKg", "between", ["5", "7"]),
          cond("logisticsStage", "in", ["DELIVERED", "UNKNOWN"]),
        ],
      },
    ],
    [
      "max-sets",
      {
        filters: [0, 1, 2].map((offset) =>
          cond(
            "trackingCode",
            "in",
            Array.from(
              { length: 100 },
              (_, i) => tag + "-" + (offset * 99 + i + 1),
            ),
          ),
        ),
      },
    ],
    [
      "max-conditions",
      {
        filters: Array.from({ length: 24 }, (_, i) =>
          cond("weightKg", "gte", "0." + String(i + 1).padStart(2, "0")),
        ),
      },
    ],
    [
      "zero",
      { q: "đồ", filters: [cond("productName", "contains", "zunused")] },
    ],
  ];
  async function query(input, token = tokens[0], expected = 200) {
    const headers = { cookie: "nexora_session=" + token };
    const start = performance.now();
    const response = await fetch(base + "/api/shipments/search", {
      method: "POST",
      headers: {
        ...headers,
        origin: "http://localhost:3001",
        "content-type": "application/json",
      },
      body: JSON.stringify(input),
    });
    const body = await response.json();
    assert.equal(
      response.status,
      expected,
      JSON.stringify({ status: response.status, code: body.code }),
    );
    if (expected === 200) assert.ok(body.shipments.length <= 100);
    else assert.equal(body.code, "INTERNAL_ERROR");
    return performance.now() - start;
  }
  const run = async (name, input, group = [tokens[0]]) => {
    const first = await Promise.all(group.map((token) => query(input, token)));
    const samples = [];
    for (let i = 0; i < sampleCount; i++) {
      samples.push(
        ...(await Promise.all(group.map((token) => query(input, token)))),
      );
    }
    console.log(
      "NEXORA_097_METRIC " +
        JSON.stringify({
          name,
          concurrent: group.length,
          firstMs: Math.round(Math.max(...first)),
          ...summarize(samples),
        }),
    );
  };

  const [postgres] =
    await db.$queryRaw`SELECT current_setting('server_version') AS version`;
  console.log(
    "NEXORA_097_ENV " +
      JSON.stringify({
        postgres: postgres.version,
        cpu: cpus()[0]?.model,
        cores: cpus().length,
        memoryMiB: Math.round(totalmem() / 1048576),
        seed: [rowsPerOwner, 1000],
      }),
  );
  for (const [name, input] of [...common, ...advanced]) await run(name, input);
  await run(
    "same-owner",
    advanced.find(([name]) => name === "mixed")[1],
    Array(4).fill(tokens[0]),
  );
  await run("mixed-owner", {}, [tokens[0], tokens[1], tokens[0], tokens[1]]);
  for (const name of ["default", "folded-name", "price", "mixed"]) {
    const [, input] = [...common, ...advanced].find(([key]) => key === name);
    console.log(
      "NEXORA_097_PLAN " +
        JSON.stringify({ name, ...(await explain(db, owner.id, input)) }),
    );
  }

  const locked = Promise.withResolvers();
  const release = Promise.withResolvers();
  const writer = db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${owner.id}::uuid FOR UPDATE`;
    locked.resolve();
    await release.promise;
  });
  await locked.promise;
  try {
    const queued = query({});
    await delay(100);
    const [{ waits }] = await db.$queryRaw`
      SELECT count(*)::int AS waits FROM pg_stat_activity
      WHERE datname = current_database()
        AND usename = 'nexora_app'
        AND wait_event_type = 'Lock'
    `;
    assert.ok(waits >= 1);
    release.resolve();
    console.log(
      "NEXORA_097_LOCK " +
        JSON.stringify({
          waitObservedMs: 100,
          queues: waits,
          elapsedMs: Math.round(await queued),
        }),
    );
  } finally {
    release.resolve();
    await writer;
  }

  const timeoutLock = Promise.withResolvers();
  const timeoutRelease = Promise.withResolvers();
  const holder = db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${owner.id}::uuid FOR UPDATE`;
    timeoutLock.resolve();
    await timeoutRelease.promise;
  });
  await timeoutLock.promise;
  let elapsed;
  try {
    elapsed = await query({}, tokens[0], 500);
    assert.ok(elapsed >= 2800 && elapsed < 6000);
  } finally {
    timeoutRelease.resolve();
    await holder;
  }
  console.log(
    "NEXORA_097_TIMEOUT " +
      JSON.stringify({
        elapsedMs: Math.round(elapsed),
        recoveredMs: Math.round(await query({})),
      }),
  );
}

module.exports = { benchmarkShipmentSearch };
