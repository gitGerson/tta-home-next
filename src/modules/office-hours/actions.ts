"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/access";
import { PERMISSIONS } from "@/modules/rbac/constants";
import { officeHoursService } from "./services/office-hours.service";
import type { GeneralOfficeHoursDTO, UpdateGeneralOfficeHoursInput } from "./types";
import { z } from "zod";

const dailyScheduleSchema = z.object({
  day: z.enum([
    "MONDAY",
    "TUESDAY",
    "WEDNESDAY",
    "THURSDAY",
    "FRIDAY",
    "SATURDAY",
    "SUNDAY",
  ]),
  enabled: z.boolean(),
  start: z.string().regex(/^([0-1][0-9]|2[0-3]):[0-5][0-9]$/, "Format start time harus HH:mm"),
  end: z.string().regex(/^([0-1][0-9]|2[0-3]):[0-5][0-9]$/, "Format end time harus HH:mm"),
});

const updateGeneralOfficeHoursSchema = z.object({
  timezone: z.string().default("Asia/Jakarta"),
  schedule: z.array(dailyScheduleSchema).min(7, "Jadwal harus mencakup 7 hari"),
  outsideHoursMessage: z.string().min(5, "Pesan balasan di luar jam operasional minimal 5 karakter"),
  outsideHoursFormTemplateId: z.string().nullable().optional(),
});

export interface ActionResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  errors?: Record<string, string[]>;
}

export async function getGeneralOfficeHoursAction(): Promise<
  ActionResponse<GeneralOfficeHoursDTO>
> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Silakan masuk kembali." };
  }

  try {
    const data = await officeHoursService.getGeneralOfficeHours();
    return { success: true, data };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Gagal memuat jadwal operasional." };
  }
}

export async function updateGeneralOfficeHoursAction(
  input: UpdateGeneralOfficeHoursInput
): Promise<ActionResponse<GeneralOfficeHoursDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Silakan masuk kembali." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.OFFICE_HOURS_MANAGE);
  if (!allowed) {
    return {
      success: false,
      message: "Akses ditolak. Anda tidak memiliki izin untuk mengubah jam operasional.",
    };
  }

  const parsed = updateGeneralOfficeHoursSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: "Validasi gagal. Periksa kembali form pengaturan jam operasional.",
      errors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    const data = await officeHoursService.updateGeneralOfficeHours(parsed.data);
    revalidatePath("/settings");
    return { success: true, data };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Gagal menyimpan jadwal operasional." };
  }
}

