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
import { Button, Overlay, SearchInput, TextInput } from "@nexora/ui";
import { FilterPopoverShell } from "../../components/filter-popover/FilterPopoverShell.tsx";
import { getCurrentSessionEpoch } from "../../lib/api/workspace-auth.ts";
import { ShipmentApiError } from "./errors.ts";
import { filterSummary, type SavedConfiguration } from "./filters.ts";
import {
  savedFilterApi,
  savedFilterError,
  type SavedFilter,
} from "./saved-filter-api.ts";
import styles from "./retail-filters.module.css";

export type SavedIntent =
  | { kind: "create"; configuration: SavedConfiguration; name?: string }
  | {
      kind: "rename" | "update" | "delete";
      record: SavedFilter;
      configuration: SavedConfiguration;
    };
type SavedPage = Awaited<ReturnType<typeof savedFilterApi.list>>;

export function RetailSavedFilters({
  configuration,
  active,
  onApply,
  onSaved,
  onRemoved,
  intent,
  setIntent,
  onDisclosure,
}: {
  configuration: SavedConfiguration;
  active: SavedFilter | null;
  onApply: (record: SavedFilter) => boolean;
  onSaved: (record: SavedFilter, kind: SavedIntent["kind"]) => void;
  onRemoved: (id: string) => void;
  intent: SavedIntent | null;
  setIntent: (intent: SavedIntent | null) => void;
  onDisclosure?: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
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
  }, [open, page, version]);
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
    setLoadingId(record.id);
    setActionError("");
    try {
      const saved = await savedFilterApi.get(record.id, controller.signal);
      if (controller.signal.aborted || epoch !== getCurrentSessionEpoch())
        return;
      if (action === "apply") {
        if (!onApply(saved)) {
          setActionError(
            "Không thể áp dụng bộ lọc này với điều kiện tìm kiếm hiện tại.",
          );
          return;
        }
      } else if (action === "copy") {
        setIntent({
          kind: "create",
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
      if (details.current === controller) {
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
                type="search"
                value={q}
                onChange={(event) => setQ(event.target.value)}
                leadingIcon={<Search />}
                aria-label="Tìm trong bộ lọc đã tải"
                placeholder="Tìm bộ lọc theo tên…"
              />
              {q && <p className={styles.hint}>Tìm trong các bộ lọc đã tải.</p>}
            </div>
            <div className={styles.savedList} aria-busy={loading}>
              {actionError && (
                <p className={styles.error} role="alert">
                  {actionError}
                </p>
              )}
              {error && (
                <div className={styles.listFeedback} role="alert">
                  <strong>Không tải được bộ lọc đã lưu</strong>
                  <p>{error}</p>
                  <Button variant="secondary" onClick={reload}>
                    Thử lại
                  </Button>
                </div>
              )}
              {records.map((record) => (
                <div key={record.id} className={styles.savedRow}>
                  <Button
                    presentation="inline"
                    disabled={loadingId !== null}
                    onClick={() => {
                      void detail(record, close, "apply");
                    }}
                    aria-label={`Áp dụng ${record.name}`}
                  >
                    <span className={styles.savedName}>
                      <strong>{record.name}</strong>
                      <small>
                        {record.configuration.filters?.length ?? 0} điều kiện ·
                        v{record.revision}{" "}
                        {record.id === active?.id && "· Đang áp dụng"}
                      </small>
                    </span>
                  </Button>
                  <Button
                    presentation="compact"
                    aria-label={`Thao tác cho bộ lọc ${record.name}`}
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
              {loading && (
                <p className={styles.listFeedback} role="status">
                  Đang tải bộ lọc…
                </p>
              )}
              {loadingId && (
                <p className={styles.hint} role="status">
                  Đang tải bộ lọc đã chọn…
                </p>
              )}
              {!error && !loading && records.length === 0 && (
                <p className={styles.listFeedback}>
                  {q
                    ? "Không tìm thấy bộ lọc phù hợp."
                    : "Chưa có bộ lọc đã lưu."}
                </p>
              )}
              {!error &&
                current &&
                current.page < current.pagination.totalPages && (
                  <Button
                    variant="secondary"
                    disabled={loading}
                    onClick={() => setPage(current.page + 1)}
                  >
                    Tải thêm bộ lọc
                  </Button>
                )}
            </div>
            <footer className={styles.footer}>
              <Button
                className={styles.primaryAction}
                disabled={!canSave}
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
          key={
            intent.kind === "create"
              ? "create"
              : `${intent.kind}:${intent.record.id}`
          }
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
          onCreateInstead={(name, configuration) =>
            setIntent({ kind: "create", name, configuration })
          }
        />
      )}
    </>
  );
}

function SavedDialog({
  intent,
  close,
  onSaved,
  onRemoved,
  onCreateInstead,
}: {
  intent: SavedIntent;
  close: () => void;
  onSaved: (record: SavedFilter) => void;
  onRemoved: (id: string) => void;
  onCreateInstead: (name: string, configuration: SavedConfiguration) => void;
}) {
  const [record, setRecord] = useState(
    intent.kind === "create" ? null : intent.record,
  );
  const [configuration, setConfiguration] = useState(intent.configuration);
  const [name, setName] = useState(
    intent.kind === "create" ? (intent.name ?? "") : intent.record.name,
  );
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{
    text: string;
    reconcile: boolean;
    conflict: boolean;
  }>();
  const inFlight = useRef(false);
  const controller = useRef(new AbortController());
  useEffect(() => {
    const lifetime = new AbortController();
    controller.current = lifetime;
    return () => lifetime.abort();
  }, []);
  const deleting = intent.kind === "delete";
  const title = deleting
    ? "Xóa bộ lọc đã lưu"
    : intent.kind === "rename"
      ? "Đổi tên bộ lọc"
      : intent.kind === "update"
        ? "Cập nhật bộ lọc đã lưu"
        : "Lưu bộ lọc mới";
  const trimmed = name.trim();
  const invalidName =
    !trimmed || [...trimmed].length > 100 || /[\0\uD800-\uDFFF]/u.test(trimmed);
  async function execute(
    operation: (signal: AbortSignal) => Promise<void>,
    mutation: boolean,
  ) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    const signal = controller.current.signal;
    const epoch = getCurrentSessionEpoch();
    const current = () => !signal.aborted && epoch === getCurrentSessionEpoch();
    try {
      await operation(signal);
    } catch (error) {
      if (!current()) return;
      const status =
        error instanceof ShipmentApiError ? error.status : undefined;
      const conflict = status === 409;
      const ambiguous = mutation && (status === undefined || status >= 500);
      setFailure({
        text: ambiguous
          ? "Chưa xác định kết quả. Hãy tải lại từ máy chủ và kiểm tra trước khi thực hiện lại."
          : savedFilterError(error),
        conflict,
        reconcile: ambiguous || conflict || !mutation,
      });
    } finally {
      if (current()) {
        inFlight.current = false;
        setBusy(false);
      }
    }
  }
  async function save(signal: AbortSignal) {
    const epoch = getCurrentSessionEpoch();
    if (deleting && record) {
      await savedFilterApi.remove(record);
      if (!signal.aborted && epoch === getCurrentSessionEpoch())
        onRemoved(record.id);
      return;
    }
    const next = record
      ? await savedFilterApi.replace(record, trimmed, configuration)
      : await savedFilterApi.create(trimmed, configuration);
    if (!signal.aborted && epoch === getCurrentSessionEpoch()) onSaved(next);
  }
  async function reconcile(signal: AbortSignal) {
    if (!record) return;
    const epoch = getCurrentSessionEpoch();
    const next = await savedFilterApi.get(record.id, signal);
    if (signal.aborted || epoch !== getCurrentSessionEpoch()) return;
    setRecord(next);
    setName(next.name);
    if (intent.kind === "rename") setConfiguration(next.configuration);
    setFailure(undefined);
  }
  return (
    <Overlay
      open
      label={title}
      className={styles.modal}
      onDismiss={() => {
        if (!busy) close();
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if ((deleting || !invalidName) && !failure?.reconcile)
            void execute(save, true);
        }}
      >
        <header className={styles.heading}>
          <strong>{title}</strong>
        </header>
        <div className={styles.editorBody}>
          {deleting ? (
            <p>Xóa bộ lọc “{record?.name}”?</p>
          ) : (
            <>
              <label className={styles.field}>
                Tên bộ lọc{" "}
                <TextInput
                  autoFocus
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                />
              </label>
              <p className={styles.hint}>{[...trimmed].length}/100 ký tự</p>
              {intent.kind !== "rename" && (
                <div className={styles.configPreview}>
                  {configuration.q && <span>Tìm kiếm · {configuration.q}</span>}
                  {configuration.quickFilter && (
                    <span>
                      {configuration.quickFilter === "linked"
                        ? "Đã liên kết"
                        : "Chưa liên kết"}
                    </span>
                  )}
                  {configuration.filters?.map((filter, index) => (
                    <span key={index}>{filterSummary(filter)}</span>
                  ))}
                </div>
              )}
            </>
          )}
          {failure && (
            <div className={styles.mutationError} role="alert">
              <p>{failure.text}</p>
              {failure.reconcile &&
                (record ? (
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => {
                      void execute(reconcile, false);
                    }}
                  >
                    Tải phiên bản hiện tại
                  </Button>
                ) : (
                  <Button variant="secondary" onClick={close}>
                    Đóng để kiểm tra danh sách
                  </Button>
                ))}
              {failure.conflict && (
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => onCreateInstead(name, configuration)}
                >
                  Lưu thành bộ lọc mới
                </Button>
              )}
            </div>
          )}
        </div>
        <footer className={styles.footer}>
          <Button variant="secondary" disabled={busy} onClick={close}>
            Hủy
          </Button>
          <Button
            className={styles.primaryAction}
            type="submit"
            disabled={
              busy || Boolean(failure?.reconcile) || (!deleting && invalidName)
            }
          >
            {busy ? "Đang xử lý…" : deleting ? "Xóa bộ lọc" : "Lưu bộ lọc"}
          </Button>
        </footer>
      </form>
    </Overlay>
  );
}
