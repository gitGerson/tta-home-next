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
    return { success: false, message: "Invalid session. Please log in again." };
  }

  const allowed = await hasAnyPermission(session.userId, [
    PERMISSIONS.CANNED_RESPONSES_READ,
    PERMISSIONS.CANNED_RESPONSES_MANAGE,
  ]);
  if (!allowed) {
    return { success: false, message: "Access denied. You do not have permission to view template responses." };
  }

  const parsed = filterCannedResponseSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: "Invalid filter parameters.",
      errors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    const result = await cannedResponseService.list(parsed.data);
    return { success: true, data: result };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to load template responses." };
  }
}

export async function listActiveCannedResponsesAction(): Promise<
  ActionResponse<CannedResponseDTO[]>
> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session. Please log in again." };
  }

  // Active responses are needed by agents replying in live chat or admins
  const allowed = await hasAnyPermission(session.userId, [
    PERMISSIONS.CONVERSATIONS_REPLY,
    PERMISSIONS.CONVERSATIONS_READ,
    PERMISSIONS.CANNED_RESPONSES_READ,
    PERMISSIONS.CANNED_RESPONSES_MANAGE,
  ]);
  if (!allowed) {
    return { success: false, message: "Access denied." };
  }

  try {
    const data = await cannedResponseService.listActive();
    return { success: true, data };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to load active template responses." };
  }
}

export async function createCannedResponseAction(
  rawInput: unknown
): Promise<ActionResponse<CannedResponseDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session. Please log in again." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.CANNED_RESPONSES_MANAGE);
  if (!allowed) {
    return { success: false, message: "Access denied. You do not have permission to manage template responses." };
  }

  const parsed = createCannedResponseSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message: "Invalid input. Please check the marked fields.",
      errors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    const created = await cannedResponseService.create(parsed.data);
    revalidatePath("/settings");
    return { success: true, data: created, message: "Template response created successfully." };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to create template response." };
  }
}

export async function updateCannedResponseAction(
  rawInput: unknown
): Promise<ActionResponse<CannedResponseDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session. Please log in again." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.CANNED_RESPONSES_MANAGE);
  if (!allowed) {
    return { success: false, message: "Access denied. You do not have permission to manage template responses." };
  }

  const parsed = updateCannedResponseSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message: "Invalid input. Please check the marked fields.",
      errors: parsed.error.flatten().fieldErrors,
    };
  }

  const { id, ...data } = parsed.data;

  try {
    const updated = await cannedResponseService.update(id, data);
    revalidatePath("/settings");
    return { success: true, data: updated, message: "Template response updated successfully." };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to update template response." };
  }
}

export async function toggleCannedResponseActiveAction(
  id: string
): Promise<ActionResponse<CannedResponseDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session. Please log in again." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.CANNED_RESPONSES_MANAGE);
  if (!allowed) {
    return { success: false, message: "Access denied." };
  }

  try {
    const updated = await cannedResponseService.toggleActive(id);
    revalidatePath("/settings");
    return {
      success: true,
      data: updated,
      message: `Template response "${updated.title}" ${updated.isActive ? "enabled" : "disabled"}.`,
    };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to toggle template response status." };
  }
}

export async function deleteCannedResponseAction(id: string): Promise<ActionResponse<void>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session. Please log in again." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.CANNED_RESPONSES_MANAGE);
  if (!allowed) {
    return { success: false, message: "Access denied." };
  }

  try {
    await cannedResponseService.delete(id);
    revalidatePath("/settings");
    return { success: true, message: "Template response deleted successfully." };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to delete template response." };
  }
}

