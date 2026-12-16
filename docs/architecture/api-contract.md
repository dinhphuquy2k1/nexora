# API contract

## Current Identity and MFA contract — Logical PR6

Current Logical PR6: OPERATOR authenticates with local password and receives a PASSWORD session; ADMIN receives only a pending challenge after password and must complete TOTP or single-use recovery verification for an MFA session. All admin APIs require database-backed ADMIN+MFA. Uniship is independent of identity. Public activation still requires actual deployment evidence; the explicit profile is implemented by NEXORA-024. Shipment core reads/binding are implemented; live provider fetching/activation remains PLANNED. See the PR6 contract amendment below and NEXORA-022 verification evidence.

Generated OpenAPI/SDK describe the implemented routes below. Error responses use `{code,message,requestId}`. Every administrative route requires an ACTIVE ADMIN database-backed MFA session; all mutations require a trusted Origin. Missing/revoked/disabled sessions return 401 `UNAUTHORIZED`; OPERATOR callers return 403 `FORBIDDEN`. Origin failures retain 403 `FORBIDDEN`, and shared admission rejection retains 429 `TOO_MANY_REQUESTS` for compatibility.

| Method/path                                | Input                                            | Success                                                                                    | Additional errors                                                                               |
| :----------------------------------------- | :----------------------------------------------- | :----------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------- |
| POST `/api/auth/login`                     | `{username,password}`                            | 200 OPERATOR `{user:{id,username}}` + session; ADMIN `{mfaRequired:true}` + pending cookie | 400 `VALIDATION_ERROR`, 401 `AUTHENTICATION_FAILED`, 403, 429                                   |
| GET `/api/auth/session`                    | session cookie                                   | 200 `{authenticated:true,user:{id,username}}`                                              | 401                                                                                             |
| POST `/api/auth/logout`                    | cookie, trusted Origin                           | 200 `{success:true}`, revoke and clear cookie                                              | 403, 500                                                                                        |
| POST `/api/admin/operators`                | `{username}` only                                | 201 `{user:{id,username},setupUrl,expiresAt}`                                              | 400, 409 `USERNAME_EXISTS`                                                                      |
| POST `/api/admin/operators/:id/setup-link` | no body                                          | 200 `{setupUrl,expiresAt}`                                                                 | 400 `OPERATOR_ALREADY_CONFIGURED`/`VALIDATION_ERROR`, 404                                       |
| POST `/api/auth/setup-password`            | `{token,password}` only; public, Origin required | 200 `{success:true}`, no session                                                           | 400 `INVALID_OR_EXPIRED_SETUP_TOKEN`/`OPERATOR_ALREADY_CONFIGURED`/`VALIDATION_ERROR`, 403, 429 |
| GET `/api/admin/users`                     | none                                             | 200 `{users:ManagedUser[]}`                                                                | 401, 403                                                                                        |
| PATCH `/api/admin/users/:id/status`        | `{status:"ACTIVE"\|"DISABLED"}` only             | 200 `{user:ManagedUser}`                                                                   | 400, 404 `NOT_FOUND`, 409 `LAST_ACTIVE_ADMIN`                                                   |

`ManagedUser` has exactly `id,username,role,status,hasPassword,createdAt,updatedAt`; hashes and tokens are excluded. The owner approved the status/list contract on 2026-10-15 (`USER_STATUS_ADMIN_CONTRACT`, NEXORA-016). ADMIN may change an OPERATOR, another ADMIN or itself, preserving the last ACTIVE ADMIN. Disable revokes all sessions, pending MFA challenges and pending setup tokens atomically; reactivation restores none. Self-disable revokes its own sessions. Role changes are unsupported.

Setup passwords require 8–1024 characters before Scrypt. Links contain 256-bit CSPRNG secrets as `/setup#token=<secret>` on the request's configured trusted origin; only SHA-256 is stored, TTL is 24 hours. Reissue invalidates all old unconsumed links and rejects configured users. Setup never resets an existing credential or automatically logs in. Link responses use `Cache-Control: no-store`.

`POST /api/auth/provider/login` is removed, always returns 404 regardless of Uniship configuration, and is absent from generated contracts. The owner-approved upgrade migration revokes all sessions of credentialless OPERATOR users; ADMIN/configured OPERATOR sessions remain. Deleted tokens cannot regain validity after setup. The upgrade did not change the historical session transport; current PR6 administrative assurance is described below.

## Implemented and deferred milestones

Implemented: PR4 Carrier backend lifecycle (mock-only, live gate closed); PR6 mandatory ADMIN TOTP MFA, sessions.auth_level, CLI-only enrollment, pending verification/cancellation, TOTP/recovery replay protection and global ADMIN+MFA authorization; PR7 explicit HTTPS profile and ingress security implementation (NEXORA-024), separate from actual production activation. The authoritative authentication endpoint details are in the PR6 section below.

Deferred: actual production public activation/release evidence (DNS/TLS/firewall/NTP), Carrier Settings UI, cross-user administrative Carrier APIs/CLI, live Uniship authorization, shipment provider synchronization, MFA reset and key retirement procedures.

Historical PR2 (before PR6) had no MFA tables or sessions.auth_level and permitted ACTIVE ADMIN password sessions for local administrative APIs. This is historical behavior; current administrative authorization requires MFA.

## Carrier Connections Management — implemented PR 3 / PR 4

Endpoints strictly enforce ownership from the authenticated session (`user_id`). Users cannot access, mutate, or inspect other users' carrier connections. All protected carrier endpoints enforce `401 UNAUTHORIZED` if the caller's session is missing or expired.

| Method   | Endpoint                                 | Target PR | Access        | Payload                                                 | Response                                      | Failure Codes                                                                                                                          |
| :------- | :--------------------------------------- | :-------- | :------------ | :------------------------------------------------------ | :-------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`    | `/api/carriers`                          | PR 3      | Authenticated | None                                                    | 200 `{ carriers: CarrierProviderSummary[] }`  | 401 `UNAUTHORIZED`                                                                                                                     |
| `GET`    | `/api/carrier-connections`               | PR 3      | Authenticated | None                                                    | 200 `{ connections: CarrierConnectionDto[] }` | 401 `UNAUTHORIZED`                                                                                                                     |
| `POST`   | `/api/carrier-connections`               | PR 4      | Authenticated | `{ provider, loginIdentifier?, password, displayName }` | 201 `{ connection: CarrierConnectionDto }`    | 400 `VALIDATION_ERROR`, 400 `CANNOT_CONNECT_CARRIER_ACCOUNT`, 401 `UNAUTHORIZED`, 429 `RATE_LIMITED`, 503 `SERVICE_UNAVAILABLE`        |
| `PATCH`  | `/api/carrier-connections/:id`           | PR 3      | Owner only    | `{ displayName }`                                       | 200 `{ connection: CarrierConnectionDto }`    | 400 `VALIDATION_ERROR`, 401 `UNAUTHORIZED`, 404 `NOT_FOUND`                                                                            |
| `POST`   | `/api/carrier-connections/:id/reconnect` | PR 4      | Owner only    | `{ password }`                                          | 200 `{ connection: CarrierConnectionDto }`    | 400 `VALIDATION_ERROR`, 400 `PROVIDER_AUTH_FAILED`, 401 `UNAUTHORIZED`, 404 `NOT_FOUND`, 429 `RATE_LIMITED`, 503 `SERVICE_UNAVAILABLE` |
| `DELETE` | `/api/carrier-connections/:id`           | PR 3      | Owner only    | None                                                    | 200 `{ success: true }`                       | 401 `UNAUTHORIZED`, 404 `NOT_FOUND`                                                                                                    |

PR3 GET/PATCH/DELETE and PR4 POST/create/reconnect are IMPLEMENTED (backend only). Provider summaries have exactly `provider,displayName`; the single `uniship` entry advertises metadata vocabulary, not live readiness. Connection summaries have exactly the eight fields listed below. GET ignores query ownership selectors: the database predicate always uses the authenticated user ID. PATCH accepts only displayName (1–100 characters, trimmed nonblank); invalid UUID/body returns 400 VALIDATION_ERROR. DELETE also validates UUID (400). Both mutations enforce OriginGuard (403 FORBIDDEN), and return 404 NOT_FOUND for absent/foreign connections, including ADMIN callers. DELETE hard-deletes with secret cascade and returns `{success:true}`. All metadata responses use no-store.

- **Payload Safety**: Connection DTOs expose only metadata (`id, provider, externalAccountId, loginIdentifier, displayName, status, lastVerifiedAt, createdAt`). Plaintext passwords, tokens, nonces, and ciphertexts are never returned.
- **Unified Generic Error Policy (`CANNOT_CONNECT_CARRIER_ACCOUNT`)**: On `POST /api/carrier-connections`, Nexora returns the identical generic error `400 CANNOT_CONNECT_CARRIER_ACCOUNT` ("Không thể kết nối tài khoản này") for BOTH invalid provider credentials and duplicate account linkage (`UNIQUE(provider, external_account_id)`). This completely obscures whether the carrier credentials were valid, whether the carrier account was already linked to another user, or who the existing owner is. Detailed causes (`PROVIDER_AUTH_FAILED` vs `DUPLICATE_EXTERNAL_ACCOUNT`) are recorded strictly in the server-side security audit log.
- **Provider Authentication Error Policy (`PROVIDER_AUTH_FAILED`)**: On `POST /api/carrier-connections/:id/reconnect`, Nexora returns `400 PROVIDER_AUTH_FAILED` when the carrier provider rejects candidate credentials. This explicitly separates provider account authentication failure from Nexora session expiration (`401 UNAUTHORIZED`).
- **Protected Carrier Endpoints & 401 UNAUTHORIZED**: Every carrier management endpoint requires a valid active Nexora session. Missing, expired, or revoked sessions return `401 UNAUTHORIZED`.
- **Conditional Login Identifier**: `loginIdentifier` is conditional per adapter and nullable at the schema level; providers without username/email credentials (e.g. OAuth/API key) do not require it.
- **Rate Limiting**: `POST /api/carrier-connections` and `reconnect` enforce per-user burst and window limits to prevent credential stuffing attacks against carrier infrastructure.

### Administrative Carrier Management (Deferred Post-PR 6)

| Method   | Endpoint                             | Target PR           | Access      | Functionality                                        | Failure Codes                                        |
| :------- | :----------------------------------- | :------------------ | :---------- | :--------------------------------------------------- | :--------------------------------------------------- |
| `GET`    | `/api/admin/carrier-connections`     | Post-PR 6 Follow-up | ADMIN + MFA | List metadata of all carrier connections in system   | 401 `UNAUTHORIZED`, 403 `FORBIDDEN`                  |
| `DELETE` | `/api/admin/carrier-connections/:id` | Post-PR 6 Follow-up | ADMIN + MFA | Hard-delete connection across users (audit recorded) | 401 `UNAUTHORIZED`, 403 `FORBIDDEN`, 404 `NOT_FOUND` |

- **MFA Precondition & Decoupling**: These administrative carrier endpoints require both `role === 'ADMIN'` AND `auth_level === 'MFA'`. Because MFA is introduced in PR 6, these endpoints are explicitly deferred to a post-PR 6 follow-up task. PR 6 does NOT depend on PR 3 or PR 4, and Public HTTPS (PR 7) does not wait for administrative carrier endpoints.
- **Interim Maintenance Runbook**: Before these endpoints are implemented, the administrative Carrier CLI (`dist/cli/carrier-admin.js`) is deferred until after PR 6. Authorized database administrators use reviewed direct SQL maintenance procedures during development.
- **Security Boundary**: Administrators cannot decrypt credentials, reconnect, or invoke carrier APIs on behalf of another user.

### Public HTTPS — PR 7

PR7 implements the explicit profile, TLS ingress configuration, Secure cookie policy, strict public Host/Origin/proxy validation and MFA startup checks. Actual production DNS, certificate issuance/renewal, firewall, host NTP and release evidence remain pending because no domain/host is selected. LOCAL remains the default loopback deployment; the profile implementation does not imply production activation.

## Contract Generation & Verification

All responses carry server-generated `x-request-id`; HTTP errors contain code/message/requestId and do not expose stack, SQL or credentials. Unknown paths return 404 NOT_FOUND. Swagger is off by default, explicitly enabled via API_DOCS_ENABLED=true.
`contracts:generate` compiles a documentation-only Nest module with the SAME health controller/decorators, never listens and never requires a DB/storage connection, writes OpenAPI then runs openapi-typescript. `packages/sdk` uses openapi-fetch over generated paths; both types and client behavior follow OpenAPI rather than importing API code.
`contracts:check` compares content and the complete generated file set before/after regeneration, then checks Git status including untracked paths when Git/HEAD are available. Both OpenAPI and SDK generators clean only their owned output directories; file-set comparison works without Git in minimal Docker images, and an unexpected new generated file triggers drift. Outputs are committed. Build does not silently regenerate them.
Breaking contract changes require consumer/tests/docs together. Monetary JSON fields in later endpoints are decimal strings.

Login runtime input accepts a JSON object with string `username` and `password`. Username is trimmed, case-sensitive, 3–50 characters; password is nonempty and at most 1024 characters. Null, arrays, invalid types and length violations return `400 VALIDATION_ERROR` before lookup/Scrypt. Origin enforcement and cookie policy are owned by [Configuration](../operations/configuration.md). Successful logout clears the cookie only after revocation; unexpected database failure uses the existing safe `500 INTERNAL_ERROR` envelope. No DTO or generated schema changes are required by these boundary checks.

Published authentication failures reference the existing `ApiErrorDto` JSON schema (`code`, `message`, `requestId`): Login 400/401/403/429, session 401, and Logout 403/500. Generated SDK consumers can inspect these response bodies without escaping generated types. This schema correction changes no runtime statuses, error codes, messages or request ID behavior.

### PR4 lifecycle details — NEXORA-018

Both POST mutations require OriginGuard (403 FORBIDDEN), an ACTIVE owner session and no-store responses. Connect requires exactly provider, loginIdentifier, password, displayName; uniship requires a trimmed nonblank identifier of at most 128 characters, trimmed nonblank displayName of at most 100, and an unchanged password of 1..1024 characters. Client userId/externalAccountId/token/status and unknown fields are rejected 400. Reconnect accepts password only and a UUID; foreign/missing connection returns 404, including for ADMIN. Successful201/200 results contain the same eight metadata fields, never secrets/versions/epochs.

Every login token is verified using the observed verify contract, with coherent login/verify userid; only verified userid supplies external identity. Identity mismatch requires manual reconnect and preserves previous ciphertext. Invalid credentials and duplicate external account share exactly 400 CANNOT_CONNECT_CARRIER_ACCOUNT / "Không thể kết nối tài khoản này"; safe audit reasons distinguish them internally. Reconnect provider rejection or identity mismatch returns 401 PROVIDER_AUTH_FAILED. Temporary provider/crypto/audit/stale-result failure returns 503 SERVICE_UNAVAILABLE; local admission/provider429 returns 429 RATE_LIMITED. Other Identity admission retains its existing TOO_MANY_REQUESTS code. Unknown expiry is null, JWT exp is scheduling only, no fixed TTL or refresh endpoint. No public endpoint triggers lazy recovery or reads decrypted secrets. External live execution is hard-closed pending official provider evidence; generated SDK presence does not imply live readiness.

### Provider-conditional loginIdentifier — NEXORA-019

The generic connect shape above uses loginIdentifier? because requirements depend on the provider's authentication protocol. The current only provider, Uniship, requires a trimmed nonblank username of at most128 characters. Its current ConnectCarrierDto/OpenAPI/SDK therefore correctly mark loginIdentifier required. Missing, blank, null, oversized, unknown-provider and extra-field payloads return400 VALIDATION_ERROR before provider work. Database/metadata loginIdentifier remains nullable for future providers. A future OAuth/API-key provider that needs no username/email will get its own request schema when implemented; no union framework or new provider is added now.

### Manual reconnect failure semantics — owner-approved 2026-10-16

POST /api/carrier-connections/:id/reconnect is a non-destructive replacement attempt. Wrong new password returns401 PROVIDER_AUTH_FAILED while preserving the previous status, complete encrypted credentials and lastVerifiedAt. Temporary timeout/5xx returns503 SERVICE_UNAVAILABLE;429 retains RATE_LIMITED/backoff; both preserve prior state. Candidate verification rejection or login/verify identity inconsistency also returns the existing safe401 and preserves the old connection. An already REAUTH_REQUIRED or ERROR connection retains that status on these failures. Only coherent verified userid different from the stored account requires REAUTH_REQUIRED; successful matching replacement atomically sets CONNECTED. Failure audit remains metadata-only. Claim/version increments are internal and may still occur; lastVerifiedAt changes only after successful verification/persistence.

No new public error, endpoint, DTO or identity disclosure is introduced. New-connect authentication/identity failures retain generic400 CANNOT_CONNECT_CARRIER_ACCOUNT. Internal automatic recovery keeps fail-closed REAUTH_REQUIRED for unusable stored credentials/identity failure and ERROR/backoff for temporary provider failures; crypto and audit gates remain unchanged. See the dated ADR-007 clarification and NEXORA-020 regression evidence.

### Internal superseded recovery — NEXORA-021

No endpoint, DTO, generated contract or public error is added. Lazy recovery re-evaluates owner/status and committed token evidence after supersession; a failed manual claim does not make an expired/rejected token usable. A newer eligible token is reused. Repeated contention or exhausted recovery budget uses the existing safe503 SERVICE_UNAVAILABLE mapping for internal STALE. Internal sealed-token revision/outcomes are never public fields or audit metadata. Manual reconnect and automatic failure semantics above remain unchanged.

## Mandatory ADMIN MFA — Logical PR6/NEXORA-022

POST /api/auth/login retains local credentials and Origin/no-store.200 response is one of {user:{id,username}} for OPERATOR with nexora_session, or {mfaRequired:true} for ADMIN with only a pending challenge (an existing session cookie is cleared). Correct-password ADMIN without enrollment receives403 MFA_ENROLLMENT_REQUIRED with trusted CLI guidance; incorrect passwords retain401 AUTHENTICATION_FAILED without enrollment disclosure. Raw challenge is exclusively nexora_mfa_token: HttpOnly,SameSite=Strict,Path=/api/auth/mfa,Max-Age300,Secure=false for supported loopback HTTP.

POST /api/auth/mfa/verify is Public only with respect to session authentication; Origin and pending cookie are mandatory. Strict JSON has exactly type and code, for example `{ "type": "totp", "code": "123456" }` or `{ "type": "recovery", "code": "01234567-89ABCDEF-01234567-89ABCDEF" }`; TOTP is six ASCII digits, recovery format is four groups of eight hexadecimal characters separated by hyphens, case normalized server-side. No client token/authLevel fields.200 {user:{id,username}} sets nexora_session only after committed challenge/proof consumption and session insertion and clears pending cookie.400 VALIDATION_ERROR,401 MFA_VERIFICATION_FAILED (invalid/expired/replayed challenge or proof),403 FORBIDDEN Origin,429 TOO_MANY_REQUESTS, generic500 crypto/database failure. No challenge or secret/hash appears in responses. All responses including failures are no-store.

POST /api/auth/mfa/cancel uses Public+Origin, revokes the presented pending cookie's challenge and clears its scoped cookie after successful database work,200 {success:true}; invalid/missing cookie is idempotent. No enrollment/reset endpoint. Logout keeps its existing session revocation contract. Cancelling the second step does not create a session.

### Pending cancellation versus authenticated logout

The pending cookie Path=/api/auth/mfa means compliant browsers send it to verify/cancel, but not /api/auth/logout. Cancel identifies only the presented token hash, locks its owning user before targeted deletion and clears the scoped cookie after commit. Missing, invalid, expired or already-cancelled tokens are safe/idempotent; unexpected database failure propagates safe500 INTERNAL_ERROR without clearing the cookie. Cancellation does not consume a TOTP step/recovery code or revoke unrelated challenges/sessions. Verify and cancel serialize on the same user lock: verify-first may validly issue a session that cancel does not revoke; cancel-first prevents session issuance.

AccountMenu logout revokes only the presented authenticated session and clears nexora_session after successful persistence. It cannot identify or revoke a pending challenge from the scoped cookie. A browser with both cookies therefore retains its pending challenge after session logout; the remaining second factor is still mandatory, and the five-minute expiry remains. This is the accepted separate-operations contract, not unified atomic termination. No additional owner approval or ADR scope amendment is needed to preserve it.

Tabs share cookies within the same browser profile. Later ADMIN password success replaces the browser's pending cookie; older pending rows follow the existing maximum-five retention/expiry policy. Cancel targets the currently presented cookie only. Cancel/back stays on the MFA form on network/database failure and returns to the password form only on success. No pending token is exposed to JavaScript, bodies or URLs. Unified termination would require a separately reviewed design; two requests would not be atomic.

All /api/admin/... APIs require active ADMIN role plus persisted session.auth_level=MFA globally; PASSWORD assurance returns403, missing/expired/revoked sessions401. Client body/header/cookie assurance values are never trusted. Existing seven-field user administration summaries and Carrier metadata remain unchanged. Normal workspace accepts a valid ACTIVE PASSWORD or MFA session. OpenAPI/SDK are regenerated with no raw challenge field.

## Public profile transport — NEXORA-024 (2026-10-17)

No endpoint/DTO/SDK shape changes. Default LOCAL retains existing loopback cookie behavior; PUBLIC_HTTPS makes every session/pending set and clear Secure using explicit trusted profile config. Paths, HttpOnly, SameSite, TTL, assurance and separate logout/cancel contracts remain unchanged. Browser mutations still require exact trusted Origin; public policy requires explicit HTTPS origins and cannot fall back to local defaults. Public setupUrl always uses configured canonical HTTPS origin, including when a different approved request Origin is used. Host/forwarded authority cannot select the link origin.

Owner-approved Nginx adds safe no-store ingress429 for sensitive auth/admin mutation bursts, with code/message/requestId and X-Nexora-Ingress-Rate-Limit:1; existing application admission/errors remain. No direct public API listener, wildcard CORS, enrollment/reset endpoint or password-only ADMIN capability. Public startup verifies runtime enforcement/enrollment/key readiness; it is not a public endpoint and returns no enrollment inventory. Logical PR7 application/ingress implementation is separate from actual production public release gates; no domain/host has been selected. Earlier deferred public-profile statements describe the pre-PR7 baseline.

## Customer Backend V1 — NEXORA-027

Exactly eight owner-scoped endpoints; both roles require existing valid ACTIVE session, no ADMIN cross-owner bypass. Every mutation requires existing exact OriginGuard. Global no-store/requestId/error envelope is unchanged. Malformed UUID/strict input/query400 VALIDATION_ERROR; missing/expired/revoked/disabled session401 UNAUTHORIZED; mutation bad/missing Origin403 FORBIDDEN; nonexistent and foreign customer/address have the same404 NOT_FOUND; owner-phone conflict409 CUSTOMER_PHONE_EXISTS; DELETE Address409 LAST_CUSTOMER_ADDRESS before DEFAULT_ADDRESS_REASSIGN_REQUIRED; unexpected database fault safe500 INTERNAL_ERROR. Errors use `{code,message,requestId}` with the additive Create validation exception below. Conflicts disclose no customer identity or PII. Client can follow409 with its own exact normalized phone lookup.

| Method/path                                    | Request                                                                | Response                                                                                                      |
| ---------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| GET /api/customers                             | page(default1), pageSize(default20,max100), q(max200), status?, phone? | 200 `{customers:CustomerSummary[],pagination:{page,pageSize,total,totalPages},stats:{total,active,inactive}}` |
| POST /api/customers                            | name, phone, email?, note?, address                                    | 201 `{customer:CustomerDetail}`                                                                               |
| GET /api/customers/:id                         | UUID                                                                   | 200 `{customer:CustomerDetail}`                                                                               |
| PATCH /api/customers/:id                       | nonempty subset name/phone/email/note/status                           | 200 `{customer:CustomerDetail}`                                                                               |
| POST /api/customers/:id/addresses              | addressText, label?, recipientName?, recipientPhone?, countryCode?     | 201 `{address:CustomerAddress}`                                                                               |
| PATCH /api/customers/:id/addresses/:addressId  | nonempty subset of the five address fields                             | 200 `{address:CustomerAddress}`                                                                               |
| DELETE /api/customers/:id/addresses/:addressId | UUIDs                                                                  | 200 `{success:true}`                                                                                          |
| PUT /api/customers/:id/default-address         | `{addressId:UUID}` only                                                | 200 `{address:CustomerAddress}`                                                                               |

CustomerSummary contains exactly id/code/name/phone/email/note/status/statusLabel/createdAt/updatedAt. CustomerDetail adds addresses; address DTO contains id/label/recipientName/recipientPhone/countryCode/addressText/isDefault/createdAt/updatedAt. Dates serialize ISO8601; nullable fields explicitly return null. No owner/creator user metadata, credential or Carrier fields. List sorting is createdAt DESC,id DESC, addresses default first then createdAt ASC,id ASC. Empty list totalPages=0. Pagination accepts canonical positive decimal integers; max page2147483647 and max offset2147483647, rejecting out-of-bounds/repeated/array/unknown fields. q searches case-insensitive literal substrings of name/code/normalized phone and, if q is a valid phone, its normalized equivalent. phone is exact after normalization. Every filter/count/page query includes backend owner predicate.

Example creation (documentation only, no production fixture):

```json
{
  "name": "Nguyễn An",
  "phone": "0912345678",
  "address": { "addressText": "Địa chỉ nhận hàng đầy đủ" }
}
```

Returns201 with server-generated id/code and phone+84912345678; initial recipient name/phone fall back to Customer, country VN, isDefault true. POST accepts no status/code/owner/audit fields. PATCH `{ "email": null, "note": null, "status": "INACTIVE" }` clears nullable values without removing addresses. Default `{ "addressId": "11111111-1111-4111-8111-111111111111" }` must refer to this customer's address and is idempotent. Create requires address with nonblank addressText (missing/null/empty/array rejects400), not an optional child. DELETE verifies existence/owner first404, then last409, then default409; set a different default before deleting the old one. LAST_CUSTOMER_ADDRESS message is "Không thể xóa địa chỉ cuối cùng của khách hàng." Unknown fields are rejected, never silently ignored. Required text cannot be null/blank. Full bounds/phone/ISO/default rules are owned by [Customer domain](../domains/customers.md).

Customer controller/DTOs are included in the documentation-only OpenAPI module with a service placeholder; contract generation never connects to a database. Nullable text schemas explicitly use string/null, and generated SDK is produced by contracts:generate. Customer frontend and Shipment CRUD/export/sync are not implemented by the existence of these SDK contracts.

PR23 revised contract: CreateCustomerDto.address is required in OpenAPI/SDK; recipientName/recipientPhone remain optional for fallback. DELETE Address documents409 via the existing ApiErrorDto, with no global error-filter change. addressCount remains deferred; NEXORA-030 adds the owner-scoped stats projection described below. Customer Frontend remains PLANNED. No export or endpoint is added.

### Additive Create Customer validation feedback — NEXORA-081 v5

Only `POST /api/customers` 400 can return the optional `issues` array in
`CustomerCreateValidationErrorDto`, which retains `code`, `message` and
server-generated `requestId`. For recognized public fields, each issue is a
`{field,code}` pair, ordered by the form and unique by field. Maximum nine.
The fields are `name`, `phone`, `email`, `note`, `address.label`,
`address.recipientName`, `address.recipientPhone`, `address.countryCode`,
and `address.addressText`. Stable codes are `REQUIRED`, `TOO_LONG`,
`INVALID_VALUE`, `INVALID_EMAIL`, `INVALID_PHONE`, and `INVALID_COUNTRY_CODE`.

Create aggregates independent scalar failures after the strict shape check and
before any data write. Malformed containers and unknown or mass-assignment
fields retain the generic 400 envelope. Other operations and statuses use
`ApiErrorDto`. The filter projects only typed, allowlisted issues and omits raw
input, exception metadata and persistence details. Older readers can continue
to use the three established fields. New Web clients fall back safely when
issues are absent or malformed. OpenAPI and SDK generation own the typed
response.

### Owner-approved statusLabel addition — 2026-10-21

CustomerSummary and inherited CustomerDetail include required non-null statusLabel:string, derived by Presentation from canonical shared CustomerStatusLabelsVi: ACTIVE → Đang hoạt động, INACTIVE → Ngừng hoạt động. status remains the unchanged ACTIVE|INACTIVE primitive union. List/Create/Get/Patch Customer responses all use this contract; no extra Customer wrapper on Address operations and no statusLabel on Address responses. Status labels are not persisted, accepted in CREATE/PATCH/query, or used for filtering. Unknown input still rejects400; no metadata endpoint is added.

OpenAPI/SDK generation is canonical (contracts:generate/check); the only approved response diff is this field in Summary/Detail. Frontend uses generated SDK types and shared runtime codes/labels from the same monorepo revision. Separately deployed old/new clients/servers need deliberate compatibility review; shared source does not synchronize runtime versions. Ownership, sorting, ISO dates/nulls, error envelope/statuses and all8 endpoints stay unchanged.

### OpenAPI Contract Inaccuracies Resolution — 2026-10-21

- **Pagination Integer Types**: `page` (default 1, minimum 1) and `pageSize` (default 20, minimum 1, maximum 100) are explicitly defined as OpenAPI `type: integer` rather than general numbers, matching the canonical positive integer parsing of `listQuery()`.
- **Non-Empty Phone Constraints**: `minLength: 1` is declared on `CreateCustomerDto.phone`, `AddressInputDto.recipientPhone`, and list query `phone` filter (inherited by `PatchCustomerDto`), aligning OpenAPI schema validation with domain phone normalization which rejects empty strings.

### Customer statistics list projection — NEXORA-030

GET /api/customers returns required non-null stats:{total,active,inactive}. Each property is an OpenAPI integer with minimum0; total=active+inactive. The same authenticated owner, normalized exact phone and literal q/searchPhone predicates scope rows and stats, including ADMIN. Status filters rows/pagination.total only; page/pageSize never filter stats. For120 matches95ACTIVE/25INACTIVE, status=ACTIVE yields pagination.total95 with stats120/95/25. Empty successful population alone returns0/0/0. No stats field exists on individual Summary/Detail/Address; all eight endpoints, ISO dates/nulls/statusLabel/errors and authorization stay unchanged.

CustomerPage in Application owns CustomerStats. Adapter runs filtered count, bounded summary findMany and one status groupBy under the existing ACTIVE actor FOR UPDATE transaction; all application same-owner Customer writes share that lock. No stronger isolation claim for out-of-protocol writes. Canonical ACTIVE/INACTIVE groups initialize missing categories to zero; unknown stored status fails safely through global500 without treating storage corruption as input400. No new endpoint/migration/cache or full aggregate hydration.

OpenAPI/SDK are generated from required CustomerStatsDto and CustomersResponseDto.stats. Backend-first deployment must coordinate generated SDK/Web versions. The actual SDK transport tolerates additive fields and leaves stats absent with an old server; it does not fabricate zeros. Four old/new transport combinations are covered by the representative SDK test. Frontend M2 must still verify actual loading/unavailable/error states and deployment skew; it is not implemented or deployment-certified here.

Customer query `page/pageSize` is parsed by the pure `@nexora/shared` pagination validator used in both API and Web; the default remains `page=1,pageSize=20`. Limits and error mapping are unchanged. The FE performs only basic raw phone input checks; backend PhoneNumber E.164 validation remains authoritative.

## Sync V1 additive transport — NEXORA-034

POST/GET /api/carrier-connections/:id/sync-jobs, GET
/api/carrier-connections/:id/sync-jobs/:jobId and GET/PATCH
/api/carrier-connections/:id/sync-configs[/:type] delegate to SyncService. Existing
global ACTIVE session/ADMIN assurance and Origin on mutations remain. Owner-only
including ADMIN, foreign/missing404, strict input400, unauthenticated401 and
unavailable handler503 SYNC_UNAVAILABLE use the unchanged safe error envelope.
No secrets/payload/lease/checkpoint editing endpoint is exposed. Job history uses
canonical page/pageSize(default20,max100); config supports the existing UI intervals
15/30/60/120/240 minutes. Manual admission returns the existing active lane job.

DTOs expose job status/phase/counters/start/end/creation and closed error code;
config includes actual capability availability and completion-based times. Current
production provider/domain capability is unavailable, so no fake successful sync
or enabled production command is advertised. Generated SDK remains canonical.

## Shipment read contract — NEXORA-050

`POST /api/shipments/search`, `GET /api/shipments/:id` and
`GET /api/shipments/:id/history` require the
existing authenticated SessionGuard and are owner-scoped for every projection/count,
including ADMIN. All use no-store and {code,message,requestId} failures. Invalid UUID
or query is 400; missing/foreign records are indistinguishable 404. NEXORA-050
introduced read-only routes. See [Shipment Customer assignment](#shipment-customer-assignment)
for the mutation and Customer projection. The [Search contract](#advanced-shipment-search--nexora-097) defines the current query behavior.

The original list accepted q (literal case-insensitive tracking text, max256), stage (canonical
LogisticsStage), page/pageSize (shared policy: defaults1/20, maximum100). Results
sort createdAt DESC/id DESC. NEXORA-050 pagination.total applied the stage filter; stats.total
and stats.byStage use owner/q before stage/page. UNKNOWN contributes to All.
stats.claims is null and claimFilterAvailable is false. claim=open returns422
CLAIM_FILTER_UNAVAILABLE until official claim semantics are verified; no fake zero.

Detail separates provider totals from charges and Nexora customerId/internal fields.
Decimal amount, weight and rate values are JSON strings; no total recalculation,
conversion or currency/time fallback. Charges sort by lineNo, allow repeated codes.
History accepts only page/pageSize, sorts observedAt DESC/id DESC and distinguishes
nullable providerChangedAt from actual observedAt; source/processor versions are
separate integers. Shared Shipment kind/stage/charge/milestone code leaves are browser-safe;
response types come from generated SDK, not handwritten transport unions. API/shared/
SDK use same-revision deployment. Generated Swagger includes documented error/status,
nullable fields and exact decimal-string schemas. Real provider registration remains
empty; these contracts provide no external API authorization.

## Advanced Shipment Search — NEXORA-097

`POST /api/shipments/search` is a read-only operation. It requires an
authenticated owner and trusted Origin, uses no-store, and returns the
Shipment page and statistics envelope. Deploy Web and API from the same
revision. Retail and Sharing use the generated SDK. The collection GET
route is retired.

The JSON body rejects unknown properties. Optional integer `page` and
`pageSize` default to 1 and 20. It also accepts `stage`, broad `q`,
`quickFilter` (`linked` or `unlinked`), exact `customerId`, scoped
`shipmentQ`, and `filters`. `shipmentQ` requires `customerId` and is
exclusive with `q`. Broad search folds accents in product and Customer names,
preserves literal tracking and Customer codes, and matches normalized phone
numbers. Scoped preview keeps its literal tracking and product matching.
`claim: "open"` returns 422 with `CLAIM_FILTER_UNAVAILABLE`.

The generated condition union enumerates 13 fields and their allowed
operators. Conditions combine with AND. Item positives match any name; item
negatives require at least one actual name and exclude a match on any name.
Missing numeric/date values do not satisfy negative comparisons. Price uses
exact decimal strings, explicit currency and kg. Dates use inclusive local
days with half-open instant ranges in `Asia/Ho_Chi_Minh`. Provider-created
and freight criteria use comparable values from a valid typed envelope.
An absent envelope or a valid envelope missing the field matches `isMissing`.
Legacy freight without a comparable currency and unit also matches freight
`isMissing`. A comparable typed zero matches `isPresent`. Search with any
provider criterion excludes rows with an invalid stored envelope from both
results and counts. Detail and Search without provider criteria still fail
closed if they project such a row.

Weight allows up to seven integer and three fractional digits. Freight
allows up to sixteen integer and two fractional digits. Both use exact
non-negative decimal strings and normalize negative zero to zero. Filter
text permits 200 UTF-16 code units. `q` and `shipmentQ` permit 256.

The request permits 24 raw conditions, 100 distinct values in each set after
canonical normalization, 300 raw operands across conditions, and a 100 KiB
JSON body. Duplicates count toward the raw limit. Each range endpoint, freight
currency and freight unit counts as one operand. Invalid criteria return 400. A body that
exceeds the parser limit returns 413. Search runs under the existing actor
lock with a 3-second lock wait, 4-second query timeout and 8-second
transaction deadline.

## Shipment list extensions — NEXORA-051

List and detail include nullable originWarehouse, exact-string weightKg and declaredValue,
packageCount, itemCount and declaredCurrency. chargeSummary contains unitPrice,
domesticShipping, and additive service-fee summaries (`insurance`, `counting`,
`woodPacking`, `bubbleWrap`, `NEXORA-069` v2) sharing `ShipmentAmountSummary` with
state NONE/SINGLE/MULTIPLE; only SINGLE returns exact decimal-string amount (including
explicit `"0.00"`) and currency without summing MULTIPLE lines, converting currency,
or depending on `serviceSummary`. Legacy deprecated existence flags (`hasInsurance`,
`hasCounting`, `hasWoodPacking`, `hasBubbleWrap`) remain unchanged; no monetary
aggregation or conversion occurs. milestoneSummary exposes four nullable
reported times and destWarehouse from DEST_RECEIVED only. itemSummary is firstName
(lowest lineNo) and lineCount, without product prices.

Detail additionally returns milestones in canonical Shared code order and items in
lineNo order. Item quantity is nullable; unitValue is an exact nullable decimal string
and currency nullable, both present or both null. Product unit values are distinct from
freight UNIT_PRICE and parcel declaredValue; no multiplication, summation or rounding.
All child projections preserve owner scope and run within the existing FOR UPDATE actor
transaction. Nonempty lists use four page-ID batch queries; empty lists skip them.

## Shipment service contract — NEXORA-055

List/detail add required serviceSummary: insurance, counting, fragileGoods, foam,
each boolean|null. Null is unknown; false requires an explicit persisted disabled
fact. Detail adds ordered services entries {id,serviceCode,enabled}, using Shared
ShipmentServiceCode in catalogue order INSURANCE, COUNTING, FRAGILE_GOODS, FOAM.
No wire-specific Uniship keys appear in public DTOs. Legacy chargeSummary.has\*
booleans keep their fee-presence meaning and are marked deprecated in OpenAPI.
No fallback or monetary derivation connects the two projections. Existing clients
retain additive compatibility; Retail's strict SDK response guards require the
new service fields and use serviceSummary for authoritative service state.
The detail guard requires UUID service IDs, strictly increasing catalogue order
(any subset, including empty), and exact equality between all four summary values
and the service collection projection. A missing entry projects null; an entry
projects its boolean enabled value. Contradictory details fail MALFORMED_RESPONSE.
List guards remain independent because list rows do not include service entries.

The fourth child query is page-ID scoped and runs with page/count/other children
in the same FOR UPDATE actor transaction. Empty pages skip it; detail fetches it
only after owner-scoped authorization. HTTP error/auth/claim behavior is unchanged.
OpenAPI and SDK are generated together; service booleans are strict and summary
nullability is explicit. No live provider registration is added.

## NEXORA-060 additive Shipment projection

Shipment summary adds nullable actualPackageCount, destinationWarehouse and
freightUnitPrice ({amount: exact decimal string, currency, unit: kg}). Detail adds
nullable providerPaidAmount/providerRemainingAmount (exact decimal strings),
providerPaidAt, originWarehouseProviderId, providerCreatedAt and lastMileMethod.
Payment amounts are source-reported VND and never derived accounting totals.
provider_attributes JSONB/schema envelope is internal and never returned.

Swagger/OpenAPI and generated SDK change together; strict Retail guards deploy at
the same revision. Existing fields, endpoints, ownership isolation and batch child
queries remain. Legacy rows return null for absent new facts. Typed reference data
is parsed once per row; corrupt stored schema fails internally rather than silently
returning unvalidated JSON. No raw provider URL, response, ShippingInfo or PII.

## Shipment Customer assignment

`GET /api/customers` retains the existing Customer search contract. Shipment
list and detail retain `customerId` and add required nullable `customer`
with ID, code, name and status. Reads only join Customer data in the owner's
scope. Shipment history retains pagination-only query inputs.

The Search contract accepts optional exact `customerId` for Sharing. It selects visible shipments linked to that owner-scoped
Customer UUID, including inactive customers. A malformed or repeated UUID
parameter returns 400. A foreign or absent Customer UUID returns the same
empty list as an owned Customer with zero eligible shipments. The existing
Customer detail endpoint distinguishes those states for accepted selections.
`shipmentQ` requires `customerId`, is exclusive with `q`, and searches a
literal tracking code or product name. Normal owner-scoped pagination,
stable created-at/UUID ordering, no-store and the safe error envelope apply.
Sharing obtains eligible totals with an unsearched request and uses the
searched pagination total only for the preview. The broad quick search and the scoped preview use the same Search operation.

`POST /api/shipments/customer-assignment` receives a required Customer UUID,
1–100 unique Shipment UUIDs with required nullable `expectedCustomerId`,
and boolean `confirmReassignment`. HTTP 200 returns the target Customer,
aggregate counts and ordered ASSIGNED, REASSIGNED or UNCHANGED results.
The session and trusted Origin are required. Out-of-scope, missing or hidden
resources return 404. Inactive target, stale linkage or missing reassignment
confirmation return 409. Each batch is atomic, and unchanged roots retain
their original timestamps and updater. The snapshot checks current linkage
and does not detect an intervening change that reverted to the same value.

## Saved Filter Preferences — Retail

Filter Preferences use the current Workspace session policy. ADMIN and
OPERATOR can access only their own records. Administrative routes retain
their existing MFA requirements. Writes require a
trusted Origin. Responses use no-store. The response envelope for individual
reads and writes contains `preference`. List returns `preferences` and
`pagination`. The preference contains `id`, `feature`, `name`, `schemaVersion`,
`configuration`, `revision`, `createdAt` and `updatedAt`.

| Operation                             | Request                                                    | Success                      |
| ------------------------------------- | ---------------------------------------------------------- | ---------------------------- |
| `POST /api/filter-preferences`        | JSON `feature`, `name`, `configuration`                    | 201 with new preference      |
| `GET /api/filter-preferences`         | `feature=retail`, optional `page` and `pageSize`           | 200 with page                |
| `GET /api/filter-preferences/{id}`    | UUID path parameter                                        | 200 with preference          |
| `PUT /api/filter-preferences/{id}`    | JSON `expectedRevision`, `name`, `configuration`           | 200 with replaced preference |
| `DELETE /api/filter-preferences/{id}` | UUID path parameter and `expectedRevision` query parameter | 204 with empty body          |

`retail` is the only feature. Name is trimmed and contains 1–100 Unicode
code points. Duplicate names and configurations are valid. Each successful
POST creates a new ID and starts at revision 1. A matching PUT increments the
revision and updates the timestamp even if values are identical. The ID,
owner, feature, schema version and creation time are immutable. The largest
revision is 2,147,483,647. PUT at that revision returns 409. DELETE still
accepts a matching revision. List order is updated time descending, then ID
descending. Defaults are page 1 and size 20, with a maximum size of 100.

Example create body:

```json
{
  "feature": "retail",
  "name": "Kiện hàng chưa liên kết hôm nay",
  "configuration": {
    "quickFilter": "unlinked",
    "filters": [
      { "field": "originReceivedAt", "operator": "preset", "value": "today" }
    ]
  }
}
```

Configuration contains only optional `filters`, `quickFilter` and `q`.
`{}` is valid. Omitted keys remain omitted. The saved representation retains
date preset codes and validated wire values. Send the compact JSON encoding
of `configuration` as the complete Shipment Search request body. Search
resolves presets at execution time. Additional Search properties, including
`page`, `pageSize` and `stage`, consume the same request budget. Clients that
add properties must account for the size of the resulting request.

The API JSON parser caps the incoming body at 100 KiB (102,400 bytes).
Preference Create and Replace and Shipment Search return 413
`PAYLOAD_TOO_LARGE` for a body above this limit. Preference writes also cap
the compact UTF-8 serialization of `configuration` at 102,400 bytes. A parsed
write with an oversized configuration returns 400 `VALIDATION_ERROR`, even
when its incoming encoding fits. The write envelope, including name and
revision or feature, counts toward the transport limit.

Unknown keys, unsupported features, invalid UUIDs and invalid configuration
return 400. Invalid sessions return 401 and untrusted mutation origins return 403. Missing and foreign IDs return the same 404. Stale owned revisions
return 409 `REVISION_CONFLICT`. An unreadable, oversized or unsupported-version
stored row returns a safe 500 on Detail and on any List page containing that
row. A read leaves stored data intact. With the known ID and exact revision,
the owner can replace invalid or oversized v1 criteria with valid criteria.
An unsupported schema version prevents replacement. Exact-revision deletion
can remove those rows, including unsupported versions. A failed List can hide
the ID and revision needed for explicit recovery. Ambiguous mutation responses
require reading current records before the client decides whether to retry.
