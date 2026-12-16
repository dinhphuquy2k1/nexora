require("reflect-metadata");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { URLSearchParams } = require("node:url");
const { createHash, randomUUID } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { resolve, join } = require("node:path");
const { readFile, mkdtemp, rm } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { setImmediate } = require("node:timers");
const { performance } = require("node:perf_hooks");
const { TextEncoder } = require("node:util");
const { createDatabase, hashPassword } = require("@nexora/database");
const {
  SyncRepository,
} = require("../dist/sync/infrastructure/sync-job.repository");
const {
  SyncCapabilityRegistry,
} = require("../dist/sync/infrastructure/sync-capability.registry");
const {
  loadSyncConfig,
  sourceKey,
} = require("../dist/sync/domain/sync-policy");
const {
  ShipmentSyncProcessor,
} = require("../dist/shipment/application/shipment-sync.processor");
const {
  createShipmentSyncBinding,
} = require("../dist/shipment/infrastructure/shipment-sync-domain.binding");
const { LogisticsStage: S } = require("@nexora/shared/shipment");
const { NestFactory } = require("@nestjs/core");
const { AppModule } = require("../dist/app.module");
const { configure } = require("../dist/http");
const {
  IdentityDatabaseAdapter,
} = require("../dist/identity/infrastructure/identity.adapter");
const { loginWithMfa } = require("../test/helpers/mfa-fixture.cjs");
test(
  "Shipment genuine PostgreSQL fenced fees/history and authenticated owner reads",
  { timeout: 180000 },
  async (t) => {
    assert.ok(process.env.DATABASE_URL, "genuine PostgreSQL required");
    const saved = { ...process.env };
    const admin = createDatabase(process.env.DATABASE_URL);
    const name = "nexora_shipment_" + randomUUID().replaceAll("-", "");
    const url = new URL(process.env.DATABASE_URL);
    url.pathname = "/" + name;
    let owned = false,
      db,
      app,
      identity;
    const repos = [];
    const storage = await mkdtemp(join(tmpdir(), "nexora-shipment-"));
    try {
      await admin.$executeRawUnsafe(`CREATE DATABASE "${name}"`);
      owned = true;
      execFileSync(
        process.execPath,
        [
          resolve("../../packages/database/node_modules/prisma/build/cli.js"),
          "migrate",
          "deploy",
          "--config",
          resolve("../../packages/database/prisma.config.ts"),
        ],
        {
          env: { ...process.env, DATABASE_URL: url.toString() },
          stdio: "pipe",
          timeout: 60000,
        },
      );
      db = createDatabase(url.toString());
      await t.test(
        "physical schema, exact vocabulary/keys and decimal storage",
        () =>
          require("./fixtures/shipment-schema.cjs").verifyShipmentSchema(db),
      );
      const hash = await hashPassword("ShipmentFixturePass123!");
      const owner = await db.user.create({
        data: {
          username: "shipment-" + randomUUID(),
          role: "OPERATOR",
          credential: { create: { passwordHash: hash } },
        },
      });
      const other = await db.user.create({
        data: {
          username: "other-" + randomUUID(),
          role: "OPERATOR",
          credential: { create: { passwordHash: hash } },
        },
      });
      const adminActor = await db.user.create({
        data: {
          username: "ship-ad-" + randomUUID(),
          role: "ADMIN",
          credential: { create: { passwordHash: hash } },
        },
      });
      const connection = await db.carrierConnection.create({
        data: {
          userId: owner.id,
          provider: "uniship",
          externalAccountId: "fixture-" + randomUUID(),
          displayName: "Synthetic Shipment only",
          status: "CONNECTED",
        },
      });
      const cfg = loadSyncConfig({
        SYNC_ENABLED: "true",
      });
      const provider = {
        strategy: () => "FULL",
        fetch: async () => {
          throw Error("no network in fixtures");
        },
      };
      let workerUrl = url.toString();
      const { provisionRuntime, runtimeUrl } = await import(
        "../../../packages/database/scripts/provision-runtime.mjs"
      );
      const runtimePassword = (
        await readFile(
          process.env.API_TEST_RUNTIME_PASSWORD_FILE ??
            "/runtime-config/postgres_app_password",
          "utf8",
        )
      ).trim();
      if (process.env.DISPOSABLE_CLUSTER_TOKEN) {
        assert.equal(
          process.env.DATABASE_URL,
          process.env.DISPOSABLE_CLUSTER_ADMIN_URL,
          "worker role provisioning requires signed launcher URL",
        );
        const signature = await admin.$queryRawUnsafe(
          "SELECT description FROM pg_shdescription JOIN pg_database ON objoid=pg_database.oid WHERE datname=current_database()",
        );
        assert.equal(
          signature[0]?.description,
          process.env.DISPOSABLE_CLUSTER_TOKEN,
        );
        await provisionRuntime(url.toString(), runtimePassword, {
          role: "nexora_sync",
        });
        workerUrl = runtimeUrl(url.toString(), runtimePassword, "nexora_sync");
        const worker = createDatabase(workerUrl);
        try {
          assert.equal(
            (await worker.$queryRawUnsafe("SELECT current_user"))[0]
              .current_user,
            "nexora_sync",
          );
        } finally {
          await worker.$disconnect();
        }
      }
      await require("./fixtures/shipment-child-batch.cjs").verifyShipmentChildBatch(
        { t, db, url: workerUrl },
      );
      const makeRepo = (processor) => {
        const r = new SyncRepository(
          workerUrl,
          cfg,
          new SyncCapabilityRegistry([
            {
              providerName: "uniship",
              type: "SHIPMENT",
              provider,
              domain: createShipmentSyncBinding(processor),
            },
          ]),
          "shared",
        );
        repos.push(r);
        return r;
      };
      let processor = new ShipmentSyncProcessor(
          1,
          { at: S.AT_ORIGIN_WAREHOUSE, done: S.DELIVERED },
          () => {},
        ),
        repo = makeRepo(processor);
      const line = (amount = "15.01", code = "DOMESTIC_SHIPPING") => ({
        chargeCode: code,
        amount,
        currency: "CNY",
        providerLabel: "test-owned label",
      });
      const payload = (extra) => ({
        trackingCode: "OVERLAP",
        providerStatus: "at",
        totalAmount: "500.00",
        totalCurrency: "CNY",
        ...extra,
      });
      const record = (key, p) => ({
        identity: sourceKey("shipment-fixture-v1", [key]),
        payload: p,
      });
      const prepare = async (records, r = repo) => {
        const j = await r.admit(owner.id, connection.id, "SHIPMENT", "MANUAL");
        const fetching = await r.claim(randomUUID());
        assert.equal(fetching.id, j.id);
        await r.page(
          fetching,
          { records, done: true },
          r.capabilities.resolve("uniship", "SHIPMENT").processor.version,
        );
        return j;
      };
      const finish = async (j, r = repo) => {
        for (let n = 0; n < 10; n++) {
          const state = await r.job(owner.id, connection.id, j.id);
          if (["SUCCEEDED", "FAILED", "CANCELLED"].includes(state.status))
            return state;
          const work = await r.claim(randomUUID());
          assert.ok(work);
          await r.apply(work);
        }
        throw Error("fixture job did not settle");
      };
      const run = async (p, key = "one", r = repo) =>
        finish(await prepare([record(key, p)], r), r);
      const getRoot = () =>
        db.shipment.findFirstOrThrow({
          where: { ownerUserId: owner.id, ...(root ? { id: root.id } : {}) },
          include: {
            charges: { orderBy: { lineNo: "asc" } },
            milestones: { orderBy: { milestoneCode: "asc" } },
            items: { orderBy: { lineNo: "asc" } },
            history: { orderBy: { observedAt: "asc" } },
          },
        });
      let root;
      await t.test(
        "complete fees preserve order/repeated codes and do not calculate provider totals",
        async () => {
          const result = await run(
            payload({
              charges: {
                complete: true,
                lines: [
                  line(),
                  line("8.00"),
                  line("2.02", "OTHER"),
                  line("3.03", "OTHER"),
                ],
              },
            }),
          );
          assert.equal(result.status, "SUCCEEDED");
          root = await getRoot();
          assert.equal(root.customerId, null);
          assert.equal(root.totalAmount.toFixed(2), "500.00");
          assert.deepEqual(
            root.charges.map((x) => [
              x.lineNo,
              x.chargeCode,
              x.amount.toFixed(2),
            ]),
            [
              [1, "DOMESTIC_SHIPPING", "15.01"],
              [2, "DOMESTIC_SHIPPING", "8.00"],
              [3, "OTHER", "2.02"],
              [4, "OTHER", "3.03"],
            ],
          );
          assert.equal(root.history.length, 1);
          assert.equal(root.history[0].providerChangedAt, null);
        },
      );
      await t.test(
        "same payload/processor writes nothing, reordered/changed positions retain identity",
        async () => {
          const same = payload({
            charges: {
              complete: true,
              lines: [
                line(),
                line("8.00"),
                line("2.02", "OTHER"),
                line("3.03", "OTHER"),
              ],
            },
          });
          await run(same);
          const noWrite = await getRoot();
          assert.equal(+noWrite.updatedAt, +root.updatedAt);
          assert.deepEqual(
            noWrite.charges.map((x) => x.id),
            root.charges.map((x) => x.id),
          );
          const customer = await db.customer.create({
            data: {
              ownerUserId: owner.id,
              createdByUserId: owner.id,
              name: "Shipment linked fixture",
              phone: "+84912345678",
            },
          });
          await db.shipment.update({
            where: { id: root.id },
            data: {
              internalNote: "Nexora-owned",
              customerId: customer.id,
              assigneeUserId: owner.id,
              updatedByUserId: owner.id,
            },
          });
          await run(
            payload({
              charges: {
                complete: true,
                lines: [line("8.00"), line(), line("2.02", "OTHER")],
              },
            }),
          );
          const changed = await getRoot();
          assert.deepEqual(
            changed.charges.map((x) => x.id),
            root.charges.slice(0, 3).map((x) => x.id),
          );
          assert.equal(changed.internalNote, "Nexora-owned");
          assert.equal(changed.customerId, customer.id);
          assert.equal(changed.assigneeUserId, owner.id);
          assert.equal(changed.updatedByUserId, owner.id);
        },
      );
      await t.test(
        "missing preserves; invalid/partial rejects entire proposal; empty clears",
        async () => {
          await run(payload({ trackingCode: "missing" }));
          const before = await getRoot();
          assert.equal(before.charges.length, 3);
          for (const charges of [
            { complete: false, lines: [] },
            { complete: true, lines: [line("1.001")] },
            { complete: true, lines: [line("1.11"), line("1.001")] },
            null,
          ]) {
            const j = await run(
              payload({ trackingCode: "must-not-write", charges }),
            );
            assert.equal(j.rejected_count, 1);
            const after = await getRoot();
            assert.equal(after.trackingCode, "missing");
            assert.deepEqual(after.charges, before.charges);
          }
          await run(payload({ charges: { complete: true, lines: [] } }));
          assert.equal((await getRoot()).charges.length, 0);
        },
      );
      await t.test(
        "new processor remaps UNKNOWN on same source; same stage does not append",
        async () => {
          const unknown = payload({ providerStatus: "new-synthetic" });
          await run(unknown);
          const before = await getRoot();
          const sv = before.history.at(-1).sourceVersion;
          assert.equal(before.logisticsStage, S.UNKNOWN);
          processor = new ShipmentSyncProcessor(
            2,
            { "new-synthetic": S.DELIVERED },
            () => {},
          );
          repo = makeRepo(processor);
          await run(unknown);
          const after = await getRoot();
          assert.equal(after.history.at(-1).sourceVersion, sv);
          assert.equal(after.history.at(-1).processorVersion, 2);
          assert.equal(after.history.at(-1).fromStage, S.UNKNOWN);
          assert.equal(after.history.at(-1).toStage, S.DELIVERED);
          repo = makeRepo(
            new ShipmentSyncProcessor(
              3,
              { "new-synthetic": S.DELIVERED },
              () => {},
            ),
          );
          await run(unknown);
          assert.equal((await getRoot()).history.length, after.history.length);
        },
      );
      await t.test(
        "overlapping tracking identities remain separate, concurrent apply cannot duplicate",
        async () => {
          const j = await prepare([
            record("one", payload({ providerStatus: "new-synthetic" })),
            record("two", payload({ providerStatus: "new-synthetic" })),
          ]);
          const work = await repo.claim(randomUUID());
          const results = await Promise.allSettled([
            repo.apply(work),
            repo.apply(work),
          ]);
          assert.ok(results.some((x) => x.status === "fulfilled"));
          await finish(j);
          assert.equal(
            await db.shipment.count({ where: { ownerUserId: owner.id } }),
            2,
          );
        },
      );
      await t.test(
        "fee/history SQL failure and expired final lease roll back root and Sync outcome",
        async () => {
          const before = await getRoot();
          for (const table of ["shipment_charges", "shipment_stage_history"]) {
            await db.$executeRawUnsafe(
              `CREATE FUNCTION shipment_test_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic shipment rollback'; END $$`,
            );
            await db.$executeRawUnsafe(
              `CREATE TRIGGER shipment_test_failure BEFORE INSERT OR UPDATE ON ${table} FOR EACH ROW ${table === "shipment_charges" ? "WHEN (NEW.line_no=2)" : ""} EXECUTE FUNCTION shipment_test_failure()`,
            );
            const r = makeRepo(
              new ShipmentSyncProcessor(
                4,
                { at: S.AT_ORIGIN_WAREHOUSE },
                () => {},
              ),
            );
            const j = await prepare(
              [
                record(
                  "one",
                  payload({
                    trackingCode: "rollback",
                    charges: { complete: true, lines: [line(), line("8.08")] },
                  }),
                ),
              ],
              r,
            );
            const work = await r.claim(randomUUID());
            await assert.rejects(r.apply(work));
            const after = await getRoot();
            assert.equal(after.trackingCode, before.trackingCode);
            assert.deepEqual(after.charges, before.charges);
            assert.equal(after.history.length, before.history.length);
            const item = await db.syncJobItem.findFirst({
              where: { job_id: j.id },
            });
            assert.equal(item.processing_outcome, "PENDING");
            await db.$executeRawUnsafe(
              `DROP TRIGGER shipment_test_failure ON ${table}`,
            );
            await db.$executeRawUnsafe("DROP FUNCTION shipment_test_failure()");
            await db.$executeRaw`UPDATE sync_jobs SET status='CANCELLED',worker_id=NULL,lease_expires_at=NULL WHERE id=${j.id}::uuid`;
          }
          let retained;
          const slow = {
            version: 5,
            supports: (t) => t === "SHIPMENT",
            apply: async (source, session) => {
              retained = session;
              await session.propose(source.payload, S.UNKNOWN);
              await new Promise((r) => setTimeout(r, 1200));
              return { outcome: "APPLIED" };
            },
          };
          const r = makeRepo(slow);
          const j = await prepare(
            [
              record(
                "one",
                payload({
                  trackingCode: "expired",
                  charges: { complete: true, lines: [line("9.99")] },
                }),
              ),
            ],
            r,
          );
          const work = await r.claim(randomUUID());
          await db.$executeRaw`UPDATE sync_jobs SET lease_expires_at=clock_timestamp()+interval '800 milliseconds' WHERE id=${j.id}::uuid`;
          await assert.rejects(r.apply(work), (e) => e.code === "SYNC_STALE");
          const after = await getRoot();
          assert.equal(after.trackingCode, before.trackingCode);
          assert.deepEqual(after.charges, before.charges);
          assert.equal(after.history.length, before.history.length);
          await assert.rejects(
            retained.propose({}, S.UNKNOWN),
            (e) => e.code === "SYNC_STALE",
          );
          await db.$executeRaw`UPDATE sync_jobs SET status='CANCELLED',worker_id=NULL,lease_expires_at=NULL WHERE id=${j.id}::uuid`;
        },
      );
      await t.test(
        "APPLIED without proposal cannot mark source APPLIED",
        async () => {
          const r = makeRepo({
            version: 6,
            supports: () => true,
            apply: async () => ({ outcome: "APPLIED" }),
          });
          const j = await prepare(
            [record("one", payload({ trackingCode: "no-proposal" }))],
            r,
          );
          const work = await r.claim(randomUUID());
          await assert.rejects(
            r.apply(work),
            (e) => e.code === "PROCESSOR_UNAVAILABLE",
          );
          assert.notEqual((await getRoot()).trackingCode, "no-proposal");
          await db.$executeRaw`UPDATE sync_jobs SET status='CANCELLED',worker_id=NULL,lease_expires_at=NULL WHERE id=${j.id}::uuid`;
        },
      );
      await t.test(
        "reconnect preserves current charges/history and internal metadata",
        async () => {
          const before = await getRoot();
          await db.$disconnect();
          db = createDatabase(url.toString());
          assert.deepEqual(await getRoot(), before);
        },
      );
      repo = makeRepo(
        new ShipmentSyncProcessor(
          7,
          { "new-synthetic": S.DELIVERED },
          () => {},
        ),
      );
      await run(
        payload({
          providerStatus: "new-synthetic",
          charges: {
            complete: true,
            lines: [line("2.02", "OTHER"), line("3.03", "OTHER")],
          },
        }),
      );
      await t.test(
        "captured provider proposal and trusted scope cannot be mutated",
        async () => {
          const p = {
            version: 8,
            supports: (type) => type === "SHIPMENT",
            apply: async (source, session) => {
              assert.equal(Object.isFrozen(session.scope), true);
              assert.equal(session.scope.ownerId, owner.id);
              const proposed = globalThis.structuredClone(source.payload);
              await session.propose(proposed, S.DELIVERED);
              proposed.trackingCode = "mutated-after-proposal";
              proposed.charges.lines[0].amount = "0.00";
              await assert.rejects(
                session.propose({}, S.UNKNOWN),
                (e) => e.code === "SOURCE_CONFLICT",
              );
              return { outcome: "APPLIED" };
            },
          };
          repo = makeRepo(p);
          await run(
            payload({
              trackingCode: "proposal-kept",
              charges: { complete: true, lines: [line("8.88")] },
            }),
          );
          const stored = await getRoot();
          assert.equal(stored.trackingCode, "proposal-kept");
          assert.equal(stored.charges[0].amount.toFixed(2), "8.88");
          assert.ok(stored.customerId);
        },
      );
      await t.test(
        "provider stage time is explicit and never derived from root update or observation",
        async () => {
          repo = makeRepo(
            new ShipmentSyncProcessor(
              9,
              { "new-synthetic": S.DELIVERED },
              () => {},
            ),
          );
          await run(
            payload({
              providerStatus: "clock-synthetic",
              providerUpdatedAt: "2026-11-13T10:00:00.000Z",
              providerChangedAt: "2026-11-12T09:00:00.000Z",
            }),
          );
          const first = await getRoot();
          assert.equal(
            first.history.at(-1).providerChangedAt.toISOString(),
            "2026-11-12T09:00:00.000Z",
          );
          assert.equal(
            first.providerUpdatedAt.toISOString(),
            "2026-11-13T10:00:00.000Z",
          );
          await run(payload({ providerStatus: "new-synthetic" }));
          const second = await getRoot();
          assert.equal(second.history.at(-1).providerChangedAt, null);
          assert.equal(
            second.providerUpdatedAt.toISOString(),
            "2026-11-13T10:00:00.000Z",
          );
        },
      );
      await t.test(
        "stale source version and changed owner generation cannot replace Shipment state",
        async () => {
          const before = await getRoot();
          repo = makeRepo(
            new ShipmentSyncProcessor(
              10,
              { "new-synthetic": S.DELIVERED },
              () => {},
            ),
          );
          let j = await prepare([
            record("one", payload({ trackingCode: "stale-version" })),
          ]);
          let work = await repo.claim(randomUUID());
          const item = await db.syncJobItem.findFirstOrThrow({
            where: { job_id: j.id },
          });
          await db.providerSourceRecord.update({
            where: { source_identity_id: item.source_identity_id },
            data: { source_version: { increment: 1 } },
          });
          await assert.rejects(
            repo.apply(work),
            (e) => e.code === "SOURCE_CONFLICT",
          );
          assert.equal((await getRoot()).trackingCode, before.trackingCode);
          await db.providerSourceRecord.update({
            where: { source_identity_id: item.source_identity_id },
            data: { source_version: item.source_version },
          });
          await db.$executeRaw`UPDATE sync_jobs SET status='CANCELLED',worker_id=NULL,lease_expires_at=NULL WHERE id=${j.id}::uuid`;
          j = await prepare([
            record("one", payload({ trackingCode: "stale-generation" })),
          ]);
          work = await repo.claim(randomUUID());
          await db.carrierUserState.upsert({
            where: { userId: owner.id },
            create: { userId: owner.id, generation: 1 },
            update: { generation: { increment: 1 } },
          });
          await assert.rejects(
            repo.apply(work),
            (e) => e.code === "SYNC_STALE",
          );
          assert.equal((await getRoot()).trackingCode, before.trackingCode);
          assert.deepEqual((await getRoot()).charges, before.charges);
          await db.$executeRaw`UPDATE sync_jobs SET status='CANCELLED',worker_id=NULL,lease_expires_at=NULL WHERE id=${j.id}::uuid`;
        },
      );
      repo = makeRepo(
        new ShipmentSyncProcessor(
          11,
          { "new-synthetic": S.DELIVERED },
          () => {},
        ),
      );
      await run(
        payload({
          providerStatus: "new-synthetic",
          charges: {
            complete: true,
            lines: [line("2.02", "OTHER"), line("3.03", "OTHER")],
          },
        }),
      );
      await run(payload({ providerStatus: "unknown-for-counts" }), "two");
      // Same runtime password used by the existing Customer fixture; no worker role rotation.
      await provisionRuntime(url.toString(), runtimePassword);
      const appUrl = runtimeUrl(url.toString(), runtimePassword);
      identity = new IdentityDatabaseAdapter(appUrl);
      const tokens = [];
      for (const user of [owner, other, adminActor])
        tokens.push(
          (
            await loginWithMfa(
              identity,
              user.username,
              "ShipmentFixturePass123!",
            )
          ).token,
        );
      process.env.DATABASE_URL = appUrl;
      process.env.STORAGE_ROOT = storage;
      process.env.ALLOWED_ORIGINS = "http://localhost:3001";
      app = await NestFactory.create(AppModule, {
        logger: false,
        abortOnError: false,
      });
      configure(app);
      await app.listen(0, "127.0.0.1");
      const base = await app.getUrl();
      const req = async (path, token = tokens[0]) => {
        const headers = token ? { cookie: "nexora_session=" + token } : {};
        let response;
        if (!path || path.startsWith("?")) {
          const values = {};
          for (const [key, text] of new URLSearchParams(path)) {
            const value =
              key === "page" || key === "pageSize" ? Number(text) : text;
            values[key] = Object.hasOwn(values, key)
              ? [values[key], value]
              : value;
          }
          response = await fetch(base + "/api/shipments/search", {
            method: "POST",
            headers: {
              ...headers,
              origin: "http://localhost:3001",
              "content-type": "application/json",
            },
            body: JSON.stringify(values),
          });
        } else {
          response = await fetch(base + "/api/shipments" + path, { headers });
        }
        return { response, body: await response.json() };
      };
      const search = async (
        body,
        token = tokens[0],
        origin = "http://localhost:3001",
      ) => {
        const response = await fetch(base + "/api/shipments/search", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin,
            ...(token ? { cookie: "nexora_session=" + token } : {}),
          },
          body: typeof body === "string" ? body : JSON.stringify(body),
        });
        return { response, body: await response.json() };
      };
      const assertSafeError = ({ response, body }, status, code) => {
        assert.equal(response.status, status, JSON.stringify(body));
        assert.equal(body.code, code);
        assert.deepEqual(Object.keys(body).sort(), [
          "code",
          "message",
          "requestId",
        ]);
        assert.equal(typeof body.message, "string");
        assert.match(body.requestId, /^[0-9a-f-]{36}$/);
        assert.equal(body.requestId, response.headers.get("x-request-id"));
        assert.match(response.headers.get("cache-control"), /no-store/);
        assert.doesNotMatch(
          JSON.stringify(body),
          /synthetic-corrupt-marker|private-synthetic-marker|provider_attributes|Prisma|SELECT|lock timeout/i,
        );
      };
      await t.test(
        "advanced POST Search uses exact owner population and includes stage counts",
        async () => {
          const detail = (await req("/" + root.id)).body.shipment;
          const exact = [
            {
              field: "trackingCode",
              operator: "eq",
              value: detail.trackingCode.toLowerCase(),
            },
            {
              field: "logisticsStage",
              operator: "in",
              value: [detail.logisticsStage],
            },
          ];
          const result = await search({ filters: exact });
          assert.equal(result.response.status, 200);
          assert.deepEqual(
            result.body.shipments.map((row) => row.id),
            [root.id],
          );
          assert.equal(result.body.pagination.total, 1);
          assert.equal(result.body.stats.total, 1);
          assert.equal(result.body.stats.byStage[detail.logisticsStage], 1);
          assert.match(
            result.response.headers.get("cache-control"),
            /no-store/,
          );

          const missing = await search({
            filters: exact,
            stage: "AT_DEST_WAREHOUSE",
          });
          assert.equal(missing.body.stats.total, 1);
          assert.equal(
            missing.body.pagination.total,
            detail.logisticsStage === "AT_DEST_WAREHOUSE" ? 1 : 0,
          );
          const noPage = await search({ filters: exact, page: 2, pageSize: 1 });
          assert.deepEqual(noPage.body.shipments, []);
          assert.equal(noPage.body.pagination.total, 1);
          for (const token of [tokens[1], tokens[2]]) {
            const foreign = await search({ filters: exact }, token);
            assert.equal(foreign.response.status, 200);
            assert.deepEqual(foreign.body.shipments, []);
          }
          assert.equal((await search({}, null)).response.status, 401);
          assert.equal(
            (await search({}, tokens[0], "http://localhost:3002")).response
              .status,
            403,
          );
          assert.equal(
            (await search({ ownerId: owner.id })).response.status,
            400,
          );
          assert.equal((await search({ claim: "open" })).response.status, 422);
          const large = await search({ q: " ".repeat(105_000) });
          assert.equal(large.response.status, 413);
          assert.equal(typeof large.body.requestId, "string");
        },
      );
      await t.test(
        "Search normalizes text in PostgreSQL and compares exact local date boundaries",
        async () => {
          const customer = await db.customer.create({
            data: {
              ownerUserId: owner.id,
              createdByUserId: owner.id,
              phone: "+84949989878",
              name: "ĐẶNG ΟΣ",
              status: "INACTIVE",
            },
          });
          const timestamp = "2024-02-28T17:00:00.000Z";
          const roots = await Promise.all(
            [
              {
                trackingCode: "ΟΣ_0%",
                customerId: customer.id,
                weightKg: "0",
                lastSyncedAt: timestamp,
              },
              {
                trackingCode: "ΟΣ_1%",
                lastSyncedAt: "2024-02-29T16:59:59.999Z",
              },
              {
                trackingCode: "ΟΣ_2%",
                lastSyncedAt: "2024-02-29T17:00:00.000Z",
              },
              { trackingCode: "ΟΣ_3%" },
              {
                trackingCode: "ΟΣ_4%",
                lastSyncedAt: timestamp,
                syncHiddenAt: new Date(),
                missingStreak: 1,
              },
            ].map((data) =>
              db.shipment.create({ data: { ...data, ownerUserId: owner.id } }),
            ),
          );
          try {
            await db.shipmentItem.create({
              data: { shipmentId: roots[0].id, lineNo: 1, name: "ĐỒ ΟΣ" },
            });
            const condition = (field, operator, value) =>
              value === undefined
                ? { field, operator }
                : { field, operator, value };
            const prefix = condition("trackingCode", "startsWith", "ΟΣ_");
            const ids = async (filters, extra = {}, status = 200) => {
              const response = await fetch(base + "/api/shipments/search", {
                method: "POST",
                headers: {
                  origin: "http://localhost:3001",
                  "content-type": "application/json",
                  cookie: "nexora_session=" + tokens[0],
                },
                body: JSON.stringify({
                  ...extra,
                  filters: [prefix, ...filters],
                }),
              });
              const body = await response.json();
              assert.equal(
                response.status,
                status,
                JSON.stringify({ code: body.code }),
              );
              if (status === 400) {
                assert.equal(body.code, "VALIDATION_ERROR");
                return [];
              }
              const result = body.shipments.map(({ id }) => id);
              assert.equal(body.pagination.total, result.length);
              assert.equal(body.stats.total, result.length);
              return result.sort();
            };
            const expected = (...positions) =>
              positions.map((i) => roots[i].id).sort();
            assert.deepEqual(
              await ids([condition("trackingCode", "eq", "ΟΣ_0%")]),
              expected(0),
            );
            assert.deepEqual(
              await ids([condition("trackingCode", "in", ["ΟΣ_0%", "ΟΣ_1%"])]),
              expected(0, 1),
            );
            assert.deepEqual(
              await ids([condition("trackingCode", "notIn", ["ΟΣ_0%"])]),
              expected(1, 2, 3),
            );
            assert.deepEqual(
              await ids([condition("productName", "eq", "do ΟΣ")]),
              expected(0),
            );
            await ids(
              [
                condition("productName", "eq", "ĐỒ ΟΣ"),
                condition("productName", "eq", "do ΟΣ"),
              ],
              {},
              400,
            );
            const unicodeCodes = ["ΟΣ_\uA7CE", "ΟΣ_\uA7CF"];
            const unicodeRows = await Promise.all(
              unicodeCodes.map((trackingCode) =>
                db.shipment.create({
                  data: { ownerUserId: owner.id, trackingCode },
                }),
              ),
            );
            try {
              const [matching] = await db.$queryRaw`
                SELECT lower(${unicodeCodes[0]}::text) = lower(${unicodeCodes[1]}::text) AS equivalent
              `;
              assert.deepEqual(
                await ids([condition("trackingCode", "in", unicodeCodes)]),
                unicodeRows.map(({ id }) => id).sort(),
              );
              const exactCodes = unicodeCodes.map((code) =>
                condition("trackingCode", "eq", code),
              );
              assert.deepEqual(
                await ids(exactCodes, {}, matching.equivalent ? 400 : 200),
                [],
              );
              const set = Array.from({ length: 100 }, (_, i) => "ΟΣ_SET_" + i);
              assert.deepEqual(
                await ids([
                  condition("trackingCode", "in", [...set, "ΟΣ_set_0"]),
                ]),
                [],
              );
              await ids(
                [condition("trackingCode", "in", [...set, "ΟΣ_SET_100"])],
                {},
                400,
              );
            } finally {
              await db.shipment.deleteMany({
                where: { id: { in: unicodeRows.map(({ id }) => id) } },
              });
            }
            assert.deepEqual(await ids([], { q: "dang ΟΣ" }), expected(0));
            assert.deepEqual(
              await ids([condition("customerId", "in", [customer.id])]),
              expected(0),
            );
            assert.deepEqual(
              await ids([condition("customerId", "notIn", [randomUUID()])]),
              expected(0),
            );
            assert.deepEqual(
              await ids([], { quickFilter: "unlinked" }),
              expected(1, 2, 3),
            );
            assert.deepEqual(
              await ids([condition("weightKg", "eq", "0")]),
              expected(0),
            );
            assert.deepEqual(
              await ids([condition("weightKg", "neq", "0")]),
              [],
            );
            assert.deepEqual(
              await ids([condition("lastSyncedAt", "eq", "2024-02-29")]),
              expected(0, 1),
            );
            assert.deepEqual(
              await ids([condition("lastSyncedAt", "neq", "2024-02-29")]),
              expected(2),
            );
            assert.deepEqual(
              await ids([condition("lastSyncedAt", "before", "0001-01-01")]),
              [],
            );
            assert.deepEqual(
              await ids([condition("lastSyncedAt", "until", "9999-12-31")]),
              expected(0, 1, 2),
            );
            const retired = await fetch(base + "/api/shipments", {
              headers: { cookie: "nexora_session=" + tokens[0] },
            });
            assert.equal(retired.status, 404);
          } finally {
            await db.shipment.deleteMany({
              where: { id: { in: roots.map(({ id }) => id) } },
            });
            await db.customer.delete({ where: { id: customer.id } });
          }
        },
      );
      await t.test(
        "advanced Search checks item ANY/NONE and typed provider parity",
        async () => {
          const { Prisma } = require("@nexora/database");
          const {
            parseShipmentProviderAttributes,
          } = require("../dist/shipment/domain/shipment");
          const original = await db.shipment.findUniqueOrThrow({
            where: { id: root.id },
          });
          const names = await Promise.all([
            db.shipmentItem.create({
              data: {
                shipmentId: root.id,
                lineNo: 299,
                name: "Điện thoại 100%_A",
              },
            }),
            db.shipmentItem.create({
              data: { shipmentId: root.id, lineNo: 300, name: "Đồ gia dụng" },
            }),
          ]);
          const tracking = {
            field: "trackingCode",
            operator: "eq",
            value: original.trackingCode,
          };
          const condition = (field, operator, value) =>
            value === undefined
              ? { field, operator }
              : { field, operator, value };
          const searchIds = async (filters, extra = {}) => {
            const response = await fetch(base + "/api/shipments/search", {
              method: "POST",
              headers: {
                "content-type": "application/json",
                origin: "http://localhost:3001",
                cookie: "nexora_session=" + tokens[0],
              },
              body: JSON.stringify({
                filters: [
                  tracking,
                  condition("logisticsStage", "in", [original.logisticsStage]),
                  ...filters,
                ],
                ...extra,
              }),
            });
            const payload = await response.json();
            assert.equal(
              response.status,
              200,
              JSON.stringify({ code: payload.code, status: response.status }),
            );
            assert.equal(payload.stats.total, payload.shipments.length);
            return payload.shipments.map(({ id }) => id);
          };
          try {
            assert.deepEqual(
              await searchIds([
                condition("productName", "contains", "dien thoai"),
                condition("productName", "eq", "do gia dung"),
              ]),
              [root.id],
            );
            assert.deepEqual(
              await searchIds([condition("productName", "notContains", "%_")]),
              [],
            );
            assert.deepEqual(
              await searchIds([condition("productName", "contains", "%_")]),
              [root.id],
            );
            assert.deepEqual(
              await searchIds([], { q: "DIE\u0302N THOA\u0323I" }),
              [root.id],
            );
            assert.deepEqual(
              await searchIds([condition("weightKg", "isMissing")]),
              original.weightKg === null ? [root.id] : [],
            );
            assert.deepEqual(
              await searchIds([condition("customerId", "in", [randomUUID()])]),
              [],
            );
            if (original.customerId) {
              assert.deepEqual(
                await searchIds([
                  condition("customerId", "notIn", [randomUUID()]),
                ]),
                [root.id],
              );
              assert.deepEqual(
                await searchIds([], {
                  customerId: original.customerId,
                  shipmentQ: "dien thoai",
                }),
                [],
              );
              assert.deepEqual(
                await searchIds([], {
                  customerId: original.customerId,
                  shipmentQ: "điện thoại",
                }),
                [root.id],
              );
            }
            assert.deepEqual(
              await searchIds([
                condition("freightUnitPrice", "gte", {
                  amount: "0",
                  currency: "VND",
                  unit: "kg",
                }),
              ]),
              [],
            );
            const dateValue = "2024-02-28T17:00:00.000Z";
            const baseValues = {
              providerCreatedAt: dateValue,
              freightUnitPrice: { amount: "0", currency: "VND", unit: "kg" },
            };
            const {
              ShipmentReadPort,
            } = require("../dist/shipment/application/shipment-read.port");
            const {
              shipmentSearchAttributes,
            } = require("../dist/shipment/infrastructure/queries/shipment-search-attributes.queries");
            const reader = app.get(ShipmentReadPort).client;
            const [runtime] =
              await reader.$queryRaw`SELECT current_user AS role`;
            assert.equal(runtime.role, "nexora_app");
            const envelope = (values) => ({
              schemaVersion: 1,
              provider: original.provider,
              values,
            });
            const valid = envelope(baseValues);
            const fixed = envelope({
              ...baseValues,
              lastMileMethod: "\u0001".repeat(128),
              originWarehouseId: "",
            });
            const compactBytes = (value) =>
              new TextEncoder().encode(JSON.stringify(value)).byteLength;
            const bytesToFill =
              1024 -
              compactBytes({
                ...fixed,
                values: {
                  ...fixed.values,
                  freightUnitPrice: {
                    ...baseValues.freightUnitPrice,
                    amount: "0.00",
                  },
                },
              });
            const atLimit =
              "\u0001".repeat(Math.floor(bytesToFill / 6)) +
              "x".repeat(bytesToFill % 6);
            assert.ok(atLimit.length > 0 && atLimit.length < 128);
            const boundary = (suffix) =>
              envelope({
                ...fixed.values,
                originWarehouseId: atLimit + suffix,
              });
            const cases = [
              ["valid zero", valid, "0.00", dateValue],
              ["schema version", { ...valid, schemaVersion: 2 }],
              ["provider mismatch", { ...valid, provider: "different" }],
              ["empty values", envelope({})],
              ["unknown envelope field", { ...valid, extra: true }],
              [
                "unknown values field",
                envelope({ ...baseValues, extra: true }),
              ],
              [
                "unknown price field",
                envelope({
                  ...baseValues,
                  freightUnitPrice: {
                    ...baseValues.freightUnitPrice,
                    extra: true,
                  },
                }),
              ],
              [
                "missing values",
                { schemaVersion: 1, provider: original.provider },
              ],
              [
                "missing amount",
                envelope({
                  ...baseValues,
                  freightUnitPrice: { currency: "VND", unit: "kg" },
                }),
              ],
              [
                "JSON null nested",
                envelope({ ...baseValues, originWarehouseId: null }),
              ],
              [
                "JSON null price",
                envelope({ ...baseValues, freightUnitPrice: null }),
              ],
              ["array values", envelope([])],
              [
                "number amount",
                envelope({
                  ...baseValues,
                  freightUnitPrice: {
                    ...baseValues.freightUnitPrice,
                    amount: 0,
                  },
                }),
              ],
              [
                "noncanonical currency",
                envelope({
                  ...baseValues,
                  freightUnitPrice: {
                    ...baseValues.freightUnitPrice,
                    currency: "vnd",
                  },
                }),
              ],
              [
                "wrong unit",
                envelope({
                  ...baseValues,
                  freightUnitPrice: {
                    ...baseValues.freightUnitPrice,
                    unit: "lb",
                  },
                }),
              ],
              [
                "max precision",
                envelope({
                  ...baseValues,
                  freightUnitPrice: {
                    ...baseValues.freightUnitPrice,
                    amount: "9999999999999999.99",
                  },
                }),
                "9999999999999999.99",
                dateValue,
              ],
              [
                "excess precision",
                envelope({
                  ...baseValues,
                  freightUnitPrice: {
                    ...baseValues.freightUnitPrice,
                    amount: "10000000000000000.00",
                  },
                }),
              ],
              [
                "excess scale",
                envelope({
                  ...baseValues,
                  freightUnitPrice: {
                    ...baseValues.freightUnitPrice,
                    amount: "0.001",
                  },
                }),
              ],
              [
                "negative",
                envelope({
                  ...baseValues,
                  freightUnitPrice: {
                    ...baseValues.freightUnitPrice,
                    amount: "-0.01",
                  },
                }),
              ],
              [
                "negative zero",
                envelope({
                  ...baseValues,
                  freightUnitPrice: {
                    ...baseValues.freightUnitPrice,
                    amount: "-0.0",
                  },
                }),
                "0.00",
                dateValue,
              ],
              [
                "calendar rollover",
                envelope({
                  ...baseValues,
                  providerCreatedAt: "2025-02-29T00:00:00Z",
                }),
              ],
              [
                "hour 24",
                envelope({
                  ...baseValues,
                  providerCreatedAt: "2024-02-29T24:00:00Z",
                }),
              ],
              [
                "fraction padded",
                envelope({
                  ...baseValues,
                  providerCreatedAt: "2024-02-28T17:00:00.1Z",
                }),
                "0.00",
                "2024-02-28T17:00:00.100Z",
              ],
              [
                "fraction too long",
                envelope({
                  ...baseValues,
                  providerCreatedAt: "2024-02-28T17:00:00.1001Z",
                }),
              ],
              [
                "128 UTF-16 units",
                envelope({ ...baseValues, lastMileMethod: "😀".repeat(64) }),
                "0.00",
                dateValue,
              ],
              [
                "130 UTF-16 units",
                envelope({ ...baseValues, lastMileMethod: "😀".repeat(65) }),
              ],
              [
                "JSON escaping",
                envelope({
                  ...baseValues,
                  originWarehouseId: '"\\\b\f\r\n\t\u0001😀',
                }),
                "0.00",
                dateValue,
              ],
              ["1024 normalized bytes", boundary(""), "0.00", dateValue],
              ["1025 normalized bytes", boundary("x")],
            ];
            const atLimitParsed = parseShipmentProviderAttributes(
              boundary(""),
              original.provider,
            );
            assert.equal(compactBytes(atLimitParsed), 1024);
            assert.equal(
              compactBytes({
                ...atLimitParsed,
                values: {
                  ...atLimitParsed.values,
                  originWarehouseId: atLimit + "x",
                },
              }),
              1025,
            );
            const lateral = shipmentSearchAttributes([
              condition("providerCreatedAt", "isPresent"),
            ]);
            for (const [label, input, amount, expectedDate] of cases) {
              if (amount === undefined) {
                assert.throws(
                  () =>
                    parseShipmentProviderAttributes(input, original.provider),
                  { code: "VALIDATION_ERROR" },
                  label,
                );
              } else {
                const parsed = parseShipmentProviderAttributes(
                  input,
                  original.provider,
                );
                assert.equal(
                  parsed.values.freightUnitPrice.amount,
                  amount,
                  label,
                );
                assert.equal(
                  parsed.values.providerCreatedAt,
                  expectedDate,
                  label,
                );
              }
              const rows = await reader.$queryRaw(Prisma.sql`
                SELECT provider_created, freight_amount, freight_currency
                FROM (SELECT ${JSON.stringify(input)}::jsonb AS provider_attributes, ${original.provider}::text AS provider) s
                ${lateral}
              `);
              if (amount === undefined) {
                assert.deepEqual(rows, [], label);
                continue;
              }
              assert.equal(rows.length, 1, label);
              const [row] = rows;
              assert.equal(
                row.freight_amount === null
                  ? null
                  : row.freight_amount.toFixed(2),
                amount,
                label,
              );
              assert.equal(row.freight_currency, "VND", label);
              assert.equal(
                row.provider_created?.toISOString() ?? null,
                expectedDate,
                label,
              );
            }
            const variants = [
              baseValues,
              { ...baseValues, originWarehouseId: "Kho gửi" },
              { ...baseValues, lastMileMethod: "😀".repeat(64) },
              { ...baseValues, lastMileMethod: "😀".repeat(65) },
              { ...baseValues, providerCreatedAt: "2025-02-29T12:00:00Z" },
              { ...baseValues, providerCreatedAt: "2024-02-29T24:00:00Z" },
              { ...baseValues, unsupported: "field" },
              {
                ...baseValues,
                freightUnitPrice: {
                  amount: "1e3",
                  currency: "VND",
                  unit: "kg",
                },
              },
              {
                ...baseValues,
                freightUnitPrice: { amount: "1", currency: "VND", unit: "lb" },
              },
              {
                ...baseValues,
                freightUnitPrice: { amount: 0, currency: "VND", unit: "kg" },
              },
            ];
            for (const values of variants) {
              const providerAttributes = {
                schemaVersion: 1,
                provider: original.provider,
                values,
              };
              let valid = true;
              try {
                parseShipmentProviderAttributes(
                  providerAttributes,
                  original.provider,
                );
              } catch {
                valid = false;
              }
              await db.shipment.update({
                where: { id: root.id },
                data: { providerAttributes },
              });
              const expected = valid ? [root.id] : [];
              assert.deepEqual(
                await searchIds([
                  condition("providerCreatedAt", "eq", "2024-02-29"),
                ]),
                expected,
                JSON.stringify(values),
              );
              assert.deepEqual(
                await searchIds([
                  condition("freightUnitPrice", "eq", {
                    amount: "0",
                    currency: "VND",
                    unit: "kg",
                  }),
                ]),
                expected,
                JSON.stringify(values),
              );
            }
          } finally {
            await db.shipment.update({
              where: { id: root.id },
              data: {
                providerAttributes:
                  original.providerAttributes ?? Prisma.DbNull,
              },
            });
            await db.shipmentItem.deleteMany({
              where: { id: { in: names.map(({ id }) => id) } },
            });
          }
        },
      );
      await t.test(
        "Provider-filtered Search excludes corrupt envelopes consistently across pages",
        async () => {
          const price = (amount) => ({ amount, currency: "VND", unit: "kg" });
          const day = "2024-02-29";
          const date = "2024-02-28T17:00:00.000Z";
          const values = {
            A: { freightUnitPrice: price("25000"), providerCreatedAt: date },
            B: { freightUnitPrice: price("0") },
            C: null,
            D: { providerCreatedAt: date },
            E: null,
            F: { unsupported: "synthetic-corrupt-marker" },
            G: { freightUnitPrice: price("25000"), providerCreatedAt: "bad" },
            H: { freightUnitPrice: price("-1"), providerCreatedAt: date },
            I: null,
            J: null,
          };
          const shipments = {};
          const sources = [];
          try {
            for (const [index, [label, attributes]] of Object.entries(
              values,
            ).entries()) {
              const trackingCode = "R01-PROVIDER-" + label;
              const data = {
                trackingCode,
                ownerUserId: label === "J" ? other.id : owner.id,
                createdAt: new Date(Date.parse(date) - index),
                ...(label === "D" && { logisticsStage: S.DELIVERED }),
                ...(label === "E" && { logisticsStage: S.TO_ORIGIN_WAREHOUSE }),
                ...(label === "I" && {
                  syncHiddenAt: new Date(),
                  missingStreak: 1,
                }),
              };
              if (attributes) {
                const source = await db.syncSourceIdentity.create({
                  data: {
                    owner_user_id: owner.id,
                    provider: "uniship",
                    external_account_id: "r01-synthetic",
                    sync_type: "SHIPMENT",
                    source_key_scheme: "fixture:v1",
                    source_key: trackingCode,
                    source_key_hash: createHash("sha256")
                      .update(trackingCode)
                      .digest("hex"),
                  },
                });
                sources.push(source.id);
                data.sourceIdentityId = source.id;
                data.provider = "uniship";
                data.providerAttributes = {
                  schemaVersion: 1,
                  provider: "uniship",
                  values: attributes,
                };
              }
              shipments[label] = await db.shipment.create({ data });
            }
            await db.shipmentCharge.create({
              data: {
                shipmentId: shipments.E.id,
                lineNo: 1,
                chargeCode: "UNIT_PRICE",
                currency: "VND",
                amount: "25000",
              },
            });
            const filter = (field, operator, value) => ({
              field,
              operator,
              value,
            });
            const scoped = filter(
              "trackingCode",
              "startsWith",
              "R01-PROVIDER-",
            );
            const exact = (
              { response, body },
              baseLabels,
              pageLabels = baseLabels,
              activeStage,
            ) => {
              assert.equal(response.status, 200, JSON.stringify(body));
              const expectedRows = [...baseLabels].map(
                (label) => shipments[label],
              );
              const expectedCounts = Object.fromEntries(
                Object.values(S).map((stage) => [
                  stage,
                  expectedRows.filter((row) => row.logisticsStage === stage)
                    .length,
                ]),
              );
              assert.equal(body.stats.total, expectedRows.length);
              assert.deepEqual(body.stats.byStage, expectedCounts);
              assert.equal(
                body.pagination.total,
                activeStage ? expectedCounts[activeStage] : expectedRows.length,
              );
              assert.deepEqual(
                body.shipments.map(({ id }) => id),
                [...pageLabels].map((label) => shipments[label].id),
              );
              assert.ok(
                body.shipments.every(
                  (row) => !Object.hasOwn(row, "providerAttributes"),
                ),
              );
            };
            for (const [condition, expected] of [
              [filter("freightUnitPrice", "isPresent"), "AB"],
              [filter("freightUnitPrice", "eq", price("25000")), "A"],
              [filter("freightUnitPrice", "neq", price("25000")), "B"],
              [
                filter("freightUnitPrice", "between", {
                  min: "0",
                  max: "25000",
                  currency: "VND",
                  unit: "kg",
                }),
                "AB",
              ],
              [filter("providerCreatedAt", "isPresent"), "AD"],
              [filter("providerCreatedAt", "eq", day), "AD"],
              [filter("providerCreatedAt", "neq", "2024-02-28"), "AD"],
              [filter("providerCreatedAt", "before", day), ""],
            ])
              exact(await search({ filters: [scoped, condition] }), expected);

            const verifyMissingPages = async () => {
              for (const [field, labels] of [
                ["freightUnitPrice", "CDE"],
                ["providerCreatedAt", "BCE"],
              ]) {
                const filters = [scoped, filter(field, "isMissing")];
                for (const [page, expected] of [
                  [1, labels.slice(0, 2)],
                  [2, labels.slice(2)],
                  [99, ""],
                ]) {
                  exact(
                    await search({ filters, page, pageSize: 2 }),
                    labels,
                    expected,
                  );
                }
              }
            };
            await verifyMissingPages();
            const combined = [
              scoped,
              filter("freightUnitPrice", "isMissing"),
              filter("providerCreatedAt", "isPresent"),
              filter("logisticsStage", "in", [S.DELIVERED]),
            ];
            exact(
              await search({ filters: combined, stage: S.DELIVERED }),
              "D",
              "D",
              S.DELIVERED,
            );
            exact(
              await search({ filters: combined, stage: S.UNKNOWN }),
              "D",
              "",
              S.UNKNOWN,
            );
            assertSafeError(
              await req("/" + shipments.F.id),
              500,
              "INTERNAL_ERROR",
            );
            assertSafeError(
              await search({
                filters: [
                  filter("trackingCode", "eq", shipments.F.trackingCode),
                ],
              }),
              500,
              "INTERNAL_ERROR",
            );
            await db.shipment.update({
              where: { id: shipments.F.id },
              data: { createdAt: new Date("2090-01-01T00:00:00Z") },
            });
            await verifyMissingPages();
            assertSafeError(
              await search({ pageSize: 1 }),
              500,
              "INTERNAL_ERROR",
            );
          } finally {
            await db.shipment.deleteMany({
              where: {
                id: { in: Object.values(shipments).map(({ id }) => id) },
              },
            });
            await db.syncSourceIdentity.deleteMany({
              where: { id: { in: sources } },
            });
          }
        },
      );
      await t.test(
        "Search exact operator sets and shared stats population",
        async () => {
          const {
            ShipmentReadPort,
          } = require("../dist/shipment/application/shipment-read.port");
          const {
            shipmentSearchInput,
          } = require("../dist/shipment/application/shipment-search-input");
          const dates = [
            ["originReceivedAt", "2024-02-01", "ORIGIN_RECEIVED"],
            ["originDispatchedAt", "2024-02-05", "ORIGIN_DISPATCHED"],
            ["destReceivedAt", "2024-02-10", "DEST_RECEIVED"],
            ["destDispatchedAt", "2024-02-15", "DEST_DISPATCHED"],
            ["providerCreatedAt", "2024-02-29"],
            ["lastSyncedAt", "2024-03-01"],
          ];
          const dayAt = (day, offset) =>
            new Date(Date.parse(day + "T00:00:00+07:00") + offset * 86400000);
          const price = (amount, currency = "VND") => ({
            amount,
            currency,
            unit: "kg",
          });
          const condition = (field, operator, value) => ({
            field,
            operator,
            value,
          });
          const shipments = {};
          const customers = [];
          const sources = [];
          const tracking = {
            A: "R02-mũ%_\\*end",
            B: "R02-MU-extra",
            C: "R02-other-end",
            D: "R02-mũ-middle",
            E: "R02-just-plain",
            F: "R02-unknown",
            G: "R02-hidden",
            H: "R02-foreign",
            I: "R02-missing",
            J: "R02-zero",
          };
          const ids = (labels) =>
            [...labels].map((label) => shipments[label].id);
          const allFixtures = condition(
            "trackingCode",
            "in",
            Object.values(tracking),
          );
          const searchExact = async (filters, labels, extra = {}) => {
            const { response, body } = await search({
              ...extra,
              filters: [allFixtures, ...filters],
            });
            assert.equal(
              response.status,
              200,
              JSON.stringify({ filters, code: body.code }),
            );
            assert.deepEqual(
              body.shipments.map(({ id }) => id).sort(),
              ids(labels).sort(),
              JSON.stringify(filters),
            );
            assert.equal(body.pagination.total, labels.length);
            assert.equal(body.stats.total, labels.length);
          };
          try {
            for (const [user, name, status, phone] of [
              [owner, "Search active", "ACTIVE", "+84958800201"],
              [owner, "Search inactive", "INACTIVE", "+84958800202"],
              [other, "Search foreign", "ACTIVE", "+84958800203"],
            ]) {
              customers.push(
                await db.customer.create({
                  data: {
                    ownerUserId: user.id,
                    createdByUserId: user.id,
                    name,
                    status,
                    phone,
                  },
                }),
              );
            }
            const [active, inactive, foreign] = customers;
            for (const [label, stage, customer, weight, amount, shift] of [
              ["A", "TO_ORIGIN_WAREHOUSE", active, "5", "5", 0],
              ["B", "TO_ORIGIN_WAREHOUSE", null, "10", "10", -1],
              ["C", "AT_ORIGIN_WAREHOUSE", inactive, "15", "15", 1],
              ["D", "DELIVERED", inactive, "20", null],
              ["E", "DELIVERED", null, "25", null],
              ["F", "UNKNOWN", active, "30", null],
              ["G", "DELIVERED", active, "35", null],
              ["H", "DELIVERED", foreign, "40", null],
              ["I", "UNKNOWN", null, null, null],
              ["J", "UNKNOWN", null, "0", "0"],
            ]) {
              const data = {
                trackingCode: tracking[label],
                ownerUserId: label === "H" ? other.id : owner.id,
                createdAt: dayAt("2024-02-29", 0),
                logisticsStage: stage,
                customerId: customer?.id,
                weightKg: weight,
                ...(label === "G" && {
                  syncHiddenAt: new Date(),
                  missingStreak: 1,
                }),
                ...(shift !== undefined && {
                  lastSyncedAt: dayAt(dates[5][1], shift),
                }),
              };
              if (amount !== null || label === "E") {
                const source = await db.syncSourceIdentity.create({
                  data: {
                    owner_user_id: owner.id,
                    provider: "uniship",
                    external_account_id: "r02-synthetic",
                    sync_type: "SHIPMENT",
                    source_key_scheme: "fixture:v1",
                    source_key: label,
                    source_key_hash: createHash("sha256")
                      .update(label)
                      .digest("hex"),
                  },
                });
                sources.push(source.id);
                data.provider = "uniship";
                data.sourceIdentityId = source.id;
                data.providerAttributes = {
                  schemaVersion: 1,
                  provider: "uniship",
                  values: {
                    freightUnitPrice:
                      label === "E" ? price("10", "CNY") : price(amount),
                    ...(shift !== undefined && {
                      providerCreatedAt: dayAt(
                        dates[4][1],
                        shift,
                      ).toISOString(),
                    }),
                  },
                };
              }
              const row = await db.shipment.create({ data });
              shipments[label] = row;
              if (shift !== undefined) {
                await db.shipmentMilestone.createMany({
                  data: dates.slice(0, 4).map(([, day, milestoneCode]) => ({
                    shipmentId: row.id,
                    milestoneCode,
                    occurredAt: dayAt(day, shift),
                  })),
                });
              }
            }
            await db.shipmentItem.createMany({
              data: [
                ["A", 1, "Điện thoại 100%_\\*A"],
                ["A", 2, "Đồ gia dụng"],
                ["A", 3, "Điện thoại thứ hai"],
                ["B", 1, "Áo khoác"],
                ["C", 1, "Điện thoại"],
                ["D", 1, "Máy tính"],
                ["G", 1, "Máy tính"],
                ["H", 1, "Máy tính"],
              ].map(([label, lineNo, name]) => ({
                shipmentId: shipments[label].id,
                lineNo,
                name,
              })),
            });
            await db.shipmentCharge.create({
              data: {
                shipmentId: shipments.D.id,
                chargeCode: "UNIT_PRICE",
                currency: "VND",
                amount: "10",
                lineNo: 1,
              },
            });
            const absentCustomer = randomUUID();
            for (const [field, operator, value, expected] of [
              ["trackingCode", "contains", "%_\\*", "A"],
              ["trackingCode", "notContains", "%_\\*", "BCDEFIJ"],
              ["trackingCode", "eq", "R02-MŨ%_\\*END", "A"],
              ["trackingCode", "neq", tracking.A, "BCDEFIJ"],
              ["trackingCode", "startsWith", "r02-mũ", "AD"],
              ["trackingCode", "endsWith", "end", "AC"],
              [
                "trackingCode",
                "in",
                [tracking.A, tracking.A.toUpperCase(), tracking.C],
                "AC",
              ],
              ["trackingCode", "notIn", [tracking.A, tracking.C], "BDEFIJ"],
              ["productName", "contains", "DIE\u0302N THOA\u0323I", "AC"],
              ["productName", "notContains", "dien thoai", "BD"],
              ["productName", "eq", "dien thoai", "C"],
              ["productName", "neq", "dien thoai", "ABD"],
              ["productName", "startsWith", "dien thoai", "AC"],
              ["productName", "endsWith", "%_\\*a", "A"],
              ["productName", "isPresent", undefined, "ABCD"],
              [
                "logisticsStage",
                "in",
                ["DELIVERED", "TO_ORIGIN_WAREHOUSE"],
                "ABDE",
              ],
              [
                "logisticsStage",
                "notIn",
                ["DELIVERED", "TO_ORIGIN_WAREHOUSE"],
                "CFIJ",
              ],
              [
                "customerId",
                "in",
                [active.id, inactive.id, foreign.id, absentCustomer],
                "ACDF",
              ],
              ["customerId", "in", [foreign.id, absentCustomer], ""],
              [
                "customerId",
                "notIn",
                [inactive.id, foreign.id, absentCustomer],
                "AF",
              ],
              ["customerId", "notIn", [foreign.id, absentCustomer], "ACDF"],
              ["hasCustomer", "eq", true, "ACDF"],
              ["hasCustomer", "eq", false, "BEIJ"],
              ["weightKg", "eq", "10.000", "B"],
              ["weightKg", "neq", "10", "ACDEFJ"],
              ["weightKg", "gt", "10", "CDEF"],
              ["weightKg", "gte", "10", "BCDEF"],
              ["weightKg", "lt", "10", "AJ"],
              ["weightKg", "lte", "10", "ABJ"],
              ["weightKg", "between", ["5", "10"], "AB"],
              ["weightKg", "isPresent", undefined, "ABCDEFJ"],
              ["weightKg", "isMissing", undefined, "I"],
              ["freightUnitPrice", "eq", price("10"), "B"],
              ["freightUnitPrice", "neq", price("10"), "ACJ"],
              ["freightUnitPrice", "gt", price("10"), "C"],
              ["freightUnitPrice", "gte", price("10"), "BC"],
              ["freightUnitPrice", "lt", price("10"), "AJ"],
              ["freightUnitPrice", "lte", price("10"), "ABJ"],
              [
                "freightUnitPrice",
                "between",
                { min: "5", max: "10", currency: "VND", unit: "kg" },
                "AB",
              ],
              ["freightUnitPrice", "isPresent", undefined, "ABCEJ"],
              ["freightUnitPrice", "isMissing", undefined, "DFI"],
            ])
              await searchExact([condition(field, operator, value)], expected);
            await searchExact(
              [
                condition("productName", "contains", "dien thoai"),
                condition("productName", "eq", "do gia dung"),
              ],
              "A",
            );
            await searchExact([condition("hasCustomer", "eq", false)], "", {
              quickFilter: "linked",
            });
            assertSafeError(
              await search({
                filters: [condition("customerId", "in", ["bad"])],
              }),
              400,
              "VALIDATION_ERROR",
            );
            for (const [index, [field, day]] of dates.entries()) {
              for (const [operator, value, expected] of [
                ["eq", day, "A"],
                ["neq", day, "BC"],
                ["before", day, "B"],
                ["after", day, "C"],
                ["from", day, "AC"],
                ["until", day, "AB"],
                ["between", [day, day], "A"],
                ["isPresent", undefined, "ABC"],
                ["isMissing", undefined, "DEFIJ"],
              ])
                await searchExact(
                  [condition(field, operator, value)],
                  expected,
                );
              const presets = {
                today: ["", "", "", "", "C", "A"],
                yesterday: ["", "", "", "", "A", "B"],
                last7Days: ["", "", "", "", "ABC", "AB"],
                last30Days: ["AC", "ABC", "ABC", "ABC", "ABC", "AB"],
                thisWeek: ["", "", "", "", "ABC", "ABC"],
                lastWeek: ["", "", "", "", "", ""],
                thisMonth: ["", "", "", "", "C", "AC"],
                lastMonth: ["AC", "ABC", "ABC", "ABC", "AB", "B"],
              };
              const adapter = app.get(ShipmentReadPort);
              for (const [preset, expected] of Object.entries(presets)) {
                const query = shipmentSearchInput(
                  {
                    filters: [allFixtures, condition(field, "preset", preset)],
                  },
                  new Date("2024-02-29T17:00:00.000Z"),
                );
                const result = await adapter.search(owner.id, query);
                assert.deepEqual(
                  result.shipments.map(({ id }) => id).sort(),
                  ids(expected[index]).sort(),
                  `${field}.${preset}`,
                );
                assert.equal(result.stats.total, expected[index].length);
              }
            }
            const filters = [
              allFixtures,
              condition("logisticsStage", "in", [
                "TO_ORIGIN_WAREHOUSE",
                "DELIVERED",
              ]),
              condition("weightKg", "gte", "5"),
            ];
            for (const [options, expected, total] of [
              [{ stage: "DELIVERED" }, "D", 1],
              [{ stage: "TO_ORIGIN_WAREHOUSE" }, "A", 1],
              [{ stage: "AT_ORIGIN_WAREHOUSE" }, "", 0],
              [{}, "AD", 2],
              [{ page: 99, pageSize: 1 }, "", 2],
            ]) {
              const { response, body } = await search({
                quickFilter: "linked",
                filters,
                ...options,
              });
              assert.equal(response.status, 200);
              assert.equal(body.stats.total, 2);
              const counts = Object.fromEntries(
                Object.values(S).map((stage) => [
                  stage,
                  Number([S.TO_ORIGIN_WAREHOUSE, S.DELIVERED].includes(stage)),
                ]),
              );
              assert.deepEqual(body.stats.byStage, counts);
              assert.equal(
                Object.values(body.stats.byStage).reduce(
                  (sum, n) => sum + n,
                  0,
                ),
                body.stats.total,
              );
              assert.equal(body.pagination.total, total);
              assert.deepEqual(
                body.shipments.map(({ id }) => id),
                ids(expected).sort().reverse(),
              );
            }
            for (const page of [1, 2]) {
              const { response, body } = await search({
                quickFilter: "linked",
                filters,
                page,
                pageSize: 1,
              });
              assert.equal(response.status, 200);
              assert.equal(body.stats.total, 2);
              assert.equal(body.pagination.total, 2);
              assert.deepEqual(
                body.shipments.map(({ id }) => id),
                ids("AD")
                  .sort()
                  .reverse()
                  .slice(page - 1, page),
              );
            }
            await searchExact(filters.slice(1), "D", {
              q: "may tinh",
              quickFilter: "linked",
            });
            await searchExact(
              [
                condition("weightKg", "gt", "10"),
                condition("weightKg", "lt", "5"),
              ],
              "",
            );
          } finally {
            await db.shipment.deleteMany({
              where: {
                id: { in: Object.values(shipments).map(({ id }) => id) },
              },
            });
            await db.syncSourceIdentity.deleteMany({
              where: { id: { in: sources } },
            });
            await db.customer.deleteMany({
              where: { id: { in: customers.map(({ id }) => id) } },
            });
          }
        },
      );
      await t.test(
        "real HTTP authentication, errors and cross-owner isolation",
        async () => {
          for (const [path, token, status] of [
            ["", null, 401],
            ["", "invalid", 401],
            ["/bad", tokens[0], 400],
            ["?page=0", tokens[0], 400],
            ["?pageSize=101", tokens[0], 400],
            ["?stage=INVALID", tokens[0], 400],
            ["?claim=open", tokens[0], 422],
            ["/" + root.id, tokens[1], 404],
            ["/" + root.id, tokens[2], 404],
            ["/" + root.id + "/history", tokens[1], 404],
            ["/" + randomUUID(), tokens[0], 404],
          ]) {
            const { response, body } = await req(path, token);
            assert.equal(response.status, status, JSON.stringify(body));
            assert.equal(typeof body.code, "string");
            assert.equal(typeof body.requestId, "string");
            assert.equal(body.requestId, response.headers.get("x-request-id"));
            assert.match(response.headers.get("cache-control"), /no-store/);
          }
        },
      );
      await t.test(
        "Search HTTP parser errors, database timeout and recovery are safe",
        async () => {
          const malformed = '{"private-synthetic-marker":';
          assertSafeError(await search(malformed), 400, "VALIDATION_ERROR");
          assertSafeError(
            await search({ q: "private-synthetic-marker".repeat(5000) }),
            413,
            "PAYLOAD_TOO_LARGE",
          );
          assertSafeError(
            await search({
              filters: [{ field: "weightKg", operator: "eq", value: 5 }],
            }),
            400,
            "VALIDATION_ERROR",
          );
          assertSafeError(
            await search({}, tokens[0], "https://invalid.example"),
            403,
            "FORBIDDEN",
          );
          assertSafeError(await search({}, null), 401, "UNAUTHORIZED");
          const neighbor = await fetch(base + "/api/auth/login", {
            method: "POST",
            headers: {
              origin: "http://localhost:3001",
              "content-type": "application/json",
            },
            body: malformed,
          });
          assertSafeError(
            { response: neighbor, body: await neighbor.json() },
            400,
            "VALIDATION_ERROR",
          );

          const { shipment } = (await req("/" + root.id)).body;
          const recoveryQuery = {
            stage: shipment.logisticsStage,
            filters: [
              {
                field: "trackingCode",
                operator: "eq",
                value: shipment.trackingCode,
              },
            ],
          };
          const before = await search(recoveryQuery);
          assert.equal(before.response.status, 200);
          const expectedIds = before.body.shipments.map(({ id }) => id);
          assert.ok(expectedIds.includes(root.id));

          const held = Promise.withResolvers();
          const release = Promise.withResolvers();
          const holder = db.$transaction(
            async (tx) => {
              await tx.$queryRaw`SELECT id FROM users WHERE id = ${owner.id}::uuid FOR UPDATE`;
              held.resolve();
              await release.promise;
            },
            { timeout: 10000 },
          );
          try {
            await Promise.race([held.promise, holder]);
            const started = performance.now();
            assertSafeError(await search({}), 500, "INTERNAL_ERROR");
            const elapsed = performance.now() - started;
            assert.ok(
              elapsed >= 2800 && elapsed < 7000,
              `observed lock timeout ${elapsed}ms`,
            );
          } finally {
            release.resolve();
            await holder;
          }
          const recovered = await search(recoveryQuery);
          assert.equal(recovered.response.status, 200);
          assert.deepEqual(
            recovered.body.shipments.map(({ id }) => id),
            expectedIds,
          );
        },
      );
      await t.test(
        "real HTTP stable list/search/counts, exact strings and bounded history",
        async () => {
          const page = await req("?pageSize=1");
          assert.equal(page.response.status, 200);
          assert.equal(page.body.pagination.total, 2);
          assert.equal(page.body.shipments.length, 1);
          assert.match(page.body.shipments[0].code, /^SHP\d{6,}$/);
          const nextPage = await req("?pageSize=1&page=2");
          assert.notEqual(
            nextPage.body.shipments[0].id,
            page.body.shipments[0].id,
          );
          const repeated = await req("?pageSize=1");
          assert.equal(
            repeated.body.shipments[0].id,
            page.body.shipments[0].id,
          );
          assert.equal(page.body.stats.total, 2);
          assert.equal(page.body.stats.claims, null);
          assert.equal(page.body.claimFilterAvailable, false);
          const foreign = await req("", tokens[1]);
          assert.equal(foreign.body.pagination.total, 0);
          const adminList = await req("", tokens[2]);
          assert.equal(adminList.body.pagination.total, 0);
          const literal = await req("?q=%25");
          assert.equal(literal.body.pagination.total, 0);
          const stage = await req("?stage=DELIVERED");
          assert.equal(stage.body.pagination.total, 1);
          assert.equal(stage.body.stats.total, 2);
          assert.equal(stage.body.stats.byStage.UNKNOWN, 1);
          assert.equal(stage.body.stats.byStage.DELIVERED, 1);
          const detail = await req("/" + root.id);
          assert.equal(detail.body.shipment.code, root.code);
          assert.match(detail.body.shipment.code, /^SHP\d{6,}$/);
          const listed = await req("?pageSize=100");
          assert.equal(
            listed.body.shipments.find((shipment) => shipment.id === root.id)
              .code,
            detail.body.shipment.code,
          );
          assert.equal(detail.body.shipment.totalAmount, "500.00");
          assert.equal(detail.body.shipment.internalNote, "Nexora-owned");
          assert.ok(detail.body.shipment.customerId);
          assert.deepEqual(
            detail.body.shipment.charges.map((x) => [x.lineNo, x.amount]),
            [
              [1, "2.02"],
              [2, "3.03"],
            ],
          );
          assert.ok(!Object.hasOwn(detail.body.shipment, "ownerUserId"));
          const history = await req("/" + root.id + "/history?pageSize=1");
          assert.equal(history.body.history.length, 1);
          assert.ok(history.body.pagination.total >= 3);
          assert.equal(history.body.history[0].providerChangedAt, null);
          assert.ok(history.body.history[0].observedAt);
        },
      );
      await t.test(
        "062 hidden Shipment has consistent real HTTP list/search/stats/paging/detail/history visibility",
        async () => {
          const before = await getRoot();
          const visibleBefore = await req("");
          const searchedBefore = await req(
            "?q=" + encodeURIComponent(before.trackingCode),
          );
          await db.shipment.update({
            where: { id: root.id },
            data: { syncHiddenAt: new Date(), missingStreak: 1 },
          });
          try {
            const list = await req("?pageSize=1");
            assert.equal(list.body.stats.total, 1);
            assert.equal(list.body.pagination.total, 1);
            assert.equal(list.body.pagination.totalPages, 1);
            const expectedStage =
              visibleBefore.body.stats.byStage[before.logisticsStage] - 1;
            assert.equal(
              list.body.stats.byStage[before.logisticsStage],
              expectedStage,
            );
            assert.equal(
              (await req("?stage=" + before.logisticsStage)).body.pagination
                .total,
              expectedStage,
            );
            assert.equal(
              (await req("?pageSize=1&page=2")).body.shipments.length,
              0,
            );

            assert.ok(list.body.shipments.every((x) => x.id !== root.id));
            const search = await req(
              "?q=" + encodeURIComponent(before.trackingCode),
            );
            assert.ok(search.body.shipments.every((x) => x.id !== root.id));
            assert.equal(
              search.body.pagination.total,
              searchedBefore.body.pagination.total - 1,
            );
            for (const path of ["/" + root.id, "/" + root.id + "/history"]) {
              const result = await req(path);
              assert.equal(result.response.status, 404);
              assert.equal(result.body.code, "NOT_FOUND");
            }
          } finally {
            await db.shipment.update({
              where: { id: root.id },
              data: { syncHiddenAt: null, missingStreak: 0 },
            });
          }
          const restored = await req("/" + root.id);
          assert.equal(restored.body.shipment.id, root.id);
          assert.equal(
            Object.hasOwn(restored.body.shipment, "syncHiddenAt"),
            false,
          );
          assert.equal(
            Object.hasOwn(restored.body.shipment, "missingStreak"),
            false,
          );
          assert.equal(
            restored.body.shipment.internalNote,
            before.internalNote,
          );
          assert.equal((await req("")).body.stats.total, 2);
        },
      );
      await t.test(
        "milestones and item values reconcile by key without rewriting unchanged rows",
        async () => {
          // Reuse the file's real owner/connection and fenced repository setup, with independent identities.
          const childOwner = await db.user.create({
            data: {
              username: "children-" + randomUUID(),
              role: "OPERATOR",
              credential: { create: { passwordHash: hash } },
            },
          });
          const childConnection = await db.carrierConnection.create({
            data: {
              userId: childOwner.id,
              provider: "uniship",
              externalAccountId: "children-" + randomUUID(),
              displayName: "Independent children fixture",
              status: "CONNECTED",
            },
          });
          const childRepo = makeRepo(
            new ShipmentSyncProcessor(
              1,
              { at: S.AT_ORIGIN_WAREHOUSE, done: S.DELIVERED },
              () => {},
            ),
          );
          const childKey = "children-" + randomUUID();
          const run = async (
            p,
            r = childRepo,
            beforeApply = async () => {},
          ) => {
            const j = await r.admit(
              childOwner.id,
              childConnection.id,
              "SHIPMENT",
              "MANUAL",
            );
            const fetching = await r.claim(randomUUID());
            await r.page(
              fetching,
              { records: [record(childKey, p)], done: true },
              r.capabilities.resolve("uniship", "SHIPMENT").processor.version,
            );
            for (let n = 0; n < 10; n++) {
              const state = await r.job(
                childOwner.id,
                childConnection.id,
                j.id,
              );
              if (["SUCCEEDED", "FAILED", "CANCELLED"].includes(state.status))
                return state;
              const work = await r.claim(randomUUID());
              await beforeApply(work);
              await r.apply(work);
            }
            throw Error("independent children job did not settle");
          };
          const getRoot = () =>
            db.shipment.findFirstOrThrow({
              where: { ownerUserId: childOwner.id },
              include: {
                charges: { orderBy: { lineNo: "asc" } },
                milestones: { orderBy: { milestoneCode: "asc" } },
                services: { orderBy: { serviceCode: "asc" } },
                items: { orderBy: { lineNo: "asc" } },
              },
            });
          let root;
          const patch = (value = "1234567890123456.78") =>
            payload({
              services: {
                complete: true,
                entries: [
                  { serviceCode: "INSURANCE", enabled: false },
                  { serviceCode: "FOAM", enabled: true },
                ],
              },
              milestones: {
                complete: true,
                entries: [
                  {
                    milestoneCode: "DEST_RECEIVED",
                    occurredAt: "2026-11-14T00:00:00.000Z",
                    locationName: "Destination",
                  },
                ],
              },
              items: {
                complete: true,
                lines: [
                  {
                    name: "Product",
                    quantity: 2,
                    unitValue: value,
                    currency: value === null ? null : "CNY",
                  },
                  { name: "Second" },
                ],
              },
            });
          assert.equal((await run(patch())).status, "SUCCEEDED");
          const first = await getRoot();
          root = first;
          assert.equal(first.services.length, 2);
          assert.equal(first.milestones.length, 1);
          assert.equal(first.items.length, 2);
          assert.equal(
            first.items[0].unitValue.toFixed(2),
            "1234567890123456.78",
          );
          const childToken = (
            await loginWithMfa(
              identity,
              childOwner.username,
              "ShipmentFixturePass123!",
            )
          ).token;
          const detail = await req("/" + first.id, childToken);
          assert.equal(detail.response.status, 200);
          assert.deepEqual(detail.body.shipment.serviceSummary, {
            insurance: false,
            counting: null,
            fragileGoods: null,
            foam: true,
          });
          assert.deepEqual(
            detail.body.shipment.services.map((s) => [
              s.serviceCode,
              s.enabled,
            ]),
            [
              ["INSURANCE", false],
              ["FOAM", true],
            ],
          );
          assert.deepEqual(
            pageService(detail.body.shipment),
            pageService((await req("", childToken)).body.shipments[0]),
          );
          function pageService(row) {
            return row.serviceSummary;
          }

          assert.equal(
            detail.body.shipment.items[0].unitValue,
            "1234567890123456.78",
          );
          assert.equal(detail.body.shipment.items[1].unitValue, null);
          assert.equal(
            detail.body.shipment.milestoneSummary.destWarehouse,
            "Destination",
          );
          assert.deepEqual(detail.body.shipment.itemSummary, {
            firstName: "Product",
            lineCount: 2,
          });
          const page = await req("", childToken);
          assert.equal(page.body.shipments[0].id, first.id);
          assert.equal(
            page.body.shipments[0].milestoneSummary.destReceivedAt,
            "2026-11-14T00:00:00.000Z",
          );
          assert.equal(
            page.body.shipments[0].chargeSummary.unitPrice.state,
            "NONE",
          );
          assert.equal(
            Object.hasOwn(page.body.shipments[0].itemSummary, "unitValue"),
            false,
          );
          await run({
            ...patch(),
            originWarehouse: "Origin",
            weightKg: "1.234",
            packageCount: 0,
            itemCount: 7,
            declaredValue: "456.78",
            declaredCurrency: "USD",
            charges: {
              complete: true,
              lines: [
                line("1.11", "UNIT_PRICE"),
                { ...line("2.22", "UNIT_PRICE"), currency: "USD" },
                line("3.33"),
                ...["INSURANCE", "COUNTING", "WOOD_PACKING", "BUBBLE_WRAP"].map(
                  (code) => line("0.00", code),
                ),
              ],
            },
          });
          const multiple = (await req("", childToken)).body.shipments[0];
          assert.deepEqual(multiple.chargeSummary.unitPrice, {
            state: "MULTIPLE",
            amount: null,
            currency: null,
          });
          assert.deepEqual(multiple.chargeSummary.domesticShipping, {
            state: "SINGLE",
            amount: "3.33",
            currency: "CNY",
          });
          for (const flag of [
            "hasInsurance",
            "hasCounting",
            "hasWoodPacking",
            "hasBubbleWrap",
          ])
            assert.equal(multiple.chargeSummary[flag], true);
          assert.equal(multiple.serviceSummary.insurance, false);
          assert.equal(multiple.serviceSummary.counting, null);
          assert.equal(multiple.serviceSummary.foam, true);
          const feeSnapshot = (await getRoot()).charges;
          const serviceHistory = await db.shipmentStageHistory.count({
            where: { shipmentId: first.id },
          });
          await run({
            services: {
              complete: true,
              entries: [{ serviceCode: "COUNTING", enabled: true }],
            },
          });
          assert.deepEqual((await getRoot()).charges, feeSnapshot);
          assert.equal(
            await db.shipmentStageHistory.count({
              where: { shipmentId: first.id },
            }),
            serviceHistory,
          );
          const authoritative = (await getRoot()).services;
          const rejected = await run({
            trackingCode: "must-not-apply",
            services: {
              complete: true,
              entries: [{ serviceCode: "INSURANCE", enabled: "false" }],
            },
          });
          assert.equal(rejected.rejected_count, 1);
          assert.deepEqual((await getRoot()).services, authoritative);
          assert.notEqual((await getRoot()).trackingCode, "must-not-apply");
          assert.equal(multiple.weightKg, "1.234");
          assert.equal(multiple.declaredValue, "456.78");
          assert.equal(multiple.originWarehouse, "Origin");
          assert.equal(multiple.itemCount, 7);
          const versions = async () =>
            db.$queryRawUnsafe(
              `SELECT id,xmin::text AS version FROM shipment_items WHERE shipment_id=$1::uuid ORDER BY line_no`,
              root.id,
            );
          const before = await versions();
          await run({ ...patch(), trackingCode: "CHANGED-ROOT" });
          assert.deepEqual(await versions(), before);
          await run(patch("1.25"));
          const changed = await getRoot();
          assert.equal(changed.items[0].id, first.items[0].id);
          assert.equal(changed.milestones[0].id, first.milestones[0].id);
          assert.equal(changed.items[0].unitValue.toFixed(2), "1.25");
          await run(patch(null));
          const cleared = await getRoot();
          assert.equal(cleared.items[0].unitValue, null);
          assert.equal(cleared.items[0].currency, null);
          await run(payload({ trackingCode: "OMITTED" }));
          assert.deepEqual((await getRoot()).items, cleared.items);
          await run(
            payload({
              milestones: { complete: true, entries: [] },
              items: { complete: true, lines: [] },
              services: { complete: true, entries: [] },
            }),
          );
          assert.equal((await getRoot()).services.length, 0);
          assert.equal((await getRoot()).items.length, 0);
          assert.equal((await getRoot()).milestones.length, 0);
          const empty = await getRoot();
          await db.$executeRawUnsafe(
            "CREATE FUNCTION shipment_child_rollback() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic child rollback'; END $$",
          );
          await db.$executeRawUnsafe(
            "CREATE TRIGGER shipment_child_rollback BEFORE INSERT ON shipment_items FOR EACH ROW WHEN (NEW.line_no=2) EXECUTE FUNCTION shipment_child_rollback()",
          );
          try {
            await assert.rejects(
              run({
                ...patch(),
                trackingCode: "must-rollback",
                charges: { complete: true, lines: [line("9.99")] },
              }),
              (e) =>
                /Code: `P0001`/.test(e.message) &&
                /synthetic child rollback/.test(e.message),
            );
            const job = await db.syncJob.findFirstOrThrow({
              where: { owner_user_id: childOwner.id },
              orderBy: { created_at: "desc" },
            });
            const item = await db.syncJobItem.findFirstOrThrow({
              where: { job_id: job.id },
            });
            assert.equal(item.processing_outcome, "PENDING");
            assert.deepEqual(await getRoot(), empty);
          } finally {
            await db.$executeRawUnsafe(
              "DROP TRIGGER shipment_child_rollback ON shipment_items",
            );
            await db.$executeRawUnsafe(
              "DROP FUNCTION shipment_child_rollback()",
            );
          }

          await db.$executeRaw`UPDATE sync_jobs SET status='CANCELLED',worker_id=NULL,lease_expires_at=NULL WHERE owner_user_id=${childOwner.id}::uuid AND status='RUNNING'`;
          const slowRepo = makeRepo({
            version: 2,
            supports: (type) => type === "SHIPMENT",
            apply: async (source, session) => {
              await session.propose(source.payload, S.UNKNOWN);
              await new Promise((resolve) => setTimeout(resolve, 1200));
              return { outcome: "APPLIED" };
            },
          });
          await assert.rejects(
            run(
              {
                ...patch(),
                charges: { complete: true, lines: [line("7.77")] },
              },
              slowRepo,
              async (work) => {
                await db.$executeRaw`UPDATE sync_jobs SET lease_expires_at=clock_timestamp()+interval '800 milliseconds' WHERE id=${work.id}::uuid`;
              },
            ),
            (e) => e.code === "SYNC_STALE",
          );
          assert.deepEqual(await getRoot(), empty);
          const staleJob = await db.syncJob.findFirstOrThrow({
            where: { owner_user_id: childOwner.id },
            orderBy: { created_at: "desc" },
          });
          assert.equal(
            (
              await db.syncJobItem.findFirstOrThrow({
                where: { job_id: staleJob.id },
              })
            ).processing_outcome,
            "PENDING",
          );
        },
      );
      await t.test(
        "real API transaction preserves worker exclusion, concurrent workers and bounded batch query count",
        async () => {
          const {
            ShipmentAdapter,
          } = require("../dist/shipment/infrastructure/shipment.adapter");
          const { Prisma } = require("@nexora/database");
          const actor = await db.user.create({
            data: { username: "locks-" + randomUUID(), role: "OPERATOR" },
          });
          await db.shipment.createMany({
            data: [
              { ownerUserId: actor.id, trackingCode: "lock-one" },
              { ownerUserId: actor.id, trackingCode: "lock-two" },
            ],
          });
          const reader = new ShipmentAdapter(appUrl),
            worker1 = createDatabase(workerUrl),
            worker2 = createDatabase(workerUrl);
          const client = reader.client,
            original = client.$transaction.bind(client);
          const gate = () => {
            let resolve;
            const promise = new Promise((r) => {
              resolve = r;
            });
            return { promise, resolve };
          };
          let readStarted = gate(),
            readHold = null,
            calls = [];
          reader.instance = {
            $transaction: (fn) =>
              original(
                async (tx) => {
                  const pid = (
                    await tx.$queryRaw`SELECT pg_backend_pid() AS pid`
                  )[0].pid;
                  readStarted.resolve(pid);
                  const proxy = new Proxy(tx, {
                    get(target, key) {
                      if (key === "$queryRaw")
                        return (first, ...values) => {
                          const sql =
                            Array.isArray(first) && Object.hasOwn(first, "raw")
                              ? Prisma.sql(first, ...values)
                              : first;
                          calls.push(sql.sql);
                          return target.$queryRaw(sql);
                        };
                      return Reflect.get(target, key);
                    },
                  });
                  const result = await fn(proxy);
                  if (readHold) {
                    readHold.ready.resolve();
                    await readHold.release.promise;
                  }
                  return result;
                },
                { timeout: 10000 },
              ),
            $disconnect: () => client.$disconnect(),
          };
          const pending = [],
            releases = [];
          const holdWorker = (worker) => {
            const ready = gate(),
              release = gate();
            releases.push(release);
            const done = worker.$transaction(
              async (tx) => {
                const pid = (
                  await tx.$queryRaw`SELECT pg_backend_pid() AS pid`
                )[0].pid;
                await tx.$queryRaw`SELECT status FROM public.sync_lock_user(${actor.id}::uuid)`;
                ready.resolve(pid);
                await release.promise;
              },
              { timeout: 10000 },
            );
            pending.push(done);
            return { ready, release, done };
          };
          const blocked = async (waiter, holder) => {
            const deadline = Date.now() + 3000;
            while (Date.now() < deadline) {
              const rows =
                await db.$queryRaw`SELECT ${holder}::int=ANY(pg_blocking_pids(${waiter}::int)) AS blocked`;
              if (rows[0].blocked) return;
              await new Promise(setImmediate);
            }
            assert.fail("expected bounded PostgreSQL lock wait");
          };
          try {
            const held = holdWorker(worker1);
            const workerPid = await held.ready.promise;
            const reading = reader.search(actor.id, {
              filters: [],
              page: 1,
              pageSize: 1,
            });
            pending.push(reading);
            const readPid = await readStarted.promise;
            assert.notEqual(readPid, workerPid);
            await blocked(readPid, workerPid);
            held.release.resolve();
            await held.done;
            await reading;
            calls = [];
            readStarted = gate();
            readHold = { ready: gate(), release: gate() };
            releases.push(readHold.release);
            const reading2 = reader.search(actor.id, {
              filters: [],
              page: 1,
              pageSize: 2,
            });
            pending.push(reading2);
            await readHold.ready.promise;
            const readPid2 = await readStarted.promise;
            const workerStarted = gate();
            const waiting = worker1.$transaction(
              async (tx) => {
                workerStarted.resolve(
                  (await tx.$queryRaw`SELECT pg_backend_pid() AS pid`)[0].pid,
                );
                await tx.$queryRaw`SELECT status FROM public.sync_lock_user(${actor.id}::uuid)`;
              },
              { timeout: 10000 },
            );
            pending.push(waiting);
            await blocked(await workerStarted.promise, readPid2);
            readHold.release.resolve();
            await reading2;
            await waiting;
            readHold = null;
            assert.equal(calls.length, 8);
            assert.equal(calls.filter((sql) => sql.includes("ANY(")).length, 4);
            calls = [];
            await reader.search(actor.id, {
              filters: [],
              page: 1,
              pageSize: 1,
            });
            assert.equal(calls.length, 8);
            calls = [];
            await reader.search(actor.id, {
              filters: [],
              page: 99,
              pageSize: 20,
            });
            assert.equal(calls.length, 4);
            const shared = holdWorker(worker1);
            await shared.ready.promise;
            const parallel = worker2.$transaction(async (tx) => {
              await tx.$executeRaw`SET LOCAL statement_timeout='3000ms'`;
              return tx.$queryRaw`SELECT status FROM public.sync_lock_user(${actor.id}::uuid)`;
            });
            pending.push(parallel);
            assert.equal((await parallel)[0].status, "ACTIVE");
            shared.release.resolve();
            await shared.done;
            await db.user.update({
              where: { id: actor.id },
              data: { status: "DISABLED" },
            });
            await assert.rejects(
              reader.search(actor.id, { filters: [], page: 1, pageSize: 20 }),
              (e) => e.code === "UNAUTHORIZED",
            );
          } finally {
            for (const release of releases) release.resolve();
            await Promise.allSettled(pending);
            await reader.close();
            await worker1.$disconnect();
            await worker2.$disconnect();
          }
        },
      );
      await require("./fixtures/uniship-mapping-v2.cjs").verifyMappingV2({
        t,
        db,
        owner,
        connection,
        makeRepo,
        prepare,
        finish,
        req,
        foreignToken: tokens[1],
      });
      const {
        ShipmentReadPort,
      } = require("../dist/shipment/application/shipment-read.port");
      const {
        ShipmentWritePort,
      } = require("../dist/shipment/application/shipment-write.port");
      const readAdapter = app.get(ShipmentReadPort);
      const writeAdapter = app.get(ShipmentWritePort);
      assert.strictEqual(readAdapter, writeAdapter);
      assert.ok(
        readAdapter.instance,
        "Shipment reads already initialized the lazy client",
      );
      assert.strictEqual(readAdapter.client, writeAdapter.client);
      const [{ role: assignmentRole }] = await writeAdapter.client
        .$queryRaw`SELECT current_user AS role`;
      assert.equal(assignmentRole, "nexora_app");
      if (process.env.NEXORA_097_SEARCH_BENCHMARK === "1")
        await t.test(
          "advanced Shipment Search 10k reproducible benchmark",
          () =>
            require("./fixtures/shipment-advanced-search-benchmark.cjs").benchmarkShipmentSearch(
              {
                db,
                owner,
                other,
                base,
                tokens,
                reader: readAdapter,
                identity,
                hash,
              },
            ),
        );
      await require("./fixtures/filter-preference.cjs")(t, {
        db,
        base,
        owner,
        other,
        adminActor,
        tokens,
        identity,
        app,
        root,
      });
      await require("./fixtures/shipment-customer-assignment.cjs")(t, {
        db,
        owner,
        other,
        base,
        req,
        token: tokens[0],
        otherToken: tokens[1],
        updateProvider: async (key, trackingCode) =>
          run(payload({ trackingCode }), key),
      });
    } finally {
      await app?.close();
      await identity?.client.$disconnect();
      for (const r of repos) await r.close();
      await db?.$disconnect();
      if (owned)
        await admin.$executeRawUnsafe(`DROP DATABASE "${name}" WITH (FORCE)`);
      await admin.$disconnect();
      await rm(storage, { recursive: true, force: true });
      for (const k of Object.keys(process.env))
        if (!(k in saved)) delete process.env[k];
      Object.assign(process.env, saved);
    }
  },
);
