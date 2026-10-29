import { z } from "zod";

export const JOB_NAMES = {
  HOME_WORK_ORDER_RETRY: "home.work-order.retry",
  QONTAK_RESOLVE_ROOM_RETRY: "qontak.room.resolve",
  OUTBOX_PUBLISH: "outbox.publish",
  NOTIFICATION_DISPATCH: "notification.dispatch",
} as const;

export type JobName = (typeof JOB_NAMES)[keyof typeof JOB_NAMES];

export const homeWorkOrderRetryJobSchema = z.object({
  ticketId: z.string().min(1),
  actor: z.object({
    id: z.number(),
    name: z.string(),
    email: z.string(),
  }),
});

export type HomeWorkOrderRetryJobPayload = z.infer<typeof homeWorkOrderRetryJobSchema>;

export const qontakResolveRoomJobSchema = z.object({
  qontakRoomId: z.string().min(1),
  sessionId: z.string().min(1),
  channelId: z.string().default("unknown"),
  senderNumber: z.string().nullable().optional(),
  senderName: z.string().nullable().optional(),
  triggeredBy: z.string().min(1),
});

export type QontakResolveRoomJobPayload = z.infer<typeof qontakResolveRoomJobSchema>;

export const outboxPublishJobSchema = z.object({
  type: z.string().min(1),
  scope: z.string().min(1),
  entityId: z.string().optional(),
  revision: z.number().optional(),
  operationId: z.string().optional(),
  payload: z.unknown(),
});

export type OutboxPublishJobPayload = z.infer<typeof outboxPublishJobSchema>;

export const notificationDispatchJobSchema = z.object({
  recipientUserId: z.number(),
  title: z.string().min(1),
  body: z.string().min(1),
  deepLink: z.string().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export type NotificationDispatchJobPayload = z.infer<typeof notificationDispatchJobSchema>;

