import { RetryWorkspaceButton } from "./RetryWorkspaceButton.tsx";
import styles from "./workspace-layout.module.css";

export function WorkspaceUnavailable() {
  return (
    <div className={styles.unavailableCard} role="alert">
      <div className={styles.warningIcon} aria-hidden="true">
        !
      </div>
      <h1 className={styles.unavailableTitle}>Dịch vụ không khả dụng</h1>
      <p className={styles.unavailableMessage}>
        Không thể xác thực phiên làm việc do hệ thống máy chủ tạm thời không
        phản hồi.
      </p>
      <RetryWorkspaceButton />
    </div>
  );
}
