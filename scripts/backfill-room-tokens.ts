/**
 * One-off backfill: replace legacy hex `conversation_rooms.session_token`
 * values with 6-character uppercase alphanumeric tokens (e.g. "HUA1K8").
 *
 * Idempotent: rooms already matching /^[0-9A-Z]{6}$/ are left untouched.
 *
 * Usage:
 *   pnpm exec tsx scripts/backfill-room-tokens.ts
 *   pnpm exec tsx scripts/backfill-room-tokens.ts --dry-run
 */
import "dotenv/config";
import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const TOKEN_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const TOKEN_LENGTH = 6;
const SHORT_TOKEN_RE = /^[0-9A-Z]{6}$/;

function generateToken(): string {
  let token = "";
  for (let i = 0; i < TOKEN_LENGTH; i++) {
    token += TOKEN_ALPHABET[crypto.randomInt(0, TOKEN_ALPHABET.length)];
  }
  return token;
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const rooms = await prisma.conversationRoom.findMany({
    select: { id: true, sessionToken: true },
  });

  const usedTokens = new Set(rooms.map((r) => r.sessionToken));
  const toUpdate = rooms.filter((r) => !SHORT_TOKEN_RE.test(r.sessionToken));

  console.log(
    `[backfill-room-tokens] Found ${rooms.length} room(s); ${toUpdate.length} need updating.`
  );

  if (dryRun || toUpdate.length === 0) {
    return;
  }

  let updatedCount = 0;
  for (const room of toUpdate) {
    let nextToken = generateToken();
    for (let attempt = 0; attempt < 20 && usedTokens.has(nextToken); attempt++) {
      nextToken = generateToken();
    }
    if (usedTokens.has(nextToken)) {
      throw new Error(`Could not allocate a unique token for room ${room.id}`);
    }

    usedTokens.add(nextToken);
    await prisma.conversationRoom.update({
      where: { id: room.id },
      data: { sessionToken: nextToken },
    });
    updatedCount++;
  }

  console.log(`[backfill-room-tokens] Updated ${updatedCount} room(s).`);
}

main()
  .catch((err) => {
    console.error("[backfill-room-tokens] Error:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
