// -----------------------------------------------------------------------------
// Live Chat & Conversations Domain Types (Minimal Schema)
// -----------------------------------------------------------------------------

export type SessionStatusType = "BOT" | "QUEUED" | "ACTIVE" | "RESOLVED" | "CLOSED";
export type SenderTypeEnum = "CUSTOMER" | "AGENT" | "BOT" | "SYSTEM";

export interface CustomerIdentityDTO {
  id: string;
  channelIntegrationId: string;
  accountUniqId: string;
  name: string | null;
  phoneNumber: string | null;
  hasAcceptedConsent: boolean;
  consentAcceptedAt: string | null;
  createdAt: string;
}

export interface ConversationRoomDTO {
  id: string;
  customerIdentityId: string;
  sessionToken: string;
  customer: CustomerIdentityDTO;
  createdAt: string;
}

export interface MessageDTO {
  id: string;
  tempId?: string;
  sessionId: string;
  senderType: SenderTypeEnum;
  senderId: string | null;
  senderName?: string | null;
  content: string;
  mediaUrl: string | null;
  metadata?: Record<string, unknown> | null;
  readAt: string | null;
  createdAt: string;
  pending?: boolean;
}

export interface ConversationSessionDTO {
  id: string;
  roomId: string;
  sessionToken?: string;
  /** Absolute customer web-chat link on the customer domain (agents' "Open Customer View"). */
  customerChatUrl?: string;
  status: SessionStatusType;
  serviceCategory: string | null;
  assignedAgentId: number | null;
  assignedAgent?: {
    id: number;
    name: string;
    displayName?: string | null;
    username: string;
  } | null;
  qontakRoomId?: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  latestMessage?: MessageDTO | null;
  messages?: MessageDTO[];
  unreadCount: number;
  customer: CustomerIdentityDTO;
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

export interface ConversationActionResponse<T = undefined> {
  success: boolean;
  message?: string;
  data?: T;
}

export type ConversationGroupColor =
  | "emerald"
  | "blue"
  | "amber"
  | "purple"
  | "rose"
  | "indigo"
  | "teal"
  | "slate";

export interface ConversationGroupDTO {
  id: string;
  name: string;
  color: ConversationGroupColor;
  count: number;
  createdAt: string;
}

export interface ConversationGroupStateDTO {
  groups: ConversationGroupDTO[];
  /** Maps sessionId -> groupId for the current authenticated user. */
  assignments: Record<string, string>;
}

export interface TncConfigDTO {
  isActive: boolean;
  title: string;
  subtitle: string;
  contentHtml: string;
  /** Sentence shown in the chat before the T&C link, e.g. "Dengan memilih opsi ..., Anda menyetujui" */
  consentNoticeText: string;
  version: number;
  updatedAt: string | null;
}
