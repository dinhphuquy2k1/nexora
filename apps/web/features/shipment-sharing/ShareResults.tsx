"use client";

import { useRef, useState } from "react";
import { Button, SelectButton, Textarea, useToast } from "@nexora/ui";
import { ArrowRight, Copy, RotateCcw } from "lucide-react";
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

const filters = [
  { value: "all", label: "Tất cả" },
  { value: "ready", label: "Sẵn sàng" },
  { value: "uncopied", label: "Chưa sao chép" },
  { value: "copied", label: "Đã sao chép" },
  { value: "failed", label: "Thất bại" },
  { value: "uncertain", label: "Chưa rõ" },
] as const;
type ResultFilter = (typeof filters)[number]["value"];
type MessageDetails = { scope: Scope; trackingCodes: readonly string[] };
const formatMessage = (
  name: string,
  url: string,
  details: MessageDetails | undefined,
) => {
  let description =
    "Đây là đường dẫn theo dõi các kiện hàng của bạn tại Nexora:";
  let closing =
    "Bạn có thể xem trạng thái và hành trình vận chuyển được cập nhật trên hệ thống.";
  if (details?.scope === "all_customer") {
    closing =
      "Bạn có thể lưu lại đường dẫn để theo dõi những kiện được cập nhật trong thời gian liên kết còn hiệu lực.";
  } else if (details?.trackingCodes.length === 1) {
    description = `Bạn có thể theo dõi kiện hàng ${details.trackingCodes[0]} tại:`;
    closing = "Cảm ơn bạn đã sử dụng dịch vụ Nexora!";
  } else if (details?.trackingCodes.length) {
    description = `Nexora gửi bạn đường dẫn theo dõi ${details.trackingCodes.length} kiện hàng:`;
  }
  return [`Xin chào ${name}!`, description, url, closing].join("\n\n");
};

export function ShareResults({
  results,
  customers,
  messageDetails,
  retry,
  busy,
  ownsSession,
}: {
  results: readonly ShareResult[];
  customers: ReadonlyMap<
    string,
    { name: string; code: string; phone?: string }
  >;
  messageDetails: ReadonlyMap<string, MessageDetails>;
  retry: (ids: readonly string[]) => void;
  busy: boolean;
  ownsSession: () => boolean;
}) {
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<ResultFilter>("all");
  const [page, setPage] = useState(1);
  const [copied, setCopied] = useState<ReadonlyMap<string, string>>(new Map());
  const [fallback, setFallback] = useState<{
    id: string;
    url: string;
    text: string;
    message: boolean;
  } | null>(null);
  const [focusedCustomer, setFocusedCustomer] = useState<string | null>(null);
  const copying = useRef(false);
  const successful = results.filter((result) => "url" in result);
  const isCopied = (result: ShareResult) =>
    "url" in result && copied.get(result.customerId) === result.url;
  const copiedCount = successful.filter(isCopied).length;
  const nextUncopied = successful.find(
    (result) => !isCopied(result) && result.customerId !== focusedCustomer,
  );
  const fallbackResult =
    fallback &&
    successful.find(
      (result) =>
        result.customerId === fallback.id && result.url === fallback.url,
    );
  const failed = results.filter(({ outcome }) => outcome === "failed");
  const query = shareSearchKey(search);
  const filtered = results.filter((result) => {
    const customer = customers.get(result.customerId);
    const matches =
      filter === "all" ||
      (filter === "ready" && "url" in result) ||
      (filter === "copied" && isCopied(result)) ||
      (filter === "uncopied" && "url" in result && !isCopied(result)) ||
      result.outcome === filter;
    return (
      matches &&
      shareSearchKey(
        `${customer?.name ?? ""} ${customer?.code ?? ""} ${customer?.phone ?? ""}`,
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
    if (!ownsSession() || copying.current) return;
    const customer = customers.get(result.customerId);
    if (!customer) return;
    const text = message
      ? formatMessage(
          customer.name,
          result.url,
          messageDetails.get(result.customerId),
        )
      : result.url;
    copying.current = true;
    try {
      await navigator.clipboard.writeText(text);
      if (!ownsSession()) return;
      setFallback(null);
      setFocusedCustomer(result.customerId);
      setCopied((previous) =>
        new Map(previous).set(result.customerId, result.url),
      );
      toast.enqueue({
        id: `share-copy-${result.customerId}`,
        tone: "success",
        message: "Đã sao chép.",
      });
    } catch {
      if (ownsSession())
        setFallback({ id: result.customerId, url: result.url, text, message });
    } finally {
      copying.current = false;
    }
  }

  function moveToUncopied() {
    if (!nextUncopied) return;
    const index = successful
      .filter((result) => !isCopied(result))
      .indexOf(nextUncopied);
    setFilter("uncopied");
    setSearch("");
    setPage(Math.floor(index / sharingPageSize) + 1);
    setFocusedCustomer(nextUncopied.customerId);
    requestAnimationFrame(() => {
      const row = document.getElementById(
        `share-result-${nextUncopied.customerId}`,
      );
      row?.focus();
      row?.scrollIntoView({ block: "nearest" });
    });
  }

  return (
    <>
      <div className={styles.strip} aria-live="polite">
        <strong>
          {successful.length}/{results.length} liên kết sẵn sàng
        </strong>
        <span>
          Đã sao chép {copiedCount}/{successful.length}
        </span>
        {failed.length > 0 && <span>{failed.length} thất bại</span>}
        {results.some(({ outcome }) => outcome === "uncertain") && (
          <span>Vui lòng xác minh các kết quả chưa rõ.</span>
        )}
      </div>
      {nextUncopied && (
        <Button variant="secondary" onClick={moveToUncopied}>
          Đến khách chưa sao chép tiếp theo <ArrowRight aria-hidden="true" />
        </Button>
      )}
      {fallback && fallbackResult && (
        <div className={styles.notice}>
          <span role="alert">
            Không thể sao chép tự động cho {customers.get(fallback.id)?.name}.
            Bạn có thể chọn và sao chép nội dung bên dưới.
          </span>
          <Textarea
            readOnly
            rows={fallback.message ? 4 : 2}
            aria-label="Nội dung để sao chép thủ công"
            value={fallback.text}
            onFocus={(event) => event.currentTarget.select()}
          />
          <div className={styles.actions}>
            <Button variant="secondary" onClick={() => setFallback(null)}>
              Đóng hướng dẫn
            </Button>
            <Button
              variant="secondary"
              onClick={() => void copy(fallbackResult, fallback.message)}
            >
              Thử sao chép lại
            </Button>
          </div>
        </div>
      )}
      <div className={styles.sectionBar}>
        <SelectButton<ResultFilter>
          mode="single"
          layout="segmented"
          appearance="navy"
          className={styles.segmented}
          ariaLabel="Lọc kết quả"
          options={filters}
          value={filter}
          onValueChange={(value) => {
            if (value) {
              setFilter(value);
              setPage(1);
            }
          }}
        />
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
            <div
              className={styles.resultRow}
              key={result.customerId}
              id={`share-result-${result.customerId}`}
              tabIndex={-1}
            >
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
                  {isCopied(result) && <small>Đã sao chép</small>}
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
