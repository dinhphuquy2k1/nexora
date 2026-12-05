"use client";

import { useEffect, useRef, type FormEvent, type ReactNode } from "react";
import { CustomerStatus, type CustomerStatusCode } from "@nexora/shared";
import { Button, Checkbox } from "@nexora/ui";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Link2,
  Loader2,
  X,
} from "lucide-react";
import { RetailPackageDialog } from "./RetailPackageDialog.tsx";
import type { RetailRow } from "./types.ts";
import styles from "./CustomerAssignmentModal.module.css";

export type CustomerAssignmentMode = "assign" | "reassign";

export type CustomerAssignmentShipment = Pick<
  RetailRow,
  | "id"
  | "trackingCode"
  | "carrierLabel"
  | "productName"
  | "customerId"
  | "customer"
>;

export interface AssignmentCustomerSummary {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly status: CustomerStatusCode;
}

export interface CustomerAssignmentModalProps {
  readonly shipment: CustomerAssignmentShipment;
  readonly selectedCustomer: AssignmentCustomerSummary | null;
  readonly confirmed: boolean;
  readonly onConfirmedChange: (confirmed: boolean) => void;
  readonly busy?: boolean;
  readonly blocked?: boolean;
  readonly errorMessage?: string | null;
  readonly picker: ReactNode;
  readonly onClose: () => void;
  readonly onSubmit: () => void;
}

function renderCurrentCustomerSummary(shipment: CustomerAssignmentShipment) {
  if (shipment.customerId === null) {
    return (
      <dd className={`${styles.summaryValue} ${styles.unlinkedValue}`}>
        Chưa liên kết
      </dd>
    );
  }

  if (shipment.customer !== null) {
    const fullText = `${shipment.customer.name} (${shipment.customer.code})`;
    return (
      <dd
        className={`${styles.summaryValue} ${styles.currentCustomer}`}
        title={fullText}
      >
        <span className={styles.currentCustomerName}>
          {shipment.customer.name}
        </span>{" "}
        <span className={styles.currentCustomerCode}>
          ({shipment.customer.code})
        </span>
      </dd>
    );
  }

  return (
    <dd
      className={`${styles.summaryValue} ${styles.currentCustomer}`}
      data-customer-projection="inconsistent"
      title={shipment.customerId}
    >
      <span className={styles.currentCustomerName}>Khách hàng đã liên kết</span>{" "}
      <span className={styles.currentCustomerCode}>
        ({shipment.customerId})
      </span>
    </dd>
  );
}

function getCurrentComparisonParty(shipment: CustomerAssignmentShipment) {
  if (shipment.customer !== null) {
    return {
      name: shipment.customer.name,
      code: shipment.customer.code,
    };
  }
  return {
    name: "Khách hàng đã liên kết",
    code: shipment.customerId ?? "—",
  };
}

function resolveSubmitLabel(
  mode: CustomerAssignmentMode,
  busy: boolean,
): string {
  if (busy) {
    return "Đang cập nhật...";
  }
  if (mode === "reassign") {
    return "Thay đổi khách hàng";
  }
  return "Gắn khách hàng";
}

/** Controlled single-shipment customer assignment dialog content nested in compact RetailPackageDialog. */
export function CustomerAssignmentModal({
  shipment,
  selectedCustomer,
  confirmed,
  onConfirmedChange,
  busy = false,
  blocked = false,
  errorMessage = null,
  picker,
  onClose,
  onSubmit,
}: CustomerAssignmentModalProps) {
  const mode: CustomerAssignmentMode =
    shipment.customerId === null ? "assign" : "reassign";
  const isReassign = mode === "reassign";

  const isSameCustomer =
    isReassign &&
    selectedCustomer !== null &&
    selectedCustomer.id === shipment.customerId;

  const canSubmit =
    selectedCustomer !== null &&
    selectedCustomer.status === CustomerStatus.ACTIVE &&
    !busy &&
    !blocked &&
    (!isReassign || (!isSameCustomer && confirmed));

  const confirmContextRef = useRef({
    shipmentId: shipment.id,
    currentCustomerId: shipment.customerId,
    selectedCustomerId: selectedCustomer?.id ?? null,
  });

  useEffect(() => {
    const nextSelectedId = selectedCustomer?.id ?? null;
    const prev = confirmContextRef.current;
    const contextChanged =
      prev.shipmentId !== shipment.id ||
      prev.currentCustomerId !== shipment.customerId ||
      prev.selectedCustomerId !== nextSelectedId;
    confirmContextRef.current = {
      shipmentId: shipment.id,
      currentCustomerId: shipment.customerId,
      selectedCustomerId: nextSelectedId,
    };
    if (contextChanged && confirmed) {
      onConfirmedChange(false);
    }
  }, [
    shipment.id,
    shipment.customerId,
    selectedCustomer?.id,
    confirmed,
    onConfirmedChange,
  ]);

  const title = isReassign ? "Thay đổi khách hàng" : "Gắn khách hàng";
  const subtitle = isReassign
    ? "Thay đổi khách hàng liên kết với kiện hàng trên Nexora."
    : "Liên kết kiện hàng với khách hàng trên Nexora.";
  const closeAriaLabel = isReassign
    ? "Đóng cửa sổ thay đổi khách hàng"
    : "Đóng cửa sổ gắn khách hàng";

  const trackingLabel = shipment.trackingCode || "—";
  const sourceLabel = shipment.carrierLabel || "—";
  const productLabel = shipment.productName || "—";
  const submitLabel = resolveSubmitLabel(mode, busy);

  function handleDismiss() {
    if (busy) return;
    onClose();
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;
    onSubmit();
  }

  const showReassignComparison =
    isReassign && selectedCustomer !== null && !isSameCustomer;
  const currentParty = getCurrentComparisonParty(shipment);

  return (
    <RetailPackageDialog label={title} size="compact" onClose={handleDismiss}>
      <div
        className={styles.container}
        data-assignment-mode={mode}
        data-assignment-busy={busy ? "true" : "false"}
      >
        <header className={styles.header}>
          <div className={styles.headerIdentity}>
            <span className={styles.headerIcon} aria-hidden="true">
              <Link2 />
            </span>
            <div className={styles.headerText}>
              <h2 className={styles.title}>{title}</h2>
              <p className={styles.subtitle}>{subtitle}</p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost-on-dark"
            icon
            disabled={busy}
            aria-label={closeAriaLabel}
            onClick={handleDismiss}
          >
            <X aria-hidden="true" />
          </Button>
        </header>

        <form className={styles.form} onSubmit={handleFormSubmit}>
          <div className={styles.body}>
            <dl className={styles.shipmentSummary}>
              <div className={styles.summaryField}>
                <dt className={styles.summaryLabel}>Mã vận đơn</dt>
                <dd
                  className={`${styles.summaryValue} ${styles.trackingValue}`}
                  title={trackingLabel}
                >
                  {trackingLabel}
                </dd>
              </div>
              <div className={styles.summaryField}>
                <dt className={styles.summaryLabel}>Nguồn dữ liệu</dt>
                <dd className={styles.summaryValue} title={sourceLabel}>
                  {sourceLabel}
                </dd>
              </div>
              <div className={styles.summaryField}>
                <dt className={styles.summaryLabel}>Tên sản phẩm</dt>
                <dd
                  className={`${styles.summaryValue} ${styles.productValue}`}
                  title={productLabel}
                >
                  {productLabel}
                </dd>
              </div>
              <div className={styles.summaryField}>
                <dt className={styles.summaryLabel}>Khách hàng hiện tại</dt>
                {renderCurrentCustomerSummary(shipment)}
              </div>
            </dl>

            {isReassign && (
              <div className={styles.warningPanel} role="note">
                <AlertTriangle
                  className={styles.warningIcon}
                  aria-hidden="true"
                />
                <p className={styles.warningText}>
                  Kiện hàng đang được liên kết với khách hàng khác. Việc xác
                  nhận sẽ thay đổi khách hàng liên kết với kiện hàng trên
                  Nexora.
                </p>
              </div>
            )}

            <div className={styles.pickerSection}>
              {picker}
              {isSameCustomer && (
                <p className={styles.sameCustomerNotice} role="status">
                  Kiện hàng này hiện đã được liên kết với khách hàng bạn vừa
                  chọn. Vui lòng chọn khách hàng khác.
                </p>
              )}
            </div>

            {showReassignComparison && selectedCustomer && (
              <div className={styles.reassignmentSection}>
                <div className={styles.comparisonCard}>
                  <div className={styles.comparisonParty}>
                    <span className={styles.comparisonLabel}>
                      Khách hàng hiện tại
                    </span>
                    <span
                      className={`${styles.comparisonName} ${styles.comparisonCurrentName}`}
                      title={currentParty.name}
                    >
                      {currentParty.name}
                    </span>
                    <span className={styles.comparisonCode}>
                      {currentParty.code}
                    </span>
                  </div>
                  <ArrowRight
                    className={styles.comparisonArrow}
                    aria-hidden="true"
                  />
                  <div className={styles.comparisonParty}>
                    <span
                      className={`${styles.comparisonLabel} ${styles.comparisonNewLabel}`}
                    >
                      Khách hàng mới
                    </span>
                    <span
                      className={styles.comparisonName}
                      title={selectedCustomer.name}
                    >
                      {selectedCustomer.name}
                    </span>
                    <span className={styles.comparisonCode}>
                      {selectedCustomer.code}
                    </span>
                  </div>
                </div>

                <Checkbox
                  className={styles.confirmCheckbox}
                  checked={confirmed}
                  disabled={busy}
                  onChange={(event) => onConfirmedChange(event.target.checked)}
                >
                  <span className={styles.confirmText}>
                    Tôi xác nhận thay đổi khách hàng liên kết cho kiện hàng{" "}
                    <strong className={styles.confirmTracking}>
                      {trackingLabel}
                    </strong>{" "}
                    trên Nexora.
                  </span>
                </Checkbox>
              </div>
            )}

            {errorMessage && (
              <div className={styles.errorAlert} role="alert">
                <AlertCircle className={styles.errorIcon} aria-hidden="true" />
                <span className={styles.errorText}>{errorMessage}</span>
              </div>
            )}

            <footer className={styles.footer}>
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={handleDismiss}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={!canSubmit}>
                {busy && (
                  <Loader2 className={styles.spinIcon} aria-hidden="true" />
                )}
                <span>{submitLabel}</span>
              </Button>
            </footer>
          </div>
        </form>
      </div>
    </RetailPackageDialog>
  );
}
