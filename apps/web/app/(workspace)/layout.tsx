import type { ReactNode } from "react";
import { AppShell } from "../../components/app-shell/AppShell.tsx";
import { getWorkspaceSessionOrRedirect } from "../../lib/auth/workspace-session.ts";
import { WorkspaceUnavailable } from "./WorkspaceUnavailable.tsx";
import styles from "./workspace-layout.module.css";

export const dynamic = "force-dynamic";

interface WorkspaceLayoutProps {
  children: ReactNode;
}

export default async function WorkspaceLayout({
  children,
}: WorkspaceLayoutProps) {
  const session = await getWorkspaceSessionOrRedirect();

  if (session.status === "unavailable") {
    return (
      <main className={styles.unavailableContainer}>
        <WorkspaceUnavailable />
      </main>
    );
  }

  return <AppShell user={session.user}>{children}</AppShell>;
}
