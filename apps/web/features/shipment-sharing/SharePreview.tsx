"use client";

import { useLayoutEffect, useState } from "react";
import { getCurrentSessionEpoch } from "../../lib/api/workspace-auth.ts";
import { Button } from "@nexora/ui";
import { Package, X } from "lucide-react";
import { RetailShipmentStatusBadge } from "../retail-packages/RetailShipmentStatusBadge.tsx";
import { SharePager, ShareSearch, sharingPageSize } from "./ShareControls.tsx";
import {
  matchesShareShipment,
  isSharePreviewPage,
  type ShareGroup,
  type ShareShipment,
} from "./share-draft.ts";
import { isShareAccessDenied } from "./read-customer-share-source.ts";
import styles from "./sharing.module.css";

export interface PreviewPage {
  readonly rows: readonly ShareShipment[];
  readonly total: number;
}

export type LoadSharePreview = (
  request: {
    customerId: string;
    query: string;
    page: number;
    pageSize: number;
  },
  signal: AbortSignal,
) => Promise<PreviewPage>;

export interface PreviewPosition {
  readonly query: string;
  readonly page: number;
}

export function SharePreviewEmpty({ dynamic }: { dynamic: boolean }) {
  return (
    <p className={styles.previewEmpty}>
      {dynamic
        ? "Khách hàng chưa có kiện hàng. Kiện mới phát sinh sẽ tự hiển thị khi liên kết còn hiệu lực."
        : "Không còn kiện nào trong phạm vi cố định."}
    </p>
  );
}

const emptyPage = { rows: [], total: 0 } satisfies PreviewPage;

export function SharePreview({
  group,
  position,
  setPosition,
  load,
  sourceRevision,
  onReadDenied,
  onCountObserved,
  customerMode,
  remove,
}: {
  group: ShareGroup;
  position: PreviewPosition;
  setPosition: (value: PreviewPosition) => void;
  load?: LoadSharePreview;
  sourceRevision: number;
  onReadDenied: () => void;
  onCountObserved: (
    customerId: string,
    page: PreviewPage,
    revision: number,
  ) => void;
  customerMode: boolean;
  remove: (row: ShareShipment) => void;
}) {
  const { query, page } = position;
  const dynamic = group.scope === "all_customer";
  const scopeTotal = dynamic ? group.count : group.fixed.length;
  const knownEmpty = scopeTotal === 0;
  const searching = query.trim().length > 0;
  const key = JSON.stringify([group.id, query, page, sourceRevision]);
  const [remote, setRemote] = useState<{
    key: string;
    load: LoadSharePreview;
    value: PreviewPage | null;
  }>();
  const [attempt, setAttempt] = useState(0);
  const [epoch] = useState(getCurrentSessionEpoch);
  const [openedWithUnknownTotal] = useState(
    () => dynamic && scopeTotal === null,
  );
  useLayoutEffect(() => {
    if (!dynamic || !load || knownEmpty || group.countConflict) return;
    const controller = new AbortController();
    const timer = setTimeout(
      () => {
        load(
          { customerId: group.id, query, page, pageSize: sharingPageSize },
          controller.signal,
        ).then(
          (result) => {
            if (controller.signal.aborted || getCurrentSessionEpoch() !== epoch)
              return;
            const valid = isSharePreviewPage(
              result,
              group.id,
              page,
              sharingPageSize,
            );
            setRemote({ key, load, value: valid ? result : null });
            if (valid && !searching)
              onCountObserved(group.id, result, sourceRevision);
          },
          (error) => {
            if (controller.signal.aborted || getCurrentSessionEpoch() !== epoch)
              return;
            if (isShareAccessDenied(error)) onReadDenied();
            else setRemote({ key, load, value: null });
          },
        );
      },
      query ? 250 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    dynamic,
    group.id,
    key,
    load,
    page,
    query,
    attempt,
    epoch,
    onReadDenied,
    onCountObserved,
    knownEmpty,
    group.countConflict,
    searching,
    sourceRevision,
  ]);

  const fixed = group.fixed.filter((row) => matchesShareShipment(row, query));
  const fixedPage = Math.min(
    page,
    Math.max(1, Math.ceil(fixed.length / sharingPageSize)),
  );
  const start = ((dynamic ? page : fixedPage) - 1) * sharingPageSize;
  let shown: PreviewPage | null | undefined;
  if (dynamic && group.countConflict) return null;
  if (knownEmpty) shown = emptyPage;
  else if (!dynamic)
    shown = {
      rows: fixed.slice(start, start + sharingPageSize),
      total: fixed.length,
    };
  else if (remote?.key === key && remote.load === load) shown = remote.value;
  const initial = new Set(group.initial.map((row) => row.id));
  const removed = new Set(group.removed.map((row) => row.id));
  const lastPage = shown
    ? Math.max(1, Math.ceil(shown.total / sharingPageSize))
    : 1;
  const resizePage = dynamic && shown && page > lastPage;
  const showSearch =
    openedWithUnknownTotal ||
    scopeTotal === null ||
    scopeTotal > 5 ||
    searching;
  return (
    <div className={styles.preview}>
      {(showSearch || (shown && shown.total > 0)) && (
        <div className={`${styles.sectionBar} ${styles.previewHeader}`}>
          {shown && !resizePage && (shown.total > 0 || searching) && (
            <div>
              <strong>
                {shown.total > 0
                  ? `Hiển thị ${start + 1}–${start + shown.rows.length}/${shown.total} kiện`
                  : "0 kết quả"}
              </strong>
              {searching && scopeTotal !== null && (
                <span className={styles.muted}>
                  {" "}
                  (trên tổng {scopeTotal} kiện sẽ chia sẻ)
                </span>
              )}
            </div>
          )}
          {showSearch && (
            <ShareSearch
              value={query}
              onChange={(value) => setPosition({ query: value, page: 1 })}
              label="Tìm mã vận đơn, tên sản phẩm"
            />
          )}
        </div>
      )}
      {shown === undefined && (
        <p className={styles.message} role="status">
          {load
            ? "Đang tải danh sách kiện hàng…"
            : "Chưa có dữ liệu kiện hàng."}
        </p>
      )}
      {shown === null && (
        <div className={styles.message} role="alert">
          Không thể tải danh sách kiện hàng.{" "}
          <Button
            presentation="inline"
            onClick={() => {
              setRemote(undefined);
              setAttempt(attempt + 1);
            }}
          >
            Thử lại
          </Button>
        </div>
      )}
      {resizePage && (
        <div className={styles.message}>
          Danh sách đã thay đổi.{" "}
          <Button
            presentation="inline"
            onClick={() => setPosition({ query, page: lastPage })}
          >
            Đến trang {lastPage}
          </Button>
        </div>
      )}
      {shown?.total === 0 &&
        !resizePage &&
        (scopeTotal === 0 ? (
          <SharePreviewEmpty dynamic={dynamic} />
        ) : (
          <p className={styles.previewEmpty}>
            {searching
              ? "Không tìm thấy kiện hàng phù hợp."
              : "Chưa có kiện hàng trong dữ liệu hiện tại."}
          </p>
        ))}
      {!resizePage &&
        shown?.rows.map((row) => (
          <div className={styles.previewRow} key={row.id}>
            <Package aria-hidden="true" />
            <div>
              <code>{row.trackingCode}</code> <span>{row.productName}</span>
              {!customerMode && !initial.has(row.id) && (
                <span className={styles.tag}>Ngoài chọn ban đầu</span>
              )}
              {removed.has(row.id) && (
                <span className={styles.tag}>Bao gồm lại</span>
              )}
            </div>
            <RetailShipmentStatusBadge
              status={row.stage ?? null}
              label={row.status}
            />
            {!dynamic && (
              <Button
                variant="ghost"
                aria-label={`Bỏ kiện ${row.trackingCode} khỏi bản nháp`}
                icon
                onClick={() => remove(row)}
              >
                <X aria-hidden="true" />
              </Button>
            )}
          </div>
        ))}
      {shown && !resizePage && (
        <SharePager
          showNextCount
          page={dynamic ? page : fixedPage}
          total={shown.total}
          onPage={(next) => setPosition({ query, page: next })}
          label={`Trang kiện hàng ${group.code}`}
        />
      )}
    </div>
  );
}
