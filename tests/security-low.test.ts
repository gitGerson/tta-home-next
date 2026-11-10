import assert from "node:assert";
import { test } from "node:test";
import { getClientIp, checkRateLimit, resetRateLimit } from "../src/infrastructure/redis/rate-limiter";
import nextConfig from "../next.config";

console.log("--- Starting Low Security Vulnerabilities Test Suite ---");

// ==============================================================================
// 1. getClientIp extraction logic
// ==============================================================================
test("getClientIp: trusts forwarded IP only via the trusted proxy peer", () => {
  // Client-supplied headers without a trusted peer are ignored (spoof-proof)
  const spoofed = new Headers({
    "x-forwarded-for": "203.0.113.195, 70.41.3.18",
    "x-real-ip": "198.51.100.42",
    "cf-connecting-ip": "192.0.2.1",
  });
  assert.strictEqual(getClientIp(spoofed), "unknown");

  // Request relayed by Nginx (trusted peer) with X-Real-IP from CF-Connecting-IP
  const viaProxy = new Headers({
    "x-tta-peer-ip": "127.0.0.1",
    "x-real-ip": "198.51.100.42",
    "x-forwarded-for": "203.0.113.195",
  });
  assert.strictEqual(getClientIp(viaProxy), "198.51.100.42");

  // Direct (untrusted) peer: its own address is used
  const direct = new Headers({ "x-tta-peer-ip": "203.0.113.7", "x-real-ip": "1.1.1.1" });
  assert.strictEqual(getClientIp(direct), "203.0.113.7");

  // Fallback
  assert.strictEqual(getClientIp(new Headers()), "unknown");
  assert.strictEqual(getClientIp(null), "unknown");
});

// ==============================================================================
// 2. checkRateLimit unit tests
// ==============================================================================
test("checkRateLimit: tracks hits, enforces threshold, and resets", async () => {
  const testKey = `test_low_${Date.now()}`;
  const limit = 3;
  const windowSeconds = 10;

  // Clean initial state
  await resetRateLimit(testKey);

  // Request 1: Allowed
  const res1 = await checkRateLimit({ key: testKey, limit, windowSeconds });
  assert.strictEqual(res1.success, true);
  assert.strictEqual(res1.totalHits, 1);
  assert.strictEqual(res1.remaining, 2);
  assert.ok(res1.resetSeconds > 0 && res1.resetSeconds <= windowSeconds);

  // Request 2: Allowed
  const res2 = await checkRateLimit({ key: testKey, limit, windowSeconds });
  assert.strictEqual(res2.success, true);
  assert.strictEqual(res2.totalHits, 2);
  assert.strictEqual(res2.remaining, 1);

  // Request 3: Allowed (at limit)
  const res3 = await checkRateLimit({ key: testKey, limit, windowSeconds });
  assert.strictEqual(res3.success, true);
  assert.strictEqual(res3.totalHits, 3);
  assert.strictEqual(res3.remaining, 0);

  // Request 4: Blocked (exceeded limit)
  const res4 = await checkRateLimit({ key: testKey, limit, windowSeconds });
  assert.strictEqual(res4.success, false);
  assert.strictEqual(res4.totalHits, 4);
  assert.strictEqual(res4.remaining, 0);
  assert.ok(res4.resetSeconds > 0);

  // Cleanup
  await resetRateLimit(testKey);
  const resAfterReset = await checkRateLimit({ key: testKey, limit, windowSeconds });
  assert.strictEqual(resAfterReset.success, true);
  assert.strictEqual(resAfterReset.totalHits, 1);

  await resetRateLimit(testKey);
});

// ==============================================================================
// 3. Upload Route Rate Limiter Integration
// ==============================================================================
test("Upload Route: returns HTTP 429 when rate limit is exceeded", async () => {
  const { POST } = await import("../app/api/conversations/upload/route");

  const clientIp = `198.51.100.${Math.floor(Math.random() * 200) + 10}`;
  const rateLimitKey = `upload:${clientIp}`;

  // Prime Redis to exceed limit of 20
  await resetRateLimit(rateLimitKey);
  for (let i = 0; i < 20; i++) {
    await checkRateLimit({ key: rateLimitKey, limit: 20, windowSeconds: 60 });
  }

  // 21st request should be rejected with 429
  const req = new Request("http://localhost:3000/api/conversations/upload", {
    method: "POST",
    headers: {
      // As relayed by Nginx: trusted peer + real client IP
      "x-tta-peer-ip": "127.0.0.1",
      "x-real-ip": clientIp,
    },
  });

  const res = await POST(req);
  assert.strictEqual(res.status, 429, "Upload route must return HTTP 429 when rate limited");

  const retryAfter = res.headers.get("Retry-After");
  assert.ok(retryAfter, "Must include Retry-After header");
  assert.ok(Number(retryAfter) > 0, "Retry-After must be positive number of seconds");

  const body = await res.json();
  assert.strictEqual(body.success, false);
  assert.match(body.error, /terlalu banyak permintaan/i);

  await resetRateLimit(rateLimitKey);
});

// ==============================================================================
// 4. Global HTTP Security Headers in next.config.ts
// ==============================================================================
test("next.config.ts: includes essential global browser security headers", async () => {
  assert.ok(typeof nextConfig.headers === "function", "nextConfig must define headers()");

  const headersConfig = await nextConfig.headers();
  assert.ok(Array.isArray(headersConfig), "headers() must return an array");

  const globalRule = headersConfig.find((rule: { source: string }) => rule.source === "/:path*");
  assert.ok(globalRule, "Must have a rule targeting /:path*");

  const headerMap = new Map<string, string>();
  for (const h of globalRule.headers) {
    headerMap.set(h.key.toLowerCase(), h.value);
  }

  assert.strictEqual(headerMap.get("x-content-type-options"), "nosniff");
  assert.strictEqual(headerMap.get("x-frame-options"), "SAMEORIGIN");
  assert.strictEqual(headerMap.get("referrer-policy"), "strict-origin-when-cross-origin");
  assert.ok(headerMap.has("permissions-policy"));

  // Disconnect Redis so test runner terminates cleanly
  const { cacheRedis } = await import("../src/infrastructure/redis/client");
  cacheRedis.disconnect();
});

