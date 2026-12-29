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
import { filterSummary, isSet, type SavedConfiguration } from "./filters.ts";
import {
  savedFilterApi,
  savedFilterError,
  type SavedFilter,
} from "./saved-filter-api.ts";
import { useFilterDialogFocus } from "./RetailAppliedFilters.tsx";
import styles from "./retail-filters.module.css";

export type SavedIntent =
  | { kind: "create"; configuration: SavedConfiguration; name?: string }
  | {
      kind: "copy";
      sourceId: string;
      sourceName: string;
      configuration: SavedConfiguration;
      name: string;
    }
  | {
      kind: "rename" | "update" | "delete";
      record: SavedFilter;
      configuration: SavedConfiguration;
    };
function dialogKey(intent: SavedIntent) {
  if ("record" in intent) return `${intent.kind}:${intent.record.id}`;
  return intent.kind === "copy" ? `copy:${intent.sourceId}` : "create";
}
type SavedPage = Awaited<ReturnType<typeof savedFilterApi.list>>;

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
              <p className={styles.hint}>Tìm trong các bộ lọc đã tải.</p>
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
                      ? "Không tải được bộ lọc đã lưu"
                      : "Không tải thêm được bộ lọc"}
                  </strong>
                  <p>{error}</p>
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
                  {current?.records.length && q.trim()
                    ? "Không tìm thấy tên phù hợp trong các bộ lọc đã tải."
                    : "Chưa có bộ lọc đã lưu."}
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

function ConfigurationPreview({
  configuration,
}: {
  configuration: SavedConfiguration;
}) {
  return (
    <div className={styles.configPreview}>
      {configuration.q && <span>Tìm kiếm · {configuration.q}</span>}
      {configuration.quickFilter && (
        <span>
          {configuration.quickFilter === "linked"
            ? "Đã liên kết"
            : "Chưa liên kết"}
        </span>
      )}
      {configuration.filters?.map((filter, index) =>
        "value" in filter &&
        Array.isArray(filter.value) &&
        isSet(filter.operator) ? (
          <details key={index}>
            <summary>{filterSummary(filter)}</summary>
            <ol>
              {filter.value.map((item, at) => (
                <li key={at}>{item}</li>
              ))}
            </ol>
          </details>
        ) : (
          <span key={index}>{filterSummary(filter)}</span>
        ),
      )}
      {!configuration.q &&
        !configuration.quickFilter &&
        !configuration.filters?.length && <span>Không có điều kiện lọc</span>}
    </div>
  );
}

function RecordPreview({ record }: { record: SavedFilter }) {
  return (
    <>
      <strong>
        Phiên bản {record.revision} trên máy chủ · {record.name}
      </strong>
      <ConfigurationPreview configuration={record.configuration} />
    </>
  );
}

const titles = {
  create: "Lưu bộ lọc mới",
  copy: "Tạo bản sao bộ lọc",
  rename: "Đổi tên bộ lọc",
  update: "Cập nhật bộ lọc đã lưu",
  delete: "Xóa bộ lọc đã lưu",
};

function SavedDialog({
  intent,
  close,
  onSaved,
  onRemoved,
  onCreateInstead,
  onRefreshList,
}: {
  intent: SavedIntent;
  close: () => void;
  onSaved: (record: SavedFilter) => void;
  onRemoved: (id: string) => void;
  onCreateInstead: (name: string, configuration: SavedConfiguration) => void;
  onRefreshList: () => void;
}) {
  const original = "record" in intent ? intent.record : null;
  const [latest, setLatest] = useState<SavedFilter>();
  const record = latest ?? original;
  const [name, setName] = useState(
    "record" in intent ? intent.record.name : (intent.name ?? ""),
  );
  const configuration =
    intent.kind === "rename" && latest
      ? latest.configuration
      : intent.configuration;
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{
    text: string;
    reconcile: boolean;
    conflict: boolean;
    missing: boolean;
  }>();
  const [readFailure, setReadFailure] = useState<{
    text: string;
    missing: boolean;
  }>();
  const [inspection, setInspection] = useState<SavedPage>();
  const [detail, setDetail] = useState<SavedFilter>();
  const inFlight = useRef(false);
  const controller = useRef(new AbortController());
  useEffect(() => {
    const lifetime = new AbortController();
    controller.current = lifetime;
    return () => lifetime.abort();
  }, []);
  const deleting = intent.kind === "delete";
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // The scrollable preview can be the first native tab stop after showModal.
    if (deleting) cancel.current?.focus();
  }, [deleting]);
  const title = titles[intent.kind];
  const trimmed = name.trim();
  const invalidName =
    !trimmed || [...trimmed].length > 100 || /[\0\uD800-\uDFFF]/u.test(trimmed);
  const blocked =
    busy || Boolean(failure?.reconcile) || (!deleting && invalidName);

  async function execute(
    operation: (signal: AbortSignal, current: () => boolean) => Promise<void>,
    mutation: boolean,
  ) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setReadFailure(undefined);
    const signal = controller.current.signal;
    const epoch = getCurrentSessionEpoch();
    const current = () => !signal.aborted && epoch === getCurrentSessionEpoch();
    try {
      await operation(signal, current);
    } catch (error) {
      if (!current()) return;
      const status =
        error instanceof ShipmentApiError ? error.status : undefined;
      if (!mutation) {
        setReadFailure({
          text: savedFilterError(error),
          missing: status === 404,
        });
        return;
      }
      const conflict = status === 409;
      const ambiguous = status === undefined || status === 408 || status >= 500;
      const missing = record !== null && status === 404;
      setInspection(undefined);
      setDetail(undefined);
      setFailure({
        text: ambiguous
          ? "Chưa xác định kết quả. Hãy kiểm tra dữ liệu trên máy chủ trước khi quyết định."
          : savedFilterError(error),
        conflict,
        missing,
        reconcile: ambiguous || conflict || missing,
      });
    } finally {
      if (current()) {
        inFlight.current = false;
        setBusy(false);
      }
    }
  }
  async function save(_signal: AbortSignal, current: () => boolean) {
    if (deleting && record) {
      await savedFilterApi.remove(record);
      if (current()) onRemoved(record.id);
      return;
    }
    const next = record
      ? await savedFilterApi.replace(record, trimmed, configuration)
      : await savedFilterApi.create(trimmed, configuration);
    if (current()) onSaved(next);
  }
  function readRecord(id: string) {
    setDetail(undefined);
    void execute(async (signal, current) => {
      const next = await savedFilterApi.get(id, signal);
      if (!current()) return;
      if (!record) {
        setDetail(next);
        return;
      }
      if (intent.kind === "update" && trimmed === record.name)
        setName(next.name);
      setLatest(next);
      setFailure(undefined);
    }, false);
  }
  function inspect(page: number) {
    setInspection(undefined);
    setDetail(undefined);
    void execute(async (signal, current) => {
      const next = await savedFilterApi.list(page, signal);
      if (current()) setInspection(next);
    }, false);
  }
  const canCopy =
    intent.kind === "update" &&
    (failure?.conflict || (latest && !failure?.reconcile));
  let submitLabel = {
    delete: "Xóa bộ lọc",
    update: "Cập nhật bộ lọc",
    rename: "Đổi tên",
    copy: "Tạo bản sao",
    create: "Lưu bộ lọc",
  }[intent.kind];
  if (latest)
    submitLabel = deleting
      ? "Xác nhận xóa phiên bản này"
      : "Xác nhận cập nhật phiên bản này";
  return (
    <Overlay
      open
      label={title}
      className={styles.modal}
      onDismiss={() => {
        if (!inFlight.current) close();
      }}
    >
      <form
        aria-busy={busy}
        onSubmit={(event) => {
          event.preventDefault();
          if (!blocked) void execute(save, true);
        }}
      >
        <header className={styles.heading}>
          <strong>{title}</strong>
        </header>
        <div className={styles.editorBody}>
          {intent.kind === "copy" && <p>Bản sao của “{intent.sourceName}”</p>}
          {record && !deleting && (
            <p>
              Bộ lọc “{record.name}” · v{record.revision}
            </p>
          )}
          {deleting ? (
            <p>Xóa bộ lọc “{record?.name}”?</p>
          ) : (
            <>
              <label className={styles.field}>
                Tên bộ lọc
                <TextInput
                  autoFocus
                  value={name}
                  disabled={busy}
                  onChange={(event) => setName(event.target.value)}
                  required
                />
              </label>
              <p className={styles.hint}>{[...trimmed].length}/100 ký tự</p>
            </>
          )}
          {(!latest || intent.kind === "update") && (
            <ConfigurationPreview configuration={configuration} />
          )}
          {latest && !failure?.reconcile && (
            <>
              <RecordPreview record={latest} />
              {intent.kind === "update" && (
                <p>
                  Xác nhận sẽ thay thế phiên bản trên máy chủ bằng tên và điều
                  kiện ở trên.
                </p>
              )}
            </>
          )}
          {failure && (
            <div className={styles.mutationError} role="alert">
              <p>{failure.text}</p>
              {readFailure && <p>{readFailure.text}</p>}
              {failure.reconcile &&
                (record ? (
                  <>
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => readRecord(record.id)}
                    >
                      Tải phiên bản hiện tại
                    </Button>
                    {(failure.missing || readFailure?.missing) && (
                      <Button
                        variant="secondary"
                        disabled={busy}
                        onClick={onRefreshList}
                      >
                        Làm mới danh sách
                      </Button>
                    )}
                  </>
                ) : (
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => inspect(1)}
                  >
                    Kiểm tra danh sách
                  </Button>
                ))}
            </div>
          )}
          {inspection && (
            <>
              <strong>Trang {inspection.pagination.page}</strong>
              {inspection.preferences.map((item) => (
                <Button
                  key={item.id}
                  presentation="inline"
                  disabled={busy}
                  aria-label={`Xem chi tiết ${item.name}`}
                  onClick={() => readRecord(item.id)}
                >
                  {item.name} · v{item.revision}
                </Button>
              ))}
              {!inspection.preferences.length && <p>Chưa có bộ lọc đã lưu.</p>}
              {inspection.pagination.page > 1 && (
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => inspect(inspection.pagination.page - 1)}
                >
                  Trang trước
                </Button>
              )}
              {inspection.pagination.page <
                inspection.pagination.totalPages && (
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => inspect(inspection.pagination.page + 1)}
                >
                  Trang tiếp
                </Button>
              )}
              {detail && <RecordPreview record={detail} />}
              <p>
                Không thể xác định bản ghi vừa lưu từ danh sách. Tạo thêm có thể
                gây trùng bộ lọc.
              </p>
              <Button
                variant="secondary"
                disabled={busy || invalidName || !!readFailure}
                onClick={() => void execute(save, true)}
              >
                Vẫn tạo thêm một bản
              </Button>
            </>
          )}
          {canCopy && (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => onCreateInstead(name, configuration)}
            >
              Lưu thành bộ lọc mới
            </Button>
          )}
        </div>
        <footer className={styles.footer}>
          <Button
            variant="secondary"
            ref={cancel}
            disabled={busy}
            onClick={close}
          >
            Hủy
          </Button>
          <Button variant="navy" type="submit" disabled={blocked}>
            {busy ? "Đang xử lý…" : submitLabel}
          </Button>
        </footer>
      </form>
    </Overlay>
  );
}
