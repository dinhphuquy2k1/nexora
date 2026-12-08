import { getWorkspaceSessionOrRedirect } from "../../../../lib/auth/workspace-session.ts";
import { WorkspaceUnavailable } from "../../WorkspaceUnavailable.tsx";
import styles from "../../workspace-layout.module.css";
import { RetailPackageListPage } from "../../../../features/retail-packages/RetailPackageListPage.tsx";

/** Protected read-only Retail presentation; the feature owns browser GET state. */
export default async function RetailPackagesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    for (const item of Array.isArray(value) ? value : [value])
      if (item !== undefined) params.append(key, item);
  }
  const session = await getWorkspaceSessionOrRedirect();
  if (session.status === "unavailable") {
    return (
      <div className={styles.unavailableInline}>
        <WorkspaceUnavailable />
      </div>
    );
  }

  return (
    <RetailPackageListPage
      key={session.user.id}
      initialSearch={"?" + params.toString()}
    />
  );
}
