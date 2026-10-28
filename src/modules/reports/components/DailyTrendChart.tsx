"use client";

import { Flex, Text } from "@radix-ui/themes";
import { TrendingUp } from "lucide-react";
import type { DailyTrendItem } from "../types";

interface DailyTrendChartProps {
  trend: DailyTrendItem[];
}

export function DailyTrendChart({ trend }: DailyTrendChartProps) {
  const maxVal = Math.max(
    1,
    ...trend.map((t) => Math.max(t.created, t.resolved))
  );

  return (
    <div className="p-4 sm:p-5 bg-white border border-neutral-200/80 rounded-xl shadow-xs flex flex-col gap-4 w-full">
      <Flex justify="between" align="center" wrap="wrap" gap="3">
        <Flex align="center" gap="3">
          <div className="p-2 bg-neutral-100 text-neutral-700 rounded-lg shrink-0">
            <TrendingUp size={16} />
          </div>
          <div className="flex flex-col gap-0.5">
            <Text as="p" size="3" weight="bold" className="text-neutral-900">
              Tren Aktivitas Harian
            </Text>
            <Text as="p" size="1" className="text-neutral-500">
              Perbandingan tiket komplain masuk vs tiket yang diselesaikan
            </Text>
          </div>
        </Flex>

        <Flex align="center" gap="4" className="text-xs text-neutral-600">
          <Flex align="center" gap="2">
            <div className="w-3 h-3 bg-blue-600 rounded-xs shrink-0" />
            <span>Tiket Masuk</span>
          </Flex>
          <Flex align="center" gap="2">
            <div className="w-3 h-3 bg-emerald-500 rounded-xs shrink-0" />
            <span>Tiket Selesai</span>
          </Flex>
        </Flex>
      </Flex>

      {/* Bar Chart Canvas */}
      <div className="pt-4 pb-2">
        <div className="h-44 flex items-end justify-between gap-2 sm:gap-4 px-2 border-b border-neutral-200">
          {trend.map((item) => {
            const createdHeight = Math.max(4, Math.round((item.created / maxVal) * 140));
            const resolvedHeight = Math.max(4, Math.round((item.resolved / maxVal) * 140));

            const formattedDate = new Date(item.date).toLocaleDateString("id-ID", {
              day: "numeric",
              month: "short",
            });

            return (
              <div
                key={item.date}
                className="flex-1 flex flex-col items-center gap-1.5 group relative h-full justify-end"
              >
                {/* Tooltip on Hover */}
                <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute -top-10 bg-neutral-900 text-white text-[11px] rounded-md px-2.5 py-1 shadow-lg pointer-events-none whitespace-nowrap z-20">
                  <div className="font-semibold">{item.date}</div>
                  <div>Masuk: {item.created} &bull; Selesai: {item.resolved}</div>
                </div>

                {/* Dual Bars */}
                <div className="flex items-end gap-1.5 w-full justify-center">
                  <div
                    style={{ height: `${createdHeight}px` }}
                    className="w-2.5 sm:w-4 bg-blue-500 hover:bg-blue-600 rounded-t-xs transition-all"
                  />
                  <div
                    style={{ height: `${resolvedHeight}px` }}
                    className="w-2.5 sm:w-4 bg-emerald-500 hover:bg-emerald-600 rounded-t-xs transition-all"
                  />
                </div>

                {/* X Axis Label */}
                <span className="text-[10px] text-neutral-400 font-medium tracking-tight mt-1 whitespace-nowrap">
                  {formattedDate}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
