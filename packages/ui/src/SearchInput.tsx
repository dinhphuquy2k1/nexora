import type { ReactNode } from "react";
import { Button, TextInput, type TextInputProps } from "./Controls";
import styles from "./Controls.module.css";

type SearchClearAction = {
  label: string;
  icon: ReactNode;
  onClick: () => void;
};
export type SearchInputProps = Omit<
  TextInputProps,
  "value" | "defaultValue"
> & {
  value: string;
  leadingIcon: ReactNode;
  density?: "standard" | "compact";
  wrapperClassName?: string;
  clearAction?: SearchClearAction;
};

/** Native controlled composition; features retain query, label and clear ownership. */
export function SearchInput({
  value,
  size = "default",
  type = "search",
  density = "standard",
  wrapperClassName = "",
  className = "",
  leadingIcon,
  clearAction,
  disabled,
  readOnly,
  ...inputProps
}: SearchInputProps) {
  const hasCustomClear = Boolean(clearAction);
  const canClear = hasCustomClear && value.length > 0 && !disabled && !readOnly;
  return (
    <div
      data-size={size}
      data-density={density}
      data-custom-clear={hasCustomClear}
      className={`${styles.size} ${styles.searchField} ${wrapperClassName}`.trim()}
    >
      <span aria-hidden="true" className={styles.searchLeadingIcon}>
        {leadingIcon}
      </span>
      <TextInput
        {...inputProps}
        type={type}
        size={size}
        value={value}
        disabled={disabled}
        readOnly={readOnly}
        className={`${styles.searchFieldInput} ${className}`.trim()}
      />
      {canClear && clearAction && (
        <Button
          type="button"
          size={size}
          variant="ghost"
          icon
          pressEffect="none"
          aria-label={clearAction.label}
          title={clearAction.label}
          className={styles.searchClearAction}
          onClick={clearAction.onClick}
        >
          <span aria-hidden="true">{clearAction.icon}</span>
        </Button>
      )}
    </div>
  );
}
