"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { hasPermission, hasAnyPermission } from "@/lib/access";
import { PERMISSIONS } from "@/modules/rbac/constants";
import { cannedResponseService } from "./services/canned-response.service";
import {
  createCannedResponseSchema,
  updateCannedResponseSchema,
  filterCannedResponseSchema,
} from "./schemas/canned-response.schema";
import type {
  ActionResponse,
  CannedResponseDTO,
  CannedResponseFilterInput,
  PaginatedResult,
} from "./types";

export async function listCannedResponsesAction(
  input: CannedResponseFilterInput = {}
): Promise<ActionResponse<PaginatedResult<CannedResponseDTO>>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Sesi tidak valid. Silakan login kembali." };
  }

  const allowed = await hasAnyPermission(session.userId, [
    PERMISSIONS.CANNED_RESPONSES_READ,
    PERMISSIONS.CANNED_RESPONSES_MANAGE,
  ]);
  if (!allowed) {
    return { success: false, message: "Akses ditolak. Anda tidak memiliki izin melihat respon cepat." };
  }

  const parsed = filterCannedResponseSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: "Filter data tidak valid.",
      errors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    const result = await cannedResponseService.list(parsed.data);
    return { success: true, data: result };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Gagal memuat respon cepat." };
  }
}

export async function listActiveCannedResponsesAction(): Promise<
  ActionResponse<CannedResponseDTO[]>
> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Sesi tidak valid. Silakan login kembali." };
  }

  // Active responses are needed by agents replying in live chat or admins
  const allowed = await hasAnyPermission(session.userId, [
    PERMISSIONS.CONVERSATIONS_REPLY,
    PERMISSIONS.CONVERSATIONS_READ,
    PERMISSIONS.CANNED_RESPONSES_READ,
    PERMISSIONS.CANNED_RESPONSES_MANAGE,
  ]);
  if (!allowed) {
    return { success: false, message: "Akses ditolak." };
  }

  try {
    const data = await cannedResponseService.listActive();
    return { success: true, data };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Gagal memuat daftar respon aktif." };
  }
}

export async function createCannedResponseAction(
  rawInput: unknown
): Promise<ActionResponse<CannedResponseDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Sesi tidak valid. Silakan login kembali." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.CANNED_RESPONSES_MANAGE);
  if (!allowed) {
    return { success: false, message: "Akses ditolak. Anda tidak memiliki izin mengelola respon cepat." };
  }

  const parsed = createCannedResponseSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message: "Input tidak valid. Periksa kolom yang ditandai.",
      errors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    const created = await cannedResponseService.create(parsed.data);
    revalidatePath("/settings");
    return { success: true, data: created, message: "Respon cepat berhasil ditambahkan." };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Gagal menambahkan respon cepat." };
  }
}

export async function updateCannedResponseAction(
  rawInput: unknown
): Promise<ActionResponse<CannedResponseDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Sesi tidak valid. Silakan login kembali." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.CANNED_RESPONSES_MANAGE);
  if (!allowed) {
    return { success: false, message: "Akses ditolak. Anda tidak memiliki izin mengelola respon cepat." };
  }

  const parsed = updateCannedResponseSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message: "Input tidak valid. Periksa kolom yang ditandai.",
      errors: parsed.error.flatten().fieldErrors,
    };
  }

  const { id, ...data } = parsed.data;

  try {
    const updated = await cannedResponseService.update(id, data);
    revalidatePath("/settings");
    return { success: true, data: updated, message: "Respon cepat berhasil diperbarui." };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Gagal memperbarui respon cepat." };
  }
}

export async function toggleCannedResponseActiveAction(
  id: string
): Promise<ActionResponse<CannedResponseDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Sesi tidak valid. Silakan login kembali." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.CANNED_RESPONSES_MANAGE);
  if (!allowed) {
    return { success: false, message: "Akses ditolak." };
  }

  try {
    const updated = await cannedResponseService.toggleActive(id);
    revalidatePath("/settings");
    return {
      success: true,
      data: updated,
      message: `Respon cepat "${updated.title}" ${updated.isActive ? "diaktifkan" : "dinonaktifkan"}.`,
    };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Gagal mengubah status respon cepat." };
  }
}

export async function deleteCannedResponseAction(id: string): Promise<ActionResponse<void>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Sesi tidak valid. Silakan login kembali." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.CANNED_RESPONSES_MANAGE);
  if (!allowed) {
    return { success: false, message: "Akses ditolak." };
  }

  try {
    await cannedResponseService.delete(id);
    revalidatePath("/settings");
    return { success: true, message: "Respon cepat berhasil dihapus." };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Gagal menghapus respon cepat." };
  }
}

