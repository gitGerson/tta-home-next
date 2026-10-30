import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/**
 * Scope authorization guard for WebSocket subscriptions
 * - Internal CRM scopes require authenticated agent JWT (ws.user)
 * - User-specific scopes require matching authenticated userId
 * - Customer session scopes require matching customer sessionToken
 *
 * @param {object} ws - WebSocket client connection state
 * @param {string} scope - Topic scope to subscribe to
 * @param {string|null} [messageToken] - Optional session token sent in subscribe payload
 * @returns {Promise<boolean>}
 */
export async function isAuthorizedForScope(ws, scope, messageToken) {
  if (!scope || typeof scope !== "string") return false;

  // 1. Agent-only internal CRM scopes
  const agentScopes = [
    "conversations:list",
    "tickets:list",
    "forms:templates",
    "dashboard:metrics",
  ];
  if (agentScopes.includes(scope)) {
    return Boolean(ws?.user);
  }

  // 2. User-specific notifications scope (user:<userId>)
  if (scope.startsWith("user:")) {
    const targetUserId = scope.split(":")[1];
    return Boolean(ws?.user && String(ws.user.userId) === String(targetUserId));
  }

  // 3. Conversation Session scope (session:<sessionId>)
  if (scope.startsWith("session:")) {
    // Authenticated agents have broad access to conversation sessions
    if (ws?.user) {
      return true;
    }

    // Public / customer socket: verify token against the session's room
    const sessionId = scope.slice("session:".length).trim();
    const token = messageToken || ws?.customerToken;
    if (!sessionId || !token) {
      return false;
    }

    try {
      const session = await prisma.conversationSession.findFirst({
        where: {
          id: sessionId,
          room: {
            sessionToken: token,
          },
        },
        select: { id: true },
      });
      return Boolean(session);
    } catch (err) {
      console.error("[WS Scope Auth Error]", err);
      return false;
    }
  }

  // All other undefined or internal scopes require agent authentication
  return Boolean(ws?.user);
}

