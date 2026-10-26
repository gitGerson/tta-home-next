import { prisma } from "@/lib/prisma";

export const WEBHOOK_SETTING_KEYS = {
  AUTO_REPLY_ENABLED: "webhook_auto_reply_enabled",
  OPENING_MESSAGE: "webhook_opening_message",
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

  async findRecentRoomCreatedEvent(roomId: string, withinMinutes = 10) {
    const cutoff = new Date(Date.now() - withinMinutes * 60 * 1000);
    return prisma.qontakWebhookEvent.findFirst({
      where: {
        roomId,
        event: "room_created",
        status: "accepted",
        createdAt: { gte: cutoff },
      },
      orderBy: { createdAt: "desc" },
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
