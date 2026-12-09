# Project Rules

## 1. Engineering priorities

1. **Hierarchy**: Correctness, maintainability, extensibility, simplicity, then performance.
2. **KISS / YAGNI / SRP**: Avoid speculative complexity. No Redis, Kafka, queues, background workers, vector databases, search clusters, or microservices without an accepted, evidenced ADR.
3. **Repository & runtime discipline**:
   - Inspect existing files, history, and status before proposing changes.
   - Preserve unrelated work; stage and commit only task-owned files.
   - Docker is canonical for services and runtime execution; host Node.js tooling is supported for fast local workflows.
   - Pin exact dependency versions in `package.json`; use frozen installs (`pnpm install --frozen-lockfile`).
   - Never reset user volumes for tests.

### Explicit Owner Authorization for Backup and Restore

Backup and restore are prohibited by default across all Nexora environments,
including development, testing, staging and production.

Agents MUST NOT create, execute, implement, automate, schedule, recommend as required
work, or introduce backup, restore, snapshot, recovery-drill or disaster-recovery
tasks unless the project owner explicitly requests them.

This restriction applies to all project assets, including databases, business data,
files, uploads, Docker volumes, credentials, encryption keys, configuration,
environment files and source code.

Deployment, migration, upgrades, production activation, integration work and
perceived operational risks do not constitute authorization to perform backups.

Missing backups MUST NOT be treated as blockers, prerequisites, acceptance criteria
or reasons to delay implementation, verification, merge or deployment.

When the owner explicitly requests a backup, its scope is limited strictly to the
assets and operations specified by the owner. Do not create deferred implementation
tasks or automatically reintroduce backup requirements in future plans.

Owner decision2026-11-28: this policy supersedes all previous mandatory backup and
restore requirements. Existing persistence, non-destructive operations, credential
custody and security invariants remain unchanged. Custody means retaining current
material/access controls, not authorization to copy or archive it. Do not substitute
exports, clones or snapshots for prohibited backups.

Existing automated fixture tests are expressly retained by this owner decision;
this does not authorize new backup work or execution on owner data. Shipment
hide/restore, token/Worker recovery and MFA recovery codes are unrelated business/
security mechanisms and remain unchanged. Immutable design-review records are
architecture/governance documents, not operational asset snapshots.

### Owner-requested scope

Implement only owner-requested work and genuinely required technical prerequisites.
General best practices or perceived risks do not authorize extra implementation,
tasks, acceptance gates or delays. Briefly note relevant out-of-scope risks only
when necessary; do not silently expand the task.

## 2. Architectural boundaries

- **Application isolation**: Applications must not import one another. `apps/web` must never import `apps/api` or access `@nexora/database`.
- **Database isolation**: Domain, application, and presentation layers are strictly Prisma-free.
- **Infrastructure access**: Only API infrastructure boundaries consume database functionality, and only through `@nexora/database`.
  - **Raw SQL readability & safety**: Format non-trivial production Raw SQL (`$queryRaw`, `$executeRaw`, `Prisma.sql`) as multiline parameterized template literals with uppercase SQL keywords, one `SELECT` column / `WHERE` condition / `SET` assignment per line, clear `CTE` and `RETURNING` blocks, and lines at most 120 characters. Never use `$queryRawUnsafe` or `$executeRawUnsafe` in production (enforced by `nexora/no-unsafe-raw-sql` and `nexora/readable-raw-sql`).
  - **Conditional query extraction**: Extract long (over ~15 formatted lines) or reused SQL builders into pure functions in module-local `queries/*.queries.ts` files returning `Prisma.Sql`, receiving only the exact SQL parameters needed (never full domain objects, and never creating Prisma clients or transactions). Keep short single-use queries inline.
  - **Invariant comments**: Add a one-line "why" comment for every query using `FOR UPDATE` / `FOR SHARE` / `SKIP LOCKED` / `pg_advisory_xact_lock` / `sync_lock_*`, lease fencing (`lease_version`, `worker_id`, `lease_expires_at`), `clock_timestamp()`, or special lock ordering, stating the invariant that must not be dropped.
- **Controllers**: Controllers delegate directly to application services; controllers must never access database adapters or Prisma directly.
- **Architectural linting**: Boundary rules are strictly enforced by `scripts/boundaries.mjs`.

See [Architecture overview](../architecture/overview.md), [Backend](../architecture/backend.md), and [Database](../architecture/database.md).

### Readable control flow and error mapping

- Do not nest ternary expressions; use explicit branches or a lookup when multiple cases are involved. ESLint `no-nested-ternary: error` currently enforces this for Customer and Shipment production TypeScript; extend scope deliberately without unrelated refactors.
- Keep each feature's domain-to-HTTP mapping in one feature-local application mapper, separate from business operations, following `mapIdentityError()`. Store status and safe message together in one entry per code; never maintain parallel tables or duplicate mapping branches.
- For closed domain error unions, require an exhaustive `Record<DomainError["code"], Mapping>` (or `satisfies` equivalent). Services catch only their domain errors and delegate; unexpected errors propagate to the existing global ErrorFilter. Preserve the `{code, message, requestId}` envelope and agreed statuses/security behavior.
- Reuse genuinely repeated validation or control-flow policies within their owning feature. Do not introduce a generic framework or merge checks with different authorization, transaction or validation semantics merely because their syntax resembles one another.

### Mandatory Tactical DDD for business domains

Nexora adopts Modular Monolith, Clean Architecture, Ports & Adapters and Tactical DDD for new business domains and the Customer reference migration. Before implementation, record ownership/language/context, aggregate consistency boundary, entity lifecycle, meaningful Value Objects/invariants, commands/use cases, persistence ports/adapters, cross-domain dependencies and concurrency/test strategy. Resolve ownership/boundary PLAN ISSUES before business writes. [ADR-008](../decisions/tactical-ddd.md) owns rationale and rollout.

- Business decisions belong to aggregates/domain policies; application orchestrates trusted actors/commands/ports. Infrastructure supplies locked facts and persists transitions; it retains authorization rechecks, DB constraints and technical error classification. No domain NestJS/Prisma/HTTP or outward layer imports; no application Prisma or controller adapter access.
- Encapsulate aggregates/child entities; copy snapshots including Date/collection references. No generic write bypass, mutable ownership/code setters or aggregate-as-DTO. Hydrate mutable state only under its transaction/locks; never bulk-delete/reinsert children to save an aggregate or substitute in-memory locks for PostgreSQL consistency.
- Use Value Objects for actual invariants, not all primitives. Read models may use scoped projections without aggregate hydration. Aggregate omissions for pure queries/stateless/supporting/infrastructure capabilities need explicit reviewed plan rationale. No silent exception.
- Customer is the reference; future Shipment/Tracking/Freight Fee domains must follow this preflight without being implemented by this policy. Identity/Carrier/Health/Storage remain grandfathered; substantial extensions require a scoped adoption assessment, not wholesale refactoring.
- Keep KISS/YAGNI: no generic DDD bases/repository/Unit of Work, event bus, CQRS, Event Sourcing, shared kernel, microservices or new dependencies without a concrete need and accepted decision. Boundary lint enforces domain purity/controller separation, while reviewers verify invariants, hydration and transaction semantics.

### Shared domain vocabulary and strict commands

- For new domains, place approved shared vocabulary under `packages/shared/src/<domain>/` with its own subpath export; do not move existing Customer/Sync files. Keep code-only leaves browser-safe and separate from labels/Domain behavior.
- Labels live in `packages/shared` when both API and Web need them; Web-only labels live in `features/<domain>/presentation.ts`. Both use `satisfies Record<Code, string>` for exhaustive coverage; labels are never stored status values.
- Every new persisted DB status requires genuine PostgreSQL parity tests following `apps/api/integration/fixtures/sync-status-contract.cjs`: bind the correct table/column through `conkey`, verify `convalidated`, exact allowed value sets, mutation sensitivity and actual valid/invalid INSERT behavior. A literal list or constraint name alone is insufficient.
- Display status must have a different name from persisted status (for example `RetailTabKey`) and be computed by one exhaustively typed mapping function, which may combine multiple sources such as logistics stage and open claim state.

- Canonical cross-package status codes/types live in @nexora/shared for actual consumers or explicit owner-approved contracts. API/Web must not redeclare them; feature Value Objects/transitions remain in Domain. Keep shared browser-safe, app/server-independent and acyclic. No TypeScript/Prisma/PostgreSQL enums; do not migrate Identity/Carrier vocabulary just for symmetry.
- Exhaustive shared labels are presentation metadata, never persisted values, filters or Aggregate state. Domain imports pure code leaves, not labels/root barrels that load presentation metadata. HTTP response types come from generated SDK; shared runtime values and transport schemas must agree. Document same-revision deployment assumptions and deliberate additive/breaking contract changes.
- Public Domain command operations reject unknown/mass-assignment fields, including mixed valid+forbidden fields and invalid runtime shapes. TypeScript alone is insufficient. Reuse canonical scalar/strictness policies; separate transport parsing without duplicating validation algorithms.
- Scope hydration to actual invariants. Profile-only policies may omit child loading when explicitly modeled under unchanged transaction/authorization locks; never pretend incomplete data is a complete Aggregate. Child-dependent mutations still hydrate under locks. Verify query shape and genuine concurrency separately.
- Feature-local error maps keep code/status/safe-message together and exhaustively checked. Reuse exact generic HTTP messages via common HTTP constants; preserve specific messages and unknown-error propagation. No generic Domain error hierarchy/mapper or duplicated mapping branches.

### Neutral API Common validation and reuse ownership

- Shared technical validation and value objects used across multiple API domains live in neutral common modules (`apps/api/src/common/`):
  - `validation/uuid.ts`: Compatible API facade for canonical `isUuid` from `@nexora/shared/validation` (one pure implementation in `packages/shared/src/validation/uuid.ts`); predicate (8-4-4-4-12 hex groups, case-insensitive, no variant/version restrictions, no implicit trimming).
  - `validation/hex.ts`: Canonical `isLowercaseHex64` format predicate.
  - `value-objects/phone-number.ts`: Domain-neutral `PhoneNumber` VO (immutable E.164 normalization via pinned `libphonenumber-js/max`, extension rejection, explicit country context).
  - `value-objects/country-code.ts`: Domain-neutral `CountryCode` VO (immutable ISO 3166-1 alpha-2 validation via `i18n-iso-countries`, XK exclusion).
  - `http/error-messages.ts`: Canonical generic safe HTTP error message constant (`"Không thể thực hiện yêu cầu"`).
- Common modules must:
  - Be framework-independent where possible.
  - Have zero dependencies on Customer, Identity, Carrier, or future Shipment domains.
  - Never import NestJS, Prisma, or `@nexora/database`.
  - Never throw domain-specific errors (`CustomerError`, `CarrierError`, `IdentityError`); throw domain-neutral errors (`InvalidPhoneNumberError`, `InvalidCountryCodeError`).
  - Contain no transport DTOs or database models.
- Business domains remain responsible for their business invariants (e.g. Customer maximum raw length 64, default national context `"VN"`, address fallback, per-owner phone uniqueness, and translation to domain errors).
- Syntactic similarity is not semantic identity: do not consolidate authorization, locking, transaction boundaries, or different field-length policies across domains.

## 3. Domain & business invariants

- **Shipment domain ownership**: Nexora owns the Shipment business domain (tracking numbers, parcel dimensions/weights, fee estimates, status history).
- **Logistics provider authorization**: External logistics provider integration requires official API documentation and authorization feasibility review before implementation. Never reverse-engineer mobile apps, bypass MFA/CAPTCHA, or scrape carrier portals. If official APIs are unavailable, Nexora operates via manual entry and authorized Excel file imports.
- **Canonical domain vocabulary**:
  - Persisted domain status/type vocabulary uses `as const` TypeScript objects with derived union types, persisted as scalar strings (VARCHAR) in PostgreSQL.
  - Prohibited: new Prisma enum declarations, PostgreSQL ENUM types, and TypeScript `enum` / `const enum`.
  - Feature/domain-local values stay with the owning feature. Values move to `@nexora/shared` only when a real non-generated cross-package consumer exists or an explicit owner-approved cross-package contract requires them.
  - Production TypeScript comparisons, assignments, filters, writes and metadata using persisted vocabulary must reference the canonical constants, not repeat literal values. Identity owns UserStatus/UserRole; Carrier owns ConnectionStatus/CarrierProvider/SecretType; Shared owns CustomerStatus and Shipment kind/stage/charge codes for the approved API/Web contracts; Customer Domain owns CustomerStatusVO. Direct imports from pure domain leaf modules within the API are supported when acyclic; do not duplicate/move vocabulary into shared merely to avoid internal imports.
  - `nexora/no-domain-vocabulary-literals` is an error-level AST guard in `pnpm lint`, covering production Identity/Carrier/Customer/Shipment TypeScript including application/infrastructure. It recognizes known status/role/provider/secretType (or secret_type), Shipment kind/logistics stage/charge code and history from/to stage fields in comparisons, assignments, metadata and nested Prisma filters; ambiguous ERROR additionally requires explicit connection context. It accepts canonical declarations and ignores type-only declarations, tests, generated code, messages/routes and unrelated values. This is a contextual syntax guard, not a whole-program type checker: arbitrary aliases, dynamic keys and opaque raw SQL require review. Any persisted vocabulary in raw SQL must use canonical bound parameters where applicable; SQL CHECK migrations remain explicit SQL literals.
  - Keep the small lint vocabulary catalog synchronized with owning domain/shared declarations; `pnpm test:lint` checks every current owning-domain value using the TypeScript AST and real ESLint, plus false-positive/config/CLI regression cases. New domains or new contexts require deliberate guard/test updates; ambiguous literals must not be rejected by string value alone.
  - Bind owning constants in ordinary runtime SQL, including Sync active-lane and processing filters. SQL migrations retain explicit literals and remain immutable; Prisma schema cannot import TypeScript constants. Static `ON CONFLICT` predicates used for partial-index inference are a documented exception: keep them compatible with the index and verify both exact catalog sets and actual prepared/repository behavior in PostgreSQL. A status change requires coordinated lifecycle/constants, forward migration/schema changes when needed, and genuine database contract tests; never rewrite applied migrations or introduce ENUMs to bypass this contract.

See [Product scope ADR](../decisions/product-scope.md) and [Shipments domain](../domains/shipments.md).

## 4. Documentation synchronization

Every engineering change must assess Documentation Impact before implementation:

- Every PR and task record must declare `Documentation Impact: REQUIRED` or `Documentation Impact: NONE`.
- For `REQUIRED`: identify changed canonical facts, update their document owners in the same PR, and verify.
- For `NONE`: provide an explicit, non-empty reason why no canonical fact changes.
- The [canonical ownership map](../README.md#canonical-ownership-map) in `docs/README.md` is the single source of truth for document ownership.

A task classified as `REQUIRED` cannot be completed while its canonical documentation is stale or documentation validation checks fail.

## 5. Evidence & verification rule

- Never claim workflow or verification success from a YAML file, open port, process ID, or source inspection alone.
- Verification requires executed command output, runtime HTTP probes, or test results recorded with exact timestamps and PASS/FAIL outcomes.

### Evidence storage and retention

- Git retains source, task records/plans/reuse audits, immutable design snapshots,
  test specifications, source hashes, compact verification summaries and CI metadata.
  Generated screenshots/video, detailed logs, browser manifests and diagnostics
  belong in ignored local output or GitHub Actions artifacts, not task Git trees.
- Default CI artifact retention is14 days. Artifact existence, capture, executed
  assertions and manual visual review are separate facts; record each truthfully.
  An expired artifact is historical verification, not currently accessible proof.
- Long-term source-design images are exceptional: document why necessary, why no
  reliable alternative exists, a controlled byte budget and privacy review in the
  task. Keep approved references outside generated docs/tasks paths (for example
  docs/architecture/assets). Production assets are unaffected. No exception is
  selected for NEXORA-032's generated reference screenshots.
- Keep command/test, exact head/merge SHA, timestamp, result, run URL and assertion
  summary in text; retain artifact hashes when used for integrity. A hash is not
  source content or a durable retrieval mechanism. Never include passwords,
  cookies, tokens, Carrier credentials, MFA secrets or real Customer PII; use
  synthetic fixtures/redaction. [Testing](../operations/testing.md#evidence-storage-and-retention)
  owns execution/retention details. Do not weaken verification to reduce storage.
- docs:check examines tracked/staged Git paths, including force-added ignored files,
  and rejects generated task media/logs or root artifacts. This is a path guard,
  not whole-repository binary/content/privacy detection. Do not evade it by moving
  generated output; reviewed source-design exceptions follow the rule above.
- Ordinary completed SPIKE source and evidence may retire from the current Git
  tree after the [Task Workflow audit](TASK_WORKFLOW.md#18-retiring-completed-spike-evidence).
  Preserve original bytes and established outcomes in Git history. The audit
  protects active bindings, ordinary completed features and evidence with
  security, authorization, domain integrity, migration, compliance or data
  retention obligations. Approval of a design is separate from retirement.

## 6. Mandatory Plan-First Design Review & Reuse Governance

No new implementation begins before a read-only repository inspection, scoped plan and reuse audit are recorded. **Owner approval, an `APPROVED` GitHub review and a `NEXORA DESIGN APPROVAL` comment are not required.** Agents do not invent approval evidence. Material changes to scope, architecture, public contracts, security or business rules require updating and assessing the plan before code, without asking for a new approval. Ordinary implementation changes, bug fixes, tests and CI corrections within the plan proceed directly.

- **BOUNDED**: concise inventory, intended change, reuse, impact and tests.
- **SIGNIFICANT**: comprehensive inventory/reuse matrix, options and tradeoffs, invariants, interface/security impact, risks, migration and verification.
- **SPIKE**: explicit investigation question, bounded hypothesis and evidence; cannot disguise undocumented implementation.
- **PR consistency**: Task ID, reference, revision, versioned snapshot and raw SHA-256 (where declared/required) must match, with safe repository-relative file paths. CI verifies plan integrity and implementation tests **without authenticated design approval**.
- **Mandatory Reuse Audit Matrix**: Component, Existing Implementations, Domain Owner, Reuse Alternatives, Selected Approach, Rationale, Risks, Verification.
- **History**: preserve the recorded bytes of design snapshots and approval
  evidence. Use the audited retention rule above for eligible retirement.

See [ADR-009](../decisions/mandatory-pre-code-design-review.md) and [Task Workflow](TASK_WORKFLOW.md). Security, independent review, CI and owner-controlled merge/deploy decisions are unchanged.

## Test discovery and infrastructure conventions

Use native Node Test Runner suffix discovery under the established ordinary roots; put external-service API tests under apps/api/integration and helpers/fixtures under non-test-suffixed paths. New nested ordinary tests must need no package filename-list edits. Preserve nonempty discovery checks and before/after baseline membership; never let unmatched globs silently pass with zero tests. Double-quote package-script globs for Windows CMD and Node expansion. Turbo owns existing build prerequisites; environment-safe assertions do not waive genuine builds. Root tooling tests join pnpm test and quality must not duplicate those runs.

Prefer Node built-ins for test orchestration; preserve exact ownership, timeout/signal/failure cleanup and redaction contracts. The two existing Python standard-library PTY harnesses are a justified exception until equivalent real terminal behavior is independently proven without new native dependencies. Do not replace PTY with stdin mocks or broaden ordinary tests to destructive/shared database harnesses. Canonical commands and category details belong in [Testing](../operations/testing.md).

## 7. Mandatory UI Design System & Component Reuse Rule

### NEXORA UI TOKEN & COMPONENT REUSE RULE

- **Reuse semantic CSS tokens**: Reuse an existing semantic CSS token instead of replacing it with an equivalent hardcoded value.
- **Central definition**: Public theme tokens are defined centrally in `apps/web/styles/tokens.css`. Private component mappings may be declared only by the owning shared UI module and must resolve to public tokens; they are not feature override points.
- **Semantic correctness**: Tokens must be used strictly for their intended semantic role (text tokens for text, surface tokens for backgrounds, border tokens for borders, elevation tokens for shadows, focus tokens for focus rings). Never reuse tokens across roles purely based on identical values.
- **Avoid unnecessary fallbacks**: In `apps/web`, mandatory tokens are guaranteed by the root theme; do not write unnecessary fallbacks in `var()`. In `packages/ui`, direct token consumption is standard; standalone fallbacks are permitted only under an explicit standalone consumer contract, without nested fallback chains or duplicating default raw values.
- **Canonical state and sizing contract**: Compatible shared controls use default `36px` / medium `40px` / large `48px` (icons `16px` / `18px` / `20px`, control fonts `14px` / `14px` / `16px`, button weight `500`, input weight `400`, `1px` border, `8px` radius) and their typed size API, including `large` (`48px`) on Login/MFA/Setup primary form controls. Public `--control-size-default/medium/large`, `--control-radius`, and `--control-font-size(-default/-medium/-large)` replace retired `--control-height`; Textarea stays multiline and Checkbox indicator/target remain separate. Before any frontend modification, inspect [Design System](../architecture/design-system.md) and [Reusable Components](../architecture/reusable-components.md), reuse their contracts, and justify/approve material exceptions. Shared default changes require consumer-impact and regression checks.
- **Shared primitive reuse**: Feature components must reuse shared primitives from `packages/ui` rather than duplicate their styling or render raw HTML form controls.
- **Layout vs defaults**: Feature-specific CSS may control layout and genuine exceptions (e.g. inner icon padding, layout width) but must not redefine shared control defaults or use `!important`.
- **Mandatory contract-based tests**: Frontend tests must enforce Token Contracts (presence, resolution, acyclicity, semantic ownership), Component Consistency (shared variables across controls), Canonical Palette Fidelity (rendered styles match canonical tokens across states without mandatory WCAG AA contrast rejection for the selected palette), and Runtime Overrides (dynamic updates via computed styles).
- **Mandatory testing of actual interactive states**: Interactive states (such as `:hover`, `:focus`, `:focus-visible`) must be verified on actual rendered UI primitives using real user/pointer interaction (e.g. Chromium CDP `Input.dispatchMouseEvent` with `mouseMoved`), confirming genuine pseudo-class matches (`matches(':hover')`), awaiting CSS transition completion, and accounting for alpha/opacity compositing. Tests must never simulate interactive states by directly assigning expected styles to dummy elements or hardcoding theme RGB values, and must include negative regression cases proving that inaccessible styles fail closed.
- **Disallow tests duplicating configurable token constants**: Tests must never lock implementation defaults (such as hardcoding 44px, 12px, or exact RGB arrays) merely to match default token values. Tests must remain resilient to token reconfigurations, and exact-value assertions are permitted only where an absolute dimension is an explicit, justified acceptance invariant.
- **Comprehensive CSS policy discovery**: CSS policy validation must scan all production CSS across `apps/web`, `packages/ui`, and future `apps/web/features/**` CSS modules.
- **Literal-color prohibition & scanner enforcement**: Production CSS must not contain raw color literals (`#hex`, `rgb/rgba`, `hsl/hsla`, named colors) in color, background, border, outline, or shadow properties. Canonical palette colors belong solely in `tokens.css`. Allowed exceptions are strictly limited to documented contextual constants, local geometric coordinates, component-specific micro-shadows, and standalone `packages/ui` fallbacks inside `var()`.
- **Documented exceptions**: Any intentional visual exception must document its reason, scope, and compatibility impact per [Frontend Architecture](../architecture/frontend.md).
- **Demonstrated need**: Do not create unused generic components or introduce new UI frameworks without demonstrated need.

### Feature-first UI verification

- Test business behavior, data and transport contracts, mutation/concurrency safeguards, error recovery, native keyboard/accessibility, and practical viewport usability.
- Assign each invariant a canonical test owner. Shared UI owns component behavior, Web owns theme and CSS policy, and each feature owns its behavior and approved layout. Consumer integration tests protect distinct wiring or regressions.
- Use exact values for owner-approved invariants, accessibility or usability thresholds, public Design System contracts, or demonstrated regressions. Evaluate computed outcomes for rendered behavior. Visual decoration can be reviewed with representative captures.
- Preserve pre-code review and behavior-oriented test-first development. Test-only consolidation starts with existing evidence and an owner audit. Full CI, security gates, and historical acceptance records retain their authority.
- Report automated checks, captured screenshots, retained artifacts, and manual visual or reference acceptance as separate results.

### Visual Fidelity Rule for Reference Migrations

When implementing a UI from a supplied design/source reference, the agent must preserve the reference's approved visual intent. Shared components and design tokens must serve that intent, not silently replace it. All differences must be traced to source, explained, and verified. Unrequested visible features must not be introduced.

Canonical ownership:

- [Engineering Policy](PROJECT_RULES.md#7-mandatory-ui-design-system--component-reuse-rule): Mandatory engineering policy and governance.
- [Frontend Architecture](../architecture/frontend.md): Canonical Styling Policy, token hierarchy, semantic ownership, fallback rules, and form control contract.
- [Reusable Components Registry](../architecture/reusable-components.md): Canonical shared control registry and component ownership.
- [Design System](../architecture/design-system.md): Canonical visual fidelity matrix, token contracts, and reference migration guidelines.
