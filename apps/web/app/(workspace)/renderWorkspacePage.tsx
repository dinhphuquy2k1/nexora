import type { ReactNode } from "react";
import type { SessionUser } from "../../lib/api/session.ts";
import { getWorkspaceSessionOrRedirect } from "../../lib/auth/workspace-session.ts";
import { WorkspaceUnavailable } from "./WorkspaceUnavailable.tsx";
import styles from "./workspace-layout.module.css";

export async function renderWorkspacePage(
  render: (user: SessionUser) => ReactNode,
): Promise<ReactNode> {
  const session = await getWorkspaceSessionOrRedirect();

  if (session.status === "unavailable") {
    return (
      <div className={styles.unavailableInline}>
        <WorkspaceUnavailable />
      </div>
    );
  }

  return render(session.user);
}
