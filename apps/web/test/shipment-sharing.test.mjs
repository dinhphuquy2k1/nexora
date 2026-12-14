import assert from "node:assert/strict";
import { test } from "node:test";
import {
  computeShareDraft,
  createShareDraft,
  evaluateReuse,
  matchingGroups,
  matchesShareShipment,
  reconcileShareCount,
  refreshRetailLinkages,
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
}));
const selected = [0, 0, 1, 2, 3, 4, null, null, null, null].map((i, n) => ({
  id: id(n + 1),
  customerId: i === null ? null : groups[i].id,
  trackingCode: `TRACK${n}`,
  productName: n === 2 ? "unique product" : "",
  status: "",
  packageCount: "",
  weightKg: "",
}));
const source = { ownerId, selected, groups, links: [] };
const allIds = selected.map(({ id }) => id);
const compute = (draft, input = source, ids = allIds) =>
  computeShareDraft({ mode: "shipments", shipmentIds: ids }, input, draft, now);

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

function assignmentDetail(shipmentId, customerId) {
  const customer = groups.find((group) => group.id === customerId);
  return {
    id: shipmentId,
    customerId,
    customer: customer ? { ...customer, status: "ACTIVE" } : null,
  };
}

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
      return assignmentDetail(
        shipmentId,
        shipmentId === ids[101] ? first : null,
      );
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
        return assignmentDetail(allIds[0], groups[0].id);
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
        return assignmentDetail(shipmentId, null);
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

test("fixed configuration keeps authoritative groups without inventory or dynamic counts", () => {
  const input = {
    ...source,
    links: null,
    groups: groups.map((group) => ({ ...group, eligibleCount: null })),
  };
  const view = compute(createShareDraft(), input);
  assert.deepEqual(
    [view.count, view.includedCount, view.unlinked.length],
    [6, 5, 4],
  );
  assert.equal(view.inventoryKnown, false);
  assert.equal(view.groups[0].eligibleCount, null);
  assert.equal(view.createCount, null);
});

test("reference expiry display preserves hours and the near-whole-day threshold", async () => {
  const { remainingShareLabel } = await import(
    "../features/shipment-sharing/share-draft.ts"
  );
  const hour = 3_600_000;
  assert.equal(remainingShareLabel(now + 5 * hour, now), "Còn 5 giờ");
  assert.equal(
    remainingShareLabel(now + (12 * 24 + 4) * hour, now),
    "Còn 12 ngày",
  );
  assert.equal(
    remainingShareLabel(now + 30 * 24 * hour - 60_000, now),
    "Còn 30 ngày",
  );
  assert.equal(remainingShareLabel(now, now), "Đã hết hạn");
});

test("checks exact preview length, distinct IDs, and Customer scope", async () => {
  const { isSharePreviewPage } = await import(
    "../features/shipment-sharing/share-draft.ts"
  );
  const customerId = groups[0].id;
  const first = selected[0];
  assert.equal(
    isSharePreviewPage({ total: 11, rows: [first] }, customerId, 2, 10),
    true,
  );
  assert.equal(
    isSharePreviewPage({ total: 11, rows: [] }, customerId, 3, 10),
    true,
  );
  assert.equal(
    isSharePreviewPage({ total: 11, rows: [first] }, customerId, 1, 10),
    false,
  );
  assert.equal(
    isSharePreviewPage({ total: 2, rows: [first, first] }, customerId, 1, 10),
    false,
  );
  assert.equal(
    isSharePreviewPage({ total: 1, rows: [selected[2]] }, customerId, 1, 10),
    false,
  );
  assert.equal(
    isSharePreviewPage(
      { total: 1, rows: [{ ...first, id: "invalid" }] },
      customerId,
      1,
      10,
    ),
    false,
  );
});

test("source resolves cross-page UUIDs with four-way concurrency and no fake dynamic inventory", async () => {
  const { readRetailShareSource } = await import(
    "../features/shipment-sharing/read-retail-share-source.ts"
  );
  const { FIXTURE_DETAILS } = await import("./fixtures/retail-packages.ts");
  let active = 0;
  let peak = 0;
  const reads = [];
  const signal = new globalThis.AbortController().signal;
  const resolved = await readRetailShareSource(
    [...allIds, allIds[0]],
    {
      async get(shipmentId) {
        reads.push(shipmentId);
        peak = Math.max(peak, ++active);
        await Promise.resolve();
        --active;
        if (shipmentId === allIds[8]) throw new ShipmentApiError(404, {});
        if (shipmentId === allIds[9]) throw Error("Transient");
        const customerId = selected.find(
          (row) => row.id === shipmentId,
        ).customerId;
        return {
          ...FIXTURE_DETAILS[0],
          id: shipmentId,
          customerId,
          customer: customerId
            ? {
                id: customerId,
                name: "Same name",
                code: customerId.slice(-3),
                status: "ACTIVE",
              }
            : null,
        };
      },
    },
    signal,
  );
  assert.deepEqual(
    resolved.selected.map((row) => row.id),
    allIds.slice(0, 8),
  );
  assert.deepEqual(resolved.missingIds, [allIds[8]]);
  assert.equal(resolved.readFailed, true);
  assert.equal(resolved.links, null);
  assert.ok(resolved.groups.every((group) => group.eligibleCount === null));
  assert.equal(resolved.groups.length, 5);
  assert.equal(peak, 4);
  assert.equal(reads.length, 10);
  await assert.rejects(
    readRetailShareSource(
      allIds,
      {
        async get() {
          throw new ShipmentApiError(403, {});
        },
      },
      signal,
    ),
    { status: 403 },
  );
});

test("reserves before POST, preserves ambiguous members and releases definitive outcomes", async () => {
  const request = new Map([
    [allIds[0], groups[0].id],
    [allIds[1], groups[0].id],
    [allIds[2], groups[1].id],
    [allIds[3], groups[0].id],
  ]);
  const reserved = new Set();
  const events = [];
  await saveUnlinkedAssignments(
    request,
    {
      async assignCustomer(command) {
        assert.ok(command.shipments.every(({ id }) => reserved.has(id)));
        if (command.customerId === groups[0].id) throw TypeError("transport");
      },
      async get(shipmentId) {
        if (shipmentId === allIds[3])
          return {
            ...assignmentDetail(shipmentId, groups[0].id),
            customer: null,
          };
        return assignmentDetail(
          shipmentId,
          shipmentId === allIds[0] ? groups[0].id : null,
        );
      },
    },
    new globalThis.AbortController().signal,
    () => true,
    {
      reserve(customerId, ids) {
        for (const id of ids) reserved.add(id);
        return (id, outcome) => {
          events.push([customerId, id, outcome]);
          if (outcome === "release") reserved.delete(id);
        };
      },
      onAccess() {
        assert.fail("unexpected access notification");
      },
    },
  );
  assert.deepEqual([...reserved], [allIds[1], allIds[3]]);
  assert.deepEqual(events, [
    [groups[0].id, allIds[0], "release"],
    [groups[1].id, allIds[2], "release"],
  ]);
});

test("Customer entries keep all-customer scope with authoritative zero or unknown counts and no Shipment identity", () => {
  const customerGroups = Array.from({ length: 10 }, (_, index) => ({
    ...groups[index % groups.length],
    id: id(800 + index),
    eligibleCount: [0, 12, 10, 9, 8, 4, 4, 0, 0, 0][index],
  }));
  const customerIds = customerGroups.map(({ id }) => id);
  const entry = {
    mode: "customers",
    customerIds: [...customerIds, customerIds[0]],
  };
  const input = { ...source, groups: customerGroups };
  const state = computeShareDraft(entry, input, createShareDraft(), now);
  assert.deepEqual(
    [
      state.initialCount,
      state.groups.length,
      state.count,
      state.outside,
      state.unlinked.length,
    ],
    [10, 10, 47, 0, 0],
  );
  assert.equal(state.groups[0].count, 0);
  assert.equal(state.groups[0].scope, "all_customer");
  assert.equal(state.emptyFixed, false);
  assert.equal(
    resolveShareLayout(
      computeShareDraft(
        { mode: "customers", customerIds: [customerIds[0]] },
        input,
        createShareDraft(),
        now,
      ),
    ),
    "single",
  );
  const unknown = computeShareDraft(
    entry,
    {
      ...input,
      groups: [
        { ...customerGroups[0], eligibleCount: null },
        ...customerGroups.slice(1),
      ],
    },
    createShareDraft(),
    now,
  );
  assert.equal(unknown.groups[0].scope, "all_customer");
  assert.equal(unknown.groups[0].count, null);
  assert.equal(unknown.count, null);
  assert.equal(unknown.groups.length, 10);
});

test("the sharing date displays padded Vietnam time and date independently of local time", async () => {
  const { formatShareDateTime } = await import(
    "../features/shipment-sharing/share-draft.ts"
  );
  assert.equal(
    formatShareDateTime(Date.parse("2027-01-11T14:41:00Z")),
    "11/01/2027 · 21:41",
  );
});

test("fixed Shipment search is literal across individual raw fields", () => {
  const row = {
    trackingCode: "NX_42",
    productName: "Áo +1",
    itemNames: ["Áo % len", "Hộp B"],
  };
  for (const q of ["  NX_42 ", "_", "%", "áO", "HỘP B"])
    assert.equal(matchesShareShipment(row, q), true, q);
  for (const q of ["ao", "a\u0301o", "+1", "42 Áo", "len Hộp", "\\"])
    assert.equal(matchesShareShipment(row, q), false, q);
  const draft = { ...createShareDraft(), removed: new Set([selected[2].id]) };
  assert.deepEqual(matchingGroups(compute(draft).groups, "unique product"), []);
});

test("current count reconciliation changes the derived total and preserves fixed IDs", () => {
  const customer = groups[0].id;
  const dynamic = {
    ...createShareDraft(),
    scopes: new Map([[customer, "all_customer"]]),
  };
  const updated = reconcileShareCount(source, customer, {
    total: 28,
    rows: [],
  });
  assert.equal(compute(dynamic, updated).count, 32);
  assert.strictEqual(updated.selected, source.selected);
  assert.strictEqual(
    reconcileShareCount(updated, customer, { total: 28, rows: [] }),
    updated,
  );
  const conflicting = reconcileShareCount(updated, customer, {
    total: 1,
    rows: [selected[0]],
  });
  assert.equal(compute(dynamic, conflicting).count, null);
  assert.equal(compute(createShareDraft(), conflicting).count, 6);
  assert.equal(conflicting.groups[0].countConflict, true);
  assert.strictEqual(
    reconcileShareCount(conflicting, customer, { total: 28, rows: [] }),
    conflicting,
  );
  const replacement = { ...selected[1], id: id(999) };
  const identityConflict = reconcileShareCount(source, customer, {
    total: 2,
    rows: [selected[0], replacement],
  });
  assert.equal(identityConflict.groups[0].countConflict, true);
  const foreignLinkage = { ...selected[2], customerId: customer };
  assert.equal(
    reconcileShareCount(source, customer, {
      total: 28,
      rows: [foreignLinkage],
    }).groups[0].countConflict,
    true,
  );
});

test("Sharing queue bounds overlapping reads and drops cancelled work before dispatch", async () => {
  const { createShareReadQueue } = await import(
    "../features/shipment-sharing/share-read-queue.ts"
  );
  const schedule = createShareReadQueue();
  const session = new globalThis.AbortController();
  const cancelled = new globalThis.AbortController();
  const activeAbort = new globalThis.AbortController();
  const deferred = () => Promise.withResolvers();
  const jobs = Array.from({ length: 4 }, deferred);
  const launched = [];
  const reads = jobs.map(({ promise }, index) =>
    schedule(index === 0 ? activeAbort.signal : session.signal, () => {
      launched.push(index);
      return promise;
    }),
  );
  const skip = schedule(cancelled.signal, async () =>
    assert.fail("queued read started"),
  );
  const next = schedule(session.signal, async () => {
    launched.push(4);
    return "available";
  });
  await Promise.resolve();
  assert.deepEqual(launched, [0, 1, 2, 3]);
  cancelled.abort();
  activeAbort.abort();
  await assert.rejects(skip, { name: "AbortError" });
  assert.deepEqual(launched, [0, 1, 2, 3]);
  jobs[1].reject(new Error("read failure"));
  await assert.rejects(reads[1], /read failure/);
  assert.equal(await next, "available");
  assert.deepEqual(launched, [0, 1, 2, 3, 4]);
  jobs[0].resolve("late");
  await assert.rejects(reads[0], { name: "AbortError" });
  for (const job of jobs.slice(2)) job.resolve("done");
  await Promise.all(reads.slice(2));
});

test("source applies the same four-slot budget to preview, search and preparation", async () => {
  const { createCustomerShareReads } = await import(
    "../features/shipment-sharing/read-customer-share-source.ts"
  );
  const gate = Promise.withResolvers();
  let active = 0;
  let peak = 0;
  let calls = 0;
  async function read(value) {
    ++calls;
    peak = Math.max(peak, ++active);
    await gate.promise;
    --active;
    return value;
  }
  const sharing = createCustomerShareReads(
    {
      list: ({ page, pageSize }) =>
        read({
          shipments: [],
          pagination: { page, pageSize, total: 0 },
        }),
    },
    {
      get: (customerId) =>
        read({ id: customerId, name: "Customer", code: "KH1", phone: "" }),
    },
  );
  const { signal } = new globalThis.AbortController();
  const ids = groups.map(({ id }) => id);
  const operations = [
    ...ids.map((customerId) =>
      sharing.loadPreview(
        { customerId, query: "", page: 1, pageSize: 10 },
        signal,
      ),
    ),
    sharing.readSource(ids, signal),
    sharing.searchGroups(ids, "test", signal),
  ];
  const settled = Promise.all(operations);
  await Promise.resolve();
  assert.equal(calls, 4);
  gate.resolve();
  await settled;
  assert.equal(peak, 4);
  assert.equal(calls, 20);
});

test("rate limiting stops further preparation reads and confirmed expiry uses the typed response code", async () => {
  const { isConfirmedShareExpiry, readInShareBatches } = await import(
    "../features/shipment-sharing/read-customer-share-source.ts"
  );
  const { signal } = new globalThis.AbortController();
  const launched = [];
  await assert.rejects(
    readInShareBatches(allIds, signal, async (id, request) => {
      launched.push(id);
      if (id === allIds[0]) throw new ShipmentApiError(429, {});
      await Promise.resolve();
      request.throwIfAborted();
    }),
    { status: 429 },
  );
  assert.equal(launched.length, 4);
  assert.equal(
    isConfirmedShareExpiry(new ShipmentApiError(401, { code: "UNAUTHORIZED" })),
    true,
  );
  assert.equal(
    isConfirmedShareExpiry(new ShipmentApiError(401, { code: "OTHER" })),
    false,
  );
  assert.equal(
    isConfirmedShareExpiry(new ShipmentApiError(503, { code: "UNAUTHORIZED" })),
    false,
  );
});

test("Retail refresh preserves fixed membership across missing rows and permits only accepted assignments", () => {
  const [linked] = selected;
  const unlinked = selected[6];
  const baseline = new Map([
    [linked.id, linked.customerId],
    [unlinked.id, null],
  ]);
  const target = groups[1].id;
  const confirmed = new Map([[unlinked.id, target]]);
  const gap = refreshRetailLinkages(baseline, [], new Map());
  assert.deepEqual(gap, baseline);
  assert.deepEqual(refreshRetailLinkages(gap, [linked], new Map()), baseline);
  assert.equal(
    refreshRetailLinkages(gap, [{ ...linked, customerId: target }], confirmed),
    null,
  );
  assert.equal(
    refreshRetailLinkages(gap, [{ ...linked, customerId: null }], confirmed),
    null,
  );
  assert.equal(refreshRetailLinkages(gap, [selected[1]], new Map()), null);
  assert.equal(
    refreshRetailLinkages(
      gap,
      [{ ...unlinked, customerId: target }],
      new Map(),
    ),
    null,
  );
  const assigned = refreshRetailLinkages(
    gap,
    [linked, { ...unlinked, customerId: target }],
    confirmed,
  );
  assert.deepEqual(
    assigned,
    new Map([
      [linked.id, linked.customerId],
      [unlinked.id, target],
    ]),
  );
  assert.equal(
    refreshRetailLinkages(
      assigned,
      [{ ...unlinked, customerId: groups[2].id }],
      confirmed,
    ),
    null,
  );
});

test("Assignment rate limiting stops unsent batches and preserves existing unknown reservations", async () => {
  const ids = allIds.slice(0, 3);
  const drafts = new Map(ids.map((id, index) => [id, groups[index].id]));
  const reservations = new Set();
  const posted = [];
  const reconciled = [];
  const guard = {
    reserve(_target, [id]) {
      if (reservations.has(id)) return null;
      reservations.add(id);
      return (_id, action) => {
        if (action === "release") reservations.delete(id);
      };
    },
    onAccess() {
      assert.fail("rate limit is not an access denial");
    },
  };
  const api = {
    async assignCustomer(command) {
      const [{ id }] = command.shipments;
      posted.push(id);
      if (posted.length === 1) throw new TypeError("connection interrupted");
      if (posted.length === 2) throw new ShipmentApiError(429, {});
    },
    async get(id) {
      reconciled.push(id);
      return assignmentDetail(id, null);
    },
  };
  const { signal } = new globalThis.AbortController();
  const result = await saveUnlinkedAssignments(
    drafts,
    api,
    signal,
    () => true,
    guard,
  );
  assert.deepEqual(posted, ids.slice(0, 2));
  assert.deepEqual(reconciled, [ids[0]]);
  assert.deepEqual([...reservations], [ids[0]]);
  assert.deepEqual(result, [
    { id: ids[0], outcome: "unknown" },
    { id: ids[1], outcome: "rejected", rateLimited: true },
  ]);

  const retry = await saveUnlinkedAssignments(
    drafts,
    api,
    signal,
    () => true,
    guard,
  );
  assert.deepEqual(posted, [...ids.slice(0, 2), ...ids.slice(1)]);
  assert.deepEqual(
    retry.map(({ outcome }) => outcome),
    ["rejected", "confirmed", "confirmed"],
  );
  assert.deepEqual([...reservations], [ids[0]]);
});

test("scoped Customer search rejects a missing read and preserves authoritative zero", async () => {
  const { createCustomerShareReads } = await import(
    "../features/shipment-sharing/read-customer-share-source.ts"
  );
  let missing = true;
  const ids = groups.slice(0, 2).map(({ id }) => id);
  const reads = createCustomerShareReads({
    async list({ customerId, page, pageSize }) {
      if (missing && customerId === ids[1]) throw new ShipmentApiError(404, {});
      return { shipments: [], pagination: { page, pageSize, total: 0 } };
    },
  });
  const { signal } = new globalThis.AbortController();
  await assert.rejects(
    reads.searchGroups(ids, "needle", signal),
    /SHARE_SEARCH_FAILED/,
  );
  missing = false;
  assert.deepEqual(await reads.searchGroups(ids, "needle", signal), new Set());
});

test("a rate-limited reconciliation stops later writes and retains the unknown batch", async () => {
  const batch = allIds.slice(0, 2);
  const later = allIds[2];
  const drafts = new Map([
    ...batch.map((id) => [id, groups[0].id]),
    [later, groups[1].id],
  ]);
  const reserved = new Set();
  const posted = [];
  const reconciled = [];
  const { signal } = new globalThis.AbortController();
  const result = await saveUnlinkedAssignments(
    drafts,
    {
      async assignCustomer(command) {
        posted.push(command.shipments.map(({ id }) => id));
        if (posted.length === 1) throw new TypeError("connection interrupted");
      },
      async get(id) {
        reconciled.push(id);
        throw new ShipmentApiError(429, {});
      },
    },
    signal,
    () => true,
    {
      reserve(_target, ids) {
        for (const id of ids) reserved.add(id);
        return (id, action) => {
          if (action === "release") reserved.delete(id);
        };
      },
      onAccess() {
        assert.fail("rate limit is not an access denial");
      },
    },
  );
  assert.deepEqual(posted, [batch]);
  assert.deepEqual(reconciled, batch.slice(0, 1));
  assert.deepEqual([...reserved], batch);
  assert.deepEqual(
    result,
    batch.map((id) => ({ id, outcome: "unknown", rateLimited: true })),
  );
});
