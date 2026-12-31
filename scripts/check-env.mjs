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

// --- Database ---------------------------------------------------------------
if (!isSet("DATABASE_URL") && !isSet("DB_HOST")) {
  errors.push("Database is not configured (DB_* or DATABASE_URL).");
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
