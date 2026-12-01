require("reflect-metadata");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { AbortController } = globalThis;
const http = require("node:http");
const { randomUUID, randomBytes } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { resolve, join } = require("node:path");
const { readFile, mkdtemp, rm } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { createDatabase, hashPassword } = require("@nexora/database");
const { NestFactory } = require("@nestjs/core");
const { AppModule } = require("../dist/app.module");
const { configure } = require("../dist/http");
const { loadConfig } = require("../dist/config");
const {
  LocalStorage,
} = require("../dist/storage/infrastructure/local-storage");
const {
  SyncRepository,
} = require("../dist/sync/infrastructure/sync-job.repository");
const {
  SyncJobExecutor,
} = require("../dist/sync/application/sync-job-executor.service");
const { loadSyncConfig } = require("../dist/sync/domain/sync-policy");
const {
  UnishipSyncRuntime,
} = require("../dist/sync/infrastructure/uniship-sync.runtime");
const { stores } = require("../test/helpers/uniship-fixture.cjs");

const capturedV3Text = require("node:fs").readFileSync(
  resolve(
    __dirname,
    "../test/fixtures/uniship/acceptance-v3/captured-page-15.json",
  ),
  "utf8",
);

function buildDerivedSummary(rows, total = rows.length) {
  const counts = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 13: 0 };
  for (const r of rows) counts[r.Status] = (counts[r.Status] || 0) + 1;
  return {
    TotalStatusAll: total,
    TotalStatus0: counts[0],
    TotalStatus1: counts[1],
    TotalStatus2: counts[2],
    TotalStatus3: counts[3],
    TotalStatus4: counts[4],
    TotalStatus5: counts[5],
    TotalStatus13: counts[13],
  };
}

function buildDerived303Rows() {
  const baseRows = JSON.parse(capturedV3Text).data;
  const rows = baseRows.map((r) => ({ ...r }));
  for (let i = 15; i < 303; i++) {
    const template = baseRows[i % baseRows.length];
    rows.push({
      ...template,
      ID: 920001 + i,
      TransactionCode: `v3-syn-${String(i + 1).padStart(3, "0")}`,
      Status: 5,
    });
  }
  return rows;
}

async function runManualFullJob(repo, ownerId, connectionId) {
  const admitted = await repo.admit(
    ownerId,
    connectionId,
    "SHIPMENT",
    "MANUAL",
  );
  const claimed = await repo.claim("worker-acceptance-v3");
  assert.ok(claimed, "expected admitted job to be claimed");
  assert.equal(claimed.id, admitted.id);
  const executor = new SyncJobExecutor(repo);
  await executor.execute(claimed, new AbortController().signal);
  return repo.job(ownerId, connectionId, admitted.id);
}

test(
  "NEXORA-073 acceptance-v3: genuine PostgreSQL captured replay, authenticated readback, 303 FULL100, and 20/500/1000 reconciliation",
  { timeout: 180000 },
  async (t) => {
    assert.ok(process.env.DATABASE_URL, "genuine PostgreSQL required");
    const admin = createDatabase(process.env.DATABASE_URL);
    const name = "nexora_v3_" + randomUUID().replaceAll("-", "");
    const url = new URL(process.env.DATABASE_URL);
    url.pathname = "/" + name;
    let db, app, uploadDir;
    let owned = false;
    const repos = [];
    const oldEnv = { ...process.env };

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

      let apiUrl = url.toString();
      let workerUrl = url.toString();
      if (process.env.DISPOSABLE_CLUSTER_TOKEN) {
        const { provisionRuntime, runtimeUrl } = await import(
          "../../../packages/database/scripts/provision-runtime.mjs"
        );
        const password = (
          await readFile(process.env.API_TEST_RUNTIME_PASSWORD_FILE, "utf8")
        ).trim();
        await provisionRuntime(url.toString(), password);
        await provisionRuntime(url.toString(), password, {
          role: "nexora_sync",
        });
        apiUrl = runtimeUrl(url.toString(), password);
        workerUrl = runtimeUrl(url.toString(), password, "nexora_sync");
      }

      // Create synthetic owner, customer, assignee, and Uniship connection
      const ownerPassword = "V3SyntheticPassword!23";
      const owner = await db.user.create({
        data: {
          username: "v3-owner-" + randomUUID().slice(0, 8),
          role: "OPERATOR",
          credential: {
            create: { passwordHash: await hashPassword(ownerPassword) },
          },
        },
      });
      const assignee = await db.user.create({
        data: {
          username: "v3-staff-" + randomUUID().slice(0, 8),
          role: "OPERATOR",
          credential: {
            create: { passwordHash: await hashPassword(ownerPassword) },
          },
        },
      });
      const customer = await db.customer.create({
        data: {
          ownerUserId: owner.id,
          createdByUserId: owner.id,
          name: "Synthetic Customer V3",
          phoneNormalized: "+84901234567",
        },
      });

      const account = "8800001";
      const connection = await db.carrierConnection.create({
        data: {
          userId: owner.id,
          provider: "uniship",
          externalAccountId: account,
          loginIdentifier: "v3-synthetic-login",
          status: "CONNECTED",
          lastVerifiedAt: new Date(),
        },
      });
      await db.carrierConnectionSecret.create({
        data: {
          carrierConnectionId: connection.id,
          secretType: "ACCESS_TOKEN",
          ciphertext: "synthetic-unused-token-ciphertext",
          keyVersion: 1,
        },
      });

      // Loopback HTTP fixture server
      const baseRows = JSON.parse(capturedV3Text).data;
      const rows303 = buildDerived303Rows();
      let currentDataset = baseRows;
      const server = http.createServer((req, res) => {
        const reqUrl = new URL(req.url, "http://127.0.0.1");
        res.setHeader("content-type", "application/json");
        if (reqUrl.pathname === "/client/api/chinaStores/") {
          res.end(stores);
          return;
        }
        if (reqUrl.pathname === "/client/api/transition/") {
          const page = Number(reqUrl.searchParams.get("page") || "1");
          const size = Number(reqUrl.searchParams.get("rowsPerPage") || "100");
          const offset = (page - 1) * size;
          const slice = currentDataset.slice(offset, offset + size);
          res.end(
            JSON.stringify({
              status: 200,
              message: "Success",
              data: slice,
              total: currentDataset.length,
              offset,
              rowsPerPage: size,
              summary: buildDerivedSummary(
                currentDataset,
                currentDataset.length,
              ),
            }),
          );
          return;
        }
        res.statusCode = 404;
        res.end("{}");
      });
      await new Promise((r) => server.listen(0, "127.0.0.1", r));
      t.after(
        () =>
          new Promise((r) => {
            server.closeAllConnections();
            server.close(r);
          }),
      );

      const carrierKey = randomBytes(32).toString("base64");
      const envBase = {
        ...process.env,
        NODE_ENV: "test",
        DATABASE_URL: apiUrl,
        SYNC_ENABLED: "true",
        UNISHIP_API_URL: `http://127.0.0.1:${server.address().port}`,
        UNISHIP_LIVE_AUTHORIZED: "true",
        UNISHIP_ACTIVATION_POLICY_JSON: JSON.stringify({
          ownerUserId: owner.id,
          externalAccountId: account,
          loginIdentifier: "v3-synthetic-login",
          connectionId: connection.id,
          mode: "MANUAL_ONLY",
        }),
        UNISHIP_RECONCILIATION_POLICY_JSON: "",
        CARRIER_KEYRING_JSON: JSON.stringify({ 1: carrierKey }),
        CARRIER_ACTIVE_KEY_VERSION: "1",
        IDENTITY_KEYRING_JSON: JSON.stringify({
          1: randomBytes(32).toString("base64"),
        }),
        IDENTITY_ACTIVE_KEY_VERSION: "1",
      };

      const makeRepo = (reconJson = "") => {
        const env = {
          ...envBase,
          UNISHIP_RECONCILIATION_POLICY_JSON: reconJson,
        };
        const runtime = new UnishipSyncRuntime(workerUrl, env, "worker");
        // Override token read to supply synthetic bearer without calling real auth endpoint
        const origCaps = runtime.capabilities;
        const repo = new SyncRepository(
          workerUrl,
          loadSyncConfig(env),
          origCaps,
          "shared",
          runtime.eligibility,
        );
        repos.push(repo);
        return repo;
      };

      // Mock Uniship token decrypt by using a stubbed lifecycle?
      // Wait: UnishipSyncRuntime reads encrypted secret via CARRIER_KEYRING_JSON.
      // Let's encrypt a valid synthetic token with CarrierVault so real UnishipSyncRuntime works end-to-end!
      const {
        CarrierVault,
      } = require("../dist/carrier/infrastructure/carrier-vault");
      const {
        EnvironmentKeyring,
      } = require("../dist/carrier/infrastructure/environment-keyring");
      const vault = new CarrierVault(
        new EnvironmentKeyring(envBase.CARRIER_KEYRING_JSON, "1", "CARRIER"),
      );
      const encryptedToken = vault.encrypt(
        "synthetic-v3-bearer-token",
        connection.id,
        "ACCESS_TOKEN",
      );
      await db.carrierConnectionSecret.updateMany({
        where: { carrierConnectionId: connection.id },
        data: { ciphertext: encryptedToken },
      });

      const repoBlank = makeRepo("");

      // --- Part 1: Scan 1 (15 captured-derived rows, blank reconciliation) ---
      const job1 = await runManualFullJob(repoBlank, owner.id, connection.id);
      assert.equal(job1.status, "SUCCEEDED");
      assert.equal(job1.fetched_count, 15);
      assert.equal(job1.applied_count, 15);
      assert.equal(job1.rejected_count, 0);
      assert.equal(job1.scan_integrity_status, "VALIDATED");
      assert.equal(job1.reconciliation_status, "SKIPPED");
      assert.equal(job1.reconciliation_reason, "POLICY_NOT_CONFIGURED");

      const chargesCount = await db.shipmentCharge.count({
        where: { shipment: { ownerUserId: owner.id } },
      });
      const milestonesCount = await db.shipmentMilestone.count({
        where: { shipment: { ownerUserId: owner.id } },
      });
      assert.equal(chargesCount, 65);
      assert.equal(milestonesCount, 46);

      // Start real NestJS HTTP app for authenticated GET /api/shipments & /:id readback
      uploadDir = await mkdtemp(join(tmpdir(), "nexora-v3-uploads-"));
      Object.assign(process.env, { ...envBase, STORAGE_ROOT: uploadDir });
      app = await NestFactory.create(AppModule, { logger: false });
      configure(app, loadConfig(), new LocalStorage(uploadDir));
      await app.listen(0, "127.0.0.1");
      const baseHttp = `http://127.0.0.1:${app.getHttpServer().address().port}`;

      const loginRes = await fetch(`${baseHttp}/api/auth/login`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://127.0.0.1:3001",
        },
        body: JSON.stringify({
          username: owner.username,
          password: ownerPassword,
        }),
      });
      assert.equal(loginRes.status, 200);
      const cookie = loginRes.headers
        .getSetCookie()
        .map((c) => c.split(";")[0])
        .join("; ");

      const listRes = await fetch(
        `${baseHttp}/api/shipments?page=1&pageSize=20`,
        {
          headers: { cookie },
        },
      );
      assert.equal(listRes.status, 200);
      const listBody = await listRes.json();
      assert.equal(listBody.shipments.length, 15);

      const sampleSummary = listBody.shipments.find(
        (s) =>
          s.weightKg === "0.480" && s.freightUnitPrice?.amount === "23500.00",
      );
      assert.ok(sampleSummary, "expected 0.480kg shipment in list");
      assert.equal(sampleSummary.chargeSummary.insurance.state, "SINGLE");
      assert.equal(sampleSummary.chargeSummary.insurance.amount, "0.00");
      assert.equal(sampleSummary.chargeSummary.insurance.currency, "VND");
      assert.equal(sampleSummary.chargeSummary.counting.state, "SINGLE");
      assert.equal(sampleSummary.chargeSummary.woodPacking.state, "SINGLE");
      assert.equal(sampleSummary.chargeSummary.bubbleWrap.state, "SINGLE");

      const detailRes = await fetch(
        `${baseHttp}/api/shipments/${sampleSummary.id}`,
        { headers: { cookie } },
      );
      assert.equal(detailRes.status, 200);
      const detailBody = (await detailRes.json()).shipment;
      assert.equal(detailBody.totalAmount, "11280.00");
      assert.equal(detailBody.providerPaidAmount, "0.00");
      assert.equal(detailBody.providerRemainingAmount, "11280.00");
      assert.equal(detailBody.charges.length, 5);
      assert.ok(
        detailBody.charges.some(
          (c) => c.chargeCode === "WEIGHT_FREIGHT" && c.amount === "11280.00",
        ),
      );

      // --- Part 2: Scan 2 (unchanged) & Scan 3 (changed provider fields, preserved Nexora fields) ---
      const job2 = await runManualFullJob(repoBlank, owner.id, connection.id);
      assert.equal(job2.status, "SUCCEEDED");
      assert.equal(job2.unchanged_count, 15);
      assert.equal(job2.applied_count, 0);

      await db.shipment.update({
        where: { id: sampleSummary.id },
        data: {
          customerId: customer.id,
          assigneeUserId: assignee.id,
          internalNote: "Protected operator note v3",
        },
      });
      currentDataset = baseRows.map((r) =>
        r.Weight === 0.48 && r.PriceAmount === 23500
          ? {
              ...r,
              Weight: 0.96,
              FeeWeightAmount: 22560.0,
              TotalAmount: 22560,
              TotalRemainAmount: 22560,
              ModifiedDate: "2026-11-01T10:00:00.000",
            }
          : r,
      );
      const job3 = await runManualFullJob(repoBlank, owner.id, connection.id);
      assert.equal(job3.status, "SUCCEEDED");
      assert.equal(job3.changed_count, 1);
      assert.equal(job3.applied_count, 1);

      const updatedShipment = await db.shipment.findUnique({
        where: { id: sampleSummary.id },
      });
      assert.equal(updatedShipment.weightKg.toString(), "0.96");
      assert.equal(updatedShipment.totalAmount.toString(), "22560");
      assert.equal(updatedShipment.customerId, customer.id);
      assert.equal(updatedShipment.assigneeUserId, assignee.id);
      assert.equal(updatedShipment.internalNote, "Protected operator note v3");

      // --- Part 3: 303-record FULL100 & Approved Threshold (20/500/1000) Reconciliation ---
      const repoRecon = makeRepo(
        JSON.stringify({
          maxNewlyMissing: 20,
          maxMissingRatioBps: 500,
          maxObservedDropRatioBps: 1000,
        }),
      );
      currentDataset = rows303;
      const full1 = await runManualFullJob(repoRecon, owner.id, connection.id);
      assert.equal(full1.status, "SUCCEEDED");
      assert.equal(full1.fetched_count, 303);
      assert.equal(full1.scan_integrity_status, "VALIDATED");
      assert.equal(full1.reconciliation_status, "BASELINE_ESTABLISHED");

      const full2 = await runManualFullJob(repoRecon, owner.id, connection.id);
      assert.equal(full2.reconciliation_status, "APPLIED");
      assert.equal(full2.reconciliation_newly_hidden_count, 0);

      // Missing 1 parcel (303 -> 302): under 20 / 5% / 10%
      currentDataset = rows303.slice(0, 302);
      const full3 = await runManualFullJob(repoRecon, owner.id, connection.id);
      assert.equal(full3.reconciliation_status, "APPLIED");
      assert.equal(full3.reconciliation_newly_hidden_count, 1);
      assert.equal(
        await db.shipment.count({
          where: { ownerUserId: owner.id, syncHiddenAt: null },
        }),
        302,
      );

      // Reappear (302 -> 303): restored
      currentDataset = rows303;
      const full4 = await runManualFullJob(repoRecon, owner.id, connection.id);
      assert.equal(full4.reconciliation_status, "APPLIED");
      assert.equal(full4.reconciliation_restored_count, 1);
      assert.equal(
        await db.shipment.count({
          where: { ownerUserId: owner.id, syncHiddenAt: null },
        }),
        303,
      );

      // Mass drop (303 -> 250, 53 missing): exceeds 20 / 5% / 10%
      currentDataset = rows303.slice(0, 250);
      const full5 = await runManualFullJob(repoRecon, owner.id, connection.id);
      assert.equal(full5.reconciliation_status, "SKIPPED");
      assert.equal(full5.reconciliation_reason, "MASS_HIDE_THRESHOLD_EXCEEDED");
      assert.equal(
        await db.shipment.count({
          where: { ownerUserId: owner.id, syncHiddenAt: null },
        }),
        303,
      );
    } finally {
      Object.assign(process.env, oldEnv);
      await app?.close();
      if (uploadDir) await rm(uploadDir, { recursive: true, force: true });
      for (const r of repos) await r.close();
      await db?.$disconnect();
      if (owned)
        await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${name}"`);
      await admin.$disconnect();
    }
  },
);
