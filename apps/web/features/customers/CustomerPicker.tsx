"use client";

import { useState } from "react";
import { CustomerStatus } from "@nexora/shared";
import {
  SearchableCombobox,
  useToast,
  type ComboboxOptionState,
} from "@nexora/ui";
import {
  CUSTOMER_PICKER_DEBOUNCE_MS,
  CUSTOMER_PICKER_PAGE_SIZE,
  useCustomerPickerRead,
  type CustomerPickerReadApi,
} from "./useCustomerPickerRead.ts";
import type { Summary } from "./types.ts";
import styles from "./CustomerPicker.module.css";

export interface CustomerPickerProps {
  readonly value: Summary | null;
  readonly onChange: (customer: Summary | null) => void;
  readonly label: string;
  readonly disabled?: boolean;
  readonly required?: boolean;
  readonly autoFocus?: boolean;
  readonly initialOpen?: boolean;
  readonly id?: string;
  readonly name?: string;
  readonly "aria-describedby"?: string;
  readonly sessionEpoch?: number | string;
  readonly api?: CustomerPickerReadApi;
  readonly pageSize?: number;
  readonly debounceMs?: number;
}

const countFormat = new Intl.NumberFormat("vi-VN");

export function getCustomerInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}

export function formatCustomerAccessibleLabel(
  customer: Pick<Summary, "name" | "code" | "phone">,
): string {
  return customer.phone
    ? `${customer.name} (${customer.code}) · ${customer.phone}`
    : `${customer.name} (${customer.code})`;
}

function CustomerPickerOption({
  item,
  state,
}: {
  item: Summary;
  state: ComboboxOptionState;
}) {
  return (
    <div
      className={styles.optionIdentity}
      data-selected={state.selected || undefined}
      data-customer-id={item.id}
    >
      <span className={styles.optionAvatar} aria-hidden="true">
        {getCustomerInitials(item.name)}
      </span>
      <div className={styles.optionText}>
        <div className={styles.optionName}>{item.name}</div>
        <div className={styles.optionMetadata}>
          <span className={styles.optionCode}>{item.code}</span>
          {item.phone && (
            <>
              <span className={styles.metadataSeparator} aria-hidden="true">
                ·
              </span>
              <span className={styles.optionPhone}>{item.phone}</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function CustomerPickerSelected({ item }: { item: Summary }) {
  return (
    <span className={styles.selectedIdentity}>
      <span className={styles.selectedAvatar} aria-hidden="true">
        {getCustomerInitials(item.name)}
      </span>
      <span
        className={styles.selectedText}
        title={formatCustomerAccessibleLabel(item)}
      >
        <span className={styles.selectedName}>{item.name}</span>
        <span className={styles.selectedCode}>({item.code})</span>
        {item.phone && (
          <span className={styles.selectedPhone}>· {item.phone}</span>
        )}
      </span>
    </span>
  );
}

export function CustomerPicker({
  value,
  onChange,
  label,
  disabled = false,
  required = false,
  autoFocus = false,
  initialOpen = false,
  id,
  name,
  "aria-describedby": ariaDescribedBy,
  sessionEpoch,
  api,
  pageSize = CUSTOMER_PICKER_PAGE_SIZE,
  debounceMs = CUSTOMER_PICKER_DEBOUNCE_MS,
}: CustomerPickerProps) {
  const toast = useToast();
  const [open, setOpen] = useState(initialOpen);
  const [searchValue, setSearchValue] = useState("");

  const read = useCustomerPickerRead({
    open,
    disabled,
    searchValue,
    sessionEpoch,
    pageSize,
    debounceMs,
    api,
    onUnauthenticated: toast.clear,
  });

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen) {
      setSearchValue("");
    }
  }

  return (
    <div className={styles.selectorHost}>
      <SearchableCombobox<Summary>
        id={id}
        name={name}
        label={label}
        placeholder="Tìm theo tên, mã khách hàng, số điện thoại..."
        items={read.items}
        value={value}
        onChange={onChange}
        searchValue={searchValue}
        onSearchChange={setSearchValue}
        open={open}
        onOpenChange={handleOpenChange}
        getItemKey={(customer) => customer.id}
        getItemLabel={formatCustomerAccessibleLabel}
        isItemDisabled={(customer) => customer.status !== CustomerStatus.ACTIVE}
        status={read.status}
        pagination={read.pagination}
        datasetKey={read.datasetKey}
        formatResultCount={({ loadedCount, total }) =>
          total !== undefined && total > loadedCount
            ? `Hiển thị ${countFormat.format(loadedCount)} / ${countFormat.format(total)} khách hàng`
            : `Hiển thị ${countFormat.format(loadedCount)} khách hàng hợp lệ`
        }
        disabled={disabled}
        required={required}
        autoFocus={autoFocus}
        clearable
        aria-describedby={ariaDescribedBy}
        renderItem={(item, state) => (
          <CustomerPickerOption item={item} state={state} />
        )}
        renderSelected={(item) => <CustomerPickerSelected item={item} />}
      />
    </div>
  );
}
