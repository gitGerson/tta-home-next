import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const SUPER_ADMIN = "super_admin";
const PERMISSION_CACHE_TTL_MS = 60_000;

/**
 * Fixed agent scopes -> any of these permissions grants a subscription.
 * Keep in sync with PERMISSIONS in src/modules/rbac/constants.ts.
 */
const STATIC_SCOPE_PERMISSIONS = {
  "conversations:list": ["conversations.read", "conversations.read_all"],
  "tickets:list": ["tickets.read", "tickets.manage"],
  "forms:list": ["forms.read", "forms.manage"],
  "forms:templates": ["forms.read", "forms.manage"],
  "canned_responses:list": ["canned_responses.read", "canned_responses.manage"],
  "chatbot:list": ["chatbot.read", "chatbot.manage"],
  "dashboard:metrics": ["reports.read"],
};

/**
 * Prefixed agent scopes (`<prefix><id>`) -> permissions.
 */
const PREFIX_SCOPE_PERMISSIONS = [
  { prefix: "ticket:", permissions: ["tickets.read", "tickets.manage"] },
  { prefix: "chatbot:flow:", permissions: ["chatbot.read", "chatbot.manage"] },
];

const CUSTOMER_TICKETS_SCOPE = /^customer:[^:]+:tickets$/;

/**
 * Load (and cache on the socket for a short TTL) the agent's permission set.
 * Mirrors src/lib/access.ts: super_admin implicitly holds every permission.
 * @returns {Promise<{ superAdmin: boolean, permissions: Set<string> }>}
 */
export async function loadAgentAccess(ws) {
  const cached = ws?.agentAccess;
  if (cached && Date.now() - cached.loadedAt < PERMISSION_CACHE_TTL_MS) {
    return cached;
  }

  const userId = Number(ws?.user?.userId);
  if (!Number.isInteger(userId)) {
    return { superAdmin: false, permissions: new Set(), loadedAt: Date.now() };
  }

  const userRoles = await prisma.userRole.findMany({
    where: { userId },
    include: {
      role: {
        select: {
          name: true,
          rolePermissions: { select: { permission: { select: { name: true } } } },
        },
      },
    },
  });

  const permissions = new Set();
  let superAdmin = false;
  for (const ur of userRoles) {
    if (ur.role.name === SUPER_ADMIN) superAdmin = true;
    for (const rp of ur.role.rolePermissions) permissions.add(rp.permission.name);
  }

  const access = { superAdmin, permissions, loadedAt: Date.now() };
  if (ws) ws.agentAccess = access;
  return access;
}

/**
 * Revocation state for an agent JWT: account active flag + current token version.
 * @param {number} userId
 * @returns {Promise<{ isActive: boolean, tokenVersion: number } | null>}
 */
export async function loadAgentIdentity(userId) {
  if (!Number.isInteger(userId)) return null;
  try {
    return await prisma.user.findUnique({
      where: { id: userId },
      select: { isActive: true, tokenVersion: true },
    });
  } catch (err) {
    console.error("[WS Identity Lookup Error]", err);
    return null;
  }
}

function hasAny(access, required) {
  if (access.superAdmin) return true;
  return required.some((p) => access.permissions.has(p));
}

/**
 * Scope authorization guard for WebSocket subscriptions.
 * - Agent scopes require an authenticated agent JWT plus the matching permission.
 * - `user:<id>` requires the same authenticated user.
 * - `session:<id>`: agents need conversations.read_all, or conversations.read
 *   and to be the assignee; customers need the room token of that session.
 * - Unknown scopes are denied.
 *
 * @param {object} ws - WebSocket client connection state
 * @param {string} scope - Topic scope to subscribe to
 * @param {string|null} [messageToken] - Optional customer room token from the subscribe payload
 * @param {{ loadAccess?: Function, findSession?: Function }} [deps] - Test seams
 * @returns {Promise<boolean>}
 */
export async function isAuthorizedForScope(ws, scope, messageToken, deps = {}) {
  if (!scope || typeof scope !== "string" || scope.length > 200) return false;

  const loadAccess = deps.loadAccess || loadAgentAccess;
  const findSession =
    deps.findSession ||
    ((where) =>
      prisma.conversationSession.findFirst({
        where,
        select: { id: true, assignedAgentId: true },
      }));

  try {
    // 1. User-specific notifications scope (user:<userId>)
    if (scope.startsWith("user:")) {
      const targetUserId = scope.slice("user:".length);
      return Boolean(ws?.user && String(ws.user.userId) === String(targetUserId));
    }

    // 2. Conversation session scope (session:<sessionId>)
    if (scope.startsWith("session:")) {
      const sessionId = scope.slice("session:".length).trim();
      if (!sessionId) return false;

      if (ws?.user) {
        const access = await loadAccess(ws);
        if (hasAny(access, ["conversations.read_all"])) return true;
        if (!hasAny(access, ["conversations.read"])) return false;
        const session = await findSession({ id: sessionId });
        return Boolean(session && String(session.assignedAgentId) === String(ws.user.userId));
      }

      const token = messageToken || ws?.customerToken;
      if (!token || typeof token !== "string") return false;
      const session = await findSession({ id: sessionId, room: { sessionToken: token } });
      return Boolean(session);
    }

    // Everything below is agent-only
    if (!ws?.user) return false;
    const access = await loadAccess(ws);

    const staticPermissions = STATIC_SCOPE_PERMISSIONS[scope];
    if (staticPermissions) return hasAny(access, staticPermissions);

    for (const entry of PREFIX_SCOPE_PERMISSIONS) {
      if (scope.startsWith(entry.prefix) && scope.length > entry.prefix.length) {
        return hasAny(access, entry.permissions);
      }
    }

    if (CUSTOMER_TICKETS_SCOPE.test(scope)) {
      return hasAny(access, ["tickets.read", "tickets.manage"]);
    }

    // Unknown scopes are denied
    return false;
  } catch (err) {
    console.error("[WS Scope Auth Error]", err);
    return false;
  }
}
