import "dotenv/config";
import { Worker, type Job } from "bullmq";
import { createQueueRedisConnection } from "../../src/infrastructure/redis/client";
import { QUEUE_NAMES } from "../../src/infrastructure/queue";
import {
  processIntegrationJob,
  processOutboxJob,
  processNotificationJob,
} from "../../src/jobs/processors";
import { env } from "../../src/lib/env";
import { conversationService } from "../../src/modules/conversations/services/conversation.service";
import { ticketRepository } from "../../src/modules/tickets/repositories/ticket.repository";

console.log(`[Worker Process] Initializing BullMQ workers for ${env.APP_NAME}...`);

const connection = createQueueRedisConnection();

// 1. Outbox Event Worker
const outboxWorker = new Worker(
  QUEUE_NAMES.OUTBOX,
  async (job: Job) => {
    console.log(`[Worker:Outbox] Processing job ${job.id} (name: ${job.name})`);
    return processOutboxJob(job);
  },
  {
    connection,
    prefix: env.QUEUE_REDIS_PREFIX,
    concurrency: env.QUEUE_CONCURRENCY,
  }
);

outboxWorker.on("completed", (job) => {
  console.log(`[Worker:Outbox] Job ${job.id} (${job.name}) completed successfully`);
});

outboxWorker.on("failed", (job, err) => {
  console.error(`[Worker:Outbox] Job ${job?.id} (${job?.name}) failed:`, err.message);
});

// 2. Notifications Worker
const notificationsWorker = new Worker(
  QUEUE_NAMES.NOTIFICATIONS,
  async (job: Job) => {
    console.log(`[Worker:Notifications] Processing job ${job.id} (name: ${job.name})`);
    return processNotificationJob(job);
  },
  {
    connection,
    prefix: env.QUEUE_REDIS_PREFIX,
    concurrency: env.QUEUE_CONCURRENCY,
  }
);

notificationsWorker.on("completed", (job) => {
  console.log(`[Worker:Notifications] Job ${job.id} (${job.name}) completed successfully`);
});

notificationsWorker.on("failed", (job, err) => {
  console.error(`[Worker:Notifications] Job ${job?.id} (${job?.name}) failed:`, err.message);
});

// 3. Integrations Worker (HOME Work Order Retry & Qontak Resolve Room Retry)
const integrationsWorker = new Worker(
  QUEUE_NAMES.INTEGRATIONS,
  async (job: Job) => {
    console.log(
      `[Worker:Integrations] Processing job ${job.id} (name: ${job.name}, attempt: ${job.attemptsMade + 1}/${job.opts.attempts || 1})`
    );
    return processIntegrationJob(job);
  },
  {
    connection,
    prefix: env.QUEUE_REDIS_PREFIX,
    concurrency: env.QUEUE_CONCURRENCY,
  }
);

integrationsWorker.on("completed", (job, result) => {
  console.log(`[Worker:Integrations] Job ${job.id} (${job.name}) completed:`, result);
});

integrationsWorker.on("failed", (job, err) => {
  const maxAttempts = job?.opts?.attempts ?? 1;
  const attemptsMade = job?.attemptsMade ?? 0;
  const isTerminal = attemptsMade >= maxAttempts;
  console.error(
    `[Worker:Integrations] Job ${job?.id} (${job?.name}) failed [attempt ${attemptsMade}/${maxAttempts}${
      isTerminal ? " - TERMINAL FAILURE" : " - WILL RETRY"
    }]:`,
    err.message
  );
});

// Graceful shutdown handling
const workers = [outboxWorker, notificationsWorker, integrationsWorker];

// Periodic 24h Inactivity Auto-Resolve Check (runs every 15 minutes)
const AUTO_RESOLVE_INTERVAL_MS = 15 * 60 * 1000;
const autoResolveTimer = setInterval(async () => {
  try {
    const count = await conversationService.resolveAllExpiredSessions();
    if (count > 0) {
      console.log(`[Worker:AutoResolve] Auto-resolved ${count} inactive sessions.`);
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Worker:AutoResolve] Error running auto-resolve:", msg);
  }
}, AUTO_RESOLVE_INTERVAL_MS);

// Hourly housekeeping:
// - abandoned web-chat starts (no messages, older than 24h)
// - ticket number counters for past days (older than 7 days)
const HOUSEKEEPING_INTERVAL_MS = 60 * 60 * 1000;
async function runHousekeeping() {
  try {
    const removedVisitors = await conversationService.cleanupAbandonedInboundVisitors(
      new Date(Date.now() - 24 * 60 * 60 * 1000)
    );
    const prunedSequences = await ticketRepository.pruneTicketSequences(
      new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    );
    if (removedVisitors > 0 || prunedSequences > 0) {
      console.log(
        `[Worker:Housekeeping] Removed ${removedVisitors} abandoned web visitors, pruned ${prunedSequences} ticket counters.`
      );
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Worker:Housekeeping] Error:", msg);
  }
}
const housekeepingTimer = setInterval(runHousekeeping, HOUSEKEEPING_INTERVAL_MS);
setTimeout(runHousekeeping, 30_000);

// Initial check after startup
setTimeout(async () => {
  try {
    const count = await conversationService.resolveAllExpiredSessions();
    if (count > 0) {
      console.log(`[Worker:AutoResolve] Initial check auto-resolved ${count} inactive sessions.`);
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Worker:AutoResolve] Initial check error:", msg);
  }
}, 10_000);

async function shutdown(signal: string) {
  clearInterval(autoResolveTimer);
  clearInterval(housekeepingTimer);
  console.log(`[Worker Process] Received ${signal}. Closing all workers gracefully...`);
  await Promise.all(workers.map((w) => w.close()));
  await connection.quit();
  console.log("[Worker Process] All workers closed. Exiting process.");
  process.exit(0);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

console.log(
  `[Worker Process] All workers active and listening on Redis at ${env.REDIS_HOST}:${env.REDIS_PORT}`
);
