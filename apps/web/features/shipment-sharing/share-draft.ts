import { isUuid } from "@nexora/shared/validation";

export type Scope = "selected" | "all_customer";
export type Preference = "AUTO" | "CREATE_NEW" | "REUSE_EXISTING";
export type Expiry = 7 | 30 | 90 | "custom";

export const visibilityLabels = {
  product: "Tên sản phẩm",
  weight: "Cân nặng",
  packageCount: "Số kiện",
  warehouseDates: "Ngày nhập / xuất kho",
  progress: "Tiến trình vận chuyển",
} as const;

export type VisibilityField = keyof typeof visibilityLabels;
type Visibility = Readonly<Record<VisibilityField, boolean>>;
export const visibilityFields = Object.keys(
  visibilityLabels,
) as VisibilityField[];

export interface ShareShipment {
  readonly id: string;
  readonly customerId: string | null;
  readonly trackingCode: string;
  readonly productName: string;
  readonly status: string;
  readonly packageCount: string;
  readonly weightKg: string;
}

export interface ShareCustomer {
  readonly id: string;
  readonly name: string;
  readonly code: string;
  readonly phone: string;
  readonly eligibleCount: number;
  readonly searchText: string;
}

export interface ShareLinkMetadata {
  readonly id: string;
  readonly ownerId: string;
  readonly customerId: string;
  readonly scope: Scope;
  readonly fixedIds: readonly string[];
  readonly visibility: Visibility;
  readonly status: "active" | "revoked" | "expired";
  readonly expiresAt: number;
}

export interface ShareSource {
  readonly ownerId: string;
  readonly selected: readonly ShareShipment[];
  readonly groups: readonly ShareCustomer[];
  readonly links: readonly ShareLinkMetadata[];
}

export interface ShareDraft {
  readonly removed: ReadonlySet<string>;
  readonly excluded: ReadonlySet<string>;
  readonly scopes: ReadonlyMap<string, Scope>;
  readonly preferences: ReadonlyMap<string, Preference>;
  readonly visibility: Visibility;
  readonly expiry: Expiry;
  readonly customDate: string;
  readonly preferReuse: boolean;
}

export function createShareDraft(): ShareDraft {
  return {
    removed: new Set(),
    excluded: new Set(),
    scopes: new Map(),
    preferences: new Map(),
    visibility: {
      product: true,
      weight: true,
      packageCount: true,
      warehouseDates: true,
      progress: true,
    },
    expiry: 30,
    customDate: "",
    preferReuse: true,
  };
}

const dayMs = 86_400_000;
const expiryToleranceMs = 15 * 60_000;
export const shareDateTime = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  dateStyle: "short",
  timeStyle: "short",
});

export function remainingDays(expiresAt: number, now: number): number {
  return Math.ceil((expiresAt - now) / dayMs);
}

export function shareExpiry(
  expiry: Expiry,
  customDate: string,
  now: number,
): number | null {
  if (expiry !== "custom") return now + expiry * dayMs;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(customDate)) return null;
  const calendarDate = new Date(`${customDate}T00:00:00.000Z`);
  if (
    !Number.isFinite(calendarDate.getTime()) ||
    calendarDate.toISOString().slice(0, 10) !== customDate
  )
    return null;
  const endOfDay = Date.parse(`${customDate}T23:59:59.999+07:00`);
  return endOfDay > now ? endOfDay : null;
}

function exactIdSet(left: readonly string[], right: readonly string[]) {
  const expected = new Set(left.map((id) => id.toLowerCase()));
  const actual = new Set(right.map((id) => id.toLowerCase()));
  return (
    expected.size === actual.size && [...expected].every((id) => actual.has(id))
  );
}

export function evaluateReuse({
  ownerId,
  customerId,
  scope,
  fixedIds,
  visibility,
  now,
  requestedExpiry,
  preferReuse,
  preference,
  links,
}: {
  ownerId: string;
  customerId: string;
  scope: Scope;
  fixedIds: readonly string[];
  visibility: Visibility;
  now: number;
  requestedExpiry: number | null;
  preferReuse: boolean;
  preference: Preference;
  links: readonly ShareLinkMetadata[];
}) {
  const active = links.filter(
    (link) =>
      link.ownerId.toLowerCase() === ownerId.toLowerCase() &&
      link.customerId.toLowerCase() === customerId &&
      link.status === "active" &&
      Number.isFinite(link.expiresAt) &&
      link.expiresAt > now,
  );
  const candidate =
    active
      .filter(
        (link) =>
          (scope === "all_customer" || fixedIds.length > 0) &&
          link.scope === scope &&
          (scope === "all_customer" || exactIdSet(fixedIds, link.fixedIds)) &&
          visibilityFields.every(
            (field) => link.visibility[field] === visibility[field],
          ),
      )
      .sort(
        (left, right) =>
          right.expiresAt - left.expiresAt || left.id.localeCompare(right.id),
      )[0] ?? null;
  const short = Boolean(
    candidate &&
      requestedExpiry !== null &&
      candidate.expiresAt + expiryToleranceMs < requestedExpiry,
  );
  const soon = Boolean(candidate && candidate.expiresAt - now < 7 * dayMs);
  const willReuse = Boolean(
    candidate &&
      (preference === "REUSE_EXISTING" ||
        (preference === "AUTO" && preferReuse && !short && !soon)),
  );
  return {
    candidate,
    short,
    soon,
    willReuse,
    otherActive: active.filter((link) => link.id !== candidate?.id).length,
  };
}

export interface ShareGroup extends ShareCustomer {
  readonly initial: readonly ShareShipment[];
  readonly fixed: readonly ShareShipment[];
  readonly removed: readonly ShareShipment[];
  readonly included: boolean;
  readonly scope: Scope;
  readonly count: number;
  readonly outside: number;
  readonly reincluded: number;
  readonly reuse: ReturnType<typeof evaluateReuse>;
}

export function computeShareDraft(
  initialIds: readonly string[],
  source: ShareSource,
  draft: ShareDraft,
  now: number,
) {
  const ids = new Set(initialIds.map((id) => id.toLowerCase()));
  const groupsById = new Map(
    source.groups.map((group) => [group.id.toLowerCase(), group]),
  );
  const selected = new Map<string, ShareShipment>();
  const conflicts = new Set<string>();
  for (const row of source.selected) {
    const id = row.id.toLowerCase();
    if (!ids.has(id)) continue;
    const customerId = row.customerId?.toLowerCase() ?? null;
    const previous = selected.get(id);
    if (previous && previous.customerId !== customerId) conflicts.add(id);
    selected.set(id, { ...row, id, customerId });
  }

  const unlinked: ShareShipment[] = [];
  const grouped = new Map<string, ShareShipment[]>();
  let unresolvedCount = 0;
  for (const id of ids) {
    const shipment = selected.get(id);
    if (!isUuid(id) || !shipment || conflicts.has(id)) {
      ++unresolvedCount;
      continue;
    }
    if (shipment.customerId === null) {
      unlinked.push(shipment);
    } else if (
      isUuid(shipment.customerId) &&
      groupsById.has(shipment.customerId)
    ) {
      const rows = grouped.get(shipment.customerId) ?? [];
      rows.push(shipment);
      grouped.set(shipment.customerId, rows);
    } else {
      ++unresolvedCount;
    }
  }

  const expiresAt = shareExpiry(draft.expiry, draft.customDate, now);
  const groups: ShareGroup[] = [];
  for (const [id, initial] of grouped) {
    const customer = groupsById.get(id);
    if (!customer) continue;
    if (
      !Number.isSafeInteger(customer.eligibleCount) ||
      customer.eligibleCount < initial.length
    ) {
      unresolvedCount += initial.length;
      continue;
    }
    const scope = draft.scopes.get(id) ?? "selected";
    const fixed = initial.filter((row) => !draft.removed.has(row.id));
    const removed = initial.filter((row) => draft.removed.has(row.id));
    const all = scope === "all_customer";
    groups.push({
      ...customer,
      id,
      initial,
      fixed,
      removed,
      scope,
      included: !draft.excluded.has(id),
      count: all ? customer.eligibleCount : fixed.length,
      outside: all ? customer.eligibleCount - initial.length : 0,
      reincluded: all ? removed.length : 0,
      reuse: evaluateReuse({
        ownerId: source.ownerId,
        customerId: id,
        scope,
        fixedIds: fixed.map((row) => row.id),
        visibility: draft.visibility,
        now,
        requestedExpiry: expiresAt,
        preferReuse: draft.preferReuse,
        preference: draft.preferences.get(id) ?? "AUTO",
        links: source.links,
      }),
    });
  }
  const included = groups.filter((group) => group.included);
  const reuseCount = included.filter((group) => group.reuse.willReuse).length;
  const scopes = new Set(included.map((group) => group.scope));
  return {
    initialCount: ids.size,
    unresolvedCount,
    groups,
    unlinked,
    included,
    includedCount: included.length,
    emptyFixed: included.some(
      (group) => group.scope === "selected" && group.count === 0,
    ),
    count: included.reduce((sum, group) => sum + group.count, 0),
    outside: included.reduce((sum, group) => sum + group.outside, 0),
    reincluded: included.reduce((sum, group) => sum + group.reincluded, 0),
    globalScope:
      scopes.size > 1 ? ("mixed" as const) : (included[0]?.scope ?? "selected"),
    createCount: included.length - reuseCount,
    reuseCount,
    expiresAt,
  };
}

export function resolveShareLayout({
  initialCount,
  unresolvedCount,
  groups,
  unlinked,
}: ReturnType<typeof computeShareDraft>) {
  if (initialCount === 0 || unresolvedCount > 0) return "unavailable";
  return groups.length === 1 && unlinked.length === 0 ? "single" : "multi";
}

export function shareSearchKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll("đ", "d")
    .trim();
}

export function matchingGroups(groups: readonly ShareGroup[], query: string) {
  const key = shareSearchKey(query);
  return groups.filter((group) =>
    shareSearchKey(
      [
        group.name,
        group.code,
        group.phone,
        group.searchText,
        ...group.initial.flatMap((row) => [row.trackingCode, row.productName]),
      ].join(" "),
    ).includes(key),
  );
}
