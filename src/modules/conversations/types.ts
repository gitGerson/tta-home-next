// -----------------------------------------------------------------------------
// Live Chat & Conversations Domain Types (Minimal Schema)
// -----------------------------------------------------------------------------

export type SessionStatusType = "QUEUED" | "ACTIVE" | "RESOLVED" | "CLOSED";
export type SenderTypeEnum = "CUSTOMER" | "AGENT" | "BOT" | "SYSTEM";

export interface CustomerIdentityDTO {
  id: string;
  channelIntegrationId: string;
  accountUniqId: string;
  name: string | null;
  phoneNumber: string | null;
  hasAcceptedConsent: boolean;
  consentAcceptedAt: Date | null;
  createdAt: Date;
}

export interface ConversationRoomDTO {
  id: string;
  customerIdentityId: string;
  sessionToken: string;
  customer: CustomerIdentityDTO;
  createdAt: Date;
}

export interface MessageDTO {
  id: string;
  sessionId: string;
  senderType: SenderTypeEnum;
  senderId: string | null;
  content: string;
  mediaUrl: string | null;
  metadata?: Record<string, unknown> | null;
  readAt: Date | null;
  createdAt: Date;
}

export interface ConversationSessionDTO {
  id: string;
  roomId: string;
  status: SessionStatusType;
  serviceCategory: string | null;
  assignedAgentId: number | null;
  assignedAgent?: {
    id: number;
    name: string;
    username: string;
  } | null;
  resolvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  latestMessage?: MessageDTO | null;
  messages?: MessageDTO[];
  unreadCount?: number;
  customer?: CustomerIdentityDTO | null;
}

export interface SessionFilterInput {
  status?: SessionStatusType;
  assignedAgentId?: number | null;
  serviceCategory?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface SendMessageInput {
  sessionId: string;
  senderType: SenderTypeEnum;
  senderId?: string | null;
  content: string;
  mediaUrl?: string | null;
  metadata?: Record<string, unknown> | null;
}
