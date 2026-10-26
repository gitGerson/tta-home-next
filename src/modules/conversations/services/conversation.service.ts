import { publishRealtimeEvent } from "@/realtime/publisher";
import { conversationRepository } from "../repositories/conversation.repository";
import type {
  ConversationSessionDTO,
  CustomerIdentityDTO,
  MessageDTO,
  SenderTypeEnum,
  SessionFilterInput,
  SessionStatusType,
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

export const conversationService = {
  async ensureCustomerRoomAndSession(data: {
    channelIntegrationId: string;
    accountUniqId: string;
    name?: string | null;
    phoneNumber?: string | null;
  }) {
    const { customer, room } = await conversationRepository.findOrCreateCustomerRoom(data);
    const existingSession = await conversationRepository.getActiveSession(room.id);
    let session = existingSession;

    if (!session) {
      const created = await conversationRepository.createSession(room.id);
      await conversationRepository.createMessage({
        sessionId: created.id,
        senderType: "SYSTEM",
        content: "Customer initiated a new conversation session via WhatsApp.",
      });
      session = await conversationRepository.getActiveSession(room.id);
    }

    if (session) {
      void publishRealtimeEvent({
        type: "conversation.session.updated",
        scope: "conversations:list",
        entityId: session.id,
        payload: { sessionId: session.id },
      });
    }

    return { customer, room, session: session! };
  },

  async listSessions(filter: SessionFilterInput = {}): Promise<ConversationSessionDTO[]> {
    const result = await conversationRepository.listSessionsForAgent(filter);

    return result.sessions.map((s) => {
      const latestMsg = s.messages[0] ? mapMessageDTO(s.messages[0]) : null;
      return {
        id: s.id,
        roomId: s.roomId,
        status: s.status as SessionStatusType,
        serviceCategory: s.serviceCategory,
        assignedAgentId: s.assignedAgentId,
        assignedAgent: s.assignedAgent,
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

    const messages = raw.messages.map(mapMessageDTO);
    const latestMessage = messages.length > 0 ? messages[messages.length - 1] : null;

    return {
      id: raw.id,
      roomId: raw.roomId,
      status: raw.status as SessionStatusType,
      serviceCategory: raw.serviceCategory,
      assignedAgentId: raw.assignedAgentId,
      assignedAgent: raw.assignedAgent,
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
  }): Promise<MessageDTO> {
    const current = await conversationRepository.getSessionWithMessages(params.sessionId, 1);
    if (!current) {
      throw new Error("Conversation session not found.");
    }
    if (current.status === "RESOLVED" || current.status === "CLOSED") {
      throw new Error("Cannot send messages to a resolved or closed conversation.");
    }

    // Automatically claim/activate session if queued or in bot state
    if (current.status === "QUEUED" || current.status === "BOT" || !current.assignedAgentId) {
      await conversationRepository.assignAgent(params.sessionId, params.agentId);
    }

    const created = await conversationRepository.createMessage({
      sessionId: params.sessionId,
      senderType: "AGENT",
      senderId: String(params.agentId),
      content: params.content,
      mediaUrl: params.mediaUrl,
      metadata: {
        ...(params.metadata || {}),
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

    void publishRealtimeEvent({
      type: "conversation.session.updated",
      scope: "conversations:list",
      entityId: params.sessionId,
      payload: {
        sessionId: params.sessionId,
        latestMessage: dto,
      },
    });

    return dto;
  },

  async markSessionRead(sessionId: string): Promise<void> {
    await conversationRepository.markCustomerMessagesAsRead(sessionId);
  },

  async resolveSession(
    sessionId: string,
    actorName: string
  ): Promise<ConversationSessionDTO | null> {
    const current = await conversationRepository.getSessionWithMessages(sessionId, 1);
    if (!current) {
      throw new Error("Conversation session not found.");
    }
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

    void publishRealtimeEvent({
      type: "conversation.session.updated",
      scope: "conversations:list",
      entityId: sessionId,
      payload: {
        sessionId,
        status: "RESOLVED",
      },
    });

    return this.getSessionDetail(sessionId);
  },
};
