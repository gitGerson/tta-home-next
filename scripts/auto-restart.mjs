import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

function findRestartScript() {
  // 1. Explicit environment variable
  if (process.env.AUTO_RESTART_SCRIPT) {
    return process.env.AUTO_RESTART_SCRIPT;
  }

  const scriptsDir = "/www/server/nodejs/vhost/scripts";
  if (!fs.existsSync(scriptsDir)) {
    return null;
  }

  // 2. Known default candidates for CRM
  const candidates = [
    path.join(scriptsDir, "auto_restart_dev_crm.sh"),
    path.join(scriptsDir, "auto_restart_crm.sh"),
    path.join(scriptsDir, "dev_tta_crm.sh"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  // 3. Search for matching script based on directory name or project keywords
  try {
    const files = fs.readdirSync(scriptsDir);
    // Prefer matching current folder name (e.g. dev-tta-crm-core)
    const currentFolder = path.basename(process.cwd()).toLowerCase();
    const folderMatch = files.find(
      (f) =>
        f.startsWith("auto_restart_") &&
        f.toLowerCase().includes(currentFolder) &&
        f.endsWith(".sh")
    );
    if (folderMatch) {
      return path.join(scriptsDir, folderMatch);
    }

    // Keyword match (crm / tta)
    const keywordMatch = files.find(
      (f) =>
        f.startsWith("auto_restart_") &&
        (f.toLowerCase().includes("crm") || f.toLowerCase().includes("tta")) &&
        f.endsWith(".sh")
    );
    if (keywordMatch) {
      return path.join(scriptsDir, keywordMatch);
    }
  } catch {
    // Non-blocking
  }

  return null;
}

if (process.platform === "linux") {
  try {
    console.log("> Setting permissions for .next directory (chown www:www & chmod 775)...");
    execSync("chown -R www:www .next 2>/dev/null || true", { stdio: "inherit" });
    execSync("chmod -R 775 .next 2>/dev/null || true", { stdio: "inherit" });
  } catch {
    // Non-blocking fallback
  }

  const scriptPath = findRestartScript();

  if (scriptPath && fs.existsSync(scriptPath)) {
    console.log(`> Executing auto restart script: ${scriptPath}`);
    try {
      execSync(`bash ${scriptPath}`, { stdio: "inherit" });
      console.log(`> Successfully restarted Node service via ${scriptPath}`);
    } catch (err) {
      console.error(`Failed to execute ${scriptPath}:`, err.message);
    }
  } else {
    console.log(
      "> Notice: No auto_restart_*.sh script found in /www/server/nodejs/vhost/scripts/."
    );
    console.log(
      "> You can restart the service via aaPanel Website -> Node project, or set AUTO_RESTART_SCRIPT in .env."
    );
  }
} else {
  console.log(`> Local environment (${process.platform}): skipping auto-restart script.`);
}
