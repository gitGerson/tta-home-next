import { prisma } from "@/lib/prisma";
import type { Prisma, TicketStatus, TicketPriority } from "@prisma/client";
import type { TicketFilterInput, PaginatedResult } from "../types";

export const ticketIncludeAll = {
  customer: {
    select: {
      id: true,
      name: true,
      phoneNumber: true,
    },
  },
  session: {
    select: {
      id: true,
      status: true,
    },
  },
  formTemplate: {
    select: {
      id: true,
      title: true,
      code: true,
    },
  },
  assignedAgent: {
    select: {
      id: true,
      name: true,
      username: true,
    },
  },
  attachments: true,
  activities: {
    orderBy: {
      createdAt: "asc" as const,
    },
  },
} as const;

export type TicketWithDetails = Prisma.TicketGetPayload<{
  include: typeof ticketIncludeAll;
}>;

export const ticketRepository = {
  async findMany(
    filter: TicketFilterInput = {}
  ): Promise<PaginatedResult<TicketWithDetails>> {
    const page = Math.max(1, filter.page || 1);
    const limit = Math.min(50, Math.max(1, filter.limit || 15));
    const skip = (page - 1) * limit;

    const where: Prisma.TicketWhereInput = {};

    if (filter.search && filter.search.trim().length > 0) {
      const q = filter.search.trim();
      where.OR = [
        { ticketNumber: { contains: q } },
        { title: { contains: q } },
        { customer: { name: { contains: q } } },
        { customer: { phoneNumber: { contains: q } } },
      ];
    }

    if (filter.status && filter.status !== "ALL") {
      where.status = filter.status as TicketStatus;
    }

    if (filter.priority && filter.priority !== "ALL") {
      where.priority = filter.priority as TicketPriority;
    }

    if (filter.category && filter.category !== "ALL") {
      where.category = filter.category;
    }

    if (filter.assignedAgentId !== undefined) {
      where.assignedAgentId = filter.assignedAgentId;
    }

    if (filter.customerId) {
      where.customerId = filter.customerId;
    }

    const [total, data] = await Promise.all([
      prisma.ticket.count({ where }),
      prisma.ticket.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: ticketIncludeAll,
      }),
    ]);

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  },

  async findById(id: string): Promise<TicketWithDetails | null> {
    return prisma.ticket.findUnique({
      where: { id },
      include: ticketIncludeAll,
    });
  },

  async findByTicketNumber(ticketNumber: string): Promise<TicketWithDetails | null> {
    return prisma.ticket.findUnique({
      where: { ticketNumber },
      include: ticketIncludeAll,
    });
  },

  async findByCustomerId(customerId: string): Promise<TicketWithDetails[]> {
    return prisma.ticket.findMany({
      where: { customerId },
      orderBy: { createdAt: "desc" },
      include: ticketIncludeAll,
    });
  },

  async countMetrics(): Promise<{
    total: number;
    newCount: number;
    inProgressCount: number;
    escalatedCount: number;
    resolvedCount: number;
    closedCount: number;
  }> {
    const [total, grouped] = await Promise.all([
      prisma.ticket.count(),
      prisma.ticket.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
    ]);

    const counts: Record<TicketStatus, number> = {
      NEW: 0,
      IN_PROGRESS: 0,
      ESCALATED: 0,
      RESOLVED: 0,
      CLOSED: 0,
    };

    for (const item of grouped) {
      counts[item.status] = item._count._all;
    }

    return {
      total,
      newCount: counts.NEW,
      inProgressCount: counts.IN_PROGRESS,
      escalatedCount: counts.ESCALATED,
      resolvedCount: counts.RESOLVED,
      closedCount: counts.CLOSED,
    };
  },

  async generateTicketNumber(category: string = "GENERAL"): Promise<string> {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    const catUpper = (category || "GENERAL").toUpperCase();
    const prefixCode =
      catUpper === "PRODUK" ? "PR" : catUpper === "KULINER" ? "CL" : "GN";
    const prefix = `${prefixCode}-${yyyy}${mm}${dd}-`;

    // Find the latest ticket created today with this prefix
    const latestToday = await prisma.ticket.findFirst({
      where: {
        ticketNumber: {
          startsWith: prefix,
        },
      },
      orderBy: {
        ticketNumber: "desc",
      },
      select: {
        ticketNumber: true,
      },
    });

    let nextSeq = 1;
    if (latestToday?.ticketNumber) {
      const parts = latestToday.ticketNumber.split("-");
      const lastDigits = parseInt(parts[parts.length - 1], 10);
      if (!isNaN(lastDigits)) {
        nextSeq = lastDigits + 1;
      }
    }

    return `${prefix}${String(nextSeq).padStart(4, "0")}`;
  },

  async create(data: {
    ticketNumber: string;
    customerId: string;
    sessionId?: string | null;
    formTemplateId?: string | null;
    category?: string;
    title: string;
    priority?: TicketPriority;
    formData: Prisma.InputJsonValue;
    assignedAgentId?: number | null;
    attachments?: {
      fileName: string;
      fileSize: number;
      mimeType: string;
      s3Key: string;
    }[];
    activity: {
      actorType: string;
      actorId?: string | null;
      actorName: string;
      action: string;
      notes?: string;
    };
  }): Promise<TicketWithDetails> {
    return prisma.$transaction(async (tx) => {
      const created = await tx.ticket.create({
        data: {
          ticketNumber: data.ticketNumber,
          customerId: data.customerId,
          sessionId: data.sessionId,
          formTemplateId: data.formTemplateId,
          category: data.category || "GENERAL",
          title: data.title,
          priority: data.priority || "MEDIUM",
          formData: data.formData,
          assignedAgentId: data.assignedAgentId,
          attachments: data.attachments?.length
            ? {
                createMany: {
                  data: data.attachments.map((att) => ({
                    fileName: att.fileName,
                    fileSize: att.fileSize,
                    mimeType: att.mimeType,
                    s3Key: att.s3Key || `conversations/evidence/${Date.now()}_${att.fileName}`,
                  })),
                },
              }
            : undefined,
          activities: {
            create: {
              actorType: data.activity.actorType,
              actorId: data.activity.actorId,
              actorName: data.activity.actorName,
              action: data.activity.action,
              notes: data.activity.notes,
              toStatus: "NEW",
            },
          },
        },
        include: ticketIncludeAll,
      });

      return created;
    });
  },

  async updateStatus(
    id: string,
    status: TicketStatus,
    activity: {
      actorType: string;
      actorId?: string | null;
      actorName: string;
      fromStatus: TicketStatus;
      toStatus: TicketStatus;
      notes?: string;
    }
  ): Promise<TicketWithDetails> {
    return prisma.$transaction(async (tx) => {
      const now = new Date();
      const updated = await tx.ticket.update({
        where: { id },
        data: {
          status,
          resolvedAt: status === "RESOLVED" ? now : undefined,
          closedAt: status === "CLOSED" ? now : undefined,
          activities: {
            create: {
              actorType: activity.actorType,
              actorId: activity.actorId,
              actorName: activity.actorName,
              action: "STATUS_CHANGE",
              fromStatus: activity.fromStatus,
              toStatus: activity.toStatus,
              notes: activity.notes,
            },
          },
        },
        include: ticketIncludeAll,
      });

      return updated;
    });
  },

  async updatePriority(
    id: string,
    priority: TicketPriority,
    activity: {
      actorType: string;
      actorId?: string | null;
      actorName: string;
      notes?: string;
    }
  ): Promise<TicketWithDetails> {
    return prisma.$transaction(async (tx) => {
      const updated = await tx.ticket.update({
        where: { id },
        data: {
          priority,
          activities: {
            create: {
              actorType: activity.actorType,
              actorId: activity.actorId,
              actorName: activity.actorName,
              action: "PRIORITY_CHANGE",
              notes: activity.notes,
            },
          },
        },
        include: ticketIncludeAll,
      });

      return updated;
    });
  },

  async assign(
    id: string,
    assignedAgentId: number | null,
    activity: {
      actorType: string;
      actorId?: string | null;
      actorName: string;
      notes?: string;
    }
  ): Promise<TicketWithDetails> {
    return prisma.$transaction(async (tx) => {
      const updated = await tx.ticket.update({
        where: { id },
        data: {
          assignedAgentId,
          activities: {
            create: {
              actorType: activity.actorType,
              actorId: activity.actorId,
              actorName: activity.actorName,
              action: "ASSIGNED",
              notes: activity.notes,
            },
          },
        },
        include: ticketIncludeAll,
      });

      return updated;
    });
  },

  async addActivityNote(
    id: string,
    activity: {
      actorType: string;
      actorId?: string | null;
      actorName: string;
      notes: string;
    }
  ): Promise<TicketWithDetails> {
    await prisma.ticketActivity.create({
      data: {
        ticketId: id,
        actorType: activity.actorType,
        actorId: activity.actorId,
        actorName: activity.actorName,
        action: "NOTE",
        notes: activity.notes,
      },
    });

    return (await this.findById(id))!;
  },
};

