import { RetailPackageListPage } from "../../../../features/retail-packages/RetailPackageListPage.tsx";
import { renderWorkspacePage } from "../../renderWorkspacePage.tsx";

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
  return renderWorkspacePage((user) => (
    <RetailPackageListPage
      key={user.id}
      initialSearch={"?" + params.toString()}
    />
  ));
}
