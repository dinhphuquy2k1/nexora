"use client";

import { useEffect, useId, useState } from "react";
import { getCurrentSessionEpoch } from "../../lib/api/workspace-auth.ts";
import { Button, Checkbox, SelectButton, TextInput } from "@nexora/ui";
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Clock,
  List,
  LockKeyhole,
  Settings2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  remainingShareLabel,
  updateSet,
  matchingGroups,
  formatShareDateTime,
  visibilityFields,
  visibilityLabels,
  type computeShareDraft,
  type Expiry,
  type Scope,
  type ShareDraft,
  type ShareGroup,
  type ShareShipment,
} from "./share-draft.ts";
import {
  SharePreview,
  type PreviewPosition,
  type LoadSharePreview,
} from "./SharePreview.tsx";
import {
  ShareCheckbox,
  ShareConfirmation,
  SharePager,
  ShareScopeControl,
  ShareSearch,
  sharingPageSize,
} from "./ShareControls.tsx";
import {
  isShareAccessDenied,
  type SearchShareGroups,
} from "./read-customer-share-source.ts";
import styles from "./sharing.module.css";

type DraftView = ReturnType<typeof computeShareDraft>;

export interface ConfigureNavigation {
  readonly search: string;
  readonly page: number;
  readonly expanded: ReadonlySet<string>;
  readonly previews: ReadonlyMap<string, PreviewPosition>;
  readonly openPreviews: ReadonlySet<string>;
  readonly settingsOpen: boolean;
  readonly undo: ShareShipment | null;
}

export function createConfigureNavigation(): ConfigureNavigation {
  return {
    search: "",
    page: 1,
    expanded: new Set(),
    previews: new Map(),
    openPreviews: new Set(),
    settingsOpen: false,
    undo: null,
  };
}

type ScopeConfirmation = {
  scope: Scope;
  customerIds: readonly string[];
  mixed: boolean;
  global: boolean;
  reincluded: number;
};

export function ShareConfigure({
  view,
  draft,
  edit,
  navigation,
  navigate,
  now,
  loadPreview,
  sourceRevision,
  searchGroups,
  onReadDenied,
  resolveUnassigned,
}: {
  view: DraftView;
  draft: ShareDraft;
  edit: (draft: ShareDraft) => void;
  navigation: ConfigureNavigation;
  navigate: (state: ConfigureNavigation) => void;
  now: number;
  loadPreview?: LoadSharePreview;
  sourceRevision: number;
  searchGroups?: SearchShareGroups;
  onReadDenied: () => void;
  resolveUnassigned: () => void;
}) {
  const domId = useId();
  const [searchEpoch] = useState(getCurrentSessionEpoch);
  const [pending, setPending] = useState<ScopeConfirmation | null>(null);
  const undo = navigation.undo;
  const customerMode = view.entryMode === "customers";
  const query = navigation.search.trim();
  const local = new Set(matchingGroups(view.groups, query).map(({ id }) => id));
  const unresolvedIds = view.groups
    .filter(({ id }) => !local.has(id))
    .map(({ id }) => id)
    .join(",");
  const searchKey = JSON.stringify([query, unresolvedIds, sourceRevision]);
  const [remote, setRemote] = useState<{
    key: string;
    result: ReadonlySet<string> | null;
  }>();
  const [searchAttempt, setSearchAttempt] = useState(0);
  useEffect(() => {
    if (!searchGroups || !query || !unresolvedIds) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const result = await searchGroups(
          unresolvedIds.split(","),
          query,
          controller.signal,
        );
        if (
          !controller.signal.aborted &&
          getCurrentSessionEpoch() === searchEpoch
        )
          setRemote({ key: searchKey, result });
      } catch (error) {
        if (
          controller.signal.aborted ||
          getCurrentSessionEpoch() !== searchEpoch
        )
          return;
        if (isShareAccessDenied(error)) onReadDenied();
        else setRemote({ key: searchKey, result: null });
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    searchGroups,
    query,
    unresolvedIds,
    searchKey,
    searchAttempt,
    searchEpoch,
    onReadDenied,
  ]);
  const needsRemote = Boolean(searchGroups && query && unresolvedIds);
  const remoteMatches = remote?.key === searchKey ? remote.result : undefined;
  const searchPending = needsRemote && remoteMatches === undefined;
  const searchFailed = needsRemote && remoteMatches === null;
  const filtered = view.groups.filter(
    ({ id }) => local.has(id) || remoteMatches?.has(id),
  );
  const filteredIncluded = filtered.filter((group) => group.included).length;
  const page = Math.min(
    navigation.page,
    Math.max(1, Math.ceil(filtered.length / sharingPageSize)),
  );
  const start = (page - 1) * sharingPageSize;
  const pageGroups = filtered.slice(start, start + sharingPageSize);

  function applyScope(request: ScopeConfirmation) {
    const scopes = new Map(draft.scopes);
    for (const id of request.customerIds) scopes.set(id, request.scope);
    edit({ ...draft, scopes });
    setPending(null);
  }

  function requestScope(
    groups: readonly ShareGroup[],
    scope: Scope,
    global = false,
  ) {
    const mixed = global && view.globalScope === "mixed";
    if (
      scope === "all_customer" &&
      (!view.dynamicPreview ||
        groups.some((group) => group.eligibleCount === null))
    )
      return;
    if (groups.length === 0 || groups.every((group) => group.scope === scope)) {
      setPending(null);
      return;
    }
    const request = {
      scope,
      mixed,
      global,
      customerIds: groups.map(({ id }) => id),
      reincluded:
        scope === "all_customer"
          ? groups
              .filter((group) => group.scope === "selected")
              .reduce((sum, group) => sum + group.removed.length, 0)
          : 0,
    };
    if (mixed || request.reincluded) setPending(request);
    else applyScope(request);
  }

  function include(groups: readonly ShareGroup[], selected: boolean) {
    const excluded = new Set(draft.excluded);
    for (const { id } of groups) {
      if (selected) excluded.delete(id);
      else excluded.add(id);
    }
    edit({ ...draft, excluded });
    setPending(null);
  }

  function restore(rows: readonly ShareShipment[]) {
    const removed = new Set(draft.removed);
    for (const row of rows) removed.delete(row.id);
    edit({ ...draft, removed });
    if (undo && !removed.has(undo.id)) navigate({ ...navigation, undo: null });
    setPending(null);
  }

  function remove(row: ShareShipment) {
    edit({ ...draft, removed: updateSet(draft.removed, row.id, true) });
    navigate({ ...navigation, undo: row });
    setPending(null);
  }

  const scopePrompt = pending && (
    <ShareConfirmation
      onConfirm={() => applyScope(pending)}
      onCancel={() => setPending(null)}
    >
      {pending.mixed && "Áp dụng phạm vi chung sẽ ghi đè cấu hình riêng. "}
      {pending.reincluded > 0 &&
        `${pending.reincluded} kiện đã bỏ sẽ được đưa lại vào phạm vi chia sẻ.`}
    </ShareConfirmation>
  );

  return (
    <>
      <div className={styles.strip} aria-live="polite" data-sharing-summary>
        <span>
          Ban đầu{" "}
          <strong>
            {view.initialCount} {customerMode ? "khách hàng" : "kiện"}
          </strong>
        </span>
        <span>
          Sẽ chia sẻ{" "}
          <strong>
            {view.count === null
              ? "Chưa xác định số kiện"
              : `${view.count} kiện`}
          </strong>
        </span>
        <strong>
          {view.includedCount}/{view.groups.length} khách hàng
        </strong>
        {view.unlinked.length > 0 && (
          <span className={styles.attention}>
            {view.unlinked.length} chưa liên kết
          </span>
        )}
      </div>
      {!customerMode && (
        <div className={styles.scopePanel}>
          <div>
            <strong>Phạm vi chung</strong>{" "}
            {view.globalScope === "mixed" && (
              <span className={styles.tag}>
                Tùy từng khách (
                {
                  view.included.filter((group) => group.scope === "selected")
                    .length
                }{" "}
                cố định ·{" "}
                {
                  view.included.filter(
                    (group) => group.scope === "all_customer",
                  ).length
                }{" "}
                toàn bộ)
              </span>
            )}
            <small>
              Áp dụng cho {view.includedCount} khách hàng đang chọn.
            </small>
          </div>
          <ShareScopeControl
            label="Phạm vi chung"
            allUnavailable={
              !view.dynamicPreview ||
              view.included.some((group) => group.eligibleCount === null)
            }
            global
            value={view.globalScope}
            disabled={!view.includedCount}
            onScope={(scope) => requestScope(view.included, scope, true)}
          />
        </div>
      )}
      {pending &&
        (pending.global || !navigation.expanded.has(pending.customerIds[0])) &&
        scopePrompt}
      {!view.dynamicPreview && view.groups.length > 0 && (
        <p className={styles.strip}>Phạm vi toàn bộ kiện chưa khả dụng.</p>
      )}
      {view.included.some((group) => group.scope === "all_customer") && (
        <div className={styles.notice}>
          <AlertTriangle aria-hidden="true" />
          <span>
            {!customerMode && view.count !== null && (
              <>
                <strong>{view.count} kiện</strong> sẽ được chia sẻ.{" "}
                <strong className={styles.attention}>
                  {view.outside} kiện ngoài lựa chọn ban đầu.
                </strong>{" "}
              </>
            )}
            {view.reincluded > 0 &&
              `${view.reincluded} kiện đã bỏ được đưa lại vào phạm vi. `}
            Kiện mới của khách chọn “Toàn bộ” sẽ tự hiển thị khi liên kết còn
            hiệu lực.
          </span>
        </div>
      )}
      {view.emptyFixed && (
        <p className={styles.notice} role="alert">
          Có khách hàng chưa còn kiện nào trong phạm vi cố định. Hãy khôi phục
          kiện hoặc bỏ chọn khách hàng đó.
        </p>
      )}
      {undo && (
        <div className={styles.strip} role="status">
          Đã bỏ kiện {undo.trackingCode}.
          <Button presentation="inline" onClick={() => restore([undo])}>
            Hoàn tác
          </Button>
        </div>
      )}
      <section
        aria-label="Danh sách khách hàng"
        data-sharing-groups={view.entryMode}
      >
        <div className={`${styles.sectionBar} ${styles.groupSearchBar}`}>
          <div className={styles.inline}>
            <strong className={styles.columnLabel}>
              Danh sách khách hàng ({view.groups.length})
            </strong>
            <small>
              Đã chọn {view.includedCount}/{view.groups.length} khách hàng
            </small>
            {view.includedCount > filteredIncluded && navigation.search && (
              <small>
                {view.includedCount - filteredIncluded} khách đã chọn nằm ngoài
                kết quả
              </small>
            )}
            {navigation.expanded.size > 0 && (
              <Button
                presentation="inline"
                onClick={() => navigate({ ...navigation, expanded: new Set() })}
              >
                Thu gọn tất cả ({navigation.expanded.size})
              </Button>
            )}
          </div>
          <ShareSearch
            label="Tìm khách hàng, mã vận đơn, sản phẩm"
            value={navigation.search}
            onChange={(search) => navigate({ ...navigation, search, page: 1 })}
          />
        </div>
        {searchPending && (
          <p className={styles.message} role="status">
            Đang tìm trong kiện hàng…
          </p>
        )}
        {searchFailed && (
          <p className={styles.notice} role="status">
            Chưa tìm được trong toàn bộ kiện hàng.
            <Button
              presentation="inline"
              onClick={() => {
                setRemote(undefined);
                setSearchAttempt(searchAttempt + 1);
              }}
            >
              Thử lại
            </Button>
          </p>
        )}
        <div className={styles.groups}>
          <div className={`${styles.groupRow} ${styles.tableHeader}`}>
            <ShareCheckbox
              label="Chọn khách hàng trong kết quả tìm kiếm"
              checked={
                filtered.length > 0 && filteredIncluded === filtered.length
              }
              mixed={filteredIncluded > 0 && filteredIncluded < filtered.length}
              disabled={!filtered.length || searchPending || searchFailed}
              onChange={(selected) => include(filtered, selected)}
            />
            <span>Khách hàng</span>
            {!customerMode && <span>Phạm vi</span>}
            <span className={styles.groupCount}>Sẽ chia sẻ</span>
            <span
              title={
                view.inventoryKnown ? undefined : "Chưa có dữ liệu liên kết"
              }
            >
              Liên kết
            </span>
            <span aria-hidden="true" />
          </div>
          {pageGroups.length === 0 && !searchPending && !searchFailed && (
            <p className={styles.message}>
              {navigation.search
                ? "Không tìm thấy khách hàng."
                : "Chưa có kiện đã liên kết khách hàng."}
            </p>
          )}
          {pageGroups.map((group) => {
            const expanded = navigation.expanded.has(group.id);
            const previewOpen = navigation.openPreviews.has(group.id);
            const remaining = group.reuse.candidate
              ? remainingShareLabel(group.reuse.candidate.expiresAt, now)
              : null;
            const label = `${group.name} (${group.code})`;
            const expand = () =>
              navigate({
                ...navigation,
                expanded: updateSet(navigation.expanded, group.id, !expanded),
              });
            return (
              <div
                className={styles.group}
                key={group.id}
                data-share-customer={group.code}
                data-share-customer-id={group.id}
              >
                <div className={styles.groupRow} data-expanded={expanded}>
                  <ShareCheckbox
                    label={`Chọn ${label}`}
                    checked={group.included}
                    onChange={(selected) => include([group], selected)}
                  />
                  <div className={styles.identity}>
                    <strong title={group.name}>{group.name}</strong>
                    <code>{group.code}</code>
                  </div>
                  {!customerMode && (
                    <ShareScopeControl
                      value={group.scope}
                      allUnavailable={
                        !view.dynamicPreview || group.eligibleCount === null
                      }
                      label={`Phạm vi ${group.code}`}
                      disabled={!group.included}
                      onScope={(scope) => requestScope([group], scope, false)}
                    />
                  )}
                  <div className={styles.groupCount}>
                    <strong>
                      {group.count === null
                        ? "Chưa xác định"
                        : `${group.count} kiện`}
                    </strong>
                    {!customerMode && (
                      <small>
                        {group.scope === "selected" ? "Đã chọn" : "Cố định"}{" "}
                        {group.fixed.length}
                        {group.eligibleCount === null
                          ? ""
                          : `/${group.eligibleCount}`}
                      </small>
                    )}
                  </div>
                  <span
                    className={`${styles.linkSummary} ${remaining !== null ? styles.attention : ""}`}
                  >
                    {view.inventoryKnown &&
                      (remaining !== null ? (
                        <Clock aria-hidden="true" />
                      ) : (
                        <Sparkles aria-hidden="true" />
                      ))}
                    {!view.inventoryKnown
                      ? "—"
                      : group.reuse.willReuse
                        ? `Dùng lại · ${remaining}`
                        : remaining !== null
                          ? `Tạo mới · Cũ ${remaining?.toLocaleLowerCase("vi")}`
                          : draft.expiry === "custom"
                            ? "Tạo mới · Hạn tùy chỉnh"
                            : `Tạo mới · ${draft.expiry} ngày`}
                  </span>
                  <Button
                    variant="ghost"
                    icon
                    aria-expanded={expanded}
                    aria-controls={`${domId}-${group.id}`}
                    aria-label={`${expanded ? "Thu gọn" : "Mở chi tiết"} ${group.code}`}
                    onClick={expand}
                  >
                    {expanded ? (
                      <ChevronDown aria-hidden="true" />
                    ) : (
                      <ChevronRight aria-hidden="true" />
                    )}
                  </Button>
                </div>
                {expanded && (
                  <div
                    className={styles.groupDetail}
                    id={`${domId}-${group.id}`}
                  >
                    <div className={styles.sectionBar}>
                      <div className={styles.inline}>
                        <strong>{group.name}</strong>
                        <code>{group.code}</code>
                        {group.phone && <span>{group.phone}</span>}
                      </div>
                      <Button presentation="inline" onClick={expand}>
                        Thu gọn
                      </Button>
                    </div>
                    {!customerMode && (
                      <div className={styles.strip}>
                        <span>
                          Ban đầu <strong>{group.initial.length}</strong>
                        </span>
                        <span>
                          Lựa chọn riêng{" "}
                          <strong>{group.fixed.length} kiện</strong>
                        </span>
                        {group.outside > 0 && (
                          <strong className={styles.attention}>
                            +{group.outside} ngoài lựa chọn ban đầu
                          </strong>
                        )}
                        {group.removed.length > 0 && (
                          <Button
                            presentation="inline"
                            onClick={() => restore(group.removed)}
                          >
                            Khôi phục {group.removed.length} kiện đã bỏ
                          </Button>
                        )}
                      </div>
                    )}
                    {pending?.customerIds.length === 1 &&
                      pending.customerIds[0] === group.id &&
                      !pending.global &&
                      scopePrompt}
                    {group.reuse.candidate && (
                      <div
                        className={
                          group.reuse.short || group.reuse.soon
                            ? styles.notice
                            : styles.strip
                        }
                      >
                        <div>
                          <strong>
                            {group.reuse.willReuse
                              ? "Đang chọn dùng lại liên kết cũ"
                              : draft.preferences.get(group.id) === "CREATE_NEW"
                                ? "Tạo liên kết mới"
                                : "Gợi ý tạo mới"}
                            {group.reuse.short &&
                              " · Liên kết cũ ngắn hơn thời hạn yêu cầu"}
                            {!group.reuse.short &&
                              group.reuse.soon &&
                              " · Liên kết cũ sắp hết hạn"}
                          </strong>
                          <small>
                            Liên kết cũ {remaining?.toLocaleLowerCase("vi")}{" "}
                            (hết hạn{" "}
                            {formatShareDateTime(
                              group.reuse.candidate.expiresAt,
                            )}
                            ).{" "}
                            {group.reuse.willReuse
                              ? "Thời hạn giữ nguyên."
                              : "Tạo mới không tự thu hồi liên kết cũ."}
                          </small>
                        </div>
                        <Button
                          variant="secondary"
                          disabled={!group.included}
                          onClick={() => {
                            const preferences = new Map(draft.preferences);
                            preferences.set(
                              group.id,
                              group.reuse.willReuse
                                ? "CREATE_NEW"
                                : "REUSE_EXISTING",
                            );
                            edit({ ...draft, preferences });
                          }}
                        >
                          {group.reuse.willReuse
                            ? "Tạo liên kết mới"
                            : group.reuse.short
                              ? "Vẫn dùng liên kết cũ"
                              : "Dùng lại liên kết hiện có"}
                        </Button>
                      </div>
                    )}
                    {group.reuse.otherActive > 0 && (
                      <div className={styles.notice}>
                        <span>
                          Khách hàng còn {group.reuse.otherActive} liên kết khác
                          đang hoạt động.
                        </span>
                        <Button
                          variant="secondary"
                          disabled
                          title="Quản lý liên kết chưa khả dụng"
                        >
                          Quản lý liên kết
                        </Button>
                      </div>
                    )}
                    <div className={styles.sectionBar}>
                      <Button
                        variant="secondary"
                        aria-expanded={previewOpen}
                        onClick={() =>
                          navigate({
                            ...navigation,
                            openPreviews: updateSet(
                              navigation.openPreviews,
                              group.id,
                              !previewOpen,
                            ),
                          })
                        }
                      >
                        <List aria-hidden="true" />
                        {previewOpen
                          ? "Ẩn danh sách kiện hàng"
                          : group.count === null
                            ? "Xem danh sách kiện hàng"
                            : `Xem danh sách ${group.count} kiện hàng`}
                      </Button>
                      {group.outside > 0 && (
                        <small className={styles.attention}>
                          +{group.outside} kiện ngoài lựa chọn ban đầu
                        </small>
                      )}
                    </div>
                    {previewOpen && (
                      <SharePreview
                        group={group}
                        position={
                          navigation.previews.get(group.id) ?? {
                            query: "",
                            page: 1,
                          }
                        }
                        setPosition={(position) =>
                          navigate({
                            ...navigation,
                            previews: new Map(navigation.previews).set(
                              group.id,
                              position,
                            ),
                          })
                        }
                        load={loadPreview}
                        sourceRevision={sourceRevision}
                        onReadDenied={onReadDenied}
                        customerMode={customerMode}
                        remove={remove}
                      />
                    )}
                  </div>
                )}
              </div>
            );
          })}
          <SharePager
            page={page}
            total={filtered.length}
            onPage={(next) => navigate({ ...navigation, page: next })}
            label="Trang khách hàng"
          />
        </div>
      </section>
      {view.unlinked.length > 0 && (
        <div className={styles.notice}>
          <AlertTriangle aria-hidden="true" />
          <span>
            <strong>
              {view.unlinked.length} kiện chưa liên kết khách hàng.
            </strong>{" "}
            Bạn có thể gắn ngay hoặc bỏ qua để chia sẻ các kiện hợp lệ.
          </span>
          <Button variant="secondary" onClick={resolveUnassigned}>
            Xử lý ngay <ArrowRight aria-hidden="true" />
          </Button>
        </div>
      )}
      <ShareSettings
        draft={draft}
        edit={edit}
        expiresAt={view.expiresAt}
        domId={domId}
        open={navigation.settingsOpen}
        onOpen={() =>
          navigate({ ...navigation, settingsOpen: !navigation.settingsOpen })
        }
      />
    </>
  );
}

function ShareSettings({
  draft,
  edit,
  expiresAt,
  domId,
  open,
  onOpen,
}: {
  draft: ShareDraft;
  edit: (value: ShareDraft) => void;
  expiresAt: number | null;
  domId: string;
  open: boolean;
  onOpen: () => void;
}) {
  const count = visibilityFields.filter(
    (field) => draft.visibility[field],
  ).length;
  const duration =
    draft.expiry === "custom"
      ? expiresAt
        ? `Hiệu lực đến ${formatShareDateTime(expiresAt)}`
        : "Chưa chọn ngày hết hạn hợp lệ"
      : `Hiệu lực ${draft.expiry} ngày${expiresAt === null ? "" : ` (${formatShareDateTime(expiresAt)})`}`;
  const presets: readonly Expiry[] = [7, 30, 90, "custom"];
  return (
    <section className={styles.settings} aria-label="Cấu hình chia sẻ">
      <div className={styles.sectionBar}>
        <div className={styles.inline}>
          <Settings2 aria-hidden="true" />
          <strong>
            {count === 5 ? "Thông tin cơ bản đầy đủ" : "Thông tin tùy chỉnh"} (
            {count}/5 nhóm)
          </strong>
          <span>{duration}</span>
        </div>
        <Button
          presentation="inline"
          tone="accent-strong"
          aria-expanded={open}
          aria-controls={`${domId}-settings`}
          onClick={onOpen}
        >
          {open ? "Thu gọn cấu hình" : "Tùy chỉnh"}
        </Button>
      </div>
      {open && (
        <div id={`${domId}-settings`} className={styles.settingsBody}>
          <fieldset>
            <legend>Thông tin hiển thị với khách hàng</legend>
            <div className={styles.options}>
              <Checkbox appearance="accent" checked disabled readOnly>
                Mã vận đơn <LockKeyhole aria-hidden="true" />
              </Checkbox>
              <Checkbox appearance="accent" checked disabled readOnly>
                Trạng thái <LockKeyhole aria-hidden="true" />
              </Checkbox>
              {visibilityFields.map((field) => (
                <Checkbox
                  key={field}
                  appearance="accent"
                  checked={draft.visibility[field]}
                  onChange={(event) =>
                    edit({
                      ...draft,
                      visibility: {
                        ...draft.visibility,
                        [field]: event.target.checked,
                      },
                    })
                  }
                >
                  {visibilityLabels[field]}
                </Checkbox>
              ))}
            </div>
          </fieldset>
          <div className={styles.settingExpiry}>
            <div className={styles.sectionBar}>
              <strong>Thời hạn hiệu lực cho liên kết mới</strong>
              {expiresAt !== null && (
                <span>Hết hạn (VN) {formatShareDateTime(expiresAt)}</span>
              )}
            </div>
            <SelectButton
              mode="single"
              layout="segmented"
              appearance="outlined"
              fluid
              ariaLabel="Thời hạn hiệu lực"
              options={presets.map((preset) => ({
                value: String(preset),
                label: preset === "custom" ? "Tùy chỉnh" : `${preset} ngày`,
              }))}
              value={String(draft.expiry)}
              onValueChange={(value) => {
                const expiry = presets.find(
                  (preset) => String(preset) === value,
                );
                if (expiry) edit({ ...draft, expiry });
              }}
            />
            {draft.expiry === "custom" && (
              <div className={styles.inline}>
                <TextInput
                  type="date"
                  aria-label="Ngày hết hạn tại Việt Nam"
                  aria-invalid={expiresAt === null}
                  value={draft.customDate}
                  onChange={(event) =>
                    edit({ ...draft, customDate: event.target.value })
                  }
                />
                {expiresAt === null && (
                  <small role="status">Chọn ngày hết hạn còn hiệu lực.</small>
                )}
              </div>
            )}
            <small>
              Ngày tùy chỉnh hết hạn lúc 23:59 giờ Việt Nam. Liên kết dùng lại
              giữ nguyên thời hạn.
            </small>
          </div>
          <Checkbox
            appearance="accent"
            checked={draft.preferReuse}
            onChange={(event) =>
              edit({ ...draft, preferReuse: event.target.checked })
            }
          >
            Ưu tiên dùng lại liên kết phù hợp và đáp ứng thời hạn yêu cầu.
          </Checkbox>
          <small className={styles.inline}>
            <ShieldCheck aria-hidden="true" />
            Luôn loại bỏ giá vốn, tỷ giá, tài khoản nhà cung cấp, ghi chú nội bộ
            và dữ liệu khách hàng khác.
          </small>
        </div>
      )}
    </section>
  );
}
