/**
 * Build preflight: fail fast on configuration that would break or weaken a
 * deployed environment, before migrations run or the app is restarted.
 *
 * Strict mode (errors abort the build) when APP_ENV is production/staging or
 * NODE_ENV=production; otherwise problems are only printed as warnings.
 *
 *   node scripts/check-env.mjs            # mode from APP_ENV / NODE_ENV
 *   node scripts/check-env.mjs --strict   # force strict
 */
import fs from "node:fs";
import dotenv from "dotenv";

for (const file of [".env.local", ".env"]) {
  if (fs.existsSync(file)) dotenv.config({ path: file, override: false });
}

const env = process.env;
const appEnv = (env.APP_ENV || "").toLowerCase();
const strict =
  process.argv.includes("--strict") ||
  env.NODE_ENV === "production" ||
  ["production", "prod", "staging", "stg"].includes(appEnv);

const errors = [];
const warnings = [];
const isSet = (key) => typeof env[key] === "string" && env[key].trim().length > 0;

// --- Session secret (mirrors src/lib/env.ts production rule) ----------------
const insecureSecrets = [
  "dev-session-secret-change-in-production",
  "tta-crm-super-secret-default-key-32chars",
  "change-this-to-a-secure-random-32-byte-hex-string",
];
if (!isSet("SESSION_SECRET") || env.SESSION_SECRET.length < 32 || insecureSecrets.includes(env.SESSION_SECRET)) {
  errors.push("SESSION_SECRET must be >= 32 chars and not a placeholder (run `pnpm secret:generate`).");
}

// --- Customer domain (optional) ---------------------------------------------
if (isSet("CUSTOMER_APP_URL")) {
  let customerUrl = null;
  try {
    customerUrl = new URL(env.CUSTOMER_APP_URL.trim());
  } catch {
    errors.push("CUSTOMER_APP_URL is not a valid URL (e.g. https://chat.tongtji.com).");
  }
  if (customerUrl) {
    if (customerUrl.protocol !== "https:") {
      errors.push("CUSTOMER_APP_URL must use https:// in deployed environments.");
    }
    let appHost = null;
    try {
      appHost = new URL((env.APP_URL || "").trim()).hostname;
    } catch {
      // APP_URL validated by the app at runtime
    }
    if (appHost && appHost === customerUrl.hostname) {
      warnings.push("CUSTOMER_APP_URL has the same host as APP_URL; the separate customer domain is disabled.");
    }
  }
}

// --- Database ---------------------------------------------------------------
if (!isSet("DATABASE_URL") && !isSet("DB_HOST")) {
  errors.push("Database is not configured (DB_* or DATABASE_URL).");
}

// --- Webhook authentication -------------------------------------------------
if (!isSet("QONTAK_WEBHOOK_TOKEN")) {
  errors.push("QONTAK_WEBHOOK_TOKEN is required; the Qontak webhook rejects all calls in production without it.");
}
// --- HOME Work Order integration (out of MVP; off by default) -------------
if ((env.HOME_INTEGRATION_ENABLED || "").toLowerCase() === "true") {
  for (const key of ["HOME_API_KEY", "HOME_API_BASE_URL", "HOME_WEBHOOK_SECRET"]) {
    if (!isSet(key)) errors.push(`${key} is required when HOME_INTEGRATION_ENABLED=true.`);
  }
  if (env.HOME_MOCK === "true") {
    errors.push("HOME_MOCK=true must not be combined with an enabled HOME integration in deployed environments.");
  }
}

// --- External integrations --------------------------------------------------
if (!isSet("AWS_ACCESS_KEY_ID") || !isSet("AWS_SECRET_ACCESS_KEY") || !isSet("AWS_BUCKET")) {
  errors.push("S3 storage is not configured (AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY / AWS_BUCKET).");
}

// --- LDAP -------------------------------------------------------------------
if (env.LDAP_REJECT_UNAUTHORIZED === "false") {
  warnings.push("LDAP_REJECT_UNAUTHORIZED=false disables LDAP TLS certificate verification.");
}

// --- Report -----------------------------------------------------------------
const label = strict ? "strict" : "lenient";
for (const w of warnings) console.warn(`> [check-env] WARNING: ${w}`);

if (errors.length > 0) {
  for (const e of errors) console[strict ? "error" : "warn"](`> [check-env] ${strict ? "ERROR" : "WARNING"}: ${e}`);
  if (strict) {
    console.error(`> [check-env] ${errors.length} blocking issue(s) in ${appEnv || env.NODE_ENV} (${label}). Build aborted.`);
    process.exit(1);
  }
}

console.log(`> [check-env] Environment preflight passed (${label}, ${warnings.length} warning(s)).`);
