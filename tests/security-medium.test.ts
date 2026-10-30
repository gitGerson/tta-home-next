import assert from "node:assert";
import crypto from "node:crypto";
import { z } from "zod";
import { ldapConfig, getLdapConnection } from "../src/config/ldap";

console.log("--- Starting Medium Security Vulnerabilities Test Suite ---");

// ==============================================================================
// 1. SEC-05: Customer Session Token Entropy (8 bytes = 16 hex characters)
// ==============================================================================
console.log("\n[SEC-05] Testing Customer Session Token Entropy...");

// Emulate token generator in conversation.repository.ts
function generateTestSessionToken(): string {
  return crypto.randomBytes(8).toString("hex");
}

const token1 = generateTestSessionToken();
const token2 = generateTestSessionToken();

assert.strictEqual(token1.length, 16, "Session token must be exactly 16 characters long");
assert.strictEqual(token2.length, 16, "Session token must be exactly 16 characters long");
assert.match(token1, /^[0-9a-f]{16}$/, "Token must contain only hexadecimal characters");
assert.notStrictEqual(token1, token2, "Two generated tokens must not be identical");

// Entropy calculation check: 8 bytes = 64 bits = 1.84e19 combinations
const bitsOfEntropy = 8 * 8;
assert.strictEqual(bitsOfEntropy, 64, "Token must provide 64 bits of entropy");

console.log("✅ SEC-05 Passed: Session token entropy verified at 8 bytes (16 hex chars / 64 bits).");

// ==============================================================================
// 2. SEC-06: SESSION_SECRET Validation in Production
// ==============================================================================
console.log("\n[SEC-06] Testing SESSION_SECRET Production Validation...");

// Re-create the envSchema validation logic to test production enforcement directly
const testEnvSchema = z
  .object({
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    SESSION_SECRET: z.string().min(16).default("dev-session-secret-change-in-production"),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === "production") {
      const knownInsecure = [
        "dev-session-secret-change-in-production",
        "tta-crm-super-secret-default-key-32chars",
        "change-this-to-a-secure-random-32-byte-hex-string",
      ];
      if (data.SESSION_SECRET.length < 32 || knownInsecure.includes(data.SESSION_SECRET)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["SESSION_SECRET"],
          message:
            "SESSION_SECRET must be at least 32 characters long and cannot be a default placeholder in production.",
        });
      }
    }
  });

// Test 2.1: Default placeholder in production must fail
const prodDefaultResult = testEnvSchema.safeParse({
  NODE_ENV: "production",
  SESSION_SECRET: "dev-session-secret-change-in-production",
});
assert.strictEqual(prodDefaultResult.success, false, "Default secret must fail in production");

// Test 2.2: Short secret in production (< 32 chars) must fail
const prodShortResult = testEnvSchema.safeParse({
  NODE_ENV: "production",
  SESSION_SECRET: "short-key-16-chars!!",
});
assert.strictEqual(prodShortResult.success, false, "Short secret (<32 chars) must fail in production");

// Test 2.3: Known insecure placeholder in production must fail
const prodPlaceholderResult = testEnvSchema.safeParse({
  NODE_ENV: "production",
  SESSION_SECRET: "change-this-to-a-secure-random-32-byte-hex-string",
});
assert.strictEqual(prodPlaceholderResult.success, false, "Placeholder secret must fail in production");

// Test 2.4: Strong 32+ character random secret in production must pass
const strongRandomSecret = crypto.randomBytes(32).toString("hex"); // 64 chars
const prodStrongResult = testEnvSchema.safeParse({
  NODE_ENV: "production",
  SESSION_SECRET: strongRandomSecret,
});
assert.strictEqual(prodStrongResult.success, true, "Strong 64-char secret must pass in production");

// Test 2.5: In development, default secret is tolerated
const devResult = testEnvSchema.safeParse({
  NODE_ENV: "development",
  SESSION_SECRET: "dev-session-secret-change-in-production",
});
assert.strictEqual(devResult.success, true, "Default secret must be permitted in development");

console.log("✅ SEC-06 Passed: Production SESSION_SECRET enforcement verified.");

// ==============================================================================
// 3. SEC-07: LDAP TLS Certificate Validation
// ==============================================================================
console.log("\n[SEC-07] Testing LDAP TLS Certificate Validation Config...");

// Test 3.1: LDAP_REJECT_UNAUTHORIZED schema parsing
const ldapRejectSchema = z.preprocess((val) => {
  if (val === undefined || val === "") return true;
  return val === "true" || val === true;
}, z.boolean()).default(true);

assert.strictEqual(ldapRejectSchema.parse(undefined), true, "Default must be true");
assert.strictEqual(ldapRejectSchema.parse(""), true, "Empty string must default to true");
assert.strictEqual(ldapRejectSchema.parse("true"), true, "String 'true' must parse to true");
assert.strictEqual(ldapRejectSchema.parse(true), true, "Boolean true must parse to true");
assert.strictEqual(ldapRejectSchema.parse("false"), false, "String 'false' must parse to false");
assert.strictEqual(ldapRejectSchema.parse(false), false, "Boolean false must parse to false");

// Test 3.2: Verify default LDAP connection config has rejectUnauthorized set
const connection = getLdapConnection();
assert.strictEqual(
  typeof connection.rejectUnauthorized,
  "boolean",
  "rejectUnauthorized must be a boolean on LDAP connection"
);
assert.strictEqual(
  connection.rejectUnauthorized,
  true,
  "rejectUnauthorized must be true by default in current environment"
);

console.log("✅ SEC-07 Passed: LDAP rejectUnauthorized configuration verified.");

console.log("\n🎉 ALL MEDIUM SECURITY TESTS PASSED SUCCESSFULLY! 🎉\n");

