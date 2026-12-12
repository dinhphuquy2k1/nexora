"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@nexora/ui";
import { CustomerStatus } from "@nexora/shared";
import { Share2, X } from "lucide-react";
import { getCurrentSessionEpoch } from "../../lib/api/workspace-auth.ts";
import type { Summary } from "../customers/types.ts";
import { RetailPackageDialog } from "../retail-packages/RetailPackageDialog.tsx";
import { shipmentApi } from "../retail-packages/api.ts";
import {
  ShareConfigure,
  createConfigureNavigation,
} from "./ShareConfigure.tsx";
import { ShareConfirmation } from "./ShareControls.tsx";
import type { LoadSharePreview } from "./SharePreview.tsx";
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
  type ShareSource,
} from "./share-draft.ts";
import {
  saveUnlinkedAssignments,
  type AssignmentSettlement,
} from "./save-assignments.ts";
import styles from "./sharing.module.css";

type View = "configure" | "assign" | "result";

interface Props {
  readonly initialIds: readonly string[];
  readonly initialSource: ShareSource;
  readonly loadPreview: LoadSharePreview;
  readonly refreshSource: (
    selectedIds: readonly string[],
    signal: AbortSignal,
  ) => Promise<ShareSource>;
  readonly onClose: () => void;
  readonly onAssignmentsSettled: () => void;
  readonly issue?: IssueShare;
  readonly clock?: () => number;
}

export function BulkShipmentShareDialog({
  initialIds,
  initialSource,
  loadPreview,
  refreshSource,
  onClose,
  onAssignmentsSettled,
  issue,
  clock = Date.now,
}: Props) {
  const [initial] = useState(() => [...initialIds]);
  const [draft, setDraft] = useState(createShareDraft);
  const [source, setSource] = useState(initialSource);
  const [navigation, setNavigation] = useState(createConfigureNavigation);
  const [view, setView] = useState<View>("configure");
  const [assignments, setAssignments] = useState<ReadonlyMap<string, Summary>>(
    new Map(),
  );
  const [reviewed, setReviewed] = useState<
    ReadonlyMap<string, AssignmentSettlement>
  >(new Map());
  const [notice, setNotice] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [stale, setStale] = useState(false);
  const [confirm, setConfirm] = useState<"back" | "close" | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<readonly ShareResult[]>([]);
  const issueSnapshot = useRef<ShareIssueCommand | null>(null);
  const activeOperation = useRef<AbortController | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const configureScroll = useRef(0);
  const previousView = useRef<View>("configure");
  const [epoch] = useState(getCurrentSessionEpoch);
  const live = useRef(false);

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      activeOperation.current?.abort();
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

  const now = clock();
  const summary = computeShareDraft(initial, source, draft, now);
  const guarded = new Set(
    summary.unlinked
      .filter((row) => {
        const last = reviewed.get(row.id);
        return last && last.outcome !== "rejected";
      })
      .map((row) => row.id),
  );
  const readyAssignments = summary.unlinked.filter(
    (row) => assignments.has(row.id) && !guarded.has(row.id),
  );
  const ownsSession = () => live.current && getCurrentSessionEpoch() === epoch;
  const canIssue = Boolean(
    issue &&
      summary.includedCount &&
      !summary.emptyFixed &&
      summary.expiresAt !== null &&
      !summary.unresolvedCount &&
      !busy &&
      !blocked &&
      !stale &&
      guarded.size === 0,
  );
  const canAssign = !busy && !blocked && !stale && readyAssignments.length > 0;
  const title =
    view === "assign"
      ? "Gắn khách hàng cho kiện hàng chưa liên kết"
      : view === "result"
        ? "Kết quả chia sẻ theo khách hàng"
        : "Chia sẻ theo dõi cho nhiều khách hàng";
  const description =
    view === "assign"
      ? "Chọn khách hàng và lưu để đưa kiện vào bản nháp chia sẻ."
      : view === "result"
        ? "Sao chép riêng liên kết hoặc tin nhắn để gửi cho từng khách hàng."
        : "Mỗi khách hàng nhận một liên kết riêng và chỉ xem được kiện hàng của chính mình.";

  function edit(next: typeof draft) {
    setDirty(true);
    setDraft(next);
    setConfirm(null);
  }

  function begin() {
    if (activeOperation.current || !ownsSession()) return null;
    const operation = new AbortController();
    activeOperation.current = operation;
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
    setBusy(false);
  }

  function back() {
    if (activeOperation.current) return;
    if (assignments.size > 0) setConfirm("back");
    else setView("configure");
  }

  function close() {
    if (activeOperation.current && ownsSession()) return;
    if (
      view === "result" ||
      (view === "assign" ? assignments.size === 0 : !dirty)
    ) {
      onClose();
    } else {
      setConfirm("close");
    }
  }

  async function refresh(operation: AbortController) {
    const next = await refreshSource(initial, operation.signal);
    if (!owns(operation)) return false;
    if (next.ownerId !== initialSource.ownerId)
      throw new Error("Shipment sharing owner changed.");
    setSource(next);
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

  async function refreshAfterAssignment() {
    const operation = begin();
    if (!operation) return;
    try {
      if (await refresh(operation)) setNotice("Đã tải lại dữ liệu kiện hàng.");
    } catch {
      if (owns(operation)) setNotice("Chưa tải lại được dữ liệu kiện hàng.");
    } finally {
      finish(operation);
    }
  }

  async function save() {
    if (!canAssign) return;
    const operation = begin();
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
        shipmentApi,
        operation.signal,
        () => owns(operation),
      );
      if (!owns(operation)) return;
      const nextDrafts = new Map(assignments);
      const observations = new Map(reviewed);
      let confirmed = 0;
      let observed = 0;
      let changed = 0;
      let unknown = 0;
      let access = false;
      for (const entry of saved) {
        observations.set(entry.id, entry);
        if (entry.outcome === "confirmed") ++confirmed;
        if (entry.outcome === "observed") ++observed;
        if (entry.outcome === "changed") ++changed;
        if (entry.outcome === "unknown") ++unknown;
        if (entry.outcome === "access") access = true;
        if ("customerId" in entry) nextDrafts.delete(entry.id);
      }
      setAssignments(nextDrafts);
      setReviewed(observations);
      setBlocked(access);
      if (confirmed || observed || changed) onAssignmentsSettled();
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
      setNotice(
        access ? `${count}. Phiên hoặc quyền truy cập đã thay đổi.` : count,
      );
      if (access) return;
      if (confirmed || observed || changed || unknown) {
        try {
          if (!(await refresh(operation))) return;
        } catch {
          if (owns(operation)) {
            setStale(true);
            setNotice(`${count}. Chưa tải lại được dữ liệu kiện hàng.`);
          }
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
    if (!issue || blocked || stale || (!failed && !canIssue)) return;
    const operation = begin();
    if (!operation) return;
    try {
      const fresh = computeShareDraft(initial, source, draft, clock());
      const previous = issueSnapshot.current;
      if (
        !failed &&
        (fresh.expiresAt === null || fresh.unresolvedCount || fresh.emptyFixed)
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
    <RetailPackageDialog size="sharing" label={title} onClose={close}>
      <div className={styles.shell} data-sharing-view={view}>
        <header className={styles.header}>
          <div className={styles.shareIcon}>
            <Share2 aria-hidden="true" />
          </div>
          <div>
            <h2 ref={heading} tabIndex={-1}>
              {title}
            </h2>
            <p>{description}</p>
          </div>
          <Button
            variant="ghost-on-dark"
            icon
            aria-label="Đóng chia sẻ"
            disabled={busy}
            onClick={close}
          >
            <X aria-hidden="true" />
          </Button>
        </header>
        <div ref={scroll} className={styles.body} aria-busy={busy}>
          {confirm && (
            <ShareConfirmation
              onCancel={() => setConfirm(null)}
              onConfirm={() => {
                const action = confirm;
                setConfirm(null);
                setAssignments(new Map());
                if (action === "close") onClose();
                else setView("configure");
              }}
            >
              {view === "assign"
                ? "Bỏ các lựa chọn gắn khách hàng chưa lưu?"
                : "Bỏ thay đổi trong bản nháp chia sẻ?"}
            </ShareConfirmation>
          )}
          {view !== "result" && notice && (
            <div className={styles.notice} role="status">
              <span>{notice}</span>
              {(stale || (guarded.size > 0 && !blocked)) && (
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => void refreshAfterAssignment()}
                >
                  Tải lại dữ liệu
                </Button>
              )}
            </div>
          )}
          {view === "configure" && (
            <ShareConfigure
              view={summary}
              draft={draft}
              edit={edit}
              navigation={navigation}
              navigate={setNavigation}
              now={now}
              loadPreview={loadPreview}
              resolveUnassigned={() => {
                configureScroll.current = scroll.current?.scrollTop ?? 0;
                setConfirm(null);
                setView("assign");
              }}
            />
          )}
          {view === "assign" && (
            <ResolveShareAssignments
              shipments={summary.unlinked}
              drafts={assignments}
              edit={(next) => {
                setAssignments(next);
                setConfirm(null);
              }}
              unknown={guarded}
              epoch={epoch}
              disabled={busy || blocked || stale}
              onBack={back}
            />
          )}
          {view === "result" && (
            <ShareResults
              results={results}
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
          {view === "assign" ? (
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
                  {summary.count} kiện · {summary.includedCount} khách hàng
                </strong>
                {summary.createCount > 0 && (
                  <span> │ {summary.createCount} tạo mới</span>
                )}
                {summary.reuseCount > 0 && (
                  <span> · {summary.reuseCount} dùng lại</span>
                )}
                <small>
                  {summary.outside > 0 &&
                    `+${summary.outside} kiện ngoài ban đầu. `}
                  {summary.unlinked.length > 0 &&
                    `Bỏ qua ${summary.unlinked.length} kiện chưa liên kết.`}
                  {!issue && " Phát hành liên kết chưa khả dụng."}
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
                  {busy
                    ? "Đang chuẩn bị…"
                    : `${summary.reuseCount ? (summary.createCount ? "Chuẩn bị" : "Lấy") : "Tạo"} ${summary.includedCount} liên kết`}
                </Button>
              </div>
            </>
          )}
        </footer>
      </div>
    </RetailPackageDialog>
  );
}
