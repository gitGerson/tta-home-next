"use server";

import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/access";
import { PERMISSIONS } from "@/modules/rbac/constants";
import { reportService } from "./services/report.service";
import type { ReportTimeRange, DashboardMetricsResult } from "./types";

export interface ActionResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
}

export async function getDashboardMetricsAction(
  range: ReportTimeRange = "30d"
): Promise<ActionResponse<DashboardMetricsResult>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Silakan login kembali." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.REPORTS_READ);
  if (!allowed) {
    return {
      success: false,
      message: "Akses ditolak. Anda tidak memiliki izin untuk melihat laporan analitik.",
    };
  }

  try {
    const data = await reportService.getDashboardMetrics(range);
    return { success: true, data };
  } catch (err) {
    return {
      success: false,
      message: err instanceof Error ? err.message : "Gagal memuat metrik dashboard.",
    };
  }
}

export async function exportTicketsCsvAction(
  range: ReportTimeRange = "all"
): Promise<ActionResponse<string>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Silakan login kembali." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.REPORTS_EXPORT);
  if (!allowed) {
    return {
      success: false,
      message: "Akses ditolak. Anda tidak memiliki izin untuk mengekspor laporan.",
    };
  }

  try {
    const csv = await reportService.generateTicketsCsv(range);
    return { success: true, data: csv };
  } catch (err) {
    return {
      success: false,
      message: err instanceof Error ? err.message : "Gagal membuat file export CSV.",
    };
  }
}

