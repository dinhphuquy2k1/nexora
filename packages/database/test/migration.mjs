import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, cp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { createRequire } from "node:module";
import { randomUUID, createHash } from "node:crypto";
import { createDatabase, hashPassword, verifyPassword } from "../dist/index.js";
const require = createRequire(import.meta.url);
const cli = resolve("node_modules/prisma/build/cli.js");
const configModule = require.resolve("prisma/config");
const migration = "20261012010000_unified_identity";
const fixture = resolve("../../scripts/fixtures/local-authentication");
const original = resolve("prisma/migrations", migration, "migration.sql");
const sourceUrl = process.env.DATABASE_URL;
assert.ok(sourceUrl, "DATABASE_URL required");
const admin = createDatabase(sourceUrl);
const owned = [];
const clients = [];
let work;
let step = "BASELINE";
const command = (url, config, args, failure = false) => {
  let failed = false;
  try {
    execFileSync(process.execPath, [cli, ...args, "--config", config], {
      env: { ...process.env, DATABASE_URL: url },
      stdio: "pipe",
      timeout: 120000,
    });
  } catch {
    failed = true;
  }
  assert.equal(failed, failure, "Prisma command outcome");
};
const snapshot = async (db) => ({
  users: await db.$queryRawUnsafe("SELECT * FROM local_users ORDER BY id"),
  sessions: await db.$queryRawUnsafe("SELECT * FROM sessions ORDER BY id"),
  columns: await db.$queryRawUnsafe(
    "SELECT table_name,column_name,data_type,is_nullable,column_default,character_maximum_length FROM information_schema.columns WHERE table_schema='public' AND table_name IN ('local_users','users','user_credentials','sessions') ORDER BY table_name,column_name",
  ),
  constraints: await db.$queryRawUnsafe(
    "SELECT conname,pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE connamespace='public'::regnamespace AND conrelid IN ('local_users'::regclass,'sessions'::regclass) ORDER BY conname",
  ),
});
try {
  const provenance = JSON.parse(
    await readFile(join(fixture, "provenance.json"), "utf8"),
  );
  for (const [file, digest] of Object.entries(provenance.files))
    assert.equal(
      createHash("sha256")
        .update(await readFile(join(fixture, file)))
        .digest("hex"),
      digest,
    );
  work = await mkdtemp(join(tmpdir(), "nexora-prisma-migration-"));
  await cp(join(fixture, "prisma"), join(work, "prisma"), { recursive: true });
  const config = join(work, "prisma.config.ts");
  await writeFile(
    config,
    `import {defineConfig} from ${JSON.stringify(configModule)};export default defineConfig({schema:${JSON.stringify(join(work, "prisma/schema.prisma"))},migrations:{path:${JSON.stringify(join(work, "prisma/migrations"))}},datasource:{url:process.env.DATABASE_URL}});`,
  );
  const name = "nexora_identity_test_" + randomUUID().replaceAll("-", "");
  await admin.$executeRawUnsafe(`CREATE DATABASE "${name}"`);
  owned.push(name);
  const url = new URL(sourceUrl);
  url.pathname = "/" + name;
  const db = createDatabase(url.toString());
  clients.push(db);
  command(url.toString(), config, ["migrate", "deploy"]);
  const password = "MigrationFixturePass123!";
  const hash = await hashPassword(password);
  const ids = [randomUUID(), randomUUID()];
  for (let i = 0; i < ids.length; i++) {
    await db.$executeRawUnsafe(
      "INSERT INTO local_users(id,username,password_hash,is_active,created_at,updated_at) VALUES($1::uuid,$2,$3,$4,$5::timestamptz,$5::timestamptz)",
      ids[i],
      `migration-${i}`,
      hash,
      i === 0,
      "2026-01-02T03:04:05.678Z",
    );
    await db.$executeRawUnsafe(
      "INSERT INTO sessions(id,token_hash,user_id,expires_at) VALUES($1::uuid,$2,$3::uuid,$4::timestamptz)",
      randomUUID(),
      createHash("sha256").update(ids[i]).digest("hex"),
      ids[i],
      "2099-01-01T00:00:00Z",
    );
  }
  const before = await snapshot(db);
  const sql = await readFile(original, "utf8");
  const target = join(work, "prisma/migrations", migration);
  await cp(resolve("prisma/migrations", migration), target, {
    recursive: true,
  });
  step = "FAILURE_INJECTION";
  assert.equal(sql.split("-- FAILURE_INJECTION_POINT").length, 2);
  await writeFile(
    join(target, "migration.sql"),
    sql.replace(
      "-- FAILURE_INJECTION_POINT",
      "DO $$ BEGIN RAISE EXCEPTION 'injected migration rollback test'; END $$;\n-- FAILURE_INJECTION_POINT",
    ),
  );
  command(url.toString(), config, ["migrate", "deploy"], true);
  assert.deepEqual(await snapshot(db), before);
  const failed = await db.$queryRawUnsafe(
    "SELECT finished_at,rolled_back_at FROM _prisma_migrations WHERE migration_name=$1",
    migration,
  );
  assert.equal(failed.length, 1);
  assert.equal(failed[0].finished_at, null);
  assert.equal(failed[0].rolled_back_at, null);
  step = "SUPPORTED_RECOVERY";
  command(url.toString(), config, [
    "migrate",
    "resolve",
    "--rolled-back",
    migration,
  ]);
  await writeFile(join(target, "migration.sql"), sql);
  command(url.toString(), config, ["migrate", "deploy"]);
  const history = await db.$queryRawUnsafe(
    "SELECT checksum,finished_at,rolled_back_at FROM _prisma_migrations WHERE migration_name=$1 ORDER BY started_at",
    migration,
  );
  assert.equal(history.length, 2);
  assert.ok(history[0].rolled_back_at);
  assert.ok(history[1].finished_at);
  assert.equal(
    history[1].checksum,
    createHash("sha256").update(sql).digest("hex"),
  );
  step = "PRESERVATION_AND_CATALOG";
  const users = await db.user.findMany({
    include: { credential: true },
    orderBy: { id: "asc" },
  });
  assert.equal(users.length, 2);
  for (const old of before.users) {
    const user = users.find((u) => u.id === old.id);
    assert.ok(user);
    assert.equal(user.username, old.username);
    assert.equal(user.role, "ADMIN");
    assert.equal(user.status, old.is_active ? "ACTIVE" : "DISABLED");
    assert.deepEqual(user.createdAt, old.created_at);
    assert.deepEqual(user.updatedAt, old.updated_at);
    assert.equal(user.credential.passwordHash, old.password_hash);
    assert.equal(
      await verifyPassword(password, user.credential.passwordHash),
      true,
    );
  }
  assert.deepEqual(
    await db.$queryRawUnsafe("SELECT * FROM sessions ORDER BY id"),
    before.sessions,
  );
  const cols = await db.$queryRawUnsafe(
    "SELECT column_name,is_nullable,column_default FROM information_schema.columns WHERE table_schema='public' AND table_name='users'",
  );
  assert.equal(cols.find((c) => c.column_name === "role").column_default, null);
  assert.equal(cols.find((c) => c.column_name === "role").is_nullable, "NO");
  assert.match(
    cols.find((c) => c.column_name === "status").column_default,
    /ACTIVE/,
  );
  const constraints = await db.$queryRawUnsafe(
    "SELECT conname,pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE connamespace='public'::regnamespace AND conrelid IN ('users'::regclass,'user_credentials'::regclass,'sessions'::regclass)",
  );
  for (const expected of [
    "users_pkey",
    "users_role_check",
    "users_status_check",
    "user_credentials_pkey",
    "user_credentials_user_id_fkey",
    "sessions_user_id_fkey",
  ])
    assert.ok(constraints.some((c) => c.conname === expected));
  const indexes = await db.$queryRawUnsafe(
    "SELECT indexname,indexdef FROM pg_indexes WHERE schemaname='public'",
  );
  for (const expected of [
    "users_username_key",
    "sessions_user_id_idx",
    "sessions_expires_at_idx",
    "sessions_token_hash_key",
  ])
    assert.ok(indexes.some((i) => i.indexname === expected));
  assert.ok(
    !indexes.some(
      (i) =>
        i.indexname === "sessions_user_id_idx" && /UNIQUE/.test(i.indexdef),
    ),
  );
  const absent = await db.$queryRawUnsafe(
    "SELECT to_regclass('public.local_users') IS NULL AND to_regclass('public.local_credentials') IS NULL AS absent",
  );
  assert.equal(absent[0].absent, true);
  await assert.rejects(
    db.user.create({ data: { username: "invalid-role", role: "INVALID" } }),
  );
  await assert.rejects(
    db.user.create({
      data: { username: "invalid-status", role: "ADMIN", status: "INVALID" },
    }),
  );
  await assert.rejects(
    db.$executeRawUnsafe(
      "INSERT INTO users(id,username,updated_at) VALUES($1::uuid,'missing-role',now())",
      randomUUID(),
    ),
  );
  const extra = await db.user.create({
    data: { username: "status-default", role: "OPERATOR" },
  });
  assert.equal(extra.status, "ACTIVE");
  await assert.rejects(
    db.userCredential.create({
      data: { userId: randomUUID(), passwordHash: hash },
    }),
  );
  await assert.rejects(
    db.userCredential.create({ data: { userId: ids[0], passwordHash: hash } }),
  );
  await db.userCredential.create({
    data: { userId: extra.id, passwordHash: hash },
  });
  await db.user.delete({ where: { id: extra.id } });
  assert.equal(
    await db.userCredential.findUnique({ where: { userId: extra.id } }),
    null,
  );
  step = "PHASE_2_EXTERNAL_IDENTITIES_MIGRATION";
  const phase2Migration = "20261012020000_external_identities";
  await cp(
    resolve("prisma/migrations", phase2Migration),
    join(work, "prisma/migrations", phase2Migration),
    { recursive: true },
  );
  command(url.toString(), config, ["migrate", "deploy"]);

  const extConstraints = await db.$queryRawUnsafe(
    "SELECT conname FROM pg_constraint WHERE connamespace='public'::regnamespace AND conrelid='external_identities'::regclass",
  );
  for (const expected of [
    "external_identities_pkey",
    "external_identities_user_id_fkey",
    "external_identities_provider_check",
    "external_identities_provider_subject_check",
  ]) {
    assert.ok(
      extConstraints.some((c) => c.conname === expected),
      `Missing constraint ${expected}`,
    );
  }

  const extIndexes = await db.$queryRawUnsafe(
    "SELECT indexname FROM pg_indexes WHERE schemaname='public' AND tablename='external_identities'",
  );
  for (const expected of [
    "external_identities_provider_provider_subject_key",
    "external_identities_user_id_provider_key",
    "external_identities_user_id_idx",
  ]) {
    assert.ok(
      extIndexes.some((i) => i.indexname === expected),
      `Missing index ${expected}`,
    );
  }

  const operatorUser = await db.user.create({
    data: { username: "op-external-test", role: "OPERATOR", status: "ACTIVE" },
  });
  const extId = randomUUID();
  await db.$executeRawUnsafe(
    "INSERT INTO external_identities(id,user_id,provider,provider_subject,updated_at) VALUES($1::uuid,$2::uuid,'uniship','migration-fixture',now())",
    extId,
    operatorUser.id,
  );
  await assert.rejects(
    db.$executeRawUnsafe(
      "INSERT INTO external_identities(id,user_id,provider,provider_subject,updated_at) VALUES($1::uuid,$2::uuid,'invalid_provider','subject',now())",
      randomUUID(),
      operatorUser.id,
    ),
  );
  await db.storedFile.create({
    data: { id: randomUUID(), sha256: "a".repeat(64), sizeBytes: 123 },
  });
  const configuredOperator = await db.user.create({
    data: {
      username: "cutover-configured-op",
      role: "OPERATOR",
      status: "ACTIVE",
      credential: { create: { passwordHash: hash } },
    },
  });
  const disabledOperator = await db.user.create({
    data: {
      username: "cutover-disabled-op",
      role: "OPERATOR",
      status: "DISABLED",
    },
  });
  for (const [userId, expiresAt] of [
    [operatorUser.id, new Date(Date.now() + 86400000)],
    [operatorUser.id, new Date(0)],
    [configuredOperator.id, new Date(Date.now() + 86400000)],
    [disabledOperator.id, new Date(Date.now() + 86400000)],
  ]) {
    await db.$executeRaw`INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES(${randomUUID()}::uuid,${userId}::uuid,${createHash("sha256").update(randomUUID()).digest("hex")},${expiresAt})`;
  }
  const preserved = {
    users: await db.user.findMany({
      include: { credential: true },
      orderBy: { id: "asc" },
    }),
    sessions: await db.session.findMany({
      select: {
        id: true,
        tokenHash: true,
        userId: true,
        expiresAt: true,
        createdAt: true,
      },
      orderBy: { id: "asc" },
    }),
    files: await db.storedFile.findMany({ orderBy: { id: "asc" } }),
  };
  step = "LOCAL_IDENTITY_FORWARD_MIGRATION";
  const localMigration = "20261015000000_local_identity_onboarding";
  await cp(
    resolve("prisma/migrations", localMigration),
    join(work, "prisma/migrations", localMigration),
    { recursive: true },
  );
  command(url.toString(), config, ["migrate", "deploy"]);
  assert.deepEqual(
    {
      users: await db.user.findMany({
        include: { credential: true },
        orderBy: { id: "asc" },
      }),
      sessions: await db.session.findMany({
        select: {
          id: true,
          tokenHash: true,
          userId: true,
          expiresAt: true,
          createdAt: true,
        },
        orderBy: { id: "asc" },
      }),
      files: await db.storedFile.findMany({ orderBy: { id: "asc" } }),
    },
    preserved,
  );
  const tables = await db.$queryRawUnsafe(
    "SELECT to_regclass('public.external_identities') IS NULL AS removed",
  );
  assert.equal(tables[0].removed, true);
  const future = await db.$queryRawUnsafe(
    "SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='sessions' AND column_name='auth_level'",
  );
  assert.equal(future.length, 0);
  const tokenData = {
    userId: operatorUser.id,
    issuedBy: ids[0],
    tokenHash: "f".repeat(64),
    expiresAt: new Date(Date.now() + 86400000),
  };
  await db.operatorSetupToken.create({ data: tokenData });
  await assert.rejects(db.operatorSetupToken.create({ data: tokenData }));
  await assert.rejects(
    db.operatorSetupToken.create({
      data: { ...tokenData, userId: randomUUID(), tokenHash: "e".repeat(64) },
    }),
  );
  await assert.rejects(
    db.operatorSetupToken.create({
      data: { ...tokenData, issuedBy: randomUUID(), tokenHash: "d".repeat(64) },
    }),
  );
  step = "APPROVED_LEGACY_SESSION_CUTOVER";
  const cutoverMigration = "20261015010000_legacy_provider_session_cutover";
  await cp(
    resolve("prisma/migrations", cutoverMigration),
    join(work, "prisma/migrations", cutoverMigration),
    { recursive: true },
  );
  command(url.toString(), config, ["migrate", "deploy"]);
  assert.deepEqual(
    await db.session.findMany({
      select: {
        id: true,
        tokenHash: true,
        userId: true,
        expiresAt: true,
        createdAt: true,
      },
      orderBy: { id: "asc" },
    }),
    preserved.sessions.filter(
      (session) =>
        ![operatorUser.id, disabledOperator.id].includes(session.userId),
    ),
  );
  assert.deepEqual(
    await db.user.findMany({
      include: { credential: true },
      orderBy: { id: "asc" },
    }),
    preserved.users,
  );
  assert.deepEqual(
    await db.storedFile.findMany({ orderBy: { id: "asc" } }),
    preserved.files,
  );
  await db.userCredential.create({
    data: { userId: operatorUser.id, passwordHash: hash },
  });
  assert.equal(
    await db.session.count({ where: { userId: operatorUser.id } }),
    0,
  );
  await db.user.delete({ where: { id: operatorUser.id } });
  assert.equal(
    await db.operatorSetupToken.count({ where: { userId: operatorUser.id } }),
    0,
  );

  step = "CARRIER_UPGRADE";
  const beforeCarrier = {
    users: await db.user.findMany({
      include: { credential: true },
      orderBy: { id: "asc" },
    }),
    sessions: await db.session.findMany({
      select: {
        id: true,
        tokenHash: true,
        userId: true,
        expiresAt: true,
        createdAt: true,
      },
      orderBy: { id: "asc" },
    }),
    tokens: await db.operatorSetupToken.findMany({ orderBy: { id: "asc" } }),
    files: await db.storedFile.findMany({ orderBy: { id: "asc" } }),
  };
  const carrierMigration = "20261015020000_carrier_connections";
  await cp(
    resolve("prisma/migrations", carrierMigration),
    join(work, "prisma/migrations", carrierMigration),
    { recursive: true },
  );
  command(url.toString(), config, ["migrate", "deploy"]);
  assert.deepEqual(
    {
      users: await db.user.findMany({
        include: { credential: true },
        orderBy: { id: "asc" },
      }),
      sessions: await db.session.findMany({
        select: {
          id: true,
          tokenHash: true,
          userId: true,
          expiresAt: true,
          createdAt: true,
        },
        orderBy: { id: "asc" },
      }),
      tokens: await db.operatorSetupToken.findMany({ orderBy: { id: "asc" } }),
      files: await db.storedFile.findMany({ orderBy: { id: "asc" } }),
    },
    beforeCarrier,
  );
  const carrierIndexes = await db.$queryRawUnsafe(
    "SELECT indexname FROM pg_indexes WHERE tablename IN ('carrier_connections','carrier_connection_secrets')",
  );
  for (const name of [
    "uq_carrier_connections_provider_account",
    "idx_carrier_connections_user_provider",
    "uq_carrier_secrets_connection_type",
  ])
    assert.ok(carrierIndexes.some((i) => i.indexname === name));

  step = "PR3_LIFECYCLE_UPGRADE";
  const carrierId = randomUUID();
  const owner = beforeCarrier.users[0].id;
  await db.$executeRawUnsafe(
    "INSERT INTO carrier_connections(id,user_id,provider,external_account_id,login_identifier,display_name,status) VALUES($1::uuid,$2::uuid,'uniship','12345','fixture','Branch','CONNECTED')",
    carrierId,
    owner,
  );
  await db.$executeRawUnsafe(
    "INSERT INTO carrier_connection_secrets(connection_id,secret_type,ciphertext,nonce,auth_tag,key_version) VALUES($1::uuid,'ACCESS_TOKEN','opaque-encrypted-fixture','nonce','tag',1)",
    carrierId,
  );
  const oldConnections = await db.$queryRawUnsafe(
      "SELECT * FROM carrier_connections ORDER BY id",
    ),
    oldSecrets = await db.$queryRawUnsafe(
      "SELECT * FROM carrier_connection_secrets ORDER BY id",
    );
  const lifecycleMigration = "20261016000000_carrier_lifecycle";
  await cp(
    resolve("prisma/migrations", lifecycleMigration),
    join(work, "prisma/migrations", lifecycleMigration),
    { recursive: true },
  );
  command(url.toString(), config, ["migrate", "deploy"]);
  assert.deepEqual(
    (
      await db.$queryRawUnsafe("SELECT * FROM carrier_connections ORDER BY id")
    ).map(({ lifecycle_version, ...row }) => {
      assert.equal(lifecycle_version, 0);
      return row;
    }),
    oldConnections,
  );
  assert.deepEqual(
    await db.$queryRawUnsafe(
      "SELECT * FROM carrier_connection_secrets ORDER BY id",
    ),
    oldSecrets,
  );
  assert.equal(await db.securityAuditEvent.count(), 0);
  assert.equal(await db.carrierUserState.count(), 0);

  step = "MFA_FORWARD_PRESERVATION";
  const baselineTables = [
    "users",
    "user_credentials",
    "sessions",
    "operator_setup_tokens",
    "stored_files",
    "carrier_connections",
    "carrier_connection_secrets",
    "carrier_user_states",
    "security_audit_events",
  ];
  const baselineRows = {};
  for (const table of baselineTables)
    baselineRows[table] = await db.$queryRawUnsafe(
      `SELECT * FROM ${table} ORDER BY 1`,
    );
  const mfaMigration = "20261016010000_admin_totp_mfa";
  await cp(
    resolve("prisma/migrations", mfaMigration),
    join(work, "prisma/migrations", mfaMigration),
    { recursive: true },
  );
  command(url.toString(), config, ["migrate", "deploy"]);
  for (const table of baselineTables) {
    const rows = await db.$queryRawUnsafe(`SELECT * FROM ${table} ORDER BY 1`);
    assert.deepEqual(
      table === "sessions"
        ? rows.map(({ auth_level, ...row }) => {
            assert.equal(auth_level, "PASSWORD");
            return row;
          })
        : rows,
      baselineRows[table],
    );
  }
  assert.equal(await db.userMfa.count(), 0);
  assert.equal(await db.mfaChallenge.count(), 0);
  assert.equal(await db.mfaRecoveryCode.count(), 0);
  await assert.rejects(
    db.$executeRawUnsafe("UPDATE sessions SET auth_level='UNTRUSTED'"),
  );

  step = "CUSTOMER_UPGRADE";
  const customerBaselineTables = [
    ...baselineTables,
    "user_mfa",
    "mfa_challenges",
    "mfa_recovery_codes",
  ];
  const customerBaseline = {};
  for (const table of customerBaselineTables)
    customerBaseline[table] = await db.$queryRawUnsafe(
      `SELECT * FROM ${table} ORDER BY 1`,
    );
  const customerMigration = "20261020010000_customers";
  await cp(
    resolve("prisma/migrations", customerMigration),
    join(work, "prisma/migrations", customerMigration),
    { recursive: true },
  );
  command(url.toString(), config, ["migrate", "deploy"]);
  for (const table of customerBaselineTables)
    assert.deepEqual(
      await db.$queryRawUnsafe(`SELECT * FROM ${table} ORDER BY 1`),
      customerBaseline[table],
    );
  assert.equal(await db.customer.count(), 0);
  assert.equal(await db.customerAddress.count(), 0);
  const [partial] = await db.$queryRawUnsafe(
    "SELECT indexdef FROM pg_indexes WHERE indexname='uq_customer_addresses_default'",
  );
  assert.match(partial.indexdef, /UNIQUE.*WHERE.*is_default/);

  step = "SYNC_FORWARD_PRESERVATION";
  const syncBaselineTables = [
    ...customerBaselineTables,
    "customers",
    "customer_addresses",
  ];
  const syncBaseline = {};
  for (const table of syncBaselineTables)
    syncBaseline[table] = await db.$queryRawUnsafe(
      `SELECT * FROM ${table} ORDER BY 1`,
    );
  const syncMigration = "20261102000000_sync_v1";
  await cp(
    resolve("prisma/migrations", syncMigration),
    join(work, "prisma/migrations", syncMigration),
    { recursive: true },
  );
  command(url.toString(), config, ["migrate", "deploy"]);
  for (const table of syncBaselineTables)
    assert.deepEqual(
      await db.$queryRawUnsafe(`SELECT * FROM ${table} ORDER BY 1`),
      syncBaseline[table],
    );
  for (const table of [
    "sync_configs",
    "sync_jobs",
    "sync_job_items",
    "sync_source_identities",
    "provider_source_records",
  ])
    assert.equal(
      (await db.$queryRawUnsafe(`SELECT count(*)::int AS n FROM ${table}`))[0]
        .n,
      0,
    );
  const [lane] = await db.$queryRawUnsafe(
    "SELECT i.indisunique,i.indisvalid,i.indisready,(i.indpred IS NOT NULL) AS partial,ARRAY(SELECT a.attname::text FROM unnest(i.indkey) WITH ORDINALITY AS k(attnum,n) JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=k.attnum WHERE k.n<=i.indnkeyatts ORDER BY k.n) AS columns FROM pg_index i WHERE i.indexrelid='uq_sync_jobs_active'::regclass AND i.indrelid='sync_jobs'::regclass",
  );
  assert.deepEqual(lane, {
    indisunique: true,
    indisvalid: true,
    indisready: true,
    partial: true,
    columns: ["carrier_connection_id", "sync_type"],
  });
  // Exact Domain status/default/predicate sets and behavior run in the existing
  // API Sync PostgreSQL suite, without making database depend on application.

  step = "SYNC_READ_LOCK_CAPABILITIES";
  const lockMigration = "20261103000000_sync_read_locks";
  await cp(
    resolve("prisma/migrations", lockMigration),
    join(work, "prisma/migrations", lockMigration),
    { recursive: true },
  );
  command(url.toString(), config, ["migrate", "deploy"]);
  for (const table of syncBaselineTables)
    assert.deepEqual(
      await db.$queryRawUnsafe(`SELECT * FROM ${table} ORDER BY 1`),
      syncBaseline[table],
    );
  assert.equal(
    (
      await db.$queryRawUnsafe(
        "SELECT count(*)::int AS n FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('sync_lock_user','sync_lock_epoch','sync_lock_connection','sync_lock_customer')",
      )
    )[0].n,
    4,
  );

  step = "SYNC_FK_INDEXES";
  const indexMigration = "20261104000000_sync_fk_indexes";
  const fixtureConnection = randomUUID(),
    fixtureJob = randomUUID(),
    fixtureSource = randomUUID();
  await db.$executeRaw`INSERT INTO carrier_connections(id,user_id,provider,external_account_id,display_name,status) VALUES(${fixtureConnection}::uuid,${ids[0]}::uuid,'uniship',${fixtureConnection},'Index preservation fixture','CONNECTED')`;
  await db.$executeRaw`INSERT INTO sync_configs(carrier_connection_id,sync_type,enabled,interval_minutes) VALUES(${fixtureConnection}::uuid,'SHIPMENT',false,60)`;
  await db.$executeRaw`INSERT INTO sync_jobs(id,carrier_connection_id,owner_user_id,provider,external_account_id,sync_type,trigger_source,status,generation,lifecycle_version) VALUES(${fixtureJob}::uuid,${fixtureConnection}::uuid,${ids[0]}::uuid,'uniship',${fixtureConnection},'SHIPMENT','MANUAL','SUCCEEDED',0,1)`;
  await db.$executeRaw`INSERT INTO sync_source_identities(id,owner_user_id,provider,external_account_id,sync_type,source_key_scheme,source_key,source_key_hash) VALUES(${fixtureSource}::uuid,${ids[0]}::uuid,'uniship',${fixtureConnection},'SHIPMENT','index-fixture','["preserved"]',${"a".repeat(64)})`;
  await db.$executeRaw`INSERT INTO provider_source_records(source_identity_id,normalized_payload,payload_hash,source_version,processor_version) VALUES(${fixtureSource}::uuid,'{"synthetic":true}',${"b".repeat(64)},1,1)`;
  await db.$executeRaw`INSERT INTO sync_job_items(job_id,source_identity_id,source_version,processor_version) VALUES(${fixtureJob}::uuid,${fixtureSource}::uuid,1,1)`;
  const indexBaseline = {};
  for (const table of syncBaselineTables)
    indexBaseline[table] = await db.$queryRawUnsafe(
      `SELECT * FROM ${table} ORDER BY 1`,
    );
  const syncRowsBeforeIndexes = {};
  for (const table of [
    "sync_configs",
    "sync_jobs",
    "sync_source_identities",
    "provider_source_records",
    "sync_job_items",
  ])
    syncRowsBeforeIndexes[table] = await db.$queryRawUnsafe(
      `SELECT * FROM ${table} ORDER BY 1`,
    );
  await cp(
    resolve("prisma/migrations", indexMigration),
    join(work, "prisma/migrations", indexMigration),
    { recursive: true },
  );
  command(url.toString(), config, ["migrate", "deploy"]);
  for (const table of syncBaselineTables)
    assert.deepEqual(
      await db.$queryRawUnsafe(`SELECT * FROM ${table} ORDER BY 1`),
      indexBaseline[table],
    );
  for (const table of Object.keys(syncRowsBeforeIndexes))
    assert.deepEqual(
      await db.$queryRawUnsafe(`SELECT * FROM ${table} ORDER BY 1`),
      syncRowsBeforeIndexes[table],
    );
  const indexNames = await db.$queryRawUnsafe(
    "SELECT indexname FROM pg_indexes WHERE indexname IN ('idx_sync_jobs_connection','idx_sync_source_identities_customer','idx_sync_job_items_source','idx_sync_configs_due')",
  );
  assert.equal(indexNames.length, 4);

  step = "SHIPMENT_FORWARD";
  const customerBeforeShipment = await db.customer.findMany({
    orderBy: { id: "asc" },
  });
  const sourcesBeforeShipment = await db.syncSourceIdentity.findMany({
    orderBy: { id: "asc" },
  });
  const shipmentMigration = "20261113000000_shipment_core";
  await cp(
    resolve("prisma/migrations", shipmentMigration),
    join(work, "prisma/migrations", shipmentMigration),
    { recursive: true },
  );
  command(url.toString(), config, ["migrate", "deploy"]);
  assert.deepEqual(
    await db.customer.findMany({ orderBy: { id: "asc" } }),
    customerBeforeShipment,
  );
  assert.deepEqual(
    await db.syncSourceIdentity.findMany({ orderBy: { id: "asc" } }),
    sourcesBeforeShipment,
  );
  for (const table of syncBaselineTables)
    assert.deepEqual(
      await db.$queryRawUnsafe(`SELECT * FROM ${table} ORDER BY 1`),
      indexBaseline[table],
    );
  for (const table of Object.keys(syncRowsBeforeIndexes))
    assert.deepEqual(
      await db.$queryRawUnsafe(`SELECT * FROM ${table} ORDER BY 1`),
      syncRowsBeforeIndexes[table],
    );
  assert.equal(await db.shipment.count(), 0);

  step = "SHIPMENT_CHILDREN_FORWARD";
  const shipmentOwner = await db.user.findFirstOrThrow();
  // Use the actual old schema: the latest generated client supplies new defaults
  // (missing_streak) even when RETURNING selects only id.
  const [legacyShipment] = await db.$queryRaw`
    INSERT INTO shipments(owner_user_id,tracking_code,total_amount,total_currency)
    VALUES(${shipmentOwner.id}::uuid,'before-children',123.45,'CNY') RETURNING id
  `;
  await db.shipmentCharge.create({
    data: {
      shipmentId: legacyShipment.id,
      lineNo: 1,
      chargeCode: "OTHER",
      amount: "2.25",
      currency: "CNY",
    },
  });
  await db.shipmentStageHistory.create({
    data: {
      shipmentId: legacyShipment.id,
      sourceVersion: 1,
      processorVersion: 1,
      toStage: "UNKNOWN",
    },
  });
  const shipmentTables = [
    "shipments",
    "shipment_charges",
    "shipment_stage_history",
  ];
  const beforeChildren = {};
  for (const table of shipmentTables)
    beforeChildren[table] = await db.$queryRawUnsafe(
      `SELECT * FROM ${table} ORDER BY id`,
    );
  assert.equal(
    (
      await db.$queryRawUnsafe(
        "SELECT to_regclass('public.shipment_items')::text AS name",
      )
    )[0].name,
    null,
  );
  const childrenMigration = "20261114000000_shipment_milestones_items";
  await cp(
    resolve("prisma/migrations", childrenMigration),
    join(work, "prisma/migrations", childrenMigration),
    { recursive: true },
  );
  command(url.toString(), config, ["migrate", "deploy"]);
  for (const table of shipmentTables)
    assert.deepEqual(
      await db.$queryRawUnsafe(`SELECT * FROM ${table} ORDER BY id`),
      beforeChildren[table],
    );
  assert.equal(await db.shipmentMilestone.count(), 0);
  assert.equal(await db.shipmentItem.count(), 0);
  await db.shipmentMilestone.create({
    data: {
      shipmentId: legacyShipment.id,
      milestoneCode: "ORIGIN_RECEIVED",
      occurredAt: new Date("2026-11-14T00:00:00Z"),
    },
  });
  await db.shipmentItem.create({
    data: {
      shipmentId: legacyShipment.id,
      lineNo: 1,
      name: "preserved item",
      quantity: 2,
      unitValue: "1234567890123456.78",
      currency: "CNY",
    },
  });
  const childRows = {
    milestones: await db.shipmentMilestone.findMany(),
    items: await db.shipmentItem.findMany(),
  };
  step = "SHIPMENT_SERVICES_FORWARD";
  const servicesTables = [
    ...shipmentTables,
    "shipment_milestones",
    "shipment_items",
  ];
  const beforeServices = {};
  for (const table of servicesTables)
    beforeServices[table] = await db.$queryRawUnsafe(
      `SELECT * FROM ${table} ORDER BY id`,
    );
  const servicesMigration = "20261115000000_shipment_services";
  await cp(
    resolve("prisma/migrations", servicesMigration),
    join(work, "prisma/migrations", servicesMigration),
    { recursive: true },
  );
  command(url.toString(), config, ["migrate", "deploy"]);
  for (const table of servicesTables)
    assert.deepEqual(
      await db.$queryRawUnsafe(`SELECT * FROM ${table} ORDER BY id`),
      beforeServices[table],
    );
  assert.equal(
    await db.shipmentService.count(),
    0,
    "No backfill from existing fee lines",
  );
  step = "SHIPMENT_MAPPING_ATTRIBUTES";
  const mappingMigration = "20261120000000_shipment_mapping_attributes";
  const beforeMapping = await db.$queryRawUnsafe(
    "SELECT * FROM shipments ORDER BY id",
  );
  await cp(
    resolve("prisma/migrations", mappingMigration),
    join(work, "prisma/migrations", mappingMigration),
    { recursive: true },
  );
  command(url.toString(), config, ["migrate", "deploy"]);
  const afterMapping = await db.$queryRawUnsafe(
    "SELECT * FROM shipments ORDER BY id",
  );
  assert.equal(afterMapping.length, beforeMapping.length);
  const newFields = [
    "actual_package_count",
    "provider_paid_amount",
    "provider_remaining_amount",
    "provider_paid_at",
    "destination_warehouse",
    "provider_attributes",
  ];
  for (let i = 0; i < afterMapping.length; i++) {
    for (const field of newFields)
      assert.equal(
        afterMapping[i][field],
        null,
        "nullable mapping field " + field,
      );
    assert.deepEqual(
      Object.fromEntries(
        Object.keys(beforeMapping[i]).map((k) => [k, afterMapping[i][k]]),
      ),
      beforeMapping[i],
      "preserve historical Shipment columns",
    );
  }
  beforeChildren.shipments = afterMapping;
  step = "FULL_SYNC_OBSERVATION";
  const observationMigration = "20261122000000_sync_observation";
  const preservedTables = [
    "sync_jobs",
    "sync_configs",
    "sync_job_items",
    "sync_source_identities",
    "provider_source_records",
    "shipments",
    "stored_files",
    "users",
    "user_credentials",
  ];
  const observationBefore = {};
  for (const table of preservedTables)
    observationBefore[table] = await db.$queryRawUnsafe(
      `SELECT * FROM ${table} ORDER BY 1`,
    );
  await cp(
    resolve("prisma/migrations", observationMigration),
    join(work, "prisma/migrations", observationMigration),
    { recursive: true },
  );
  command(url.toString(), config, ["migrate", "deploy"]);
  for (const table of preservedTables) {
    const after = await db.$queryRawUnsafe(`SELECT * FROM ${table} ORDER BY 1`);
    assert.equal(after.length, observationBefore[table].length);
    for (let i = 0; i < after.length; i++) {
      assert.deepEqual(
        Object.fromEntries(
          Object.keys(observationBefore[table][i]).map((k) => [k, after[i][k]]),
        ),
        observationBefore[table][i],
      );
      if (table === "sync_jobs")
        for (const k of [
          "scan_integrity_status",
          "scan_integrity_reason",
          "scan_observed_count",
          "scan_reported_total",
          "scan_scope_fingerprint",
        ])
          assert.equal(after[i][k], null, "no historical scan backfill");
    }
  }
  assert.equal(
    await db.syncJobSeenPage.count(),
    0,
    "no invented historical observations",
  );
  step = "SHIPMENT_VISIBILITY_PRESERVATION";
  const beforeVisibility = {};
  for (const table of [
    ...preservedTables,
    "shipment_charges",
    "shipment_milestones",
    "shipment_items",
    "shipment_services",
    "shipment_stage_history",
  ])
    beforeVisibility[table] = await db.$queryRawUnsafe(
      `SELECT * FROM ${table} ORDER BY 1`,
    );
  const visibilityMigration = "20261123000000_shipment_visibility";
  await cp(
    resolve("prisma/migrations", visibilityMigration),
    join(work, "prisma/migrations", visibilityMigration),
    { recursive: true },
  );
  command(url.toString(), config, ["migrate", "deploy"]);
  for (const [table, before] of Object.entries(beforeVisibility)) {
    const after = await db.$queryRawUnsafe(`SELECT * FROM ${table} ORDER BY 1`);
    assert.equal(after.length, before.length);
    for (let i = 0; i < after.length; i++) {
      assert.deepEqual(
        Object.fromEntries(Object.keys(before[i]).map((k) => [k, after[i][k]])),
        before[i],
      );
      if (table === "shipments") {
        assert.equal(after[i].sync_hidden_at, null);
        assert.equal(after[i].missing_streak, 0);
      }
      if (table === "sync_jobs")
        for (const key of [
          "reconciliation_version",
          "reconciliation_status",
          "reconciliation_reason",
          "reconciliation_newly_hidden_count",
          "reconciliation_restored_count",
          "reconciliation_still_missing_count",
        ])
          assert.equal(after[i][key], null);
    }
    if (table in beforeChildren) beforeChildren[table] = after;
  }
  step = "CONTROLLED_UNISHIP_RUNTIME_FORWARD";
  const beforeRuntime = {};
  for (const table of Object.keys(beforeVisibility))
    beforeRuntime[table] = await db.$queryRawUnsafe(
      `SELECT * FROM ${table} ORDER BY 1`,
    );
  const runtimeMigration = "20261124000000_uniship_controlled_runtime";
  await cp(
    resolve("prisma/migrations", runtimeMigration),
    join(work, "prisma/migrations", runtimeMigration),
    { recursive: true },
  );
  command(url.toString(), config, ["migrate", "deploy"]);
  for (const [table, before] of Object.entries(beforeRuntime))
    assert.deepEqual(
      await db.$queryRawUnsafe(`SELECT * FROM ${table} ORDER BY 1`),
      before,
    );
  assert.equal(await db.carrierWorkerRecovery.count(), 0);
  assert.equal(await db.unishipHttpBudget.count(), 0);
  const functions = await db.$queryRawUnsafe(
    "SELECT proname,prosecdef,proconfig,has_function_privilege('public',p.oid,'EXECUTE') AS exposed FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND (p.proname LIKE 'sync_carrier_%' OR p.proname LIKE 'carrier_http_%' OR p.proname LIKE '_sync_carrier_%' OR p.proname LIKE '_uniship_http_%')",
  );
  assert.equal(functions.length, 12);
  for (const f of functions) {
    assert.equal(f.prosecdef, true);
    assert.deepEqual(f.proconfig, ["search_path=pg_catalog"]);
    assert.equal(f.exposed, false);
  }
  step = "CREDENTIAL_PURPOSE_UPGRADE";
  // The fixture has already proved 19→20 preservation. Now prove 20→21 separately.
  const purposesMigration = "20261127000000_carrier_credential_purposes";
  await cp(
    resolve("prisma/migrations", purposesMigration),
    join(work, "prisma/migrations", purposesMigration),
    { recursive: true },
  );
  command(url.toString(), config, ["migrate", "deploy"]);
  for (const [table, before] of Object.entries(beforeRuntime))
    assert.deepEqual(
      await db.$queryRawUnsafe(`SELECT * FROM ${table} ORDER BY 1`),
      before,
    );
  const purposeFunctions = await db.$queryRawUnsafe(
    "SELECT proname,prosecdef,proconfig,has_function_privilege('public',p.oid,'EXECUTE') AS exposed FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND (p.proname LIKE 'sync_carrier_%' OR p.proname LIKE 'carrier_http_%' OR p.proname LIKE '_sync_carrier_%' OR p.proname LIKE '_uniship_http_%')",
  );
  assert.equal(purposeFunctions.length, 16);
  assert.equal(
    purposeFunctions.some((f) => f.proname === "sync_carrier_load"),
    false,
  );
  for (const name of [
    "sync_carrier_load_token",
    "sync_carrier_authorize_recovery",
    "sync_carrier_load_recovery_password",
    "_sync_carrier_recovery_context",
    "_sync_carrier_token_context",
  ])
    assert.ok(purposeFunctions.some((f) => f.proname === name));
  for (const f of purposeFunctions) {
    assert.equal(f.prosecdef, true);
    assert.deepEqual(f.proconfig, ["search_path=pg_catalog"]);
    assert.equal(f.exposed, false);
  }
  step = "SAVED_FILTER_PREFERENCE_UPGRADE";
  const preferenceMigration = "20261215000000_saved_filter_preferences";
  const snapshotTables = await db.$queryRaw`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
    ORDER BY tablename
  `;
  const snapshotBeforePreferences = async () =>
    Promise.all(
      snapshotTables.map(async ({ tablename }) => {
        assert.match(tablename, /^[a-z_]+$/);
        return db.$queryRawUnsafe(
          `SELECT to_jsonb(t) AS row FROM public."${tablename}" t ORDER BY to_jsonb(t)::text`,
        );
      }),
    );
  const beforePreferences = await snapshotBeforePreferences();
  await cp(
    resolve("prisma/migrations", preferenceMigration),
    join(work, "prisma/migrations", preferenceMigration),
    { recursive: true },
  );
  command(url.toString(), config, ["migrate", "deploy"]);
  assert.deepEqual(await snapshotBeforePreferences(), beforePreferences);
  assert.equal(await db.userFilterPreference.count(), 0);
  const [filterIndex] = await db.$queryRaw`
    SELECT indexdef FROM pg_indexes
    WHERE indexname = 'idx_filter_preferences_owner_feature_updated'
  `;
  assert.match(
    filterIndex.indexdef,
    /\(user_id, feature_key, updated_at DESC, id DESC\)/,
  );
  const filterOwner = await db.user.create({
    data: { username: "preference-migration-fixture", role: "OPERATOR" },
  });
  const input = {
    userId: filterOwner.id,
    featureKey: "retail",
    name: "Today",
    configuration: {
      filters: [
        { field: "originReceivedAt", operator: "preset", value: "today" },
      ],
    },
  };
  const filter = await db.userFilterPreference.create({ data: input });
  assert.equal(filter.revision, 1);
  assert.equal(filter.schemaVersion, 1);
  assert.notEqual(
    (await db.userFilterPreference.create({ data: input })).id,
    filter.id,
  );
  for (const changed of [
    { userId: randomUUID() },
    { featureKey: "wholesale" },
    { name: " " },
    { name: "\t" },
    { name: "\n" },
    { name: "\u00a0" },
    { name: "leading space\u3000" },
    { name: "a".repeat(101) },
    { schemaVersion: 0 },
    { revision: 0 },
    { configuration: [] },
  ])
    await assert.rejects(
      db.userFilterPreference.create({ data: { ...input, ...changed } }),
    );
  await assert.rejects(
    db.$executeRaw`UPDATE user_filter_preferences SET updated_at = 'infinity' WHERE id = ${filter.id}::uuid`,
  );
  await db.user.delete({ where: { id: filterOwner.id } });
  assert.equal(await db.userFilterPreference.count(), 0);

  step = "REPEAT_AND_DRIFT";
  const sessionsBeforeRepeat = await db.session.findMany({
    orderBy: { id: "asc" },
  });
  const beforeRepeat = await db.user.findMany({
    include: { credential: true },
    orderBy: { id: "asc" },
  });
  command(url.toString(), config, ["migrate", "deploy"]);
  assert.deepEqual(
    await db.user.findMany({
      include: { credential: true },
      orderBy: { id: "asc" },
    }),
    beforeRepeat,
  );
  assert.deepEqual(
    await db.session.findMany({ orderBy: { id: "asc" } }),
    sessionsBeforeRepeat,
  );
  assert.deepEqual(await db.shipmentMilestone.findMany(), childRows.milestones);
  assert.deepEqual(await db.shipmentItem.findMany(), childRows.items);
  for (const table of shipmentTables)
    assert.deepEqual(
      await db.$queryRawUnsafe(`SELECT * FROM ${table} ORDER BY id`),
      beforeChildren[table],
    );
  command(url.toString(), config, [
    "migrate",
    "diff",
    "--from-config-datasource",
    "--to-schema",
    resolve("prisma/schema.prisma"),
    "--exit-code",
  ]);
  console.log(
    "Real Prisma legacy preservation, forward local identity migration, approved legacy session cutover, setup constraints, repeat and drift PASS",
  );
} catch (error) {
  const code = ["P2022", "P2010"].includes(error?.code) ? error.code : "OTHER";
  console.error(
    `MIGRATION_FAILURE_CLASS code=${code} missingVisibilityColumn=${String(error?.message).includes("missing_streak")}`,
  );
  console.error(`IDENTITY_MIGRATION_TEST_FAILED step=${step}`);
  process.exitCode = 1;
} finally {
  for (const client of clients) await client.$disconnect();
  for (const name of owned)
    await admin.$executeRawUnsafe(`DROP DATABASE "${name}"`);
  await admin.$disconnect();
  if (work) await rm(work, { recursive: true, force: true });
}
