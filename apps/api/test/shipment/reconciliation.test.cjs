const test = require("node:test");
const assert = require("node:assert/strict");
const {
  decideShipmentReconciliation,
  nextMissingStreak,
  reconciliationPolicy,
} = require("../../dist/shipment/domain/shipment-reconciliation");
const policy = {
  maxNewlyMissing: 5,
  maxMissingRatioBps: 5000,
  maxObservedDropRatioBps: 5000,
};
const facts = {
  admitted: true,
  eligible: true,
  scopeMatches: true,
  fingerprint: "scope",
  baseline: { fingerprint: "scope", observed: 3 },
  eligibleShipments: 3,
  currentlyVisible: 3,
  newlyMissing: 1,
  alreadyHiddenMissing: 0,
  restorable: 0,
  maxMissingStreak: 0,
  conflicts: 0,
  currentObserved: 2,
};
test("Shipment reconciliation separates technical integrity, bootstrap and safety", () => {
  assert.equal(decideShipmentReconciliation(facts, policy).status, "APPLIED");
  for (const [change, config, status, reason] of [
    [
      { baseline: { fingerprint: "old", observed: 3 }, currentObserved: 0 },
      policy,
      "SKIPPED",
      "SCOPE_MISMATCH",
    ],
    [{ admitted: false }, policy, "SKIPPED", "CAPABILITY_NOT_ADMITTED"],
    [{ eligible: false }, policy, "SKIPPED", "SCAN_NOT_VALIDATED"],
    [{ scopeMatches: false }, policy, "SKIPPED", "SCOPE_MISMATCH"],
    [{}, undefined, "SKIPPED", "POLICY_NOT_CONFIGURED"],
    [{ baseline: null }, policy, "BASELINE_ESTABLISHED", null],
    [
      { baseline: null, currentObserved: 0 },
      policy,
      "SKIPPED",
      "ZERO_RESULT_ANOMALY",
    ],
    [
      {
        baseline: null,
        eligibleShipments: 0,
        currentlyVisible: 0,
        newlyMissing: 0,
        currentObserved: 0,
      },
      policy,
      "BASELINE_ESTABLISHED",
      null,
    ],
    [
      {
        baseline: { fingerprint: "old", observed: 3 },
        alreadyHiddenMissing: 1,
      },
      policy,
      "SKIPPED",
      "SCOPE_MISMATCH",
    ],
    [
      { baseline: { fingerprint: "old", observed: 3 } },
      policy,
      "SKIPPED",
      "SCOPE_MISMATCH",
    ],
    [
      { baseline: null, restorable: 1 },
      policy,
      "SKIPPED",
      "BASELINE_UNAVAILABLE",
    ],
    [{ newlyMissing: 6 }, policy, "SKIPPED", "MASS_HIDE_THRESHOLD_EXCEEDED"],
    [{ currentObserved: 1 }, policy, "SKIPPED", "MASS_HIDE_THRESHOLD_EXCEEDED"],
    [{ conflicts: 1 }, policy, "SKIPPED", "SOURCE_SCOPE_CONFLICT"],
    [
      { alreadyHiddenMissing: 1, maxMissingStreak: 2147483647 },
      policy,
      "SKIPPED",
      "STREAK_LIMIT_REACHED",
    ],
  ]) {
    const decision = decideShipmentReconciliation(
      { ...facts, ...change },
      config,
    );
    assert.equal(decision.status, status);
    assert.equal(decision.reason, reason);
    if (status !== "APPLIED")
      assert.deepEqual(
        [decision.newlyHidden, decision.restored, decision.stillMissing],
        [0, 0, 0],
      );
  }
});
test("visibility streaks and explicit test-only safety configuration are bounded", () => {
  assert.equal(nextMissingStreak(0), 1);
  assert.equal(nextMissingStreak(1), 2);
  assert.equal(nextMissingStreak(2147483646), 2147483647);
  for (const n of [-1, 1.5, 2147483647])
    assert.throws(() => nextMissingStreak(n));
  const config = reconciliationPolicy(policy);
  assert.equal(Object.isFrozen(config), true);
  for (const bad of [
    null,
    {},
    { ...policy, maxNewlyMissing: -1 },
    { ...policy, maxMissingRatioBps: 10001 },
    { ...policy, maxObservedDropRatioBps: NaN },
    { ...policy, extra: 1 },
  ])
    assert.equal(reconciliationPolicy(bad), undefined);
});

// Synthetic test fixture only (not a production default or implicit runtime setting).
const approvedPolicy = {
  maxNewlyMissing: 20,
  maxMissingRatioBps: 500,
  maxObservedDropRatioBps: 1000,
};

test("Approved threshold policy (20 / 500 / 1000) enforces independent boundary guards", () => {
  const cases = [
    [
      "400 visible, baseline 400, observed 400, newlyMissing 0 -> APPLIED",
      {
        eligibleShipments: 400,
        currentlyVisible: 400,
        baseline: { fingerprint: "scope", observed: 400 },
        currentObserved: 400,
        newlyMissing: 0,
      },
      "APPLIED",
      null,
      0,
    ],
    [
      "400 visible, baseline 400, observed 399, newlyMissing 1 -> APPLIED",
      {
        eligibleShipments: 400,
        currentlyVisible: 400,
        baseline: { fingerprint: "scope", observed: 400 },
        currentObserved: 399,
        newlyMissing: 1,
      },
      "APPLIED",
      null,
      1,
    ],
    [
      "400 visible, baseline 400, observed 380, newlyMissing 20 (exact 20 & 5%) -> APPLIED",
      {
        eligibleShipments: 400,
        currentlyVisible: 400,
        baseline: { fingerprint: "scope", observed: 400 },
        currentObserved: 380,
        newlyMissing: 20,
      },
      "APPLIED",
      null,
      20,
    ],
    [
      "400 visible, baseline 400, observed 379, newlyMissing 21 -> SKIPPED",
      {
        eligibleShipments: 400,
        currentlyVisible: 400,
        baseline: { fingerprint: "scope", observed: 400 },
        currentObserved: 379,
        newlyMissing: 21,
      },
      "SKIPPED",
      "MASS_HIDE_THRESHOLD_EXCEEDED",
      0,
    ],
    [
      "400 visible, baseline 400, observed 200, newlyMissing 200 -> SKIPPED",
      {
        eligibleShipments: 400,
        currentlyVisible: 400,
        baseline: { fingerprint: "scope", observed: 400 },
        currentObserved: 200,
        newlyMissing: 200,
      },
      "SKIPPED",
      "MASS_HIDE_THRESHOLD_EXCEEDED",
      0,
    ],
    [
      "Existing 400 shipments, observed 0 -> ZERO_RESULT_ANOMALY",
      {
        eligibleShipments: 400,
        currentlyVisible: 400,
        baseline: { fingerprint: "scope", observed: 400 },
        currentObserved: 0,
        newlyMissing: 400,
      },
      "SKIPPED",
      "ZERO_RESULT_ANOMALY",
      0,
    ],
    [
      "2 visible, baseline 2, observed 1, newlyMissing 1 (50% > 5% & 10%) -> SKIPPED",
      {
        eligibleShipments: 2,
        currentlyVisible: 2,
        baseline: { fingerprint: "scope", observed: 2 },
        currentObserved: 1,
        newlyMissing: 1,
      },
      "SKIPPED",
      "MASS_HIDE_THRESHOLD_EXCEEDED",
      0,
    ],
    // Guard 1 isolation: absolute maxNewlyMissing (ratios remain <= 5% and <= 10%)
    [
      "Isolated absolute equality: 500 visible, baseline 500, observed 480, newlyMissing 20 -> APPLIED",
      {
        eligibleShipments: 500,
        currentlyVisible: 500,
        baseline: { fingerprint: "scope", observed: 500 },
        currentObserved: 480,
        newlyMissing: 20,
      },
      "APPLIED",
      null,
      20,
    ],
    [
      "Isolated absolute overshoot: 500 visible, baseline 500, observed 479, newlyMissing 21 (4.2% ratio, 4.2% drop) -> SKIPPED",
      {
        eligibleShipments: 500,
        currentlyVisible: 500,
        baseline: { fingerprint: "scope", observed: 500 },
        currentObserved: 479,
        newlyMissing: 21,
      },
      "SKIPPED",
      "MASS_HIDE_THRESHOLD_EXCEEDED",
      0,
    ],
    // Guard 2 isolation: maxMissingRatioBps using currentlyVisible denominator
    [
      "Isolated missing-ratio equality: 200 visible, baseline 200, observed 190, newlyMissing 10 (5.00%) -> APPLIED",
      {
        eligibleShipments: 200,
        currentlyVisible: 200,
        baseline: { fingerprint: "scope", observed: 200 },
        currentObserved: 190,
        newlyMissing: 10,
      },
      "APPLIED",
      null,
      10,
    ],
    [
      "Isolated missing-ratio overshoot: 200 visible, baseline 200, observed 189, newlyMissing 11 (5.5% > 5%, count<=20, drop=5.5%<=10%) -> SKIPPED",
      {
        eligibleShipments: 200,
        currentlyVisible: 200,
        baseline: { fingerprint: "scope", observed: 200 },
        currentObserved: 189,
        newlyMissing: 11,
      },
      "SKIPPED",
      "MASS_HIDE_THRESHOLD_EXCEEDED",
      0,
    ],
    [
      "currentlyVisible denominator check: 380 visible, baseline 400, observed 380, newlyMissing 20 (20/380=5.26% > 5%, drop=5%) -> SKIPPED",
      {
        eligibleShipments: 400,
        currentlyVisible: 380,
        alreadyHiddenMissing: 20,
        baseline: { fingerprint: "scope", observed: 400 },
        currentObserved: 380,
        newlyMissing: 20,
      },
      "SKIPPED",
      "MASS_HIDE_THRESHOLD_EXCEEDED",
      0,
    ],
    [
      "currentlyVisible larger than baseline: 420 visible, baseline 400, observed 380, newlyMissing 20 (20/420=4.76% <= 5%, drop=5%) -> APPLIED",
      {
        eligibleShipments: 420,
        currentlyVisible: 420,
        baseline: { fingerprint: "scope", observed: 400 },
        currentObserved: 380,
        newlyMissing: 20,
      },
      "APPLIED",
      null,
      20,
    ],
    // Guard 3 isolation: maxObservedDropRatioBps using baseline.observed denominator
    [
      "Isolated observed-drop equality: 400 visible, baseline 400, observed 360, newlyMissing 1 (10.00% drop) -> APPLIED",
      {
        eligibleShipments: 400,
        currentlyVisible: 400,
        baseline: { fingerprint: "scope", observed: 400 },
        currentObserved: 360,
        newlyMissing: 1,
      },
      "APPLIED",
      null,
      1,
    ],
    [
      "Isolated observed-drop overshoot: 400 visible, baseline 400, observed 359, newlyMissing 1 (10.25% drop > 10%, count=1<=20, ratio=0.25%<=5%) -> SKIPPED",
      {
        eligibleShipments: 400,
        currentlyVisible: 400,
        baseline: { fingerprint: "scope", observed: 400 },
        currentObserved: 359,
        newlyMissing: 1,
      },
      "SKIPPED",
      "MASS_HIDE_THRESHOLD_EXCEEDED",
      0,
    ],
    [
      "baseline.observed denominator check: 450 visible, baseline 400, observed 359, newlyMissing 1 ((400-359)/400=10.25% > 10%; even though 359/450 ignored) -> SKIPPED",
      {
        eligibleShipments: 450,
        currentlyVisible: 450,
        baseline: { fingerprint: "scope", observed: 400 },
        currentObserved: 359,
        newlyMissing: 1,
      },
      "SKIPPED",
      "MASS_HIDE_THRESHOLD_EXCEEDED",
      0,
    ],
    [
      "baseline.observed denominator equality: 350 visible, baseline 400, observed 360, newlyMissing 1 ((400-360)/400=10.00% <= 10%; count=1<=20, ratio=1/350<=5%) -> APPLIED",
      {
        eligibleShipments: 350,
        currentlyVisible: 350,
        baseline: { fingerprint: "scope", observed: 400 },
        currentObserved: 360,
        newlyMissing: 1,
      },
      "APPLIED",
      null,
      1,
    ],
    [
      "Observed increase clamps drop to 0: 400 visible, baseline 400, observed 450, newlyMissing 1 -> APPLIED",
      {
        eligibleShipments: 400,
        currentlyVisible: 400,
        baseline: { fingerprint: "scope", observed: 400 },
        currentObserved: 450,
        newlyMissing: 1,
      },
      "APPLIED",
      null,
      1,
    ],
  ];

  for (const [label, patch, status, reason, expectedHidden] of cases) {
    const decision = decideShipmentReconciliation(
      { ...facts, ...patch },
      approvedPolicy,
    );
    assert.equal(decision.status, status, label);
    assert.equal(decision.reason, reason, label);
    assert.equal(decision.newlyHidden, expectedHidden, label);
    if (status === "SKIPPED") {
      assert.equal(decision.restored, 0, label);
      assert.equal(decision.stillMissing, 0, label);
    }
  }
});
