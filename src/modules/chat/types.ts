export interface ChatUserDTO {
  id: number;
  username: string;
  name: string;
  displayName: string | null;
  profilePicture: string | null;
}

export interface ChatAttachmentDTO {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  isImage: boolean;
  url: string;
}

export interface ChatReplyDTO {
  id: string;
  senderId: number;
  authorName: string;
  snippet: string;
}

export interface ChatMessageDTO {
  id: string;
  conversationId: string;
  senderId: number;
  content: string;
  replyTo?: ChatReplyDTO | null;
  createdAt: string;
  attachments: ChatAttachmentDTO[];
}

export interface ChatConversationDTO {
  id: string;
  peer: ChatUserDTO;
  lastMessage: ChatMessageDTO | null;
  lastMessageAt: string | null;
  unreadCount: number;
  myLastReadAt: string | null;
  peerLastReadAt: string | null;
}

export type ChatRealtimeEvent =
  | {
      type: "message.created";
      conversationId: string;
      message: ChatMessageDTO;
    }
  | {
      type: "conversation.read";
      conversationId: string;
      readerId: number;
      readAt: string;
    }
  | {
      type: "typing";
      conversationId: string;
      userId: number;
      isTyping: boolean;
      occurredAt: string;
    };
