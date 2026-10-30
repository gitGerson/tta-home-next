"use client";

import { Flex, Text, Badge } from "@radix-ui/themes";
import {
  Ticket,
  CheckCircle2,
  Clock,
  Timer,
  Building2,
  MessageSquare,
} from "lucide-react";
import type { DashboardKpiDTO } from "../types";

interface KpiCardsGridProps {
  kpi: DashboardKpiDTO;
}

export function KpiCardsGrid({ kpi }: KpiCardsGridProps) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4 w-full">
      {/* 1. Total Tickets */}
      <div className="p-3 sm:p-4 bg-white border border-neutral-200/80 rounded-xl shadow-xs flex flex-col justify-between gap-2.5 sm:gap-3">
        <Flex justify="between" align="center" gap="2">
          <Text size="1" weight="medium" className="text-neutral-500 uppercase tracking-wider text-[10.5px] sm:text-[11px] truncate">
            Total Tiket
          </Text>
          <div className="p-1.5 bg-blue-50 text-blue-600 rounded-lg shrink-0">
            <Ticket size={16} />
          </div>
        </Flex>
        <div>
          <Text size={{ initial: "5", sm: "6" }} weight="bold" className="text-neutral-900 tabular-nums">
            {kpi.totalTickets}
          </Text>
        </div>
        <Flex align="center" gap="1.5" className="text-[10.5px] sm:text-[11px] text-neutral-500 flex-wrap">
          <Badge size="1" color="blue" variant="soft">
            {kpi.newTickets} Baru
          </Badge>
          <span>&bull;</span>
          <Badge size="1" color="amber" variant="soft">
            {kpi.inProgressTickets} Proses
          </Badge>
        </Flex>
      </div>

      {/* 2. Resolution Rate */}
      <div className="p-3 sm:p-4 bg-white border border-neutral-200/80 rounded-xl shadow-xs flex flex-col justify-between gap-2.5 sm:gap-3">
        <Flex justify="between" align="center" gap="2">
          <Text size="1" weight="medium" className="text-neutral-500 uppercase tracking-wider text-[10.5px] sm:text-[11px] truncate">
            Tingkat Resolusi
          </Text>
          <div className="p-1.5 bg-emerald-50 text-emerald-600 rounded-lg shrink-0">
            <CheckCircle2 size={16} />
          </div>
        </Flex>
        <div>
          <Text size={{ initial: "5", sm: "6" }} weight="bold" className="text-emerald-700 tabular-nums">
            {kpi.resolutionRate}%
          </Text>
        </div>
        <Text as="p" size="1" className="text-neutral-500 text-[10.5px] sm:text-[11px] truncate">
          {kpi.resolvedTickets + kpi.closedTickets} dari {kpi.totalTickets} tiket selesai
        </Text>
      </div>

      {/* 3. SLA First Response Time (FRT) */}
      <div className="p-3 sm:p-4 bg-white border border-neutral-200/80 rounded-xl shadow-xs flex flex-col justify-between gap-2.5 sm:gap-3">
        <Flex justify="between" align="center" gap="2">
          <Text size="1" weight="medium" className="text-neutral-500 uppercase tracking-wider text-[10.5px] sm:text-[11px] truncate">
            First Response (FRT)
          </Text>
          <div className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg shrink-0">
            <Clock size={16} />
          </div>
        </Flex>
        <div>
          <Text size={{ initial: "5", sm: "6" }} weight="bold" className="text-neutral-900 tabular-nums">
            {kpi.avgFirstResponseMinutes !== null
              ? `${kpi.avgFirstResponseMinutes}m`
              : "-"}
          </Text>
        </div>
        <Text as="p" size="1" className="text-neutral-500 text-[10.5px] sm:text-[11px] truncate">
          {kpi.avgFirstResponseMinutes !== null && kpi.avgFirstResponseMinutes <= 15 ? (
            <span className="text-emerald-600 font-medium">Target SLA &lt; 15m</span>
          ) : (
            "Rata-rata respon agen"
          )}
        </Text>
      </div>

      {/* 4. Average Resolution Time (ART) */}
      <div className="p-3 sm:p-4 bg-white border border-neutral-200/80 rounded-xl shadow-xs flex flex-col justify-between gap-2.5 sm:gap-3">
        <Flex justify="between" align="center" gap="2">
          <Text size="1" weight="medium" className="text-neutral-500 uppercase tracking-wider text-[10.5px] sm:text-[11px] truncate">
            Resolution Time (ART)
          </Text>
          <div className="p-1.5 bg-amber-50 text-amber-600 rounded-lg shrink-0">
            <Timer size={16} />
          </div>
        </Flex>
        <div>
          <Text size={{ initial: "5", sm: "6" }} weight="bold" className="text-neutral-900 tabular-nums">
            {kpi.avgResolutionHours !== null
              ? kpi.avgResolutionHours > 24
                ? `${(kpi.avgResolutionHours / 24).toFixed(1)}h`
                : `${kpi.avgResolutionHours}j`
              : "-"}
          </Text>
        </div>
        <Text as="p" size="1" className="text-neutral-500 text-[10.5px] sm:text-[11px] truncate">
          Rata-rata tiket hingga tuntas
        </Text>
      </div>

      {/* 5. Escalated to HOME */}
      <div className="p-3 sm:p-4 bg-white border border-neutral-200/80 rounded-xl shadow-xs flex flex-col justify-between gap-2.5 sm:gap-3">
        <Flex justify="between" align="center" gap="2">
          <Text size="1" weight="medium" className="text-neutral-500 uppercase tracking-wider text-[10.5px] sm:text-[11px] truncate">
            Eskalasi HOME
          </Text>
          <div className="p-1.5 bg-purple-50 text-purple-600 rounded-lg shrink-0">
            <Building2 size={16} />
          </div>
        </Flex>
        <div>
          <Text size={{ initial: "5", sm: "6" }} weight="bold" className="text-purple-700 tabular-nums">
            {kpi.escalatedTickets}
          </Text>
        </div>
        <Text as="p" size="1" className="text-neutral-500 text-[10.5px] sm:text-[11px] truncate">
          Diteruskan ke Produksi/Mkt/Audit
        </Text>
      </div>

      {/* 6. Active Live Chats */}
      <div className="p-3 sm:p-4 bg-white border border-neutral-200/80 rounded-xl shadow-xs flex flex-col justify-between gap-2.5 sm:gap-3">
        <Flex justify="between" align="center" gap="2">
          <Text size="1" weight="medium" className="text-neutral-500 uppercase tracking-wider text-[10.5px] sm:text-[11px] truncate">
            Live Chat Aktif
          </Text>
          <div className="p-1.5 bg-emerald-50 text-emerald-600 rounded-lg shrink-0">
            <MessageSquare size={16} />
          </div>
        </Flex>
        <div>
          <Text size={{ initial: "5", sm: "6" }} weight="bold" className="text-neutral-900 tabular-nums">
            {kpi.activeConversations}
          </Text>
        </div>
        <Text as="p" size="1" className="text-neutral-500 text-[10.5px] sm:text-[11px] truncate">
          Dari {kpi.totalConversations} total sesi
        </Text>
      </div>
    </div>
  );
}
