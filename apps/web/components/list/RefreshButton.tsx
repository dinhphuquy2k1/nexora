import { Button } from "@nexora/ui";
import { RefreshCw } from "lucide-react";
import styles from "./RefreshButton.module.css";
export type RefreshButtonProps = {
  refreshing: boolean;
  disabled?: boolean;
  onClick: () => void;
  ariaLabel?: string;
  className?: string;
};
export function RefreshButton({
  refreshing,
  disabled = false,
  onClick,
  ariaLabel = "Làm mới",
  className,
}: RefreshButtonProps) {
  return (
    <Button
      type="button"
      variant="secondary"
      className={className}
      disabled={disabled || refreshing}
      aria-busy={refreshing}
      aria-label={ariaLabel}
      onClick={onClick}
    >
      <RefreshCw
        size={16}
        aria-hidden="true"
        className={refreshing ? styles.refreshing : undefined}
      />
      <span>Làm mới</span>
    </Button>
  );
}
