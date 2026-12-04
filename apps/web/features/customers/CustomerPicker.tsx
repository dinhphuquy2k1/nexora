"use client";
import { Button, SearchInput } from "@nexora/ui";
import { isUuid } from "@nexora/shared/validation";
import { useEffect, useId, useState } from "react";
import { getCurrentSessionEpoch } from "../../lib/api/workspace-auth.ts";
import { createCustomerApi } from "./api.ts";
import type { Summary } from "./types.ts";
import { useCustomerRead } from "./useCustomerRead.ts";
import styles from "./CustomerPicker.module.css";

const api = createCustomerApi();
const PAGE_SIZE = 10;

export function CustomerPicker({
  value,
  onChange,
  disabled = false,
  excludedCustomerId,
  revision = 0,
}: {
  value: Summary | null;
  onChange: (customer: Summary) => void;
  disabled?: boolean;
  excludedCustomerId?: string;
  revision?: number;
}) {
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState({ q: "", page: 1 });
  const [expanded, setExpanded] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const listId = useId();
  const epoch = getCurrentSessionEpoch();
  const q = draft.trim();
  useEffect(() => {
    if (query.q === q) return;
    const timer = setTimeout(() => setQuery({ q, page: 1 }), 300);
    return () => clearTimeout(timer);
  }, [q, query.q]);
  const committed = q === query.q;
  const read = useCustomerRead(
    JSON.stringify([epoch, query, revision]),
    async (signal) => {
      const data = await api.list(
        {
          page: query.page,
          pageSize: PAGE_SIZE,
          status: "ACTIVE",
          ...(query.q ? { q: query.q } : {}),
        },
        signal,
      );
      if (getCurrentSessionEpoch() !== epoch) throw Error("STALE_SESSION");
      if (
        data.customers.some(({ id }) => !isUuid(id)) ||
        new Set(data.customers.map(({ id }) => id)).size !==
          data.customers.length
      )
        throw Error("MALFORMED_RESPONSE");
      return data;
    },
    committed && expanded,
  );
  const customers =
    committed && !read.loading && !read.error
      ? (read.data?.customers ?? []).filter(
          (customer) => customer.status === "ACTIVE",
        )
      : [];
  const options = customers.filter(
    (customer) => customer.id !== excludedCustomerId,
  );
  const active = options.find((customer) => customer.id === activeId);
  const select = (customer: Summary) => {
    onChange(customer);
    setActiveId(customer.id);
  };
  return (
    <section className={styles.picker} aria-label="Chọn khách hàng">
      <SearchInput
        type="text"
        aria-label="Tìm khách hàng"
        placeholder="Tên, mã hoặc số điện thoại"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={expanded ? listId : undefined}
        aria-activedescendant={
          expanded && active ? listId + "-" + active.id : undefined
        }
        value={draft}
        leadingIcon={null}
        disabled={disabled}
        autoFocus
        maxLength={200}
        onChange={(event) => {
          setDraft(event.target.value);
          setExpanded(true);
          setActiveId(null);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && expanded) {
            event.preventDefault();
            event.stopPropagation();
            setExpanded(false);
          } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setExpanded(true);
            const index = active ? options.indexOf(active) : -1;
            const next =
              event.key === "ArrowDown"
                ? Math.min(index + 1, options.length - 1)
                : index < 0
                  ? options.length - 1
                  : Math.max(0, index - 1);
            const id = options[next]?.id ?? null;
            setActiveId(id);
            if (id)
              document
                .getElementById(listId + "-" + id)
                ?.scrollIntoView({ block: "nearest" });
          } else if (event.key === "Enter") {
            event.preventDefault();
            if (expanded && active) select(active);
            else setExpanded(true);
          }
        }}
      />
      {expanded && (
        <>
          <ul
            id={listId}
            role="listbox"
            aria-label="Khách hàng đang hoạt động"
            className={styles.options}
          >
            {customers.map((customer) => (
              <li
                key={customer.id}
                id={listId + "-" + customer.id}
                role="option"
                aria-selected={customer.id === value?.id}
                aria-disabled={disabled || customer.id === excludedCustomerId}
                data-active={customer.id === activeId}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => {
                  if (!disabled && customer.id !== excludedCustomerId)
                    select(customer);
                }}
              >
                <strong>{customer.name}</strong>{" "}
                <span>
                  {customer.code} · {customer.phone}
                </span>
              </li>
            ))}
          </ul>
          {(!committed || read.loading) && (
            <p role="status">Đang tìm khách hàng…</p>
          )}
          {committed && !read.loading && read.error && (
            <div role="alert">
              {read.error.message}
              {!read.denied && (
                <Button disabled={disabled} onClick={read.refresh}>
                  Thử lại
                </Button>
              )}
            </div>
          )}
          {committed &&
            !read.loading &&
            !read.error &&
            read.data &&
            customers.length === 0 && (
              <p role="status">Không tìm thấy khách hàng đang hoạt động.</p>
            )}
          {read.data &&
            committed &&
            !read.loading &&
            !read.error &&
            read.data.pagination.totalPages > 1 && (
              <nav
                aria-label="Phân trang kết quả khách hàng"
                className={styles.pager}
              >
                <Button
                  disabled={disabled || query.page <= 1}
                  onClick={() => {
                    setActiveId(null);
                    setQuery({ q, page: query.page - 1 });
                  }}
                >
                  Trang trước
                </Button>
                <span>
                  {query.page}/{read.data.pagination.totalPages}
                </span>
                <Button
                  disabled={
                    disabled || query.page >= read.data.pagination.totalPages
                  }
                  onClick={() => {
                    setActiveId(null);
                    setQuery({ q, page: query.page + 1 });
                  }}
                >
                  Trang sau
                </Button>
              </nav>
            )}
        </>
      )}
    </section>
  );
}
