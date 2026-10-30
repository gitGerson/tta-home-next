import {
  JOB_NAMES,
  homeWorkOrderRetryJobSchema,
  qontakResolveRoomJobSchema,
  outboxPublishJobSchema,
  notificationDispatchJobSchema,
} from "./schemas";
import { workOrderService } from "@/modules/work-orders/services/work-order.service";
import { resolveQontakRoom } from "@/integrations/qontak/adapter";
import { webhookRepository } from "@/modules/webhook/repositories/webhook.repository";
import { publishRealtimeEvent } from "@/realtime/publisher";
import { notificationService } from "@/modules/notifications/services/notification.service";

export interface MinimalQueueJob {
  id?: string;
  name: string;
  data: unknown;
  attemptsMade?: number;
}

export interface ProcessorDependencies {
  retryHomeWorkOrder: typeof workOrderService.processQueuedRetry;
  resolveRoomOnQontak: typeof resolveQontakRoom;
  logWebhookEvent: typeof webhookRepository.createWebhookEvent;
  publishRealtime: typeof publishRealtimeEvent;
  dispatchNotification?: typeof notificationService.dispatchPushToUser;
}

const defaultDeps: ProcessorDependencies = {
  retryHomeWorkOrder: (ticketId, actor) =>
    workOrderService.processQueuedRetry(ticketId, actor),
  resolveRoomOnQontak: resolveQontakRoom,
  logWebhookEvent: (data) => webhookRepository.createWebhookEvent(data),
  publishRealtime: publishRealtimeEvent,
  dispatchNotification: (payload) =>
    notificationService.dispatchPushToUser(payload),
};

/**
 * Process jobs on QUEUE_NAMES.INTEGRATIONS:
 * - home.work-order.retry
 * - qontak.room.resolve
 */
export async function processIntegrationJob(
  job: MinimalQueueJob,
  deps: ProcessorDependencies = defaultDeps
): Promise<Record<string, unknown>> {
  switch (job.name) {
    case JOB_NAMES.HOME_WORK_ORDER_RETRY: {
      const payload = homeWorkOrderRetryJobSchema.parse(job.data);
      const res = await deps.retryHomeWorkOrder(payload.ticketId, payload.actor);
      return {
        jobName: job.name,
        ticketId: payload.ticketId,
        ...res,
      };
    }

    case JOB_NAMES.QONTAK_RESOLVE_ROOM_RETRY: {
      const payload = qontakResolveRoomJobSchema.parse(job.data);
      const res = await deps.resolveRoomOnQontak(payload.qontakRoomId);

      try {
        await deps.logWebhookEvent({
          event: "crm_resolve_qontak_room_retry",
          roomId: payload.qontakRoomId,
          channelId: payload.channelId,
          senderNumber: payload.senderNumber || null,
          senderName: payload.senderName || null,
          status: res.success ? "accepted" : "failed",
          detail: `Retry #${(job.attemptsMade || 0) + 1} (${payload.triggeredBy}): ${
            res.message || (res.success ? "Resolved in Qontak" : "Failed")
          }`,
        });
      } catch {
        // Non-blocking audit log
      }

      if (!res.success) {
        // Throw on transient/retryable error so BullMQ schedules next attempt
        throw new Error(
          `Qontak resolve room ${payload.qontakRoomId} failed (HTTP ${res.httpCode}): ${res.message}`
        );
      }

      return {
        jobName: job.name,
        qontakRoomId: payload.qontakRoomId,
        resolved: true,
        httpCode: res.httpCode,
      };
    }

    default:
      throw new Error(`Unknown integration job name: ${job.name}`);
  }
}

/**
 * Process jobs on QUEUE_NAMES.OUTBOX:
 * - outbox.publish
 */
export async function processOutboxJob(
  job: MinimalQueueJob,
  deps: ProcessorDependencies = defaultDeps
): Promise<{ published: boolean; type: string; scope: string }> {
  const payload = outboxPublishJobSchema.parse(job.data);
  await deps.publishRealtime({
    type: payload.type,
    scope: payload.scope,
    entityId: payload.entityId,
    revision: payload.revision,
    operationId: payload.operationId,
    payload: payload.payload,
  });

  return {
    published: true,
    type: payload.type,
    scope: payload.scope,
  };
}

/**
 * Process jobs on QUEUE_NAMES.NOTIFICATIONS:
 * - notification.dispatch
 */
export async function processNotificationJob(
  job: MinimalQueueJob,
  deps: ProcessorDependencies = defaultDeps
): Promise<{
  sent: boolean;
  recipientUserId: number;
  title: string;
  fcmSentCount?: number;
  activeTokenCount?: number;
}> {
  const payload = notificationDispatchJobSchema.parse(job.data);
  const dispatch =
    deps.dispatchNotification ??
    ((p) => notificationService.dispatchPushToUser(p));

  const res = await dispatch(payload);
  console.info(
    `[Worker:Notifications] Dispatched notification "${payload.title}" to user #${payload.recipientUserId} (activeTokens=${res.activeTokenCount}, fcmSent=${res.fcmSentCount})`
  );
  return {
    sent: true,
    recipientUserId: payload.recipientUserId,
    title: payload.title,
    fcmSentCount: res.fcmSentCount,
    activeTokenCount: res.activeTokenCount,
  };
}

