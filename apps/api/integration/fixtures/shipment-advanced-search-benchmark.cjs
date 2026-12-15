const assert = require("node:assert/strict");
const { createRequire } = require("node:module");
const { join } = require("node:path");
const { randomBytes } = require("node:crypto");
const { cpus, totalmem } = require("node:os");
const { performance } = require("node:perf_hooks");
const { URLSearchParams } = require("node:url");
const { setTimeout: delay } = require("node:timers/promises");
const { Prisma } = require("@nexora/database");
const { loginWithMfa } = require("../../test/helpers/mfa-fixture.cjs");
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
      FROM generate_series(6, ${size}::int, 6) n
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
            'currency', CASE WHEN n % 12 = 0 THEN 'CNY' ELSE 'VND' END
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
  await db.$executeRaw`
    INSERT INTO shipment_charges (shipment_id, line_no, charge_code, amount, currency)
    SELECT id, 1, 'UNIT_PRICE', 10, 'VND'
    FROM shipments
    WHERE owner_user_id = ${actor.id}::uuid
      AND tracking_code LIKE ${tag + "-%"}
      AND split_part(tracking_code, '-', 3)::int % 25 = 0
      AND provider_attributes IS NULL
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

async function request(url, token, input) {
  const started = performance.now();
  const headers = { cookie: "nexora_session=" + token };
  const options =
    input === undefined
      ? { headers }
      : {
          method: "POST",
          headers: {
            ...headers,
            origin: "http://localhost:3001",
            "content-type": "application/json",
          },
          body: JSON.stringify(input),
        };
  const response = await fetch(url, options);
  const body = await response.json();
  return { response, body, elapsedMs: performance.now() - started };
}

async function compareBaseline(base, common, token, apiDir) {
  const deps = createRequire(join(apiDir, "package.json"));
  const { NestFactory } = deps("@nestjs/core");
  const { AppModule } = deps("./dist/app.module");
  const { configure } = deps("./dist/http");
  const old = await NestFactory.create(AppModule, {
    logger: false,
    abortOnError: false,
  });
  try {
    configure(old);
    await old.listen(0, "127.0.0.1");
    const oldBase = await old.getUrl();
    for (const [name, next, previous] of common) {
      const sample = async () => {
        const legacy = await request(
          oldBase + "/api/shipments?" + new URLSearchParams(previous),
          token,
        );
        const candidate = await request(
          base + "/api/shipments/search",
          token,
          next,
        );
        assert.equal(legacy.response.status, 200);
        assert.equal(candidate.response.status, 200);
        assert.deepEqual(candidate.body.pagination, legacy.body.pagination);
        assert.deepEqual(candidate.body.stats, legacy.body.stats);
        assert.deepEqual(
          candidate.body.shipments.map(({ id }) => id),
          legacy.body.shipments.map(({ id }) => id),
        );
        return [legacy.elapsedMs, candidate.elapsedMs];
      };
      await sample();
      const pairs = [];
      for (let i = 0; i < sampleCount; i++) pairs.push(await sample());
      console.log(
        "NEXORA_097_COMPARISON " +
          JSON.stringify({
            name,
            get: summarize(pairs.map(([value]) => value)),
            post: summarize(pairs.map(([, value]) => value)),
          }),
      );
    }
  } finally {
    await old.close();
  }
}

async function measureReadStatements(reader, ownerId, cases) {
  const original = reader.client;
  let measured;
  const classify = (sql) => {
    if (sql.includes("set_config('lock_timeout'")) return "timeoutSetup";
    if (sql.includes("FOR UPDATE")) return "actorLock";
    if (sql.includes("GROUP BY c.position")) return "operandNormalization";
    if (sql.includes("GROUP BY s.logistics_stage")) return "groupedCounts";
    if (sql.includes("OFFSET")) return "page";
    return "childBatch";
  };
  reader.instance = {
    $transaction: (callback, options) =>
      original.$transaction(
        (tx) =>
          callback(
            new Proxy(tx, {
              get(target, key) {
                if (key !== "$queryRaw") return Reflect.get(target, key);
                return async (first, ...values) => {
                  const statement =
                    Array.isArray(first) && Object.hasOwn(first, "raw")
                      ? Prisma.sql(first, ...values)
                      : first;
                  const started = performance.now();
                  try {
                    return await target.$queryRaw(statement);
                  } finally {
                    const phase = classify(statement.sql);
                    measured[phase] =
                      (measured[phase] ?? 0) + performance.now() - started;
                    measured.statements++;
                  }
                };
              },
            }),
          ),
        options,
      ),
  };
  try {
    for (const [name, input] of cases) {
      const profile = [];
      for (let i = 0; i <= sampleCount; i++) {
        measured = { statements: 0 };
        await reader.search(ownerId, shipmentSearchInput(input));
        if (i > 0) profile.push(measured);
      }
      console.log(
        "NEXORA_097_SQL " +
          JSON.stringify({
            name,
            adapterStatements: [
              ...new Set(profile.map((sample) => sample.statements)),
            ],
            timings: Object.fromEntries(
              Object.keys(profile[0])
                .filter((key) => key !== "statements")
                .map((key) => [
                  key,
                  summarize(profile.map((sample) => sample[key])),
                ]),
            ),
          }),
      );
    }
  } finally {
    reader.instance = original;
  }
}

async function benchmarkShipmentSearch({
  db,
  owner,
  other,
  base,
  tokens,
  reader,
  identity,
  hash,
}) {
  const tag = "AS97-" + randomBytes(4).toString("hex");
  const customers = await seed(db, owner, tag, rowsPerOwner);
  await seed(db, other, tag + "B", rowsPerOwner);
  const peers = [[tag + "B", tokens[1]]];
  for (const suffix of ["C", "D"]) {
    const peerTag = tag + suffix;
    const actor = await db.user.create({
      data: {
        username: peerTag.toLowerCase(),
        role: "OPERATOR",
        credential: { create: { passwordHash: hash } },
      },
    });
    const { token } = await loginWithMfa(
      identity,
      actor.username,
      "ShipmentFixturePass123!",
    );
    await seed(db, actor, peerTag, rowsPerOwner);
    peers.push([peerTag, token]);
  }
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
  const mixed = (prefix) => ({
    ...advanced.find(([name]) => name === "mixed")[1],
    filters: [
      ...advanced.find(([name]) => name === "mixed")[1].filters,
      cond("trackingCode", "startsWith", prefix + "-"),
    ],
  });
  const heavy = {
    ...mixed(tag),
    filters: [
      ...mixed(tag).filters,
      cond("productName", "contains", "dien thoai mau"),
      cond("productName", "eq", "do dung 100%_a"),
      ...Array.from({ length: 19 }, (_, i) =>
        cond("productName", "notContains", "khong ton tai " + i),
      ),
    ],
  };
  const typed = {
    filters: [
      cond("trackingCode", "startsWith", tag + "-"),
      cond("providerCreatedAt", "eq", "2024-02-29"),
      cond("freightUnitPrice", "gte", {
        amount: "5",
        currency: "VND",
        unit: "kg",
      }),
    ],
  };
  const zero = {
    ...heavy,
    filters: [
      ...heavy.filters.slice(0, -1),
      cond("productName", "startsWith", "no fixture contains this"),
    ],
  };
  const seededRows = Array.from({ length: rowsPerOwner }, (_, i) => i + 1);
  const mixedTotal = seededRows.filter(
    (n) =>
      n % 100 !== 0 &&
      n % 5 !== 0 &&
      n % 11 !== 0 &&
      n % 100 >= 50 &&
      n % 100 < 60,
  ).length;
  const typedTotal = seededRows.filter(
    (n) => n % 100 !== 0 && n % 6 === 0 && n % 12 !== 0 && n % 28 >= 5,
  ).length;
  const expensive = [
    ["product-near-limit", heavy, mixedTotal],
    ["provider-date-and-price", typed, typedTotal],
    ["complex-zero", zero, 0],
  ];
  const errors = [];
  async function query(input, token = tokens[0], expected = 200, total) {
    const result = await request(base + "/api/shipments/search", token, input);
    const { response, body, elapsedMs } = result;
    if (response.status !== expected) errors.push(response.status);
    assert.equal(
      response.status,
      expected,
      JSON.stringify({ status: response.status, code: body.code }),
    );
    if (expected === 200) {
      assert.equal(
        body.shipments.length,
        Math.min(
          body.pagination.pageSize,
          Math.max(
            0,
            body.pagination.total -
              (body.pagination.page - 1) * body.pagination.pageSize,
          ),
        ),
      );
      if (total !== undefined) assert.equal(body.pagination.total, total);
      assert.equal(
        Object.values(body.stats.byStage).reduce(
          (sum, count) => sum + count,
          0,
        ),
        body.stats.total,
      );
    } else {
      assert.equal(body.code, "INTERNAL_ERROR");
      assert.equal(body.requestId, response.headers.get("x-request-id"));
    }
    return elapsedMs;
  }
  const run = async (name, group) => {
    const wave = () =>
      Promise.all(
        group.map(([input, token, total]) => query(input, token, 200, total)),
      );
    const first = await wave();
    const samples = [];
    for (let i = 0; i < sampleCount; i++) samples.push(...(await wave()));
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
        seed: Array(4).fill(rowsPerOwner),
        runtime: process.version,
        firstWaveExcludedFromWarmSamples: true,
      }),
  );
  if (process.env.NEXORA_097_SEARCH_BASELINE_API) {
    await compareBaseline(
      base,
      common,
      tokens[0],
      process.env.NEXORA_097_SEARCH_BASELINE_API,
    );
  }
  for (const [name, input] of [...common, ...advanced])
    await run(name, [[input, tokens[0]]]);
  for (const [name, input, total] of expensive)
    await run(name, [[input, tokens[0], total]]);
  const primary = [mixed(tag), tokens[0], mixedTotal];
  await run("matched-single", [primary]);
  await run("matched-same-owner", [primary, primary, primary, primary]);
  await run("matched-mixed-owner", [
    primary,
    ...peers.map(([prefix, token]) => [mixed(prefix), token, mixedTotal]),
  ]);
  for (const [name, input] of [
    ["default", {}],
    ["customer-scope", { customerId: customers[0] }],
    ["matched-mixed", primary[0]],
    ["product-near-limit", heavy],
    ["provider-date-and-price", typed],
    ["complex-zero", zero],
  ]) {
    console.log(
      "NEXORA_097_PLAN " +
        JSON.stringify({ name, ...(await explain(db, owner.id, input)) }),
    );
  }
  await measureReadStatements(reader, owner.id, [
    ["default", {}],
    ["customer-scope", { customerId: customers[0] }],
    ["matched-mixed", primary[0]],
    ["provider-date-and-price", typed],
    ["complex-zero", zero],
  ]);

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
        unexpectedErrors: errors.length,
      }),
  );
}

module.exports = { benchmarkShipmentSearch };
