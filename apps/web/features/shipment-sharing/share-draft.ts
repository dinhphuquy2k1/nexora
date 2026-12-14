import { isUuid } from "@nexora/shared/validation";
import type { RetailRow } from "../retail-packages/types.ts";

export type ShareEntry =
  | { readonly mode: "shipments"; readonly shipmentIds: readonly string[] }
  | { readonly mode: "customers"; readonly customerIds: readonly string[] };

export const shareEntryIds = (entry: ShareEntry) =>
  entry.mode === "customers" ? entry.customerIds : entry.shipmentIds;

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
  readonly itemNames?: readonly string[];
  readonly status: string;
  readonly stage?: RetailRow["status"];
  readonly carrierLabel?: string;
  readonly packageCount: string;
  readonly weightKg: string;
}

export interface ShareCustomer {
  readonly id: string;
  readonly name: string;
  readonly code: string;
  readonly phone: string;
  readonly eligibleCount: number | null;
  readonly countConflict?: boolean;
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
  readonly ownerId: string | null;
  readonly selected: readonly ShareShipment[];
  readonly groups: readonly ShareCustomer[];
  readonly links: readonly ShareLinkMetadata[] | null;
  readonly missingIds?: readonly string[];
  readonly readFailed?: boolean;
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
const vietnamTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function formatShareDateTime(value: number) {
  const parts = Object.fromEntries(
    vietnamTime.formatToParts(value).map(({ type, value }) => [type, value]),
  );
  return `${parts.day}/${parts.month}/${parts.year} · ${parts.hour}:${parts.minute}`;
}

export function remainingShareLabel(expiresAt: number, now: number): string {
  const remaining = expiresAt - now;
  if (!Number.isFinite(remaining) || remaining <= 0) return "Đã hết hạn";
  if (remaining < dayMs) return `Còn ${Math.ceil(remaining / 3_600_000)} giờ`;
  const wholeDays = Math.floor(remaining / dayMs);
  const days = remaining % dayMs >= dayMs * 0.95 ? wholeDays + 1 : wholeDays;
  return `Còn ${days} ngày`;
}

export function updateSet<T>(values: ReadonlySet<T>, value: T, add: boolean) {
  const next = new Set(values);
  if (add) next.add(value);
  else next.delete(value);
  return next;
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
  readonly count: number | null;
  readonly outside: number;
  readonly reincluded: number;
  readonly reuse: ReturnType<typeof evaluateReuse>;
}

export function computeShareDraft(
  entry: ShareEntry,
  source: ShareSource,
  draft: ShareDraft,
  now: number,
  dynamicPreview = true,
) {
  const inventoryKnown = source.ownerId !== null && source.links !== null;
  const customerEntry = entry.mode === "customers";
  const ids = new Set(shareEntryIds(entry).map((id) => id.toLowerCase()));
  const groupsById = new Map(
    source.groups.map((group) => [group.id.toLowerCase(), group]),
  );
  const selected = new Map<string, ShareShipment>();
  const conflicts = new Set<string>();
  for (const row of customerEntry ? [] : source.selected) {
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
    if (customerEntry) {
      if (isUuid(id) && groupsById.has(id)) grouped.set(id, []);
      else ++unresolvedCount;
      continue;
    }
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
    const count = customer.eligibleCount;
    const eligibleCount =
      count !== null && Number.isSafeInteger(count) && count >= initial.length
        ? count
        : null;
    const scope = customerEntry
      ? "all_customer"
      : (draft.scopes.get(id) ?? "selected");
    const fixed = initial.filter((row) => !draft.removed.has(row.id));
    const removed = initial.filter((row) => draft.removed.has(row.id));
    const allCount = scope === "all_customer" ? eligibleCount : null;
    groups.push({
      ...customer,
      id,
      eligibleCount,
      initial,
      fixed,
      removed,
      scope,
      included: !draft.excluded.has(id),
      count: scope === "all_customer" ? allCount : fixed.length,
      outside:
        customerEntry || allCount === null ? 0 : allCount - initial.length,
      reincluded:
        customerEntry || scope !== "all_customer" ? 0 : removed.length,
      reuse: evaluateReuse({
        ownerId: source.ownerId ?? "",
        customerId: id,
        scope,
        fixedIds: fixed.map((row) => row.id),
        visibility: draft.visibility,
        now,
        requestedExpiry: expiresAt,
        preferReuse: draft.preferReuse,
        preference: draft.preferences.get(id) ?? "AUTO",
        links: inventoryKnown ? (source.links ?? []) : [],
      }),
    });
  }
  const included = groups.filter((group) => group.included);
  const reuseCount = included.filter((group) => group.reuse.willReuse).length;
  const scopes = new Set(included.map((group) => group.scope));
  return {
    entryMode: entry.mode,
    initialCount: ids.size,
    unresolvedCount,
    inventoryKnown,
    dynamicPreview,
    groups,
    unlinked,
    included,
    includedCount: included.length,
    emptyFixed: included.some(
      (group) => group.scope === "selected" && group.count === 0,
    ),
    count: included.some((group) => group.count === null)
      ? null
      : included.reduce((sum, group) => sum + (group.count ?? 0), 0),
    outside: included.reduce((sum, group) => sum + group.outside, 0),
    reincluded: included.reduce((sum, group) => sum + group.reincluded, 0),
    globalScope:
      scopes.size > 1 ? ("mixed" as const) : (included[0]?.scope ?? "selected"),
    createCount: inventoryKnown ? included.length - reuseCount : null,
    reuseCount: inventoryKnown ? reuseCount : null,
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

export function matchesShareShipment(row: ShareShipment, query: string) {
  const key = query.trim().toLowerCase();
  return [row.trackingCode, ...(row.itemNames ?? [row.productName])].some(
    (field) => field.toLowerCase().includes(key),
  );
}

export function matchingGroups(groups: readonly ShareGroup[], query: string) {
  if (!query.trim()) return groups;
  const key = shareSearchKey(query);
  return groups.filter(
    (group) =>
      (key &&
        [group.name, group.code, group.phone].some((field) =>
          shareSearchKey(field).includes(key),
        )) ||
      (group.scope === "selected" &&
        group.fixed.some((row) => matchesShareShipment(row, query))),
  );
}

export function refreshRetailLinkages(
  accepted: ReadonlyMap<string, string | null>,
  rows: readonly ShareShipment[],
  confirmedTargets: ReadonlyMap<string, string>,
): ReadonlyMap<string, string | null> | null {
  // Retain last-known linkages across partial reads so a recovered row is checked.
  const next = new Map(accepted);
  for (const row of rows) {
    const id = row.id.toLowerCase();
    const customerId = row.customerId?.toLowerCase() ?? null;
    const previous = next.get(id);
    if (
      previous !== customerId &&
      !(previous === null && customerId === confirmedTargets.get(id))
    )
      return null;
    next.set(id, customerId);
  }
  return next;
}

export function reconcileShareCount(
  source: ShareSource,
  customerId: string,
  { total, rows }: { total: number; rows: readonly ShareShipment[] },
): ShareSource {
  const group = source.groups.find(({ id }) => id === customerId);
  if (
    !group ||
    group.countConflict ||
    !Number.isSafeInteger(total) ||
    total < 0
  )
    return source;

  const selected = new Map(
    source.selected.map((row) => [
      row.id.toLowerCase(),
      row.customerId?.toLowerCase() ?? null,
    ]),
  );
  const expected = new Set(
    [...selected].flatMap(([id, owner]) => (owner === customerId ? [id] : [])),
  );
  let linkageConflict = false;
  for (const row of rows) {
    const id = row.id.toLowerCase();
    if (selected.has(id) && selected.get(id) !== customerId)
      linkageConflict = true;
    expected.add(id);
  }
  const countConflict = linkageConflict || total < expected.size;
  if (!countConflict && total === group.eligibleCount) return source;
  return {
    ...source,
    groups: source.groups.map((current) =>
      current === group
        ? {
            ...group,
            eligibleCount: countConflict ? null : total,
            countConflict,
          }
        : current,
    ),
  };
}

export function isSharePreviewPage(
  page: { readonly total: number; readonly rows: readonly ShareShipment[] },
  customerId: string,
  number: number,
  size: number,
): boolean {
  if (
    !Number.isSafeInteger(page.total) ||
    page.total < 0 ||
    !Number.isSafeInteger(number) ||
    number < 1 ||
    !Number.isSafeInteger(size) ||
    size < 1
  )
    return false;
  const count = Math.max(0, Math.min(size, page.total - (number - 1) * size));
  return (
    page.rows.length === count &&
    page.rows.every((row) => isUuid(row.id) && row.customerId === customerId) &&
    new Set(page.rows.map((row) => row.id.toLowerCase())).size === count
  );
}
