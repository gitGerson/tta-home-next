/**
 * Manual concurrency check against a real MySQL (local/staging only).
 * Verifies the locking fixes that unit tests cannot prove:
 *   1. 20 parallel ticket creations  -> 20 distinct, consecutive numbers
 *   2. 10 parallel getOrCreateActiveSession on one room -> exactly 1 session
 *
 * Creates its own throwaway customer/room/tickets and deletes them afterwards.
 * Requires migrations applied (`pnpm prisma:deploy`).
 *
 *   pnpm tsx scripts/verify-concurrency.ts
 */
import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import { ticketRepository } from "../src/modules/tickets/repositories/ticket.repository";
import { conversationRepository } from "../src/modules/conversations/repositories/conversation.repository";

if (process.env.NODE_ENV === "production") {
  console.error("Refusing to run against production.");
  process.exit(1);
}

async function main() {
  const marker = `verify_${Date.now()}`;
  const { customer, room } = await conversationRepository.findOrCreateCustomerRoom({
    channelIntegrationId: "VERIFY_CONCURRENCY",
    accountUniqId: marker,
    name: "Concurrency Check",
  });

  let failures = 0;
  try {
    // 1. Ticket numbers
    const tickets = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        ticketRepository.create({
          customerId: customer.id,
          category: "GENERAL",
          title: `Concurrency check ${i}`,
          formData: {},
          activity: { actorType: "SYSTEM", actorName: "verify-concurrency", action: "CREATED" },
        })
      )
    );
    const numbers = tickets.map((t) => t.ticketNumber).sort();
    const seqs = numbers.map((n) => Number(n.split("-").pop()));
    const distinct = new Set(numbers).size === numbers.length;
    const consecutive = seqs.every((s, i) => i === 0 || s === seqs[i - 1] + 1);
    console.log(`[tickets] ${numbers[0]} .. ${numbers[numbers.length - 1]} distinct=${distinct} consecutive=${consecutive}`);
    if (!distinct || !consecutive) failures++;

    // 2. One active session per room
    const results = await Promise.all(
      Array.from({ length: 10 }, () => conversationRepository.getOrCreateActiveSession(room.id))
    );
    const createdCount = results.filter((r) => r.created).length;
    const sessionIds = new Set(results.map((r) => r.session.id));
    const activeInDb = await prisma.conversationSession.count({
      where: { roomId: room.id, status: { in: ["BOT", "QUEUED", "ACTIVE"] } },
    });
    console.log(`[sessions] created=${createdCount} distinctReturned=${sessionIds.size} activeInDb=${activeInDb}`);
    if (createdCount !== 1 || sessionIds.size !== 1 || activeInDb !== 1) failures++;
  } finally {
    await prisma.customerIdentity.delete({ where: { id: customer.id } }).catch(() => {});
  }

  if (failures > 0) {
    console.error(`FAILED: ${failures} check(s) did not hold.`);
    process.exitCode = 1;
  } else {
    console.log("OK: all concurrency checks passed.");
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
