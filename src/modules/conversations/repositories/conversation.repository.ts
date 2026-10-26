import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import type {
  SendMessageInput,
  SessionFilterInput,
} from "../types";

export const conversationRepository = {
  /**
   * Find or create persistent customer room mapped to Qontak identity.
   */
  async findOrCreateCustomerRoom(data: {
    channelIntegrationId: string;
    accountUniqId: string;
    name?: string | null;
    phoneNumber?: string | null;
  }) {
    return prisma.$transaction(async (tx) => {
      let customer = await tx.customerIdentity.findUnique({
        where: {
          channelIntegrationId_accountUniqId: {
            channelIntegrationId: data.channelIntegrationId,
            accountUniqId: data.accountUniqId,
          },
        },
        include: { room: true },
      });

      if (!customer) {
        customer = await tx.customerIdentity.create({
          data: {
            channelIntegrationId: data.channelIntegrationId,
            accountUniqId: data.accountUniqId,
            name: data.name || null,
            phoneNumber: data.phoneNumber || data.accountUniqId,
          },
          include: { room: true },
        });
      }

      let room = customer.room;
      if (!room) {
        const sessionToken = crypto.randomBytes(24).toString("hex");
        room = await tx.conversationRoom.create({
          data: {
            customerIdentityId: customer.id,
            sessionToken,
          },
        });
      }

      return { customer, room };
    });
  },

  /**
   * Find customer room by opaque session token.
   */
  async findRoomByToken(sessionToken: string) {
    return prisma.conversationRoom.findUnique({
      where: { sessionToken },
      include: {
        customerIdentity: true,
        sessions: {
          orderBy: { createdAt: "desc" },
          take: 1,
          include: {
            assignedAgent: {
              select: { id: true, name: true, username: true },
            },
            messages: {
              orderBy: { createdAt: "asc" },
            },
          },
        },
      },
    });
  },

  /**
   * Update consent status for a customer.
   */
  async updateCustomerConsent(customerIdentityId: string) {
    return prisma.customerIdentity.update({
      where: { id: customerIdentityId },
      data: {
        hasAcceptedConsent: true,
        consentAcceptedAt: new Date(),
      },
    });
  },

  /**
   * Get active or queued session for a room.
   */
  async getActiveSession(roomId: string) {
    return prisma.conversationSession.findFirst({
      where: {
        roomId,
        status: { in: ["QUEUED", "ACTIVE"] },
      },
      include: {
        assignedAgent: {
          select: { id: true, name: true, username: true },
        },
        messages: {
          orderBy: { createdAt: "asc" },
        },
      },
    });
  },

  /**
   * Start a new session for a room.
   */
  async createSession(roomId: string, serviceCategory?: string) {
    return prisma.conversationSession.create({
      data: {
        roomId,
        status: "QUEUED",
        serviceCategory: serviceCategory || null,
      },
      include: {
        assignedAgent: {
          select: { id: true, name: true, username: true },
        },
      },
    });
  },

  /**
   * Create a message in a session and bump session updatedAt.
   */
  async createMessage(data: SendMessageInput) {
    return prisma.$transaction(async (tx) => {
      const msg = await tx.message.create({
        data: {
          sessionId: data.sessionId,
          senderType: data.senderType,
          senderId: data.senderId || null,
          content: data.content,
          mediaUrl: data.mediaUrl || null,
          metadata: data.metadata ? (data.metadata as Prisma.InputJsonValue) : Prisma.JsonNull,
        },
      });
      await tx.conversationSession.update({
        where: { id: data.sessionId },
        data: { updatedAt: new Date() },
      });
      return msg;
    });
  },

  /**
   * Get full session details with customer and ordered messages.
   */
  async getSessionWithMessages(sessionId: string, limit = 150) {
    return prisma.conversationSession.findUnique({
      where: { id: sessionId },
      include: {
        room: {
          include: {
            customerIdentity: true,
          },
        },
        assignedAgent: {
          select: { id: true, name: true, username: true },
        },
        messages: {
          orderBy: { createdAt: "asc" },
          take: limit,
        },
        _count: {
          select: {
            messages: {
              where: {
                senderType: "CUSTOMER",
                readAt: null,
              },
            },
          },
        },
      },
    });
  },

  /**
   * Mark unread customer messages in a session as read.
   */
  async markCustomerMessagesAsRead(sessionId: string) {
    return prisma.message.updateMany({
      where: {
        sessionId,
        senderType: "CUSTOMER",
        readAt: null,
      },
      data: {
        readAt: new Date(),
      },
    });
  },

  /**
   * Get messages for a session with pagination.
   */
  async getSessionMessages(sessionId: string, limit = 50) {
    return prisma.message.findMany({
      where: { sessionId },
      orderBy: { createdAt: "asc" },
      take: limit,
    });
  },

  /**
   * Assign an agent to a session and set status to ACTIVE.
   */
  async assignAgent(sessionId: string, agentId: number) {
    return prisma.conversationSession.update({
      where: { id: sessionId },
      data: {
        assignedAgentId: agentId,
        status: "ACTIVE",
      },
      include: {
        assignedAgent: {
          select: { id: true, name: true, username: true },
        },
      },
    });
  },

  /**
   * Resolve a session.
   */
  async resolveSession(sessionId: string) {
    return prisma.conversationSession.update({
      where: { id: sessionId },
      data: {
        status: "RESOLVED",
        resolvedAt: new Date(),
      },
    });
  },

  /**
   * List sessions for agent workspace.
   */
  async listSessionsForAgent(filter: SessionFilterInput) {
    const page = Math.max(1, filter.page || 1);
    const limit = Math.min(100, Math.max(1, filter.limit || 50));
    const skip = (page - 1) * limit;

    const where: Prisma.ConversationSessionWhereInput = {};

    if (filter.status) {
      where.status = filter.status as Prisma.EnumSessionStatusFilter["equals"];
    }

    if (filter.assignedAgentId !== undefined) {
      where.assignedAgentId = filter.assignedAgentId;
    }

    if (filter.serviceCategory) {
      where.serviceCategory = filter.serviceCategory;
    }

    if (filter.search && filter.search.trim().length > 0) {
      const q = filter.search.trim();
      where.OR = [
        {
          room: {
            customerIdentity: {
              name: { contains: q },
            },
          },
        },
        {
          room: {
            customerIdentity: {
              phoneNumber: { contains: q },
            },
          },
        },
        {
          room: {
            customerIdentity: {
              accountUniqId: { contains: q },
            },
          },
        },
      ];
    }

    const [total, sessions] = await Promise.all([
      prisma.conversationSession.count({ where }),
      prisma.conversationSession.findMany({
        where,
        skip,
        take: limit,
        orderBy: { updatedAt: "desc" },
        include: {
          room: {
            include: {
              customerIdentity: true,
            },
          },
          assignedAgent: {
            select: { id: true, name: true, username: true },
          },
          messages: {
            orderBy: { createdAt: "desc" },
            take: 1,
          },
          _count: {
            select: {
              messages: {
                where: {
                  senderType: "CUSTOMER",
                  readAt: null,
                },
              },
            },
          },
        },
      }),
    ]);

    return {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      sessions,
    };
  },
};
