import { Queue, type QueueOptions } from "bullmq";
import { createQueueRedisConnection } from "../redis/client";
import { env } from "@/lib/env";

function buildDefaultQueueOptions(): QueueOptions {
  return {
    connection: createQueueRedisConnection(),
    prefix: env.QUEUE_REDIS_PREFIX,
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
}

export const QUEUE_NAMES = {
  OUTBOX: "outbox-dispatcher",
  NOTIFICATIONS: "push-notifications",
  INTEGRATIONS: "integration-retries",
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

let _outboxQueue: Queue | null = null;
let _notificationsQueue: Queue | null = null;
let _integrationsQueue: Queue | null = null;

export function getOutboxQueue(): Queue {
  if (!_outboxQueue) {
    _outboxQueue = new Queue(QUEUE_NAMES.OUTBOX, buildDefaultQueueOptions());
  }
  return _outboxQueue;
}

export function getNotificationsQueue(): Queue {
  if (!_notificationsQueue) {
    _notificationsQueue = new Queue(QUEUE_NAMES.NOTIFICATIONS, buildDefaultQueueOptions());
  }
  return _notificationsQueue;
}

export function getIntegrationsQueue(): Queue {
  if (!_integrationsQueue) {
    _integrationsQueue = new Queue(QUEUE_NAMES.INTEGRATIONS, buildDefaultQueueOptions());
  }
  return _integrationsQueue;
}
