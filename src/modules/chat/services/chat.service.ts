import { prisma } from "@/lib/prisma";
import { ForbiddenError } from "@/lib/access";
import type {
  ChatAttachmentDTO,
  ChatConversationDTO,
  ChatMessageDTO,
  ChatUserDTO,
} from "../types";
import { publishChatEvent } from "./chat-events";
import {
  deleteChatFileQuietly,
  isImageMime,
  type StoredChatFile,
} from "./chat-storage";

function makeDirectKey(a: number, b: number): string {
  const min = Math.min(a, b);
  const max = Math.max(a, b);
  return `${min}:${max}`;
}

function toUserDTO(user: {
  id: number;
  username: string;
  name: string;
  displayName: string | null;
  profilePicture: string | null;
}): ChatUserDTO {
  return {
    id: user.id,
    username: user.username,
    name: user.name,
    displayName: user.displayName,
    profilePicture: user.profilePicture,
  };
}

function toAttachmentDTO(att: {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
}): ChatAttachmentDTO {
  return {
    id: att.id,
    fileName: att.fileName,
    mimeType: att.mimeType,
    size: att.size,
    isImage: isImageMime(att.mimeType),
    url: `/api/chat/attachments/${att.id}`,
  };
}

function toMessageDTO(msg: {
  id: string;
  conversationId: string;
  senderId: number;
  content: string;
  createdAt: Date;
  attachments: Array<{
    id: string;
    fileName: string;
    mimeType: string;
    size: number;
  }>;
}): ChatMessageDTO {
  return {
    id: msg.id,
    conversationId: msg.conversationId,
    senderId: msg.senderId,
    content: msg.content,
    createdAt: msg.createdAt.toISOString(),
    attachments: msg.attachments.map(toAttachmentDTO),
  };
}

async function assertParticipant(conversationId: string, userId: number) {
  const conversation = await prisma.chatConversation.findUnique({
    where: { id: conversationId },
    select: {
      id: true,
      userOneId: true,
      userTwoId: true,
      userOneReadAt: true,
      userTwoReadAt: true,
    },
  });
  if (!conversation) {
    throw new Error("Conversation not found.");
  }
  if (conversation.userOneId !== userId && conversation.userTwoId !== userId) {
    throw new ForbiddenError("You are not a participant in this conversation.");
  }
  return conversation;
}

export const chatService = {
  async listAvailableUsers(currentUserId: number, query?: string): Promise<ChatUserDTO[]> {
    const trimmed = query?.trim();
    const users = await prisma.user.findMany({
      where: {
        id: { not: currentUserId },
        isActive: true,
        ...(trimmed
          ? {
              OR: [
                { username: { contains: trimmed } },
                { name: { contains: trimmed } },
                { displayName: { contains: trimmed } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        username: true,
        name: true,
        displayName: true,
        profilePicture: true,
      },
      orderBy: [{ name: "asc" }],
      take: 50,
    });
    return users.map(toUserDTO);
  },

  async listConversations(userId: number): Promise<ChatConversationDTO[]> {
    const conversations = await prisma.chatConversation.findMany({
      where: {
        OR: [{ userOneId: userId }, { userTwoId: userId }],
      },
      include: {
        userOne: {
          select: {
            id: true,
            username: true,
            name: true,
            displayName: true,
            profilePicture: true,
          },
        },
        userTwo: {
          select: {
            id: true,
            username: true,
            name: true,
            displayName: true,
            profilePicture: true,
          },
        },
        messages: {
          orderBy: { createdAt: "desc" },
          take: 1,
          include: {
            attachments: {
              select: { id: true, fileName: true, mimeType: true, size: true },
            },
          },
        },
      },
      orderBy: [{ lastMessageAt: "desc" }, { updatedAt: "desc" }],
    });

    const results = await Promise.all(
      conversations.map(async (conv) => {
        const isUserOne = conv.userOneId === userId;
        const peer = isUserOne ? conv.userTwo : conv.userOne;
        const myReadAt = isUserOne ? conv.userOneReadAt : conv.userTwoReadAt;
        const peerReadAt = isUserOne ? conv.userTwoReadAt : conv.userOneReadAt;

        const unreadCount = await prisma.chatMessage.count({
          where: {
            conversationId: conv.id,
            senderId: { not: userId },
            ...(myReadAt ? { createdAt: { gt: myReadAt } } : {}),
          },
        });

        const lastMsg = conv.messages[0] ? toMessageDTO(conv.messages[0]) : null;

        return {
          id: conv.id,
          peer: toUserDTO(peer),
          lastMessage: lastMsg,
          lastMessageAt: conv.lastMessageAt?.toISOString() ?? null,
          unreadCount,
          myLastReadAt: myReadAt?.toISOString() ?? null,
          peerLastReadAt: peerReadAt?.toISOString() ?? null,
        } satisfies ChatConversationDTO;
      })
    );

    return results;
  },

  async getTotalUnreadCount(userId: number): Promise<number> {
    const conversations = await prisma.chatConversation.findMany({
      where: {
        OR: [{ userOneId: userId }, { userTwoId: userId }],
      },
      select: {
        id: true,
        userOneId: true,
        userOneReadAt: true,
        userTwoReadAt: true,
      },
    });

    if (conversations.length === 0) return 0;

    let total = 0;
    for (const conv of conversations) {
      const myReadAt = conv.userOneId === userId ? conv.userOneReadAt : conv.userTwoReadAt;
      const count = await prisma.chatMessage.count({
        where: {
          conversationId: conv.id,
          senderId: { not: userId },
          ...(myReadAt ? { createdAt: { gt: myReadAt } } : {}),
        },
      });
      total += count;
    }
    return total;
  },

  async getOrCreateDirectConversation(
    currentUserId: number,
    peerUserId: number
  ): Promise<ChatConversationDTO> {
    if (currentUserId === peerUserId) {
      throw new Error("You cannot start a conversation with yourself.");
    }

    const peer = await prisma.user.findUnique({
      where: { id: peerUserId },
      select: {
        id: true,
        username: true,
        name: true,
        displayName: true,
        profilePicture: true,
        isActive: true,
      },
    });
    if (!peer || !peer.isActive) {
      throw new Error("Selected user is not available.");
    }

    const userOneId = Math.min(currentUserId, peerUserId);
    const userTwoId = Math.max(currentUserId, peerUserId);
    const directKey = makeDirectKey(userOneId, userTwoId);

    const conv = await prisma.chatConversation.upsert({
      where: { directKey },
      create: {
        directKey,
        userOneId,
        userTwoId,
      },
      update: {},
      include: {
        messages: {
          orderBy: { createdAt: "desc" },
          take: 1,
          include: {
            attachments: {
              select: { id: true, fileName: true, mimeType: true, size: true },
            },
          },
        },
      },
    });

    const isUserOne = conv.userOneId === currentUserId;
    const myReadAt = isUserOne ? conv.userOneReadAt : conv.userTwoReadAt;
    const peerReadAt = isUserOne ? conv.userTwoReadAt : conv.userOneReadAt;

    const unreadCount = await prisma.chatMessage.count({
      where: {
        conversationId: conv.id,
        senderId: { not: currentUserId },
        ...(myReadAt ? { createdAt: { gt: myReadAt } } : {}),
      },
    });

    return {
      id: conv.id,
      peer: toUserDTO(peer),
      lastMessage: conv.messages[0] ? toMessageDTO(conv.messages[0]) : null,
      lastMessageAt: conv.lastMessageAt?.toISOString() ?? null,
      unreadCount,
      myLastReadAt: myReadAt?.toISOString() ?? null,
      peerLastReadAt: peerReadAt?.toISOString() ?? null,
    };
  },

  async listMessages(
    userId: number,
    conversationId: string,
    limit = 50,
    before?: string
  ): Promise<{ messages: ChatMessageDTO[]; hasMore: boolean; peerLastReadAt: string | null }> {
    const conv = await assertParticipant(conversationId, userId);

    let beforeCreatedAt: Date | undefined;
    if (before) {
      const cursor = await prisma.chatMessage.findUnique({
        where: { id: before },
        select: { createdAt: true, conversationId: true },
      });
      if (cursor && cursor.conversationId === conversationId) {
        beforeCreatedAt = cursor.createdAt;
      }
    }

    const rows = await prisma.chatMessage.findMany({
      where: {
        conversationId,
        ...(beforeCreatedAt ? { createdAt: { lt: beforeCreatedAt } } : {}),
      },
      include: {
        attachments: {
          select: { id: true, fileName: true, mimeType: true, size: true },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
      take: limit + 1,
    });

    const hasMore = rows.length > limit;
    const slice = hasMore ? rows.slice(0, limit) : rows;
    slice.reverse();

    const peerReadAt =
      conv.userOneId === userId ? conv.userTwoReadAt : conv.userOneReadAt;

    return {
      messages: slice.map(toMessageDTO),
      hasMore,
      peerLastReadAt: peerReadAt?.toISOString() ?? null,
    };
  },

  async sendMessage(
    senderId: number,
    conversationId: string,
    content: string,
    files: StoredChatFile[]
  ): Promise<ChatMessageDTO> {
    const trimmed = content.trim();
    if (!trimmed && files.length === 0) {
      throw new Error("Please enter a message or attach a file.");
    }

    const conv = await assertParticipant(conversationId, senderId);
    const now = new Date();
    const isSenderOne = conv.userOneId === senderId;

    let created;
    try {
      created = await prisma.$transaction(async (tx) => {
        const msg = await tx.chatMessage.create({
          data: {
            conversationId,
            senderId,
            content: trimmed,
            createdAt: now,
            ...(files.length > 0
              ? {
                  attachments: {
                    create: files.map((f) => ({
                      fileName: f.fileName,
                      mimeType: f.mimeType,
                      size: f.size,
                      storageKey: f.storageKey,
                    })),
                  },
                }
              : {}),
          },
          include: {
            attachments: {
              select: { id: true, fileName: true, mimeType: true, size: true },
            },
          },
        });

        await tx.chatConversation.update({
          where: { id: conversationId },
          data: {
            lastMessageAt: now,
            ...(isSenderOne ? { userOneReadAt: now } : { userTwoReadAt: now }),
          },
        });

        return msg;
      });
    } catch (err) {
      // Clean up orphaned files if DB insert fails
      await Promise.all(files.map((f) => deleteChatFileQuietly(f.storageKey)));
      throw err;
    }

    const dto = toMessageDTO(created);

    // Notify both participants (sender sees other tabs synced; peer sees instant delivery)
    publishChatEvent([conv.userOneId, conv.userTwoId], {
      type: "message.created",
      conversationId,
      message: dto,
    });

    return dto;
  },

  async markConversationRead(userId: number, conversationId: string): Promise<string> {
    const conv = await assertParticipant(conversationId, userId);
    const now = new Date();
    const isUserOne = conv.userOneId === userId;

    await prisma.chatConversation.update({
      where: { id: conversationId },
      data: isUserOne ? { userOneReadAt: now } : { userTwoReadAt: now },
    });

    const readAt = now.toISOString();
    const peerId = isUserOne ? conv.userTwoId : conv.userOneId;

    publishChatEvent([userId, peerId], {
      type: "conversation.read",
      conversationId,
      readerId: userId,
      readAt,
    });

    return readAt;
  },

  async emitTyping(userId: number, conversationId: string, isTyping: boolean): Promise<void> {
    const conv = await assertParticipant(conversationId, userId);
    const peerId = conv.userOneId === userId ? conv.userTwoId : conv.userOneId;

    publishChatEvent([peerId], {
      type: "typing",
      conversationId,
      userId,
      isTyping,
      occurredAt: new Date().toISOString(),
    });
  },

  async getAttachmentForUser(userId: number, attachmentId: string) {
    const attachment = await prisma.chatAttachment.findUnique({
      where: { id: attachmentId },
      include: {
        message: {
          include: {
            conversation: {
              select: { userOneId: true, userTwoId: true },
            },
          },
        },
      },
    });
    if (!attachment) return null;

    const conv = attachment.message.conversation;
    if (conv.userOneId !== userId && conv.userTwoId !== userId) {
      throw new ForbiddenError("You do not have access to this attachment.");
    }

    return attachment;
  },
};
