import { reportRepository, ReportRepository } from "../repositories/report.repository";
import type {
  ReportTimeRange,
  DashboardMetricsResult,
  ExportTicketItem,
} from "../types";

export class ReportService {
  constructor(private repo: ReportRepository = reportRepository) {}

  /**
   * Calculate all dashboard KPIs, breakdowns, trends, and agent workloads.
   */
  async getDashboardMetrics(range: ReportTimeRange = "30d"): Promise<DashboardMetricsResult> {
    const [
      statusCounts,
      categoryCounts,
      resolvedTickets,
      convStats,
      sessionsForFrt,
      dailyTrend,
      agentWorkloads,
    ] = await Promise.all([
      this.repo.getTicketStatusCounts(range),
      this.repo.getCategoryCounts(range),
      this.repo.getResolvedTicketsWithTiming(range),
      this.repo.getConversationStats(range),
      this.repo.getRecentSessionsForFrt(150),
      this.repo.getDailyTrend(range === "today" ? 1 : range === "7d" ? 7 : 14),
      this.repo.getAgentWorkloads(),
    ]);

    // 1. Resolution Rate (%)
    const completedCount = statusCounts.RESOLVED + statusCounts.CLOSED;
    const resolutionRate =
      statusCounts.total > 0
        ? Math.round((completedCount / statusCounts.total) * 1000) / 10
        : 0;

    // 2. Average Resolution Time (ART) in hours
    let avgResolutionHours: number | null = null;
    if (resolvedTickets.length > 0) {
      const totalDurationMs = resolvedTickets.reduce((acc, t) => {
        if (!t.resolvedAt) return acc;
        const diff = t.resolvedAt.getTime() - t.createdAt.getTime();
        return acc + Math.max(0, diff);
      }, 0);
      avgResolutionHours =
        Math.round((totalDurationMs / resolvedTickets.length / (1000 * 60 * 60)) * 10) / 10;
    }

    // 3. Average First Response Time (FRT) in minutes
    let avgFirstResponseMinutes: number | null = null;
    const frtDeltas: number[] = [];

    for (const s of sessionsForFrt) {
      const firstCustMsg = s.messages.find((m) => m.senderType === "CUSTOMER");
      if (!firstCustMsg) continue;
      const firstAgentMsg = s.messages.find(
        (m) =>
          m.senderType === "AGENT" &&
          m.createdAt.getTime() >= firstCustMsg.createdAt.getTime()
      );
      if (firstAgentMsg) {
        const deltaMs = firstAgentMsg.createdAt.getTime() - firstCustMsg.createdAt.getTime();
        frtDeltas.push(deltaMs);
      }
    }

    if (frtDeltas.length > 0) {
      const totalFrtMs = frtDeltas.reduce((a, b) => a + b, 0);
      avgFirstResponseMinutes =
        Math.round((totalFrtMs / frtDeltas.length / (1000 * 60)) * 10) / 10;
    }

    const dateFilter = this.repo.getDateFilter(range);
    const dateFrom = dateFilter.gte
      ? dateFilter.gte.toISOString().slice(0, 10)
      : "Awal Sistem";
    const dateTo = dateFilter.lte
      ? dateFilter.lte.toISOString().slice(0, 10)
      : new Date().toISOString().slice(0, 10);

    return {
      kpi: {
        totalTickets: statusCounts.total,
        newTickets: statusCounts.NEW,
        inProgressTickets: statusCounts.IN_PROGRESS,
        escalatedTickets: statusCounts.ESCALATED,
        resolvedTickets: statusCounts.RESOLVED,
        closedTickets: statusCounts.CLOSED,
        resolutionRate,
        avgFirstResponseMinutes,
        avgResolutionHours,
        totalConversations: convStats.total,
        activeConversations: convStats.active,
      },
      categoryDistribution: categoryCounts,
      dailyTrend,
      agentWorkloads,
      timeRange: range,
      dateFrom,
      dateTo,
    };
  }

  /**
   * Generate CSV format for ticket complaint export.
   */
  async generateTicketsCsv(range: ReportTimeRange = "all"): Promise<string> {
    const tickets = await this.repo.getTicketsForExport(range);

    const headers = [
      "Nomor Tiket",
      "Tanggal Masuk",
      "Nama Pelanggan",
      "No Telepon",
      "Kategori",
      "Judul Keluhan",
      "Prioritas",
      "Status",
      "Agen Penanggung Jawab",
      "HOME WO ID",
      "Departemen HOME",
      "PIC HOME",
      "Tanggal Selesai",
      "Catatan Resolusi",
    ];

    const escapeCsv = (val: string | null | undefined): string => {
      if (val === null || val === undefined) return '""';
      const clean = String(val).replace(/"/g, '""');
      return `"${clean}"`;
    };

    const rows = tickets.map((t: ExportTicketItem) => [
      escapeCsv(t.ticketNumber),
      escapeCsv(t.createdAt),
      escapeCsv(t.customerName),
      escapeCsv(t.customerPhone),
      escapeCsv(t.category),
      escapeCsv(t.title),
      escapeCsv(t.priority),
      escapeCsv(t.status),
      escapeCsv(t.assignedAgent),
      escapeCsv(t.homeWoId),
      escapeCsv(t.homeDepartment),
      escapeCsv(t.homePic),
      escapeCsv(t.resolvedAt),
      escapeCsv(t.resolutionNotes),
    ]);

    // Prepend UTF-8 BOM so Microsoft Excel handles UTF-8 characters properly
    const csvContent =
      "\uFEFF" +
      [headers.join(","), ...rows.map((r) => r.join(","))].join("\r\n");

    return csvContent;
  }
}

export const reportService = new ReportService();

