import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const secret = crypto.randomBytes(32).toString("hex");

const args = process.argv.slice(2);
const shouldUpdateEnv =
  args.includes("--set") || args.includes("-s") || args.includes("--write");

const envPath = path.resolve(process.cwd(), ".env");

if (shouldUpdateEnv && fs.existsSync(envPath)) {
  let content = fs.readFileSync(envPath, "utf-8");
  if (/^SESSION_SECRET=.*$/m.test(content)) {
    content = content.replace(/^SESSION_SECRET=.*$/m, `SESSION_SECRET=${secret}`);
  } else {
    content += `\nSESSION_SECRET=${secret}\n`;
  }
  fs.writeFileSync(envPath, content, "utf-8");
  console.log("\x1b[32m✔ Successfully updated SESSION_SECRET in .env\x1b[0m");
  console.log(`SESSION_SECRET=${secret}`);
} else {
  console.log("\n\x1b[36mGenerated Session Secret (32 bytes / 256-bit entropy):\x1b[0m");
  console.log(`\x1b[32m${secret}\x1b[0m\n`);
  console.log("Add this to your .env file:");
  console.log(`  SESSION_SECRET=${secret}\n`);
  console.log("Or automatically update your .env file by running:");
  console.log("  \x1b[33mpnpm run secret:generate -- --set\x1b[0m\n");
}

