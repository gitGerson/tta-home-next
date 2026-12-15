import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import type {
  SendMessageInput,
  SessionFilterInput,
} from "../types";

const SESSION_TOKEN_LETTERS = "abcdefghijklmnopqrstuvwxyz";
const SESSION_TOKEN_LETTER_COUNT = 3;

/**
 * Generate a room token made of 3 distinct lowercase letters followed by the
 * last 4 digits of the customer's phone number (e.g. "kmp6789").
 * Falls back to 4 random digits when no 4-digit phone number is available.
 */
export function generateRoomSessionToken(phoneOrId?: string | null): string {
  const pool = SESSION_TOKEN_LETTERS.split("");
  let letters = "";
  for (let i = 0; i < SESSION_TOKEN_LETTER_COUNT; i++) {
    const idx = crypto.randomInt(0, pool.length);
    letters += pool[idx];
    pool.splice(idx, 1);
  }

  const digits = (phoneOrId || "").replace(/\D/g, "");
  const suffix =
    digits.length >= 4
      ? digits.slice(-4)
      : String(crypto.randomInt(0, 10000)).padStart(4, "0");

  return `${letters}${suffix}`;
}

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
      } else {
        // Clean up mistaken channel name ("Qontak Test") or update if valid name is provided
        let newName = customer.name;
        let shouldUpdate = false;

        if (customer.name === "Qontak Test") {
          newName = data.name && data.name !== "Qontak Test" ? data.name : null;
          shouldUpdate = true;
        } else if (data.name && !customer.name) {
          newName = data.name;
          shouldUpdate = true;
        }

        if (shouldUpdate) {
          customer = await tx.customerIdentity.update({
            where: { id: customer.id },
            data: { name: newName },
            include: { room: true },
          });
        }
      }

      let room = customer.room;
      if (!room) {
        const phoneSource = customer.phoneNumber || customer.accountUniqId;
        let sessionToken = generateRoomSessionToken(phoneSource);
        for (let attempt = 0; attempt < 10; attempt++) {
          const exists = await tx.conversationRoom.findUnique({
            where: { sessionToken },
            select: { id: true },
          });
          if (!exists) break;
          sessionToken = generateRoomSessionToken(phoneSource);
        }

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
   * Loads only the latest session's messages initially; older sessions are loaded on demand.
   */
  async findRoomByToken(sessionToken: string) {
    const room = await prisma.conversationRoom.findUnique({
      where: { sessionToken },
      include: {
        customerIdentity: true,
        sessions: {
          orderBy: { createdAt: "desc" },
          take: 2,
          include: {
            assignedAgent: {
              select: { id: true, name: true, displayName: true, username: true },
            },
          },
        },
      },
    });

    if (!room) return null;

    const latestSession = room.sessions[0] || null;
    const hasOlderSessions = room.sessions.length > 1;

    const latestSessionMessages = latestSession
      ? await prisma.message.findMany({
          where: { sessionId: latestSession.id },
          orderBy: { createdAt: "asc" },
          take: 250,
        })
      : [];

    return {
      ...room,
      latestSessionMessages,
      hasOlderSessions,
    };
  },

  /**
   * Load the next older session's messages before `beforeSessionId` for a customer room.
   */
  async findOlderCustomerSession(roomId: string, beforeSessionId: string) {
    const refSession = await prisma.conversationSession.findFirst({
      where: { id: beforeSessionId, roomId },
      select: { id: true, createdAt: true },
    });

    if (!refSession) {
      return { sessionId: null, messages: [], hasMore: false };
    }

    const olderSessions = await prisma.conversationSession.findMany({
      where: {
        roomId,
        createdAt: { lt: refSession.createdAt },
      },
      orderBy: { createdAt: "desc" },
      take: 2,
      select: { id: true },
    });

    if (olderSessions.length === 0) {
      return { sessionId: null, messages: [], hasMore: false };
    }

    const targetSession = olderSessions[0];
    const hasMore = olderSessions.length > 1;

    const messages = await prisma.message.findMany({
      where: { sessionId: targetSession.id },
      orderBy: { createdAt: "asc" },
      take: 250,
    });

    return {
      sessionId: targetSession.id,
      messages,
      hasMore,
    };
  },

  /**
   * Lightweight token check (no message history) for authorization paths.
   */
  async findRoomRefByToken(sessionToken: string) {
    if (!sessionToken) return null;
    return prisma.conversationRoom.findUnique({
      where: { sessionToken },
      select: { id: true, customerIdentityId: true },
    });
  },

  /** Minimal room data needed to evaluate the current session's T&C consent. */
  async findRoomConsentRefByToken(sessionToken: string) {
    if (!sessionToken) return null;
    return prisma.conversationRoom.findUnique({
      where: { sessionToken },
      select: {
        id: true,
        customerIdentityId: true,
        customerIdentity: { select: { hasAcceptedConsent: true, consentAcceptedAt: true } },
        sessions: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { status: true, createdAt: true },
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
        status: { in: ["BOT", "QUEUED", "ACTIVE"] },
      },
      include: {
        assignedAgent: {
          select: { id: true, name: true, displayName: true, username: true },
        },
        messages: {
          orderBy: { createdAt: "asc" },
        },
      },
    });
  },

  /**
   * Return the room's active (BOT/QUEUED/ACTIVE) session, or start a new one.
   *
   * The room row is locked (SELECT ... FOR UPDATE) for the duration of the
   * check-and-create, so concurrent callers for the same room (two quick
   * customer messages, duplicate webhooks) serialize and only one session is
   * ever created. `created` tells the caller whether to run new-session side
   * effects (system message, chatbot start).
   */
  async getOrCreateActiveSession(
    roomId: string,
    options: { serviceCategory?: string; qontakRoomId?: string } = {}
  ) {
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM conversation_rooms WHERE id = ${roomId} FOR UPDATE`;

      const existing = await tx.conversationSession.findFirst({
        where: { roomId, status: { in: ["BOT", "QUEUED", "ACTIVE"] } },
        orderBy: { createdAt: "desc" },
        include: {
          assignedAgent: {
            select: { id: true, name: true, displayName: true, username: true },
          },
        },
      });
      if (existing) {
        return { session: existing, created: false as const };
      }

      const session = await this.createSessionInTx(
        tx,
        roomId,
        options.serviceCategory,
        options.qontakRoomId
      );
      return { session, created: true as const };
    });
  },

  /**
   * Start a new session for a room and reset customer consent so T&C is shown for each new session.
   * Callers must hold the room lock (use getOrCreateActiveSession).
   */
  async createSessionInTx(
    tx: Prisma.TransactionClient,
    roomId: string,
    serviceCategory?: string,
    qontakRoomId?: string
  ) {
    const room = await tx.conversationRoom.findUnique({
      where: { id: roomId },
      select: { customerIdentityId: true },
    });

    if (room?.customerIdentityId) {
      await tx.customerIdentity.update({
        where: { id: room.customerIdentityId },
        data: {
          hasAcceptedConsent: false,
          consentAcceptedAt: null,
        },
      });
    }

    return tx.conversationSession.create({
      data: {
        roomId,
        status: "QUEUED",
        serviceCategory: serviceCategory || null,
        qontakRoomId: qontakRoomId || null,
      },
      include: {
        assignedAgent: {
          select: { id: true, name: true, displayName: true, username: true },
        },
      },
    });
  },

  /**
   * Update the linked Qontak room ID on a session.
   */
  async updateSessionQontakRoomId(sessionId: string, qontakRoomId: string) {
    return prisma.conversationSession.update({
      where: { id: sessionId },
      data: { qontakRoomId },
    });
  },

  /**
   * Look up the latest Qontak room ID from incoming webhooks for a room.
   */
  async findLatestQontakRoomId(roomId: string): Promise<string | null> {
    const room = await prisma.conversationRoom.findUnique({
      where: { id: roomId },
      include: { customerIdentity: true },
    });
    if (!room?.customerIdentity) return null;

    const event = await prisma.qontakWebhookEvent.findFirst({
      where: {
        channelId: room.customerIdentity.channelIntegrationId,
        senderNumber: room.customerIdentity.accountUniqId,
      },
      orderBy: { createdAt: "desc" },
    });
    return event?.roomId || null;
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
   * Get full session details with customer and continuous room messages across sessions.
   */
  async getSessionWithMessages(sessionId: string, limit = 200) {
    const session = await prisma.conversationSession.findUnique({
      where: { id: sessionId },
      include: {
        room: {
          include: {
            customerIdentity: true,
          },
        },
        assignedAgent: {
          select: { id: true, name: true, displayName: true, username: true },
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

    if (!session) return null;

    const cleanCustomer = {
      ...session.room.customerIdentity,
      name:
        session.room.customerIdentity.name &&
        session.room.customerIdentity.name.toLowerCase() !== "qontak test" &&
        session.room.customerIdentity.name.toLowerCase() !== "models::systemaccount"
          ? session.room.customerIdentity.name
          : null,
    };

    // Load messages across all sessions in this room in chronological order
    const messages = await prisma.message.findMany({
      where: {
        session: {
          roomId: session.roomId,
        },
      },
      orderBy: { createdAt: "asc" },
      take: limit,
    });

    return {
      ...session,
      room: {
        ...session.room,
        customerIdentity: cleanCustomer,
      },
      messages,
    };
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
          select: { id: true, name: true, displayName: true, username: true },
        },
      },
    });
  },

  /**
   * Transfer a session to another agent and/or service specialization.
   */
  async transferSession(
    sessionId: string,
    data: {
      assignedAgentId?: number | null;
      serviceCategory?: string | null;
    }
  ) {
    return prisma.conversationSession.update({
      where: { id: sessionId },
      data: {
        ...(data.assignedAgentId !== undefined ? { assignedAgentId: data.assignedAgentId } : {}),
        ...(data.serviceCategory !== undefined ? { serviceCategory: data.serviceCategory } : {}),
        status: data.assignedAgentId ? "ACTIVE" : "QUEUED",
        updatedAt: new Date(),
      },
      include: {
        assignedAgent: {
          select: { id: true, name: true, displayName: true, username: true },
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
   * Grouped by customer room so that each customer appears exactly once (their latest session).
   */
  async listSessionsForAgent(filter: SessionFilterInput) {
    const page = Math.max(1, filter.page || 1);
    const limit = Math.min(100, Math.max(1, filter.limit || 50));
    const skip = (page - 1) * limit;

    const roomWhere: Prisma.ConversationRoomWhereInput = {};

    if (filter.search && filter.search.trim().length > 0) {
      const q = filter.search.trim();
      roomWhere.customerIdentity = {
        OR: [
          { name: { contains: q } },
          { phoneNumber: { contains: q } },
          { accountUniqId: { contains: q } },
        ],
      };
    }

    // Retrieve all customer rooms with their latest session
    const rooms = await prisma.conversationRoom.findMany({
      where: roomWhere,
      include: {
        customerIdentity: true,
        sessions: {
          orderBy: { updatedAt: "desc" },
          take: 1,
          include: {
            assignedAgent: {
              select: { id: true, name: true, displayName: true, username: true },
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
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    let roomSessions = rooms
      .map((r) => {
        const latest = r.sessions[0];
        if (!latest) return null;
        const cleanCustomer = {
          ...r.customerIdentity,
          name:
            r.customerIdentity.name &&
            r.customerIdentity.name.toLowerCase() !== "qontak test" &&
            r.customerIdentity.name.toLowerCase() !== "models::systemaccount"
              ? r.customerIdentity.name
              : null,
        };
        return {
          ...latest,
          room: {
            id: r.id,
            sessionToken: r.sessionToken,
            customerIdentity: cleanCustomer,
          },
        };
      })
      .filter((s): s is NonNullable<typeof s> => s !== null);

    if (filter.status) {
      roomSessions = roomSessions.filter((s) => s.status === filter.status);
    }

    if (filter.assignedAgentId !== undefined) {
      roomSessions = roomSessions.filter((s) => s.assignedAgentId === filter.assignedAgentId);
    }

    if (filter.serviceCategory) {
      roomSessions = roomSessions.filter((s) => s.serviceCategory === filter.serviceCategory);
    }

    roomSessions.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());

    const total = roomSessions.length;
    const pagedSessions = roomSessions.slice(skip, skip + limit);

    return {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      sessions: pagedSessions,
    };
  },
};
