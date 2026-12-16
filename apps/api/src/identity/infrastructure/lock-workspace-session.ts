import type { Prisma } from "@nexora/database";
import { UserStatus } from "../domain/user-policy";

export async function lockWorkspaceSession(
  tx: Prisma.TransactionClient,
  actor: { userId: string; sessionId: string },
): Promise<boolean> {
  // Serialize authorization with logout, disablement and MFA enrollment under the user lock.
  const [user] = await tx.$queryRaw<{ status: string }[]>`
    SELECT status
    FROM users
    WHERE id = ${actor.userId}::uuid
    FOR UPDATE
  `;
  if (!user || user.status !== UserStatus.ACTIVE) return false;
  // Evaluate expiry after obtaining the actor lock, including any time spent waiting.
  const [session] = await tx.$queryRaw<{ id: string }[]>`
    SELECT id
    FROM sessions
    WHERE id = ${actor.sessionId}::uuid
      AND user_id = ${actor.userId}::uuid
      AND expires_at > clock_timestamp()
  `;
  return session !== undefined;
}
