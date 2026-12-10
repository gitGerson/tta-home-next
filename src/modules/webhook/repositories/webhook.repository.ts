import { prisma } from "@/lib/prisma";

export const WEBHOOK_SETTING_KEYS = {
  AUTO_REPLY_ENABLED: "webhook_auto_reply_enabled",
  OPENING_MESSAGE: "webhook_opening_message",
  FOLLOW_UP_TEMPLATE_ID: "webhook_follow_up_template_id",
  WHITELISTED_CHANNELS: "webhook_whitelisted_channel_ids",
  REGISTERED_AT: "webhook_registered_at",
  REGISTERED_URL: "webhook_registered_url",
} as const;

export const DEFAULT_OPENING_MESSAGE =
  "Halo! Terima kasih telah menghubungi Customer Care Tong Tji. Silakan klik tautan berikut untuk melanjutkan percakapan Anda:\n{link}";

export const webhookRepository = {
  async getSettingsMap(): Promise<Record<string, string>> {
    const rows = await prisma.systemSetting.findMany({
      where: {
        key: {
          in: Object.values(WEBHOOK_SETTING_KEYS),
        },
      },
    });

    const map: Record<string, string> = {};
    for (const row of rows) {
      map[row.key] = row.value;
    }
    return map;
  },

  async upsertSetting(key: string, value: string, description?: string) {
    return prisma.systemSetting.upsert({
      where: { key },
      update: { value, ...(description ? { description } : {}) },
      create: { key, value, description: description ?? null },
    });
  },

  async findRoomCreation(key: {
    organizationId: string;
    roomId: string;
    channelId: string;
    roomCreatedAt: Date;
    roomUpdatedAt: Date;
  }) {
    return prisma.qontakRoomCreation.findUnique({
      where: {
        uq_qontak_room_creation: {
          organizationId: key.organizationId,
          roomId: key.roomId,
          channelId: key.channelId,
          roomCreatedAt: key.roomCreatedAt,
          roomUpdatedAt: key.roomUpdatedAt,
        },
      },
    });
  },

  async createRoomCreation(data: {
    organizationId: string;
    roomId: string;
    channelId: string;
    channel: string;
    roomCreatedAt: Date;
    roomUpdatedAt: Date;
    eventId: string;
    enabledAtReceipt: boolean;
  }) {
    return prisma.qontakRoomCreation.create({
      data,
    });
  },

  async claimRoomCreationAttempt(
    id: string,
    attemptId: string,
    attemptText: string
  ): Promise<boolean> {
    const result = await prisma.qontakRoomCreation.updateMany({
      where: {
        id,
        attemptId: null,
      },
      data: {
        attemptId,
        attemptStatus: "sending",
        attemptText,
        attemptedAt: new Date(),
      },
    });
    return result.count === 1;
  },

  async updateRoomCreationAttempt(
    id: string,
    data: {
      attemptStatus: string;
      attemptHttpCode?: number | null;
      attemptMessageId?: string | null;
    }
  ) {
    return prisma.qontakRoomCreation.update({
      where: { id },
      data,
    });
  },

  async createWebhookEvent(data: {
    event: string;
    roomId: string;
    channelId: string;
    senderNumber?: string | null;
    senderName?: string | null;
    status: string;
    detail?: string | null;
  }) {
    return prisma.qontakWebhookEvent.create({
      data: {
        event: data.event,
        roomId: data.roomId,
        channelId: data.channelId,
        senderNumber: data.senderNumber ?? null,
        senderName: data.senderName ?? null,
        status: data.status,
        detail: data.detail ?? null,
      },
    });
  },

  async updateWebhookEventDetail(id: string, detail: string) {
    return prisma.qontakWebhookEvent.update({
      where: { id },
      data: { detail },
    });
  },

  async createReplyLog(data: {
    webhookEventId?: string | null;
    roomId: string;
    recipientPhone?: string | null;
    text: string;
    status: string;
    httpCode?: number | null;
    qontakMessageId?: string | null;
    detail?: string | null;
  }) {
    return prisma.qontakReplyLog.create({
      data: {
        webhookEventId: data.webhookEventId ?? null,
        roomId: data.roomId,
        recipientPhone: data.recipientPhone ?? null,
        text: data.text,
        status: data.status,
        httpCode: data.httpCode ?? null,
        qontakMessageId: data.qontakMessageId ?? null,
        detail: data.detail ?? null,
      },
    });
  },

  async updateReplyLog(
    id: string,
    data: {
      status: string;
      httpCode?: number | null;
      qontakMessageId?: string | null;
      detail?: string | null;
    }
  ) {
    return prisma.qontakReplyLog.update({
      where: { id },
      data,
    });
  },

  async listRecentEvents(limit = 30) {
    return prisma.qontakWebhookEvent.findMany({
      orderBy: { createdAt: "desc" },
      take: limit,
    });
  },

  async listRecentReplies(limit = 30) {
    return prisma.qontakReplyLog.findMany({
      orderBy: { createdAt: "desc" },
      take: limit,
    });
  },
};
