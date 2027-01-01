"use client";
import { Trash2 } from "lucide-react";
import { useId, useEffect, useRef, useState } from "react";
import { Button, Overlay, TextInput } from "@nexora/ui";
import { getCurrentSessionEpoch } from "../../lib/api/workspace-auth.ts";
import { ShipmentApiError } from "./errors.ts";
import { filterSummary, isSet, type SavedConfiguration } from "./filters.ts";
import {
  savedFilterApi,
  savedFilterError,
  type SavedFilter,
} from "./saved-filter-api.ts";
import styles from "./retail-filters.module.css";

const FILTER_NAME_MAX_LENGTH = 100;

export type SavedPage = Awaited<ReturnType<typeof savedFilterApi.list>>;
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

export function SavedDialog({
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
  const nameHint = useId();
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // The scrollable preview can be the first native tab stop after showModal.
    if (deleting) cancel.current?.focus();
  }, [deleting]);
  const title = titles[intent.kind];
  const trimmed = name.trim();
  const nameLength = [...trimmed].length;
  const invalidName =
    !trimmed ||
    nameLength > FILTER_NAME_MAX_LENGTH ||
    /[\0\uD800-\uDFFF]/u.test(trimmed);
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
  const submitLabel = {
    delete: latest ? "Xác nhận xóa" : "Xóa bộ lọc",
    update: latest ? "Xác nhận cập nhật" : "Cập nhật bộ lọc",
    rename: latest ? "Xác nhận đổi tên" : "Đổi tên",
    copy: "Tạo bản sao",
    create: "Lưu bộ lọc",
  }[intent.kind];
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
            <>
              <p>
                Xóa bộ lọc “{record?.name}” · v{record?.revision}?
              </p>
              <p className={styles.deleteNotice}>
                Chỉ xóa bộ lọc đã lưu. Kiện hàng và khách hàng được giữ nguyên.
              </p>
            </>
          ) : (
            <>
              <label className={styles.field}>
                {intent.kind === "rename"
                  ? "Tên mới"
                  : intent.kind === "create"
                    ? "Tên bộ lọc (bắt buộc)"
                    : "Tên bộ lọc"}
                <TextInput
                  aria-describedby={nameHint}
                  placeholder={
                    intent.kind === "create" ? "Ví dụ Kiện chờ giao" : undefined
                  }
                  autoFocus
                  value={name}
                  disabled={busy}
                  onChange={(event) => setName(event.target.value)}
                  required
                />
              </label>
              <p id={nameHint} className={styles.hint}>
                {intent.kind === "create" &&
                  "Lưu từ khóa và điều kiện hiện tại thành bộ lọc mới. "}
                <span className={styles.nameCount}>
                  {nameLength}/{FILTER_NAME_MAX_LENGTH} ký tự
                </span>
              </p>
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
                      Tải bản mới nhất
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
        <footer className={`${styles.footer} ${styles.savedFooter}`}>
          <Button
            variant="secondary"
            ref={cancel}
            disabled={busy}
            onClick={close}
          >
            Hủy
          </Button>
          <Button variant="navy" type="submit" disabled={blocked}>
            {deleting && !busy && <Trash2 size={16} aria-hidden="true" />}
            {busy ? "Đang xử lý…" : submitLabel}
          </Button>
        </footer>
      </form>
    </Overlay>
  );
}
