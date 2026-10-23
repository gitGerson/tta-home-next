import Redis, { type RedisOptions } from "ioredis";
import { env } from "@/lib/env";

function createRedisOptions(customPrefix?: string): RedisOptions {
  return {
    host: env.REDIS_HOST,
    port: env.REDIS_PORT,
    password: env.REDIS_PASSWORD || undefined,
    db: env.REDIS_DB,
    keyPrefix: customPrefix ?? env.REDIS_PREFIX,
    lazyConnect: true,
    maxRetriesPerRequest: null, // Required by BullMQ
    enableReadyCheck: false,
    retryStrategy(times) {
      const delay = Math.min(times * 100, 3000);
      return delay;
    },
  };
}

// Global cache client
const globalForRedis = globalThis as unknown as {
  cacheRedis: Redis | undefined;
};

export const cacheRedis =
  globalForRedis.cacheRedis ?? new Redis(createRedisOptions(env.REDIS_PREFIX));

if (env.NODE_ENV !== "production") {
  globalForRedis.cacheRedis = cacheRedis;
}

// Factory for queue connections (BullMQ needs separate client instances for queue, worker, and subscriber)
export function createQueueRedisConnection(): Redis {
  return new Redis(createRedisOptions(env.QUEUE_REDIS_PREFIX));
}

