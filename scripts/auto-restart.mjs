import "dotenv/config";
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

// Target environment passed as argument (e.g. `node scripts/auto-restart.mjs dev` or `stg`)
// or via APP_ENV / NODE_ENV
const rawArg = process.argv[2] || process.env.APP_ENV || "";
const targetEnv = rawArg.trim().toLowerCase();

function findRestartScript(env) {
  // 1. Explicit environment variable override
  if (process.env.AUTO_RESTART_SCRIPT) {
    return process.env.AUTO_RESTART_SCRIPT;
  }

  const scriptsDir = "/www/server/nodejs/vhost/scripts";
  if (!fs.existsSync(scriptsDir)) {
    return null;
  }

  // Determine expected script name based on target environment:
  // - "dev" -> auto_restart_dev_crm.sh
  // - "stg" or "staging" -> auto_restart_stg_crm.sh
  // - default (prod) -> auto_restart_crm.sh
  let expectedScriptName = "auto_restart_tta_crm.sh";
  if (env === "dev" || env === "development") {
    expectedScriptName = "auto_restart_dev_tta_crm.sh";
  } else if (env === "stg" || env === "staging") {
    expectedScriptName = "auto_restart_stg_tta_crm.sh";
  }

  const primaryPath = path.join(scriptsDir, expectedScriptName);
  if (fs.existsSync(primaryPath)) {
    return primaryPath;
  }

  // Fallback checks if exact primary name is not found
  if (env === "dev" || env === "development") {
    const devFallbacks = [
      path.join(scriptsDir, "auto_restart_dev_tta_crm.sh"),
      path.join(scriptsDir, "dev_tta_crm.sh"),
      path.join(scriptsDir, "auto_restart_tta_crm_dev.sh"),
    ];
    for (const f of devFallbacks) {
      if (fs.existsSync(f)) return f;
    }
  } else if (env === "stg" || env === "staging") {
    const stgFallbacks = [
      path.join(scriptsDir, "auto_restart_stg_crm.sh"),
      path.join(scriptsDir, "stg_tta_crm.sh"),
      path.join(scriptsDir, "auto_restart_crm_stg.sh"),
    ];
    for (const f of stgFallbacks) {
      if (fs.existsSync(f)) return f;
    }
  } else {
    const prodFallbacks = [
      path.join(scriptsDir, "auto_restart_crm.sh"),
      path.join(scriptsDir, "auto_restart_prod_crm.sh"),
      path.join(scriptsDir, "tta_crm.sh"),
    ];
    for (const f of prodFallbacks) {
      if (fs.existsSync(f)) return f;
    }
  }

  return primaryPath;
}

if (process.platform === "linux") {
  const scriptsDir = "/www/server/nodejs/vhost/scripts";

  // 1. Automatically fix aaPanel script naming mismatches (e.g. dev_tta_crm.sh vs dev-tta-crm.sh)
  if (fs.existsSync(scriptsDir)) {
    const scriptMappings = [
      { target: "dev-tta-crm.sh", source: "dev_tta_crm.sh" },
      { target: "dev_crm.sh", source: "dev_tta_crm.sh" },
      { target: "auto_restart_crm.sh", source: "auto_restart_dev_crm.sh" },
      { target: "stg-tta-crm.sh", source: "stg_tta_crm.sh" },
      { target: "stg_crm.sh", source: "stg_tta_crm.sh" },
      { target: "auto_restart_stg_crm.sh", source: "auto_restart_stg_tta_crm.sh" },
    ];

    for (const m of scriptMappings) {
      const srcPath = path.join(scriptsDir, m.source);
      const tgtPath = path.join(scriptsDir, m.target);
      if (fs.existsSync(srcPath) && !fs.existsSync(tgtPath)) {
        try {
          execSync(`ln -sf ${srcPath} ${tgtPath}`);
          console.log(`> Automatically symlinked ${m.source} -> ${m.target}`);
        } catch {
          // Non-blocking
        }
      }
    }
  }

  // 2. Set directory permissions
  try {
    console.log("> Setting permissions for .next directory (chown www:www & chmod 775)...");
    execSync("chown -R www:www .next 2>/dev/null || true", { stdio: "inherit" });
    execSync("chmod -R 775 .next 2>/dev/null || true", { stdio: "inherit" });
  } catch {
    // Non-blocking fallback
  }

  // 3. Ensure port is freed from lingering old processes
  const defaultPort = targetEnv === "stg" || targetEnv === "staging" ? 4377 : 4376;
  const port = process.env.PORT || process.env.WS_PORT || process.env.APP_PORT || defaultPort;
  try {
    console.log(`> Freeing port ${port}/tcp if in use...`);
    execSync(`fuser -k ${port}/tcp 2>/dev/null || lsof -ti :${port} | xargs -r kill -9 2>/dev/null || true`);
  } catch {
    // Non-blocking fallback
  }

  const scriptPath = findRestartScript(targetEnv);

  if (scriptPath && fs.existsSync(scriptPath)) {
    console.log(`> Executing auto restart script (${targetEnv || "prod"}): ${scriptPath}`);
    try {
      execSync(`bash ${scriptPath}`, { stdio: "inherit" });
      console.log(`> Successfully restarted Node service via ${scriptPath}`);
    } catch (err) {
      console.error(`Failed to execute ${scriptPath}:`, err.message);
    }
  } else {
    console.log(`> Notice: Expected restart script not found: ${scriptPath}`);
    console.log(
      "> You can restart the service via aaPanel Website -> Node project, or verify script path."
    );
  }
} else {
  console.log(
    `> Local environment (${process.platform}): skipping auto-restart script for target '${targetEnv || "prod"}'.`
  );
}
