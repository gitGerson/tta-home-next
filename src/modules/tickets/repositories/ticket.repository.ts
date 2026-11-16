import { prisma } from "@/lib/prisma";
import type { Prisma, TicketStatus, TicketPriority } from "@prisma/client";
import type { TicketFilterInput, PaginatedResult } from "../types";

const TICKET_NUMBER_TIMEZONE = "Asia/Jakarta";

/**
 * Ticket number prefix for the current business day, e.g. "PR-20261110-".
 * Uses Asia/Jakarta so numbering does not depend on the server's timezone.
 */
export function buildTicketPrefix(category: string = "GENERAL", now: Date = new Date()): string {
  const ymd = new Intl.DateTimeFormat("en-CA", {
    timeZone: TICKET_NUMBER_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .format(now)
    .replace(/-/g, "");
  const catUpper = (category || "GENERAL").toUpperCase();
  const prefixCode = catUpper === "PRODUK" ? "PR" : catUpper === "KULINER" ? "CL" : "GN";
  return `${prefixCode}-${ymd}-`;
}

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
      fields: true,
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

  /**
   * Allocate the next ticket number inside the caller's transaction.
   * The UPDATE takes a row lock on the day's counter until commit, so
   * concurrent submissions get distinct numbers; a rolled-back insert
   * releases its number.
   */
  async nextTicketNumber(tx: Prisma.TransactionClient, category: string = "GENERAL"): Promise<string> {
    const prefix = buildTicketPrefix(category);

    // Seed today's counter from existing tickets (keeps numbering continuous)
    await tx.$executeRaw`
      INSERT IGNORE INTO ticket_sequences (prefix, last_seq)
      SELECT ${prefix}, COALESCE(MAX(CAST(SUBSTRING_INDEX(ticket_number, '-', -1) AS UNSIGNED)), 0)
      FROM tickets
      WHERE ticket_number LIKE ${`${prefix}%`}
    `;
    await tx.$executeRaw`UPDATE ticket_sequences SET last_seq = last_seq + 1 WHERE prefix = ${prefix}`;
    const row = await tx.ticketSequence.findUnique({ where: { prefix }, select: { lastSeq: true } });
    if (!row) {
      throw new Error("Failed to allocate a ticket number.");
    }

    return `${prefix}${String(row.lastSeq).padStart(4, "0")}`;
  },

  /** Remove counters for past days (housekeeping; today's prefix is never touched). */
  async pruneTicketSequences(olderThan: Date): Promise<number> {
    const res = await prisma.ticketSequence.deleteMany({ where: { createdAt: { lt: olderThan } } });
    return res.count;
  },

  async create(data: {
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
      const ticketNumber = await this.nextTicketNumber(tx, data.category);
      const created = await tx.ticket.create({
        data: {
          ticketNumber,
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
              notes: data.activity.notes ?? `Ticket created from form submission (${ticketNumber})`,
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
      action?: string;
      notes?: string;
    }
  ): Promise<TicketWithDetails | null> {
    return prisma.$transaction(async (tx) => {
      const now = new Date();
      const reopening = status === "IN_PROGRESS" &&
        (activity.fromStatus === "RESOLVED" || activity.fromStatus === "CLOSED");

      // Compare-and-set on the status we validated against: concurrent changes lose
      const res = await tx.ticket.updateMany({
        where: { id, status: activity.fromStatus },
        data: {
          status,
          resolvedAt: status === "RESOLVED" ? now : reopening ? null : undefined,
          closedAt: status === "CLOSED" ? now : reopening ? null : undefined,
        },
      });
      if (res.count === 0) return null;

      await tx.ticketActivity.create({
        data: {
          ticketId: id,
          actorType: activity.actorType,
          actorId: activity.actorId,
          actorName: activity.actorName,
          action: activity.action || "STATUS_CHANGE",
          fromStatus: activity.fromStatus,
          toStatus: activity.toStatus,
          notes: activity.notes,
        },
      });

      return tx.ticket.findUnique({ where: { id }, include: ticketIncludeAll });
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

