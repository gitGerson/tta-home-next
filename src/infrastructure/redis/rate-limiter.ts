import { cacheRedis } from "@/infrastructure/redis/client";

export interface RateLimitOptions {
  key: string;
  limit: number;
  windowSeconds: number;
}

export interface RateLimitResult {
  success: boolean;
  remaining: number;
  resetSeconds: number;
  totalHits: number;
}

/**
 * Extract client IP address from standard proxy headers
 */
export function getClientIp(
  headersLike?: Headers | Request | { get(name: string): string | null } | null
): string {
  if (!headersLike) return "127.0.0.1";

  const headers =
    "headers" in headersLike && typeof (headersLike as Request).headers?.get === "function"
      ? (headersLike as Request).headers
      : (headersLike as Headers);

  const forwardedFor = headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0].trim();
    if (firstIp) return firstIp;
  }

  const realIp = headers.get("x-real-ip");
  if (realIp && realIp.trim()) return realIp.trim();

  const cfConnectingIp = headers.get("cf-connecting-ip");
  if (cfConnectingIp && cfConnectingIp.trim()) return cfConnectingIp.trim();

  return "127.0.0.1";
}
/**
 * Check and increment rate limit for a given key using Redis.
 * Runs in one MULTI so a counter key can never be left without a TTL.
 * Fails open (allows request) if Redis is temporarily unreachable.
 */
export async function checkRateLimit(options: RateLimitOptions): Promise<RateLimitResult> {
  const { key, limit, windowSeconds } = options;
  const redisKey = `ratelimit:${key}`;

  try {
    // SET NX EX creates the window with its TTL atomically (works on Redis < 7),
    // then INCR counts the hit — all in one MULTI round trip.
    const results = await cacheRedis
      .multi()
      .set(redisKey, "0", "EX", windowSeconds, "NX")
      .incr(redisKey)
      .ttl(redisKey)
      .exec();

    const count = Number(results?.[1]?.[1] ?? 0);
    const ttl = Number(results?.[2]?.[1] ?? -1);
    const resetSeconds = ttl > 0 ? ttl : windowSeconds;

    return {
      success: count <= limit,
      remaining: Math.max(0, limit - count),
      resetSeconds,
      totalHits: count,
    };
  } catch (error) {
    console.warn(`[RateLimiter] Redis rate limiting unavailable, failing open for key ${key}:`, error);
    return {
      success: true,
      remaining: 1,
      resetSeconds: 0,
      totalHits: 0,
    };
  }
}

/**
 * Reset rate limit counter (useful for unit tests or manual admin unblocking)
 */
export async function resetRateLimit(key: string): Promise<void> {
  try {
    await cacheRedis.del(`ratelimit:${key}`);
  } catch {
    // Gracefully ignore cleanup failure
  }
}
