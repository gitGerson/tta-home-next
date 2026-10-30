import {
  getIntegrationsQueue,
  getOutboxQueue,
  getNotificationsQueue,
} from "@/infrastructure/queue";
import {
  JOB_NAMES,
  homeWorkOrderRetryJobSchema,
  qontakResolveRoomJobSchema,
  outboxPublishJobSchema,
  notificationDispatchJobSchema,
  type HomeWorkOrderRetryJobPayload,
  type QontakResolveRoomJobPayload,
  type OutboxPublishJobPayload,
  type NotificationDispatchJobPayload,
} from "./schemas";

/**
 * Enqueue a background retry job for a failed HOME Work Order escalation.
 * Uses a deterministic jobId per ticketId to prevent duplicate concurrent retry queues.
 */
export async function enqueueHomeWorkOrderRetry(
  rawPayload: HomeWorkOrderRetryJobPayload
): Promise<boolean> {
  const payload = homeWorkOrderRetryJobSchema.parse(rawPayload);
  const jobId = `home-wo-retry_${payload.ticketId}`;

  try {
    const queue = getIntegrationsQueue();
    // Remove any completed/failed stale job with the same ID so a fresh retry sequence can be scheduled
    const existing = await queue.getJob(jobId);
    if (existing) {
      const state = await existing.getState();
      if (state === "completed" || state === "failed") {
        await existing.remove();
      } else {
        // Already active, waiting, or delayed in queue
        return true;
      }
    }

    await queue.add(JOB_NAMES.HOME_WORK_ORDER_RETRY, payload, {
      jobId,
      attempts: 5,
      backoff: {
        type: "exponential",
        delay: 2000,
      },
    });
    return true;
  } catch (err) {
    console.warn(
      `[QueueProducer] Failed to enqueue HOME WO retry for ticket ${payload.ticketId}:`,
      (err as Error).message
    );
    return false;
  }
}

/**
 * Enqueue a background retry job when resolving a Qontak room fails.
 */
export async function enqueueQontakResolveRetry(
  rawPayload: QontakResolveRoomJobPayload
): Promise<boolean> {
  const payload = qontakResolveRoomJobSchema.parse(rawPayload);
  const jobId = `qontak-resolve_${payload.qontakRoomId}_${payload.sessionId}`;

  try {
    await getIntegrationsQueue().add(JOB_NAMES.QONTAK_RESOLVE_ROOM_RETRY, payload, {
      jobId,
      attempts: 4,
      backoff: {
        type: "exponential",
        delay: 3000,
      },
    });
    return true;
  } catch (err) {
    console.warn(
      `[QueueProducer] Failed to enqueue Qontak resolve retry for room ${payload.qontakRoomId}:`,
      (err as Error).message
    );
    return false;
  }
}

/**
 * Enqueue an outbox event for asynchronous publication.
 */
export async function enqueueOutboxEvent(
  rawPayload: OutboxPublishJobPayload
): Promise<boolean> {
  const payload = outboxPublishJobSchema.parse(rawPayload);
  try {
    await getOutboxQueue().add(JOB_NAMES.OUTBOX_PUBLISH, payload);
    return true;
  } catch (err) {
    console.warn(
      `[QueueProducer] Failed to enqueue outbox event (${payload.type}):`,
      (err as Error).message
    );
    return false;
  }
}

/**
 * Enqueue an agent push notification job.
 * If no BullMQ notification worker is currently attached (e.g. single-process local dev),
 * also dispatches directly in the background so notifications work out-of-the-box.
 */
export async function enqueueNotification(
  rawPayload: NotificationDispatchJobPayload
): Promise<boolean> {
  const payload = notificationDispatchJobSchema.parse(rawPayload);
  try {
    const queue = getNotificationsQueue();
    await queue.add(JOB_NAMES.NOTIFICATION_DISPATCH, payload);

    try {
      const workersCount = await queue.getWorkersCount();
      if (workersCount === 0) {
        const { notificationService } = await import(
          "@/modules/notifications/services/notification.service"
        );
        void notificationService.dispatchPushToUser(payload);
      }
    } catch {
      // Non-blocking worker count check
    }

    return true;
  } catch (err) {
    console.warn(
      `[QueueProducer] Failed to enqueue notification for user ${payload.recipientUserId}:`,
      (err as Error).message
    );
    return false;
  }
}
