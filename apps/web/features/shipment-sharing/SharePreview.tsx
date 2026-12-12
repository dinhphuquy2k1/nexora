"use client";

import { useEffect, useState } from "react";
import { getCurrentSessionEpoch } from "../../lib/api/workspace-auth.ts";
import { Button } from "@nexora/ui";
import { Package, X } from "lucide-react";
import { RetailShipmentStatusBadge } from "../retail-packages/RetailShipmentStatusBadge.tsx";
import { SharePager, ShareSearch, sharingPageSize } from "./ShareControls.tsx";
import {
  shareSearchKey,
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

export function SharePreview({
  group,
  position,
  setPosition,
  load,
  sourceRevision,
  onReadDenied,
  customerMode,
  remove,
}: {
  group: ShareGroup;
  position: PreviewPosition;
  setPosition: (value: PreviewPosition) => void;
  load?: LoadSharePreview;
  sourceRevision: number;
  onReadDenied: () => void;
  customerMode: boolean;
  remove: (row: ShareShipment) => void;
}) {
  const { query, page } = position;
  const dynamic = group.scope === "all_customer";
  const key = JSON.stringify([group.id, query, page, sourceRevision]);
  const [remote, setRemote] = useState<{
    key: string;
    load: LoadSharePreview;
    value: PreviewPage | null;
  }>();
  const [attempt, setAttempt] = useState(0);
  const [epoch] = useState(getCurrentSessionEpoch);
  useEffect(() => {
    if (!dynamic || !load) return;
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
  }, [dynamic, group.id, key, load, page, query, attempt, epoch, onReadDenied]);

  const fixed = group.fixed.filter((row) =>
    shareSearchKey(`${row.trackingCode} ${row.productName}`).includes(
      shareSearchKey(query),
    ),
  );
  const fixedPage = Math.min(
    page,
    Math.max(1, Math.ceil(fixed.length / sharingPageSize)),
  );
  const start = ((dynamic ? page : fixedPage) - 1) * sharingPageSize;
  const shown = dynamic
    ? remote?.key === key && remote.load === load
      ? remote.value
      : undefined
    : {
        rows: fixed.slice(start, start + sharingPageSize),
        total: fixed.length,
      };
  const initial = new Set(group.initial.map((row) => row.id));
  const removed = new Set(group.removed.map((row) => row.id));
  const lastPage = shown
    ? Math.max(1, Math.ceil(shown.total / sharingPageSize))
    : 1;
  const resizePage = dynamic && shown && page > lastPage;
  return (
    <div className={styles.preview}>
      <div className={styles.sectionBar}>
        {shown && shown.total > 0 && !resizePage && (
          <strong>
            Hiển thị {start + 1}–{start + shown.rows.length}/{shown.total} kiện
          </strong>
        )}
        <ShareSearch
          value={query}
          onChange={(value) => setPosition({ query: value, page: 1 })}
          label="Tìm mã vận đơn, tên sản phẩm"
        />
      </div>
      {shown === undefined && (
        <p className={styles.message} role="status">
          Đang tải danh sách kiện hàng…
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
      {shown?.total === 0 && !resizePage && (
        <p className={styles.message}>Không tìm thấy kiện hàng.</p>
      )}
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
