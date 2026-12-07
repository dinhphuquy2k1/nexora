import { Button, TextInput, Textarea } from "@nexora/ui";
import type { AddressDraft } from "./types.ts";
import {
  CustomerFieldFeedback,
  type CreateFieldFeedback,
} from "./CustomerFieldFeedback.tsx";
import styles from "./customers.module.css";
export function AddressLabelField({
  value,
  onChange,
  feedback,
}: {
  value: string;
  onChange: (s: string) => void;
  feedback?: CreateFieldFeedback;
}) {
  return (
    <div>
      <CustomerFieldFeedback name="label" feedback={feedback}>
        {(errorId) => (
          <label>
            Nhãn địa chỉ
            <TextInput
              name="label"
              maxLength={100}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              aria-invalid={errorId ? true : undefined}
              aria-describedby={errorId}
            />
          </label>
        )}
      </CustomerFieldFeedback>
      <div className={styles.chips}>
        {["Nhà riêng", "Cửa hàng", "Kho hàng", "Văn phòng"].map((label) => (
          <Button
            key={label}
            variant={value === label ? "emphasis" : "secondary"}
            aria-pressed={value === label}
            onClick={() => onChange(value === label ? "" : label)}
          >
            {label}
          </Button>
        ))}
      </div>
    </div>
  );
}
export function AddressForm({
  value,
  onChange,
  edit = false,
  createCustomer = false,
  errorField,
  feedback,
}: {
  value: AddressDraft;
  onChange: (v: AddressDraft) => void;
  edit?: boolean;
  createCustomer?: boolean;
  errorField?: string;
  feedback?: CreateFieldFeedback;
}) {
  const change = (field: keyof AddressDraft, v: string) => {
    feedback?.onEdit(field);
    onChange({ ...value, [field]: v });
  };
  return (
    <div className={styles.fields}>
      <AddressLabelField
        value={value.label}
        onChange={(v) => change("label", v)}
        feedback={feedback}
      />
      <div className={styles.fieldPair}>
        {(
          [
            { name: "recipientName", label: "Tên người nhận", max: 200 },
            { name: "recipientPhone", label: "Điện thoại người nhận", max: 64 },
          ] as const
        ).map((f) => (
          <CustomerFieldFeedback key={f.name} name={f.name} feedback={feedback}>
            {(errorId) => (
              <label>
                {f.label}
                <TextInput
                  name={f.name}
                  maxLength={f.max}
                  required={edit}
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
      </div>
      <CustomerFieldFeedback name="countryCode" feedback={feedback}>
        {(errorId) => (
          <label>
            Mã quốc gia ISO (VN)
            <TextInput
              name="countryCode"
              maxLength={2}
              required
              value={value.countryCode}
              onChange={(e) => change("countryCode", e.target.value)}
              aria-invalid={!!errorId || errorField === "countryCode"}
              aria-describedby={errorId}
            />
          </label>
        )}
      </CustomerFieldFeedback>
      {!edit && (
        <p className={styles.muted}>
          {createCustomer
            ? "Bỏ trống tên hoặc điện thoại người nhận để dùng thông tin tương ứng của khách hàng."
            : "Bỏ trống người nhận để dùng tên và điện thoại khách hàng."}
        </p>
      )}
      <CustomerFieldFeedback name="addressText" feedback={feedback}>
        {(errorId) => (
          <label>
            Địa chỉ nhận hàng *
            <Textarea
              name="addressText"
              required
              maxLength={2000}
              value={value.addressText}
              onChange={(e) => change("addressText", e.target.value)}
              aria-invalid={!!errorId || errorField === "addressText"}
              aria-describedby={
                errorId ??
                (errorField === "addressText"
                  ? "customer-field-error"
                  : undefined)
              }
            />
          </label>
        )}
      </CustomerFieldFeedback>
    </div>
  );
}
