"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/access";
import { PERMISSIONS } from "@/modules/rbac/constants";
import { assignmentService } from "./services/assignment.service";
import type { AgentDTO, CandidateUserDTO, SaveAgentInput } from "./types";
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

const saveAgentSchema = z.object({
  userId: z.number().int().positive("User ID harus valid"),
  specialization: z.enum(["PRODUK", "KULINER", "ALL"]),
  useCustomHours: z.boolean(),
  workingHours: z.array(dailyScheduleSchema).optional().nullable(),
});

export interface ActionResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  errors?: Record<string, string[]>;
}

export async function listAgentsAction(): Promise<ActionResponse<AgentDTO[]>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Silakan masuk kembali." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.AGENTS_READ);
  if (!allowed) {
    return {
      success: false,
      message: "Akses ditolak. Anda tidak memiliki izin untuk melihat daftar agent.",
    };
  }

  try {
    const data = await assignmentService.listAgents();
    return { success: true, data };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Gagal memuat daftar agent." };
  }
}

export async function listCandidateUsersAction(): Promise<ActionResponse<CandidateUserDTO[]>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Silakan masuk kembali." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.AGENTS_MANAGE);
  if (!allowed) {
    return {
      success: false,
      message: "Akses ditolak. Anda tidak memiliki izin untuk mengelola agent.",
    };
  }

  try {
    const data = await assignmentService.listCandidateUsers();
    return { success: true, data };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Gagal memuat daftar user." };
  }
}

export async function saveAgentAction(input: SaveAgentInput): Promise<ActionResponse<AgentDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Silakan masuk kembali." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.AGENTS_MANAGE);
  if (!allowed) {
    return {
      success: false,
      message: "Akses ditolak. Anda tidak memiliki izin untuk mengonfigurasi agent.",
    };
  }

  const parsed = saveAgentSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: "Validasi gagal. Periksa kembali data agent.",
      errors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    const data = await assignmentService.saveAgent(parsed.data);
    revalidatePath("/settings");
    return { success: true, data };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Gagal menyimpan konfigurasi agent." };
  }
}

export async function removeAgentAction(userId: number): Promise<ActionResponse> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Silakan masuk kembali." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.AGENTS_MANAGE);
  if (!allowed) {
    return {
      success: false,
      message: "Akses ditolak. Anda tidak memiliki izin untuk menghapus agent.",
    };
  }

  try {
    await assignmentService.removeAgent(userId);
    revalidatePath("/settings");
    return { success: true, message: "Status agent berhasil dilepas." };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Gagal melepas status agent." };
  }
}

