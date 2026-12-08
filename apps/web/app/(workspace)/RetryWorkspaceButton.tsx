"use client";

import { Button } from "@nexora/ui";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import styles from "./workspace-layout.module.css";

export function RetryWorkspaceButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <Button
      className={styles.retryButton}
      type="button"
      variant="secondary"
      disabled={pending}
      aria-busy={pending}
      onClick={() => startTransition(() => router.refresh())}
    >
      {pending ? "Đang thử lại…" : "Thử lại"}
    </Button>
  );
}
