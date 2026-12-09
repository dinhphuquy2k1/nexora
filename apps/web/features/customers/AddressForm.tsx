import { useId, useState } from "react";
import { Button, TextInput, Textarea } from "@nexora/ui";
import { CustomerInputLimits } from "@nexora/shared";
import type { AddressDraft } from "./types.ts";
import {
  CustomerFieldFeedback,
  type CreateFieldFeedback,
} from "./CustomerFieldFeedback.tsx";
import styles from "./customers.module.css";

const addressLabels = ["Nhà riêng", "Cửa hàng", "Kho hàng", "Văn phòng"];

export function AddressLabelField({
  value,
  onChange,
  feedback,
  errorField,
  presets = false,
}: {
  value: string;
  onChange: (s: string) => void;
  feedback?: CreateFieldFeedback;
  errorField?: string;
  presets?: boolean;
}) {
  const [custom, setCustom] = useState(
    () => !!value && !addressLabels.includes(value),
  );
  const input = (
    <CustomerFieldFeedback name="label" feedback={feedback}>
      {(errorId) => (
        <label>
          {presets ? "Nhãn địa chỉ khác" : "Nhãn địa chỉ"}
          <TextInput
            name="label"
            maxLength={CustomerInputLimits.ADDRESS_LABEL}
            placeholder={presets ? "Nhập nhãn địa chỉ..." : undefined}
            value={value}
            onChange={(e) => {
              if (presets) setCustom(true);
              onChange(e.target.value);
            }}
            aria-invalid={
              !!errorId || (presets && errorField === "label") || undefined
            }
            aria-describedby={
              errorId ??
              (presets && errorField === "label"
                ? "customer-field-error"
                : undefined)
            }
          />
        </label>
      )}
    </CustomerFieldFeedback>
  );
  return (
    <div>
      {presets ? (
        <p className={styles.fieldLabel}>
          Nhãn địa chỉ <span className={styles.optionalMark}>(tùy chọn)</span>
        </p>
      ) : (
        input
      )}
      <div
        className={styles.chips}
        role={presets ? "group" : undefined}
        aria-label={presets ? "Nhãn địa chỉ" : undefined}
      >
        {addressLabels.map((label) => {
          const selected = (!presets || !custom) && value === label;
          return (
            <Button
              key={label}
              variant={selected ? "emphasis" : "secondary"}
              aria-pressed={selected}
              onClick={() => {
                if (presets) setCustom(false);
                onChange(selected ? "" : label);
              }}
            >
              {label}
            </Button>
          );
        })}
        {presets && (
          <Button
            variant={custom ? "emphasis" : "secondary"}
            aria-pressed={custom}
            onClick={() => {
              setCustom(!custom);
              onChange("");
            }}
          >
            Khác
          </Button>
        )}
      </div>
      {presets &&
        (custom || feedback?.errors.label || errorField === "label") && (
          <div className={styles.customLabel}>{input}</div>
        )}
    </div>
  );
}

export function AddressForm({
  value,
  onChange,
  edit = false,
  section = "standalone",
  errorField,
  feedback,
}: {
  value: AddressDraft;
  onChange: (v: AddressDraft) => void;
  edit?: boolean;
  section?: "standalone" | "initial" | "optional";
  errorField?: string;
  feedback?: CreateFieldFeedback;
}) {
  const change = (field: keyof AddressDraft, v: string) => {
    feedback?.onEdit(field);
    onChange({ ...value, [field]: v });
  };
  const optional = section === "optional";
  const standalone = section === "standalone";
  const addressHelpId = useId();
  const description = (field: string, errorId?: string) =>
    errorId ?? (errorField === field ? "customer-field-error" : undefined);
  const fullAddress = (
    <CustomerFieldFeedback name="addressText" feedback={feedback}>
      {(errorId) => (
        <label>
          {standalone ? (
            "Địa chỉ nhận hàng *"
          ) : (
            <span>
              Địa chỉ đầy đủ{" "}
              <span className={styles.requiredMark} aria-hidden="true">
                *
              </span>
            </span>
          )}
          <Textarea
            name="addressText"
            required
            maxLength={CustomerInputLimits.ADDRESS_TEXT}
            placeholder={
              standalone
                ? undefined
                : "Số nhà, đường, phường/xã, tỉnh/thành phố..."
            }
            value={value.addressText}
            onChange={(e) => change("addressText", e.target.value)}
            aria-invalid={!!errorId || errorField === "addressText"}
            aria-describedby={
              description("addressText", errorId) ??
              (standalone ? undefined : addressHelpId)
            }
          />
        </label>
      )}
    </CustomerFieldFeedback>
  );
  if (section === "initial") {
    return (
      <div className={styles.fields}>
        <input type="hidden" name="countryCode" value={value.countryCode} />
        {feedback?.errors.countryCode && (
          <CustomerFieldFeedback name="countryCode" feedback={feedback}>
            {() => null}
          </CustomerFieldFeedback>
        )}
        {fullAddress}
        <p className={styles.drawerHelp} id={addressHelpId}>
          Địa chỉ đầu tiên sẽ được đặt làm mặc định.
        </p>
      </div>
    );
  }

  return (
    <div className={styles.fields}>
      <AddressLabelField
        value={value.label}
        onChange={(v) => change("label", v)}
        feedback={feedback}
        errorField={errorField}
        presets={optional}
      />
      <div className={styles.fieldPair}>
        {(
          [
            {
              name: "recipientName",
              label: "Tên người nhận",
              max: CustomerInputLimits.RECIPIENT_NAME,
              placeholder: "Nguyễn Văn A",
            },
            {
              name: "recipientPhone",
              label: optional ? "SĐT người nhận" : "Điện thoại người nhận",
              max: CustomerInputLimits.PHONE_RAW,
              placeholder: "0912 345 678",
            },
          ] as const
        ).map((f) => (
          <CustomerFieldFeedback key={f.name} name={f.name} feedback={feedback}>
            {(errorId) => (
              <label>
                {optional ? (
                  <span>
                    {f.label}{" "}
                    <span className={styles.optionalMark}>(tùy chọn)</span>
                  </span>
                ) : (
                  f.label
                )}
                <TextInput
                  name={f.name}
                  maxLength={f.max}
                  required={edit}
                  placeholder={optional ? f.placeholder : undefined}
                  value={value[f.name]}
                  onChange={(e) => change(f.name, e.target.value)}
                  aria-invalid={!!errorId || errorField === f.name}
                  aria-describedby={description(f.name, errorId)}
                />
              </label>
            )}
          </CustomerFieldFeedback>
        ))}
      </div>
      {standalone && (
        <CustomerFieldFeedback name="countryCode" feedback={feedback}>
          {(errorId) => (
            <label>
              Mã quốc gia ISO (VN)
              <TextInput
                name="countryCode"
                maxLength={CustomerInputLimits.COUNTRY_CODE}
                required
                value={value.countryCode}
                onChange={(e) => change("countryCode", e.target.value)}
                aria-invalid={!!errorId || errorField === "countryCode"}
                aria-describedby={errorId}
              />
            </label>
          )}
        </CustomerFieldFeedback>
      )}
      {!edit && (
        <p className={optional ? styles.drawerHelp : styles.muted}>
          {optional
            ? "Để trống để dùng thông tin tương ứng của khách hàng."
            : "Bỏ trống người nhận để dùng tên và điện thoại khách hàng."}
        </p>
      )}
      {standalone && fullAddress}
    </div>
  );
}
