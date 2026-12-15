import assert from "node:assert/strict";
import { Client } from "pg";
import { readdir, readFile } from "node:fs/promises";
import { randomUUID, randomBytes } from "node:crypto";
import { provisionRuntime, runtimeUrl } from "../scripts/provision-runtime.mjs";
import { assertRuntimePrivileges } from "./runtime-privilege-assertions.mjs";

const adminUrl = process.env.DISPOSABLE_CLUSTER_ADMIN_URL;
const clusterToken = process.env.DISPOSABLE_CLUSTER_TOKEN;

if (!adminUrl || !clusterToken) {
  console.error(
    "DISPOSABLE_CLUSTER_REQUIRED: This integration suite mutates cluster-global roles and must be executed by an authorized disposable cluster launcher.",
  );
  process.exit(1);
}

const admin = new Client({ connectionString: adminUrl });
await admin.connect();

// 1. Verify disposable cluster ownership token
const tokenQuery = await admin.query(
  "SELECT description FROM pg_shdescription WHERE objoid = (SELECT oid FROM pg_database WHERE datname = current_database())",
);
const clusterComment = tokenQuery.rows[0]?.description;
if (clusterComment !== clusterToken) {
  console.error(
    "CLUSTER_OWNERSHIP_UNVERIFIED: PostgreSQL cluster does not match the expected disposable cluster token signature.",
  );
  await admin.end();
  process.exit(1);
}

// 2. Fail closed if cluster contains existing production/staging database
const existingDbs = (
  await admin.query(
    "SELECT datname FROM pg_database WHERE datname IN ('production', 'staging')",
  )
).rows;
if (existingDbs.length > 0) {
  console.error(
    "UNSAFE_CLUSTER_STATE: Cluster contains persistent production/staging databases.",
  );
  await admin.end();
  process.exit(1);
}

const nameA = "nexora_prov_test_a_" + randomUUID().replaceAll("-", "");
const nameB = "nexora_prov_test_b_" + randomUUID().replaceAll("-", "");
const nameTimeout =
  "nexora_prov_test_timeout_" + randomUUID().replaceAll("-", "");
const ownedDbs = [nameA, nameB, nameTimeout];

const root = new URL("../prisma/migrations/", import.meta.url);
const migrationEntries = (await readdir(root))
  .sort()
  .filter((e) => /^\d/.test(e));

async function setupDb(dbName) {
  await admin.query(`CREATE DATABASE "${dbName}"`);
  const url = new URL(adminUrl);
  url.pathname = "/" + dbName;
  const db = new Client({ connectionString: url.toString() });
  await db.connect();
  try {
    await db.query(`
      CREATE TABLE IF NOT EXISTS _prisma_migrations (
        id VARCHAR(36) PRIMARY KEY,
        checksum VARCHAR(64) NOT NULL,
        finished_at TIMESTAMPTZ,
        migration_name VARCHAR(255) NOT NULL,
        logs TEXT,
        rolled_back_at TIMESTAMPTZ,
        started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        applied_steps_count INTEGER NOT NULL DEFAULT 0
      )
    `);
    for (const entry of migrationEntries) {
      const sql = await readFile(
        new URL(entry + "/migration.sql", root),
        "utf8",
      );
      await db.query(sql);
    }
  } finally {
    await db.end();
  }
  return url.toString();
}

try {
  const urlA = await setupDb(nameA);
  const urlB = await setupDb(nameB);
  const urlTimeout = await setupDb(nameTimeout);

  // A. Concurrency test:
  // Both concurrent provisioners use the same runtime secret, matching standard
  // Nexora deployment where all containers/services share /runtime-config/postgres_app_password.
  // Serialization must succeed without tuple concurrently updated error and without
  // assuming Promise.all completion order.
  const sharedRuntimeSecret =
    process.env.DISPOSABLE_CLUSTER_RUNTIME_PASSWORD ||
    randomBytes(32).toString("hex");

  await Promise.all([
    provisionRuntime(urlA, sharedRuntimeSecret),
    provisionRuntime(urlB, sharedRuntimeSecret),
  ]);

  await assertRuntimePrivileges(urlA, sharedRuntimeSecret);
  await assertRuntimePrivileges(urlB, sharedRuntimeSecret);

  // Prove repeat provisioning revokes the prior API DELETE ACL on upgrade too.
  for (const databaseUrl of [urlA, urlB]) {
    const legacy = new Client({ connectionString: databaseUrl });
    await legacy.connect();
    try {
      await legacy.query(
        "GRANT DELETE ON provider_source_records TO nexora_app; GRANT UPDATE(user_id) ON user_filter_preferences TO nexora_app",
      );
    } finally {
      await legacy.end();
    }
    await provisionRuntime(databaseUrl, sharedRuntimeSecret);
  }

  // Sync role mutations are authorized only in this owned, signed disposable cluster.
  const workerSecret = randomBytes(32).toString("hex");
  await Promise.all([
    provisionRuntime(urlA, workerSecret, { role: "nexora_sync" }),
    provisionRuntime(urlB, workerSecret, { role: "nexora_sync" }),
  ]);
  for (const databaseUrl of [urlA, urlB]) {
    const worker = new Client({
      connectionString: runtimeUrl(databaseUrl, workerSecret, "nexora_sync"),
    });
    try {
      await worker.connect();
      const flags = (
        await worker.query(
          "SELECT current_user AS actor,rolsuper,rolcreatedb,rolcreaterole,rolreplication,rolbypassrls FROM pg_roles WHERE rolname=current_user",
        )
      ).rows[0];
      assert.equal(flags.actor, "nexora_sync");
      for (const key of [
        "rolsuper",
        "rolcreatedb",
        "rolcreaterole",
        "rolreplication",
        "rolbypassrls",
      ])
        assert.equal(flags[key], false);
      for (const sql of [
        "SELECT id FROM user_filter_preferences",
        "INSERT INTO user_filter_preferences (name) VALUES ('forbidden')",
        "UPDATE user_filter_preferences SET name='forbidden'",
        "DELETE FROM user_filter_preferences",
      ])
        await assert.rejects(
          worker.query(sql),
          (error) => error.code === "42501",
        );
      await worker.query("SELECT id FROM sync_jobs LIMIT 1");
      // Direct PostgreSQL row-locking SELECT itself requires UPDATE; worker has none.
      await assert.rejects(
        worker.query("SELECT id FROM users FOR SHARE"),
        (e) => e.code === "42501",
      );
      const inspector = new Client({ connectionString: databaseUrl });
      const actor = randomUUID(),
        connectionId = randomUUID(),
        customerId = randomUUID();
      await inspector.connect();
      try {
        await inspector.query(
          "INSERT INTO users(id,username,role,status,updated_at) VALUES($1::uuid,$1::text,'OPERATOR','ACTIVE',now())",
          [actor],
        );
        await inspector.query(
          "INSERT INTO carrier_user_states(user_id,generation) VALUES($1,0)",
          [actor],
        );
        await inspector.query(
          "INSERT INTO carrier_connections(id,user_id,provider,external_account_id,display_name,status) VALUES($1::uuid,$2,'uniship',$1::text,'Synthetic','CONNECTED')",
          [connectionId, actor],
        );
        await inspector.query(
          "INSERT INTO customers(id,owner_user_id,created_by_user_id,name,phone_normalized,updated_at) VALUES($1,$2,$2,'Synthetic','+84900000000',now())",
          [customerId, actor],
        );
        const api = new Client({
          connectionString: runtimeUrl(databaseUrl, sharedRuntimeSecret),
        });
        await api.connect();
        try {
          const source = randomUUID();
          await api.query(
            "INSERT INTO sync_source_identities(id,owner_user_id,provider,external_account_id,sync_type,source_key_scheme,source_key,source_key_hash) VALUES($1::uuid,$2::uuid,'uniship',$1::text,'SHIPMENT','grant-fixture','[\"grant\"]',$3)",
            [source, actor, "a".repeat(64)],
          );
          await api.query(
            "INSERT INTO provider_source_records(source_identity_id,normalized_payload,payload_hash,source_version,processor_version) VALUES($1,'{}',$2,1,1)",
            [source, "b".repeat(64)],
          );
          assert.equal(
            (
              await api.query(
                "SELECT id FROM provider_source_records WHERE source_identity_id=$1",
                [source],
              )
            ).rowCount,
            1,
          );
          await api.query(
            "UPDATE provider_source_records SET normalized_payload='{\"synthetic\":true}' WHERE source_identity_id=$1",
            [source],
          );
          await assert.rejects(
            api.query(
              "DELETE FROM provider_source_records WHERE source_identity_id=$1",
              [source],
            ),
            (e) => e.code === "42501",
          );
          await worker.query(
            "UPDATE provider_source_records SET processing_status='APPLIED',processed_at=clock_timestamp()-interval '2 days' WHERE source_identity_id=$1",
            [source],
          );
          const removed = await worker.query(
            "DELETE FROM provider_source_records p WHERE p.id IN (SELECT id FROM provider_source_records WHERE processing_status IN ('APPLIED','REJECTED_SOURCE') AND processed_at<clock_timestamp()-interval '1 day' ORDER BY id LIMIT 500) AND NOT EXISTS(SELECT 1 FROM sync_job_items i JOIN sync_jobs j ON j.id=i.job_id WHERE i.source_identity_id=p.source_identity_id AND j.status IN ('QUEUED','RUNNING','WAITING'))",
          );
          assert.equal(
            removed.rowCount,
            1,
            "worker retention still has DELETE authority",
          );
          await inspector.query(
            "DELETE FROM sync_source_identities WHERE id=$1",
            [source],
          );
        } finally {
          await api.end();
        }
        const functions = (
          await inspector.query(
            "SELECT p.proname,p.prosecdef,p.proconfig,has_function_privilege('nexora_app',p.oid,'EXECUTE') AS api_execute FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('sync_lock_user','sync_lock_epoch','sync_lock_connection','sync_lock_customer')",
          )
        ).rows;
        assert.equal(functions.length, 4);
        for (const fn of functions) {
          assert.equal(fn.prosecdef, true);
          assert.deepEqual(fn.proconfig, ["search_path=pg_catalog"]);
          assert.equal(fn.api_execute, false);
        }
        await worker.query("BEGIN");
        assert.equal(
          (
            await worker.query("SELECT status FROM public.sync_lock_user($1)", [
              actor,
            ])
          ).rows[0].status,
          "ACTIVE",
        );
        assert.equal(
          (
            await worker.query(
              "SELECT generation FROM public.sync_lock_epoch($1)",
              [actor],
            )
          ).rows[0].generation,
          0,
        );
        assert.equal(
          (
            await worker.query(
              "SELECT id FROM public.sync_lock_connection($1,$2)",
              [connectionId, actor],
            )
          ).rows[0].id,
          connectionId,
        );
        assert.equal(
          (
            await worker.query(
              "SELECT id FROM public.sync_lock_customer($1,$2)",
              [customerId, actor],
            )
          ).rows[0].id,
          customerId,
        );
        assert.equal(
          (
            await worker.query(
              "SELECT id FROM public.sync_lock_customer($1,$2)",
              [customerId, randomUUID()],
            )
          ).rowCount,
          0,
        );
        const disable = inspector.query(
          "UPDATE users SET status='DISABLED' WHERE id=$1",
          [actor],
        );
        let blocked = false;
        try {
          for (let i = 0; i < 100; i++) {
            blocked =
              (
                await admin.query(
                  "SELECT wait_event_type='Lock' AS blocked FROM pg_stat_activity WHERE pid=$1",
                  [inspector.processID],
                )
              ).rows[0]?.blocked === true;
            if (blocked) break;
            await new Promise((resolve) => setTimeout(resolve, 10));
          }
          assert.equal(
            blocked,
            true,
            "ordinary status UPDATE must wait behind worker SHARE locks",
          );
        } finally {
          await worker.query("ROLLBACK");
          await disable;
        }
        assert.equal(
          (
            await worker.query("SELECT status FROM public.sync_lock_user($1)", [
              actor,
            ])
          ).rows[0].status,
          "DISABLED",
        );
      } finally {
        await worker.query("ROLLBACK");
        await inspector.end();
      }
      for (const sql of [
        "SELECT * FROM sessions",
        "SELECT * FROM user_credentials",
        "SELECT * FROM user_mfa",
        "SELECT * FROM carrier_connection_secrets",
        "UPDATE carrier_user_states SET generation=generation+1",
        "UPDATE users SET updated_at=clock_timestamp()",
        "UPDATE carrier_connections SET updated_at=clock_timestamp()",
        "UPDATE customers SET updated_at=clock_timestamp()",
        "UPDATE users SET status=status",
        "UPDATE carrier_connections SET status=status",
        "DELETE FROM customers",
        "CREATE TABLE sync_illegal(id int)",
        "SET ROLE nexora",
      ])
        await assert.rejects(worker.query(sql), (e) => e.code === "42501");
    } finally {
      await worker.end();
    }
  }
  console.log(
    "Sync worker restricted role, authorization locks and secret/domain denial PASS",
  );

  // B. Bounded lock waiting, timeout recovery, and safe lockHolder cleanup:
  const lockHolder = new Client({ connectionString: adminUrl });
  try {
    await lockHolder.connect();
    await lockHolder.query("BEGIN");
    await lockHolder.query("LOCK TABLE pg_authid IN EXCLUSIVE MODE");

    const secretTimeout = randomBytes(32).toString("hex");

    // Attempt provisionRuntime with tight 500ms timeout; must fail bounded with 55P03
    await assert.rejects(
      provisionRuntime(urlTimeout, secretTimeout, {
        lockTimeout: "500ms",
        maxAttempts: 1,
      }),
      (err) => {
        assert.equal(err.message, "DATABASE_RUNTIME_PROVISION_FAILED");
        assert.equal(err.cause?.code, "55P03");
        return true;
      },
    );
  } finally {
    await lockHolder.query("ROLLBACK").catch(() => {});
    await lockHolder.end().catch(() => {});
  }

  // After blocker transaction is rolled back and closed, provisioning succeeds
  const timeoutPass = randomBytes(32).toString("hex");
  await provisionRuntime(urlTimeout, timeoutPass);
  await assertRuntimePrivileges(urlTimeout, timeoutPass);

  // C. Security: Verify error paths on live PostgreSQL never leak credentials
  // 1. Lock timeout error path (55P03):
  const lockHolder2 = new Client({ connectionString: adminUrl });
  const syntheticRuntimeSecret = "e".repeat(64);
  try {
    await lockHolder2.connect();
    await lockHolder2.query("BEGIN");
    await lockHolder2.query("LOCK TABLE pg_authid IN EXCLUSIVE MODE");

    try {
      await provisionRuntime(urlTimeout, syntheticRuntimeSecret, {
        lockTimeout: "500ms",
        maxAttempts: 1,
      });
      assert.fail("should have failed on lock timeout");
    } catch (err) {
      assert.equal(err.message, "DATABASE_RUNTIME_PROVISION_FAILED");
      const errTexts = [
        err.message,
        err.stack || "",
        err.cause?.message || "",
        err.cause?.stack || "",
        String(err),
      ];
      for (const t of errTexts) {
        assert.ok(
          !t.includes(syntheticRuntimeSecret),
          "Must not leak runtime secret",
        );
      }
    }
  } finally {
    await lockHolder2.query("ROLLBACK").catch(() => {});
    await lockHolder2.end().catch(() => {});
  }

  // 2. Permission failure / restricted user error path (42501):
  const restrictedRoleName =
    "nexora_test_restricted_" + randomUUID().replaceAll("-", "");
  const restrictedPassword = randomBytes(32).toString("hex");
  await admin.query(
    `CREATE ROLE "${restrictedRoleName}" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD '${restrictedPassword}'`,
  );
  await admin.query(
    `GRANT CONNECT ON DATABASE "${nameTimeout}" TO "${restrictedRoleName}"`,
  );

  const restrictedUrl = new URL(adminUrl);
  restrictedUrl.pathname = "/" + nameTimeout;
  restrictedUrl.username = restrictedRoleName;
  restrictedUrl.password = restrictedPassword;

  const leakSecret = "d".repeat(64);
  try {
    await provisionRuntime(restrictedUrl.toString(), leakSecret, {
      maxAttempts: 1,
    });
    assert.fail("restricted role should have failed provisioning");
  } catch (err) {
    assert.equal(err.message, "DATABASE_RUNTIME_PROVISION_FAILED");
    const errTexts = [
      err.message,
      err.stack || "",
      err.cause?.message || "",
      err.cause?.stack || "",
      String(err),
    ];
    for (const t of errTexts) {
      assert.ok(
        !t.includes(leakSecret),
        "Must not leak secret on permission denial",
      );
      assert.ok(
        !t.includes(restrictedPassword),
        "Must not leak role password on denial",
      );
    }
  } finally {
    await admin
      .query(`DROP ROLE IF EXISTS "${restrictedRoleName}"`)
      .catch(() => {});
  }

  console.log("PostgreSQL disposable cluster provisioning regression PASS");
} finally {
  for (const dbName of ownedDbs) {
    await admin
      .query(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`)
      .catch(() => {});
  }
  await admin.end().catch(() => {});
}
