import fs from "node:fs";
import path from "node:path";

function parseEnvFile(filePath) {
  const env = {};
  if (!fs.existsSync(filePath)) return env;
  const content = fs.readFileSync(filePath, "utf-8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const match = trimmed.match(/^([^=]+)=(.*)$/);
    if (match) {
      const key = match[1].trim();
      let val = match[2].trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      env[key] = val;
    }
  }
  return env;
}

export function assembleDatabaseUrl() {
  const envFile = fs.existsSync(".env.local") ? ".env.local" : ".env";
  const envPath = path.resolve(process.cwd(), envFile);

  const fileEnv = parseEnvFile(envPath);
  const host = process.env.DB_HOST || fileEnv.DB_HOST || "127.0.0.1";
  const port = process.env.DB_PORT || fileEnv.DB_PORT || "3306";
  const database = process.env.DB_DATABASE || fileEnv.DB_DATABASE || "tta_crm";
  const username = process.env.DB_USERNAME || fileEnv.DB_USERNAME || "root";
  const password = process.env.DB_PASSWORD !== undefined
    ? process.env.DB_PASSWORD
    : (fileEnv.DB_PASSWORD || "");
  const charset = process.env.DB_CHARSET || fileEnv.DB_CHARSET || "utf8mb4";

  const encodedUser = encodeURIComponent(username);
  const encodedPass = password ? `:${encodeURIComponent(password)}` : "";
  const assembledUrl = `mysql://${encodedUser}${encodedPass}@${host}:${port}/${database}?charset=${charset}`;

  process.env.DATABASE_URL = assembledUrl;

  if (fs.existsSync(envPath)) {
    let content = fs.readFileSync(envPath, "utf-8");
    const targetLine = `DATABASE_URL="${assembledUrl}"`;

    if (/^DATABASE_URL=.*$/m.test(content)) {
      content = content.replace(/^DATABASE_URL=.*$/m, targetLine);
    } else {
      content += `\n${targetLine}\n`;
    }
    fs.writeFileSync(envPath, content, "utf-8");
    console.log(`> [DB Service] Synchronized DATABASE_URL in ${envFile} from DB_* variables.`);
  }

  return assembledUrl;
}

assembleDatabaseUrl();

