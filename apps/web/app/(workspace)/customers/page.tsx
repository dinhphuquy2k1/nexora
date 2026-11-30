import { cookies } from "next/headers";
import { getCachedServerSession } from "../../../lib/api/session.ts";
import { CustomerListPage } from "../../../features/customers/CustomerListPage.tsx";
export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams))
    for (const item of Array.isArray(value) ? value : [value])
      if (item !== undefined) params.append(key, item);
  const session = await getCachedServerSession(
    (await cookies()).get("nexora_session")?.value,
  );
  if (session.status !== "authenticated") return null; // Parent layout owns redirect/unavailable rendering.
  return (
    <CustomerListPage
      key={session.user.id}
      ownerId={session.user.id}
      initialSearch={"?" + params.toString()}
    />
  );
}
