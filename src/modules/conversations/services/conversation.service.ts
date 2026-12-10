import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { buildCustomerChatUrl } from "@/lib/app-urls";
import {
  publishConversationListChanged,
  publishRealtimeEvent,
  publishSessionAccessChanged,
} from "@/realtime/publisher";
import {
  resolveQontakRoom,
  sendWhatsAppTemplateMessage,
} from "@/integrations/qontak/adapter";
import { enqueueNotification, enqueueQontakResolveRetry } from "@/jobs/producers";
import {
  WEBHOOK_SETTING_KEYS,
  webhookRepository,
} from "@/modules/webhook/repositories/webhook.repository";
import { chatbotRuntimeService } from "@/modules/chatbot/services/chatbot-runtime.service";
import { conversationRepository } from "../repositories/conversation.repository";
import { tncService, evaluateSessionConsent } from "./tnc.service";
import { assertSessionActor, type SessionActorContext } from "./session-access";
import { assignmentService } from "@/modules/assignments/services/assignment.service";
import {
  canCustomerChangeChoice,
  CHOICE_INVALID_MESSAGE,
  CHOICE_LOCKED_MESSAGE,
  CustomerChoiceError,
  findPromptOption,
} from "@/modules/chatbot/choice-rules";
import {
  buildMediaPreviewPath,
  extractMediaKey,
  mediaAccessService,
  type AttachmentInput,
} from "./media-access.service";
import { checkRateLimit } from "@/infrastructure/redis/rate-limiter";
import type {
  ConversationSessionDTO,
  CustomerIdentityDTO,
  MessageDTO,
  SenderTypeEnum,
  SessionFilterInput,
  SessionStatusType,
  TncConfigDTO,
} from "../types";

function mapCustomerDTO(raw: {
  id: string;
  channelIntegrationId: string;
  accountUniqId: string;
  name: string | null;
  phoneNumber: string | null;
  hasAcceptedConsent: boolean;
  consentAcceptedAt: Date | null;
  createdAt: Date;
}): CustomerIdentityDTO {
  return {
    id: raw.id,
    channelIntegrationId: raw.channelIntegrationId,
    accountUniqId: raw.accountUniqId,
    name: raw.name,
    phoneNumber: raw.phoneNumber,
    hasAcceptedConsent: raw.hasAcceptedConsent,
    consentAcceptedAt: raw.consentAcceptedAt ? raw.consentAcceptedAt.toISOString() : null,
    createdAt: raw.createdAt.toISOString(),
  };
}

function mapMessageDTO(raw: {
  id: string;
  sessionId: string;
  senderType: string;
  senderId: string | null;
  content: string;
  mediaUrl: string | null;
  metadata: unknown;
  readAt: Date | null;
  createdAt: Date;
}): MessageDTO {
  const meta =
    raw.metadata && typeof raw.metadata === "object" && !Array.isArray(raw.metadata)
      ? (raw.metadata as Record<string, unknown>)
      : null;

  return {
    id: raw.id,
    sessionId: raw.sessionId,
    senderType: raw.senderType as SenderTypeEnum,
    senderId: raw.senderId,
    senderName: typeof meta?.senderName === "string" ? meta.senderName : null,
    content: raw.content,
    mediaUrl: raw.mediaUrl,
    metadata: meta,
    readAt: raw.readAt ? raw.readAt.toISOString() : null,
    createdAt: raw.createdAt.toISOString(),
  };
}

/**
 * Overlay current agent displayName (falling back to name/username) on historical
 * AGENT messages so past messages reflect display-name updates immediately.
 */
async function resolveAgentSenderNames(messages: MessageDTO[]): Promise<MessageDTO[]> {
  const ids = new Set<number>();
  for (const m of messages) {
    if (m.senderType === "AGENT" && m.senderId) {
      const parsed = Number(m.senderId);
      if (Number.isInteger(parsed) && parsed > 0) ids.add(parsed);
    }
  }
  if (ids.size === 0) return messages;

  const users = await prisma.user.findMany({
    where: { id: { in: Array.from(ids) } },
    select: { id: true, name: true, displayName: true, username: true },
  });
  const nameMap = new Map<string, string>();
  for (const u of users) {
    nameMap.set(String(u.id), u.displayName?.trim() || u.name || u.username);
  }

  return messages.map((m) => {
    if (m.senderType !== "AGENT" || !m.senderId) return m;
    const liveName = nameMap.get(m.senderId);
    return liveName ? { ...m, senderName: liveName } : m;
  });
}

/** httpOnly cookie that remembers a returning web-chat visitor (30 days). */
/** Customer acted before agreeing to the T&C for the current session. */
export class CustomerConsentRequiredError extends Error {
  readonly code = "CONSENT_REQUIRED";
  constructor() {
    super("Silakan setujui Syarat & Ketentuan terlebih dahulu.");
    this.name = "CustomerConsentRequiredError";
  }
}

export const INBOUND_VISITOR_COOKIE = "tta_inbound_token";
export const INBOUND_VISITOR_COOKIE_MAX_AGE = 30 * 24 * 60 * 60;

export const conversationService = {
  async ensureCustomerRoomAndSession(data: {
    channelIntegrationId: string;
    accountUniqId: string;
    name?: string | null;
    phoneNumber?: string | null;
    qontakRoomId?: string | null;
  }) {
    const { customer, room } = await conversationRepository.findOrCreateCustomerRoom(data);
    // Locked check-and-create: duplicate/concurrent webhooks yield one session
    const { session: activeOrNew, created: isNewSession } =
      await conversationRepository.getOrCreateActiveSession(room.id, {
        qontakRoomId: data.qontakRoomId || undefined,
      });
    let session = await conversationRepository.getActiveSession(room.id);
    let isExistingActiveSession = false;

    if (isNewSession) {
      const created = activeOrNew;
      await conversationRepository.createMessage({
        sessionId: created.id,
        senderType: "SYSTEM",
        content: "Customer initiated a new conversation session via WhatsApp.",
      });

      // Start chatbot interaction with the associated WhatsApp channel ID
      void chatbotRuntimeService.startSessionChatbot(
        created.id,
        data.channelIntegrationId || customer.channelIntegrationId
      );

      session = await conversationRepository.getActiveSession(room.id);
    } else if (session) {
      isExistingActiveSession = true;
      if (
        data.qontakRoomId &&
        (!session.qontakRoomId || session.qontakRoomId !== data.qontakRoomId)
      ) {
        await conversationRepository.updateSessionQontakRoomId(session.id, data.qontakRoomId);
        session = await conversationRepository.getActiveSession(room.id);
      }
    }

    if (session) {
      void publishConversationListChanged(session.id);
    }

    return { customer, room, session: session!, isExistingActiveSession };
  },

  async listSessions(filter: SessionFilterInput = {}): Promise<ConversationSessionDTO[]> {
    const result = await conversationRepository.listSessionsForAgent(filter);

    return result.sessions.map((s) => {
      const latestMsg = s.messages[0] ? mapMessageDTO(s.messages[0]) : null;
      return {
        id: s.id,
        roomId: s.roomId,
        sessionToken: s.room.sessionToken,
        customerChatUrl: buildCustomerChatUrl(s.room.sessionToken),
        status: s.status as SessionStatusType,
        serviceCategory: s.serviceCategory,
        assignedAgentId: s.assignedAgentId,
        assignedAgent: s.assignedAgent,
        qontakRoomId: s.qontakRoomId || null,
        resolvedAt: s.resolvedAt ? s.resolvedAt.toISOString() : null,
        createdAt: s.createdAt.toISOString(),
        updatedAt: s.updatedAt.toISOString(),
        latestMessage: latestMsg,
        unreadCount: s._count.messages,
        customer: mapCustomerDTO(s.room.customerIdentity),
      };
    });
  },

  async getSessionDetail(sessionId: string): Promise<ConversationSessionDTO | null> {
    const raw = await conversationRepository.getSessionWithMessages(sessionId);
    if (!raw) return null;

    const messages = await resolveAgentSenderNames(raw.messages.map(mapMessageDTO));
    const latestMessage = messages.length > 0 ? messages[messages.length - 1] : null;

    return {
      id: raw.id,
      roomId: raw.roomId,
      sessionToken: raw.room.sessionToken,
      customerChatUrl: buildCustomerChatUrl(raw.room.sessionToken),
      status: raw.status as SessionStatusType,
      serviceCategory: raw.serviceCategory,
      assignedAgentId: raw.assignedAgentId,
      assignedAgent: raw.assignedAgent,
      qontakRoomId: raw.qontakRoomId || null,
      resolvedAt: raw.resolvedAt ? raw.resolvedAt.toISOString() : null,
      createdAt: raw.createdAt.toISOString(),
      updatedAt: raw.updatedAt.toISOString(),
      latestMessage,
      messages,
      unreadCount: raw._count.messages,
      customer: mapCustomerDTO(raw.room.customerIdentity),
    };
  },

  async sendAgentMessage(params: {
    sessionId: string;
    agentId: number;
    agentName: string;
    content: string;
    mediaUrl?: string | null;
    metadata?: Record<string, unknown> | null;
    tempId?: string;
    ctx: SessionActorContext;
  }): Promise<MessageDTO> {
    const current = await conversationRepository.getSessionWithMessages(params.sessionId, 1);
    if (!current) {
      throw new Error("Conversation session not found.");
    }
    if (current.status === "RESOLVED" || current.status === "CLOSED") {
      throw new Error("Cannot send messages to a resolved or closed conversation.");
    }

    assertSessionActor({ session: current, ctx: params.ctx, mode: "act" });

    // Attachments must be this agent's own uploads (bound to the room on send)
    const metadata: Record<string, unknown> = { ...(params.metadata || {}) };
    const rawAttachments = Array.isArray(metadata.attachments)
      ? (metadata.attachments as AttachmentInput[])
      : [];
    const internalKeyOf = (raw: AttachmentInput) =>
      extractMediaKey(raw.key) || extractMediaKey(raw.url);
    // External (non-storage) links, e.g. canned-response media, pass through unchanged
    const externalAttachments = rawAttachments.filter((raw) => !internalKeyOf(raw));
    const internalAttachments = rawAttachments.filter((raw) => internalKeyOf(raw));
    const mediaUrlKey = extractMediaKey(params.mediaUrl);
    const verifiedAttachments = await mediaAccessService.verifyAndBindAgentAttachments(
      params.agentId,
      current.roomId,
      mediaUrlKey ? [...internalAttachments, { key: mediaUrlKey }] : internalAttachments
    );
    if (rawAttachments.length > 0) {
      metadata.attachments = [
        ...verifiedAttachments.filter((a) =>
          internalAttachments.some((raw) => internalKeyOf(raw) === a.key)
        ),
        ...externalAttachments,
      ];
    } else {
      delete metadata.attachments;
    }
    const mediaUrl = mediaUrlKey ? buildMediaPreviewPath(mediaUrlKey) : params.mediaUrl ?? null;

    if (current.assignedAgentId === null) {
      // Supervisor takeover (only read_all holders reach this point)
      await conversationRepository.assignAgent(params.sessionId, params.agentId);
      const takeoverMsg = await conversationRepository.createMessage({
        sessionId: params.sessionId,
        senderType: "SYSTEM",
        content: `Percakapan diambil alih oleh ${params.agentName}.`,
      });
      void publishRealtimeEvent({
        type: "conversation.message.created",
        scope: `session:${params.sessionId}`,
        entityId: takeoverMsg.id,
        payload: mapMessageDTO(takeoverMsg),
      });
    } else if (
      current.assignedAgentId === params.agentId &&
      current.status !== "ACTIVE"
    ) {
      // Assignee's first reply activates a round-robin–assigned session
      await conversationRepository.assignAgent(params.sessionId, params.agentId);
    }

    const created = await conversationRepository.createMessage({
      sessionId: params.sessionId,
      senderType: "AGENT",
      senderId: String(params.agentId),
      content: params.content,
      mediaUrl,
      metadata: {
        ...metadata,
        senderName: params.agentName,
      },
    });

    const dto: MessageDTO = {
      ...mapMessageDTO(created),
      tempId: params.tempId,
    };

    void publishRealtimeEvent({
      type: "conversation.message.created",
      scope: `session:${params.sessionId}`,
      entityId: dto.id,
      payload: dto,
    });

    void publishConversationListChanged(params.sessionId);

    return dto;
  },

  async markSessionRead(sessionId: string, ctx: SessionActorContext): Promise<void> {
    const current = await conversationRepository.getSessionWithMessages(sessionId, 1);
    if (!current) {
      throw new Error("Conversation session not found.");
    }
    assertSessionActor({ session: current, ctx, mode: "view" });
    await conversationRepository.markCustomerMessagesAsRead(sessionId);
  },

  async resolveSession(
    sessionId: string,
    actorName: string,
    ctx: SessionActorContext
  ): Promise<ConversationSessionDTO | null> {
    const current = await conversationRepository.getSessionWithMessages(sessionId, 1);
    if (!current) {
      throw new Error("Conversation session not found.");
    }
    assertSessionActor({ session: current, ctx, mode: "act" });
    if (current.status === "RESOLVED" || current.status === "CLOSED") {
      return this.getSessionDetail(sessionId);
    }

    await conversationRepository.resolveSession(sessionId);
    const sysMsg = await conversationRepository.createMessage({
      sessionId,
      senderType: "SYSTEM",
      content: `Conversation resolved by ${actorName}.`,
    });

    const sysDto = mapMessageDTO(sysMsg);

    void publishRealtimeEvent({
      type: "conversation.message.created",
      scope: `session:${sessionId}`,
      entityId: sysDto.id,
      payload: sysDto,
    });

    void publishConversationListChanged(sessionId);

    // Trigger outbound Qontak Resolve Room API asynchronously
    const targetQontakRoomId =
      current.qontakRoomId ||
      (await conversationRepository.findLatestQontakRoomId(current.roomId));

    if (targetQontakRoomId) {
      resolveQontakRoom(targetQontakRoomId)
        .then(async (res) => {
          if (res.success) {
            console.info(`[Qontak] Room ${targetQontakRoomId} resolved successfully on Qontak.`);
          } else {
            console.warn(
              `[Qontak] Resolve room ${targetQontakRoomId} returned HTTP ${res.httpCode}: ${res.message}. Enqueueing retry job.`
            );
            void enqueueQontakResolveRetry({
              qontakRoomId: targetQontakRoomId,
              sessionId,
              channelId: current.room.customerIdentity.channelIntegrationId,
              senderNumber: current.room.customerIdentity.accountUniqId,
              senderName: current.room.customerIdentity.name,
              triggeredBy: `Agent (${actorName})`,
            });
          }

          try {
            await webhookRepository.createWebhookEvent({
              event: "crm_resolve_qontak_room",
              roomId: targetQontakRoomId,
              channelId: current.room.customerIdentity.channelIntegrationId,
              senderNumber: current.room.customerIdentity.accountUniqId,
              senderName: current.room.customerIdentity.name,
              status: res.success ? "accepted" : "failed",
              detail: `Triggered by agent (${actorName}): ${res.message || (res.success ? "Resolved in Qontak" : "Failed")}`,
            });
          } catch {
            // Ignore audit log error
          }
        })
        .catch((err) => {
          console.error(
            `[Qontak] Unexpected error resolving room ${targetQontakRoomId}:`,
            err
          );
        });
    }

    return this.getSessionDetail(sessionId);
  },

  async autoResolveExpiredSession(sessionId: string): Promise<void> {
    const current = await conversationRepository.getSessionWithMessages(sessionId, 1);
    if (!current) return;
    if (current.status === "RESOLVED" || current.status === "CLOSED") return;

    await conversationRepository.resolveSession(sessionId);
    const sysMsg = await conversationRepository.createMessage({
      sessionId,
      senderType: "SYSTEM",
      content: "🔒 Sesi percakapan telah diselesaikan otomatis oleh sistem karena tidak ada aktivitas selama 24 jam.",
    });

    const sysDto = mapMessageDTO(sysMsg);

    void publishRealtimeEvent({
      type: "conversation.message.created",
      scope: `session:${sessionId}`,
      entityId: sysDto.id,
      payload: sysDto,
    });

    void publishRealtimeEvent({
      type: "conversation.session.updated",
      scope: `session:${sessionId}`,
      entityId: sessionId,
      payload: {
        sessionId,
        status: "RESOLVED",
        resolvedAt: new Date().toISOString(),
      },
    });

    void publishConversationListChanged(sessionId);

    // Trigger outbound Qontak Resolve Room API asynchronously if linked
    const targetQontakRoomId =
      current.qontakRoomId ||
      (await conversationRepository.findLatestQontakRoomId(current.roomId));

    if (targetQontakRoomId) {
      resolveQontakRoom(targetQontakRoomId)
        .then(async (res) => {
          if (res.success) {
            console.info(`[Qontak] Room ${targetQontakRoomId} auto-resolved successfully on Qontak.`);
          } else {
            console.warn(
              `[Qontak] Auto-resolve room ${targetQontakRoomId} returned HTTP ${res.httpCode}: ${res.message}. Enqueueing retry job.`
            );
            void enqueueQontakResolveRetry({
              qontakRoomId: targetQontakRoomId,
              sessionId,
              channelId: current.room.customerIdentity.channelIntegrationId,
              senderNumber: current.room.customerIdentity.accountUniqId,
              senderName: current.room.customerIdentity.name,
              triggeredBy: "System (24h Inactivity Auto-Resolve)",
            });
          }

          try {
            await webhookRepository.createWebhookEvent({
              event: "crm_resolve_qontak_room",
              roomId: targetQontakRoomId,
              channelId: current.room.customerIdentity.channelIntegrationId,
              senderNumber: current.room.customerIdentity.accountUniqId,
              senderName: current.room.customerIdentity.name,
              status: res.success ? "accepted" : "failed",
              detail: `Auto-resolved due to 24h inactivity: ${res.message || (res.success ? "Resolved in Qontak" : "Failed")}`,
            });
          } catch {
            // Ignore audit log error
          }
        })
        .catch((err) => {
          console.error(
            `[Qontak] Unexpected error auto-resolving room ${targetQontakRoomId}:`,
            err
          );
        });
    }
  },

  async resolveAllExpiredSessions(): Promise<number> {
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const activeSessions = await prisma.conversationSession.findMany({
      where: {
        status: { in: ["BOT", "QUEUED", "ACTIVE"] },
        createdAt: { lte: twentyFourHoursAgo },
      },
      select: {
        id: true,
        createdAt: true,
      },
    });

    let resolvedCount = 0;
    for (const s of activeSessions) {
      const latestMsg = await prisma.message.findFirst({
        where: { sessionId: s.id },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      });

      const lastActivityTime = latestMsg ? latestMsg.createdAt.getTime() : s.createdAt.getTime();
      if (Date.now() - lastActivityTime >= 24 * 60 * 60 * 1000) {
        await this.autoResolveExpiredSession(s.id);
        resolvedCount++;
      }
    }

    return resolvedCount;
  },

  /**
   * Housekeeping: remove web visitors who opened a chat room but never sent or
   * received a single message (abandoned starts). Cascades to room/sessions.
   */
  async cleanupAbandonedInboundVisitors(olderThan: Date): Promise<number> {
    const res = await prisma.customerIdentity.deleteMany({
      where: {
        channelIntegrationId: "WEB_INBOUND",
        createdAt: { lt: olderThan },
        tickets: { none: {} },
        OR: [
          { room: { is: null } },
          { room: { sessions: { none: { messages: { some: {} } } } } },
        ],
      },
    });
    return res.count;
  },

  /**
   * Read-only lookup of a returning web visitor's room by the visitor cookie.
   * Never writes: safe to call from GET /inbound (crawlers, link previews).
   */
  async findInboundVisitorRoom(visitorToken: string | null | undefined): Promise<string | null> {
    const cleanToken = (visitorToken || "").trim();
    if (!cleanToken || cleanToken.length > 128) return null;

    const existing = await prisma.customerIdentity.findUnique({
      where: {
        channelIntegrationId_accountUniqId: {
          channelIntegrationId: "WEB_INBOUND",
          accountUniqId: cleanToken,
        },
      },
      select: { room: { select: { sessionToken: true } } },
    });
    return existing?.room?.sessionToken ?? null;
  },

  async resolveOrCreateInboundVisitorRoom(params: {
    visitorToken?: string | null;
    referrer?: string | null;
    source?: string | null;
  }): Promise<{ sessionToken: string; visitorToken: string; isNew: boolean }> {
    let referrerDomain = "";
    if (params.referrer) {
      try {
        const url = new URL(params.referrer);
        referrerDomain = url.hostname;
      } catch {
        referrerDomain = params.referrer.replace(/^https?:\/\//i, "").split("/")[0] || "";
      }
    }
    if (!referrerDomain && params.source) {
      referrerDomain = params.source.trim();
    }
    if (!referrerDomain) {
      referrerDomain = "tongtji.com";
    }

    if (params.visitorToken && params.visitorToken.trim().length > 0) {
      const cleanToken = params.visitorToken.trim();
      const existingCustomer = await prisma.customerIdentity.findUnique({
        where: {
          channelIntegrationId_accountUniqId: {
            channelIntegrationId: "WEB_INBOUND",
            accountUniqId: cleanToken,
          },
        },
        include: {
          room: {
            include: {
              sessions: {
                orderBy: { createdAt: "desc" },
                take: 1,
              },
            },
          },
        },
      });

      if (existingCustomer && existingCustomer.room) {
        const latestSession = existingCustomer.room.sessions[0];
        if (
          latestSession &&
          (latestSession.status === "BOT" ||
            latestSession.status === "QUEUED" ||
            latestSession.status === "ACTIVE")
        ) {
          const latestMsg = await prisma.message.findFirst({
            where: { sessionId: latestSession.id },
            orderBy: { createdAt: "desc" },
            select: { createdAt: true },
          });
          const lastActivityTime = latestMsg
            ? latestMsg.createdAt.getTime()
            : latestSession.createdAt.getTime();

          if (Date.now() - lastActivityTime >= 24 * 60 * 60 * 1000) {
            await this.autoResolveExpiredSession(latestSession.id);
          }
        }

        return {
          sessionToken: existingCustomer.room.sessionToken,
          visitorToken: cleanToken,
          isNew: false,
        };
      }
    }

    const newVisitorToken = `web_${crypto.randomBytes(16).toString("hex")}`;
    const displayName = `Pengunjung (${referrerDomain})`;

    const { room } = await conversationRepository.findOrCreateCustomerRoom({
      channelIntegrationId: "WEB_INBOUND",
      accountUniqId: newVisitorToken,
      name: displayName,
    });

    return {
      sessionToken: room.sessionToken,
      visitorToken: newVisitorToken,
      isNew: true,
    };
  },

  async transferSession(params: {
    sessionId: string;
    targetAgentId?: number | null;
    serviceCategory?: string | null;
    reason?: string | null;
    actorId: number;
    actorName: string;
    ctx: SessionActorContext;
  }): Promise<ConversationSessionDTO | null> {
    const current = await conversationRepository.getSessionWithMessages(params.sessionId, 1);
    if (!current) {
      throw new Error("Conversation session not found.");
    }
    if (current.status === "RESOLVED" || current.status === "CLOSED") {
      throw new Error("Cannot transfer a resolved or closed conversation.");
    }

    assertSessionActor({ session: current, ctx: params.ctx, mode: "act" });

    // Determine target agent label (target must be a configured agent)
    let targetLabel = "";
    if (params.targetAgentId) {
      if (params.targetAgentId === current.assignedAgentId) {
        throw new Error("Conversation is already assigned to this agent.");
      }
      const targetUser = await prisma.user.findUnique({
        where: { id: params.targetAgentId },
        select: { id: true, name: true, displayName: true, specialization: true, isActive: true },
      });
      if (!targetUser || !targetUser.specialization || !targetUser.isActive) {
        throw new Error("Target user is not an active configured agent.");
      }
      targetLabel = `agent ${targetUser.displayName?.trim() || targetUser.name}`;
    } else if (params.serviceCategory) {
      targetLabel = `${params.serviceCategory} queue`;
    } else {
      targetLabel = "general queue";
    }

    if (params.serviceCategory && params.targetAgentId) {
      targetLabel = `${targetLabel} (${params.serviceCategory})`;
    }

    await conversationRepository.transferSession(params.sessionId, {
      assignedAgentId: params.targetAgentId,
      serviceCategory: params.serviceCategory,
    });

    const cleanReason = params.reason?.trim();
    const auditContent = cleanReason
      ? `Conversation transferred by ${params.actorName} to ${targetLabel}. Reason: ${cleanReason}`
      : `Conversation transferred by ${params.actorName} to ${targetLabel}.`;

    const sysMsg = await conversationRepository.createMessage({
      sessionId: params.sessionId,
      senderType: "SYSTEM",
      content: auditContent,
    });

    const sysDto = mapMessageDTO(sysMsg);

    void publishRealtimeEvent({
      type: "conversation.message.created",
      scope: `session:${params.sessionId}`,
      entityId: sysDto.id,
      payload: sysDto,
    });

    const updatedDetail = await this.getSessionDetail(params.sessionId);

    void publishRealtimeEvent({
      type: "conversation.session.updated",
      scope: `session:${params.sessionId}`,
      entityId: params.sessionId,
      payload: updatedDetail,
    });

    void publishConversationListChanged(params.sessionId);

    // Published last (same Redis connection preserves order): the previous
    // assignee still receives the transfer notice above, then loses the stream.
    void publishSessionAccessChanged(params.sessionId);

    if (params.targetAgentId && params.targetAgentId !== params.actorId) {
      const customerLabel =
        current.room.customerIdentity.name ||
        current.room.customerIdentity.phoneNumber ||
        "Pelanggan";
      void enqueueNotification({
        recipientUserId: params.targetAgentId,
        title: `Transfer Chat dari ${params.actorName}`,
        body: cleanReason
          ? `${customerLabel}: ${cleanReason}`
          : `Percakapan dengan ${customerLabel} telah ditransfer kepada Anda.`,
        deepLink: `/live-chat?sessionId=${encodeURIComponent(params.sessionId)}`,
        metadata: {
          kind: "session_transferred",
          sessionId: params.sessionId,
          transferredBy: params.actorName,
        },
      });
    }

    return updatedDetail;
  },

  /**
   * Resend the customer's personal web-chat link via Mekari Qontak's approved
   * WhatsApp Outbound Direct Template API. Works on both active and resolved/closed
   * sessions so customers outside the 24-hour window can still be reached.
   */
  async sendFollowUp(params: {
    sessionId: string;
    agentId: number;
    agentName: string;
    ctx: SessionActorContext;
  }): Promise<MessageDTO> {
    const current = await conversationRepository.getSessionWithMessages(params.sessionId, 1);
    if (!current) {
      throw new Error("Conversation session not found.");
    }

    assertSessionActor({ session: current, ctx: params.ctx, mode: "act" });

    const customer = current.room.customerIdentity;
    if (
      !customer.channelIntegrationId ||
      customer.channelIntegrationId.toUpperCase() === "WEB_INBOUND"
    ) {
      throw new Error("Pelanggan ini berasal dari web chat tanpa saluran WhatsApp.");
    }

    const toNumber = (customer.phoneNumber || customer.accountUniqId || "").trim();
    if (!toNumber) {
      throw new Error("Nomor WhatsApp pelanggan tidak tersedia.");
    }

    const settingsMap = await webhookRepository.getSettingsMap();
    const templateId = (settingsMap[WEBHOOK_SETTING_KEYS.FOLLOW_UP_TEMPLATE_ID] || "").trim();
    if (!templateId) {
      throw new Error(
        "Follow-up WhatsApp template ID belum dikonfigurasi di Settings → Webhook."
      );
    }

    const personalChatLink = buildCustomerChatUrl(current.room.sessionToken);
    const result = await sendWhatsAppTemplateMessage({
      toNumber,
      toName: customer.name || toNumber,
      messageTemplateId: templateId,
      channelIntegrationId: customer.channelIntegrationId,
      languageCode: "id",
      bodyParams: [
        {
          key: "1",
          value: "link",
          valueText: personalChatLink,
        },
      ],
    });

    if (result.status !== "accepted") {
      throw new Error(
        result.detail || `Gagal mengirim follow-up WhatsApp (HTTP ${result.httpCode}).`
      );
    }

    const sysMsg = await conversationRepository.createMessage({
      sessionId: current.id,
      senderType: "SYSTEM",
      senderId: String(params.agentId),
      content: `Follow-up WhatsApp terkirim ke pelanggan oleh ${params.agentName}.`,
      metadata: {
        type: "FOLLOW_UP_SENT",
        sentBy: params.agentName,
        sentById: params.agentId,
        qontakMessageId: result.messageId ?? null,
      },
    });

    const sysDto = mapMessageDTO(sysMsg);

    void publishRealtimeEvent({
      type: "conversation.message.created",
      scope: `session:${current.id}`,
      entityId: sysDto.id,
      payload: sysDto,
    });

    return sysDto;
  },

  /**
   * Agents eligible as transfer targets (users with a configured specialization).
   * Deliberately omits contact details such as email.
   */
  async listTransferableAgents(): Promise<
    { id: number; name: string; displayName?: string | null; username: string; specialization: string | null }[]
  > {
    const agents = await assignmentService.listAgents({ activeOnly: true });
    return agents.map((a) => ({
      id: a.id,
      name: a.name,
      displayName: a.displayName,
      username: a.username,
      specialization: a.specialization,
    }));
  },

  async getCustomerChatData(sessionToken: string) {
    const [initialRoom, tncConfig] = await Promise.all([
      conversationRepository.findRoomByToken(sessionToken),
      tncService.getTncConfig(),
    ]);
    if (!initialRoom) return null;

    let room = initialRoom;
    let latestSession = room.sessions[0] || null;

    if (
      latestSession &&
      (latestSession.status === "BOT" ||
        latestSession.status === "QUEUED" ||
        latestSession.status === "ACTIVE")
    ) {
      const sessionMessages = ((room as { latestSessionMessages?: { sessionId: string; createdAt: Date }[] }).latestSessionMessages || []).filter(
        (m) => m.sessionId === latestSession!.id
      );
      const lastMsg = sessionMessages[sessionMessages.length - 1];
      const lastActivityTime = lastMsg
        ? new Date(lastMsg.createdAt).getTime()
        : new Date(latestSession.createdAt).getTime();

      if (Date.now() - lastActivityTime >= 24 * 60 * 60 * 1000) {
        await this.autoResolveExpiredSession(latestSession.id);
        const refreshed = await conversationRepository.findRoomByToken(sessionToken);
        if (refreshed) {
          room = refreshed;
          latestSession = room.sessions[0] || null;
        }
      }
    }
    const baseCustomer = mapCustomerDTO(room.customerIdentity);
    const hasSessionConsent = evaluateSessionConsent({
      tncIsActive: tncConfig.isActive,
      hasAcceptedConsent: room.customerIdentity.hasAcceptedConsent,
      consentAcceptedAt: room.customerIdentity.consentAcceptedAt,
      latestSession: latestSession
        ? {
            status: latestSession.status,
            createdAt: latestSession.createdAt,
          }
        : null,
    });

    const customer: CustomerIdentityDTO = {
      ...baseCustomer,
      hasAcceptedConsent: hasSessionConsent,
    };

    if (!latestSession) {
      return {
        room: {
          id: room.id,
          sessionToken: room.sessionToken,
        },
        customer,
        session: null,
        messages: [],
        hasOlderSessions: false,
        tncConfig,
      };
    }

    const rawList =
      (room as { latestSessionMessages?: unknown[] }).latestSessionMessages || [];
    let messages = await resolveAgentSenderNames(
      (rawList as Parameters<typeof mapMessageDTO>[0][]).map(mapMessageDTO)
    );

    // If session has no dialogue yet (only SYSTEM message or empty), trigger initial chatbot response
    const hasDialogue = messages.some(
      (m) => m.senderType === "BOT" || m.senderType === "CUSTOMER" || m.senderType === "AGENT"
    );
    if (!hasDialogue && latestSession.status !== "RESOLVED" && latestSession.status !== "CLOSED") {
      const botMsg = await chatbotRuntimeService.startSessionChatbot(
        latestSession.id,
        room.customerIdentity.channelIntegrationId
      );
      if (botMsg) {
        messages = [...messages, botMsg];
      }
    }
    return {
      room: {
        id: room.id,
        sessionToken: room.sessionToken,
      },
      customer,
      session: {
        id: latestSession.id,
        roomId: latestSession.roomId,
        sessionToken: room.sessionToken,
        status: latestSession.status as SessionStatusType,
        serviceCategory: latestSession.serviceCategory,
        assignedAgentId: latestSession.assignedAgentId,
        assignedAgent: latestSession.assignedAgent,
        resolvedAt: latestSession.resolvedAt ? latestSession.resolvedAt.toISOString() : null,
        createdAt: latestSession.createdAt.toISOString(),
        updatedAt: latestSession.updatedAt.toISOString(),
        unreadCount: 0,
        customer,
      },
      messages,
      hasOlderSessions: Boolean((room as { hasOlderSessions?: boolean }).hasOlderSessions),
      tncConfig: tncConfig as TncConfigDTO,
    };
  },

  async loadOlderCustomerSession(sessionToken: string, beforeSessionId: string) {
    const room = await conversationRepository.findRoomRefByToken(sessionToken);
    if (!room) throw new Error("Conversation room not found");

    const result = await conversationRepository.findOlderCustomerSession(
      room.id,
      beforeSessionId
    );
    return {
      sessionId: result.sessionId,
      messages: await resolveAgentSenderNames(result.messages.map(mapMessageDTO)),
      hasMore: result.hasMore,
    };
  },

  /**
   * Whether the room's customer agreed to the T&C for the current session.
   * Returns null when the token matches no room.
   */
  async hasCustomerSessionConsent(sessionToken: string): Promise<boolean | null> {
    const [room, tncConfig] = await Promise.all([
      conversationRepository.findRoomConsentRefByToken(sessionToken),
      tncService.getTncConfig(),
    ]);
    if (!room) return null;
    const latest = room.sessions[0] ?? null;
    return evaluateSessionConsent({
      tncIsActive: tncConfig.isActive,
      hasAcceptedConsent: room.customerIdentity.hasAcceptedConsent,
      consentAcceptedAt: room.customerIdentity.consentAcceptedAt,
      latestSession: latest ? { status: latest.status, createdAt: latest.createdAt } : null,
    });
  },

  async startNewCustomerSession(sessionToken: string) {
    const room = await conversationRepository.findRoomByToken(sessionToken);
    if (!room) throw new Error("Conversation room not found");

    const { session: ensured, created: isNewSession } =
      await conversationRepository.getOrCreateActiveSession(room.id);
    let activeSession: { id: string } | null = ensured;
    const newMessages: MessageDTO[] = [];

    if (isNewSession) {
      const created = ensured;
      const sysMsg = await conversationRepository.createMessage({
        sessionId: created.id,
        senderType: "SYSTEM",
        content: "Customer initiated a new conversation session via Web Chat.",
      });
      newMessages.push(mapMessageDTO(sysMsg));

      const botMsg = await chatbotRuntimeService.startSessionChatbot(
        created.id,
        room.customerIdentity.channelIntegrationId
      );
      if (botMsg) {
        newMessages.push(botMsg);
      }

      activeSession = await conversationRepository.getActiveSession(room.id);
    }

    return {
      success: true,
      sessionId: activeSession?.id,
      messages: newMessages,
    };
  },

  async sendCustomerMessage(params: {
    token: string;
    content: string;
    metadata?: {
      attachments?: AttachmentInput[];
      flowId?: string;
      sourceNodeId?: string;
      handleId?: string;
      selectedButtonId?: string;
    } | null;
    tempId?: string;
    /** Customer's first tap/send of the session, shown next to the T&C notice. */
    acceptConsent?: boolean;
  }) {
    const room = await conversationRepository.findRoomByToken(params.token);
    if (!room) throw new Error("Conversation room not found");

    // Per-room throttle (keyed by room, so it cannot be bypassed via spoofed IPs)
    const rateLimit = await checkRateLimit({
      key: `cust-msg:${room.id}`,
      limit: 30,
      windowSeconds: 60,
    });
    if (!rateLimit.success) {
      throw new Error("Terlalu banyak pesan. Silakan tunggu sebentar.");
    }

    // Attachments must be this room's own customer uploads; rebuild metadata
    // from server-trusted values only.
    const verifiedAttachments = await mediaAccessService.verifyCustomerAttachments(
      room.id,
      params.metadata?.attachments ?? []
    );
    const safeMetadata: Record<string, unknown> = {};
    if (verifiedAttachments.length > 0) safeMetadata.attachments = verifiedAttachments;
    for (const field of ["flowId", "sourceNodeId", "handleId", "selectedButtonId"] as const) {
      const value = params.metadata?.[field];
      if (typeof value === "string" && value.length > 0) safeMetadata[field] = value;
    }
    const mediaUrl = verifiedAttachments[0]?.url ?? null;

    let session = room.sessions[0];
    if (session && (session.status === "BOT" || session.status === "QUEUED" || session.status === "ACTIVE")) {
      const lastMsg = await prisma.message.findFirst({
        where: { sessionId: session.id },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      });
      const lastActivityTime = lastMsg ? lastMsg.createdAt.getTime() : session.createdAt.getTime();
      if (Date.now() - lastActivityTime >= 24 * 60 * 60 * 1000) {
        await this.autoResolveExpiredSession(session.id);
        session = undefined as unknown as typeof session;
      }
    }
    // If no session exists or previous was resolved/closed, create a new queued session
    if (!session || session.status === "RESOLVED" || session.status === "CLOSED") {
      // Locked check-and-create: two quick messages can't open two sessions
      const { session: activeOrNew } = await conversationRepository.getOrCreateActiveSession(room.id);
      session = activeOrNew;
    }

    // T&C consent for this session: the first tap/send next to the notice records it.
    // (A freshly created session resets consent, and an older consentAcceptedAt
    // never satisfies a newer session, so stale room data cannot grant consent.)
    const tncConfig = await tncService.getTncConfig();
    const hasConsent = evaluateSessionConsent({
      tncIsActive: tncConfig.isActive,
      hasAcceptedConsent: room.customerIdentity.hasAcceptedConsent,
      consentAcceptedAt: room.customerIdentity.consentAcceptedAt,
      latestSession: { status: session.status, createdAt: session.createdAt },
    });
    if (!hasConsent) {
      if (!params.acceptConsent) throw new CustomerConsentRequiredError();
      await conversationRepository.updateCustomerConsent(room.customerIdentityId);
    }

    // Menu choice: must be an option the bot actually sent in this session, and is
    // allowed until an agent replies. Picking from an earlier menu rewinds the flow
    // there and takes the session out of queue/assignment.
    const choiceNodeId = safeMetadata.sourceNodeId as string | undefined;
    const choiceHandleId = (safeMetadata.handleId || safeMetadata.selectedButtonId) as
      | string
      | undefined;
    let chosenOption: { id: string; label: string } | null = null;
    let isChoiceRewind = false;
    let removedAgentId: number | null = null;
    if (choiceNodeId) {
      const botMessages = await prisma.message.findMany({
        where: { sessionId: session.id, senderType: "BOT" },
        select: { metadata: true },
      });
      chosenOption = findPromptOption(botMessages, choiceNodeId, choiceHandleId);
      if (!chosenOption) {
        throw new CustomerChoiceError("CHOICE_INVALID", CHOICE_INVALID_MESSAGE);
      }
      const agentMessageCount = await prisma.message.count({
        where: { sessionId: session.id, senderType: "AGENT" },
      });
      if (!canCustomerChangeChoice({ status: session.status, agentMessageCount })) {
        throw new CustomerChoiceError("CHOICE_LOCKED", CHOICE_LOCKED_MESSAGE);
      }
      if (session.currentFlowNodeId !== choiceNodeId) {
        // Double tap: the same pick as the customer's last message is not a new choice
        const lastCustomerMsg = await prisma.message.findFirst({
          where: { sessionId: session.id, senderType: "CUSTOMER" },
          orderBy: { createdAt: "desc" },
          select: { metadata: true },
        });
        const lastMeta = lastCustomerMsg?.metadata as Record<string, unknown> | null | undefined;
        if (
          lastMeta?.sourceNodeId === choiceNodeId &&
          (lastMeta.handleId || lastMeta.selectedButtonId) === chosenOption.id
        ) {
          throw new CustomerChoiceError("CHOICE_INVALID", "Pilihan ini sudah dipilih.");
        }
        const rewound = await chatbotRuntimeService.rewindSessionForChoice(session.id, choiceNodeId);
        removedAgentId = rewound.previousAgentId;
        isChoiceRewind = true;
        session = { ...session, status: "BOT", assignedAgentId: null, serviceCategory: null };
      }
    }

    const created = await conversationRepository.createMessage({
      sessionId: session.id,
      senderType: "CUSTOMER",
      senderId: room.customerIdentityId,
      content: params.content,
      mediaUrl,
      metadata: Object.keys(safeMetadata).length > 0 ? safeMetadata : null,
    });

    const dto = mapMessageDTO(created);
    if (params.tempId) {
      dto.tempId = params.tempId;
    }

    void publishRealtimeEvent({
      type: "conversation.message.created",
      scope: `session:${session.id}`,
      entityId: dto.id,
      payload: dto,
    });

    void publishConversationListChanged(session.id);

    if (session.status === "ACTIVE" && session.assignedAgentId) {
      const customerLabel =
        room.customerIdentity.name ||
        room.customerIdentity.phoneNumber ||
        "Pelanggan";
      void enqueueNotification({
        recipientUserId: session.assignedAgentId,
        title: `Pesan Baru dari ${customerLabel}`,
        body:
          params.content.length > 120
            ? `${params.content.slice(0, 117)}...`
            : params.content,
        deepLink: `/live-chat?sessionId=${encodeURIComponent(session.id)}`,
        metadata: {
          kind: "customer_message",
          sessionId: session.id,
          messageId: dto.id,
        },
      });
    }

    if (isChoiceRewind && chosenOption) {
      const pill = await conversationRepository.createMessage({
        sessionId: session.id,
        senderType: "SYSTEM",
        content: `Pelanggan mengubah pilihan menjadi '${chosenOption.label}'.`,
      });
      const pillDto = mapMessageDTO(pill);
      void publishRealtimeEvent({
        type: "conversation.message.created",
        scope: `session:${session.id}`,
        entityId: pillDto.id,
        payload: pillDto,
      });
      // The removed agent loses access: their open chat / list updates live
      if (removedAgentId) void publishSessionAccessChanged(session.id);
    }

    // Progress chatbot flow if session is in BOT mode or customer selected an option/button
    if (session.status === "BOT" || choiceNodeId) {
      // flowId comes from the session (set by the bot), never from the browser
      void chatbotRuntimeService.handleCustomerChoice(session.id, {
        sourceNodeId: choiceNodeId,
        handleId: choiceHandleId,
      });
    }

    return dto;
  },
};
