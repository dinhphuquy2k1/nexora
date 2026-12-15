# Database

Only `packages/database` owns Prisma/schema/migrations. Only API infrastructure imports it. Persistent application tables include `stored_files` (real source-file catalog), `users` (identity, explicit role/status), `user_credentials` (optional one-to-one Nexora Scrypt credential), `operator_setup_tokens` (hashed single-use onboarding secrets), `carrier_connections` and `carrier_connection_secrets` (metadata and encrypted secrets), `carrier_user_states` (disablement epoch), `security_audit_events` (durable metadata-only audit), `customers`/`customer_addresses` (owner-scoped customer profiles and recipient addresses), and `sessions` (SHA-256 session token hashes with cascade deletion and expiry timestamps). Shipment core schema is implemented (ADR-011/NEXORA-050); there are no fake smoke tables or business seeds.
`20261006000000_storage_catalog`, `20261012000000_local_authentication`, `20261012010000_unified_identity` and `20261012020000_external_identities` plus `20261015000000_local_identity_onboarding` and `20261015010000_legacy_provider_session_cutover` plus `20261015020000_carrier_connections` plus `20261016000000_carrier_lifecycle`, `20261016010000_admin_totp_mfa` and `20261020010000_customers` define migrations deployed by `prisma migrate deploy`, gated on PostgreSQL healthy. Repeated deployment preserves existing rows except the explicitly approved experimental-session cutover described below. No reset, db push, migrate dev or demo seed runs at startup.
Integration tests register/read/delete only their own UUID and do not truncate shared data. Persistence smoke runs on disposable projects; see task evidence.

Prisma 7.10.0 uses the PostgreSQL driver adapter; createDatabase stays within the database package. prisma.config.ts reads the server DATABASE_URL for migration, while client generation requires no connection or fabricated database credential.

Database migrations deploy forward-only via `prisma migrate deploy`, preserving existing data across upgrades. Persistent PostgreSQL named volumes retain all data across container restarts and `docker compose down` / `up` cycles. Custom Backup/Restore tooling has been removed per scope reduction ADR-006.

## Unified identity foundation

IMPLEMENTED, verification tracked in NEXORA-011: User maps users; UserCredential maps user_credentials with user_id UUID primary key, foreign key ON DELETE/UPDATE CASCADE and password_hash VARCHAR(255). Users may have zero or one credential; unconfigured OPERATOR users need no fake password. Role VARCHAR(16) has NOT NULL, no default and raw SQL users_role_check allowing ADMIN/OPERATOR. Status VARCHAR(16) has NOT NULL, ACTIVE default and users_status_check allowing ACTIVE/DISABLED. Prisma does not express these CHECK constraints; committed SQL owns them. No database/Prisma/TypeScript enums.

The forward-only transaction renames local_users and its primary-key/username index, maps supported trusted legacy accounts to ADMIN, preserves is_active as ACTIVE/DISABLED, copies exact hashes/IDs to credentials and checks snapshots before dropping old columns. Existing sessions and their FK/indexes/token algorithm remain unchanged. Normal upgrade preserves sessions. See [decision](../decisions/unified-identity.md) and [migration/test evidence](../tasks/completed/NEXORA-011-unified-identity-migration.md).

## Removed legacy provider bindings

`external_identities` existed in historical PR #10. It is removed by the new PR 2 migration; the historical migration remains unchanged. There is no automatic user cleanup. Retained credentialless operators can receive setup links, and the optional development cleanup excludes configured users and administrators.

## Multi-Carrier & MFA Database Schemas (Target Architecture — ADR-007)

Under [ADR-007](../decisions/multi-carrier-architecture.md), the database schema introduces multi-carrier connections, encrypted credentials, operator onboarding tokens, and MFA primitives:

### 1. `operator_setup_tokens` (PR 2)

Supports secure, one-time remote onboarding for OPERATOR users:

```sql
CREATE TABLE operator_setup_tokens (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash   VARCHAR(64) NOT NULL UNIQUE,
    issued_by    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at   TIMESTAMPTZ NOT NULL,
    consumed_at  TIMESTAMPTZ,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_operator_setup_tokens_user ON operator_setup_tokens(user_id);
```

- **High-Entropy Token Hash**: Random token is generated via CSPRNG (≥128 bits entropy). Only its SHA-256 hash is persisted in the database; raw tokens are never saved or logged.
- **Short TTL & Single-Use**: Default TTL is 24 hours. Token consumption follows the strict unified lock order (**user row lock → token update**):
  1. Input validation, rate limiting, and SHA-256 token hash computation.
  2. Scrypt password hashing executes strictly **outside** the database transaction to prevent holding DB locks during CPU/memory-intensive work.
  3. Non-locking lookup: `SELECT user_id FROM operator_setup_tokens WHERE token_hash = $1 AND consumed_at IS NULL AND expires_at > now();` locates candidate `user_id`. If not found, aborts with 400.
  4. Open short database transaction:
     - Lock target user first: `SELECT id, role, status FROM users WHERE id = $user_id FOR UPDATE;`
     - Verify `role = 'OPERATOR'` and `status = 'ACTIVE'` (aborts/rollbacks if violated).
     - Conditional atomic token consumption:
       ```sql
       UPDATE operator_setup_tokens
       SET consumed_at = now()
       WHERE token_hash = $1
         AND user_id = $2
         AND consumed_at IS NULL
         AND expires_at > now()
       RETURNING id;
       ```
       If zero rows returned (token was consumed, invalidated, or expired concurrently), abort and rollback with `400 INVALID_OR_EXPIRED_SETUP_TOKEN`.
     - Verify no existing credential: `SELECT user_id FROM user_credentials WHERE user_id = $user_id;`. If exists, abort with `400 OPERATOR_ALREADY_CONFIGURED`.
     - Insert Scrypt hash into `user_credentials`.
     - Commit transaction.
- **Unified Lock Ordering Invariant**: Every operation modifying setup tokens (`consume`, `reissue`, `disable`) MUST lock the target user row (`users FOR UPDATE`) before modifying `operator_setup_tokens`. Consistent lock ordering prevents PostgreSQL cross-transaction deadlocks.
- **Reissue Invalidation**: Reissuing an onboarding link via `POST /api/admin/operators/:id/setup-link` locks `users` FOR UPDATE, validates `ACTIVE` OPERATOR without credentials, and atomically invalidates all prior unconsumed tokens for that `user_id` (`UPDATE operator_setup_tokens SET consumed_at = now() WHERE user_id = $1 AND consumed_at IS NULL;`). Only OPERATOR accounts in `ACTIVE` status without existing credentials in `user_credentials` may have links reissued.
- **Credential Non-Overwrite Constraint**: `POST /api/auth/setup-password` atomically validates under user lock that the user is `ACTIVE` and has NO existing record in `user_credentials`. If credentials already exist, consumption fails (`400 OPERATOR_ALREADY_CONFIGURED`). Setup tokens cannot be used as password resets and cannot overwrite established passwords.
- **Revocation on User Disablement**: Disabling an OPERATOR account atomically marks all unconsumed `operator_setup_tokens` for that user as consumed/invalidated. Account reactivation does NOT resurrect old tokens; a fresh token must be explicitly generated via reissue.
- **Credential Isolation**: ADMIN cannot view or choose the operator's password. Password hash is inserted directly into `user_credentials` when the operator consumes the setup link.

### 2. `carrier_connections` (PR 3)

Tracks carrier connection metadata owned by an individual Nexora user:

```sql
CREATE TABLE carrier_connections (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider            VARCHAR(32) NOT NULL,
    external_account_id VARCHAR(128) NOT NULL,
    login_identifier    VARCHAR(128),
    display_name        VARCHAR(100) NOT NULL,
    status              VARCHAR(32) NOT NULL,
    last_verified_at    TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_carrier_connections_provider CHECK (provider IN ('uniship')),
    CONSTRAINT chk_carrier_connections_status CHECK (status IN ('CONNECTED', 'REAUTH_REQUIRED', 'ERROR')),
    CONSTRAINT uq_carrier_connections_provider_account UNIQUE (provider, external_account_id)
);
CREATE INDEX idx_carrier_connections_user_provider ON carrier_connections(user_id, provider);
```

- **Global Uniqueness**: `UNIQUE (provider, external_account_id)` strictly prohibits binding the same physical carrier account to multiple Nexora users. Attempted duplicate linkage returns a generic error (`400 CANNOT_CONNECT_CARRIER_ACCOUNT`) without leaking cross-user linkages.
- **Ownership**: `user_id` is foreign-keyed to `users.id` with `ON DELETE CASCADE`.
- **Domain Vocabulary & SQL CHECK**: `provider` is persisted domain vocabulary protected by raw SQL CHECK constraint `chk_carrier_connections_provider`. Adding future providers is executed via forward-only migrations modifying this constraint. Prisma enums, PostgreSQL ENUM types, and TypeScript enums are strictly forbidden.
- **Provider column length**: every `provider` column (`carrier_connections`, `security_audit_events`, `sync_jobs`, `sync_source_identities`, `sync_provider_budget`) is `VARCHAR(32)`. The single TypeScript source is `CARRIER_PROVIDER_MAX_LENGTH` in `apps/api/src/carrier/domain/carrier.ts`; the Sync integration suite verifies every provider column against it. Changing the length requires a forward-only migration for all of these columns and a matching constant change.
- **Conditional Login Identifier**: `login_identifier` (e.g. username/email) is conditional per adapter and nullable at the schema level to support providers that authenticate via OAuth, bearer tokens, or API keys without login usernames.

### 3. `carrier_connection_secrets` (PR 3)

Separates encrypted credentials (tokens, passwords) from metadata:

```sql
CREATE TABLE carrier_connection_secrets (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    connection_id       UUID NOT NULL REFERENCES carrier_connections(id) ON DELETE CASCADE,
    secret_type         VARCHAR(32) NOT NULL,
    ciphertext          TEXT NOT NULL,
    nonce               VARCHAR(64) NOT NULL,
    auth_tag            VARCHAR(64) NOT NULL,
    key_version         INTEGER NOT NULL,
    expires_at          TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_carrier_secrets_type CHECK (secret_type IN ('ACCESS_TOKEN', 'REFRESH_TOKEN', 'PASSWORD')),
    CONSTRAINT uq_carrier_secrets_connection_type UNIQUE (connection_id, secret_type)
);
```

- **Encryption**: AES-256-GCM. AAD binds `connection_id:user_id:provider:secret_type`.
- **Default Password Persistence**: Carrier passwords are encrypted and stored by default upon connection. Disconnection cascades deletion of all secret rows.

### 4. Session Assurance & MFA Tables (implemented PR6, verification tracked in NEXORA-022)

- **`sessions.auth_level` (introduced in PR6)**: The physical database column `sessions.auth_level` is introduced exclusively in Logical PR 6 (`ALTER TABLE sessions ADD COLUMN auth_level VARCHAR(16) NOT NULL DEFAULT 'PASSWORD'`, with `CONSTRAINT chk_sessions_auth_level CHECK (auth_level IN ('PASSWORD', 'MFA'))`).
  - **PR 2 → Prior to PR 6**: The database table `sessions` does NOT possess an `auth_level` column. Schema migrations in PR 2..5 do not read, write, or require this column. In this interim milestone, administrative authorization on loopback/local relies strictly on opaque session lookup, validity, and the linked user's `role === 'ADMIN'`. "PASSWORD" in PR 2..5 is strictly a logical assurance classification, NOT a database field.
  - **PR 6 Onward**: Session migration assigns `PASSWORD` to all existing sessions during the documented stop-writers cutover. Administrative endpoints then enforce `role === 'ADMIN'` AND `auth_level === 'MFA'`. Password-only administrative sessions are rejected or revoked.
  - **PR 7**: Public HTTPS profile verifies at application boot that MFA enforcement is active; zero admin endpoints bypass MFA.
- **`user_mfa`**: Stores TOTP configuration for ADMIN users:
  ```sql
  CREATE TABLE user_mfa (
      user_id                 UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      totp_secret_ciphertext  TEXT NOT NULL,
      nonce                   VARCHAR(64) NOT NULL,
      auth_tag                VARCHAR(64) NOT NULL,
      key_version             INTEGER NOT NULL,
      enabled_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
      last_used_step          BIGINT NOT NULL
  );
  ```
  `last_used_step` is initialized during CLI enrollment to the exact TOTP time-step of the confirmation code, preventing initial replay.
- **`mfa_challenges`**: Ephemeral pending MFA challenges:
  ```sql
  CREATE TABLE mfa_challenges (
      id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash   VARCHAR(64) NOT NULL UNIQUE,
      expires_at   TIMESTAMPTZ NOT NULL,
      consumed_at  TIMESTAMPTZ,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  ```
- **`mfa_recovery_codes`**: Single-use backup codes:
  ```sql
  CREATE TABLE mfa_recovery_codes (
      id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      code_hash   VARCHAR(64) NOT NULL,
      used_at     TIMESTAMPTZ,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX idx_mfa_recovery_codes_user ON mfa_recovery_codes(user_id);
  ```

### 5. Concurrency & Transactional Invariants

- **Last Active Admin Invariant & Advisory Lock Protocol**: Row-level locking alone (`SELECT ... ORDER BY id ASC FOR UPDATE`) is vulnerable to deadlocks if another transaction previously locked a target user row. Therefore, any operation reducing active administrators (account disablement, role demotion, self-disablement) must adhere to a strict cluster-wide protocol:
  1. Acquire a dedicated transaction-level PostgreSQL advisory lock:
     ```sql
     SELECT pg_advisory_xact_lock(hashtext('nexora_active_admin_invariant'));
     ```
  2. Inside the same transaction, count active administrators:
     ```sql
     SELECT count(*) FROM users WHERE role = 'ADMIN' AND status = 'ACTIVE';
     ```
  3. If count is `<= 1` and the target user is an active admin, abort with `400 CANNOT_DISABLE_LAST_ADMIN` (or `CANNOT_DEMOTE_LAST_ADMIN`).
  4. Lock the target user row (`SELECT id, role, status FROM users WHERE id = $1 FOR UPDATE;`) and execute the status/role mutation.
  - The transaction-level advisory lock acquired before user-row locks serializes administrative operations that reduce active administrators adhering to this protocol, preventing lock-ordering deadlocks and race conditions specifically between those administrative mutations while strictly guaranteeing that the active administrator count never falls to zero.
  - _Strict Rule_: Transactions holding advisory locks or row locks are never held across HTTP requests or slow I/O.
- **CLI TOTP Enrollment Protocol (No Locks During Interactive Input)**:
  1. CLI prompts for password via hidden terminal prompt; Scrypt hash verification executes outside the transaction.
  2. Candidate TOTP secret and recovery codes generated; confirmation code prompted and verified against secret outside the transaction.
  3. After confirmation code verification, open a short database transaction:
     - `SELECT id, role, status FROM users WHERE id = $1 FOR UPDATE;`
     - Verify `status = 'ACTIVE'`, `role = 'ADMIN'`, and that `user_credentials.password_hash` exactly equals the verified hash.
     - Insert `user_mfa` (with `last_used_step` set to the confirmed code step), insert recovery code hashes, and atomically delete all sessions and MFA challenges for that user.
     - Commit transaction.
  4. Print recovery codes to the terminal once only after successful transaction commit.
  - _Strict Rule_: Never hold a database transaction or row lock while awaiting CLI user interaction.
- **Password-Hash Recheck in Session/Challenge Issuance**: Scrypt password verification runs outside the database transaction. Subsequently, inside a short transaction:
  ```sql
  SELECT id, role, status FROM users WHERE id = $1 FOR UPDATE;
  ```
  The transaction verifies `status = 'ACTIVE'`, expected role, and re-checks that `user_credentials.password_hash` exactly equals the verified hash before inserting into `sessions` or `mfa_challenges`.
- **Atomic Challenge & Session Revocation**: Any password update, role change, MFA reset, or account disablement atomically revokes all sessions and all pending challenges:
  ```sql
  DELETE FROM sessions WHERE user_id = $1;
  DELETE FROM mfa_challenges WHERE user_id = $1;
  ```
- **Stage-Aware Progressive User Disablement Transaction**: User disablement responsibilities expand incrementally across milestones. Each PR only queries tables physically existing in its schema stage; using `catch` blocks or raw SQL `IF EXISTS` to mask unmigrated tables is strictly prohibited.
  - **Logical PR 2**:
    1. Acquire advisory lock if disabling an ADMIN (`SELECT pg_advisory_xact_lock(...)`).
    2. Lock target user row: `SELECT id, role, status FROM users WHERE id = $1 FOR UPDATE;`
    3. Update `users.status = 'DISABLED'`.
    4. Revoke active sessions: `DELETE FROM sessions WHERE user_id = $1;`
    5. Invalidate unconsumed setup tokens: `UPDATE operator_setup_tokens SET consumed_at = now() WHERE user_id = $1 AND consumed_at IS NULL;`
    6. Commit transaction. (Zero queries or deletions against carrier secrets or MFA challenge tables).
  - **Logical PR 3 (Carrier Extension)**:
    Extends the PR 2 transaction to clean up carrier connection credentials: 7. Delete all carrier connection secrets: `DELETE FROM carrier_connection_secrets WHERE connection_id IN (SELECT id FROM carrier_connections WHERE user_id = $1);` 8. Update carrier connections status: `UPDATE carrier_connections SET status = 'REAUTH_REQUIRED' WHERE user_id = $1;`
  - **Logical PR 6 (MFA Extension)**:
    Extends the PR 3 transaction to revoke MFA challenges: 9. Delete all pending MFA challenges: `DELETE FROM mfa_challenges WHERE user_id = $1;`
  - _Note_: Reactivation of a user does NOT restore invalidated setup tokens or deleted carrier secrets. A new setup link must be explicitly issued via `POST /api/admin/operators/:id/setup-link`.
- **Pre-Commit Write Validation**: Before persisting renewed tokens or secrets, transactions lock the user row to ensure the account remains `ACTIVE`. In-flight responses arriving after disablement are safely discarded.

## Local identity onboarding migration

`20261015000000_local_identity_onboarding` creates `operator_setup_tokens` and drops legacy `external_identities` in a forward-only transaction. Historical migrations remain unchanged. That migration preserves user/credential/session/catalog rows; the subsequent approved cutover selectively revokes experimental sessions. Tokens have UUID IDs, unique SHA-256 `token_hash`, target/issuer foreign keys with cascades, expiration, consumed and creation timestamps, and a target index. That historical migration adds no Carrier/MFA table or sessions.auth_level; Carrier tables arrive in the separate PR3 migration. Real Prisma migration tests cover legacy upgrades, preservation, constraints, repeated deploy and schema drift.

Existing credentialless test OPERATOR users may remain and receive a new setup link. Optional development cleanup is documented in [Setup](../operations/setup.md); it never runs on startup.

## Approved legacy provider session cutover — 2026-10-15

Owner decision `LEGACY_PROVIDER_SESSION_CUTOVER` is resolved: new migration `20261015010000_legacy_provider_session_cutover` deletes every session whose user is OPERATOR and has no local credential at upgrade, regardless of ACTIVE/DISABLED status or expiration. It preserves ADMIN sessions and configured OPERATOR sessions, users, credentials and stored files. The old schema has no authentication-source marker, so provider-origin sessions for already-configured operators cannot be distinguished; retaining those is part of the explicitly approved minimum policy.

This amends the earlier blanket session-preservation guarantee and the no-cutover language only for revocation of experimental session rows. It performs no account conversion/backfill or user deletion. Historical migrations are unchanged. API/Web and provisioning writers must be stopped during migration. SessionGuard remains generic; deletion permanently invalidates old hashes, including after password setup. New local authentication issues a fresh independent token. No session-source column, MFA or carrier schema is introduced.

## Implemented Carrier foundation — NEXORA-017

Migration `20261015020000_carrier_connections` adds CarrierConnection and CarrierConnectionSecret only; six previous migrations are immutable. UUID defaults use gen_random_uuid(), timestamps have millisecond precision. The three named CHECK constraints, two named unique indexes and owner/provider index implement the PR3 schema above. User and connection foreign keys cascade on deletion/update. Nullable login_identifier supports future providers; only uniship is accepted now. That migration adds no fake seed, creation endpoint, MFA table or auth_level; PR4 adds lifecycle APIs and the forward migration below.

The PR3 extension to UserManagementAdapter.setStatus deletes every secret whose connection belongs to the disabled user and sets every surviving connection to REAUTH_REQUIRED in the SAME transaction as status/session/setup-token changes. Reactivate restores none. All Carrier metadata mutations and the internal encrypted secret writer lock/recheck the ACTIVE user first; connection operations follow that lock. Existing advisory-before-sorted-users protocol is unchanged. Crypto occurs before transactions and no network I/O occurs inside them. A failure at any step rolls back all effects. The internal writer never decrypts passwords.

## PR4 lifecycle and approved audit storage — NEXORA-018

Forward-only migration20261016000000_carrier_lifecycle adds nonnegative INTEGER carrier_connections.lifecycle_version(default 0), Carrier-owned carrier_user_states(user_id UUID primary/FK users CASCADE, generation nonnegative INTEGER default 0), and security_audit_events. It does not alter historical migrations or User scalar columns, preserving genuine staged legacy upgrade tests. Existing connection/secret data remains unchanged apart from default version 0. Epoch rows are lazy; a disable upsert increments them even without a connection. Reactivation does not reset generation.

The owner explicitly approved CARRIER_SECURITY_AUDIT_SINK on 2026-10-16. Audit columns are server UUID id/time, event_type, outcome, reason, nullable UUID user_id/connection_id, provider and UUID correlation_id. There are no payload, token, ciphertext or credential columns. Event types PASSWORD_DECRYPT/CONNECT/RECONNECT/RECOVERY, outcomes ALLOWED/SUCCESS/FAILURE and reasons RECOVERY_REQUESTED/VERIFIED/INVALID_CREDENTIALS/DUPLICATE_ACCOUNT/IDENTITY_MISMATCH/UNAVAILABLE have SQL CHECK allowlists; provider uses the canonical carrier allowlist. UUID references deliberately have no FK/cascade so audit survives deletes. Index(connection_id,created_at) supports review. A statement-level BEFORE UPDATE/DELETE/TRUNCATE trigger raises 42501, including ordinary SQL issued by the owner/admin role. Privileged DBA/superuser DDL can alter/drop triggers and remains outside this append-only guarantee. No update/delete API, retention command or audit bypass is provided.

Password-decrypt audit uses a separately committed INSERT before crypto/provider HTTP; failed append blocks both. Successful connection/token/password and success audit commit in one transaction. Failure events commit separately from rolled-back work. User lock precedes epoch and connection; conditional epoch/version writes discard stale responses and statuses after disable/reactivate, delete or newer manual reconnect. Encryption and all provider calls are outside locks. The existing admin advisory-before-sorted-users protocol remains in force.

## Runtime privileges — NEXORA-019 (2026-10-16)

Schema ownership and migrations remain with bootstrap/admin nexora. A trusted post-migration job provisions LOGIN nexora_app with NOINHERIT, NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOREPLICATION and NOBYPASSRLS, no role membership or object ownership. Role provisioning is serialized cluster-wide via `LOCK TABLE pg_authid IN EXCLUSIVE MODE` with bounded transaction lock and statement timeouts (`SET LOCAL lock_timeout='10s'`, `statement_timeout='30s'`), safely preventing catalog update conflicts (`tuple concurrently updated`) across parallel disposable test databases while allowing client authentication reads to proceed without delay. Unsafe pre-existing role/membership/ownership conflicts stop provisioning without deleting data. This is operational role provisioning, not a schema migration; the eight historical migrations remain unchanged.

### Cluster-global role isolation vs database-local isolation

PostgreSQL roles (`pg_roles`, `pg_authid`) and role passwords are cluster-global resources shared across all databases in a cluster. Creating disposable databases on a shared PostgreSQL cluster does not isolate `ALTER ROLE` password mutations or catalog locks. Consequently, regression tests that perform role mutations or catalog locks (including `provision-cluster.mjs` and native `customer-sql.mjs`) are strictly forbidden from running against shared development, staging, or production clusters. Both suites must run against an owned disposable PostgreSQL cluster (`postgres:17.11-bookworm`) lifecycle-managed by an authorized test launcher (`scripts/provision-cluster-smoke.mjs`) using the `nexora-dev:0.1.0` tooling container on an ephemeral Docker bridge network with dual container identity and database comment signature verification. Direct execution without launcher context fails closed (`DISPOSABLE_CLUSTER_REQUIRED`). Pure unit tests in `packages/database` test classification, validation, and secret hygiene in-memory without database access.

Explicit grants: CONNECT and public USAGE; users SELECT/INSERT/UPDATE; user_credentials SELECT/INSERT; sessions SELECT/INSERT/DELETE; operator_setup_tokens SELECT/INSERT/UPDATE; carrier_connections and carrier_connection_secrets SELECT/INSERT/UPDATE/DELETE; carrier_user_states SELECT/INSERT/UPDATE; stored_files SELECT/INSERT. Customer grants additionally include SELECT/INSERT/UPDATE on customers, SELECT/INSERT/UPDATE/DELETE on customer_addresses, USAGE on customer_code_seq and EXECUTE on its invoker next_customer_code(). No migration-history, other sequence or default future-table grants. Provisioning clears table and column ACLs before applying this allowlist and revokes PUBLIC schema CREATE and database CREATE/TEMP.

Audit grants are INSERT and SELECT(id) only, the latter required by Prisma RETURNING id. The adapter explicitly selects id, never all audit columns. Runtime has no UPDATE/DELETE/TRUNCATE/TRIGGER, trigger/function/table ownership, DDL or SET ROLE path. The existing append-only trigger remains defense in depth. Independent restricted credentials and filesystem custody now enforce the runtime boundary; this is not WORM or cryptographic immutability. Authorized admin/DBA/superuser or Docker-host access can still change DDL/data and is outside the guarantee.

## MFA forward migration — NEXORA-022

New ninth migration20261016010000_admin_totp_mfa preserves every baseline row and all eight historical migrations. sessions.auth_level is VARCHAR16 NOT NULL DEFAULT PASSWORD with chk_sessions_auth_level allowing PASSWORD/MFA only; there are no enums. Existing ADMIN session rows remain for preservation but lose administrative capability at the new global assurance boundary, then CLI enrollment revokes every session/challenge for that account.

UserMfa/user_mfa is keyed by user UUID cascading on delete/update, with totp_secret_ciphertext, nonce, auth_tag, positive key_version, nonnegative BIGINT last_used_step and enabled_at. MfaChallenge/mfa_challenges has UUID primary key, cascading user FK, unique SHA256 token_hash, expires_at/consumed_at/created_at and user/expiry indexes. MfaRecoveryCode/mfa_recovery_codes references the owning user_mfa row with cascade, unique(user_id,code_hash), used_at/created_at; ten independent128bit codes are stored hash-only. No plaintext or master key is persisted.

Explicit runtime grants add SELECT/INSERT on user_mfa and mfa_recovery_codes, SELECT/INSERT/DELETE on mfa_challenges. UPDATE is limited to user_mfa.last_used_step, mfa_challenges.consumed_at and mfa_recovery_codes.used_at; ciphertext/token/code hashes are not updateable by runtime SQL. Existing restricted role flags and audit INSERT+SELECT(id)-only grants remain. No default future-table grant, DDL, admin secret or ownership reaches API. New migration preservation tests stage authentic eight-migration DBs, snapshot all baseline tables, apply ninth, compare exact rows except auth_level default, repeat deploy and check drift. Historical-stage tests explicitly select/query only columns existing at that stage rather than using the new-schema session adapter against an unmigrated database.

## Customer schema and runtime grants — NEXORA-027

Migration20261020010000_customers adds exactly customers/customer_addresses and supporting customer_code_seq plus the invoker next_customer_code() SQL function. Historical migrations are unchanged. Customer id/address id use database UUID defaults; created/updated timestamps are TIMESTAMPTZ(3), NOT NULL with current-time defaults, Prisma maintains updatedAt. Customer owner/creator are NOT NULL users FKs with ON DELETE RESTRICT; phone_normalized VARCHAR16, name VARCHAR200, email VARCHAR254 nullable, note TEXT nullable, status VARCHAR16 ACTIVE default with ACTIVE/INACTIVE CHECK. Unique code VARCHAR32 and UNIQUE(owner_user_id,phone_normalized) enforce final uniqueness. Owner/time/id and owner/status/time/id indexes support stable scoped list queries. No Customer hard-delete privilege/API.

Code default calls next_customer_code(): a materialized single nextval from the global BIGINT NO CYCLE sequence is padded to max(6,current digit length), prefixed KH. No MAX+1, truncation, sequence reset or per-owner counters; gaps are accepted. Prisma uses dbgenerated(next_customer_code()). The invoker function is schema-qualified for sequence access, requires exact runtime EXECUTE plus sequence USAGE, and has no SECURITY DEFINER authority; PUBLIC execute is revoked. The role cannot setval or read arbitrary sequence state.

Addresses have customer FK ON DELETE CASCADE, nullable VARCHAR100 label, VARCHAR200 recipient_name, independent VARCHAR16 recipient_phone, VARCHAR2 country_code default VN, TEXT address_text, is_default false default and timestamps. SQL owns `uq_customer_addresses_default UNIQUE(customer_id) WHERE is_default=true`; Prisma's model documents the partial index. Customer/createdAt/id index supports deterministic address ordering. No enums, demo seed or additional business table is introduced.

Provisioning adds only customers SELECT/INSERT/UPDATE, customer_addresses SELECT/INSERT/UPDATE/DELETE, USAGE on public.customer_code_seq and EXECUTE on public.next_customer_code(). No customer DELETE, broad sequence/default grant, DDL/elevation, migration-history access or broader audit/Carrier secret authority is added. Existing runtime custody/privileges remain. Actual PostgreSQL grants and Prisma generation/migrate/drift are separate verification gates; see [task027](../tasks/completed/NEXORA-027-customer-management-backend.md).

PR23 address-rule revision requires no physical migration or additional grants. The current partial unique index provides at-most-one default, not at-least-one address/default. Mandatory create and parent-locked deletion/default transactions enforce the minimum for valid API records. Historical zero/no-default profiles are not silently repaired on read. Owner-scoped Add Address and Set Default retain their approved behavior; no existing migration, data, sequence or default is automatically rewritten. A broken or missing physical index is not made valid by ordinary API operations.

## Sync V1 schema — NEXORA-034

Forward-only migration20261102000000_sync_v1 adds five main tables: sync_configs,
sync_jobs, sync_job_items, sync_source_identities and provider_source_records.
The sixth sync_provider_budget is technical two-slot acquisition coordination,
not another business mapping/review table. Scalar VARCHAR/CHECK vocabulary, UUID
FKs, a partial unique active lane and reference-only versioned items protect queue
consistency. Source key hash uniqueness is always checked against bounded complete
canonical keys; no per-job/page payload snapshots. Pending items coalesce to the
current fetched version before APPLYING. Source identity keeps resolved metadata
and mapping independently from payload retention. Shipment links its canonical source identity from shipments.source_identity_id; no Shipment-specific FK is added to Sync. Nullable Customer FK is owner-checked.

Disable cancels active jobs/disables schedules in the existing transaction. Hard
connection delete stays hard delete: configs cascade, jobs detach through nullable
connection FK after cancellation; identities remain owner/account scoped, with no
domain cascade or cross-owner transfer. No automatic domain rollback exists.

nexora_app gains explicit Sync-table permissions. A separately provisioned
nexora_sync role has Sync-table permissions and SELECT on authorization metadata,
but no UPDATE column/table privileges on users, epochs, connections or Customers.
PostgreSQL requires UPDATE privilege even for direct FOR SHARE. Four fixed
SECURITY DEFINER read-lock functions therefore acquire FOR SHARE facts in the
existing order; schema-qualified tables, pinned pg_catalog search_path, no dynamic
SQL/writes, PUBLIC/API execution revoked and exact worker-only EXECUTE signatures.
They return only status, generation, scoped connection metadata or owned Customer
ID. The worker repository explicitly selects this trusted lock context; API keeps
its existing exclusive parent-lock path and runtime grants. Sync jobs/sources/items
retain exclusive write locks. The forward-only20261103000000_sync_read_locks
migration adds functions only, no tables/roles/model changes. It has no session/
credential/audit/DDL/admin or Customer-creation grants.
Future domain writers require actual approved invariants and deliberate grants.
Existing role provisioning lock/timeout/redaction and all historical migrations
remain. The optional role argument is allowlisted, never caller SQL.

Review corrections keep identity UPSERT physically unchanged when both hash and
trusted ordering are unchanged. A forward nonnull order may update metadata without
source-version growth; null/stale ordering cannot erase/replace newer evidence.
New source/processor versions clear next_retry_at; refetching the same version
retains retry metadata. APPLYING selection and available_at share the exact ready
predicate, so future deadlines do not hot-loop. Scheduler excludes active lanes
before its existing100-row limit while atomic admission remains authoritative.

The additive20261104000000_sync_fk_indexes migration adds jobs(connection),
items(source identity), source identities(customer) WHERE nonnull and
configs(next_run_at) WHERE enabled. The two ordinary indexes are Prisma-declared;
the partial indexes are SQL-owned like the existing active-lane predicate. No
unique/FK/delete behavior, business columns or data are changed. Runtime migration
count is13. Fresh/staged/repeated deploy, catalog and drift checks preserve both
legacy and populated Sync rows.

nexora_app retains staging SELECT/INSERT/UPDATE but no DELETE, including after
repeat provisioning revokes older ACLs. nexora_sync retains retention DELETE.
API Sync metadata queries acquire shared authorization locks with existing API
privileges; mutations retain exclusive locks. Worker authorization functions and
metadata write denial remain unchanged. Expired job exhaustion finalizes under
normal lifecycle→job ordering with a fresh expired-version CAS, not an inverse
job→lifecycle transaction.

### Sync status contract consistency

TypeScript as-const Job codes remain in the existing shared contract and active
lane/processing policy in Sync Domain. Ordinary runtime SQL binds those constants;
the static admit ON CONFLICT predicate is retained for partial-index inference.
Prisma String defaults and explicit SQL CHECK/index literals remain independently
versioned schema declarations, not generated runtime TypeScript or ENUMs.

The existing API-owned migrated Sync PostgreSQL suite compares actual Domain
constants with schema status default, generated-client/native default INSERT,
pg_constraint status membership and pg_index unique keys/exact active predicate.
It verifies valid/invalid statuses, every active pair, different types, terminal
history, named prepared inference, repository return-existing and scoped disable/
remove lease invalidation. Rollback DDL mutations prove default/CHECK/index drift
fails the contract. The database migration suite additionally checks unique/index
structure and legacy preservation/repeat/drift. Database never imports API policy.

All existing migrations remain immutable. A future status/lifecycle change must
coordinate constants, any required forward migration and Prisma schema, existing
data assessment and these genuine contract tests. Current status sets match;
this correction requires no schema change or migration.

### Phase A Domain mapping ownership — NEXORA-042

Current `sync_source_identities.customer_id` is a nullable, nonunique FK.
`Customer.syncSources` is a collection; the partial
`idx_sync_source_identities_customer` is nonunique. Therefore multiple source
identities may reference one Customer; neither the source-scoped binding nor the
current schema establishes Customer 1:1 cardinality.

No schema, migration, CHECK, FK, role or grant changes. Customer's infrastructure
binding now owns the existing customer_id/link_origin projection, owner lock and
LINKED_EXISTING mapping update; the generic engine owns only source/version/outcome
and job provenance. Other Domain bindings may prove APPLIED without Customer linkage
when they supply an actual scoped transactional persistence operation. Processor
gets narrow staged capabilities only; commit validation, close and the existing
final lease fence keep Domain and Sync writes atomic. Synthetic test-owned tables
prove this seam in disposable PostgreSQL, not production Domain conformance or new
worker permissions. See [extension guide](sync-extensions.md).

## Naming conventions for new tables

These conventions apply prospectively; no current schema is renamed by this design.

- Prisma model: singular PascalCase; physical table: plural snake_case through `@@map`.
- Prisma fields: camelCase; multiword fields use `@map` to snake_case columns.
- Persisted status: scalar VARCHAR plus SQL CHECK; no Prisma/PostgreSQL/TypeScript enum.
- `created_at` and `updated_at`: Timestamptz(3).
- Constraint/index prefixes: `chk_`, `uq_`, `idx_`.
- `stored_files` and `sync_*` are historical exceptions; do not rename them for symmetry.

[Shipment core schema](../domains/shipments.md#core-schema)
records the tables, source linkage, write authority and indexes under
[ADR-011](../decisions/shipment-domain-data-ownership.md), implemented by forward migration 20261113000000_shipment_core.
Current Customer linkage/grants stay implemented. The latest owner decision in
[ADR-011](../decisions/shipment-domain-data-ownership.md#customer-source-cardinality--resolved)
resolves CUSTOMER_SOURCE_CARDINALITY by preserving many-source-to-one Customer
mapping in sync_source_identities.customer_id/link_origin. Customer Domain owns
validation/decisions; Sync retains this durable physical representation as a
bounded compatibility exception. The engine still has Customer-specific fields;
other domains must not automatically copy them. The former Customer 1:1 target is
superseded and must not be implemented. No customer_source_links or other mapping
table is introduced, and no mapping/provenance is deleted.

Customer source-link storage relocation is DEFERRED with no selected destination;
it is not required before Shipment Core. A justified future task must assess
actual requirements/data/constraints and record its own design, preserve all
many-source links/owners/origins/provenance and engine hash/checkpoint/version/job
state, and supply a lossless migration, rollback strategy and genuine PostgreSQL
tests (including two sources to one Customer, retention/restart and isolation).
Unused-field cleanup is independently assessed, not bundled as a prerequisite.
Shipment keeps its own unique nullable source_identity_id and Nexora-owned
customer_id; provider Sync must not overwrite that internal association.
The NEXORA-049 design did not change runtime state; NEXORA-050 adds only Shipment core tables and scoped grants.

## Shipment core persistence — NEXORA-050

Shipment, ShipmentCharge and ShipmentStageHistory use mapped snake_case tables,
Timestamptz(3), scalar VARCHAR plus exact CHECKs, DB UUIDs and SHP sequence codes (SHP000001, minimum six digits without truncation).
shipment_code_seq/next_shipment_code() remain global per instance; gaps are allowed
and allocation never resets per owner/provider/calendar.
Source FK is unique nullable RESTRICT; connection SET NULL, Customer RESTRICT;
tracking is nonunique. Charges use unique shipment/line_no, history uses unique
shipment/source_version/processor_version; history versions are NOT NULL.
Owner/stage/created/id, owner/created/id, owner/tracking, nonnull Customer and
history observed/id indexes are migration-owned; unverified claim index is deferred.
Money/rate/weight use exact NUMERIC. Domain rejects excess scale before typmod
rounding; physical checks reject NaN, negative weight/counts and invalid currency.
Current fees reconcile by position, without bulk reinsertion or computed totals.

NEXORA-050 granted the API SELECT on the three new tables. NEXORA-076 adds the narrowly scoped Shipment root grant described below. Worker root INSERT allows trusted
identity on creation plus provider fields; root UPDATE permits provider fields only.
No worker INSERT/UPDATE of customer_id, assignee_user_id, internal_note or
updated_by_user_id; no UPDATE of root identity/owner/source/code; no root DELETE.
Charge keys/IDs cannot be updated, payload columns can; charges can be inserted and
deleted. History permits SELECT/INSERT only. Worker alone receives Shipment sequence
USAGE/function EXECUTE. Repeat provisioning clears and reapplies column ACLs.
Existing Customer/Carrier/Identity/Sync grants and mapping storage remain unchanged.

## Shipment milestone/item persistence — NEXORA-051

Forward migration 20261114000000_shipment_milestones_items adds shipment_milestones
and shipment_items; existing migrations and shipments columns remain unchanged.
Both use UUID primary keys and cascading parent foreign keys. Milestones are unique
by shipment_id/milestone_code, with four canonical codes, reported occurred_at and
nullable location_name/provider_label. Items are unique by shipment_id/line_no, with
positive SMALLINT line numbers, nonblank names and nullable nonnegative INTEGER quantity.
Nullable unit_value NUMERIC(18,2) and currency CHAR(3) are a finite, nonnegative,
uppercase-currency pair, with four named CHECK constraints. Only PK/UNIQUE indexes
are added. Worker INSERT includes parent/key/payload; UPDATE excludes identity,
parent and key. API receives SELECT only. Reconciliation retains IDs and skips
unchanged payload updates. Reads retain users FOR UPDATE and exclude the worker's
sync_lock_user FOR SHARE; all page/count/child queries share that transaction.

## Shipment service persistence — NEXORA-055

Forward migration 20261115000000_shipment_services adds only shipment_services
and mapped ShipmentService/Shipment.services. See [Shipment service facts](../domains/shipments.md#independent-service-facts--nexora-055)
for canonical columns and unknown semantics. Database-generated UUID PK,
NOT NULL parent/code/enabled, fk_shipment_services_shipment (CASCADE delete,
NO ACTION update), uq_shipment_services_code(parent,code), validated exact
chk_shipment_services_code and no redundant index/default enabled/backfill.
Existing Shipment/Charge/Milestone/Item data and historical migrations are untouched.
API receives SELECT only. Worker receives SELECT/DELETE, column INSERT on
shipment_id/service_code/enabled and UPDATE(enabled), never id/code/parent mutation.
The migration harness verifies historical upgrade, preserved rows, zero initial
service facts, repeat deployment and drift; the real schema oracle mutates CHECK
constraints to ensure exact validated vocabulary enforcement.

## Carrier creation schedule transaction — NEXORA-056

Existing sync_configs storage/unique(connection,type)/cascade and runtime grants
already support onboarding defaults. New Uniship connection, sealed secrets, one
enabled SHIPMENT config(interval_minutes60, next_run_at=DB connection.created_at+
60minutes) and CONNECT SUCCESS audit share one existing PostgreSQL transaction.
History/watermark remain NULL and no job is inserted. Both timestamp columns retain
TIMESTAMPTZ(3) precision; infrastructure uses the returned DB createdAt metadata,
verified against SQL interval arithmetic. No schema migration, backfill or privilege
change. Insert failure and later success-audit failure roll back all four records;
reconnect preserves schedule state, and hard delete retains FK cascade behavior.
Stored enabled is not an executable-capability or external authorization grant.

## NEXORA-060 Shipment hybrid storage

Forward migration 20261120000000_shipment_mapping_attributes adds only nullable
actual_package_count INTEGER, provider_paid_amount/provider_remaining_amount
NUMERIC(18,2), provider_paid_at TIMESTAMPTZ(3), destination_warehouse VARCHAR(256)
and provider_attributes JSONB. Existing rows remain NULL; no historical backfill.
Counts and provider payment amounts must be finite/nonnegative; currency basis is
source-confirmed VND, not inferred from unrelated charges. WEIGHT_FREIGHT joins the
closed charge CHECK vocabulary. Existing migrations are unchanged.

JSONB top-level object/version/provider/key/2048-byte checks supplement the stricter
Domain closed nested schema and compact1024-byte cap. SQL column privileges cannot
validate nested key semantics. Provisioning adds only these six provider-owned
INSERT/UPDATE columns to the Sync worker; API remains read-only, Nexora-owned columns
and all scope/fencing controls remain unchanged. No GIN or speculative filter index.

## FULL scan observation — NEXORA-061

Forward migration20261122000000_sync_observation adds `sync_job_seen_pages` and
five nullable internal `sync_jobs` scalars: scan_integrity_status/reason,
scan_observed_count, scan_reported_total and scan_scope_fingerprint. Existing jobs
remain NULL; no historical seen set is invented. There is no Shipment schema change.

Seen-page PK is(job_id,page_no), job FK CASCADE delete/NO ACTION update. It contains
only internal source UUIDs, reported total and DB-created TIMESTAMPTZ(3). CHECKs
require page>=1, total>=0, a nonnull one-dimensional/one-based UUID array without
NULL elements, cardinality<=500 (empty allowed). Actual Uniship remains100/page.
The PK is the sole index; no GIN. Array elements have no FK: the fenced repository
resolves full scoped identity keys and the validator rechecks every UUID's scope.
No raw upstream IDs, response or payload is stored in this table.

Summary vocabulary uses backend Sync constants plus validated VARCHAR/CHECKs:
VALIDATED/INCOMPLETE/UNTRUSTED, fixed reason codes, nonnegative counts and a nullable
lowercase SHA-256 scope fingerprint. Coherence checks require a VALIDATED summary
with known scope/total and observed=reported; unassessed fields remain NULL.
Fingerprint binds trusted owner/provider/account/type/FULL and static scope/scheme/
page size. It is consistency metadata, not an authorization token or snapshot proof.
The existing explicit API presenter does not expose these internal columns.

Worker nexora_sync receives SELECT/INSERT/DELETE on seen-pages only. No UPDATE,
TRUNCATE, DDL, ownership or additional parent authority is granted. nexora_app has
no seen-page privilege. Existing role provisioning clears/reapplies ACLs; real
credential tests verify API denial and removal of obsolete manual grants on repeat.

Page identity/seen/staging/checkpoint/final scan summary share one existing fenced
transaction. Terminal success keeps its summary then removes temporary arrays.
Failed/cancelled leftovers are conservatively assessed before bounded cleanup;
QUEUED/RUNNING/WAITING data never expires by age. Existing worker cleanup locks at
most20 terminal jobs with SKIP LOCKED and deletes at most500 pages/call independently
of payload retention. Summary survives repeated/partial cleanup and job deletion
cascades. A completed fetch may have VALIDATED integrity but a FAILED/CANCELLED job:
future reconciliation must require SUCCEEDED AND VALIDATED. PR1 performs none.

## Shipment visibility and reconciliation provenance — NEXORA-062

## Raw SQL Readability & Safety Standards — NEXORA-063

- **Multiline Raw SQL convention**: Non-trivial production Raw SQL (`$queryRaw`, `$executeRaw`, `Prisma.sql`) is formatted as multiline parameterized template literals: uppercase SQL keywords, one `SELECT` column / `WHERE` condition / `SET` assignment per line, separated `WITH` / `RETURNING` blocks, and lines at most 120 characters. Short single-clause probes (e.g. `SELECT 1`) may remain single-line.
- **Conditional query extraction**: Long (over ~15 formatted lines) or reused SQL builders live in module-local `queries/*.queries.ts` files as pure functions returning `Prisma.Sql` from explicit SQL parameters, without creating Prisma clients or opening transactions.
- **Invariant comments**: Queries with row/advisory/security-definer locks, lease fencing (`lease_version`, `worker_id`, `lease_expires_at`), `clock_timestamp()`, or specific lock ordering carry a concise "why" comment explaining the invariant.
- **Parameterization & lint enforcement**: `$queryRawUnsafe` and `$executeRawUnsafe` are forbidden in production. ESLint rules `nexora/no-unsafe-raw-sql` and `nexora/readable-raw-sql` enforce these standards in `apps/*/src` and `packages/*/src`.

Forward migration20261123000000_shipment_visibility adds sync_hidden_at
TIMESTAMPTZ(3) and missing_streak INTEGER NOT NULL DEFAULT0. The validated CHECK
requires NULL/0 or nonnull/>=1. Existing Shipments remain ACTIVE; no historical
backfill, identity/association/history/child mutation or hard delete. Int32 overflow
is a whole-operation policy skip before SQL; reappearance can still restore max streak.

sync_jobs adds nullable reconciliation_version (positive Int, no default), internal
status/reason and newly-hidden/restored/still-missing counters. Exact VARCHAR/CHECK
vocabulary and assessed-summary coherence are tested through catalog binding and
native writes. Version is stamped only by new admission with a declared domain
finalizer, separately from processor version; legacy/in-flight NULL is never backfilled
or used to bootstrap. Status APPLIED/BASELINE_ESTABLISHED/SKIPPED and safe fixed reasons
persist with job retention, without payload/PII. Missing baseline evidence forces safe
bootstrap; historical061 summaries are not reconciliation evidence.

Worker provisioning grants UPDATE only sync_hidden_at/missing_streak in addition to
its existing approved provider columns; no table-wide UPDATE or local/root identity
writes/DELETE. API assignment authority follows the NEXORA-076 grant below. Repeat provisioning revokes stale
broad/column ACLs before reapplying. No new index: existing scoped source unique and
Shipment source/owner/PK indexes are assessed by actual EXPLAIN, not assumption.

## NEXORA-058 scoped Carrier capabilities

Forward migration20261124000000 adds private carrier_worker_recoveries (one proof per
connection/job) and uniship_http_budget (one row per pending-owner or connection scope).
Existing business tables/data and historical migrations are unchanged. Constraints
bound lease versions, generations, failure counts, provider, scope and lease coherence.

Fixed typed SECURITY DEFINER functions set search_path=pg_catalog and qualify every
relation. PUBLIC and runtime direct private-table access are revoked. nexora_sync gets
only job/worker/lease/epoch/lifecycle-scoped snapshot/claim/token-only load/recovery authorization/password-only load/complete/fail and HTTP
permit wrappers, plus append-only audit INSERT and SELECT(id); it cannot directly
read carrier secrets, UPDATE users, mutate audits, access Identity secrets or execute
private helpers. API gets owner-scoped HTTP wrappers, not Worker credential functions.
Re-provision resets table/column ACLs and grants the role-specific fixed function list.
The narrow functions authorize scoped use by trusted runtime code, not isolation
against a fully compromised process that already owns a valid Worker DB credential.

Forward migration21 (20261127000000_carrier_credential_purposes) changes functions
and ACL only. Shared \_sync_carrier_context reads authorization metadata only.
Snapshot/claim explicitly add token-only projection; sync_carrier_load_token never
queries PASSWORD. sync_carrier_authorize_recovery returns no credential and
sync_carrier_load_recovery_password reads PASSWORD only, each requiring an exact
private proof for connection/job/worker/lease/generation/connection version/operation
and unexpired recovery, even if ordinary lifecycle matches. Both reuse one private
recovery helper and the existing scope validator. Legacy sync_carrier_load is
dropped, not kept as a callable bypass. PUBLIC/API cannot execute Worker functions;
Worker cannot execute private helpers. Existing sync_jobs SELECT/INSERT/UPDATE and
other explicit role grants remain unchanged. Database proof does not prove durable
audit: trusted Vault orchestration provides audit-before-decrypt and revalidation.

Staged migration tests preserve data across19→20→21, separately inspect20→21, repeat
deploy/drift and provisioning. Drain writers and deploy matching API/Worker revision
after migration/provisioning: old02c2d05 binary calls the removed loader and is
incompatible. Never restore permissive capability or run that binary against21.

## NEXORA-076 Shipment runtime permissions

Current provisioning grants `nexora_app` UPDATE only on Shipment
`customer_id`, `updated_by_user_id` and `updated_at`. The existing column
ACL reset revokes stale grants before reapplying the permitted columns.
The Worker retains provider and visibility authority. It cannot insert or
update Customer linkage or updater attribution. Assignment uses the existing
foreign key and an owner-scoped lock on both the Customer and Shipment roots.

## Saved Filter Preferences

Migration `20261215000000_saved_filter_preferences` adds
`user_filter_preferences`. It has DB-generated UUIDs, an owner FK with
`ON DELETE CASCADE`, a closed `retail` feature check, bounded nonblank name,
positive version/revision, and an object JSONB configuration. The owner,
feature, updated timestamp descending and ID descending form the list index.
Updates leave the ID, owner, feature, version and creation time unchanged.

The canonical provisioner grants `nexora_app` SELECT and DELETE, INSERT on
owner/feature/name/configuration, and UPDATE on name/configuration/revision/
updated timestamp. Worker and PUBLIC have no table permissions. Repeat
provisioning revokes stale table and column grants. Deploy by running the
forward migration before runtime-role provisioning. The deployment does not
backfill preference rows or change existing data, and the rollback boundary
uses the matching application/runtime revision.
