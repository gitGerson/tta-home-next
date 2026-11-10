import { isIP } from "node:net";
import { cacheRedis } from "@/infrastructure/redis/client";
import { env } from "@/lib/env";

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

/** Header stamped by server.mjs with the real TCP peer (client values are discarded). */
export const PEER_IP_HEADER = "x-tta-peer-ip";
export const UNKNOWN_CLIENT_IP = "unknown";

type HeaderSource = Headers | Request | { get(name: string): string | null } | null | undefined;

function toHeaders(source: HeaderSource): { get(name: string): string | null } | null {
  if (!source) return null;
  if ("headers" in source && typeof (source as Request).headers?.get === "function") {
    return (source as Request).headers;
  }
  return source as { get(name: string): string | null };
}

function normalizeIp(value: string | null | undefined): string | null {
  if (!value) return null;
  let ip = value.split(",")[0].trim();
  if (ip.startsWith("::ffff:")) ip = ip.slice(7);
  return isIP(ip) ? ip : null;
}

function trustedProxies(): Set<string> {
  return new Set(
    env.TRUSTED_PROXY_IPS.split(",")
      .map((s) => normalizeIp(s))
      .filter((s): s is string => Boolean(s))
  );
}

/**
 * Resolve the client IP without trusting client-controlled headers.
 *
 * - The TCP peer comes from `x-tta-peer-ip`, set by server.mjs (never by clients).
 * - Only when that peer is a trusted proxy (Nginx) do we read CLIENT_IP_HEADER
 *   (default `x-real-ip`), which Nginx sets from Cloudflare's CF-Connecting-IP.
 * - The left-most X-Forwarded-For value is never used.
 * - Without a peer header (tests, `next dev` without the custom server) all
 *   requests share the "unknown" bucket.
 */
export function getClientIp(source?: HeaderSource): string {
  const headers = toHeaders(source);
  if (!headers) return UNKNOWN_CLIENT_IP;

  const peer = normalizeIp(headers.get(PEER_IP_HEADER));
  if (!peer) return UNKNOWN_CLIENT_IP;

  if (trustedProxies().has(peer)) {
    const forwarded = normalizeIp(headers.get(env.CLIENT_IP_HEADER));
    if (forwarded) return forwarded;
  }

  return peer;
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
