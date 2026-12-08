import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCachedServerSession } from "../api/session.ts";
import { sanitizeReturnUrl } from "./sanitize.ts";

export async function getWorkspaceSessionOrRedirect() {
  const cookieStore = await cookies();
  const session = await getCachedServerSession(
    cookieStore.get("nexora_session")?.value,
  );

  if (session.status === "unauthenticated") {
    const requestHeaders = await headers();
    const returnPath = sanitizeReturnUrl(requestHeaders.get("x-pathname"));
    redirect(
      returnPath === "/"
        ? "/login"
        : `/login?from=${encodeURIComponent(returnPath)}`,
    );
  }

  return session;
}
