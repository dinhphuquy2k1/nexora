import { Button } from "@nexora/ui";
import { LoaderCircle, Share2 } from "lucide-react";
import styles from "./sharing.module.css";

export function ShareActionIcon({
  preparing,
  size,
}: {
  preparing: boolean;
  size?: number;
}) {
  const Icon = preparing ? LoaderCircle : Share2;
  return (
    <Icon
      aria-hidden="true"
      size={size}
      className={preparing ? styles.preparingIcon : undefined}
    />
  );
}

export function SharePreparationStatus({ onCancel }: { onCancel: () => void }) {
  return (
    <div className={styles.preparationStatus}>
      <span aria-hidden="true">Đang chuẩn bị dữ liệu chia sẻ.</span>
      <Button variant="secondary" onClick={onCancel}>
        Hủy chuẩn bị chia sẻ
      </Button>
    </div>
  );
}
