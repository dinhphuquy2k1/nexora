"use client";

import { Button, Checkbox, Pager, SearchInput, SelectButton } from "@nexora/ui";
import {
  Search,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { useRef, type ReactNode } from "react";
import type { Scope } from "./share-draft.ts";
import styles from "./sharing.module.css";

export const sharingPageSize = 10;

export function ShareSearch({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <SearchInput
      ref={input}
      aria-label={label}
      value={value}
      placeholder={label}
      wrapperClassName={styles.search}
      leadingIcon={<Search aria-hidden="true" />}
      onChange={(event) => onChange(event.target.value)}
      clearAction={
        value
          ? {
              label: "Xóa tìm kiếm",
              onClick: () => {
                onChange("");
                input.current?.focus();
              },
              icon: <X aria-hidden="true" />,
            }
          : undefined
      }
    />
  );
}

export function SharePager({
  page,
  total,
  onPage,
  label,
  showNextCount,
}: {
  page: number;
  total: number;
  onPage: (page: number) => void;
  label: string;
  showNextCount?: boolean;
}) {
  const last = Math.max(1, Math.ceil(total / sharingPageSize));
  if (last < 2) return null;
  return (
    <div className={styles.paging}>
      {showNextCount && page < last && (
        <Button variant="secondary" onClick={() => onPage(page + 1)}>
          Xem {Math.min(sharingPageSize, total - page * sharingPageSize)} kiện
          còn lại
        </Button>
      )}
      <Pager
        page={page}
        pages={[]}
        targets={{ first: 1, previous: page - 1, next: page + 1, last }}
        disabled={{
          first: page === 1,
          previous: page === 1,
          next: page === last,
          last: page === last,
          numbers: false,
        }}
        labels={{
          navigation: label,
          first: "Trang đầu",
          previous: "Trang trước",
          next: "Trang sau",
          last: "Trang cuối",
          page: (number) => `Trang ${number}`,
        }}
        icons={{
          first: <ChevronsLeft aria-hidden="true" />,
          previous: <ChevronLeft aria-hidden="true" />,
          next: <ChevronRight aria-hidden="true" />,
          last: <ChevronsRight aria-hidden="true" />,
        }}
        onPage={onPage}
        summary={`Trang ${page}/${last}`}
      />
    </div>
  );
}

export function ShareCheckbox({
  label,
  checked,
  mixed,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  mixed?: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <Checkbox
      appearance="accent"
      aria-label={label}
      checked={checked}
      disabled={disabled}
      ref={(input) => {
        if (input) input.indeterminate = Boolean(mixed);
      }}
      onChange={(event) => onChange(event.target.checked)}
    />
  );
}

export function ShareScopeControl({
  value,
  label,
  global,
  allUnavailable,
  disabled,
  onScope,
}: {
  value: Scope | "mixed";
  label: string;
  global?: boolean;
  allUnavailable?: boolean;
  disabled?: boolean;
  onScope: (scope: Scope) => void;
}) {
  return (
    <SelectButton<Scope>
      mode="single"
      layout="segmented"
      appearance="navy"
      className={styles.segmented}
      ariaLabel={label}
      disabled={disabled}
      value={value === "mixed" ? null : value}
      options={[
        { value: "selected", label: global ? "Kiện đã chọn" : "Đã chọn" },
        {
          value: "all_customer",
          label: global ? "Toàn bộ kiện" : "Toàn bộ",
          disabled: allUnavailable,
        },
      ]}
      onValueChange={(scope) => {
        if (scope) onScope(scope);
      }}
    />
  );
}

export function ShareConfirmation({
  children,
  onConfirm,
  onCancel,
}: {
  children: ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className={styles.notice}>
      <span role="status">{children}</span>
      <div className={styles.actions}>
        <Button variant="secondary" onClick={onCancel}>
          Hủy thay đổi
        </Button>
        <Button onClick={onConfirm}>Xác nhận</Button>
      </div>
    </div>
  );
}
