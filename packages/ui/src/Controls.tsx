import type { ComponentPropsWithRef, ReactNode } from "react";
import styles from "./Controls.module.css";
export type ControlSize = "default" | "medium" | "large";
export type ButtonVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "emphasis"
  | "navy"
  | "ghost-on-dark";
type SizeProps = { size?: ControlSize };
export type PressEffect = "scale" | "none";
export type ButtonPresentation = "standard" | "inline" | "compact";
export type CompactButtonSize = "small" | "default" | "touch";
export type InlineButtonTone = "accent" | "accent-strong";
export type CompactButtonTone = "muted" | "subtle" | "success";

type NativeButtonProps = ComponentPropsWithRef<"button">;
type NativeActionProps = Omit<NativeButtonProps, "type"> & { type?: "button" };
type DenseActionProps = NativeActionProps & {
  size?: never;
  variant?: never;
  icon?: never;
  pressEffect?: never;
};
type CompactAccessibleName =
  | { "aria-label": string; "aria-labelledby"?: string }
  | { "aria-label"?: string; "aria-labelledby": string };

export type StandardButtonProps = NativeButtonProps &
  SizeProps & {
    presentation?: "standard";
    variant?: ButtonVariant;
    icon?: boolean;
    pressEffect?: PressEffect;
    compactSize?: never;
    tone?: never;
  };
export type InlineButtonProps = DenseActionProps & {
  presentation: "inline";
  tone?: InlineButtonTone;
  compactSize?: never;
};
export type CompactButtonProps = DenseActionProps &
  CompactAccessibleName & {
    presentation: "compact";
    compactSize?: CompactButtonSize;
    tone?: CompactButtonTone;
  };
export type ButtonProps =
  | StandardButtonProps
  | InlineButtonProps
  | CompactButtonProps;
export type TextInputProps = Omit<ComponentPropsWithRef<"input">, "size"> &
  SizeProps;
export type SelectProps = Omit<ComponentPropsWithRef<"select">, "size"> &
  SizeProps & { picker?: "native" | "accent" };
export type RadioProps = Omit<TextInputProps, "type">;
export type TextareaProps = ComponentPropsWithRef<"textarea"> & SizeProps;
export type CheckboxProps = Omit<TextInputProps, "type"> & {
  appearance?: "default" | "accent" | "accent-strong";
  children?: ReactNode;
};
const BUTTON_VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: "",
  secondary: styles.secondary,
  ghost: styles.ghost,
  emphasis: styles.emphasis,
  navy: styles.navy,
  "ghost-on-dark": styles.ghostOnDark,
};

/** Same presentation for real navigation links; consumers retain native link semantics. */
export function buttonClassName(
  variant: ButtonVariant = "primary",
  icon = false,
  className = "",
  pressEffect: PressEffect = "scale",
) {
  return `${styles.size} ${styles.button} ${BUTTON_VARIANT_CLASS[variant]} ${icon ? styles.icon : ""} ${pressEffect === "none" ? styles.noPress : ""} ${className}`.trim();
}
export function Button({
  presentation,
  className = "",
  type = "button",
  variant = "primary",
  size = "default",
  icon = false,
  pressEffect = "scale",
  compactSize,
  tone,
  ...props
}: ButtonProps) {
  if (presentation === "inline" || presentation === "compact") {
    const compact = presentation === "compact";
    return (
      <button
        {...props}
        type="button"
        data-presentation={presentation}
        data-tone={tone ?? (compact ? "subtle" : "accent")}
        data-compact-size={compact ? (compactSize ?? "default") : undefined}
        className={`${styles.denseAction} ${compact ? styles.compactAction : styles.inlineAction} ${className}`.trim()}
      />
    );
  }

  return (
    <button
      {...props}
      type={type}
      data-presentation={presentation}
      data-size={size}
      data-variant={variant}
      data-press-effect={pressEffect}
      className={buttonClassName(variant, icon, className, pressEffect)}
    />
  );
}
export function TextInput({
  className = "",
  size = "default",
  ...props
}: TextInputProps) {
  return (
    <input
      {...props}
      data-size={size}
      className={`${styles.size} ${styles.input} ${className}`}
    />
  );
}
export function Textarea({
  className = "",
  size = "default",
  rows = 3,
  ...props
}: TextareaProps) {
  return (
    <textarea
      {...props}
      rows={rows}
      data-size={size}
      className={`${styles.size} ${styles.textarea} ${className}`}
    />
  );
}
export function Checkbox({
  children,
  className = "",
  size = "default",
  appearance = "default",
  ...props
}: CheckboxProps) {
  return (
    <label
      data-size={size}
      data-checkbox-appearance={appearance === "default" ? undefined : "accent"}
      data-checkbox-tone={appearance === "accent-strong" ? "strong" : undefined}
      className={`${styles.size} ${styles.checkbox} ${className}`}
    >
      <input {...props} type="checkbox" />
      <span>{children}</span>
    </label>
  );
}
export function Radio({
  children,
  className = "",
  size = "default",
  ...props
}: RadioProps) {
  return (
    <label
      data-size={size}
      className={`${styles.size} ${styles.radio} ${className}`}
    >
      <input {...props} type="radio" />
      <span>{children}</span>
    </label>
  );
}
export function Select({
  picker = "native",
  className = "",
  size = "default",
  ...props
}: SelectProps) {
  return (
    <select
      {...props}
      data-picker={picker === "accent" && !props.multiple ? picker : undefined}
      data-size={size}
      className={`${styles.size} ${styles.input} ${props.multiple ? styles.multiple : ""} ${className}`}
    />
  );
}
