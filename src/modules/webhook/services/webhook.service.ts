import { randomUUID, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { buildCustomerChatUrl } from "@/lib/app-urls";
import {
  buildWebhookCallbackUrls,
  checkAndRegisterQontakWebhook,
  sendWhatsAppOpeningMessage,
} from "@/integrations/qontak/adapter";
import { isQontakConfigured } from "@/integrations/qontak/client";
import { whatsappChannelSchema } from "@/integrations/qontak/schemas";
import { conversationService } from "@/modules/conversations/services/conversation.service";
import {
  DEFAULT_OPENING_MESSAGE,
  WEBHOOK_SETTING_KEYS,
  webhookRepository,
} from "../repositories/webhook.repository";
import type { UpdateWebhookSettingsInput } from "../schemas/webhook.schema";
import type {
  WebhookHistoryDTO,
  WebhookSettingsDTO,
  WhitelistedChannelItem,
} from "../types";

function parseWhitelistedChannels(raw?: string): WhitelistedChannelItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const items: WhitelistedChannelItem[] = [];
      const seen = new Set<string>();

      for (const item of parsed) {
        if (typeof item === "string") {
          const trimmed = item.trim();
          if (trimmed && !seen.has(trimmed)) {
            seen.add(trimmed);
            items.push({ channelId: trimmed, alias: trimmed });
          }
        } else if (item && typeof item === "object") {
          const channelId = String((item as { channelId?: unknown }).channelId || "").trim();
          const alias = String((item as { alias?: unknown }).alias || "").trim() || channelId;
          if (channelId && !seen.has(channelId)) {
            seen.add(channelId);
            items.push({ channelId, alias });
          }
        }
      }
      return items;
    }
  } catch {
    // Fallback to comma-separated parsing
  }

  const rawIds = raw.split(",").map((id) => id.trim()).filter(Boolean);
  const seen = new Set<string>();
  const items: WhitelistedChannelItem[] = [];
  for (const id of rawIds) {
    if (!seen.has(id)) {
      seen.add(id);
      items.push({ channelId: id, alias: id });
    }
  }
  return items;
}

function safeText(value: unknown, maxLen = 200): string {
  return typeof value === "string" ? value.trim().slice(0, maxLen) : "";
}

function parseRoomTimestamp(value: unknown): number | undefined {
  if (typeof value !== "string") return undefined;
  const result = Date.parse(value);
  if (Number.isFinite(result) && result <= Date.now() + 60000) return result;
  return undefined;
}

export const webhookService = {
  async getWebhookSettings(overrideBaseUrl?: string): Promise<WebhookSettingsDTO> {
    const map = await webhookRepository.getSettingsMap();
    const { redactedUrl, isHttps } = buildWebhookCallbackUrls(overrideBaseUrl);

    const webhookToken = (env.QONTAK_WEBHOOK_TOKEN || "").trim();
    const whitelistedChannels = parseWhitelistedChannels(
      map[WEBHOOK_SETTING_KEYS.WHITELISTED_CHANNELS]
    );
    const whitelistedChannelIds = whitelistedChannels.map((c) => c.channelId);

    // Failsafe: Auto-reply cannot be enabled if no channels are whitelisted
    const autoReplyEnabled =
      whitelistedChannelIds.length > 0 &&
      map[WEBHOOK_SETTING_KEYS.AUTO_REPLY_ENABLED] === "true";

    return {
      autoReplyEnabled,
      openingMessageTemplate:
        map[WEBHOOK_SETTING_KEYS.OPENING_MESSAGE]?.trim() || DEFAULT_OPENING_MESSAGE,
      followUpTemplateId: map[WEBHOOK_SETTING_KEYS.FOLLOW_UP_TEMPLATE_ID]?.trim() || "",
      whitelistedChannelIds,
      whitelistedChannels,
      accessTokenConfigured: isQontakConfigured(),
      webhookTokenConfigured: Boolean(webhookToken),
      callbackUrl: redactedUrl,
      isHttpsCallback: isHttps,
      lastRegisteredAt: map[WEBHOOK_SETTING_KEYS.REGISTERED_AT] || null,
      lastRegisteredUrl: map[WEBHOOK_SETTING_KEYS.REGISTERED_URL] || null,
    };
  },

  async updateWebhookSettings(input: UpdateWebhookSettingsInput): Promise<WebhookSettingsDTO> {
    const channels: WhitelistedChannelItem[] = [];
    const seen = new Set<string>();

    if (input.whitelistedChannels && input.whitelistedChannels.length > 0) {
      for (const c of input.whitelistedChannels) {
        const channelId = c.channelId.trim();
        const alias = c.alias.trim() || channelId;
        if (channelId && !seen.has(channelId)) {
          seen.add(channelId);
          channels.push({ channelId, alias });
        }
      }
    } else if (input.whitelistedChannelIds && input.whitelistedChannelIds.length > 0) {
      for (const id of input.whitelistedChannelIds) {
        const trimmed = id.trim();
        if (trimmed && !seen.has(trimmed)) {
          seen.add(trimmed);
          channels.push({ channelId: trimmed, alias: trimmed });
        }
      }
    }

    // Failsafe: Force auto-reply off when no whitelisted channels exist
    const effectiveAutoReply = channels.length > 0 && input.autoReplyEnabled;

    await Promise.all([
      webhookRepository.upsertSetting(
        WEBHOOK_SETTING_KEYS.AUTO_REPLY_ENABLED,
        effectiveAutoReply ? "true" : "false",
        "Enable automated WhatsApp reply on Qontak room_created"
      ),
      webhookRepository.upsertSetting(
        WEBHOOK_SETTING_KEYS.OPENING_MESSAGE,
        input.openingMessageTemplate.trim(),
        "Opening message template sent to customers on WhatsApp"
      ),
      webhookRepository.upsertSetting(
        WEBHOOK_SETTING_KEYS.FOLLOW_UP_TEMPLATE_ID,
        (input.followUpTemplateId || "").trim(),
        "Approved Qontak WhatsApp template ID for out-of-window follow-up"
      ),
      webhookRepository.upsertSetting(
        WEBHOOK_SETTING_KEYS.WHITELISTED_CHANNELS,
        JSON.stringify(channels),
        "Whitelisted Qontak WhatsApp channel_integration_id list with alias"
      ),
    ]);

    return this.getWebhookSettings();
  },

  async checkAndRegisterWebhook(overrideBaseUrl?: string) {
    const settings = await this.getWebhookSettings(overrideBaseUrl);
    if (settings.whitelistedChannelIds.length === 0) {
      return {
        registered: false,
        messageInteractionDisabled: false,
        roomInteractionRegistered: false,
        httpCode: 400,
        callbackUrl: settings.callbackUrl,
        error:
          "Failsafe active: At least one whitelisted WhatsApp Channel ID must be saved before registering or using the webhook.",
      };
    }

    const result = await checkAndRegisterQontakWebhook(overrideBaseUrl);
    if (result.registered) {
      const nowIso = new Date().toISOString();
      await Promise.all([
        webhookRepository.upsertSetting(
          WEBHOOK_SETTING_KEYS.REGISTERED_AT,
          nowIso,
          "Last successful Qontak webhook registration timestamp"
        ),
        webhookRepository.upsertSetting(
          WEBHOOK_SETTING_KEYS.REGISTERED_URL,
          result.callbackUrl,
          "Last registered Qontak callback URL"
        ),
      ]);
    }
    return result;
  },

  async getWebhookHistory(overrideBaseUrl?: string): Promise<WebhookHistoryDTO> {
    const [settings, events, replies] = await Promise.all([
      this.getWebhookSettings(overrideBaseUrl),
      webhookRepository.listRecentEvents(30),
      webhookRepository.listRecentReplies(30),
    ]);

    return {
      settings,
      events: events.map((e) => ({
        id: e.id,
        event: e.event,
        roomId: e.roomId,
        channelId: e.channelId,
        senderNumber: e.senderNumber,
        senderName: e.senderName,
        status: e.status,
        detail: e.detail,
        createdAt: e.createdAt.toISOString(),
      })),
      replies: replies.map((r) => ({
        id: r.id,
        webhookEventId: r.webhookEventId,
        roomId: r.roomId,
        recipientPhone: r.recipientPhone,
        text: r.text,
        status: r.status,
        httpCode: r.httpCode,
        qontakMessageId: r.qontakMessageId,
        detail: r.detail,
        createdAt: r.createdAt.toISOString(),
      })),
    };
  },

  verifyCallbackToken(request: Request): boolean {
    const expected = (process.env.QONTAK_WEBHOOK_TOKEN || env.QONTAK_WEBHOOK_TOKEN || "").trim();
    if (!expected) {
      if (process.env.NODE_ENV === "production" || env.NODE_ENV === "production") {
        console.error("[Qontak Webhook] QONTAK_WEBHOOK_TOKEN is not configured in production");
        return false;
      }
      // If no webhook token is set in env, allow only when auto-reply is not strictly requiring token
      return true;
    }
    const actual = new URL(request.url).searchParams.get("token") || "";
    const expectedBuf = Buffer.from(expected);
    const actualBuf = Buffer.from(actual);
    if (expectedBuf.byteLength !== actualBuf.byteLength) {
      return false;
    }
    return timingSafeEqual(expectedBuf, actualBuf);
  },

  async processIncomingWebhook(input: Record<string, unknown>): Promise<{
    status: "accepted" | "ignored" | "duplicate";
    reason: string;
    dispatchReply?: () => Promise<void>;
  }> {
    const settings = await this.getWebhookSettings();

    // Failsafe: Do nothing at all if no channel integration IDs are whitelisted
    if (settings.whitelistedChannelIds.length === 0) {
      return {
        status: "ignored",
        reason:
          "Failsafe active: No WhatsApp Channel IDs are whitelisted. Webhook is inactive and did not process anything.",
      };
    }

    const dataEvent = safeText(input.data_event, 100) || "unknown";
    const isLifecycle = ["room_created", "room_resolved"].includes(dataEvent);

    const source = isLifecycle
      ? input
      : input.room && typeof input.room === "object" && !Array.isArray(input.room)
        ? (input.room as Record<string, unknown>)
        : {};

    const roomId = safeText(isLifecycle ? input.id : input.room_id, 120) || "unknown";
    const channelId = safeText(source.channel_integration_id, 120);
    const channelType = safeText(source.channel || input.channel, 40);
    const accountUniqId =
      safeText(source.account_uniq_id || input.account_uniq_id || input.sender_id, 64) || roomId;
    const channelAccount = safeText(source.channel_account || input.channel_account, 191);
    const rawName = safeText(source.name || input.name || input.sender_name, 191);

    // If raw name matches the channel account (e.g. "Qontak Test") or system bot, treat as null
    const isChannelName =
      Boolean(channelAccount && rawName && rawName.toLowerCase() === channelAccount.toLowerCase()) ||
      rawName?.toLowerCase() === "qontak test" ||
      rawName?.toLowerCase() === "models::systemaccount";

    const customerName = rawName && !isChannelName ? rawName : null;

    if (!isLifecycle) {
      const reason = "Ignored: Only room_created and room_resolved lifecycle events are processed.";
      await webhookRepository.createWebhookEvent({
        event: dataEvent,
        roomId,
        channelId: channelId || "-",
        senderNumber: accountUniqId,
        senderName: customerName,
        status: "ignored",
        detail: reason,
      });
      return { status: "ignored", reason };
    }

    const channelValid = whatsappChannelSchema.safeParse(channelType).success;
    const isWhitelisted =
      channelValid &&
      Boolean(channelId) &&
      settings.whitelistedChannelIds.includes(channelId);

    if (!isWhitelisted) {
      const reason = !channelValid
        ? `Ignored: Unsupported channel type "${channelType || "none"}".`
        : `Ignored: Channel ID "${channelId}" is not in the whitelisted channels list.`;

      await webhookRepository.createWebhookEvent({
        event: dataEvent,
        roomId,
        channelId: channelId || "-",
        senderNumber: accountUniqId,
        senderName: customerName,
        status: "ignored",
        detail: reason,
      });
      return { status: "ignored", reason };
    }

    const organizationId = safeText(input.organization_id, 120);
    if (!organizationId || !roomId || roomId === "unknown") {
      const reason = "Ignored: Invalid organization_id or room_id.";
      await webhookRepository.createWebhookEvent({
        event: dataEvent,
        roomId,
        channelId,
        senderNumber: accountUniqId,
        senderName: customerName,
        status: "ignored",
        detail: reason,
      });
      return { status: "ignored", reason };
    }

    if (dataEvent === "room_resolved") {
      const reason = "Room resolved event recorded.";
      await webhookRepository.createWebhookEvent({
        event: dataEvent,
        roomId,
        channelId,
        senderNumber: accountUniqId,
        senderName: customerName,
        status: "accepted",
        detail: reason,
      });
      return { status: "accepted", reason };
    }

    // Handle room_created: validate timestamp and deduplicate by (organizationId, roomId, channelId, roomCreatedAt, roomUpdatedAt)
    const createdAtMs = parseRoomTimestamp(input.created_at);
    if (createdAtMs === undefined) {
      const reason = "Ignored: Invalid or missing room created_at timestamp.";
      await webhookRepository.createWebhookEvent({
        event: dataEvent,
        roomId,
        channelId,
        senderNumber: accountUniqId,
        senderName: customerName,
        status: "ignored",
        detail: reason,
      });
      return { status: "ignored", reason };
    }

    const updatedAtMs = parseRoomTimestamp(input.updated_at) ?? createdAtMs;
    const roomCreatedAt = new Date(createdAtMs);
    const roomUpdatedAt = new Date(updatedAtMs);

    const existingCreation = await webhookRepository.findRoomCreation({
      organizationId,
      roomId,
      channelId,
      roomCreatedAt,
      roomUpdatedAt,
    });

    if (existingCreation) {
      const reason = "Duplicate room_created event ignored.";
      await webhookRepository.createWebhookEvent({
        event: dataEvent,
        roomId,
        channelId,
        senderNumber: accountUniqId,
        senderName: customerName,
        status: "duplicate",
        detail: reason,
      });
      return { status: "duplicate", reason };
    }

    // Ensure customer identity, conversation room, and session exist in CRM DB
    const { room, isExistingActiveSession } = await conversationService.ensureCustomerRoomAndSession({
      channelIntegrationId: channelId,
      accountUniqId,
      name: customerName,
      phoneNumber: accountUniqId,
      qontakRoomId: roomId,
    });

    // Customers only ever see the customer domain (CUSTOMER_APP_URL, falls back to APP_URL)
    const personalChatLink = buildCustomerChatUrl(room.sessionToken);

    // Opsi A: If customer already had an active session (e.g. started via web-chat) and chats on WhatsApp,
    // send a contextual reply pointing them back to their ongoing session.
    let messageText: string;
    if (isExistingActiveSession) {
      messageText = `Halo! Anda saat ini memiliki sesi percakapan yang sedang berlangsung. Silakan lanjutkan obrolan Anda melalui tautan berikut:\n${personalChatLink}`;
    } else {
      messageText = settings.openingMessageTemplate.includes("{link}")
        ? settings.openingMessageTemplate.replaceAll("{link}", personalChatLink)
        : `${settings.openingMessageTemplate}\n${personalChatLink}`;
    }

    const enabledAtReceipt = settings.autoReplyEnabled && settings.accessTokenConfigured;

    const initialDetail = !settings.autoReplyEnabled
      ? "Room created & session initialized (Auto-reply is currently disabled)."
      : !settings.accessTokenConfigured
        ? "Room created & session initialized (Qontak API credentials not configured)."
        : "Room created & session initialized; opening WhatsApp reply scheduled.";

    const createdEvent = await webhookRepository.createWebhookEvent({
      event: dataEvent,
      roomId,
      channelId,
      senderNumber: accountUniqId,
      senderName: customerName,
      status: "accepted",
      detail: initialDetail,
    });

    const roomCreation = await webhookRepository.createRoomCreation({
      organizationId,
      roomId,
      channelId,
      channel: channelType,
      roomCreatedAt,
      roomUpdatedAt,
      eventId: createdEvent.id,
      enabledAtReceipt,
    });

    if (!enabledAtReceipt) {
      return { status: "accepted", reason: initialDetail };
    }

    const dispatchReply = async () => {
      // Re-verify settings at execution time
      const currentSettings = await this.getWebhookSettings();
      if (
        !roomCreation.enabledAtReceipt ||
        !currentSettings.autoReplyEnabled ||
        !currentSettings.accessTokenConfigured ||
        !currentSettings.whitelistedChannelIds.includes(channelId)
      ) {
        await webhookRepository.updateWebhookEventDetail(
          createdEvent.id,
          "Not sent: Auto-reply or channel whitelist was disabled before dispatch."
        );
        return;
      }

      const attemptId = randomUUID();
      const claimed = await webhookRepository.claimRoomCreationAttempt(
        roomCreation.id,
        attemptId,
        messageText
      );
      if (!claimed) {
        return;
      }

      const replyLog = await webhookRepository.createReplyLog({
        webhookEventId: createdEvent.id,
        roomId,
        recipientPhone: accountUniqId,
        text: messageText,
        status: "sending",
        detail: "Sending opening message to Qontak WhatsApp API...",
      });

      const sendResult = await sendWhatsAppOpeningMessage(
        {
          room_id: roomId,
          type: "text",
          text: messageText,
        },
        channelType
      );

      await Promise.all([
        webhookRepository.updateRoomCreationAttempt(roomCreation.id, {
          attemptStatus: sendResult.status,
          attemptHttpCode: sendResult.httpCode || null,
          attemptMessageId: sendResult.messageId || null,
        }),
        webhookRepository.updateReplyLog(replyLog.id, {
          status: sendResult.status,
          httpCode: sendResult.httpCode || null,
          qontakMessageId: sendResult.messageId || null,
          detail: sendResult.detail || null,
        }),
        webhookRepository.updateWebhookEventDetail(
          createdEvent.id,
          `Send Message: ${sendResult.status}${sendResult.httpCode ? ` (HTTP ${sendResult.httpCode})` : ""}.`
        ),
      ]);
    };

    return {
      status: "accepted",
      reason: initialDetail,
      dispatchReply,
    };
  },
};

