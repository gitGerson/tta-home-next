"use client";

import { useState, useEffect, useCallback } from "react";
import { Flex, Box, Text, Heading, Button, SegmentedControl, Callout, IconButton, Select } from "@radix-ui/themes";
import { RefreshCw, Calendar, AlertCircle, Loader2, Menu } from "lucide-react";
import { useSidebar } from "@/components/layout/SidebarContext";
import { getDashboardMetricsAction } from "../actions";
import type { ReportTimeRange, DashboardMetricsResult } from "../types";
import { KpiCardsGrid } from "./KpiCardsGrid";
import { CategoryBreakdown } from "./CategoryBreakdown";
import { DailyTrendChart } from "./DailyTrendChart";
import { AgentLeaderboard } from "./AgentLeaderboard";
import { ExportButton } from "./ExportButton";

export function DashboardView() {
  const { openMobileSidebar } = useSidebar();
  const [timeRange, setTimeRange] = useState<ReportTimeRange>("30d");
  const [metrics, setMetrics] = useState<DashboardMetricsResult | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fetchMetrics = useCallback(async (range: ReportTimeRange) => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const res = await getDashboardMetricsAction(range);
      if (res.success && res.data) {
        setMetrics(res.data);
      } else {
        setErrorMessage(res.message || "Gagal memuat data metrik dashboard.");
      }
    } catch {
      setErrorMessage("Terjadi kesalahan jaringan saat memuat dashboard.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchMetrics(timeRange);
  }, [timeRange, fetchMetrics]);

  return (
    <div className="flex flex-col gap-5 w-full">
      {/* Executive Control Header */}
      <div className="p-3.5 sm:p-5 bg-white border border-neutral-200/80 rounded-2xl shadow-xs flex flex-col gap-2 sm:gap-4 w-full">
        {/* Title & Quick Actions */}
        <Flex
          justify="between"
          align={{ initial: "start", sm: "center" }}
          direction={{ initial: "column", sm: "row" }}
          gap="2"
        >
          {/* Top Title Row with Mobile Hamburger & Refresh */}
          <Flex justify="between" align="center" className="w-full sm:w-auto">
            <Flex align="center" gap="2" style={{ minWidth: 0 }}>
              <Flex
                align="center"
                justify="center"
                display={{ initial: "flex", md: "none" }}
                style={{ flexShrink: 0 }}
              >
                <IconButton
                  size="1"
                  variant="ghost"
                  color="gray"
                  onClick={openMobileSidebar}
                  aria-label="Open Navigation Menu"
                  style={{
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: "28px",
                    height: "28px",
                    marginLeft: "-4px",
                  }}
                >
                  <Menu size={18} />
                </IconButton>
              </Flex>

              <Flex align="center" gap="2" style={{ flexShrink: 0 }}>
                <div className="w-2 h-5 bg-emerald-600 rounded-full shrink-0" />
                <Heading as="h1" size={{ initial: "4", sm: "5" }} weight="bold" className="text-neutral-900 tracking-tight" style={{ lineHeight: 1 }}>
                  Dashboard Customer Care
                </Heading>
              </Flex>
            </Flex>

            {/* Mobile Top-Right Refresh Button */}
            <div className="inline-flex sm:hidden">
              <Button
                size="1"
                variant="surface"
                color="gray"
                disabled={isLoading}
                onClick={() => void fetchMetrics(timeRange)}
                className="cursor-pointer"
                title="Muat ulang metrik"
              >
                <RefreshCw size={13} className={isLoading ? "animate-spin" : ""} />
              </Button>
            </div>
          </Flex>

          <Text as="p" size="1" className="text-neutral-500 pl-4 sm:hidden text-xs">
            Performa penanganan komplain pelanggan, pemenuhan SLA, dan beban kerja agen
          </Text>

          {/* Right Action Cluster (Desktop Only - Periode info, Refresh, Export) */}
          <Flex align="center" wrap="wrap" gap="2" className="hidden sm:flex justify-end">
            {metrics && (
              <Flex
                align="center"
                gap="2"
                className="px-2.5 py-1.5 bg-neutral-50 border border-neutral-200 rounded-lg text-xs text-neutral-600 font-medium"
              >
                <Calendar size={13} className="text-neutral-500 shrink-0" />
                <span>
                  Periode: <strong className="text-neutral-800">{metrics.dateFrom}</strong> s/d{" "}
                  <strong className="text-neutral-800">{metrics.dateTo}</strong>
                </span>
              </Flex>
            )}

            <Button
              size="2"
              variant="surface"
              color="gray"
              disabled={isLoading}
              onClick={() => void fetchMetrics(timeRange)}
              className="cursor-pointer"
              title="Muat ulang metrik"
            >
              <RefreshCw size={14} className={isLoading ? "animate-spin" : ""} />
              <span>Refresh</span>
            </Button>

            <ExportButton timeRange={timeRange} />
          </Flex>
        </Flex>

        {/* Clean Filter Segmented Bar (Desktop Only) */}
        <Flex
          justify="between"
          align="center"
          wrap="wrap"
          gap="3"
          className="hidden sm:flex pt-3 border-t border-neutral-100"
        >
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-neutral-500 uppercase tracking-wider shrink-0">
              Rentang Waktu:
            </span>
            <SegmentedControl.Root
              size="2"
              value={timeRange}
              onValueChange={(val) => setTimeRange(val as ReportTimeRange)}
            >
              <SegmentedControl.Item value="today">Hari Ini</SegmentedControl.Item>
              <SegmentedControl.Item value="7d">7 Hari</SegmentedControl.Item>
              <SegmentedControl.Item value="30d">30 Hari</SegmentedControl.Item>
              <SegmentedControl.Item value="this_month">Bulan Ini</SegmentedControl.Item>
              <SegmentedControl.Item value="all">Semua Waktu</SegmentedControl.Item>
            </SegmentedControl.Root>
          </div>

          <Text size="1" className="text-neutral-400 italic text-[11px]">
            Data diperbarui secara langsung dari aktivitas live chat & tiket CRM
          </Text>
        </Flex>
      </div>

      {/* Error State */}
      {errorMessage && (
        <Callout.Root color="red" size="1">
          <Callout.Icon>
            <AlertCircle size={14} />
          </Callout.Icon>
          <Callout.Text>{errorMessage}</Callout.Text>
        </Callout.Root>
      )}

      {/* Loading Skeleton / State */}
      {isLoading && !metrics ? (
        <Flex justify="center" align="center" className="py-20">
          <Flex direction="column" align="center" gap="3">
            <Loader2 size={32} className="animate-spin text-emerald-600" />
            <Text size="2" className="text-neutral-500">
              Memuat analitik performa CRM...
            </Text>
          </Flex>
        </Flex>
      ) : metrics ? (
        <div className="flex flex-col gap-5 w-full">
          {/* 1. Top KPI Metric Stat Cards */}
          <KpiCardsGrid kpi={metrics.kpi} />

          {/* 2. Category & Ticket Status Breakdowns */}
          <CategoryBreakdown
            distribution={metrics.categoryDistribution}
            kpi={metrics.kpi}
          />

          {/* 3. Daily Activity Trend Bar Chart */}
          <DailyTrendChart trend={metrics.dailyTrend} />

          {/* 4. Agent Workload & Performance Leaderboard */}
          <AgentLeaderboard agents={metrics.agentWorkloads} />
        </div>
      ) : null}
    </div>
  );
}
