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

