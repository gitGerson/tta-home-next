import { z } from "zod";

/**
 * Standard Realtime Event Envelope per docs/ARCHITECTURE.md Section 7.2
 */
export interface RealtimeEvent<T = unknown> {
  eventId: string; // Unique event ID for deduplication
  type: string; // Generic event name, e.g. "conversation.message_created"
  scope: string; // Authorized subscription scope, e.g. "room:cuid"
  entityId?: string;
  revision: number; // Monotonic per entity/scope for ordering & gap detection
  occurredAt: string; // ISO 8601 timestamp
  operationId?: string; // Correlates originating mutation
  payload: T; // Validated, minimal, authorized data
}

export const realtimeEventSchema = z.object({
  eventId: z.string().min(1),
  type: z.string().min(1),
  scope: z.string().min(1),
  entityId: z.string().optional(),
  revision: z.number().int().nonnegative(),
  occurredAt: z.string().datetime(),
  operationId: z.string().optional(),
  payload: z.unknown(),
});

// Client -> Server Messages
export type ClientMessage =
  | { action: "subscribe"; scope: string; token?: string }
  | { action: "unsubscribe"; scope: string }
  | { action: "ping" };

// Server -> Client Messages
export type ServerMessage<T = unknown> =
  | { type: "event"; event: RealtimeEvent<T> }
  | { type: "subscribed"; scope: string }
  | { type: "unsubscribed"; scope: string; reason?: "access_revoked" }
  | { type: "pong" }
  | { type: "error"; message: string; code?: string };

