"use client";

import { Flex, Text, Badge } from "@radix-ui/themes";
import { Package, Utensils, FolderArchive } from "lucide-react";
import type { CategoryDistributionDTO, DashboardKpiDTO } from "../types";

interface CategoryBreakdownProps {
  distribution: CategoryDistributionDTO;
  kpi: DashboardKpiDTO;
}

export function CategoryBreakdown({ distribution, kpi }: CategoryBreakdownProps) {
  const total = distribution.produk + distribution.kuliner + distribution.other;
  const produkPct = total > 0 ? Math.round((distribution.produk / total) * 100) : 0;
  const kulinerPct = total > 0 ? Math.round((distribution.kuliner / total) * 100) : 0;
  const otherPct = Math.max(0, 100 - (produkPct + kulinerPct));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 w-full">
      {/* 1. Category Split */}
      <div className="p-4 sm:p-5 bg-white border border-neutral-200/80 rounded-xl shadow-xs flex flex-col justify-between gap-4">
        <Flex justify="between" align="center" gap="3">
          <div className="flex flex-col gap-1">
            <Text as="p" size="3" weight="bold" className="text-neutral-900">
              Distribusi Kategori Komplain
            </Text>
            <Text as="p" size="1" className="text-neutral-500">
              Perbandingan keluhan kemasan produk vs layanan kuliner
            </Text>
          </div>
          <Badge size="1" variant="surface" color="gray">
            {total} Total
          </Badge>
        </Flex>

        {/* Visual Multi-segment Progress Bar */}
        <div className="h-3 w-full bg-neutral-100 rounded-full overflow-hidden flex">
          {produkPct > 0 && (
            <div
              style={{ width: `${produkPct}%` }}
              className="bg-indigo-600 transition-all duration-300"
              title={`Produk: ${distribution.produk} (${produkPct}%)`}
            />
          )}
          {kulinerPct > 0 && (
            <div
              style={{ width: `${kulinerPct}%` }}
              className="bg-amber-500 transition-all duration-300"
              title={`Kuliner: ${distribution.kuliner} (${kulinerPct}%)`}
            />
          )}
          {otherPct > 0 && (
            <div
              style={{ width: `${otherPct}%` }}
              className="bg-neutral-400 transition-all duration-300"
              title={`Lainnya: ${distribution.other} (${otherPct}%)`}
            />
          )}
        </div>

        {/* Legend & Breakdown stats */}
        <div className="grid grid-cols-3 gap-3 pt-1">
          <div className="p-3 bg-neutral-50 rounded-lg flex flex-col gap-1.5 border border-neutral-100">
            <Flex align="center" gap="2">
              <Package size={14} className="text-indigo-600 shrink-0" />
              <Text size="1" weight="medium" className="text-neutral-700">
                Produk
              </Text>
            </Flex>
            <Text as="p" size="4" weight="bold" className="text-neutral-900 tabular-nums">
              {distribution.produk}
            </Text>
            <Text as="p" size="1" className="text-neutral-400 text-[11px] tabular-nums">
              {produkPct}% dari total
            </Text>
          </div>

          <div className="p-3 bg-neutral-50 rounded-lg flex flex-col gap-1.5 border border-neutral-100">
            <Flex align="center" gap="2">
              <Utensils size={14} className="text-amber-600 shrink-0" />
              <Text size="1" weight="medium" className="text-neutral-700">
                Kuliner
              </Text>
            </Flex>
            <Text as="p" size="4" weight="bold" className="text-neutral-900 tabular-nums">
              {distribution.kuliner}
            </Text>
            <Text as="p" size="1" className="text-neutral-400 text-[11px] tabular-nums">
              {kulinerPct}% dari total
            </Text>
          </div>

          <div className="p-3 bg-neutral-50 rounded-lg flex flex-col gap-1.5 border border-neutral-100">
            <Flex align="center" gap="2">
              <FolderArchive size={14} className="text-neutral-600 shrink-0" />
              <Text size="1" weight="medium" className="text-neutral-700">
                Lainnya
              </Text>
            </Flex>
            <Text as="p" size="4" weight="bold" className="text-neutral-900 tabular-nums">
              {distribution.other}
            </Text>
            <Text as="p" size="1" className="text-neutral-400 text-[11px] tabular-nums">
              {otherPct}% dari total
            </Text>
          </div>
        </div>
      </div>

      {/* 2. Status Distribution Matrix */}
      <div className="p-4 sm:p-5 bg-white border border-neutral-200/80 rounded-xl shadow-xs flex flex-col justify-between gap-4">
        <Flex justify="between" align="center" gap="3">
          <div className="flex flex-col gap-1">
            <Text as="p" size="3" weight="bold" className="text-neutral-900">
              Siklus Status Tiket Komplain
            </Text>
            <Text as="p" size="1" className="text-neutral-500">
              Perkembangan penanganan tiket saat ini
            </Text>
          </div>
        </Flex>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="p-3 border border-blue-100 bg-blue-50/50 rounded-lg flex flex-col gap-1">
            <Text as="p" size="1" className="text-blue-700 font-semibold uppercase text-[10px] tracking-wider">
              1. Tiket Baru (New)
            </Text>
            <Text as="p" size="4" weight="bold" className="text-blue-900 tabular-nums">
              {kpi.newTickets}
            </Text>
            <Text as="p" size="1" className="text-blue-700/70 text-[11px]">
              Menunggu respon
            </Text>
          </div>

          <div className="p-3 border border-amber-100 bg-amber-50/50 rounded-lg flex flex-col gap-1">
            <Text as="p" size="1" className="text-amber-700 font-semibold uppercase text-[10px] tracking-wider">
              2. Dalam Proses
            </Text>
            <Text as="p" size="4" weight="bold" className="text-amber-900 tabular-nums">
              {kpi.inProgressTickets}
            </Text>
            <Text as="p" size="1" className="text-amber-700/70 text-[11px]">
              Ditangani agen
            </Text>
          </div>

          <div className="p-3 border border-purple-100 bg-purple-50/50 rounded-lg flex flex-col gap-1">
            <Text as="p" size="1" className="text-purple-700 font-semibold uppercase text-[10px] tracking-wider">
              3. Eskalasi HOME
            </Text>
            <Text as="p" size="4" weight="bold" className="text-purple-900 tabular-nums">
              {kpi.escalatedTickets}
            </Text>
            <Text as="p" size="1" className="text-purple-700/70 text-[11px]">
              Investigasi pabrik/outlet
            </Text>
          </div>

          <div className="p-3 border border-emerald-100 bg-emerald-50/50 rounded-lg flex flex-col gap-1">
            <Text as="p" size="1" className="text-emerald-700 font-semibold uppercase text-[10px] tracking-wider">
              4. Selesai (Resolved)
            </Text>
            <Text as="p" size="4" weight="bold" className="text-emerald-900 tabular-nums">
              {kpi.resolvedTickets}
            </Text>
            <Text as="p" size="1" className="text-emerald-700/70 text-[11px]">
              Solusi terkonfirmasi
            </Text>
          </div>

          <div className="p-3 border border-neutral-200 bg-neutral-50 rounded-lg flex flex-col gap-1">
            <Text as="p" size="1" className="text-neutral-700 font-semibold uppercase text-[10px] tracking-wider">
              5. Ditutup (Closed)
            </Text>
            <Text as="p" size="4" weight="bold" className="text-neutral-900 tabular-nums">
              {kpi.closedTickets}
            </Text>
            <Text as="p" size="1" className="text-neutral-500 text-[11px]">
              Arsip final
            </Text>
          </div>

          <div className="p-3 border border-neutral-200 bg-neutral-50 rounded-lg flex flex-col gap-1">
            <Text as="p" size="1" className="text-neutral-700 font-semibold uppercase text-[10px] tracking-wider">
              Tingkat Selesai
            </Text>
            <Text as="p" size="4" weight="bold" className="text-emerald-700 tabular-nums">
              {kpi.resolutionRate}%
            </Text>
            <Text as="p" size="1" className="text-neutral-500 text-[11px]">
              Target SLA &ge; 80%
            </Text>
          </div>
        </div>
      </div>
    </div>
  );
}
