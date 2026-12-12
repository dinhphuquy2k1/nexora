import assert from "node:assert/strict";
import { test } from "node:test";
import {
  computeShareDraft,
  createShareDraft,
  evaluateReuse,
  matchingGroups,
  resolveShareLayout,
  shareExpiry,
} from "../features/shipment-sharing/share-draft.ts";
import { saveUnlinkedAssignments } from "../features/shipment-sharing/save-assignments.ts";
import { ShipmentApiError } from "../features/retail-packages/errors.ts";

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ownerId = id(700);
const now = Date.parse("2026-12-12T11:45:00Z");
const groups = [25, 15, 12, 3, 8].map((eligibleCount, i) => ({
  id: id(200 + i),
  name: i === 3 || i === 0 ? "Nguyễn Thị Lan" : `Khách ${i}`,
  code: `KH${i}`,
  phone: "",
  eligibleCount,
  searchText: i === 1 ? "unique product" : "",
}));
const selected = [0, 0, 1, 2, 3, 4, null, null, null, null].map((i, n) => ({
  id: id(n + 1),
  customerId: i === null ? null : groups[i].id,
  trackingCode: `TRACK${n}`,
  productName: "",
  status: "",
  packageCount: "",
  weightKg: "",
}));
const source = { ownerId, selected, groups, links: [] };
const allIds = selected.map(({ id }) => id);
const compute = (draft, input = source, ids = allIds) =>
  computeShareDraft(ids, input, draft, now);

test("recalculates fixed, all, mixed and included totals with stable UUIDs", () => {
  const draft = createShareDraft();
  const fixed = compute(draft, source, [...allIds, allIds[0].toUpperCase()]);
  assert.deepEqual(
    [
      fixed.initialCount,
      fixed.count,
      fixed.includedCount,
      fixed.unlinked.length,
    ],
    [10, 6, 5, 4],
  );
  assert.equal(new Set(fixed.groups.map(({ id }) => id)).size, 5);
  assert.equal(
    fixed.groups.filter(({ name }) => name === "Nguyễn Thị Lan").length,
    2,
  );
  const all = compute({
    ...draft,
    scopes: new Map(groups.map(({ id }) => [id, "all_customer"])),
  });
  assert.deepEqual(
    [all.count, all.outside, all.globalScope],
    [63, 57, "all_customer"],
  );
  const mixed = compute({
    ...draft,
    scopes: new Map([[groups[0].id, "all_customer"]]),
  });
  assert.deepEqual(
    [mixed.count, mixed.outside, mixed.globalScope],
    [29, 23, "mixed"],
  );
  const excluded = compute({
    ...draft,
    excluded: new Set([groups[0].id]),
    scopes: new Map([[groups[0].id, "all_customer"]]),
  });
  assert.deepEqual(
    [excluded.count, excluded.includedCount, excluded.globalScope],
    [4, 4, "selected"],
  );
  assert.deepEqual(
    matchingGroups(fixed.groups, "nguyen thi lan").map(({ id }) => id),
    [groups[0].id, groups[3].id],
  );
  assert.equal(
    matchingGroups(fixed.groups, "unique product")[0].id,
    groups[1].id,
  );
  assert.equal(fixed.includedCount, 5);
});

test("distinguishes removals, reinstated fixed IDs and missing authoritative rows", () => {
  const draft = createShareDraft();
  const removed = new Set(allIds.slice(0, 2));
  const fixed = compute({ ...draft, removed });
  assert.equal(fixed.emptyFixed, true);
  assert.equal(fixed.count, 4);
  const all = compute({
    ...draft,
    removed,
    scopes: new Map([[groups[0].id, "all_customer"]]),
  });
  assert.deepEqual([all.count, all.outside, all.reincluded], [29, 23, 2]);
  assert.equal(compute({ ...draft, removed: new Set([allIds[0]]) }).count, 5);
  const missing = compute(draft, { ...source, selected: selected.slice(1) });
  assert.equal(missing.unresolvedCount, 1);
  assert.equal(resolveShareLayout(missing), "unavailable");
  assert.equal(
    resolveShareLayout(compute(draft, source, allIds.slice(0, 2))),
    "single",
  );
  assert.equal(
    resolveShareLayout(compute(draft, source, [allIds[6]])),
    "multi",
  );
  assert.equal(resolveShareLayout(compute(draft, source, [])), "unavailable");
});

test("reuses exact active matches and keeps explicit shorter expiry", () => {
  const draft = createShareDraft();
  const base = {
    ownerId,
    customerId: groups[0].id,
    scope: "selected",
    fixedIds: allIds.slice(0, 2),
    visibility: draft.visibility,
    now,
    requestedExpiry: shareExpiry(30, "", now),
    preferReuse: true,
    preference: "AUTO",
  };
  const candidate = {
    id: "short",
    ownerId,
    customerId: base.customerId,
    scope: base.scope,
    fixedIds: [...base.fixedIds].reverse(),
    visibility: draft.visibility,
    status: "active",
    expiresAt: shareExpiry(30, "", now) - 18 * 86_400_000,
  };
  const evaluate = (links, overrides) =>
    evaluateReuse({ ...base, ...overrides, links });
  const short = evaluate([candidate]);
  assert.equal(short.willReuse, false);
  assert.equal(short.short, true);
  const explicit = evaluate([candidate], { preference: "REUSE_EXISTING" });
  assert.equal(explicit.willReuse, true);
  assert.equal(explicit.candidate.expiresAt, candidate.expiresAt);
  const exact = {
    ...candidate,
    id: "exact",
    expiresAt: base.requestedExpiry - 900_000,
  };
  assert.equal(evaluate([candidate, exact]).candidate.id, exact.id);
  assert.equal(evaluate([candidate, exact]).willReuse, true);
  assert.equal(evaluate([exact], { preferReuse: false }).willReuse, false);
  assert.equal(
    evaluate([exact], { preference: "CREATE_NEW" }).willReuse,
    false,
  );
  const soon = { ...exact, expiresAt: now + 6 * 86_400_000 };
  assert.equal(
    evaluate([soon], { requestedExpiry: now + 2 * 86_400_000 }).willReuse,
    false,
  );
  for (const wrong of [
    { ownerId: id(701) },
    { customerId: id(99) },
    { scope: "all_customer" },
    { status: "revoked" },
    { expiresAt: now },
    { fixedIds: [allIds[0], allIds[6]] },
    { visibility: { ...draft.visibility, weight: false } },
  ]) {
    assert.equal(evaluate([{ ...exact, ...wrong }]).candidate, null);
  }
});

test("presets start from issuance and custom expiry uses the end of a valid Vietnam date", () => {
  assert.equal(shareExpiry(7, "", now) - now, 7 * 86_400_000);
  assert.equal(shareExpiry(90, "", now) - now, 90 * 86_400_000);
  assert.equal(
    new Date(shareExpiry("custom", "2027-01-11", now)).toISOString(),
    "2027-01-11T16:59:59.999Z",
  );
  for (const date of [
    "",
    "2027-02-29",
    "2027-02-30",
    "2026-12-11",
    "11/01/2027",
  ]) {
    assert.equal(shareExpiry("custom", date, now), null);
  }
});

test("batches same target at 100, keeps partial commits and never replays ambiguous entries", async () => {
  const first = groups[0].id;
  const second = groups[1].id;
  const ids = Array.from({ length: 102 }, (_, i) => id(i + 1));
  const drafts = new Map(
    ids.map((shipmentId, i) => [shipmentId, i < 101 ? first : second]),
  );
  const calls = [];
  const api = {
    async assignCustomer(command) {
      calls.push(command);
      if (command.shipments.length === 100) return {};
      if (command.customerId === first) throw new TypeError("network");
      throw new ShipmentApiError(409, {
        code: "SHIPMENT_CUSTOMER_ASSIGNMENT_CONFLICT",
      });
    },
    async get(shipmentId) {
      return {
        id: shipmentId,
        customerId: shipmentId === ids[101] ? first : null,
      };
    },
  };
  const output = await saveUnlinkedAssignments(
    drafts,
    api,
    new globalThis.AbortController().signal,
    () => true,
  );
  assert.deepEqual(
    calls.map(({ shipments }) => shipments.length),
    [100, 1, 1],
  );
  assert.ok(
    calls.every(
      ({ confirmReassignment, shipments }) =>
        !confirmReassignment &&
        shipments.every(
          ({ expectedCustomerId }) => expectedCustomerId === null,
        ),
    ),
  );
  assert.deepEqual(
    output.map(({ outcome }) => outcome),
    [...Array(100).fill("confirmed"), "unknown", "changed"],
  );
});

test("stops assignment after access loss and separates observations from confirmed receipts", async () => {
  const drafts = new Map([
    [allIds[0], groups[0].id],
    [allIds[1], groups[1].id],
  ]);
  let posts = 0;
  const denied = await saveUnlinkedAssignments(
    drafts,
    {
      async assignCustomer() {
        ++posts;
        throw new ShipmentApiError(403, { code: "FORBIDDEN" });
      },
      async get() {
        assert.fail("no reads after denied access");
      },
    },
    new globalThis.AbortController().signal,
    () => true,
  );
  assert.equal(posts, 1);
  assert.deepEqual(
    denied.map(({ outcome }) => outcome),
    ["access"],
  );
  const observed = await saveUnlinkedAssignments(
    new Map([[allIds[0], groups[0].id]]),
    {
      async assignCustomer() {
        throw new TypeError("network");
      },
      async get() {
        return { id: allIds[0], customerId: groups[0].id };
      },
    },
    new globalThis.AbortController().signal,
    () => true,
  );
  assert.equal(observed[0].outcome, "observed");
});

test("reconciliation stays bounded when several batches have unknown outcomes", async () => {
  const drafts = new Map(
    Array.from({ length: 102 }, (_, index) => [id(index + 1), groups[0].id]),
  );
  let gets = 0;
  let posts = 0;
  const output = await saveUnlinkedAssignments(
    drafts,
    {
      async assignCustomer() {
        ++posts;
        throw new TypeError("network");
      },
      async get(shipmentId) {
        ++gets;
        return { id: shipmentId, customerId: null };
      },
    },
    new globalThis.AbortController().signal,
    () => true,
  );
  assert.equal(posts, 2);
  assert.equal(gets, 100);
  assert.equal(output.length, 102);
  assert.ok(output.every(({ outcome }) => outcome === "unknown"));
});
