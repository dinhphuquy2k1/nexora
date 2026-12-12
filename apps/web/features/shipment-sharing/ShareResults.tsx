"use client";

import { useState } from "react";
import { Button, useToast } from "@nexora/ui";
import { Copy, RotateCcw } from "lucide-react";
import { SharePager, ShareSearch, sharingPageSize } from "./ShareControls.tsx";
import {
  shareDateTime,
  shareSearchKey,
  type Scope,
  type ShareDraft,
} from "./share-draft.ts";
import styles from "./sharing.module.css";

export interface ShareIssueItem {
  readonly customerId: string;
  readonly scope: Scope;
  readonly fixedIds: readonly string[];
  readonly reuseLinkId: string | null;
}

export interface ShareIssueCommand {
  readonly items: readonly ShareIssueItem[];
  readonly expiresAt: number;
  readonly visibility: ShareDraft["visibility"];
}

export type ShareResult =
  | {
      readonly customerId: string;
      readonly outcome: "created" | "reused";
      readonly url: string;
      readonly expiresAt: number;
    }
  | { readonly customerId: string; readonly outcome: "failed" | "uncertain" };

export type IssueShare = (
  command: ShareIssueCommand,
) => Promise<readonly ShareResult[]>;

export function settleShareResults(
  items: readonly ShareIssueItem[],
  results: readonly ShareResult[],
): ShareResult[] {
  return items.map(({ customerId }) => {
    const exact = results.filter((result) => result.customerId === customerId);
    const result = exact[0];
    if (exact.length === 1 && result) {
      if (result.outcome === "failed" || result.outcome === "uncertain")
        return result;
      if ("url" in result && Number.isFinite(result.expiresAt)) {
        try {
          const url = new URL(result.url);
          if (url.protocol === "https:" && !url.username && !url.password)
            return result;
        } catch {
          // An invalid issued URL leaves the response uncertain.
        }
      }
    }
    return { customerId, outcome: "uncertain" };
  });
}

const resultLabel = {
  created: "Đã tạo",
  reused: "Đã dùng lại",
  failed: "Tạo liên kết thất bại",
  uncertain: "Chưa xác định kết quả",
} as const;

export function ShareResults({
  results,
  customers,
  retry,
  busy,
  ownsSession,
}: {
  results: readonly ShareResult[];
  customers: ReadonlyMap<string, { name: string; code: string }>;
  retry: (ids: readonly string[]) => void;
  busy: boolean;
  ownsSession: () => boolean;
}) {
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<
    "all" | "ready" | "failed" | "uncertain"
  >("all");
  const [page, setPage] = useState(1);
  const [copied, setCopied] = useState<ReadonlySet<string>>(new Set());
  const [clipboardError, setClipboardError] = useState<string | null>(null);
  const successful = results.filter((result) => "url" in result);
  const failed = results.filter(({ outcome }) => outcome === "failed");
  const query = shareSearchKey(search);
  const filtered = results.filter((result) => {
    const customer = customers.get(result.customerId);
    const matches =
      filter === "all" ||
      (filter === "ready" ? "url" in result : result.outcome === filter);
    return (
      matches &&
      shareSearchKey(
        `${customer?.name ?? ""} ${customer?.code ?? ""}`,
      ).includes(query)
    );
  });
  const current = Math.min(
    page,
    Math.max(1, Math.ceil(filtered.length / sharingPageSize)),
  );
  const start = (current - 1) * sharingPageSize;

  async function copy(
    result: Extract<ShareResult, { url: string }>,
    message: boolean,
  ) {
    if (!ownsSession()) return;
    const customer = customers.get(result.customerId);
    if (!customer) return;
    try {
      await navigator.clipboard.writeText(
        message
          ? `Chào ${customer.name}, bạn có thể theo dõi kiện hàng tại ${result.url}`
          : result.url,
      );
    } catch {
      if (ownsSession())
        setClipboardError(
          "Không thể sao chép. Vui lòng kiểm tra quyền clipboard và thử lại.",
        );
      return;
    }
    if (!ownsSession()) return;
    setClipboardError(null);
    setCopied((previous) => new Set(previous).add(result.customerId));
    toast.enqueue({
      id: `share-copy-${result.customerId}`,
      tone: "success",
      message: "Đã sao chép.",
    });
  }

  return (
    <>
      <div className={styles.strip} aria-live="polite">
        <strong>
          {successful.length}/{results.length} liên kết sẵn sàng
        </strong>
        <span>
          Đã sao chép {copied.size}/{successful.length}
        </span>
        {failed.length > 0 && <span>{failed.length} thất bại</span>}
        {results.some(({ outcome }) => outcome === "uncertain") && (
          <span>Vui lòng xác minh các kết quả chưa rõ.</span>
        )}
      </div>
      {clipboardError && (
        <div className={styles.notice} role="alert">
          {clipboardError}
        </div>
      )}
      <div className={styles.sectionBar}>
        <div className={styles.segmented} role="group" aria-label="Lọc kết quả">
          {(
            [
              ["all", "Tất cả"],
              ["ready", "Sẵn sàng"],
              ["failed", "Thất bại"],
              ["uncertain", "Chưa rõ"],
            ] as const
          ).map(([key, label]) => (
            <Button
              key={key}
              variant="secondary"
              aria-pressed={filter === key}
              onClick={() => {
                setFilter(key);
                setPage(1);
              }}
            >
              {label}
            </Button>
          ))}
        </div>
        <ShareSearch
          label="Tìm trong kết quả"
          value={search}
          onChange={(value) => {
            setSearch(value);
            setPage(1);
          }}
        />
      </div>
      <div className={styles.groups}>
        {filtered.length === 0 && (
          <p className={styles.message}>Không có kết quả phù hợp.</p>
        )}
        {filtered.slice(start, start + sharingPageSize).map((result) => {
          const customer = customers.get(result.customerId);
          if (!customer) return null;
          return (
            <div className={styles.resultRow} key={result.customerId}>
              <div className={styles.identity}>
                <strong>{customer.name}</strong>
                <code>{customer.code}</code>
              </div>
              <div>
                <strong>{resultLabel[result.outcome]}</strong>
                {"url" in result && (
                  <small>
                    Hết hạn {shareDateTime.format(result.expiresAt)}
                  </small>
                )}
              </div>
              {"url" in result && (
                <div className={styles.actions}>
                  {copied.has(result.customerId) && <small>Đã sao chép</small>}
                  <Button
                    variant="secondary"
                    onClick={() => void copy(result, false)}
                  >
                    <Copy aria-hidden="true" /> Sao chép link
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => void copy(result, true)}
                  >
                    Sao chép tin nhắn
                  </Button>
                </div>
              )}
              {result.outcome === "failed" && (
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => retry([result.customerId])}
                >
                  <RotateCcw aria-hidden="true" /> Thử lại
                </Button>
              )}
            </div>
          );
        })}
        <SharePager
          label="Trang kết quả"
          page={current}
          total={filtered.length}
          onPage={setPage}
        />
      </div>
      {failed.length > 0 && (
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => retry(failed.map(({ customerId }) => customerId))}
        >
          Thử lại {failed.length} liên kết thất bại
        </Button>
      )}
    </>
  );
}
