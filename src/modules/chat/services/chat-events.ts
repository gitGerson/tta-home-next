import { EventEmitter } from "node:events";
import type { ChatRealtimeEvent } from "../types";

type ChatEventEnvelope = {
  targetUserIds: number[];
  event: ChatRealtimeEvent;
};

type Listener = (event: ChatRealtimeEvent) => void;

const globalForChatEvents = globalThis as unknown as {
  __chatEmitter?: EventEmitter;
};

function getEmitter(): EventEmitter {
  if (!globalForChatEvents.__chatEmitter) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(500);
    globalForChatEvents.__chatEmitter = emitter;
  }
  return globalForChatEvents.__chatEmitter;
}

function userChannel(userId: number): string {
  return `user:${userId}`;
}

/**
 * Publish a chat realtime event to specific authenticated users.
 * Uses a process-local EventEmitter so SSE works instantly out of the box
 * without requiring an external broker or custom server.
 */
export function publishChatEvent(
  targetUserIds: number[],
  event: ChatRealtimeEvent
): void {
  const uniqueIds = Array.from(new Set(targetUserIds));
  const emitter = getEmitter();
  for (const userId of uniqueIds) {
    emitter.emit(userChannel(userId), event);
  }
}

/**
 * Subscribe to chat realtime events for a single authenticated user.
 * Returns an unsubscribe function to clean up when the SSE stream closes.
 */
export function subscribeUserChatEvents(
  userId: number,
  listener: Listener
): () => void {
  const emitter = getEmitter();
  const channel = userChannel(userId);
  emitter.on(channel, listener);
  return () => {
    emitter.off(channel, listener);
  };
}

export type { ChatEventEnvelope };
