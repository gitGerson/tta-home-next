import { Queue, type QueueOptions } from "bullmq";
import { createQueueRedisConnection } from "../redis/client";

const defaultQueueOptions: QueueOptions = {
  connection: createQueueRedisConnection(),
  defaultJobOptions: {
    attempts: 5,
    backoff: {
      type: "exponential",
      delay: 2000,
    },
    removeOnComplete: {
      count: 1000,
      age: 24 * 3600, // 24 hours
    },
    removeOnFail: {
      count: 5000,
    },
  },
};

export const QUEUE_NAMES = {
  OUTBOX: "outbox-dispatcher",
  NOTIFICATIONS: "push-notifications",
  INTEGRATIONS: "integration-retries",
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

// Queues instances
export const outboxQueue = new Queue(QUEUE_NAMES.OUTBOX, defaultQueueOptions);
export const notificationsQueue = new Queue(QUEUE_NAMES.NOTIFICATIONS, defaultQueueOptions);
export const integrationsQueue = new Queue(QUEUE_NAMES.INTEGRATIONS, defaultQueueOptions);

