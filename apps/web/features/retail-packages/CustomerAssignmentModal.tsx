"use client";

import type { FormEvent, ReactNode } from "react";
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

export interface AssignmentConfirmation {
  readonly shipmentId: string;
  readonly expectedCustomerId: string;
  readonly targetCustomerId: string;
}

export interface CustomerAssignmentModalProps {
  readonly shipment: CustomerAssignmentShipment;
  readonly selectedCustomer: AssignmentCustomerSummary | null;
  readonly confirmation: AssignmentConfirmation | null;
  readonly onConfirmationChange: (
    confirmation: AssignmentConfirmation | null,
  ) => void;
  readonly busy?: boolean;
  readonly blocked?: boolean;
  readonly errorMessage?: string | null;
  readonly picker: ReactNode;
  readonly onClose: () => void;
  readonly onSubmit: () => void;
}

const PROJECTION_ERROR_MESSAGE =
  "Chưa thể xác minh thông tin khách hàng hiện tại của kiện hàng. Vui lòng tải lại dữ liệu trước khi thay đổi liên kết.";

function hasInconsistentProjection(
  shipment: CustomerAssignmentShipment,
): boolean {
  if (shipment.customerId === null) {
    return shipment.customer !== null;
  }
  return (
    shipment.customer === null || shipment.customer.id !== shipment.customerId
  );
}

function renderCurrentCustomerSummary(
  shipment: CustomerAssignmentShipment,
  inconsistent: boolean,
) {
  if (inconsistent) {
    return (
      <dd
        className={`${styles.summaryValue} ${styles.inconsistentCustomer}`}
        data-customer-projection="inconsistent"
      >
        Chưa xác minh được khách hàng
      </dd>
    );
  }

  if (shipment.customerId === null || shipment.customer === null) {
    return (
      <dd className={`${styles.summaryValue} ${styles.unlinkedValue}`}>
        Chưa liên kết
      </dd>
    );
  }

  const fullText = `${shipment.customer.name} (${shipment.customer.code})`;
  return (
    <dd
      className={`${styles.summaryValue} ${styles.currentCustomer}`}
      title={fullText}
    >
      <span className={styles.currentCustomerName}>
        {shipment.customer.name}
      </span>
      <span className={styles.currentCustomerCode}>
        ({shipment.customer.code})
      </span>
    </dd>
  );
}

function getCurrentComparisonParty(
  shipment: CustomerAssignmentShipment,
  inconsistent: boolean,
) {
  if (
    inconsistent ||
    shipment.customerId === null ||
    shipment.customer === null
  ) {
    return null;
  }
  return {
    name: shipment.customer.name,
    code: shipment.customer.code,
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
  confirmation,
  onConfirmationChange,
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
  const hasInconsistentCustomerProjection = hasInconsistentProjection(shipment);

  const isSameCustomer =
    isReassign &&
    selectedCustomer !== null &&
    selectedCustomer.id === shipment.customerId;

  const isConfirmed =
    isReassign &&
    !hasInconsistentCustomerProjection &&
    shipment.customerId !== null &&
    selectedCustomer !== null &&
    selectedCustomer.status === CustomerStatus.ACTIVE &&
    !isSameCustomer &&
    confirmation !== null &&
    confirmation.shipmentId === shipment.id &&
    confirmation.expectedCustomerId === shipment.customerId &&
    confirmation.targetCustomerId === selectedCustomer.id;

  const canSubmit =
    selectedCustomer !== null &&
    selectedCustomer.status === CustomerStatus.ACTIVE &&
    !busy &&
    !blocked &&
    !hasInconsistentCustomerProjection &&
    (!isReassign || (!isSameCustomer && isConfirmed));

  function handleConfirmationChange(checked: boolean) {
    if (busy) return;

    if (!checked) {
      onConfirmationChange(null);
      return;
    }

    if (
      shipment.customerId === null ||
      selectedCustomer === null ||
      selectedCustomer.id === shipment.customerId ||
      selectedCustomer.status !== CustomerStatus.ACTIVE ||
      blocked ||
      hasInconsistentCustomerProjection
    ) {
      return;
    }

    onConfirmationChange({
      shipmentId: shipment.id,
      expectedCustomerId: shipment.customerId,
      targetCustomerId: selectedCustomer.id,
    });
  }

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

  const showReassignSection =
    isReassign && selectedCustomer !== null && !isSameCustomer;
  const currentParty = getCurrentComparisonParty(
    shipment,
    hasInconsistentCustomerProjection,
  );
  const showReassignComparison =
    showReassignSection &&
    !hasInconsistentCustomerProjection &&
    currentParty !== null;
  const isConfirmationDisabled =
    busy ||
    blocked ||
    hasInconsistentCustomerProjection ||
    selectedCustomer === null ||
    selectedCustomer.status !== CustomerStatus.ACTIVE;
  const displayedErrorMessage = hasInconsistentCustomerProjection
    ? PROJECTION_ERROR_MESSAGE
    : errorMessage;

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
                <dd
                  className={`${styles.summaryValue} ${styles.sourceValue}`}
                  title={sourceLabel}
                >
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
                {renderCurrentCustomerSummary(
                  shipment,
                  hasInconsistentCustomerProjection,
                )}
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

            {showReassignSection && selectedCustomer && (
              <div className={styles.reassignmentSection}>
                {showReassignComparison && currentParty && (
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
                )}

                <Checkbox
                  className={styles.confirmCheckbox}
                  checked={isConfirmed}
                  disabled={isConfirmationDisabled}
                  onChange={(event) =>
                    handleConfirmationChange(event.target.checked)
                  }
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

            {displayedErrorMessage && (
              <div className={styles.errorAlert} role="alert">
                <AlertCircle className={styles.errorIcon} aria-hidden="true" />
                <span className={styles.errorText}>
                  {displayedErrorMessage}
                </span>
              </div>
            )}
          </div>

          <div className={styles.footerRegion}>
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
