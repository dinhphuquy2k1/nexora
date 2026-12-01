# NEXORA-073 — Replay integration remediation

Task ID: NEXORA-073
Classification: SIGNIFICANT
Plan revision: rev-2026-12-01-replay-integration-remediation-v4
Reviewed baseline: ae006dfbe559de1a6d6c11b0b7e087a71d310607
Reviewed PR HEAD: e244ffe551ec9a78d8612b1f82f88d624fe21c7f
Documentation Impact: REQUIRED

The previous ordinary integration failed before business assertions because the
standalone fixture handed the Worker an admin URL. The same fixture constructed
credentials with an incompatible AAD and bypassed the multi-phase Worker loop.
Replay will run after signed cluster verification and inside the composed fixture
lifecycle using a separate synthetic connection. External live gates remain open.

| Component      | Existing implementations                                      | Domain owner   | Reuse alternatives                       | Selected approach              | Rationale                                   | Risks                                        | Verification                       |
| -------------- | ------------------------------------------------------------- | -------------- | ---------------------------------------- | ------------------------------ | ------------------------------------------- | -------------------------------------------- | ---------------------------------- |
| Database       | uniship-runtime-integration.test.cjs signed role provisioning | Database tests | Separate cluster or existing parent      | Existing parent                | Restricted roles and owned lifecycle        | Ordinary context has no signed authorization | Signed launcher                    |
| Runtime        | fixtures/uniship-runtime-composed.cjs Nest API and Worker     | API and Sync   | Direct executor or actual runtime        | Actual composed lifecycle      | Terminal Worker jobs and HTTP authorization | Shared time budget                           | Signed replay                      |
| Credentials    | composed fixture Carrier Connect and token mock               | Carrier        | Handcrafted ciphertext or Connect        | Connect                        | Preserve scope, lifecycle and AAD           | Unexpected reconnect                         | Token and account assertions       |
| Replay data    | acceptance-v3.test.cjs builders                               | Testing        | Duplicate builders or shared test helper | Shared helper                  | One deterministic replay dataset            | Identifier provenance                        | Fixture scanner and content review |
| Reconciliation | Composed runtime frozen policy reset                          | Shipment       | New repository or restart composition    | Restart both composed contexts | Preserve homogeneous policy and durable DB  | Hidden visibility and baseline               | 20/500/1000 scenario assertions    |
| Cleanup        | Existing composed fixture shutdown                            | Testing        | Ad hoc cleanup or existing owner         | Existing owner                 | Releases both contexts, HTTP and storage    | Partial initialization                       | Signed launcher teardown           |

Test raw numeric spellings in the immutable capture. Derived envelopes preserve
numeric values. Synthetic warehouse references preserve matching relationships
without asserting the original identifiers are public. Verify monetary,
timeline, identity, visibility and pagination against independent fixture facts.
Preserve existing AUTO/fencing coverage. No production changes or external calls.
