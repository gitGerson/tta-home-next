import assert from "node:assert/strict";
import { test } from "node:test";
import { ReportRepository } from "../src/modules/reports/repositories/report.repository";
import { ReportService } from "../src/modules/reports/services/report.service";

test("ReportRepository date filter calculates correct boundaries", () => {
  const repo = new ReportRepository();

  const allFilter = repo.getDateFilter("all");
  assert.equal(allFilter.gte, undefined);
  assert.equal(allFilter.lte, undefined);

  const todayFilter = repo.getDateFilter("today");
  assert.ok(todayFilter.gte instanceof Date);
  assert.ok(todayFilter.lte instanceof Date);
  assert.ok(todayFilter.gte.getTime() <= todayFilter.lte.getTime());

  const sevenDayFilter = repo.getDateFilter("7d");
  assert.ok(sevenDayFilter.gte instanceof Date);
  const diffDays = Math.round(
    (sevenDayFilter.lte!.getTime() - sevenDayFilter.gte.getTime()) / (1000 * 60 * 60 * 24)
  );
  assert.equal(diffDays, 7);
});

test("ReportService generates well-formatted CSV with UTF-8 BOM and headers", async () => {
  // Mock repository
  const mockRepo = {
    getDateFilter: () => ({}),
    getTicketsForExport: async () => [
      {
        ticketNumber: "TKT-2026-0001",
        createdAt: "2026-10-28T08:00:00.000Z",
        customerName: "Budi Santoso",
        customerPhone: "08123456789",
        category: "PRODUK",
        title: 'Kemasan "Teh Melati" Bocor',
        priority: "HIGH",
        status: "RESOLVED",
        assignedAgent: "Siti Rahma",
        homeWoId: "WO-HOME-1234",
        homeDepartment: "PRODUKSI",
        homePic: "Ahmad",
        resolvedAt: "2026-10-28T09:30:00.000Z",
        resolutionNotes: "Penggantian kemasan disetujui",
      },
    ],
  } as unknown as ReportRepository;

  const service = new ReportService(mockRepo);
  const csv = await service.generateTicketsCsv("all");

  // Verify UTF-8 BOM
  assert.ok(csv.startsWith("\uFEFF"), "CSV must start with UTF-8 BOM for Excel");

  // Verify header presence
  assert.ok(csv.includes("Nomor Tiket"), "CSV must contain header Nomor Tiket");
  assert.ok(csv.includes("HOME WO ID"), "CSV must contain header HOME WO ID");

  // Verify quotes escaping
  assert.ok(csv.includes('"Kemasan ""Teh Melati"" Bocor"'), "Quotes in title must be escaped with double quotes");
  assert.ok(csv.includes('"TKT-2026-0001"'), "Values must be quoted");
});

test("ReportService accurately computes resolution rate and SLA metrics", async () => {
  const t0 = new Date("2026-10-28T08:00:00.000Z");
  const t1 = new Date("2026-10-28T08:15:00.000Z"); // 15 mins later
  const tResolved = new Date("2026-10-28T10:00:00.000Z"); // 2 hours later

  const mockRepo = {
    getDateFilter: () => ({}),
    getTicketStatusCounts: async () => ({
      total: 10,
      NEW: 2,
      IN_PROGRESS: 2,
      ESCALATED: 2,
      RESOLVED: 3,
      CLOSED: 1,
    }),
    getCategoryCounts: async () => ({
      produk: 6,
      kuliner: 4,
      other: 0,
    }),
    getResolvedTicketsWithTiming: async () => [
      { createdAt: t0, resolvedAt: tResolved }, // 2 hours diff
    ],
    getConversationStats: async () => ({ total: 15, active: 4 }),
    getRecentSessionsForFrt: async () => [
      {
        id: "sess-1",
        createdAt: t0,
        messages: [
          { senderType: "CUSTOMER", createdAt: t0 },
          { senderType: "AGENT", createdAt: t1 }, // 15 minutes FRT
        ],
      },
    ],
    getDailyTrend: async () => [],
    getAgentWorkloads: async () => [],
  } as unknown as ReportRepository;

  const service = new ReportService(mockRepo);
  const result = await service.getDashboardMetrics("30d");

  // Resolution Rate = (3 resolved + 1 closed) / 10 = 40%
  assert.equal(result.kpi.resolutionRate, 40);

  // FRT = 15 minutes
  assert.equal(result.kpi.avgFirstResponseMinutes, 15);

  // ART = 2 hours
  assert.equal(result.kpi.avgResolutionHours, 2);

  // Category counts
  assert.equal(result.categoryDistribution.produk, 6);
  assert.equal(result.categoryDistribution.kuliner, 4);
});

