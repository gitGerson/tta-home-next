import "dotenv/config";
import { Worker, type Job } from "bullmq";
import { createQueueRedisConnection } from "../../src/infrastructure/redis/client";
import { QUEUE_NAMES } from "../../src/infrastructure/queue";
import { env } from "../../src/lib/env";

console.log(`[Worker Process] Initializing BullMQ workers for ${env.APP_NAME}...`);

const connection = createQueueRedisConnection();

// 1. Outbox Event Worker
const outboxWorker = new Worker(
  QUEUE_NAMES.OUTBOX,
  async (job: Job) => {
    console.log(`[Worker:Outbox] Processing job ${job.id} (name: ${job.name})`);
    // Outbox event processing logic will be wired here (dispatching WebSocket, notifications, API sync)
    return { success: true };
  },
  {
    connection,
    concurrency: env.QUEUE_CONCURRENCY,
  }
);

outboxWorker.on("completed", (job) => {
  console.log(`[Worker:Outbox] Job ${job.id} completed successfully`);
});

outboxWorker.on("failed", (job, err) => {
  console.error(`[Worker:Outbox] Job ${job?.id} failed with error:`, err.message);
});

// 2. Notifications Worker
const notificationsWorker = new Worker(
  QUEUE_NAMES.NOTIFICATIONS,
  async (job: Job) => {
    console.log(`[Worker:Notifications] Dispatching push notification job ${job.id}`);
    return { sent: true };
  },
  {
    connection,
    concurrency: env.QUEUE_CONCURRENCY,
  }
);

// 3. Integrations Worker
const integrationsWorker = new Worker(
  QUEUE_NAMES.INTEGRATIONS,
  async (job: Job) => {
    console.log(`[Worker:Integrations] Executing integration retry job ${job.id}`);
    return { acknowledged: true };
  },
  {
    connection,
    concurrency: env.QUEUE_CONCURRENCY,
  }
);

// Graceful shutdown handling
const workers = [outboxWorker, notificationsWorker, integrationsWorker];

async function shutdown(signal: string) {
  console.log(`[Worker Process] Received ${signal}. Closing all workers gracefully...`);
  await Promise.all(workers.map((w) => w.close()));
  await connection.quit();
  console.log("[Worker Process] All workers closed. Exiting process.");
  process.exit(0);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

console.log(`[Worker Process] All workers active and listening on Redis at ${env.REDIS_HOST}:${env.REDIS_PORT}`);

