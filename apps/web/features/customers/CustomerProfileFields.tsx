import { Check } from "lucide-react";
import { TextInput, Textarea } from "@nexora/ui";
import {
  CustomerInputLimits,
  CustomerStatus,
  CustomerStatusLabelsVi,
} from "@nexora/shared";
import type { ProfileDraft } from "./types.ts";
import {
  CustomerFieldFeedback,
  type CreateFieldFeedback,
} from "./CustomerFieldFeedback.tsx";
import styles from "./customers.module.css";

const identityFields = [
  {
    name: "name",
    label: "Họ và tên",
    max: CustomerInputLimits.NAME,
    placeholder: "Nguyễn Thị Lan",
    required: true,
  },
  {
    name: "phone",
    label: "Số điện thoại",
    max: CustomerInputLimits.PHONE_RAW,
    placeholder: "0988 123 456",
    required: true,
  },
] as const;
const emailField = {
  name: "email",
  label: "Email",
  max: CustomerInputLimits.EMAIL,
  placeholder: "ten@example.com",
  required: false,
} as const;

export function CustomerProfileFields({
  value,
  onChange,
  edit = false,
  optional = false,
  errorField,
  feedback,
}: {
  value: ProfileDraft;
  onChange: (v: ProfileDraft) => void;
  edit?: boolean;
  optional?: boolean;
  errorField?: string;
  feedback?: CreateFieldFeedback;
}) {
  const change = (field: keyof ProfileDraft, v: string) => {
    if (field !== "status") feedback?.onEdit(field);
    onChange({ ...value, [field]: v });
  };
  return (
    <div className={styles.fields}>
      {(optional ? [emailField] : identityFields).map((f) => (
        <CustomerFieldFeedback key={f.name} name={f.name} feedback={feedback}>
          {(errorId) => (
            <label>
              <span>
                {f.label}{" "}
                {f.required ? (
                  <span className={styles.requiredMark} aria-hidden="true">
                    *
                  </span>
                ) : (
                  <span className={styles.optionalMark}>(tùy chọn)</span>
                )}
              </span>
              <TextInput
                name={f.name}
                type={f.name === "email" ? "email" : "text"}
                maxLength={f.max}
                required={f.required}
                placeholder={f.placeholder}
                value={value[f.name]}
                onChange={(e) => change(f.name, e.target.value)}
                aria-invalid={!!errorId || errorField === f.name}
                aria-describedby={
                  errorId ??
                  (errorField === f.name ? "customer-field-error" : undefined)
                }
              />
            </label>
          )}
        </CustomerFieldFeedback>
      ))}
      {optional && (
        <CustomerFieldFeedback name="note" feedback={feedback}>
          {(errorId) => (
            <label>
              <span>
                Ghi chú <span className={styles.optionalMark}>(tùy chọn)</span>
              </span>
              <Textarea
                name="note"
                maxLength={CustomerInputLimits.NOTE}
                placeholder="Ghi chú về khách hàng..."
                value={value.note}
                onChange={(e) => change("note", e.target.value)}
                aria-invalid={!!errorId || errorField === "note"}
                aria-describedby={
                  errorId ??
                  (errorField === "note" ? "customer-field-error" : undefined)
                }
              />
            </label>
          )}
        </CustomerFieldFeedback>
      )}
      {edit && !optional && (
        <fieldset
          className={styles.statusField}
          aria-describedby={
            errorField === "status" ? "customer-field-error" : undefined
          }
        >
          <legend>Trạng thái khách hàng</legend>
          <div className={styles.statusOptions}>
            {Object.values(CustomerStatus).map((code) => (
              <label
                className={styles.statusOption}
                data-active={code === CustomerStatus.ACTIVE}
                key={code}
              >
                <input
                  className={styles.srOnly}
                  type="radio"
                  name="status"
                  value={code}
                  checked={value.status === code}
                  onChange={() => change("status", code)}
                  aria-invalid={errorField === "status" || undefined}
                />
                <span className={styles.statusDot} aria-hidden="true" />
                {CustomerStatusLabelsVi[code]}
                {value.status === code && (
                  <Check size={14} aria-hidden="true" />
                )}
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  );
}
