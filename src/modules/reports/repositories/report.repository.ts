import { prisma } from "@/lib/prisma";
import type { ReportTimeRange, DailyTrendItem, AgentWorkloadDTO, ExportTicketItem } from "../types";

export class ReportRepository {
  /**
   * Determine date range boundaries based on the selected filter.
   */
  getDateFilter(range: ReportTimeRange): { gte?: Date; lte?: Date } {
    const now = new Date();
    if (range === "today") {
      const start = new Date(now);
      start.setHours(0, 0, 0, 0);
      return { gte: start, lte: now };
    }
    if (range === "7d") {
      const start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      return { gte: start, lte: now };
    }
    if (range === "30d") {
      const start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      return { gte: start, lte: now };
    }
    if (range === "this_month") {
      const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      return { gte: start, lte: now };
    }
    return {};
  }

  /**
   * Fetch ticket counts grouped by status in the date window.
   */
  async getTicketStatusCounts(range: ReportTimeRange) {
    const dateFilter = this.getDateFilter(range);
    const whereClause = dateFilter.gte
      ? { createdAt: { gte: dateFilter.gte, lte: dateFilter.lte } }
      : {};

    const [allCount, newCount, inProgressCount, escalatedCount, resolvedCount, closedCount] =
      await Promise.all([
        prisma.ticket.count({ where: whereClause }),
        prisma.ticket.count({ where: { ...whereClause, status: "NEW" } }),
        prisma.ticket.count({ where: { ...whereClause, status: "IN_PROGRESS" } }),
        prisma.ticket.count({ where: { ...whereClause, status: "ESCALATED" } }),
        prisma.ticket.count({ where: { ...whereClause, status: "RESOLVED" } }),
        prisma.ticket.count({ where: { ...whereClause, status: "CLOSED" } }),
      ]);

    return {
      total: allCount,
      NEW: newCount,
      IN_PROGRESS: inProgressCount,
      ESCALATED: escalatedCount,
      RESOLVED: resolvedCount,
      CLOSED: closedCount,
    };
  }

  /**
   * Fetch category distribution counts.
   */
  async getCategoryCounts(range: ReportTimeRange) {
    const dateFilter = this.getDateFilter(range);
    const whereClause = dateFilter.gte
      ? { createdAt: { gte: dateFilter.gte, lte: dateFilter.lte } }
      : {};

    const [produkCount, kulinerCount, total] = await Promise.all([
      prisma.ticket.count({ where: { ...whereClause, category: "PRODUK" } }),
      prisma.ticket.count({ where: { ...whereClause, category: "KULINER" } }),
      prisma.ticket.count({ where: whereClause }),
    ]);

    const other = Math.max(0, total - (produkCount + kulinerCount));

    return {
      produk: produkCount,
      kuliner: kulinerCount,
      other,
    };
  }

  /**
   * Fetch tickets resolved in range for Average Resolution Time (ART).
   */
  async getResolvedTicketsWithTiming(range: ReportTimeRange) {
    const dateFilter = this.getDateFilter(range);
    const whereClause = {
      status: { in: ["RESOLVED" as const, "CLOSED" as const] },
      resolvedAt: { not: null },
      ...(dateFilter.gte ? { createdAt: { gte: dateFilter.gte, lte: dateFilter.lte } } : {}),
    };

    return prisma.ticket.findMany({
      where: whereClause,
      select: {
        createdAt: true,
        resolvedAt: true,
      },
      take: 1000,
    });
  }

  /**
   * Fetch session count & active sessions.
   */
  async getConversationStats(range: ReportTimeRange) {
    const dateFilter = this.getDateFilter(range);
    const whereClause = dateFilter.gte
      ? { createdAt: { gte: dateFilter.gte, lte: dateFilter.lte } }
      : {};

    const [total, active] = await Promise.all([
      prisma.conversationSession.count({ where: whereClause }),
      prisma.conversationSession.count({
        where: {
          ...whereClause,
          status: { not: "RESOLVED" },
        },
      }),
    ]);

    return { total, active };
  }

  /**
   * Compute First Response Time (FRT) from recent customer sessions.
   */
  async getRecentSessionsForFrt(limit = 100) {
    const sessions = await prisma.conversationSession.findMany({
      take: limit,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        createdAt: true,
        messages: {
          select: {
            senderType: true,
            createdAt: true,
          },
          orderBy: { createdAt: "asc" },
        },
      },
    });

    return sessions;
  }

  /**
   * Compute daily trend (last 7 or 14 days) of ticket intake vs resolution.
   */
  async getDailyTrend(days = 7): Promise<DailyTrendItem[]> {
    const now = new Date();
    const items: DailyTrendItem[] = [];

    // Pre-build date buckets
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const dateStr = d.toISOString().slice(0, 10);
      items.push({ date: dateStr, created: 0, resolved: 0 });
    }

    const oldestDate = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    oldestDate.setHours(0, 0, 0, 0);

    const [createdTickets, resolvedTickets] = await Promise.all([
      prisma.ticket.findMany({
        where: { createdAt: { gte: oldestDate } },
        select: { createdAt: true },
      }),
      prisma.ticket.findMany({
        where: {
          resolvedAt: { gte: oldestDate },
          status: { in: ["RESOLVED", "CLOSED"] },
        },
        select: { resolvedAt: true },
      }),
    ]);

    const bucketMap = new Map<string, { created: number; resolved: number }>();
    items.forEach((item) => bucketMap.set(item.date, item));

    createdTickets.forEach((t) => {
      const key = t.createdAt.toISOString().slice(0, 10);
      const b = bucketMap.get(key);
      if (b) b.created += 1;
    });

    resolvedTickets.forEach((t) => {
      if (t.resolvedAt) {
        const key = t.resolvedAt.toISOString().slice(0, 10);
        const b = bucketMap.get(key);
        if (b) b.resolved += 1;
      }
    });

    return items;
  }

  /**
   * Fetch agent workloads and ticket resolution metrics.
   */
  async getAgentWorkloads(): Promise<AgentWorkloadDTO[]> {
    const agents = await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        username: true,
        specialization: true,
        assignedTickets: {
          select: {
            id: true,
            status: true,
          },
        },
        assignedSessions: {
          where: { status: { not: "RESOLVED" } },
          select: { id: true },
        },
      },
      orderBy: { name: "asc" },
    });

    return agents.map((a) => {
      const totalAssigned = a.assignedTickets.length;
      const resolved = a.assignedTickets.filter(
        (t) => t.status === "RESOLVED" || t.status === "CLOSED"
      ).length;

      return {
        agentId: a.id,
        name: a.name,
        username: a.username,
        specialization: a.specialization || "ALL",
        assignedTickets: totalAssigned,
        resolvedTickets: resolved,
        activeChats: a.assignedSessions.length,
      };
    });
  }

  /**
   * Fetch all tickets with details for CSV export.
   */
  async getTicketsForExport(range: ReportTimeRange): Promise<ExportTicketItem[]> {
    const dateFilter = this.getDateFilter(range);
    const whereClause = dateFilter.gte
      ? { createdAt: { gte: dateFilter.gte, lte: dateFilter.lte } }
      : {};

    const tickets = await prisma.ticket.findMany({
      where: whereClause,
      include: {
        customer: true,
        assignedAgent: { select: { name: true } },
        workOrder: true,
      },
      orderBy: { createdAt: "desc" },
      take: 2000,
    });

    return tickets.map((t) => ({
      ticketNumber: t.ticketNumber,
      createdAt: t.createdAt.toISOString(),
      customerName: t.customer?.name || "Unknown",
      customerPhone: t.customer?.phoneNumber || "-",
      category: t.category,
      title: t.title,
      priority: t.priority,
      status: t.status,
      assignedAgent: t.assignedAgent?.name || "Unassigned",
      homeWoId: t.workOrder?.homeWoId || "-",
      homeDepartment: t.workOrder?.department || "-",
      homePic: t.workOrder?.picName || "-",
      resolvedAt: t.resolvedAt ? t.resolvedAt.toISOString() : "-",
      resolutionNotes: t.workOrder?.resolutionNotes || "-",
    }));
  }
}

export const reportRepository = new ReportRepository();
