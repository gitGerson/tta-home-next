"use server";

import { getSession } from "@/lib/auth";
import { hasPermission, hasAnyPermission } from "@/lib/access";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/modules/rbac/constants";
import { workOrderService } from "./services/work-order.service";
import { HOME_DISABLED_MESSAGE, isHomeIntegrationEnabled } from "@/integrations/home/client";
import type { HomeDepartment, HomePicItem } from "@/integrations/home/types";
import type { EscalateTicketInput, WorkOrderDTO } from "./types";
import { z } from "zod";
import { revalidatePath } from "next/cache";

export interface ActionResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  errors?: Record<string, string[]>;
}

const escalateSchema = z.object({
  ticketId: z.string().min(1, "Ticket ID tidak boleh kosong"),
  department: z.enum(["PRODUKSI", "MARKETING", "AUDIT"]),
  picId: z.string().min(1, "PIC wajib dipilih"),
  picName: z.string().min(1, "Nama PIC tidak boleh kosong"),
  picEmail: z.string().optional(),
  notes: z.string().optional(),
});

export async function fetchDepartmentPicsAction(
  department: HomeDepartment
): Promise<ActionResponse<HomePicItem[]>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Silakan masuk kembali." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.WORK_ORDERS_MANAGE);
  if (!allowed) {
    return { success: false, message: "Forbidden. Anda tidak memiliki izin eskalasi Work Order." };
  }

  if (!isHomeIntegrationEnabled()) {
    return { success: false, message: HOME_DISABLED_MESSAGE };
  }

  const parsedDepartment = escalateSchema.shape.department.safeParse(department);
  if (!parsedDepartment.success) {
    return { success: false, message: "Departemen tidak valid." };
  }

  try {
    const pics = await workOrderService.getDepartmentPics(parsedDepartment.data);
    return { success: true, data: pics };
  } catch (err) {
    return {
      success: false,
      message: err instanceof Error ? err.message : "Gagal memuat daftar PIC dari HOME.",
    };
  }
}

export async function escalateTicketToHomeAction(
  input: EscalateTicketInput
): Promise<ActionResponse<WorkOrderDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Silakan masuk kembali." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.WORK_ORDERS_MANAGE);
  if (!allowed) {
    return {
      success: false,
      message: "Akses ditolak. Anda tidak memiliki izin untuk mengeskalasikan tiket ke HOME.",
    };
  }

  if (!isHomeIntegrationEnabled()) {
    return { success: false, message: HOME_DISABLED_MESSAGE };
  }

  const parsed = escalateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: "Data eskalasi tidak valid.",
      errors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { id: true, name: true, email: true },
    });

    const result = await workOrderService.escalateTicket(parsed.data, {
      id: session.userId,
      name: user?.name || session.username,
      email: user?.email || "",
    });

    if (result.success && result.workOrder) {
      revalidatePath("/tickets");
      return {
        success: true,
        message: result.message || `Eskalasi ke HOME berhasil (${result.homeWoId}).`,
        data: result.workOrder,
      };
    }

    return {
      success: false,
      message: result.message || "Gagal mengirimkan eskalasi ke HOME.",
      data: result.workOrder,
    };
  } catch (err) {
    return {
      success: false,
      message: err instanceof Error ? err.message : "Terjadi kesalahan saat memproses eskalasi.",
    };
  }
}

export async function getWorkOrderDetailsAction(
  ticketId: string
): Promise<ActionResponse<WorkOrderDTO | null>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized." };
  }

  const allowed = await hasAnyPermission(session.userId, [
    PERMISSIONS.WORK_ORDERS_READ,
    PERMISSIONS.WORK_ORDERS_MANAGE,
    PERMISSIONS.TICKETS_READ,
  ]);
  if (!allowed) {
    return { success: false, message: "Forbidden." };
  }

  if (typeof ticketId !== "string" || !ticketId.trim()) {
    return { success: false, message: "Ticket ID tidak valid." };
  }

  try {
    const data = await workOrderService.getWorkOrderByTicketId(ticketId.trim());
    return { success: true, data };
  } catch (err) {
    return {
      success: false,
      message: err instanceof Error ? err.message : "Gagal memuat detail Work Order.",
    };
  }
}
