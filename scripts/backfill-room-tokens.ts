/**
 * One-off backfill: update `conversation_rooms.session_token` values to
 * 3 distinct lowercase letters + last 4 digits of customer phone (e.g. "kmp6789").
 *
 * Idempotent: rooms already matching /^[a-z]{3}\d{4}$/ with 3 distinct letters
 * are left untouched.
 *
 * Usage:
 *   pnpm exec tsx scripts/backfill-room-tokens.ts
 *   pnpm exec tsx scripts/backfill-room-tokens.ts --dry-run
 */
import "dotenv/config";
import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const TOKEN_LETTERS = "abcdefghijklmnopqrstuvwxyz";
const TOKEN_RE = /^[a-z]{3}\d{4}$/;

function isValidNewToken(token: string): boolean {
  if (!TOKEN_RE.test(token)) return false;
  return new Set(token.slice(0, 3)).size === 3;
}

function generateToken(phoneOrId?: string | null): string {
  const pool = TOKEN_LETTERS.split("");
  let letters = "";
  for (let i = 0; i < 3; i++) {
    const idx = crypto.randomInt(0, pool.length);
    letters += pool[idx];
    pool.splice(idx, 1);
  }

  const digits = (phoneOrId || "").replace(/\D/g, "");
  const suffix =
    digits.length >= 4
      ? digits.slice(-4)
      : String(crypto.randomInt(0, 10000)).padStart(4, "0");

  return `${letters}${suffix}`;
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const rooms = await prisma.conversationRoom.findMany({
    select: {
      id: true,
      sessionToken: true,
      customerIdentity: {
        select: { phoneNumber: true, accountUniqId: true },
      },
    },
  });

  const usedTokens = new Set(rooms.map((r) => r.sessionToken));
  const toUpdate = rooms.filter((r) => !isValidNewToken(r.sessionToken));

  console.log(
    `[backfill-room-tokens] Found ${rooms.length} room(s); ${toUpdate.length} need updating.`
  );

  if (dryRun || toUpdate.length === 0) {
    return;
  }

  let updatedCount = 0;
  for (const room of toUpdate) {
    const phoneSource =
      room.customerIdentity?.phoneNumber || room.customerIdentity?.accountUniqId;
    let nextToken = generateToken(phoneSource);
    for (let attempt = 0; attempt < 30 && usedTokens.has(nextToken); attempt++) {
      nextToken = generateToken(phoneSource);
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
