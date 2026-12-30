"use client";
import { useEffect, useRef, useState } from "react";
import {
  Bookmark,
  Copy,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { Button, SearchInput } from "@nexora/ui";
import { FilterPopoverShell } from "../../components/filter-popover/FilterPopoverShell.tsx";
import { getCurrentSessionEpoch } from "../../lib/api/workspace-auth.ts";
import {
  SavedDialog,
  type SavedIntent,
  type SavedPage,
} from "./RetailSavedFilterDialog.tsx";
import type { SavedConfiguration } from "./filters.ts";
import {
  savedFilterApi,
  savedFilterError,
  type SavedFilter,
} from "./saved-filter-api.ts";
import { useFilterDialogFocus } from "./RetailAppliedFilters.tsx";
import styles from "./retail-filters.module.css";

function dialogKey(intent: SavedIntent) {
  if ("record" in intent) return `${intent.kind}:${intent.record.id}`;
  return intent.kind === "copy" ? `copy:${intent.sourceId}` : "create";
}

export function RetailSavedFilters({
  configuration,
  active,
  dirty,
  onApply,
  onSaved,
  onRemoved,
  intent,
  setIntent,
  onDisclosure,
}: {
  configuration: SavedConfiguration;
  active: SavedFilter | null;
  dirty: boolean;
  onApply: (record: SavedFilter) => boolean;
  onSaved: (record: SavedFilter, kind: SavedIntent["kind"]) => void;
  onRemoved: (id: string) => void;
  intent: SavedIntent | null;
  setIntent: (intent: SavedIntent | null) => void;
  onDisclosure?: (open: boolean) => void;
}) {
  useFilterDialogFocus(Boolean(intent));
  const search = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  // A retry must keep the failed page and its already merged prefix.
  const [attempt, setAttempt] = useState(0);
  const [version, setVersion] = useState(0);
  const [loaded, setLoaded] = useState<{
    version: number;
    page: number;
    records: SavedFilter[];
    pagination: SavedPage["pagination"];
  }>();
  const [failed, setFailed] = useState<{
    version: number;
    page: number;
    text: string;
  }>();
  const [actionError, setActionError] = useState("");
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [actionsId, setActionsId] = useState<string | null>(null);
  const details = useRef<AbortController | null>(null);

  function reload() {
    setPage(1);
    setVersion((previous) => previous + 1);
    setFailed(undefined);
  }
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const epoch = getCurrentSessionEpoch();
    void savedFilterApi.list(page, controller.signal).then(
      (result) => {
        if (controller.signal.aborted || epoch !== getCurrentSessionEpoch())
          return;
        setFailed(undefined);
        setLoaded((previous) => {
          const records =
            page > 1 && previous?.version === version ? previous.records : [];
          const merged = new Map(
            [...records, ...result.preferences].map((record) => [
              record.id,
              record,
            ]),
          );
          return {
            version,
            page,
            records: [...merged.values()],
            pagination: result.pagination,
          };
        });
      },
      (error: unknown) => {
        if (!controller.signal.aborted && epoch === getCurrentSessionEpoch())
          setFailed({ version, page, text: savedFilterError(error) });
      },
    );
    return () => controller.abort();
  }, [open, page, version, attempt]);
  useEffect(() => () => details.current?.abort(), []);
  function toggle(next: boolean) {
    setOpen(next);
    onDisclosure?.(next);
    if (!next) {
      setActionsId(null);
      details.current?.abort();
      details.current = null;
      setLoadingId(null);
      setActionError("");
    } else {
      setQ("");
      reload();
    }
  }
  async function detail(
    record: SavedFilter,
    close: () => void,
    action: "apply" | "copy" | "rename",
  ) {
    if (details.current) return;
    const controller = new AbortController();
    details.current = controller;
    const epoch = getCurrentSessionEpoch();
    // The initiating button becomes disabled while Detail is in flight.
    search.current?.focus({ preventScroll: true });
    setLoadingId(record.id);
    setActionError("");
    try {
      const saved = await savedFilterApi.get(record.id, controller.signal);
      if (controller.signal.aborted || epoch !== getCurrentSessionEpoch())
        return;
      if (action === "apply") {
        if (!onApply(saved)) {
          setActionError(
            "Không thể áp dụng bộ lọc. Hãy kiểm tra trạng thái liên kết khách hàng và giới hạn dữ liệu tìm kiếm.",
          );
          return;
        }
      } else if (action === "copy") {
        setIntent({
          kind: "copy",
          sourceId: saved.id,
          sourceName: saved.name,
          name: `${[...saved.name].slice(0, 88).join("")} (bản sao)`,
          configuration: saved.configuration,
        });
      } else
        setIntent({
          kind: "rename",
          record: saved,
          configuration: saved.configuration,
        });
      close();
    } catch (error) {
      if (!controller.signal.aborted && epoch === getCurrentSessionEpoch())
        setActionError(savedFilterError(error));
    } finally {
      if (
        details.current === controller &&
        !controller.signal.aborted &&
        epoch === getCurrentSessionEpoch()
      ) {
        details.current = null;
        setLoadingId(null);
      }
    }
  }
  const current = loaded?.version === version ? loaded : undefined;
  const error =
    failed?.version === version && failed.page === page
      ? failed.text
      : undefined;
  const loading = current?.page !== page && !error;
  const records =
    current?.records.filter(({ name }) =>
      name.toLocaleLowerCase("vi").includes(q.trim().toLocaleLowerCase("vi")),
    ) ?? [];
  if (actionsId && !records.some((record) => record.id === actionsId))
    setActionsId(null);
  const canSave = Boolean(
    configuration.q ||
      configuration.quickFilter ||
      configuration.filters?.length,
  );
  return (
    <>
      <FilterPopoverShell
        trigger={
          <>
            <Bookmark size={15} aria-hidden="true" /> Bộ lọc đã lưu
          </>
        }
        triggerLabel="Bộ lọc đã lưu"
        title={
          <span className={styles.iconLabel}>
            <Bookmark size={14} />
            Bộ lọc đã lưu{" "}
            {current && current.pagination.total > 0 && (
              <small>
                {current.records.length}/{current.pagination.total}
              </small>
            )}
          </span>
        }
        dialogLabel="Bộ lọc đã lưu"
        open={open}
        onOpenChange={toggle}
        activeTrigger
        anchorClassName={styles.filterAnchor}
        floatingWidth={400}
        align="end"
        panelClassName={styles.panel}
        headingClassName={styles.heading}
        initialFocusSelector="input[type=search]"
      >
        {({ close }) => (
          <>
            <div className={styles.savedSearch}>
              <SearchInput
                ref={search}
                type="search"
                value={q}
                onChange={(event) => setQ(event.target.value)}
                leadingIcon={<Search />}
                aria-label="Tìm trong bộ lọc đã tải"
                placeholder="Tìm bộ lọc theo tên…"
              />
              {!!current?.records.length && (
                <p className={styles.hint}>Tìm trong các bộ lọc đã tải.</p>
              )}
              {actionError && (
                <p className={styles.error} role="alert">
                  {actionError}
                </p>
              )}
              {loadingId && (
                <p className={styles.hint} role="status">
                  Đang tải bộ lọc đã chọn…
                </p>
              )}
            </div>
            <div
              className={styles.savedList}
              data-initial={!current?.records.length || undefined}
              aria-busy={loading || !!loadingId}
              onKeyDown={(event) => {
                if (
                  event.key !== "Escape" ||
                  !actionsId ||
                  event.nativeEvent.isComposing
                )
                  return;
                event.preventDefault();
                event.stopPropagation();
                event.currentTarget
                  .querySelector<HTMLButtonElement>(
                    'button[aria-expanded="true"]',
                  )
                  ?.focus();
                setActionsId(null);
              }}
            >
              {records.map((record) => (
                <div key={record.id} className={styles.savedRow}>
                  <Button
                    presentation="inline"
                    disabled={loadingId !== null}
                    onClick={() => {
                      void detail(record, close, "apply");
                    }}
                    aria-label={`Áp dụng ${record.name}`}
                    aria-describedby={`saved-summary-${record.id}`}
                  >
                    <span className={styles.savedName}>
                      <strong>{record.name}</strong>
                      <small id={`saved-summary-${record.id}`}>
                        {record.configuration.filters?.length ?? 0} điều kiện
                        nâng cao
                        {record.configuration.q && " · Có từ khóa"}
                        {record.configuration.quickFilter === "linked" &&
                          " · Đã liên kết"}
                        {record.configuration.quickFilter === "unlinked" &&
                          " · Chưa liên kết"}
                        {" · v"}
                        {record.revision}
                        {record.id === active?.id &&
                          (dirty
                            ? " · Có thay đổi chưa lưu"
                            : " · Đang áp dụng")}
                      </small>
                    </span>
                  </Button>
                  <Button
                    presentation="compact"
                    disabled={loadingId !== null}
                    aria-label={`Thao tác cho bộ lọc ${record.name}`}
                    aria-describedby={`saved-summary-${record.id}`}
                    aria-expanded={actionsId === record.id}
                    aria-controls={
                      actionsId === record.id
                        ? `saved-actions-${record.id}`
                        : undefined
                    }
                    onClick={() =>
                      setActionsId(actionsId === record.id ? null : record.id)
                    }
                  >
                    <MoreHorizontal size={16} />
                  </Button>
                  {actionsId === record.id && (
                    <div
                      className={styles.savedActions}
                      id={`saved-actions-${record.id}`}
                      role="group"
                      aria-label={`Thao tác ${record.name}`}
                    >
                      <strong>{record.name}</strong>
                      <Button
                        variant="ghost"
                        disabled={loadingId !== null}
                        aria-label={`Đổi tên ${record.name}`}
                        onClick={() => {
                          void detail(record, close, "rename");
                        }}
                      >
                        <Pencil size={14} /> Đổi tên
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={loadingId !== null}
                        aria-label={`Sao chép ${record.name}`}
                        onClick={() => {
                          void detail(record, close, "copy");
                        }}
                      >
                        <Copy size={14} /> Tạo bản sao
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={loadingId !== null || !canSave}
                        aria-label={`Cập nhật ${record.name} theo bộ lọc hiện tại`}
                        onClick={() => {
                          setIntent({ kind: "update", record, configuration });
                          close();
                        }}
                      >
                        <RefreshCw size={14} /> Cập nhật theo bộ lọc hiện tại
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={loadingId !== null}
                        aria-label={`Xóa ${record.name}`}
                        onClick={() => {
                          setIntent({
                            kind: "delete",
                            record,
                            configuration: record.configuration,
                          });
                          close();
                        }}
                      >
                        <Trash2 size={14} /> Xóa
                      </Button>
                    </div>
                  )}
                </div>
              ))}
              {error && (
                <div className={styles.listFeedback} role="alert">
                  <strong>
                    {page === 1
                      ? "Chưa tải được danh sách"
                      : "Không tải thêm được bộ lọc"}
                  </strong>
                  <p>
                    {page === 1 && error === savedFilterError(undefined)
                      ? "Thử lại để lấy các bộ lọc đã lưu."
                      : error}
                  </p>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      search.current?.focus({ preventScroll: true });
                      setFailed(undefined);
                      setAttempt((previous) => previous + 1);
                    }}
                  >
                    Thử lại
                  </Button>
                </div>
              )}
              {loading && (
                <p className={styles.listFeedback} role="status">
                  {page === 1 ? "Đang tải bộ lọc…" : "Đang tải thêm bộ lọc…"}
                </p>
              )}
              {!error && !loading && records.length === 0 && (
                <p className={styles.listFeedback} role="status">
                  {current?.records.length && q.trim() ? (
                    "Không tìm thấy tên phù hợp trong các bộ lọc đã tải."
                  ) : (
                    <>
                      Chưa có bộ lọc đã lưu.
                      {canSave && (
                        <span>
                          Chọn Lưu bộ lọc hiện tại để dùng lại lần sau.
                        </span>
                      )}
                    </>
                  )}
                </p>
              )}
              {!error &&
                current &&
                current.page < current.pagination.totalPages && (
                  <Button
                    variant="secondary"
                    disabled={loading}
                    onClick={() => {
                      search.current?.focus({ preventScroll: true });
                      setPage(current.page + 1);
                    }}
                  >
                    Tải thêm bộ lọc
                  </Button>
                )}
            </div>
            <footer className={styles.footer}>
              <Button
                variant="navy"
                disabled={!canSave || loadingId !== null}
                onClick={() => {
                  setIntent({ kind: "create", configuration });
                  close();
                }}
              >
                <Plus size={14} /> Lưu bộ lọc hiện tại
              </Button>
            </footer>
          </>
        )}
      </FilterPopoverShell>
      {intent && (
        <SavedDialog
          key={dialogKey(intent)}
          intent={intent}
          close={() => setIntent(null)}
          onSaved={(record) => {
            onSaved(record, intent.kind);
            reload();
            setIntent(null);
          }}
          onRemoved={(id) => {
            onRemoved(id);
            reload();
            setIntent(null);
          }}
          onRefreshList={() => {
            setIntent(null);
            toggle(true);
          }}
          onCreateInstead={(name, configuration) =>
            setIntent({ kind: "create", name, configuration })
          }
        />
      )}
    </>
  );
}
