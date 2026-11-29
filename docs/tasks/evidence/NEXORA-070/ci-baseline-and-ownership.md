# NEXORA-070 CI v2 — baseline and verification ownership

Captured2026-11-29 by read-only GitHub API and source inspection, before CI v2.
Times are seconds; elapsed means created_at through final job completion, queue
means first job start minus created_at, runner consumption sums job start/end.
Workflow bookkeeping updated_at can lag final job completion by about one second.
These are individual historical samples, not final candidate measurements/percentiles.

| Run / source / job / attempt                                                                                                      | Result | Elapsed | Queue | Runner seconds |
| --------------------------------------------------------------------------------------------------------------------------------- | ------ | ------: | ----: | -------------: |
| [46223036515](https://github.com/dinhphuquy2k1/nexora/actions/runs/46223036515), e5baf1b, job141221798487, attempt1               | PASS   |    1263 |     2 |           1261 |
| [46226413100](https://github.com/dinhphuquy2k1/nexora/actions/runs/46226413100), c82b22e, merge3250e8b, job141232378220, attempt1 | FAIL   |    1301 |     2 |           1299 |
| [46226413048](https://github.com/dinhphuquy2k1/nexora/actions/runs/46226413048), c82b22e, merge3250e8b, job141232377668, attempt1 | PASS   |     298 |     2 |            296 |
| [46226413084](https://github.com/dinhphuquy2k1/nexora/actions/runs/46226413084), c82b22e, job141232377785, attempt1               | PASS   |      16 |     2 |             14 |

Successful Foundation began04:02:42Z and final job ended04:23:45Z. Baseline failed
Foundation began04:48:42Z and final job ended05:10:23Z. Actual source SHAs:
`e5baf1b012f50b86b0a79f646116e713f847c6bc` and
`c82b22e0d903772426eb5dc2b33083378deb50d2`; failed checkout
`3250e8b807afcccdc21b75f28126dfe4dc892098`.

| Foundation phase                    | Successful baseline | Failed baseline |
| ----------------------------------- | ------------------: | --------------: |
| Docker quality/migrated integration |                 524 |             580 |
| Pager/filter browser                |                  41 |              34 |
| Stop development                    |                   5 |               6 |
| Release build/runtime/TTY/browser   |                 343 |             360 |
| HTTPS/ingress                       |                  94 |              97 |
| DB/storage persistence              |                  55 |              59 |
| Development HMR/drift               |                 178 |      133 (FAIL) |

The single-runner critical path is the whole ordered chain. Historical inner
install/Prisma/TypeScript/Next/unit/integration/migration timings are NOT OBSERVED as
separate phases here; no guessed breakdown or cache hit claim. Sync sample separates
frozen install7s, prerequisite9s, policy1s, adapter2s, Sync PostgreSQL109s, Uniship
PostgreSQL138s. Preflight job14s remains independently required.

At05:09:44Z failed baseline expected200/actual500 on
RESTART_EXISTING_MFA_SESSION; API listener absent, Web live/ready500 at cleanup,
all six restart-isolation checks true. Root cause remains unconfirmed. Preserve
both older session200/500 and Origin403/500 histories in completed069/PR70; no
claim the same root cause or permanent fix. No blind rerun.

## Canonical execution inventory and duplication assessment

| Command / suite                                                                   | Environment and prerequisites                                                                                | CI v2 owner                                            | Purpose and duplication decision                                                                                    |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| pnpm preflight:check; test:preflight                                              | Pinned host Node; task/PR snapshot binding                                                                   | Preflight; canonical Docker quality; fast static tests | Fast governance and full standalone quality both retained                                                           |
| pnpm format:check; lint; test:lint; docs:check; test:docs                         | Frozen host graph for fast feedback; Docker graph for canonical quality                                      | Fast static; development quality                       | Independent feedback purpose; no claimed removed test execution                                                     |
| pnpm typecheck; test; contracts:check; build                                      | Canonical package quality script; Docker shared dependencies; genuine Prisma                                 | Development quality                                    | ci-quality reads unchanged canonical command sequence; Turbo within-run hits are distinct from duplicate invocation |
| scripts/\*_/_.test.mjs and workspace test globs                                   | Existing discovery before actual Node test suites; compiled prerequisites                                    | Canonical pnpm test                                    | Discovery unchanged; new CI tests included automatically                                                            |
| apps/api/integration/\*_/_.test.cjs via pnpm test:integration                     | Canonical migrated disposable PostgreSQL and restricted signed runtime fixtures, STORAGE_ROOT where required | Development quality                                    | Genuine migrations/roles/fencing/authorization remain; no unsigned result promoted to signed proof                  |
| database test:migrations; provision-cluster-smoke; dev-cleanup-smoke              | Owned disposable cluster, canonical launcher/roles                                                           | Development quality                                    | Upgrade/repeat/drift, runtime permissions, cleanup assertions retained                                              |
| Sync/Shipment reconciliation policy and Uniship runtime/rate tests                | Host prerequisite API build, no live provider                                                                | Sync Targeted and canonical Docker unit suite          | Fast domain feedback plus canonical Docker verification retained                                                    |
| sync-integration; sync-observation; uniship-shipment; uniship-runtime integration | Genuine signed disposable PostgreSQL, runtime-password file, STORAGE_ROOT; original launcher                 | Sync Targeted and canonical integration                | Host/Docker environments differ; do not remove as redundant                                                         |
| build-retail-fixture three entries; pager-filter-browser-checks --acceptance      | Quality prepares Retail/Carrier/Pager artifacts; actual host Chromium required                               | Development lane                                       | Exact producer-before-consumer graph retained                                                                       |
| build-retail-fixture Retail/Carrier; runtime-smoke                                | Independent release host frozen graph plus shared build; exact release images loaded locally                 | Release lane                                           | Two independent fixture builds are required cross-runner isolation, not a cache substitute for tests                |
| browser-login and Customer/Retail/Account/Carrier helpers                         | Runtime provisioned private enrolled fixture and actual Chromium                                             | Release runtime                                        | M1/M2/M3/account/carrier artifacts owned here,14-day retention                                                      |
| public-https-smoke, data-smoke                                                    | Same runner's canonical release images; script-owned fresh projects/certs/volumes                            | Release lane                                           | HTTPS7-day projected diagnostics, persistence, retained existing disposable backup/restore tests; no owner assets   |
| dev-smoke                                                                         | Dev images and private project after quality stack down; shared-dist writers controlled                      | Development lane                                       | HMR/drift/actual child ENV/MFA/Origin/Host and F06 isolation preserved                                              |
| Original full ordered chain via workflow_call                                     | Single runner, nonempty trial suffix or sequential input                                                     | Optional E3 only                                       | Not equivalent to parallel mode; no experiment enabled or benchmark stress trials run                               |

## Measurement and remaining proof

New CI_PHASE_TIMING rows split canonical quality commands, integration/migration,
fixture, image build, Pager/runtime/HTTPS/data/development. GitHub step timestamps
cover cache restore/save, install, upload, setup and cleanup. Summaries distinguish
native outcomes from artifact existence and unavailable test counts.

Actual cache cold/warm, source/lock/schema/shared/build-ENV invalidation and final
wall-clock/runner cost must be assessed from current hosted results. Graph-parity
and policy tests alone do not establish BuildKit cache hits or performance. Local
root/service verification is NOT RUN due small disk/missing images, no owner cleanup.

Repository rulesets query returned empty; branch protection GET403. Required
settings NOT VERIFIED, existing docker-foundation context retained. Advisory change
planning never activates selective mandatory skips. Final run receipts belong in
PR70 description after exact-source CI, without another evidence-only commit.
