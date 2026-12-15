import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { runtimeUrl } from "../scripts/provision-runtime.mjs";
export async function assertRuntimePrivileges(adminUrl, password) {
  const db = new Client({ connectionString: runtimeUrl(adminUrl, password) }),
    admin = new Client({ connectionString: adminUrl });
  await db.connect();
  await admin.connect();
  try {
    const role = (
      await db.query(
        "SELECT current_user,session_user,rolsuper,rolcreatedb,rolcreaterole,rolreplication,rolbypassrls,rolcanlogin,rolinherit FROM pg_roles WHERE rolname=current_user",
      )
    ).rows[0];
    assert.deepEqual(role, {
      current_user: "nexora_app",
      session_user: "nexora_app",
      rolsuper: false,
      rolcreatedb: false,
      rolcreaterole: false,
      rolreplication: false,
      rolbypassrls: false,
      rolcanlogin: true,
      rolinherit: false,
    });
    assert.equal(
      (
        await db.query(
          "SELECT count(*)::int AS count FROM pg_auth_members WHERE member=(SELECT oid FROM pg_roles WHERE rolname=current_user)",
        )
      ).rows[0].count,
      0,
    );
    const customerGrants = (
      await db.query(
        "SELECT has_table_privilege(current_user,'customers','SELECT,INSERT,UPDATE') AS customer,has_table_privilege(current_user,'customers','DELETE') AS del,has_sequence_privilege(current_user,'customer_code_seq','USAGE') AS seq,has_sequence_privilege(current_user,'customer_code_seq','SELECT,UPDATE') AS broad",
      )
    ).rows[0];
    assert.equal(customerGrants.customer, true);
    assert.equal(customerGrants.del, false);
    assert.equal(customerGrants.seq, true);
    assert.equal(customerGrants.broad, false);
    const event = (
      await db.query(
        "INSERT INTO security_audit_events(event_type,outcome,reason,provider,correlation_id) VALUES ('CONNECT','SUCCESS','VERIFIED','uniship',$1::uuid) RETURNING id",
        [randomUUID()],
      )
    ).rows[0];
    assert.ok(event.id);
    for (const [table, column] of [
      ["user_mfa", "last_used_step"],
      ["mfa_challenges", "consumed_at"],
      ["mfa_recovery_codes", "used_at"],
    ]) {
      const grants = (
        await db.query(
          "SELECT has_column_privilege(current_user,$1,$2,'UPDATE') AS allowed,has_table_privilege(current_user,$1,'UPDATE') AS broad",
          [table, column],
        )
      ).rows[0];
      assert.equal(grants.allowed, true);
      assert.equal(grants.broad, false);
    }
    const owner = randomUUID();
    await admin.query(
      "INSERT INTO users(id, username, role, updated_at) VALUES($1::uuid, $1::uuid::text, 'OPERATOR', now())",
      [owner],
    );
    const {
      rows: [preference],
    } = await db.query(
      `
      INSERT INTO user_filter_preferences (user_id, feature_key, name, configuration)
      VALUES ($1, 'retail', 'Synthetic preference', '{}') RETURNING id, revision
    `,
      [owner],
    );
    assert.equal(preference.revision, 1);
    const changed = await db.query(
      `
      UPDATE user_filter_preferences
      SET name = 'Renamed', configuration = '{"q":"example"}', revision = revision + 1, updated_at = now()
      WHERE id = $1
      RETURNING revision
    `,
      [preference.id],
    );
    assert.equal(changed.rows[0].revision, 2);
    const publicAcl = await admin.query(`
      SELECT count(*)::int AS entries
      FROM pg_class c
      CROSS JOIN LATERAL aclexplode(c.relacl) AS a
      WHERE c.oid = 'user_filter_preferences'::regclass AND a.grantee = 0
    `);
    assert.equal(publicAcl.rows[0].entries, 0);
    assert.equal(
      (
        await db.query("DELETE FROM user_filter_preferences WHERE id = $1", [
          preference.id,
        ])
      ).rowCount,
      1,
    );
    const denied = [
      "UPDATE user_filter_preferences SET id=gen_random_uuid()",
      "UPDATE user_filter_preferences SET user_id=gen_random_uuid()",
      "UPDATE user_filter_preferences SET feature_key='retail'",
      "UPDATE user_filter_preferences SET created_at=now()",
      "UPDATE user_filter_preferences SET schema_version=2",
      "INSERT INTO user_filter_preferences (id) VALUES (gen_random_uuid())",
      "TRUNCATE user_filter_preferences",
      "UPDATE user_mfa SET nonce='forbidden'",
      "UPDATE mfa_challenges SET token_hash='forbidden'",
      "UPDATE mfa_recovery_codes SET code_hash='forbidden'",
      "DELETE FROM user_mfa",
      "DELETE FROM mfa_recovery_codes",
      "UPDATE security_audit_events SET reason='UNAVAILABLE'",
      "DELETE FROM security_audit_events",
      "TRUNCATE security_audit_events",
      "ALTER TABLE security_audit_events DISABLE TRIGGER security_audit_append_only",
      "DROP TRIGGER security_audit_append_only ON security_audit_events",
      "DROP TABLE security_audit_events",
      "ALTER FUNCTION reject_security_audit_mutation() SECURITY DEFINER",
      "DROP FUNCTION reject_security_audit_mutation()",
      "SET ROLE nexora",
      "SET session_replication_role=replica",
      "CREATE TABLE public.forbidden(id int)",
      "CREATE TEMP TABLE forbidden_temp(id int)",
      "CREATE SCHEMA forbidden",
      "CREATE DATABASE forbidden_database",
      "CREATE ROLE forbidden_role",
      "SELECT reason FROM security_audit_events",
      "SELECT * FROM _prisma_migrations",
      "DELETE FROM customers",
      "SELECT setval('customer_code_seq',1)",
    ];
    for (const sql of denied)
      await assert.rejects(
        db.query(sql),
        (error) => error.code === "42501",
        sql.split(" ").slice(0, 3).join(" "),
      );
    const trigger = (
      await admin.query(
        "SELECT tgenabled FROM pg_trigger WHERE tgname='security_audit_append_only'",
      )
    ).rows[0];
    assert.equal(trigger.tgenabled, "O");
    await assert.rejects(
      admin.query("UPDATE security_audit_events SET reason='UNAVAILABLE'"),
      (error) => error.code === "42501",
    );
    const altered = (
      await admin.query(
        "SELECT (SELECT count(*) FROM pg_class WHERE relowner=(SELECT oid FROM pg_roles WHERE rolname='nexora_app'))::int + (SELECT count(*) FROM pg_namespace WHERE nspowner=(SELECT oid FROM pg_roles WHERE rolname='nexora_app'))::int + (SELECT count(*) FROM pg_proc WHERE proowner=(SELECT oid FROM pg_roles WHERE rolname='nexora_app'))::int + (SELECT count(*) FROM pg_database WHERE datdba=(SELECT oid FROM pg_roles WHERE rolname='nexora_app'))::int AS count",
      )
    ).rows[0].count;
    assert.equal(altered, 0);
  } finally {
    await db.end();
    await admin.end();
  }
  const wrong = new Client({
    connectionString: runtimeUrl(adminUrl, "0".repeat(64)),
    connectionTimeoutMillis: 3000,
  });
  try {
    await assert.rejects(wrong.connect(), (e) => e.code === "28P01");
  } finally {
    await wrong.end().catch(() => {});
  }
}
