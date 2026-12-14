"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Button } from "@nexora/ui";
import { CustomerStatus } from "@nexora/shared";
import { RefreshCw, Share2, Users, X } from "lucide-react";
import { getCurrentSessionEpoch } from "../../lib/api/workspace-auth.ts";
import type { Summary } from "../customers/types.ts";
import { SharingDialogShell } from "./SharingDialogShell.tsx";
import { shipmentApi, type ShipmentApi } from "../retail-packages/api.ts";
import { assignmentRateLimitMessage } from "../retail-packages/errors.ts";
import {
  isShareAccessDenied,
  type SearchShareGroups,
} from "./read-customer-share-source.ts";
import type { useShipmentCustomerAssignment } from "../retail-packages/useShipmentCustomerAssignment.ts";
import {
  ShareConfigure,
  createConfigureNavigation,
} from "./ShareConfigure.tsx";
import type { LoadSharePreview, PreviewPage } from "./SharePreview.tsx";
import { ResolveShareAssignments } from "./ResolveShareAssignments.tsx";
import {
  ShareResults,
  settleShareResults,
  type IssueShare,
  type ShareIssueCommand,
  type ShareResult,
} from "./ShareResults.tsx";
import {
  computeShareDraft,
  createShareDraft,
  resolveShareLayout,
  reconcileShareCount,
  refreshRetailLinkages,
  shareEntryIds,
  type ShareEntry,
  type ShareSource,
} from "./share-draft.ts";
import {
  saveUnlinkedAssignments,
  type AssignmentSettlement,
} from "./save-assignments.ts";
import styles from "./sharing.module.css";

type View = "configure" | "assign" | "result";
const emptySource: ShareSource = {
  ownerId: null,
  selected: [],
  groups: [],
  links: null,
};
type SharingAssignment = Pick<
  ReturnType<typeof useShipmentCustomerAssignment>,
  | "pendingShipmentIds"
  | "accessBlock"
  | "reserveSharingBatch"
  | "observeSharingLinkage"
  | "recordSharingAccess"
>;

interface Props {
  readonly entry: ShareEntry;
  readonly initialSource: ShareSource;
  readonly originatingTrigger?: HTMLButtonElement;
  readonly loadPreview?: LoadSharePreview;
  readonly searchGroups?: SearchShareGroups;
  readonly returnFocus?: () => HTMLElement | null;
  readonly assignmentApi?: ShipmentApi;
  readonly assignmentGuard?: SharingAssignment;
  readonly refreshSource: (
    selectedIds: readonly string[],
    signal: AbortSignal,
  ) => Promise<ShareSource>;
  readonly onClose: () => void;
  readonly onAssignmentsSettled?: () => void;
  readonly issue?: IssueShare;
  readonly clock?: () => number;
}

export function BulkShipmentShareDialog({
  entry,
  initialSource,
  originatingTrigger,
  loadPreview,
  searchGroups,
  returnFocus,
  assignmentApi = shipmentApi,
  assignmentGuard,
  refreshSource,
  onClose,
  onAssignmentsSettled,
  issue,
  clock = Date.now,
}: Props) {
  const [initial] = useState<ShareEntry>(() =>
    entry.mode === "customers"
      ? { mode: entry.mode, customerIds: [...entry.customerIds] }
      : { mode: entry.mode, shipmentIds: [...entry.shipmentIds] },
  );
  const [draft, setDraft] = useState(createShareDraft);
  const [{ source, revision: sourceRevision }, setReadState] = useState<{
    source: ShareSource | null;
    revision: number;
  }>({ source: initialSource, revision: 0 });
  const [openingLinkages] = useState(
    () =>
      new Map(
        initialSource.selected.map(({ id, customerId }) => [
          id.toLowerCase(),
          customerId?.toLowerCase() ?? null,
        ]),
      ),
  );
  const acceptedLinkages =
    useRef<ReadonlyMap<string, string | null>>(openingLinkages);
  const [navigation, setNavigation] = useState(createConfigureNavigation);
  const [view, setView] = useState<View>("configure");
  const [assignments, setAssignments] = useState<ReadonlyMap<string, Summary>>(
    new Map(),
  );
  const [reviewed, setReviewed] = useState<
    ReadonlyMap<string, AssignmentSettlement>
  >(new Map());
  const [notice, setNotice] = useState("");
  const [writeDenied, setWriteDenied] = useState(false);
  const [readError, setReadError] = useState<
    "retry" | "denied" | "linkage-changed" | null
  >(null);
  const [stale, setStale] = useState(false);
  const [confirm, setConfirm] = useState<"back" | "close" | null>(null);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<readonly ShareResult[]>([]);
  const issueSnapshot = useRef<ShareIssueCommand | null>(null);
  const activeOperation = useRef<AbortController | null>(null);
  const writing = useRef(false);
  const scroll = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const configureScroll = useRef(0);
  const previousView = useRef<View>("configure");
  const [epoch] = useState(getCurrentSessionEpoch);
  const live = useRef(false);

  useLayoutEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      activeOperation.current?.abort();
      activeOperation.current = null;
    };
  }, []);
  useEffect(() => {
    if (previousView.current === view) return;
    previousView.current = view;
    if (scroll.current)
      scroll.current.scrollTop =
        view === "configure" ? configureScroll.current : 0;
    heading.current?.focus({ preventScroll: true });
  }, [view]);

  useLayoutEffect(() => {
    if (readError === "linkage-changed") heading.current?.focus();
  }, [readError]);

  const now = clock();
  const summary = computeShareDraft(
    initial,
    source ?? emptySource,
    draft,
    now,
    Boolean(loadPreview),
  );
  const layout = resolveShareLayout(summary);
  const countConflict = summary.groups.some((group) => group.countConflict);
  const blocked = writeDenied || Boolean(assignmentGuard?.accessBlock);
  const guarded = new Set(
    summary.unlinked
      .filter((row) => {
        const last = reviewed.get(row.id);
        return (
          Boolean(assignmentGuard?.pendingShipmentIds.includes(row.id)) ||
          Boolean(
            last &&
              last.outcome !== "rejected" &&
              (!assignmentGuard || "customerId" in last),
          )
        );
      })
      .map((row) => row.id),
  );
  const readyAssignments = summary.unlinked.filter(
    (row) => assignments.has(row.id) && !guarded.has(row.id),
  );
  const ownsSession = () => live.current && getCurrentSessionEpoch() === epoch;
  const canIssue = Boolean(
    issue &&
      summary.inventoryKnown &&
      summary.includedCount &&
      summary.count !== null &&
      !summary.emptyFixed &&
      summary.expiresAt !== null &&
      !summary.unresolvedCount &&
      !busy &&
      !blocked &&
      !stale &&
      !countConflict &&
      guarded.size === 0,
  );
  const canAssign = !busy && !blocked && !stale && readyAssignments.length > 0;
  const title =
    view === "assign"
      ? "Gắn khách hàng cho kiện hàng chưa liên kết"
      : view === "result"
        ? "Kết quả chia sẻ theo khách hàng"
        : layout === "single"
          ? "Bản xem cấu hình cho một khách hàng"
          : "Chia sẻ theo dõi cho nhiều khách hàng";
  const description =
    view === "assign"
      ? "Chọn khách hàng và lưu để đưa kiện vào bản nháp chia sẻ."
      : view === "result"
        ? "Sao chép riêng liên kết hoặc tin nhắn để gửi cho từng khách hàng."
        : issue
          ? "Mỗi khách hàng nhận một liên kết riêng và chỉ xem được kiện hàng của chính mình."
          : "Bạn có thể xem và cấu hình phạm vi chia sẻ. Hiện chưa thể phát hành liên kết theo dõi.";
  const HeaderIcon =
    view === "configure" && initial.mode === "customers" ? Users : Share2;

  function begin(write = false) {
    if (activeOperation.current || !ownsSession()) return null;
    const operation = new AbortController();
    activeOperation.current = operation;
    writing.current = write;
    setBusy(true);
    return operation;
  }

  function owns(operation: AbortController) {
    return (
      activeOperation.current === operation &&
      !operation.signal.aborted &&
      ownsSession()
    );
  }

  function finish(operation: AbortController) {
    if (!owns(operation)) return;
    activeOperation.current = null;
    writing.current = false;
    setBusy(false);
  }

  function back() {
    if (activeOperation.current) return;
    if (assignments.size > 0) setConfirm("back");
    else setView("configure");
  }

  function close() {
    if (writing.current && ownsSession()) return;
    if (view === "assign" && assignments.size > 0) {
      setConfirm("close");
      return;
    }
    onClose();
  }

  function discardAssignments() {
    setAssignments(new Map());
    setConfirm(null);
    if (confirm === "close") onClose();
    else setView("configure");
  }

  async function refresh(operation: AbortController, settlements = reviewed) {
    const next = await refreshSource(shareEntryIds(initial), operation.signal);
    if (!owns(operation)) return false;
    if (source && next.ownerId !== source.ownerId)
      throw new Error("Shipment sharing owner changed.");
    assignmentGuard?.observeSharingLinkage(epoch, next.selected);
    if (initial.mode === "shipments") {
      const confirmedTargets = new Map(
        [...settlements.values()].flatMap((entry) =>
          entry.outcome === "confirmed" || entry.outcome === "observed"
            ? [[entry.id, entry.customerId] as const]
            : [],
        ),
      );
      const accepted = refreshRetailLinkages(
        acceptedLinkages.current,
        next.selected,
        confirmedTargets,
      );
      if (!accepted) {
        setStale(true);
        setReadState(({ revision }) => ({
          source: null,
          revision: revision + 1,
        }));
        setReadError("linkage-changed");
        return false;
      }
      acceptedLinkages.current = accepted;
    }
    setReadError(null);
    setReadState(({ revision }) => ({ source: next, revision: revision + 1 }));
    setAssignments((before) => {
      const nextDrafts = new Map(before);
      for (const row of next.selected) {
        if (row.customerId !== null) nextDrafts.delete(row.id.toLowerCase());
      }
      return nextDrafts;
    });
    setStale(false);
    return true;
  }

  const denyRead = useCallback(() => {
    if (!live.current || getCurrentSessionEpoch() !== epoch) return;
    activeOperation.current?.abort();
    activeOperation.current = null;
    writing.current = false;
    setBusy(false);
    setReadState(({ revision }) => ({ source: null, revision: revision + 1 }));
    setReadError("denied");
  }, [epoch]);

  const observeCount = useCallback(
    (customerId: string, page: PreviewPage, revision: number) => {
      if (!live.current || getCurrentSessionEpoch() !== epoch) return;
      setReadState((current) => {
        if (!current.source || current.revision !== revision) return current;
        const updated = reconcileShareCount(current.source, customerId, page);
        return updated === current.source
          ? current
          : { ...current, source: updated };
      });
    },
    [epoch],
  );

  function markReadFailure(operation: AbortController, error: unknown) {
    if (!owns(operation)) return;
    if (isShareAccessDenied(error)) {
      denyRead();
    } else {
      setStale(true);
      setReadError("retry");
    }
  }

  async function refreshAfterAssignment() {
    const operation = begin();
    if (!operation) return;
    try {
      if (await refresh(operation)) setNotice("Đã tải lại dữ liệu kiện hàng.");
    } catch (error) {
      markReadFailure(operation, error);
    } finally {
      finish(operation);
    }
  }

  async function save() {
    if (!canAssign) return;
    const operation = begin(true);
    if (!operation) return;
    const request = new Map(
      readyAssignments.flatMap(({ id }) => {
        const customer = assignments.get(id);
        return customer?.status === CustomerStatus.ACTIVE
          ? [[id, customer.id] as const]
          : [];
      }),
    );
    try {
      const saved = await saveUnlinkedAssignments(
        request,
        assignmentApi,
        operation.signal,
        () => owns(operation),
        assignmentGuard && {
          reserve(customerId, ids) {
            const rows = readyAssignments.filter((row) => ids.includes(row.id));
            const target = rows[0] && assignments.get(rows[0].id);
            if (
              !target ||
              target.id.toLowerCase() !== customerId ||
              rows.length !== ids.length
            )
              return null;
            return assignmentGuard.reserveSharingBatch(
              epoch,
              rows.map((row) => ({
                id: row.id,
                trackingCode: row.trackingCode,
                productName: row.productName,
                carrierLabel: row.carrierLabel ?? "",
                customerId: null,
                customer: null,
              })),
              target,
            );
          },
          onAccess: (reason) =>
            assignmentGuard.recordSharingAccess(epoch, reason),
        },
      );
      if (!owns(operation)) return;
      const nextDrafts = new Map(assignments);
      const observations = new Map(reviewed);
      let confirmed = 0;
      let observed = 0;
      let changed = 0;
      let unknown = 0;
      let access = false;
      let rateLimited = false;
      for (const entry of saved) {
        observations.set(entry.id, entry);
        if (entry.outcome === "confirmed") ++confirmed;
        if (entry.outcome === "observed") ++observed;
        if (entry.outcome === "changed") ++changed;
        if (entry.outcome === "unknown") ++unknown;
        if (entry.outcome === "access") access = true;
        if ("rateLimited" in entry && entry.rateLimited) rateLimited = true;
        if ("customerId" in entry) nextDrafts.delete(entry.id);
      }
      setAssignments(nextDrafts);
      setReviewed(observations);
      setWriteDenied(access);
      if (confirmed || observed || changed) onAssignmentsSettled?.();
      const count = (
        [
          [confirmed, "đã lưu"],
          [observed, "đã quan sát liên kết phù hợp"],
          [changed, "đã đổi liên kết"],
          [unknown, "chưa xác minh"],
          [request.size - confirmed - observed - changed - unknown, "chưa lưu"],
        ] as const
      )
        .filter(([value]) => value > 0)
        .map(([value, label]) => `${value} kiện ${label}`)
        .join(" · ");
      const detail = access
        ? "Phiên hoặc quyền truy cập đã thay đổi."
        : rateLimited
          ? assignmentRateLimitMessage
          : "";
      setNotice([count, detail].filter(Boolean).join(". "));
      if (access || rateLimited) return;
      if (confirmed || observed || changed || unknown) {
        try {
          if (!(await refresh(operation, observations))) return;
        } catch (error) {
          markReadFailure(operation, error);
          return;
        }
      }
      if (nextDrafts.size === 0) setView("configure");
    } catch {
      if (owns(operation)) setNotice("Không thể lưu bản nháp gắn khách hàng.");
    } finally {
      finish(operation);
    }
  }

  async function generate(failed?: readonly string[]) {
    if (!issue || !source || blocked || stale || (!failed && !canIssue)) return;
    const operation = begin(true);
    if (!operation) return;
    try {
      const fresh = computeShareDraft(
        initial,
        source,
        draft,
        clock(),
        Boolean(loadPreview),
      );
      const previous = issueSnapshot.current;
      if (
        !failed &&
        (fresh.expiresAt === null ||
          fresh.unresolvedCount ||
          fresh.emptyFixed ||
          fresh.count === null)
      )
        return;
      if (!failed && fresh.expiresAt !== null) {
        issueSnapshot.current = {
          items: fresh.included.map((group) => ({
            customerId: group.id,
            scope: group.scope,
            fixedIds:
              group.scope === "selected" ? group.fixed.map(({ id }) => id) : [],
            reuseLinkId: group.reuse.willReuse
              ? (group.reuse.candidate?.id ?? null)
              : null,
          })),
          expiresAt: fresh.expiresAt,
          visibility: { ...draft.visibility },
        };
      }
      const snapshot = failed ? previous : issueSnapshot.current;
      if (!snapshot) return;
      const retryable = new Set(
        results
          .filter((result) => result.outcome === "failed")
          .map((result) => result.customerId),
      );
      const items = failed
        ? snapshot.items.filter(
            ({ customerId }) =>
              failed.includes(customerId) && retryable.has(customerId),
          )
        : snapshot.items;
      if (!items.length) return;
      let next: readonly ShareResult[];
      try {
        next = settleShareResults(items, await issue({ ...snapshot, items }));
      } catch {
        next = settleShareResults(items, []);
      }
      if (!owns(operation)) return;
      if (failed) {
        const byId = new Map(next.map((result) => [result.customerId, result]));
        setResults((before) =>
          before.map((result) => byId.get(result.customerId) ?? result),
        );
      } else {
        setResults(next);
        setView("result");
      }
    } finally {
      finish(operation);
    }
  }

  return (
    <SharingDialogShell
      label={title}
      onClose={close}
      returnFocus={returnFocus}
      originatingTrigger={originatingTrigger}
      discardAssignments={
        confirm
          ? {
              count: assignments.size,
              onContinue: () => setConfirm(null),
              onDiscard: discardAssignments,
            }
          : undefined
      }
    >
      <div
        className={styles.shell}
        data-sharing-view={view}
        data-sharing-entry={initial.mode}
      >
        <header className={styles.header}>
          <div className={styles.shareIcon}>
            <HeaderIcon aria-hidden="true" />
          </div>
          <div>
            <h2 ref={heading} tabIndex={-1}>
              {title}
            </h2>
            <p>{description}</p>
          </div>
          {source && view === "configure" && (
            <Button
              variant="ghost-on-dark"
              icon
              aria-label="Tải lại dữ liệu chia sẻ"
              title="Tải lại dữ liệu chia sẻ"
              disabled={busy}
              onClick={() => void refreshAfterAssignment()}
            >
              <RefreshCw aria-hidden="true" />
            </Button>
          )}
          <Button
            variant="ghost-on-dark"
            icon
            aria-label="Đóng chia sẻ"
            disabled={busy && writing.current}
            onClick={close}
          >
            <X aria-hidden="true" />
          </Button>
        </header>
        <div ref={scroll} className={styles.body} aria-busy={busy}>
          {view !== "result" && notice && (
            <p className={styles.notice} role="status">
              {notice}
            </p>
          )}
          {readError === "linkage-changed" && (
            <p role="alert" className={styles.notice}>
              Liên kết khách hàng của kiện đã chọn đã thay đổi. Hãy đóng và mở
              lại chia sẻ để xem lại lựa chọn.
            </p>
          )}
          {readError === "denied" && (
            <p role="alert" className={styles.notice}>
              Bạn không còn quyền xem các kiện hàng này.
            </p>
          )}
          {readError !== "denied" &&
            (readError === "retry" ||
              source?.readFailed ||
              countConflict ||
              (guarded.size > 0 && !blocked && !busy)) && (
              <div className={styles.notice}>
                <span role="status">
                  {countConflict
                    ? "Số kiện hiện tại không khớp với lựa chọn ban đầu. Hãy tải lại dữ liệu."
                    : readError === "retry" || source?.readFailed
                      ? "Một số dữ liệu kiện hàng chưa tải được."
                      : "Có kiện hàng đang chờ xác minh liên kết."}
                </span>
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => void refreshAfterAssignment()}
                >
                  {source ? "Tải lại dữ liệu" : "Thử lại"}
                </Button>
              </div>
            )}
          {source && (source.missingIds?.length ?? 0) > 0 && (
            <p role="status" className={styles.notice}>
              {source.missingIds?.length}{" "}
              {initial.mode === "customers" ? "khách hàng" : "kiện hàng"} không
              còn khả dụng trong phạm vi truy cập.
            </p>
          )}
          {source && blocked && !notice && (
            <p role="status" className={styles.notice}>
              Bạn không có quyền cập nhật liên kết khách hàng trong phiên này.
            </p>
          )}
          {source && view === "configure" && (
            <ShareConfigure
              view={summary}
              draft={draft}
              edit={setDraft}
              navigation={navigation}
              navigate={setNavigation}
              now={now}
              loadPreview={loadPreview}
              searchGroups={searchGroups}
              onReadDenied={denyRead}
              onCountObserved={observeCount}
              sourceRevision={sourceRevision}
              resolveUnassigned={() => {
                configureScroll.current = scroll.current?.scrollTop ?? 0;
                setView("assign");
              }}
            />
          )}
          {source && view === "assign" && (
            <ResolveShareAssignments
              shipments={summary.unlinked}
              drafts={assignments}
              edit={setAssignments}
              unknown={guarded}
              epoch={epoch}
              disabled={busy || blocked || stale}
              onBack={back}
            />
          )}
          {view === "result" && (
            <ShareResults
              results={results}
              messageDetails={
                new Map(
                  issueSnapshot.current?.items.map((item) => [
                    item.customerId,
                    {
                      scope: item.scope,
                      trackingCodes:
                        summary.groups
                          .find((group) => group.id === item.customerId)
                          ?.initial.filter((row) =>
                            item.fixedIds.includes(row.id),
                          )
                          .map((row) => row.trackingCode) ?? [],
                    },
                  ]),
                )
              }
              customers={
                new Map(summary.groups.map((group) => [group.id, group]))
              }
              retry={(ids) => void generate(ids)}
              busy={busy}
              ownsSession={ownsSession}
            />
          )}
        </div>
        <footer className={styles.footer}>
          {!source ? (
            <Button variant="secondary" onClick={close}>
              Đóng
            </Button>
          ) : view === "assign" ? (
            <>
              <span>
                Đã chọn khách hàng cho{" "}
                <strong>
                  {readyAssignments.length}/{summary.unlinked.length}
                </strong>{" "}
                kiện
              </span>
              <div className={styles.actions}>
                <Button variant="secondary" disabled={busy} onClick={back}>
                  Quay lại
                </Button>
                <Button
                  variant="emphasis"
                  disabled={!canAssign}
                  onClick={() => void save()}
                >
                  {busy ? "Đang lưu…" : "Lưu và tiếp tục"}
                </Button>
              </div>
            </>
          ) : view === "result" ? (
            <Button variant="secondary" disabled={busy} onClick={close}>
              Đóng
            </Button>
          ) : (
            <>
              <div aria-live="polite">
                <strong>
                  {summary.count === null
                    ? "Chưa xác định số kiện"
                    : `${summary.count} kiện`}{" "}
                  · {summary.includedCount} khách hàng
                </strong>
                {(summary.createCount ?? 0) > 0 && (
                  <span> │ {summary.createCount} tạo mới</span>
                )}
                {(summary.reuseCount ?? 0) > 0 && (
                  <span> · {summary.reuseCount} dùng lại</span>
                )}
                <small>
                  {summary.outside > 0 &&
                    `+${summary.outside} kiện ngoài ban đầu. `}
                  {summary.unlinked.length > 0 &&
                    `Bỏ qua ${summary.unlinked.length} kiện chưa liên kết.`}
                </small>
              </div>
              <div className={styles.actions}>
                <Button variant="secondary" disabled={busy} onClick={close}>
                  Hủy
                </Button>
                <Button
                  variant="emphasis"
                  disabled={!canIssue}
                  onClick={() => void generate()}
                >
                  <Share2 aria-hidden="true" />
                  {!issue
                    ? "Phát hành liên kết chưa khả dụng"
                    : busy
                      ? "Đang chuẩn bị…"
                      : `${summary.reuseCount ? (summary.createCount ? "Chuẩn bị" : "Lấy") : "Tạo"} ${summary.includedCount} liên kết`}
                </Button>
              </div>
            </>
          )}
        </footer>
      </div>
    </SharingDialogShell>
  );
}
