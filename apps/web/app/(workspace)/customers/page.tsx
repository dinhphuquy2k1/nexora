import { CustomerListPage } from "../../../features/customers/CustomerListPage.tsx";
import { renderWorkspacePage } from "../renderWorkspacePage.tsx";
export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams))
    for (const item of Array.isArray(value) ? value : [value])
      if (item !== undefined) params.append(key, item);
  return renderWorkspacePage((user) => (
    <CustomerListPage
      key={user.id}
      ownerId={user.id}
      initialSearch={"?" + params.toString()}
    />
  ));
}
