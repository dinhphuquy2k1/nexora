const assert = require("node:assert/strict");
const { createHash, randomBytes, randomUUID } = require("node:crypto");
const { setTimeout: delay } = require("node:timers/promises");
const { loginWithMfa } = require("../../test/helpers/mfa-fixture.cjs");

module.exports = async function verifyFilterPreferences(
  t,
  { db, base, owner, other, adminActor, tokens, root, identity, app },
) {
  const origin = "http://localhost:3001";
  const path = "/api/filter-preferences";
  const call = async (
    method,
    suffix = "",
    value,
    token = tokens[0],
    from = origin,
  ) => {
    const response = await fetch(base + path + suffix, {
      method,
      headers: {
        origin: from,
        ...(token ? { cookie: "nexora_session=" + token } : {}),
        ...(value !== undefined ? { "content-type": "application/json" } : {}),
      },
      body: typeof value === "string" ? value : JSON.stringify(value),
    });
    return {
      response,
      body:
        response.status === 204 ? await response.text() : await response.json(),
    };
  };
  const status = (result, expected, code) => {
    assert.equal(result.response.status, expected, JSON.stringify(result.body));
    assert.equal(result.response.headers.get("cache-control"), "no-store");
    if (code) {
      assert.equal(result.body.code, code);
      assert.equal(
        result.body.requestId,
        result.response.headers.get("x-request-id"),
      );
      assert.deepEqual(Object.keys(result.body).sort(), [
        "code",
        "message",
        "requestId",
      ]);
    }
    return result.body;
  };
  const write = (configuration = {}, name = " Kiện hàng đang theo dõi ") => ({
    feature: "retail",
    name,
    configuration,
  });
  const search = async (configuration) => {
    const response = await fetch(base + "/api/shipments/search", {
      method: "POST",
      headers: {
        origin,
        "content-type": "application/json",
        cookie: "nexora_session=" + tokens[0],
      },
      body: JSON.stringify(configuration),
    });
    return { response, body: await response.json() };
  };
  await t.test(
    "Saved Filter Preferences CRUD, wire round trip and owner isolation",
    async () => {
      const configuration = {
        q: "",
        filters: [
          { field: "originReceivedAt", operator: "preset", value: "today" },
        ],
      };
      const a = status(
        await call("POST", "", write(configuration)),
        201,
      ).preference;
      const b = status(
        await call("POST", "", write(configuration)),
        201,
      ).preference;
      assert.notEqual(a.id, b.id);
      assert.equal(a.name, "Kiện hàng đang theo dõi");
      assert.equal(a.feature, "retail");
      assert.equal(a.schemaVersion, 1);
      assert.equal(a.revision, 1);
      assert.equal(Object.hasOwn(a, "userId"), false);
      assert.deepEqual(a.configuration, configuration);
      assert.deepEqual(
        (
          await db.userFilterPreference.findUniqueOrThrow({
            where: { id: a.id },
          })
        ).configuration,
        configuration,
      );
      assert.deepEqual(
        status(await call("GET", "/" + a.id), 200).preference,
        a,
      );
      for (const token of tokens.slice(1)) {
        for (const id of [a.id, randomUUID()]) {
          status(
            await call("GET", "/" + id, undefined, token),
            404,
            "NOT_FOUND",
          );
          status(
            await call(
              "PUT",
              "/" + id,
              { name: "foreign", configuration: {}, expectedRevision: 1 },
              token,
            ),
            404,
            "NOT_FOUND",
          );
          status(
            await call(
              "DELETE",
              "/" + id + "?expectedRevision=1",
              undefined,
              token,
            ),
            404,
            "NOT_FOUND",
          );
        }
        assert.deepEqual(
          status(await call("GET", "?feature=retail", undefined, token), 200)
            .preferences,
          [],
        );
      }
      const legacyAdminToken = randomBytes(32).toString("hex");
      const legacyAdmin = await db.session.create({
        data: {
          userId: adminActor.id,
          tokenHash: createHash("sha256")
            .update(legacyAdminToken)
            .digest("hex"),
          expiresAt: new Date(Date.now() + 60000),
          authLevel: "PASSWORD",
        },
      });
      try {
        status(
          await call("GET", "/" + a.id, undefined, legacyAdminToken),
          404,
          "NOT_FOUND",
        );
        const own = status(
          await call("POST", "", write(), legacyAdminToken),
          201,
        ).preference;
        status(await call("GET", "/" + own.id), 404, "NOT_FOUND");
        status(
          await call(
            "DELETE",
            "/" + own.id + "?expectedRevision=1",
            undefined,
            legacyAdminToken,
          ),
          204,
        );
      } finally {
        await db.session.delete({ where: { id: legacyAdmin.id } });
      }
      status(
        await call("GET", "?feature=retail", undefined, null),
        401,
        "UNAUTHORIZED",
      );
      status(
        await call("POST", "", write(), tokens[0], "https://wrong.example"),
        403,
        "FORBIDDEN",
      );
      status(await call("POST", "", '{"bad":'), 400, "VALIDATION_ERROR");
      status(
        await call("POST", "", write({}, "x".repeat(103000))),
        413,
        "PAYLOAD_TOO_LARGE",
      );
      await db.userFilterPreference.updateMany({
        where: { id: { in: [a.id, b.id] } },
        data: { updatedAt: new Date("2050-01-01T00:00:00Z") },
      });
      const list = await call("GET", "?feature=retail&pageSize=1");
      assert.deepEqual(
        status(list, 200).preferences.map(({ id }) => id),
        [a.id, b.id].sort().slice(-1),
      );
      assert.equal(list.body.pagination.total, 2);
      assert.deepEqual(
        status(await call("GET", "?feature=retail&page=99"), 200).preferences,
        [],
      );
      const shipment = await db.shipment.findUniqueOrThrow({
        where: { id: root.id },
      });
      const changed = {
        filters: [
          {
            field: "trackingCode",
            operator: "eq",
            value: shipment.trackingCode,
          },
        ],
      };
      const replaced = status(
        await call("PUT", "/" + a.id, {
          expectedRevision: 1,
          name: "Updated",
          configuration: changed,
        }),
        200,
      ).preference;
      assert.equal(replaced.id, a.id);
      assert.equal(replaced.createdAt, a.createdAt);
      assert.equal(replaced.revision, 2);
      assert.ok(replaced.updatedAt > "2050-01-01T00:00:00.000Z");
      status(
        await call("DELETE", "/" + a.id + "?expectedRevision=1"),
        409,
        "REVISION_CONFLICT",
      );
      const saved = status(await call("GET", "/" + a.id), 200).preference
        .configuration;
      const [direct, roundTrip] = await Promise.all([
        search(changed),
        search(saved),
      ]);
      assert.equal(direct.response.status, 200);
      assert.equal(roundTrip.response.status, 200);
      assert.ok(direct.body.shipments.some(({ id }) => id === root.id));
      assert.deepEqual(roundTrip.body, direct.body);
      assert.equal(
        await db.userFilterPreference.count({ where: { userId: owner.id } }),
        2,
      );
      assert.equal(
        status(await call("DELETE", "/" + a.id + "?expectedRevision=2"), 204),
        "",
      );
      assert.equal(
        status(await call("GET", "/" + b.id), 200).preference.id,
        b.id,
      );
      await call("DELETE", "/" + b.id + "?expectedRevision=1");
    },
  );

  await t.test(
    "Saved Filter Preferences reject invalid inputs and stored configuration",
    async () => {
      const text = (value) => ({
        field: "productName",
        operator: "contains",
        value,
      });
      const invalid = [
        { ...write(), ownerId: owner.id },
        { ...write(), schemaVersion: 1 },
        { ...write(), feature: "wholesale" },
        { ...write(), name: " " },
        { ...write(), name: "😀".repeat(101) },
        write({ stage: "DELIVERED" }),
        write({ page: 1 }),
        write({ quickFilter: null }),
        write({ q: "\ud800" }),
        write({ filters: [text("Áo khoác"), text("ao khoac")] }),
        write({
          filters: [{ field: "warehouse", operator: "eq", value: "a" }],
        }),
        write({
          filters: [{ field: "weightKg", operator: "eq", value: "2.0001" }],
        }),
        write({
          filters: [
            {
              field: "trackingCode",
              operator: "in",
              value: Array.from({ length: 101 }, (_, i) => "T" + i),
            },
          ],
        }),
        write({
          filters: [
            {
              field: "trackingCode",
              operator: "in",
              value: Array(301).fill("T"),
            },
          ],
        }),
      ];
      for (const input of invalid)
        status(await call("POST", "", input), 400, "VALIDATION_ERROR");
      status(await call("GET", "/bad"), 400, "VALIDATION_ERROR");
      status(
        await call("GET", "?feature=retail&pageSize=101"),
        400,
        "VALIDATION_ERROR",
      );
      const { preference } = status(
        await call("POST", "", write({}, "😀".repeat(100))),
        201,
      );
      const url = "/" + preference.id;
      status(
        await call("PUT", url, {
          name: "x",
          configuration: {},
          expectedRevision: 2147483648,
        }),
        400,
        "VALIDATION_ERROR",
      );
      await db.userFilterPreference.update({
        where: { id: preference.id },
        data: { schemaVersion: 2 },
      });
      status(await call("GET", url), 500, "INTERNAL_ERROR");
      assert.equal(
        (
          await db.userFilterPreference.findUniqueOrThrow({
            where: { id: preference.id },
          })
        ).schemaVersion,
        2,
      );
      await db.userFilterPreference.update({
        where: { id: preference.id },
        data: {
          schemaVersion: 1,
          configuration: { filters: [text("Áo khoác"), text("ao khoac")] },
        },
      });
      status(await call("GET", "?feature=retail"), 500, "INTERNAL_ERROR");
      assert.equal((await search({})).response.status, 200);
      await db.userFilterPreference.delete({ where: { id: preference.id } });
    },
  );

  await t.test(
    "Saved Filter Preferences serialize overlapping revisions and recheck queued sessions",
    async () => {
      const overlap = async (requests) => {
        const locked = Promise.withResolvers();
        const release = Promise.withResolvers();
        const guard = db.$transaction(
          async (tx) => {
            const [holder] =
              await tx.$queryRaw`SELECT pg_backend_pid() AS pid FROM users WHERE id=${owner.id}::uuid FOR UPDATE`;
            locked.resolve(holder.pid);
            await release.promise;
          },
          { timeout: 10000 },
        );
        let pending = [];
        try {
          const pid = await Promise.race([locked.promise, guard]);
          pending = requests.map((run) => run());
          const deadline = Date.now() + 2500;
          let waiting;
          do {
            const [row] =
              await db.$queryRaw`SELECT count(*)::int AS count FROM pg_stat_activity WHERE datname=current_database() AND usename='nexora_app' AND wait_event_type='Lock' AND cardinality(pg_blocking_pids(pid)) > 0`;
            waiting = row.count;
            if (waiting >= requests.length) break;
            await delay(20);
          } while (Date.now() < deadline);
          assert.ok(
            pid && waiting >= requests.length,
            "requests must overlap at a PostgreSQL lock",
          );
        } finally {
          release.resolve();
          await guard;
          await Promise.allSettled(pending);
        }
        return Promise.all(pending);
      };
      const creates = await overlap([
        () => call("POST", "", write()),
        () => call("POST", "", write()),
      ]);
      const [a, b] = creates.map((result) => status(result, 201).preference);
      assert.notEqual(a.id, b.id);
      const replace = (id, name, revision = 1, token = tokens[0]) =>
        call(
          "PUT",
          "/" + id,
          {
            expectedRevision: revision,
            name,
            configuration: {},
          },
          token,
        );
      const updates = await overlap([
        () => replace(a.id, "one"),
        () => replace(a.id, "two"),
      ]);
      assert.deepEqual(
        updates.map((r) => r.response.status).sort(),
        [200, 409],
      );
      const updated = await db.userFilterPreference.findUniqueOrThrow({
        where: { id: a.id },
      });
      assert.equal(updated.revision, 2);
      assert.equal(
        status(await replace(a.id, updated.name, 2), 200).preference.revision,
        3,
      );
      const mixed = await overlap([
        () => replace(b.id, "update"),
        () => call("DELETE", "/" + b.id + "?expectedRevision=1"),
      ]);
      assert.ok(
        [
          [200, 409],
          [404, 204],
        ].some(
          ([left, right]) =>
            mixed[0].response.status === left &&
            mixed[1].response.status === right,
        ),
      );
      const rejectReplacement = async (name) => {
        await db.$executeRawUnsafe(
          `CREATE FUNCTION preference_rollback_fixture() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.name = 'Rollback fixture' THEN RAISE EXCEPTION 'synthetic preference failure'; END IF; RETURN NEW; END; $$`,
        );
        await db.$executeRawUnsafe(
          "CREATE TRIGGER preference_rollback_fixture BEFORE UPDATE ON user_filter_preferences FOR EACH ROW EXECUTE FUNCTION preference_rollback_fixture()",
        );
        try {
          status(await replace(a.id, name, 3), 500, "INTERNAL_ERROR");
          assert.equal(
            (
              await db.userFilterPreference.findUniqueOrThrow({
                where: { id: a.id },
              })
            ).revision,
            3,
          );
        } finally {
          await db.$executeRawUnsafe(
            "DROP TRIGGER preference_rollback_fixture ON user_filter_preferences",
          );
          await db.$executeRawUnsafe(
            "DROP FUNCTION preference_rollback_fixture()",
          );
        }
      };
      await rejectReplacement("Rollback fixture");
      const waitBlocked = async (holderPid, expected) => {
        const deadline = Date.now() + 2500;
        for (;;) {
          const rows =
            await db.$queryRaw`SELECT pid, pg_blocking_pids(pid) AS blockers FROM pg_stat_activity WHERE datname=current_database() AND usename='nexora_app' AND wait_event_type='Lock'`;
          const blocked = new Set([holderPid]);
          for (let i = 0; i < rows.length; i++) {
            for (const row of rows)
              if (row.blockers.some((pid) => blocked.has(pid)))
                blocked.add(row.pid);
          }
          if (blocked.size > expected) return;
          assert.ok(
            Date.now() < deadline,
            `expected ${expected} blocked requests for owner PID ${holderPid}`,
          );
          await delay(20);
        }
      };
      const runUnderLock = async (actor, operation, change) => {
        const held = Promise.withResolvers();
        const release = Promise.withResolvers();
        const completions = [];
        const transaction = db.$transaction(
          async (tx) => {
            const [row] =
              await tx.$queryRaw`SELECT pg_backend_pid() AS pid FROM users WHERE id=${actor.id}::uuid FOR UPDATE`;
            if (change) await change(tx);
            held.resolve(row.pid);
            await release.promise;
          },
          { timeout: 10000 },
        );
        try {
          const pid = await Promise.race([held.promise, transaction]);
          await operation(pid, (request) => {
            completions.push(request);
          });
        } finally {
          release.resolve();
          await transaction;
          await Promise.allSettled(completions);
        }
        return Promise.all(completions);
      };
      const logout = (token) =>
        fetch(base + "/api/auth/logout", {
          method: "POST",
          headers: { origin, cookie: "nexora_session=" + token },
        });
      for (const logoutFirst of [true, false]) {
        const { token } = await loginWithMfa(
          identity,
          owner.username,
          "ShipmentFixturePass123!",
        );
        const [current] = await db.userFilterPreference.findMany({
          where: { id: a.id },
        });
        const operations = [
          () => logout(token),
          () => replace(a.id, "Queued preference", current.revision, token),
        ];
        if (!logoutFirst) operations.reverse();
        const results = await runUnderLock(owner, async (pid, register) => {
          register(operations[0]());
          await waitBlocked(pid, 1);
          register(operations[1]());
          await waitBlocked(pid, 2);
        });
        const [loggedOut, edited] = logoutFirst ? results : results.reverse();
        assert.equal(loggedOut.status, 200);
        status(
          edited,
          logoutFirst ? 401 : 200,
          logoutFirst ? "UNAUTHORIZED" : undefined,
        );
        const row = await db.userFilterPreference.findUniqueOrThrow({
          where: { id: a.id },
        });
        assert.equal(row.revision, current.revision + Number(!logoutFirst));
      }
      const { token: expiringToken } = await loginWithMfa(
        identity,
        owner.username,
        "ShipmentFixturePass123!",
      );
      const tokenHash = createHash("sha256")
        .update(expiringToken)
        .digest("hex");
      const expiresAt = new Date(Date.now() + 1500);
      await db.session.update({ where: { tokenHash }, data: { expiresAt } });
      const [expired] = await runUnderLock(owner, async (pid, register) => {
        register(call("POST", "", write(), expiringToken));
        await waitBlocked(pid, 1);
        const deadline = Date.now() + 2500;
        for (;;) {
          const [clock] =
            await db.$queryRaw`SELECT clock_timestamp() >= ${expiresAt} AS expired`;
          if (clock.expired) break;
          assert.ok(
            Date.now() < deadline,
            "the admitted session must expire while it waits",
          );
          await delay(20);
        }
      });
      status(expired, 401, "UNAUTHORIZED");
      const [disabled] = await runUnderLock(
        other,
        async (pid, register) => {
          register(call("POST", "", write(), tokens[1]));
          await waitBlocked(pid, 1);
        },
        (tx) =>
          tx.user.update({
            where: { id: other.id },
            data: { status: "DISABLED" },
          }),
      );
      status(disabled, 401, "UNAUTHORIZED");
      await db.user.update({
        where: { id: other.id },
        data: { status: "ACTIVE" },
      });
      assert.equal(
        await db.userFilterPreference.count({ where: { userId: other.id } }),
        0,
      );
      await db.userFilterPreference.deleteMany({ where: { userId: owner.id } });
    },
  );
  await t.test(
    "Preference validation stays bounded and never reads Shipment results",
    async () => {
      const { Prisma } = require("@nexora/database");
      const {
        FilterPreferencePort,
      } = require("../../dist/filter-preference/application/filter-preference.port");
      const adapter = app.get(FilterPreferencePort);
      const client = adapter.client;
      const statements = [];
      const profile = async (request, expected, count) => {
        statements.length = 0;
        const result = status(await request(), expected);
        assert.equal(statements.length, count);
        assert.ok(
          statements.every(
            (sql) =>
              !/\b(shipments|shipment_items|shipment_milestones|customers)\b/i.test(
                sql,
              ),
          ),
        );
        assert.equal(
          statements.filter((sql) => sql.includes("GROUP BY c.position"))
            .length,
          1,
        );
        return result;
      };
      const configuration = {
        filters: [
          { field: "trackingCode", operator: "startsWith", value: "Synthetic" },
          { field: "productName", operator: "contains", value: "Điện thoại" },
          { field: "originReceivedAt", operator: "preset", value: "today" },
          { field: "weightKg", operator: "gte", value: "0" },
        ],
      };
      const benchmark = process.env.NEXORA_098_PREFERENCE_BENCHMARK === "1";
      const volume = benchmark ? 100 : 20;
      adapter.instance = {
        $transaction: (execute, options) =>
          client.$transaction(
            (tx) =>
              execute(
                new Proxy(tx, {
                  get(target, key) {
                    if (key === "$queryRaw")
                      return (first, ...values) => {
                        const sql =
                          Array.isArray(first) && Object.hasOwn(first, "raw")
                            ? Prisma.sql(first, ...values)
                            : first;
                        statements.push(sql.sql);
                        return target.$queryRaw(sql);
                      };
                    if (key === "userFilterPreference")
                      return new Proxy(target.userFilterPreference, {
                        get(delegate, operation) {
                          return (...args) => {
                            statements.push(`preference.${String(operation)}`);
                            return delegate[operation](...args);
                          };
                        },
                      });
                    return Reflect.get(target, key);
                  },
                }),
              ),
            options,
          ),
      };
      try {
        await db.userFilterPreference.createMany({
          data: Array.from({ length: volume }, (_, i) => ({
            userId: owner.id,
            featureKey: "retail",
            name: `Synthetic preset ${i}`,
            configuration,
          })),
        });
        const page = await profile(
          () => call("GET", "?feature=retail&pageSize=100"),
          200,
          6,
        );
        assert.equal(page.preferences.length, volume);
        assert.equal(page.pagination.total, volume);
        const max = {
          filters: Array.from({ length: 3 }, (_, set) => ({
            field: "trackingCode",
            operator: "in",
            value: Array.from(
              { length: 100 },
              (_, i) => `${set}-${i}-${"X".repeat(194)}`,
            ),
          })),
        };
        const create = () =>
          profile(() => call("POST", "", write(max)), 201, 5);
        const { preference } = await create();
        const item = "/" + preference.id;
        let expectedRevision = preference.revision;
        const replace = async () => {
          const updated = await profile(
            () =>
              call("PUT", item, {
                expectedRevision,
                configuration: max,
                name: "Benchmark",
              }),
            200,
            6,
          );
          expectedRevision = updated.preference.revision;
        };
        await replace();
        if (benchmark) {
          const { performance } = require("node:perf_hooks");
          const measure = async (name, run) => {
            const times = [];
            for (let i = 0; i < 20; i++) {
              const start = performance.now();
              await run();
              times.push(performance.now() - start);
            }
            times.sort((a, b) => a - b);
            console.log(
              "NEXORA_098_METRIC " +
                JSON.stringify({
                  name,
                  n: times.length,
                  p50Ms: +times[9].toFixed(2),
                  p95Ms: +times[18].toFixed(2),
                }),
            );
          };
          await measure("list-100", () =>
            profile(() => call("GET", "?feature=retail&pageSize=100"), 200, 6),
          );
          await measure("create-300-operands", create);
          await measure("replace-300-operands", replace);
        }
      } finally {
        adapter.instance = client;
        await db.userFilterPreference.deleteMany({
          where: { userId: owner.id },
        });
      }
      const held = Promise.withResolvers();
      const release = Promise.withResolvers();
      const blocker = db.$transaction(
        async (tx) => {
          await tx.$executeRaw`LOCK TABLE user_filter_preferences IN ACCESS EXCLUSIVE MODE`;
          held.resolve();
          await release.promise;
        },
        { timeout: 5000 },
      );
      try {
        await Promise.race([held.promise, blocker]);
        assert.equal((await search({})).response.status, 200);
      } finally {
        release.resolve();
        await blocker;
      }
      assert.equal(
        await db.userFilterPreference.count({ where: { userId: owner.id } }),
        0,
      );
    },
  );
};
