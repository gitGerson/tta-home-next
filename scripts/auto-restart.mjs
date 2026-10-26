import fs from "node:fs";
import { execSync } from "node:child_process";

const restartScript =
  process.env.AUTO_RESTART_SCRIPT ||
  "/www/server/nodejs/vhost/scripts/auto_restart_crm.sh";

if (process.platform === "linux") {
  try {
    console.log("> Setting permissions for .next directory (chown www:www & chmod 775)...");
    execSync("chown -R www:www .next 2>/dev/null || true", { stdio: "inherit" });
    execSync("chmod -R 775 .next 2>/dev/null || true", { stdio: "inherit" });
  } catch {
    // Non-blocking fallback
  }

  if (fs.existsSync(restartScript)) {
    console.log(`> Executing auto restart script: ${restartScript}`);
    try {
      execSync(`bash ${restartScript}`, { stdio: "inherit" });
    } catch (err) {
      console.error(`Failed to execute ${restartScript}:`, err);
      process.exit(1);
    }
  } else {
    // Fallback attempt on Linux
    try {
      console.log(`> Attempting to run: bash ${restartScript}`);
      execSync(`bash ${restartScript}`, { stdio: "inherit" });
    } catch (err) {
      console.warn(`> Notice: Could not run ${restartScript}:`, err.message);
    }
  }
} else {
  console.log(`> Local environment (${process.platform}): skipping ${restartScript}`);
}
