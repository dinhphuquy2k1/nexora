"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { CustomerStatus } from "@nexora/shared";
import { Button, Overlay, buttonClassName, useToast } from "@nexora/ui";
import { X, UserPlus, Edit3, MapPin, ChevronDown } from "lucide-react";
import type {
  Customer,
  Address,
  ProfileDraft,
  AddressDraft,
  Summary,
} from "./types.ts";
import { CustomerProfileFields } from "./CustomerProfileFields.tsx";
import { AddressForm } from "./AddressForm.tsx";
import {
  createCustomerPayload,
  patchCustomerPayload,
  addressPayload,
} from "./payload.ts";
import { customerApi } from "./api.ts";
import { customerError, type CreateFieldName } from "./errors.ts";
import type { CreateFieldFeedback } from "./CustomerFieldFeedback.tsx";
import { verifyCustomerRecoveryById } from "./mutation-policy.ts";
import {
  useCustomerMutation,
  type SettlementTarget,
} from "./useCustomerMutation.ts";
import { Feedback } from "./Feedback.tsx";
import styles from "./customers.module.css";
const emptyAddress = (): AddressDraft => ({
  label: "",
  recipientName: "",
  recipientPhone: "",
  countryCode: "VN",
  addressText: "",
});
export function DrawerFrame({
  title,
  busy,
  onClose,
  children,
  side = true,
  description,
  icon,
  code,
  address = false,
  profileForm = false,
}: {
  title: string;
  busy: boolean;
  onClose: () => void;
  children: ReactNode;
  side?: boolean;
  description?: string;
  icon?: ReactNode;
  code?: string;
  address?: boolean;
  profileForm?: boolean;
}) {
  const trigger = useRef<HTMLElement | null>(
    typeof document !== "undefined" &&
      document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  );
  useEffect(
    () => () => {
      queueMicrotask(() => {
        if (trigger.current?.isConnected) trigger.current.focus();
        else document.querySelector<HTMLElement>("main h1")?.focus();
      });
    },
    [],
  );
  let layout = styles.confirmOverlay;
  if (side)
    layout = address
      ? `${styles.formOverlay} ${styles.addressOverlay}`
      : styles.formOverlay;
  return (
    <Overlay
      open
      side={side}
      label={title}
      className={profileForm ? `${layout} ${styles.profileOverlay}` : layout}
      onDismiss={() => {
        if (!busy) onClose();
      }}
    >
      <div className={side ? styles.drawer : styles.confirmation}>
        <header className={styles.drawerHeader}>
          <div className={styles.titleGroup}>
            {icon && <span className={styles.brandIcon}>{icon}</span>}
            <div>
              {code ? (
                <div className={styles.drawerTitleLine}>
                  <h2>{title}</h2>
                  <span className={styles.profileCode}>{code}</span>
                </div>
              ) : (
                <h2>{title}</h2>
              )}
              {description && <p className={styles.muted}>{description}</p>}
            </div>
          </div>
          <Button
            icon
            variant={profileForm ? "ghost-on-dark" : "ghost"}
            disabled={busy}
            onClick={onClose}
            aria-label="Đóng biểu mẫu"
          >
            <X size={18} />
          </Button>
        </header>
        {children}
      </div>
    </Overlay>
  );
}
function ReconcileNotice({
  disabled,
  onRetry,
  isUnresolved,
  canRecover,
  onAcknowledge,
  onDiscard,
}: {
  disabled: boolean;
  onRetry: () => void;
  isUnresolved?: boolean;
  canRecover?: boolean;
  onAcknowledge?: () => void;
  onDiscard?: () => void;
}) {
  return (
    <div role="status" className={styles.notice}>
      <p>
        {isUnresolved
          ? "Kết quả thao tác chưa thể xác nhận từ máy chủ. Dữ liệu mới nhất đã được tải lại. Vui lòng kiểm tra kỹ trước khi quyết định tiếp tục."
          : "Chưa đối chiếu xong dữ liệu. Chỉ thử lưu lại sau khi tải thành công."}
      </p>
      <div className={styles.actions}>
        <Button variant="secondary" disabled={disabled} onClick={onRetry}>
          Đối chiếu lại dữ liệu
        </Button>
        {isUnresolved && canRecover && onDiscard && (
          <Button variant="secondary" onClick={onDiscard}>
            Thử lưu lại
          </Button>
        )}
        {isUnresolved && canRecover && onAcknowledge && (
          <Button variant="emphasis" onClick={onAcknowledge}>
            Đã lưu thành công
          </Button>
        )}
      </div>
    </div>
  );
}
export function CustomerDrawer({
  customer,
  onClose,
  onSaved,
  refresh,
  onDenied,
  reconciling = false,
  settlement,
  writeBlocked = false,
  onUnresolved,
  onResolved,
}: {
  customer?: Customer | Summary;
  onClose: () => void;
  onSaved: () => void;
  refresh: () => void;
  onDenied: () => void;
  reconciling?: boolean;
  settlement?: SettlementTarget;
  writeBlocked?: boolean;
  onUnresolved?: () => void;
  onResolved?: () => void;
}) {
  const [baseline] = useState(customer);
  const toast = useToast();
  const [profile, setProfile] = useState<ProfileDraft>(() => ({
    name: customer?.name ?? "",
    phone: customer?.phone ?? "",
    email: customer?.email ?? "",
    note: customer?.note ?? "",
    status: customer?.status,
  }));
  const [address, setAddress] = useState(emptyAddress);
  const mutation = useCustomerMutation(
    settlement ?? refresh,
    onDenied,
    onUnresolved,
  );
  const submitDisabled = !mutation.canWrite || reconciling || writeBlocked;
  const formRef = useRef<HTMLFormElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const fieldIdPrefix = useId();
  const optionalId = useId();
  const optionalRef = useRef<HTMLDivElement>(null);
  const nativeInvalid = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const [additionalOpen, setAdditionalOpen] = useState(false);
  const error = mutation.error;
  const serverErrors = error?.fieldErrors;
  const [clearedFields, setClearedFields] = useState<
    readonly CreateFieldName[]
  >([]);
  const focusedError = useRef<typeof error>(undefined);
  const visibleErrors = { ...serverErrors };
  for (const field of clearedFields) delete visibleErrors[field];
  const errorCount = Object.keys(visibleErrors).length;

  const fieldFeedback: CreateFieldFeedback | undefined = customer
    ? undefined
    : {
        idPrefix: fieldIdPrefix,
        errors: visibleErrors,
        onEdit: (field) => {
          if (visibleErrors[field])
            setClearedFields((prior) => [...prior, field]);
        },
      };

  useEffect(() => {
    if (!additionalOpen || !nativeInvalid.current) return;
    const field = nativeInvalid.current;
    nativeInvalid.current = null;
    if (field.isConnected && !field.matches(":disabled"))
      field.reportValidity();
  }, [additionalOpen]);

  useEffect(() => {
    if (!error || submitDisabled || focusedError.current === error) return;
    const appliesTo = (field: string) =>
      error.field === field || Object.hasOwn(error.fieldErrors ?? {}, field);
    const body = bodyRef.current;
    const fields = Array.from(formRef.current?.elements ?? []).filter(
      (element): element is HTMLInputElement | HTMLTextAreaElement =>
        (element instanceof HTMLInputElement ||
          element instanceof HTMLTextAreaElement) &&
        !(element instanceof HTMLInputElement && element.type === "hidden") &&
        appliesTo(element.name),
    );
    if (
      !additionalOpen &&
      fields.some((field) => optionalRef.current?.contains(field))
    ) {
      setAdditionalOpen(true);
      return;
    }
    const field = fields[0];
    if (!body || !field) return;

    focusedError.current = error;
    field.focus({ preventScroll: true });
    const viewport = body.getBoundingClientRect();
    const top =
      field.closest("label")?.getBoundingClientRect().top ??
      field.getBoundingClientRect().top;
    const description = field.ownerDocument.getElementById(
      field.getAttribute("aria-describedby") ?? "",
    );
    const bottom =
      description?.getBoundingClientRect().bottom ??
      field.getBoundingClientRect().bottom;
    const inset = parseFloat(getComputedStyle(body).paddingBlockStart);
    const visibleTop = viewport.top + inset;
    const visibleBottom = viewport.bottom - inset;
    if (bottom + body.scrollTop <= visibleBottom) {
      body.scrollTop = 0;
    } else if (top < visibleTop || bottom > visibleBottom) {
      body.scrollTop += top - visibleTop;
    }
  }, [error, submitDisabled, additionalOpen]);

  const deactivating =
    customer?.status === CustomerStatus.ACTIVE &&
    profile.status === CustomerStatus.INACTIVE;
  const submitCopy = customer
    ? {
        idle: deactivating ? "Lưu và ngừng hoạt động" : "Lưu khách hàng",
        writing: "Đang lưu…",
      }
    : { idle: "Tạo khách hàng", writing: "Đang tạo…" };
  const recoveryLock = useRef(false);
  const [recoveryPending, setRecoveryPending] = useState(false);
  const [recoveryError, setRecoveryError] = useState("");
  async function completeRecovery(mode: "discard" | "acknowledged") {
    if (!mutation.canResolveUnresolved || recoveryLock.current) return;
    recoveryLock.current = true;
    setRecoveryPending(true);
    setRecoveryError("");
    try {
      // The list read may exclude the edited customer; verify its identity directly.
      // An unknown CREATE has no ID and retains the conservative list-only recovery.
      if (customer) {
        await verifyCustomerRecoveryById(customer.id, customerApi.get);
      }
      if (!mutation.resolveUnresolved(mode)) return;
      onResolved?.();
      if (mode === "acknowledged") onSaved();
    } catch (error) {
      const safe = customerError(error);
      if (safe.unauthenticated) {
        onDenied();
      } else {
        setRecoveryError(
          "Không thể xác minh hồ sơ khách hàng. Hãy đối chiếu lại và thử tiếp.",
        );
      }
    } finally {
      recoveryLock.current = false;
      setRecoveryPending(false);
    }
  }
  return (
    <DrawerFrame
      title={customer ? "Sửa khách hàng" : "Thêm khách hàng"}
      description={
        customer
          ? "Cập nhật thông tin khách hàng."
          : "Tạo hồ sơ và địa chỉ nhận hàng đầu tiên."
      }
      icon={customer ? <Edit3 size={19} /> : <UserPlus size={19} />}
      code={customer?.code}
      profileForm
      busy={!mutation.canClose}
      onClose={onClose}
    >
      <form
        ref={formRef}
        aria-busy={mutation.isWriting || mutation.isReconciling}
        onInvalidCapture={(e) => {
          const field = e.target;
          if (
            additionalOpen ||
            !(
              field instanceof HTMLInputElement ||
              field instanceof HTMLTextAreaElement
            ) ||
            !optionalRef.current?.contains(field)
          )
            return;
          // A collapsed field cannot receive the UA's default validation focus.
          e.preventDefault();
          const firstInvalid = formRef.current?.querySelector(
            "input:invalid, textarea:invalid, select:invalid",
          );
          if (field === firstInvalid) {
            nativeInvalid.current = field;
            setAdditionalOpen(true);
          }
        }}
        onSubmit={(e) => {
          e.preventDefault();
          if (reconciling || writeBlocked || !mutation.canWrite) return;
          let createdId: string | undefined;
          setClearedFields([]);
          void mutation.run(
            async () => {
              if (customer)
                return customerApi.update(
                  customer.id,
                  patchCustomerPayload(profile, baseline!),
                );
              const result = await customerApi.create(
                createCustomerPayload(profile, address),
              );
              createdId = result.id;
              return result;
            },
            () => {
              onSaved();
              if (createdId) {
                const id = `customer-created-${fieldIdPrefix}`;
                toast.enqueue({
                  id,
                  tone: "success",
                  message: "Đã tạo khách hàng.",
                  action: (
                    <Link
                      className={buttonClassName("secondary")}
                      href={`/customers/${encodeURIComponent(createdId)}`}
                      onClick={() => toast.dismiss(id)}
                    >
                      Xem hồ sơ
                    </Link>
                  ),
                });
              }
            },
            { announceSuccess: !!customer },
          );
        }}
      >
        <div
          ref={bodyRef}
          className={styles.drawerBody}
          data-customer-form-body
        >
          {errorCount > 1 && (
            <p role="status" className={styles.notice}>
              Có {errorCount} trường cần kiểm tra. Vui lòng sửa các thông tin
              được đánh dấu.
            </p>
          )}
          <fieldset disabled={submitDisabled} className={styles.fieldset}>
            <section className={styles.formSection}>
              <div className={styles.sectionHeading}>
                <span className={styles.sectionDot} aria-hidden="true" />
                <h3>Thông tin khách hàng</h3>
              </div>
              <CustomerProfileFields
                value={profile}
                onChange={setProfile}
                edit={!!customer}
                errorField={mutation.error?.field}
                feedback={fieldFeedback}
              />
              {customer && (
                <div role="status" aria-atomic="true">
                  {deactivating && mutation.phase === "idle" && (
                    <p
                      className={`${styles.notice} ${styles.deactivationNotice}`}
                    >
                      <strong>Thay đổi chưa được lưu</strong>
                      <span>
                        Sau khi lưu, khách hàng sẽ không thể được chọn để gắn
                        cho kiện hàng mới. Hồ sơ, địa chỉ và các liên kết hiện
                        có vẫn được giữ nguyên.
                      </span>
                    </p>
                  )}
                </div>
              )}
            </section>
            {!customer && (
              <section className={styles.formSection}>
                <div className={styles.sectionHeading}>
                  <MapPin size={16} aria-hidden="true" />
                  <h3>Địa chỉ nhận hàng</h3>
                </div>
                <AddressForm
                  value={address}
                  onChange={setAddress}
                  section="initial"
                  errorField={error?.field}
                  feedback={fieldFeedback}
                />
              </section>
            )}
            <div className={styles.profileDisclosure}>
              <div className={styles.additionalCard}>
                <button
                  className={styles.additionalToggle}
                  type="button"
                  aria-expanded={additionalOpen}
                  aria-controls={optionalId}
                  onClick={() => setAdditionalOpen((open) => !open)}
                >
                  <span>
                    <span className={styles.additionalTitle}>
                      Thông tin bổ sung
                      {customer &&
                        (profile.email.trim() || profile.note.trim()) && (
                          <span className={styles.additionalPresence}>
                            Có thông tin
                          </span>
                        )}
                    </span>
                    <span className={styles.drawerHelp}>
                      {customer
                        ? "Email và ghi chú khách hàng"
                        : "Email, ghi chú, nhãn địa chỉ, người nhận khác"}
                    </span>
                  </span>
                  <ChevronDown size={16} aria-hidden="true" />
                </button>
                <div ref={optionalRef} id={optionalId} hidden={!additionalOpen}>
                  <div className={styles.additionalContent}>
                    <CustomerProfileFields
                      value={profile}
                      onChange={setProfile}
                      optional
                      errorField={error?.field}
                      feedback={fieldFeedback}
                    />
                    {!customer && (
                      <AddressForm
                        value={address}
                        onChange={setAddress}
                        section="optional"
                        errorField={error?.field}
                        feedback={fieldFeedback}
                      />
                    )}
                  </div>
                </div>
              </div>
            </div>
          </fieldset>
          {customer && (
            <section className={styles.editAddressNotice}>
              <div>
                <h3>Thông tin địa chỉ được quản lý riêng</h3>
                <p className={styles.drawerHelp}>
                  Thay đổi hồ sơ không cập nhật thông tin người nhận hoặc địa
                  chỉ đã lưu.
                </p>
              </div>
            </section>
          )}
          {(reconciling || mutation.phase === "blocked") && (
            <ReconcileNotice
              disabled={
                mutation.phase === "reconciling" ||
                (reconciling &&
                  mutation.phase === "idle" &&
                  settlement?.outcome !== "error")
              }
              onRetry={() => {
                if (mutation.canRetryRead) mutation.retryReconciliation();
                else refresh();
              }}
              isUnresolved={mutation.isUnresolved}
              canRecover={
                mutation.canResolveUnresolved &&
                !reconciling &&
                !recoveryPending
              }
              onDiscard={() => void completeRecovery("discard")}
              onAcknowledge={() => void completeRecovery("acknowledged")}
            />
          )}
          {recoveryError && <p role="alert">{recoveryError}</p>}
          <div id="customer-field-error">
            {!serverErrors && <Feedback error={mutation.error} />}
          </div>
        </div>
        <footer className={styles.drawerFooter}>
          <Button
            variant="secondary"
            disabled={!mutation.canClose}
            onClick={onClose}
          >
            Hủy
          </Button>
          <Button variant="emphasis" type="submit" disabled={submitDisabled}>
            {mutation.isWriting ? submitCopy.writing : submitCopy.idle}
          </Button>
        </footer>
      </form>
    </DrawerFrame>
  );
}
export function AddressDrawer({
  id,
  address,
  onClose,
  onSaved,
  refresh,
  onDenied,
  reconciling = false,
  settlement,
  writeBlocked = false,
  onUnresolved,
  onResolved,
}: {
  id: string;
  address?: Address;
  onClose: () => void;
  onSaved: () => void;
  refresh: () => void;
  onDenied: () => void;
  reconciling?: boolean;
  settlement?: SettlementTarget;
  writeBlocked?: boolean;
  onUnresolved?: () => void;
  onResolved?: () => void;
}) {
  const [baseline] = useState(address);
  const [draft, setDraft] = useState<AddressDraft>(() =>
    address
      ? {
          label: address.label ?? "",
          recipientName: address.recipientName,
          recipientPhone: address.recipientPhone,
          countryCode: address.countryCode,
          addressText: address.addressText,
        }
      : emptyAddress(),
  );
  const mutation = useCustomerMutation(
    settlement ?? refresh,
    onDenied,
    onUnresolved,
  );
  return (
    <DrawerFrame
      title={address ? "Sửa địa chỉ" : "Thêm địa chỉ"}
      description={
        address?.isDefault
          ? "Địa chỉ mặc định · Cập nhật thông tin người nhận."
          : "Thông tin người nhận và địa chỉ giao hàng."
      }
      icon={<MapPin size={19} />}
      busy={!mutation.canClose}
      onClose={onClose}
      address
    >
      <form
        aria-busy={mutation.isWriting || mutation.isReconciling}
        onSubmit={(e) => {
          e.preventDefault();
          if (reconciling || writeBlocked || !mutation.canWrite) return;
          void mutation.run(
            () =>
              address
                ? customerApi.patchAddress(
                    id,
                    address.id,
                    addressPayload(draft, baseline!),
                  )
                : customerApi.add(id, addressPayload(draft)),
            onSaved,
          );
        }}
      >
        <div className={styles.drawerBody} data-customer-form-body>
          <fieldset
            disabled={!mutation.canWrite || reconciling || writeBlocked}
            className={styles.fieldset}
          >
            <AddressForm
              value={draft}
              onChange={setDraft}
              edit={!!address}
              errorField={mutation.error?.field}
            />
          </fieldset>
          {(reconciling || mutation.phase === "blocked") && (
            <ReconcileNotice
              disabled={
                mutation.phase === "reconciling" ||
                (reconciling &&
                  mutation.phase === "idle" &&
                  settlement?.outcome !== "error")
              }
              onRetry={() => {
                if (mutation.canRetryRead) mutation.retryReconciliation();
                else refresh();
              }}
              isUnresolved={mutation.isUnresolved}
              canRecover={mutation.canResolveUnresolved && !reconciling}
              onDiscard={() => {
                if (mutation.resolveUnresolved("discard")) onResolved?.();
              }}
              onAcknowledge={() => {
                if (!mutation.resolveUnresolved("acknowledged")) return;
                onResolved?.();
                onSaved();
              }}
            />
          )}
          <div id="customer-field-error">
            <Feedback error={mutation.error} />
          </div>
        </div>
        <footer className={styles.drawerFooter}>
          <Button
            variant="secondary"
            disabled={!mutation.canClose}
            onClick={onClose}
          >
            Hủy
          </Button>
          <Button
            variant="emphasis"
            type="submit"
            disabled={!mutation.canWrite || reconciling || writeBlocked}
          >
            {mutation.isWriting ? "Đang lưu…" : "Lưu địa chỉ"}
          </Button>
        </footer>
      </form>
    </DrawerFrame>
  );
}
