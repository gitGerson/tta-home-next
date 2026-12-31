"use server";

import { getSession } from "@/lib/auth";
import { hasAnyPermission } from "@/lib/access";
import { PERMISSIONS } from "@/modules/rbac/constants";
import { chatService } from "./services/chat.service";
import {
  conversationIdSchema,
  listMessagesSchema,
  openDirectConversationSchema,
  searchUsersSchema,
} from "./schemas/chat.schema";
import type {
  ChatConversationDTO,
  ChatMessageDTO,
  ChatUserDTO,
} from "./types";

type ActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string };

async function requireChatReader() {
  const session = await getSession();
  if (!session) throw new Error("Unauthorized");
  const allowed = await hasAnyPermission(session.userId, [
    PERMISSIONS.CHAT_READ,
    PERMISSIONS.CHAT_SEND,
  ]);
  if (!allowed) throw new Error("Forbidden");
  return session;
}

export async function listChatUsersAction(
  query?: string
): Promise<ActionResult<ChatUserDTO[]>> {
  try {
    const session = await requireChatReader();
    const parsed = searchUsersSchema.parse({ query });
    const users = await chatService.listAvailableUsers(session.userId, parsed.query);
    return { success: true, data: users };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to load users.",
    };
  }
}

export async function listConversationsAction(): Promise<
  ActionResult<ChatConversationDTO[]>
> {
  try {
    const session = await requireChatReader();
    const conversations = await chatService.listConversations(session.userId);
    return { success: true, data: conversations };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to load conversations.",
    };
  }
}

export async function openDirectConversationAction(
  peerUserId: number
): Promise<ActionResult<ChatConversationDTO>> {
  try {
    const session = await requireChatReader();
    const parsed = openDirectConversationSchema.parse({ peerUserId });
    const conv = await chatService.getOrCreateDirectConversation(
      session.userId,
      parsed.peerUserId
    );
    return { success: true, data: conv };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to open conversation.",
    };
  }
}

export async function listMessagesAction(input: {
  conversationId: string;
  limit?: number;
  before?: string;
}): Promise<
  ActionResult<{
    messages: ChatMessageDTO[];
    hasMore: boolean;
    peerLastReadAt: string | null;
  }>
> {
  try {
    const session = await requireChatReader();
    const parsed = listMessagesSchema.parse(input);
    const data = await chatService.listMessages(
      session.userId,
      parsed.conversationId,
      parsed.limit,
      parsed.before
    );
    return { success: true, data };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to load messages.",
    };
  }
}

export async function markConversationReadAction(
  conversationId: string
): Promise<ActionResult<{ readAt: string }>> {
  try {
    const session = await requireChatReader();
    const parsed = conversationIdSchema.parse({ conversationId });
    const readAt = await chatService.markConversationRead(
      session.userId,
      parsed.conversationId
    );
    return { success: true, data: { readAt } };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to mark conversation read.",
    };
  }
}
