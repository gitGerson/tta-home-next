/**
 * Redis -> WebSocket relay logic, extracted from server.mjs so it can be unit-tested.
 *
 * Control events (never forwarded to browsers):
 * - SESSION_ACCESS_CHANGED: re-authorize every agent subscribed to the
 *   session scope (e.g. after a transfer) and drop the ones that lost access.
 * - AUTH_SESSION_REVOKED: close every socket of the user (disabled account or
 *   "sign out all devices").
 */

export const SESSION_ACCESS_CHANGED = "conversation.session.access_changed";
export const AUTH_SESSION_REVOKED = "auth.session.revoked";
export const WS_CLOSE_SESSION_REVOKED = 4401;

const OPEN = 1; // WebSocket.OPEN

function safeSend(ws, data) {
  if (ws.readyState === OPEN) {
    try {
      ws.send(data);
    } catch {
      // ignore broken sockets; heartbeat cleans them up
    }
  }
}

/**
 * @param {object} params
 * @param {object} params.event - Parsed RealtimeEvent
 * @param {Map<string, Set<any>>} params.topicSubscriptions - scope -> sockets
 * @param {Iterable<any>} params.clients - all connected sockets
 * @param {(scope: string, ws: any) => void} params.removeFromScope
 * @param {(ws: any, scope: string) => Promise<boolean>} params.authorize
 * @returns {Promise<{ forwarded: number, revoked: number, closed: number }>}
 */
export async function dispatchRealtimeEvent({
  event,
  topicSubscriptions,
  clients,
  removeFromScope,
  authorize,
}) {
  const result = { forwarded: 0, revoked: 0, closed: 0 };
  if (!event || typeof event !== "object") return result;
  const scope = event.scope;

  if (event.type === AUTH_SESSION_REVOKED) {
    const userId = String(event.payload?.userId ?? "");
    if (!userId) return result;
    for (const ws of clients) {
      if (ws.userId !== null && ws.userId !== undefined && String(ws.userId) === userId) {
        try {
          ws.close(WS_CLOSE_SESSION_REVOKED, "session_revoked");
        } catch {
          // ignore
        }
        result.closed++;
      }
    }
    return result;
  }

  if (!scope) return result;
  const subscribers = topicSubscriptions.get(scope);
  if (!subscribers || subscribers.size === 0) return result;

  if (event.type === SESSION_ACCESS_CHANGED) {
    // Copy: removeFromScope mutates the set
    for (const ws of [...subscribers]) {
      if (!ws.user) continue; // customer sockets are bound by room token, unaffected
      ws.agentAccess = undefined; // force fresh permission lookup
      let allowed = false;
      try {
        allowed = await authorize(ws, scope);
      } catch {
        allowed = false;
      }
      if (!allowed) {
        removeFromScope(scope, ws);
        safeSend(ws, JSON.stringify({ type: "unsubscribed", scope, reason: "access_revoked" }));
        result.revoked++;
      }
    }
    return result;
  }

  const outgoing = JSON.stringify({ type: "event", event });
  for (const ws of subscribers) {
    if (ws.readyState === OPEN) {
      safeSend(ws, outgoing);
      result.forwarded++;
    }
  }
  return result;
}
