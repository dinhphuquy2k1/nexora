// Cluster-global roles are exercised only on a signed disposable cluster.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Client } from "pg";
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { provisionRuntime, runtimeUrl } from "../scripts/provision-runtime.mjs";
const adminUrl = process.env.DISPOSABLE_CLUSTER_ADMIN_URL,
  token = process.env.DISPOSABLE_CLUSTER_TOKEN,
  password = process.env.DISPOSABLE_CLUSTER_RUNTIME_PASSWORD;
if (!adminUrl || !token || !password)
  throw Error("DISPOSABLE_CLUSTER_REQUIRED");
test(
  "Shipment real nexora_sync column authority and append-only history",
  { timeout: 90000 },
  async () => {
    const admin = new Client({ connectionString: adminUrl });
    await admin.connect();
    let db, worker, app;
    const name = "nexora_shipment_" + randomUUID().replaceAll("-", "");
    let owned = false;
    try {
      const stamp = await admin.query(
        "SELECT description FROM pg_shdescription JOIN pg_database ON objoid=pg_database.oid WHERE datname=current_database()",
      );
      assert.equal(stamp.rows[0]?.description, token);
      assert.equal(
        (
          await admin.query(
            "SELECT datname FROM pg_database WHERE datname IN ('production','staging')",
          )
        ).rowCount,
        0,
      );
      await admin.query(`CREATE DATABASE "${name}"`);
      owned = true;
      const u = new URL(adminUrl);
      u.pathname = "/" + name;
      db = new Client({ connectionString: u.toString() });
      await db.connect();
      const root = new URL("../prisma/migrations/", import.meta.url);
      for (const dir of (await readdir(root))
        .filter((x) => /^\d/.test(x))
        .sort())
        await db.query(
          await readFile(new URL(dir + "/migration.sql", root), "utf8"),
        );
      await provisionRuntime(u.toString(), password);
      await provisionRuntime(u.toString(), password, { role: "nexora_sync" });
      await provisionRuntime(u.toString(), password, { role: "nexora_sync" });
      worker = new Client({
        connectionString: runtimeUrl(u.toString(), password, "nexora_sync"),
      });
      app = new Client({
        connectionString: runtimeUrl(u.toString(), password),
      });
      await worker.connect();
      await app.connect();
      assert.equal(
        (await worker.query("SELECT current_user")).rows[0].current_user,
        "nexora_sync",
      );
      const owner = (
        await db.query(
          "INSERT INTO users(id,username,role,updated_at) VALUES(gen_random_uuid(),$1,'OPERATOR',CURRENT_TIMESTAMP) RETURNING id",
          ["shipment-" + randomUUID()],
        )
      ).rows[0].id;
      const rootRow = (
        await worker.query(
          "INSERT INTO shipments(owner_user_id,tracking_code) VALUES($1,$2) RETURNING *",
          [owner, "fixture"],
        )
      ).rows[0];
      assert.equal(rootRow.code, "SHP000001");
      assert.equal(
        (await app.query("SELECT current_user")).rows[0].current_user,
        "nexora_app",
      );
      const customerId = (
        await db.query(
          "INSERT INTO customers(owner_user_id,created_by_user_id,name,phone_normalized) VALUES($1,$1,'Assignment fixture','+84901234567') RETURNING id",
          [owner],
        )
      ).rows[0].id;
      await db.query("GRANT UPDATE(tracking_code) ON shipments TO nexora_app");
      await provisionRuntime(u.toString(), password);
      const writable = (
        await db.query(
          "SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='shipments' AND has_column_privilege('nexora_app','shipments',column_name,'UPDATE') ORDER BY column_name",
        )
      ).rows.map(({ column_name }) => column_name);
      assert.deepEqual(writable, [
        "customer_id",
        "updated_at",
        "updated_by_user_id",
      ]);
      assert.equal(
        (
          await db.query(
            "SELECT has_table_privilege('nexora_app','shipments','UPDATE') AS allowed",
          )
        ).rows[0].allowed,
        false,
      );
      const assigned = (
        await app.query(
          "UPDATE shipments SET customer_id=$1,updated_by_user_id=$2,updated_at=clock_timestamp() WHERE id=$3 RETURNING customer_id,updated_by_user_id,updated_at",
          [customerId, owner, rootRow.id],
        )
      ).rows[0];
      assert.equal(assigned.customer_id, customerId);
      assert.equal(assigned.updated_by_user_id, owner);
      assert.ok(assigned.updated_at >= rootRow.updated_at);
      for (const field of [
        "tracking_code",
        "logistics_stage",
        "provider_status",
        "provider_attributes",
        "weight_kg",
        "total_amount",
        "last_synced_at",
        "sync_hidden_at",
        "missing_streak",
        "owner_user_id",
        "source_identity_id",
        "carrier_connection_id",
        "internal_note",
        "assignee_user_id",
      ])
        await assert.rejects(
          app.query(`UPDATE shipments SET ${field}=${field} WHERE id=$1`, [
            rootRow.id,
          ]),
          { code: "42501" },
        );
      await assert.rejects(
        app.query(
          "INSERT INTO shipments(owner_user_id,tracking_code) VALUES($1,'forbidden')",
          [owner],
        ),
        { code: "42501" },
      );
      await assert.rejects(
        app.query("DELETE FROM shipments WHERE id=$1", [rootRow.id]),
        { code: "42501" },
      );
      const otherOwner = (
        await db.query(
          "INSERT INTO users(id,username,role,updated_at) VALUES(gen_random_uuid(),$1,'OPERATOR',CURRENT_TIMESTAMP) RETURNING id",
          ["shipment-" + randomUUID()],
        )
      ).rows[0].id;
      const allocate = async (client, user, provider) => {
        const source = (
          await db.query(
            "INSERT INTO sync_source_identities(owner_user_id,provider,external_account_id,sync_type,source_key_scheme,source_key,source_key_hash) VALUES($1,$2,'fixture-account','SHIPMENT','fixture-v1',$3,$4) RETURNING id",
            [
              user,
              provider,
              randomUUID(),
              randomUUID().replaceAll("-", "").repeat(2),
            ],
          )
        ).rows[0];
        return (
          await client.query(
            "INSERT INTO shipments(owner_user_id,source_identity_id,provider,tracking_code) VALUES($1,$2,$3,'fixture') RETURNING id,code",
            [user, source.id, provider],
          )
        ).rows[0];
      };
      // One global sequence across owners/providers; identical tracking is allowed.
      assert.equal(
        (await allocate(worker, owner, "fixture-a")).code,
        "SHP000002",
      );
      assert.equal(
        (await allocate(worker, otherOwner, "fixture-b")).code,
        "SHP000003",
      );
      const concurrent = Array.from(
        { length: 8 },
        () =>
          new Client({
            connectionString: runtimeUrl(u.toString(), password, "nexora_sync"),
          }),
      );
      try {
        await Promise.all(concurrent.map((client) => client.connect()));
        const rows = await Promise.all(
          concurrent.map((client, i) =>
            allocate(client, i % 2 ? owner : otherOwner, "fixture-" + i),
          ),
        );
        const codes = rows.map((row) => row.code).sort();
        assert.equal(new Set(codes).size, 8);
        assert.deepEqual(
          codes,
          Array.from(
            { length: 8 },
            (_, i) => "SHP" + String(i + 4).padStart(6, "0"),
          ),
        );
      } finally {
        await Promise.all(concurrent.map((client) => client.end()));
      }
      await assert.rejects(
        db.query(
          "INSERT INTO shipments(owner_user_id,tracking_code,code) VALUES($1,'different',$2)",
          [owner, rootRow.code],
        ),
        (e) => e.code === "23505" && e.constraint === "uq_shipments_code",
      );
      assert.equal(
        (
          await worker.query(
            "SELECT count(*)::int AS n FROM shipments WHERE tracking_code='fixture'",
          )
        ).rows[0].n,
        11,
      );
      // Only this newly created disposable database's sequence is advanced.
      await db.query("SELECT setval('public.shipment_code_seq',999999,false)");
      assert.equal(
        (await allocate(worker, owner, "fixture-a")).code,
        "SHP999999",
      );
      assert.equal(
        (await allocate(worker, otherOwner, "fixture-b")).code,
        "SHP1000000",
      );
      const privileges = (
        await db.query(
          "SELECT has_function_privilege('nexora_sync','public.next_shipment_code()','EXECUTE') AS worker_function,has_sequence_privilege('nexora_sync','public.shipment_code_seq','USAGE') AS worker_sequence,has_function_privilege('nexora_app','public.next_shipment_code()','EXECUTE') AS app_function,has_sequence_privilege('nexora_app','public.shipment_code_seq','USAGE') AS app_sequence,EXISTS(SELECT 1 FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE p.oid='public.next_shipment_code()'::regprocedure AND a.grantee=0 AND a.privilege_type='EXECUTE') AS public_function",
        )
      ).rows[0];
      assert.deepEqual(privileges, {
        worker_function: true,
        worker_sequence: true,
        app_function: false,
        app_sequence: false,
        public_function: false,
      });
      await assert.rejects(
        app.query("SELECT public.next_shipment_code()"),
        (e) => e.code === "42501",
      );
      await worker.query(
        "UPDATE shipments SET total_amount=$1,total_currency=$2 WHERE id=$3",
        ["9999999999999999.99", "CNY", rootRow.id],
      );
      const sourceRoot = (
        await db.query("SELECT id FROM shipments WHERE code='SHP000002'")
      ).rows[0];
      const attributes = {
        schemaVersion: 1,
        provider: "fixture-a",
        values: {
          originWarehouseId: "19",
          freightUnitPrice: { amount: "23500.00", currency: "VND", unit: "kg" },
        },
      };
      await worker.query(
        "UPDATE shipments SET actual_package_count=1,provider_paid_amount='940.00',provider_remaining_amount='0.00',provider_paid_at='2026-11-16T23:59:01.000Z',destination_warehouse='Kho Hà Nội',provider_attributes=$1::jsonb WHERE id=$2",
        [JSON.stringify(attributes), sourceRoot.id],
      );
      const mapped = (
        await app.query(
          "SELECT actual_package_count,provider_paid_amount::text,provider_remaining_amount::text,provider_paid_at,destination_warehouse,provider_attributes FROM shipments WHERE id=$1",
          [sourceRoot.id],
        )
      ).rows[0];
      assert.equal(mapped.actual_package_count, 1);
      assert.equal(mapped.provider_paid_amount, "940.00");
      assert.equal(mapped.provider_remaining_amount, "0.00");
      assert.equal(
        mapped.provider_paid_at.toISOString(),
        "2026-11-16T23:59:01.000Z",
      );
      assert.deepEqual(mapped.provider_attributes, attributes);
      await worker.query(
        "INSERT INTO shipments(owner_user_id,tracking_code,actual_package_count,provider_paid_amount,provider_remaining_amount,provider_paid_at,destination_warehouse,provider_attributes) VALUES($1,'new-mapping-grants',0,0,0,NULL,NULL,NULL)",
        [owner],
      );
      for (const column of [
        "actual_package_count",
        "provider_paid_amount",
        "provider_remaining_amount",
        "provider_paid_at",
        "destination_warehouse",
        "provider_attributes",
      ]) {
        const privilege = (
          await db.query(
            "SELECT has_column_privilege('nexora_sync','shipments',$1,'INSERT') AS i,has_column_privilege('nexora_sync','shipments',$1,'UPDATE') AS u,has_column_privilege('nexora_app','shipments',$1,'UPDATE') AS api",
            [column],
          )
        ).rows[0];
        assert.deepEqual(privilege, { i: true, u: true, api: false });
        await assert.rejects(
          app.query(`UPDATE shipments SET ${column}=NULL WHERE id=$1`, [
            sourceRoot.id,
          ]),
          (e) => e.code === "42501",
        );
      }
      for (const [sql, constraint] of [
        ["actual_package_count=-1", "chk_shipments_actual_package_count"],
        ["provider_paid_amount='NaN'", "chk_shipments_provider_paid"],
        ["provider_remaining_amount=-1", "chk_shipments_provider_remaining"],
        [
          "provider_attributes='{}'::jsonb",
          "chk_shipments_provider_attributes",
        ],
      ])
        await assert.rejects(
          worker.query(`UPDATE shipments SET ${sql} WHERE id=$1`, [
            sourceRoot.id,
          ]),
          (e) => e.code === "23514" && e.constraint === constraint,
        );
      await worker.query(
        "INSERT INTO shipment_charges(shipment_id,line_no,charge_code,amount,currency) VALUES($1,1,'WEIGHT_FREIGHT',940,'VND')",
        [sourceRoot.id],
      );
      for (const column of [
        "id",
        "created_at",
        "carrier_connection_id",
        "provider",
        "customer_id",
        "assignee_user_id",
        "internal_note",
        "updated_by_user_id",
        "owner_user_id",
        "source_identity_id",
        "code",
      ]) {
        const value =
          column === "created_at"
            ? "2026-11-13T00:00:00Z"
            : column === "provider"
              ? "uniship"
              : column === "internal_note" || column === "code"
                ? "forbidden"
                : owner;
        await assert.rejects(
          worker.query(`UPDATE shipments SET ${column}=$1 WHERE id=$2`, [
            value,
            rootRow.id,
          ]),
          (e) => e.code === "42501",
        );
        if (
          ![
            "owner_user_id",
            "source_identity_id",
            "carrier_connection_id",
            "provider",
          ].includes(column)
        )
          await assert.rejects(
            worker.query(
              `INSERT INTO shipments(owner_user_id,tracking_code,${column === "owner_user_id" ? "id" : column}) VALUES($1,'forbidden',$2)`,
              [owner, value],
            ),
            (e) => e.code === "42501",
          );
      }
      await worker.query(
        "INSERT INTO shipment_charges(shipment_id,line_no,charge_code,amount,currency) VALUES($1,1,'OTHER','1.01','CNY')",
        [rootRow.id],
      );
      await worker.query(
        "UPDATE shipment_charges SET amount='2.02' WHERE shipment_id=$1",
        [rootRow.id],
      );
      await assert.rejects(
        worker.query(
          "UPDATE shipment_charges SET line_no=2 WHERE shipment_id=$1",
          [rootRow.id],
        ),
        (e) => e.code === "42501",
      );
      await worker.query(
        "INSERT INTO shipment_services(shipment_id,service_code,enabled) VALUES($1,'INSURANCE',false)",
        [rootRow.id],
      );
      await worker.query(
        "UPDATE shipment_services SET enabled=true WHERE shipment_id=$1",
        [rootRow.id],
      );
      assert.equal(
        (
          await app.query(
            "SELECT enabled FROM shipment_services WHERE shipment_id=$1",
            [rootRow.id],
          )
        ).rows[0].enabled,
        true,
      );
      for (const column of ["id", "shipment_id", "service_code"]) {
        const value =
          column === "service_code"
            ? "'FOAM'"
            : column === "id"
              ? "gen_random_uuid()"
              : "$1";
        await assert.rejects(
          worker.query(
            `UPDATE shipment_services SET ${column}=${value}`,
            column === "shipment_id" ? [rootRow.id] : [],
          ),
          (e) => e.code === "42501",
        );
      }
      for (const sql of [
        "INSERT INTO shipment_services(shipment_id,service_code,enabled) VALUES($1,'COUNTING',false)",
        "UPDATE shipment_services SET enabled=false WHERE shipment_id=$1",
        "DELETE FROM shipment_services WHERE shipment_id=$1",
      ]) {
        await assert.rejects(
          app.query(sql, [rootRow.id]),
          (e) => e.code === "42501",
        );
      }
      await assert.rejects(
        worker.query(
          "INSERT INTO shipment_services(id,shipment_id,service_code,enabled) VALUES(gen_random_uuid(),$1,'COUNTING',true)",
          [rootRow.id],
        ),
        (e) => e.code === "42501",
      );
      await worker.query("DELETE FROM shipment_services WHERE shipment_id=$1", [
        rootRow.id,
      ]);
      await worker.query(
        "INSERT INTO shipment_milestones(shipment_id,milestone_code,occurred_at) VALUES($1,'ORIGIN_RECEIVED',CURRENT_TIMESTAMP)",
        [rootRow.id],
      );
      await worker.query(
        "UPDATE shipment_milestones SET location_name='updated' WHERE shipment_id=$1",
        [rootRow.id],
      );
      await worker.query(
        "INSERT INTO shipment_items(shipment_id,line_no,name,quantity,unit_value,currency) VALUES($1,1,'item',2,1234567890123456.78,'CNY')",
        [rootRow.id],
      );
      await worker.query(
        "UPDATE shipment_items SET unit_value=1.25,currency='USD' WHERE shipment_id=$1",
        [rootRow.id],
      );
      for (const table of ["shipment_items", "shipment_milestones"]) {
        assert.equal(
          (
            await app.query(`SELECT * FROM ${table} WHERE shipment_id=$1`, [
              rootRow.id,
            ])
          ).rowCount,
          1,
        );
        for (const sql of [
          `DELETE FROM ${table}`,
          `UPDATE ${table} SET shipment_id=$1`,
        ])
          await assert.rejects(
            app.query(sql, sql.includes("$1") ? [rootRow.id] : []),
            (e) => e.code === "42501",
          );
        await assert.rejects(
          worker.query(`UPDATE ${table} SET shipment_id=$1`, [rootRow.id]),
          (e) => e.code === "42501",
        );
        await assert.rejects(
          worker.query(`UPDATE ${table} SET id=gen_random_uuid()`),
          (e) => e.code === "42501",
        );
        await assert.rejects(
          worker.query(
            table === "shipment_items"
              ? "UPDATE shipment_items SET line_no=2"
              : "UPDATE shipment_milestones SET milestone_code='DEST_RECEIVED'",
          ),
          (e) => e.code === "42501",
        );
        await assert.rejects(
          app.query(
            table === "shipment_items"
              ? "INSERT INTO shipment_items(shipment_id,line_no,name) VALUES($1,2,'forbidden')"
              : "INSERT INTO shipment_milestones(shipment_id,milestone_code,occurred_at) VALUES($1,'DEST_RECEIVED',CURRENT_TIMESTAMP)",
            [rootRow.id],
          ),
          (e) => e.code === "42501",
        );
        await worker.query(`DELETE FROM ${table} WHERE shipment_id=$1`, [
          rootRow.id,
        ]);
      }
      await worker.query(
        "INSERT INTO shipment_stage_history(shipment_id,source_version,processor_version,to_stage) VALUES($1,1,1,'UNKNOWN')",
        [rootRow.id],
      );
      for (const sql of [
        "UPDATE shipment_stage_history SET source_version=2",
        "DELETE FROM shipment_stage_history",
        "DELETE FROM shipments",
      ])
        await assert.rejects(worker.query(sql), (e) => e.code === "42501");
      assert.equal(
        (await app.query("SELECT * FROM shipments WHERE id=$1", [rootRow.id]))
          .rowCount,
        1,
      );
      for (const table of [
        "shipments",
        "shipment_charges",
        "shipment_stage_history",
      ])
        await assert.rejects(
          app.query(`DELETE FROM ${table}`),
          (e) => e.code === "42501",
        );
      await worker.query("DELETE FROM shipment_charges WHERE shipment_id=$1", [
        rootRow.id,
      ]);
    } finally {
      await worker?.end();
      await app?.end();
      await db?.end();
      if (owned) await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`);
      await admin.end();
    }
  },
);
