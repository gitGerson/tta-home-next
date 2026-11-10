import { randomUUID } from "node:crypto";
import { cacheRedis } from "@/infrastructure/redis/client";
import type { RealtimeEvent } from "./contracts";

export const REALTIME_REDIS_CHANNEL = "ttacrm:realtime:events";

export async function publishRealtimeEvent<T = unknown>(params: {
  type: string;
  scope: string;
  entityId?: string;
  revision?: number;
  operationId?: string;
  payload: T;
}): Promise<void> {
  const event: RealtimeEvent<T> = {
    eventId: randomUUID(),
    type: params.type,
    scope: params.scope,
    entityId: params.entityId,
    revision: params.revision ?? Date.now(),
    occurredAt: new Date().toISOString(),
    operationId: params.operationId,
    payload: params.payload,
  };

  try {
    if (cacheRedis.status !== "ready" && cacheRedis.status !== "connecting") {
      await cacheRedis.connect();
    }
    await cacheRedis.publish(REALTIME_REDIS_CHANNEL, JSON.stringify(event));
  } catch {
    // Non-blocking fallback when Redis is unavailable in local dev
  }
}

// Control events handled by the gateway (server/realtime-relay.mjs); keep names in sync.
export const SESSION_ACCESS_CHANGED = "conversation.session.access_changed";
export const AUTH_SESSION_REVOKED = "auth.session.revoked";

/**
 * Ask the gateway to re-authorize every agent subscribed to `session:<id>`
 * (e.g. after a transfer) and drop those who lost access. Not delivered to clients.
 */
export function publishSessionAccessChanged(sessionId: string): Promise<void> {
  return publishRealtimeEvent({
    type: SESSION_ACCESS_CHANGED,
    scope: `session:${sessionId}`,
    entityId: sessionId,
    payload: { sessionId },
  });
}

/**
 * Close every open WebSocket of a user (account disabled / signed out everywhere).
 */
export function publishUserSessionsRevoked(userId: number): Promise<void> {
  return publishRealtimeEvent({
    type: AUTH_SESSION_REVOKED,
    scope: `user:${userId}`,
    entityId: String(userId),
    payload: { userId },
  });
}

export const CONVERSATION_LIST_SCOPE = "conversations:list";
export const CONVERSATION_LIST_CHANGED = "conversation.list.changed";

/**
 * Signal that a session in the conversation list changed.
 *
 * `conversations:list` is shared by every agent with conversations.read, so it
 * must never carry message content, assignee or customer data. Clients refetch
 * through the permission-scoped `listConversationsAction`; rich data stays on
 * the per-session `session:<id>` scope.
 */
export function publishConversationListChanged(sessionId: string): Promise<void> {
  return publishRealtimeEvent({
    type: CONVERSATION_LIST_CHANGED,
    scope: CONVERSATION_LIST_SCOPE,
    entityId: sessionId,
    payload: { sessionId },
  });
}

