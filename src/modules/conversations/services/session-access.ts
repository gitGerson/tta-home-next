import { ForbiddenError, getUserPermissions } from "@/lib/access";
import { PERMISSIONS } from "@/modules/rbac/constants";

/**
 * Permission snapshot for an agent acting on conversation sessions.
 * Loaded once per request to avoid repeated RBAC lookups.
 */
export interface SessionActorContext {
  userId: number;
  canRead: boolean;
  canReadAll: boolean;
  canReply: boolean;
  canResolve: boolean;
}

/**
 * "view"  – read messages / mark as read.
 * "act"   – reply, resolve, transfer.
 */
export type SessionAccessMode = "view" | "act";

export async function getSessionActorContext(userId: number): Promise<SessionActorContext> {
  const permissions = new Set(await getUserPermissions(userId));
  return {
    userId,
    canRead: permissions.has(PERMISSIONS.CONVERSATIONS_READ),
    canReadAll: permissions.has(PERMISSIONS.CONVERSATIONS_READ_ALL),
    canReply: permissions.has(PERMISSIONS.CONVERSATIONS_REPLY),
    canResolve: permissions.has(PERMISSIONS.CONVERSATIONS_RESOLVE),
  };
}

/**
 * Object-level authorization for a conversation session.
 *
 * - Assigned session: the assignee, or any holder of `conversations.read_all`.
 * - Unassigned session (QUEUED / BOT / no agent): only `conversations.read_all`
 *   holders (supervisor takeover). Regular agents receive work via round-robin.
 */
export function assertSessionActor(params: {
  session: { assignedAgentId: number | null };
  ctx: SessionActorContext;
  mode: SessionAccessMode;
}): void {
  const { session, ctx } = params;

  if (ctx.canReadAll) return;

  if (session.assignedAgentId === null) {
    throw new ForbiddenError(
      "Forbidden. This conversation is not assigned to you. It will be routed automatically."
    );
  }

  if (session.assignedAgentId !== ctx.userId) {
    throw new ForbiddenError("Forbidden. You can only act on conversations assigned to you.");
  }
}
