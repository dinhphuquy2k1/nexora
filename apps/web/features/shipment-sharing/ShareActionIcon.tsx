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
