const assert = require("node:assert/strict");
const { createHash, randomBytes, randomUUID } = require("node:crypto");
const { performance } = require("node:perf_hooks");
const { setInterval, clearInterval } = require("node:timers");
const { setTimeout: delay } = require("node:timers/promises");
const { loginWithMfa } = require("../../test/helpers/mfa-fixture.cjs");
const {
  configurationOfSize,
} = require("../../test/helpers/filter-preference-fixture.cjs");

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
    encoding,
  ) => {
    const response = await fetch(base + path + suffix, {
      method,
      headers: {
        origin: from,
        ...(token ? { cookie: "nexora_session=" + token } : {}),
        ...(value !== undefined
          ? {
              "content-type": encoding
                ? `application/json; charset=${encoding}`
                : "application/json",
            }
          : {}),
      },
      body:
        Buffer.isBuffer(value) || typeof value === "string"
          ? value
          : JSON.stringify(value),
    });
    return {
      response,
      body:
        response.status === 204 ? await response.text() : await response.json(),
    };
  };
  const status = (result, expected, code) => {
    assert.equal(result.response.status, expected, result.body?.code);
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
  const search = async (configuration, token = tokens[0]) => {
    const response = await fetch(base + "/api/shipments/search", {
      method: "POST",
      headers: {
        origin,
        "content-type": "application/json",
        cookie: "nexora_session=" + token,
      },
      body: JSON.stringify(configuration),
    });
    return { response, body: await response.json() };
  };
  const logout = async (token) => {
    const response = await fetch(base + "/api/auth/logout", {
      method: "POST",
      headers: { origin, cookie: "nexora_session=" + token },
    });
    return { response, body: await response.json() };
  };
  const waitBlocked = async (holderPid, expected) => {
    const deadline = Date.now() + 2500;
    for (;;) {
      const rows = await db.$queryRaw`
        SELECT pid, pg_blocking_pids(pid) AS blockers, query
        FROM pg_stat_activity
        WHERE datname=current_database() AND usename='nexora_app'
          AND wait_event_type='Lock'
      `;
      const blocked = new Set([holderPid]);
      for (let i = 0; i < rows.length; i++) {
        for (const row of rows)
          if (row.blockers.some((pid) => blocked.has(pid)))
            blocked.add(row.pid);
      }
      if (blocked.size > expected)
        return rows.filter(({ pid }) => blocked.has(pid));
      assert.ok(
        Date.now() < deadline,
        `expected ${expected} blocked requests for PID ${holderPid}`,
      );
      await delay(20);
    }
  };
  const hold = async (lock, operation) => {
    const held = Promise.withResolvers();
    const release = Promise.withResolvers();
    const pending = [];
    const transaction = db.$transaction(
      async (tx) => {
        await lock(tx);
        const [{ pid }] = await tx.$queryRaw`SELECT pg_backend_pid() AS pid`;
        held.resolve(pid);
        await release.promise;
      },
      { timeout: 10000 },
    );
    try {
      const pid = await Promise.race([held.promise, transaction]);
      await operation(pid, (request) => {
        pending.push(request);
        void request.catch(() => {});
        return request;
      });
    } finally {
      release.resolve();
      await transaction;
      await Promise.allSettled(pending);
    }
    return Promise.all(pending);
  };
  const ownerLock = (tx) =>
    tx.$queryRaw`SELECT id FROM users WHERE id=${owner.id}::uuid FOR UPDATE`;
  const testSession = async () => {
    const { token } = await loginWithMfa(
      identity,
      owner.username,
      "ShipmentFixturePass123!",
    );
    return {
      token,
      tokenHash: createHash("sha256").update(token).digest("hex"),
    };
  };
  await t.test(
    "Preference replay budget is enforced on UTF-16LE writes and stored JSONB",
    async (t) => {
      const middleware = app.getHttpAdapter().getInstance().router.stack;
      for (const parser of ["jsonParser", "urlencodedParser"])
        assert.equal(
          middleware.filter(({ handle }) => handle.name === parser).length,
          1,
        );
      const exact = configurationOfSize(102400);
      const over = configurationOfSize(102401);
      const small = {
        filters: [
          { field: "trackingCode", operator: "notIn", value: ['a漢😀"\\\n'] },
        ],
      };
      const asUtf16 = (value) => Buffer.from(JSON.stringify(value), "utf16le");
      const writeUtf16 = (method, suffix, body) =>
        call(method, suffix, body, tokens[0], origin, "utf-16le");
      const snapshot = () =>
        db.userFilterPreference.findMany({
          where: { userId: owner.id },
          orderBy: { id: "asc" },
        });
      const { preference } = status(
        await writeUtf16("POST", "", asUtf16(write(small))),
        201,
      );
      const url = "/" + preference.id;
      const replacement = (configuration) => ({
        name: "Replay budget",
        expectedRevision: 1,
        configuration,
      });
      try {
        const before = await snapshot();
        const createBody = asUtf16(write(over));
        const replaceBody = asUtf16(replacement(over));
        assert.ok(createBody.length < 102400 && replaceBody.length < 102400);
        assert.ok(Buffer.byteLength(JSON.stringify(write(exact))) > 102400);
        const create = await writeUtf16("POST", "", createBody);
        const replace = await writeUtf16("PUT", url, replaceBody);
        t.diagnostic(
          `UTF-16LE Create ${createBody.length} bytes → ${create.response.status}; Replace ${replaceBody.length} bytes → ${replace.response.status}; standalone UTF-8 102401 bytes`,
        );
        await t.test(
          "UTF-16LE over-budget writes return safe 400 and preserve all rows",
          async () => {
            status(create, 400, "VALIDATION_ERROR");
            status(replace, 400, "VALIDATION_ERROR");
            assert.deepEqual(await snapshot(), before);
          },
        );
        status(await call("POST", "", write(exact)), 413, "PAYLOAD_TOO_LARGE");
        status(await search(over), 413, "PAYLOAD_TOO_LARGE");

        // A direct JSONB fixture covers the standalone boundary independently of envelope size.
        await db.userFilterPreference.update({
          where: { id: preference.id },
          data: { configuration: exact, revision: 1 },
        });
        const retrieved = status(await call("GET", url), 200).preference
          .configuration;
        assert.deepEqual(retrieved, exact);
        assert.deepEqual(
          status(await call("GET", "?feature=retail"), 200).preferences.find(
            ({ id }) => id === preference.id,
          ).configuration,
          exact,
        );
        // Hold the application evaluation clock constant for both real Search requests.
        t.mock.timers.enable({ apis: ["Date"], now: new Date() });
        const direct = status(await search(exact), 200);
        const replay = status(await search(retrieved), 200);
        t.mock.timers.reset();
        assert.ok(direct.shipments.length > 0);
        assert.deepEqual(replay, direct);

        await db.userFilterPreference.update({
          where: { id: preference.id },
          data: { configuration: over },
        });
        const corrupt = await snapshot();
        const detail = await call("GET", url);
        const list = await call("GET", "?feature=retail");
        t.diagnostic(
          `Stored 102401-byte JSONB → Detail ${detail.response.status}, List ${list.response.status}`,
        );
        await t.test(
          "stored over-budget reads return safe 500 without mutation",
          async () => {
            status(detail, 500, "INTERNAL_ERROR");
            status(list, 500, "INTERNAL_ERROR");
            assert.deepEqual(await snapshot(), corrupt);
          },
        );
        status(await search(small), 200);
        status(
          await call("PUT", url, {
            ...replacement(small),
            expectedRevision: 2,
          }),
          409,
          "REVISION_CONFLICT",
        );
        status(
          await call("DELETE", url + "?expectedRevision=2"),
          409,
          "REVISION_CONFLICT",
        );
        assert.deepEqual(await snapshot(), corrupt);
        const recovered = status(
          await call("PUT", url, replacement(small)),
          200,
        ).preference;
        assert.deepEqual(recovered.configuration, small);
        assert.equal(recovered.revision, 2);
        assert.equal(recovered.createdAt, preference.createdAt);
        await db.userFilterPreference.update({
          where: { id: preference.id },
          data: { configuration: over },
        });
        status(await call("DELETE", url + "?expectedRevision=2"), 204);
        status(await call("GET", url), 404, "NOT_FOUND");
      } finally {
        await db.userFilterPreference.deleteMany({
          where: { userId: owner.id },
        });
      }
    },
  );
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
      const where = { id: preference.id };
      const valid = status(await call("POST", "", write()), 201).preference;
      const validPage = "?feature=retail&pageSize=1&page=2";
      const corruptPage = "?feature=retail&pageSize=1";
      const rows = () =>
        db.userFilterPreference.findMany({
          where: { userId: owner.id },
          orderBy: { id: "asc" },
        });
      const replace = (target, expectedRevision, token = tokens[0]) =>
        call(
          "PUT",
          target,
          {
            name: "Recovered",
            configuration: {},
            expectedRevision,
          },
          token,
        );
      const remove = (target, revision, token = tokens[0]) =>
        call(
          "DELETE",
          target + "?expectedRevision=" + revision,
          undefined,
          token,
        );
      const invalidConfiguration = {
        filters: [text("Áo khoác"), text("ao khoac")],
      };
      const late = new Date(Date.now() + 60000);
      const data = [
        { schemaVersion: 2, name: "Unsupported", configuration: {} },
        {
          schemaVersion: 1,
          name: "Duplicate clauses",
          configuration: invalidConfiguration,
        },
      ];
      const missing = "/" + randomUUID();
      try {
        let revision = 1;
        for (const state of data) {
          await db.userFilterPreference.update({
            where,
            data: { ...state, updatedAt: late },
          });
          const before = await rows();
          status(await call("GET", url), 500, "INTERNAL_ERROR");
          status(await call("GET", corruptPage), 500, "INTERNAL_ERROR");
          const good = status(await call("GET", validPage), 200);
          assert.deepEqual(good.preferences, [valid]);
          assert.equal(good.pagination.total, 2);
          for (const target of [url, missing]) {
            status(
              await call("GET", target, undefined, tokens[1]),
              404,
              "NOT_FOUND",
            );
            status(
              await replace(target, revision, tokens[1]),
              404,
              "NOT_FOUND",
            );
            status(await remove(target, revision, tokens[1]), 404, "NOT_FOUND");
          }
          status(await replace(missing, revision), 404, "NOT_FOUND");
          status(await remove(missing, revision), 404, "NOT_FOUND");
          status(await remove(url, revision + 1), 409, "REVISION_CONFLICT");
          status(await search({}), 200);
          if (state.schemaVersion !== 1) {
            status(await replace(url, revision), 500, "INTERNAL_ERROR");
            assert.deepEqual(await rows(), before);
          } else {
            status(await replace(url, revision + 1), 409, "REVISION_CONFLICT");
            assert.deepEqual(await rows(), before);
            const recovered = status(
              await replace(url, revision),
              200,
            ).preference;
            assert.equal(recovered.revision, ++revision);
            assert.equal(recovered.createdAt, preference.createdAt);
            assert.deepEqual(
              status(await call("GET", url), 200).preference,
              recovered,
            );
          }
        }
        // PostgreSQL can store dates beyond the JavaScript Date range.
        const badDate = await db.userFilterPreference.create({
          data: {
            userId: owner.id,
            featureKey: "retail",
            name: "Timestamp recovery",
            configuration: {},
          },
        });
        await db.$executeRaw`UPDATE user_filter_preferences SET updated_at = TIMESTAMPTZ '290000-01-01 00:00:00+00' WHERE id=${badDate.id}::uuid`;
        const rawDate = () =>
          db.$queryRaw`SELECT updated_at::text, configuration, revision, name FROM user_filter_preferences WHERE id=${badDate.id}::uuid`;
        const beforeBadDate = await rawDate();
        const badUrl = "/" + badDate.id;
        status(await call("GET", badUrl), 500, "INTERNAL_ERROR");
        status(await call("GET", corruptPage), 500, "INTERNAL_ERROR");
        status(await replace(badUrl, 1), 500, "INTERNAL_ERROR");
        assert.deepEqual(await rawDate(), beforeBadDate);
        status(await remove(badUrl, 1), 204);
        status(await call("GET", badUrl), 404, "NOT_FOUND");
        assert.deepEqual(
          status(await call("GET", "/" + valid.id), 200).preference,
          valid,
        );
        for (const state of data) {
          await db.userFilterPreference.update({ where, data: state });
          status(await remove(url, revision), 204);
          status(await call("GET", url), 404, "NOT_FOUND");
          assert.deepEqual(
            status(await call("GET", "/" + valid.id), 200).preference,
            valid,
          );
          // Keep one known ID/revision for the next independent recovery scenario.
          if (state !== data.at(-1)) {
            await db.userFilterPreference.create({
              data: {
                ...where,
                userId: owner.id,
                featureKey: "retail",
                name: "Synthetic recovery",
                configuration: {},
                revision,
              },
            });
          }
        }
      } finally {
        await db.userFilterPreference.deleteMany({
          where: { userId: owner.id },
        });
      }
    },
  );

  await t.test(
    "Logout timeout preserves both sessions and permits exact-session retry",
    async (t) => {
      const sessionA = await testSession();
      const sessionB = await testSession();
      const expired = await testSession();
      const session = ({ tokenHash }) =>
        db.session.findUnique({ where: { tokenHash } });
      try {
        const before = await Promise.all([
          session(sessionA),
          session(sessionB),
        ]);
        await hold(ownerLock, async (pid, register) => {
          const attempt = register(logout(sessionA.token));
          const [blocked] = await waitBlocked(pid, 1);
          assert.match(blocked.query, /FOR UPDATE OF u/);
          const failed = await attempt;
          status(failed, 500, "INTERNAL_ERROR");
          assert.equal(failed.response.headers.get("set-cookie"), null);
          assert.deepEqual(
            await Promise.all([session(sessionA), session(sessionB)]),
            before,
          );
          t.diagnostic(
            `Logout PID ${blocked.pid} blocked by ${pid}; timed out with 500 and no Set-Cookie`,
          );
        });
        const done = await logout(sessionA.token);
        assert.deepEqual(status(done, 200), { success: true });
        assert.match(
          done.response.headers.get("set-cookie"),
          /nexora_session=;.*Max-Age=0/i,
        );
        assert.equal(await session(sessionA), null);
        status(
          await call("GET", "?feature=retail", undefined, sessionA.token),
          401,
          "UNAUTHORIZED",
        );
        status(
          await call("GET", "?feature=retail", undefined, sessionB.token),
          200,
        );

        await db.session.update({
          where: { tokenHash: expired.tokenHash },
          data: { expiresAt: new Date(0) },
        });
        const expiredBefore = await session(expired);
        await hold(ownerLock, async (pid) => {
          status(
            await call("GET", "?feature=retail", undefined, expired.token),
            401,
            "UNAUTHORIZED",
          );
          const [cleanup] = await waitBlocked(pid, 1);
          assert.match(cleanup.query, /FOR UPDATE OF u/);
          const deadline = Date.now() + 4500;
          for (;;) {
            const [activity] =
              await db.$queryRaw`SELECT pg_blocking_pids(${cleanup.pid}::int) AS blockers`;
            if (!activity.blockers.includes(pid)) break;
            assert.ok(
              Date.now() < deadline,
              "expired-session cleanup should time out while owner lock is still held",
            );
            await delay(30);
          }
          assert.deepEqual(await session(expired), expiredBefore);
          assert.deepEqual(await session(sessionB), before[1]);
          t.diagnostic(
            `Best-effort cleanup PID ${cleanup.pid} timed out while owner PID ${pid} still held the lock`,
          );
        });
        status(
          await call("GET", "?feature=retail", undefined, expired.token),
          401,
          "UNAUTHORIZED",
        );
        status(
          await call("GET", "?feature=retail", undefined, sessionB.token),
          200,
        );
        assert.deepEqual(await session(sessionB), before[1]);
      } finally {
        await db.session.deleteMany({
          where: {
            tokenHash: {
              in: [sessionA, sessionB, expired].map(
                ({ tokenHash }) => tokenHash,
              ),
            },
          },
        });
      }
    },
  );

  await t.test(
    "Saved Filter Preferences serialize overlapping revisions and recheck queued sessions",
    async () => {
      const overlap = (requests) =>
        hold(ownerLock, async (pid, register) => {
          for (const run of requests) register(run());
          await waitBlocked(pid, requests.length);
        });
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
      const runUnderLock = (actor, operation, change) =>
        hold(async (tx) => {
          await tx.$queryRaw`SELECT id FROM users WHERE id=${actor.id}::uuid FOR UPDATE`;
          if (change) await change(tx);
        }, operation);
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
        status(loggedOut, 200);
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
    "Preference contention is owner-scoped across Search, Assignment and Logout",
    async (t) => {
      const configuration = configurationOfSize(100000);
      await db.userFilterPreference.createMany({
        data: Array.from({ length: 100 }, (_, index) => ({
          userId: owner.id,
          featureKey: "retail",
          name: `Contention ${index}`,
          configuration,
        })),
      });
      const where = { userId: owner.id };
      const preference = await db.userFilterPreference.findFirstOrThrow({
        where,
      });
      const current = () =>
        db.userFilterPreference.findUniqueOrThrow({
          where: { id: preference.id },
        });
      const page = "?feature=retail&pageSize=100";
      const list = (token = tokens[0]) => call("GET", page, undefined, token);
      const tableLock = (tx) =>
        tx.$executeRaw`LOCK TABLE user_filter_preferences IN ACCESS EXCLUSIVE MODE`;
      const assertChain = async (
        label,
        holder,
        first,
        downstreamQuery,
        followerQuery,
      ) => {
        const blocked = await waitBlocked(holder, 2);
        const downstream = blocked.find(({ pid }) => pid === first.pid);
        assert.ok(downstream?.blockers.includes(holder));
        assert.match(downstream.query, downstreamQuery);
        const follower = blocked.find(({ blockers }) =>
          blockers.includes(first.pid),
        );
        assert.match(follower?.query, followerQuery);
        t.diagnostic(`${label}: ${holder} → ${first.pid} → ${follower.pid}`);
      };
      const checkPage = (result) => {
        const body = status(result, 200);
        assert.equal(body.preferences.length, 100);
        assert.equal(body.pagination.total, 100);
      };
      const session = await testSession();
      try {
        const foreignSearch = status(await search({}, tokens[1]), 200);
        const [listed, searched] = await hold(
          tableLock,
          async (pid, register) => {
            register(list());
            const [waiting] = await waitBlocked(pid, 1);
            register(search({}));
            await assertChain(
              "List/Search same owner",
              pid,
              waiting,
              /user_filter_preferences/i,
              /FOR UPDATE/i,
            );
            assert.deepEqual(
              status(await search({}, tokens[1]), 200),
              foreignSearch,
            );
          },
        );
        checkPage(listed);
        const ownerSearch = status(searched, 200);
        assert.ok(ownerSearch.shipments.length > 0);
        assert.ok(ownerSearch.shipments.some(({ id }) => id === root.id));

        const [failed, recovered] = await hold(
          tableLock,
          async (pid, register) => {
            const create = register(call("POST", "", write()));
            const [waiting] = await waitBlocked(pid, 1);
            register(search({}));
            await assertChain(
              "Create/Search same owner",
              pid,
              waiting,
              /INSERT INTO user_filter_preferences/i,
              /FOR UPDATE/i,
            );
            status(await create, 500, "INTERNAL_ERROR");
            // Search must finish while the table remains locked after Create rolls back.
            assert.deepEqual(status(await search({}), 200), ownerSearch);
          },
        );
        status(failed, 500, "INTERNAL_ERROR");
        assert.deepEqual(status(recovered, 200), ownerSearch);
        assert.equal(await db.userFilterPreference.count({ where }), 100);
        assert.deepEqual(await current(), preference);

        const [preLogout, loggedOut] = await hold(
          tableLock,
          async (pid, register) => {
            register(list(session.token));
            const [waiting] = await waitBlocked(pid, 1);
            register(logout(session.token));
            await assertChain(
              "List/Logout same owner",
              pid,
              waiting,
              /user_filter_preferences/i,
              /FOR UPDATE OF u/i,
            );
          },
        );
        checkPage(preLogout);
        status(loggedOut, 200);
        status(await list(session.token), 401, "UNAUTHORIZED");
        assert.equal(
          await db.session.findUnique({
            where: { tokenHash: session.tokenHash },
          }),
          null,
        );

        const customer = await db.customer.create({
          data: {
            name: "Contention customer",
            phone: "+84900444555",
            ownerUserId: owner.id,
            createdByUserId: owner.id,
          },
        });
        const shipment = await db.shipment.create({
          data: {
            trackingCode: "preference-assignment-lock",
            ownerUserId: owner.id,
          },
        });
        try {
          const assign = async () => {
            const response = await fetch(
              base + "/api/shipments/customer-assignment",
              {
                method: "POST",
                headers: {
                  origin,
                  cookie: "nexora_session=" + tokens[0],
                  "content-type": "application/json",
                },
                body: JSON.stringify({
                  customerId: customer.id,
                  shipments: [{ id: shipment.id, expectedCustomerId: null }],
                  confirmReassignment: false,
                }),
              },
            );
            return { response, body: await response.json() };
          };
          const [replaced, assigned] = await hold(
            (tx) =>
              tx.$queryRaw`SELECT id FROM user_filter_preferences WHERE id=${preference.id}::uuid FOR UPDATE`,
            async (pid, register) => {
              register(
                call("PUT", "/" + preference.id, {
                  name: "Replaced",
                  configuration,
                  expectedRevision: 1,
                }),
              );
              const [waiting] = await waitBlocked(pid, 1);
              register(assign());
              await assertChain(
                "Replace/Assignment same owner",
                pid,
                waiting,
                /UPDATE user_filter_preferences/i,
                /FOR UPDATE/i,
              );
            },
          );
          assert.equal(status(replaced, 200).preference.revision, 2);
          assert.equal(status(assigned, 200).assignedCount, 1);
          assert.equal((await current()).revision, 2);
          assert.equal(
            (
              await db.shipment.findUniqueOrThrow({
                where: { id: shipment.id },
              })
            ).customerId,
            customer.id,
          );
        } finally {
          await db.shipment.delete({ where: { id: shipment.id } });
          await db.customer.delete({ where: { id: customer.id } });
        }
        checkPage(await list());
      } finally {
        await db.session.deleteMany({
          where: { tokenHash: session.tokenHash },
        });
        await db.userFilterPreference.deleteMany({ where });
      }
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
      const traces = [];
      const profile = async (request, expected, count, batches = 1) => {
        traces.length = 0;
        const result = status(await request(), expected);
        const [trace] = traces;
        assert.equal(traces.length, 1);
        assertTrace(trace, count, batches);
        return result;
      };
      const assertTrace = ({ statements }, count, batches) => {
        assert.equal(statements.length, count);
        assert.ok(
          statements.every(
            ({ sql }) =>
              !/\b(shipments|shipment_items|shipment_milestones|customers)\b/i.test(
                sql,
              ),
          ),
        );
        assert.equal(
          statements.filter(({ sql }) => sql.includes("GROUP BY c.position"))
            .length,
          batches,
        );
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
      const volume = 20;
      adapter.instance = {
        async $transaction(execute, options) {
          const started = performance.now();
          const trace = { statements: [] };
          const query = async (sql, run) => {
            const from = performance.now();
            try {
              return await run();
            } finally {
              const to = performance.now();
              trace.statements.push({ sql, ms: to - from });
              if (/FROM users\s+WHERE id = .*FOR UPDATE/s.test(sql)) {
                trace.lockWaitMs = to - from;
                trace.acquiredAt = to;
              }
            }
          };
          try {
            return await client.$transaction(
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
                          return query(sql.sql, () => target.$queryRaw(sql));
                        };
                      if (key === "userFilterPreference")
                        return new Proxy(target.userFilterPreference, {
                          get(delegate, operation) {
                            return (...args) =>
                              query(`preference.${String(operation)}`, () =>
                                delegate[operation](...args),
                              );
                          },
                        });
                      return Reflect.get(target, key);
                    },
                  }),
                ),
              options,
            );
          } catch (error) {
            const sqlState =
              error.meta?.driverAdapterError?.cause?.originalCode ??
              error.meta?.code;
            trace.timedOut = sqlState === "55P03" || sqlState === "57014";
            throw error;
          } finally {
            const ended = performance.now();
            trace.transactionMs = ended - started;
            trace.lockHoldMs = ended - trace.acquiredAt;
            traces.push(trace);
          }
        },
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
          const where = { userId: owner.id, featureKey: "retail" };
          const storedPage = (page, pageSize) =>
            db.userFilterPreference.findMany({
              where,
              skip: (page - 1) * pageSize,
              take: pageSize,
              orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
            });
          const list = (page = 1, pageSize = 100) =>
            call("GET", `?feature=retail&page=${page}&pageSize=${pageSize}`);
          const assertPage = (actual, rows, page, pageSize, total) => {
            assert.deepEqual(actual.pagination, {
              page,
              pageSize,
              total,
              totalPages: Math.ceil(total / pageSize),
            });
            assert.deepEqual(
              actual.preferences,
              rows.map((row) => ({
                id: row.id,
                name: row.name,
                feature: row.featureKey,
                schemaVersion: row.schemaVersion,
                configuration: row.configuration,
                revision: row.revision,
                createdAt: row.createdAt.toISOString(),
                updatedAt: row.updatedAt.toISOString(),
              })),
            );
          };
          const percentile = (samples) => {
            const ordered = samples
              .filter(Number.isFinite)
              .sort((a, b) => a - b);
            if (!ordered.length) return null;
            const at = (ratio) =>
              +ordered[Math.ceil(ordered.length * ratio) - 1].toFixed(2);
            return { p50: at(0.5), p95: at(0.95) };
          };
          const distribution = (configs) => {
            const stats = configs.map((config) => {
              const { filters = [] } = config;
              const operands = filters.flatMap(({ value }) =>
                value === undefined
                  ? []
                  : Array.isArray(value)
                    ? value
                    : [value],
              );
              return {
                rawOperands: operands.length,
                distinctWireOperandsPerCondition: filters.reduce(
                  (count, { value }) =>
                    count +
                    (Array.isArray(value)
                      ? new Set(value).size
                      : Number(value !== undefined)),
                  0,
                ),
                conditions: filters.length,
                bytes: Buffer.byteLength(JSON.stringify(config)),
              };
            });
            return Object.fromEntries(
              Object.keys(stats[0]).map((key) => [
                key,
                {
                  min: Math.min(...stats.map((row) => row[key])),
                  max: Math.max(...stats.map((row) => row[key])),
                },
              ]),
            );
          };
          const measure = async (
            name,
            request,
            { concurrent = 1, waves = 8 } = {},
          ) => {
            const samples = [];
            const rssBefore = process.memoryUsage.rss();
            let rssPeak = rssBefore;
            const sampleMemory = () => {
              rssPeak = Math.max(rssPeak, process.memoryUsage.rss());
            };
            const timer = setInterval(sampleMemory, 10);
            traces.length = 0;
            try {
              for (let i = 0; i < waves; i++) {
                samples.push(
                  ...(await Promise.all(
                    Array.from({ length: concurrent }, async () => {
                      const start = performance.now();
                      const { response } = await request();
                      sampleMemory();
                      return {
                        ms: performance.now() - start,
                        status: response.status,
                        bytes: Number(response.headers.get("content-length")),
                      };
                    }),
                  )),
                );
              }
            } finally {
              clearInterval(timer);
            }
            const errors = samples.filter(
              ({ status: result }) => result !== 200,
            ).length;
            const metric = {
              name,
              concurrent,
              waves,
              n: samples.length,
              errors,
              databaseTimeouts: traces.filter(({ timedOut }) => timedOut)
                .length,
              responseBytes: Math.max(...samples.map(({ bytes }) => bytes)),
              httpMs: percentile(samples.map(({ ms }) => ms)),
              rssBefore,
              rssPeak,
              statements: [
                ...new Set(traces.map(({ statements }) => statements.length)),
              ],
              sqlMs: percentile(
                traces.map(({ statements }) =>
                  statements.reduce((total, { ms }) => total + ms, 0),
                ),
              ),
              normalizationMs: percentile(
                traces.map(
                  ({ statements }) =>
                    statements.find(({ sql }) =>
                      sql.includes("GROUP BY c.position"),
                    )?.ms ?? 0,
                ),
              ),
              transactionMs: percentile(
                traces.map(({ transactionMs }) => transactionMs),
              ),
              lockWaitMs: percentile(
                traces.map(({ lockWaitMs }) => lockWaitMs),
              ),
              lockHoldMs: percentile(
                traces.map(({ lockHoldMs }) => lockHoldMs),
              ),
            };
            console.log("NEXORA_098_METRIC " + JSON.stringify(metric));
            assert.equal(errors, 0, name);
            assert.equal(traces.length, samples.length);
            assert.ok(
              traces.every(
                ({ lockWaitMs, lockHoldMs }) =>
                  Number.isFinite(lockWaitMs) && Number.isFinite(lockHoldMs),
              ),
            );
            return metric;
          };
          const seed = (configs) =>
            db.userFilterPreference.createMany({
              data: configs.map((configuration, i) => ({
                ...where,
                name: `Synthetic preset ${i}`,
                configuration,
              })),
            });
          const conditions = {
            filters: [
              ...configuration.filters,
              ...Array.from({ length: 20 }, (_, i) => ({
                field: "productName",
                operator: "notContains",
                value: `Điện thoại ${i}`,
              })),
            ],
          };
          const unicode = configurationOfSize(102350);
          const typicalVariants = Array.from({ length: 4 }, (_, i) => ({
            filters: [
              ...configuration.filters,
              {
                field: "productName",
                operator: "notContains",
                value: `Mẫu ${i}`,
              },
            ],
          }));
          const workloads = [
            ["typical-20", 20, [configuration]],
            ["typical-100", 100, [configuration]],
            ["operands-300", 100, [max]],
            ["conditions-24", 100, [conditions]],
            [
              "mixed-100",
              100,
              [{}, ...typicalVariants, conditions, max, unicode],
            ],
            ["unicode-100", 100, [unicode]],
            ["unicode-concurrent", 100, [unicode], 4],
            ["no-text-100", 100, [{ filters: configuration.filters.slice(2) }]],
          ];
          const readState = () => db.$queryRaw`
            SELECT id, revision, updated_at, md5(configuration::text) AS configuration
            FROM user_filter_preferences WHERE user_id=${owner.id}::uuid ORDER BY id
          `;
          for (const [name, size, variants, concurrent] of workloads) {
            await db.userFilterPreference.deleteMany({ where });
            const configs = Array.from(
              { length: size },
              (_, i) => variants[i % variants.length],
            );
            await seed(configs);
            const before = await readState();
            const expected = await storedPage(1, size);
            const batches = Number(name !== "no-text-100");
            const request = () => list(1, size);
            assertPage(
              await profile(request, 200, 5 + batches, batches),
              expected,
              1,
              size,
              size,
            );
            console.log(
              "NEXORA_098_DATASET " +
                JSON.stringify({ name, size, ...distribution(configs) }),
            );
            const { statements } = await measure(name, request, { concurrent });
            assert.deepEqual(statements, [5 + batches]);
            assertPage(status(await request(), 200), expected, 1, size, size);
            assert.deepEqual(await readState(), before);
          }

          await db.userFilterPreference.deleteMany({ where });
          const foreign = await db.userFilterPreference.create({
            data: {
              userId: other.id,
              featureKey: "retail",
              name: "Foreign cardinality fixture",
              configuration,
            },
          });
          try {
            const explain = async (count, offset) => {
              const sql = count
                ? Prisma.sql`SELECT count(*) FROM user_filter_preferences WHERE user_id=${owner.id}::uuid AND feature_key='retail'`
                : Prisma.sql`
                SELECT id, name, configuration FROM user_filter_preferences WHERE user_id=${owner.id}::uuid AND feature_key='retail'
                ORDER BY updated_at DESC, id DESC LIMIT 100 OFFSET ${offset}
              `;
              const [row] = await client.$queryRaw(
                Prisma.sql`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${sql}`,
              );
              const [result] = row["QUERY PLAN"];
              const nodes = (node) => [
                {
                  type: node["Node Type"],
                  index: node["Index Name"],
                  sharedHits: node["Shared Hit Blocks"],
                },
                ...(node.Plans ?? []).flatMap(nodes),
              ];
              return {
                ms: result["Execution Time"],
                nodes: nodes(result.Plan),
              };
            };
            let previous = 0;
            for (const total of [100, 1000, 10000]) {
              for (let offset = previous; offset < total; offset += 500)
                await seed(
                  Array(Math.min(500, total - offset)).fill(configuration),
                );
              previous = total;
              await db.$executeRaw`ANALYZE user_filter_preferences`;
              const deep = total / 100;
              const before = await readState();
              for (const page of [...new Set([1, deep, deep + 1])]) {
                const request = () => list(page);
                const rows = await storedPage(page, 100);
                assertPage(
                  status(await request(), 200),
                  rows,
                  page,
                  100,
                  total,
                );
                await measure(`cardinality-${total}-page-${page}`, request, {
                  waves: 5,
                });
              }
              assert.deepEqual(await readState(), before);
              const [storage] = await db.$queryRaw`
                SELECT sum(pg_column_size(p))::int AS "ownerRowBytes", pg_table_size('user_filter_preferences')::int AS "tableBytes",
                  pg_indexes_size('user_filter_preferences')::int AS "indexBytes"
                FROM user_filter_preferences p WHERE user_id=${owner.id}::uuid AND feature_key='retail'
              `;
              const count = await explain(true, 0);
              const first = await explain(false, 0);
              const last = await explain(false, (deep - 1) * 100);
              const empty = await explain(false, deep * 100);
              console.log(
                "NEXORA_098_CARDINALITY " +
                  JSON.stringify({
                    total,
                    ...storage,
                    count,
                    first,
                    last,
                    empty,
                  }),
              );
            }
            assert.deepEqual(
              status(
                await call("GET", "?feature=retail", undefined, tokens[1]),
                200,
              ).preferences.map(({ id }) => id),
              [foreign.id],
            );
          } finally {
            await db.userFilterPreference.delete({ where: { id: foreign.id } });
          }
        }
      } finally {
        adapter.instance = client;
        await db.userFilterPreference.deleteMany({
          where: { userId: owner.id },
        });
      }
      assert.equal(
        await db.userFilterPreference.count({ where: { userId: owner.id } }),
        0,
      );
    },
  );
};
