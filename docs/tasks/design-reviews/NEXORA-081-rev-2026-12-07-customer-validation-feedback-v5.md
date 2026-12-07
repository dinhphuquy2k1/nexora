# NEXORA-081 · Customer Create validation feedback v5

## 1. Task identification

Task ID: NEXORA-081
Classification: SIGNIFICANT
Plan revision: rev-2026-12-07-customer-validation-feedback-v5
Reviewed baseline: b6c22e150bc3e8380080245bac992cfbe46fde71
Documentation Impact: REQUIRED

## 2. Requirements and scope

A rejected Create command identifies every independently invalid public field in one response when its shape is safe. The user can see and correct the issues in the existing drawer, with the draft, both submit intents and single-write protections intact. The affected public boundary is `POST /api/customers` HTTP 400. Edit, addresses, Retail, authorization, transaction policy, palette, drawer geometry and persistence remain outside the change.

## 3. Canonical owners

ADR-008 and ADR-009 govern boundaries and review. Customer Domain owns normalization and recipient fallback. API Contract owns envelope and SDK generation. Frontend Architecture and Design System own native forms, tokens and accessibility. Testing owns real Nest/PostgreSQL and authenticated Chromium evidence.

## 4. Existing code and search

Inspected Customer Domain command, value objects and aggregate entry points, application input/service/error, common phone/country and shared bounded text, global HTTP filter, Customer controller/DTO and SDK responses. In Web, traced API, error mapper, draft serializers, profile/address fields, drawer, mutation/settlement and feedback. Searched `normalizeProfilePatch`, `normalizeAddressCreate`, `CustomerApiError`, `ApiErrorDto`, `aria-describedby`, `CUSTOMER_PHONE_EXISTS` and relevant tests.

## 5. Reuse and design audit

| Component                              | Existing implementations                                                                           | Domain owner                            | Reuse alternatives                                                          | Selected approach                                                                                                                               | Rationale                                                               | Risks                                                  | Verification                                                   |
| -------------------------------------- | -------------------------------------------------------------------------------------------------- | --------------------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------ | -------------------------------------------------------------- |
| Create command                         | `customer.input.ts`, `customer-command.ts`, `customer.value-objects.ts`                            | Customer Domain and application command | Add a second validator; reuse existing normalizers                          | Strict shape first, collect expected scalar issues only for Create through the existing field parsers                                           | Independent field errors with one authority for validity                | Partial normalized values reaching writes              | Test no port invocation and genuine DB zero writes             |
| Public issue vocabulary and projection | `http.ts`, Customer error mapper, `ApiErrorDto`, shared validation exports                         | Customer contract and HTTP boundary     | Per-field top-level codes; arbitrary exception metadata; typed additive DTO | Shared pure allowlist and bounded projection, explicit Customer Create exception, optional issues DTO on Create 400 only                        | Legacy readers retain envelope, filter never spreads arbitrary metadata | Unexpected paths, raw values, spoofed exceptions       | Nest HTTP shape, negatives, OpenAPI and generated SDK          |
| Form and feedback                      | `CustomerDrawers.tsx`, profile/address fields, shared UI, `useCustomerMutation.ts`, `Feedback.tsx` | Customer Web                            | Browser phone parsing; generic toast; inline on authoritative 400           | Read allowlist, map static Vietnamese copy, use associated field help and one short summary, focus first invalid control inside scrollable body | Preserve native submission and give actionable feedback                 | Stale errors, duplicate announcements, clipped content | Current SSR and authenticated browser harness                  |
| Write and read recovery                | Customer service/port and `mutation-policy.ts`                                                     | Existing Customer ownership             | Handle validation in new mutation controller; reuse existing run            | Continue confirmed rejection handling, suppress toast only when the Create drawer can show field issues                                         | No new flow can accidentally repeat a write                             | Incorrect unlock or hidden legacy feedback             | Existing mutation tests, valid retry and duplicate POST counts |

## 6. Alternatives

Top-level field-specific error codes could preserve a three-field shape but identify only one independent failure and change the existing code. A generic error details bag offers broader extensibility but increases exposure and scope. The selected additive structured issues keep `VALIDATION_ERROR`, one issue per public field, and an indication users can act on.

## 7. Selected design and DDD

Strictly check top-level and nested allowlists before collecting. Malformed containers, unknown keys and mass-assignment fields have a generic rejection. Reuse Customer scalar field normalizers and their canonical PhoneNumber, CountryCode, Zod email and bounded-text primitives. Only expected validation failures are aggregated. Collect in form order and reject before calling the port. Keep optional recipient fields and independent fallback, default VN, accepted international phones and free-form bounded names. The Aggregate still owns applying valid commands and initial address cardinality.

## 8. Security, concurrency and performance

Authorization still precedes command parsing. Public issue payload contains only allowed field and reason literals, at most nine, with a server-generated request ID. Neither raw strings nor exception properties travel through the added projection. Unknown and malformed errors keep safe fallback. Processing is bounded; rejection reaches no persistence, lock or hydration. Existing owner scoped uniqueness and atomic writes retain their established locks and constraints.

## 9. Compatibility

Only Create 400 permits optional `issues`; `code`, `message`, `requestId`, and statuses retain their types and meaning. Document and regenerate the dedicated DTO/SDK projection. Browser accepts recognized fields and reasons only; missing/malformed data use existing safe behavior. No schema migration, legacy hydration change, new dependency, API surface beyond Create 400, or UI redesign.

## 10. Test-first verification

Start with the reported payload and prove both invalid phones plus no write. Add genuine Nest/PostgreSQL assertions for request identity, unchanged non-Create envelopes, shape admission, independent validation, international/VN/fallback and constraints. Extend Customer mapping/SSR and existing authenticated browser: native field semantics, two inline messages, summary, focus, retained draft, clear-on-edit, confirmed rejection, valid retry and one POST per activation. Exercise present shared and other drawer regressions. Regenerate and check contracts, then run pinned quality and exact-source Preflight/Foundation.

## 11. Plan readiness and governance

Recorded 2026-12-07 using the latest owner request and the checked v4 baseline. v3/v4 are immutable. Publish plan binding in active task and PR metadata. Execution evidence lives in the task and PR.

## 12. Unresolved plan issues

NONE. Independent review and manual acceptance are separate evidence.
