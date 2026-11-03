"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { hasPermission, hasAnyPermission } from "@/lib/access";
import { PERMISSIONS } from "@/modules/rbac/constants";
import { formTemplateService } from "./services/form-template.service";
import {
  createFormTemplateSchema,
  updateFormTemplateSchema,
  filterFormTemplateSchema,
} from "./schemas/form-template.schema";
import type {
  ActionResponse,
  FormTemplateDTO,
  FormTemplateFilterInput,
  PaginatedResult,
} from "./types";

export async function listFormTemplatesAction(
  input: FormTemplateFilterInput = {}
): Promise<ActionResponse<PaginatedResult<FormTemplateDTO>>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session. Please log in again." };
  }

  const allowed = await hasAnyPermission(session.userId, [
    PERMISSIONS.FORMS_READ,
    PERMISSIONS.FORMS_MANAGE,
  ]);
  if (!allowed) {
    return { success: false, message: "Access denied. You do not have permission to view forms." };
  }

  const parsed = filterFormTemplateSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: "Invalid filter parameters.",
      errors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    const result = await formTemplateService.list(parsed.data);
    return { success: true, data: result };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to load form templates." };
  }
}

export async function listActiveFormTemplatesAction(): Promise<
  ActionResponse<FormTemplateDTO[]>
> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session. Please log in again." };
  }

  // Allowed for forms managers/viewers OR agents working on conversations OR chatbot builders
  const allowed = await hasAnyPermission(session.userId, [
    PERMISSIONS.FORMS_READ,
    PERMISSIONS.FORMS_MANAGE,
    PERMISSIONS.CONVERSATIONS_READ,
    PERMISSIONS.CONVERSATIONS_READ_ALL,
    PERMISSIONS.CHATBOT_READ,
    PERMISSIONS.CHATBOT_MANAGE,
  ]);
  if (!allowed) {
    return { success: false, message: "Access denied. You do not have permission to view form templates." };
  }

  try {
    const data = await formTemplateService.listActive();
    return { success: true, data };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to load active form templates." };
  }
}

export async function getFormTemplateByIdAction(
  id: string,
  sessionToken?: string
): Promise<ActionResponse<FormTemplateDTO | null>> {
  // 1. If sessionToken is provided, authorize as customer with active room token
  if (sessionToken && sessionToken.trim().length > 0) {
    const room = await prisma.conversationRoom.findUnique({
      where: { sessionToken: sessionToken.trim() },
    });
    if (!room) {
      return { success: false, message: "Sesi percakapan tidak valid atau telah berakhir." };
    }
    try {
      const template = await formTemplateService.getById(id);
      if (!template || !template.isActive) {
        return { success: false, message: "Formulir tidak ditemukan atau sudah tidak aktif." };
      }
      return { success: true, data: template };
    } catch (error) {
      const err = error as Error;
      return { success: false, message: err.message || "Gagal memuat formulir." };
    }
  }

  // 2. Otherwise authorize as agent/admin with session
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session. Please log in again." };
  }

  const allowed = await hasAnyPermission(session.userId, [
    PERMISSIONS.FORMS_READ,
    PERMISSIONS.FORMS_MANAGE,
    PERMISSIONS.CONVERSATIONS_READ,
    PERMISSIONS.CONVERSATIONS_READ_ALL,
  ]);
  if (!allowed) {
    return { success: false, message: "Access denied." };
  }

  try {
    const template = await formTemplateService.getById(id);
    return { success: true, data: template };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to retrieve form template." };
  }
}

export async function createFormTemplateAction(
  rawInput: unknown
): Promise<ActionResponse<FormTemplateDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session. Please log in again." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.FORMS_MANAGE);
  if (!allowed) {
    return { success: false, message: "Access denied. You do not have permission to create forms." };
  }

  const parsed = createFormTemplateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message: "Validation failed. Please review the form fields.",
      errors: parsed.error.flatten().fieldErrors,
    };
  }

  try {
    const template = await formTemplateService.create(parsed.data);
    revalidatePath("/settings");
    return { success: true, data: template, message: "Form template created successfully." };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to create form template." };
  }
}

export async function updateFormTemplateAction(
  rawInput: unknown
): Promise<ActionResponse<FormTemplateDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session. Please log in again." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.FORMS_MANAGE);
  if (!allowed) {
    return { success: false, message: "Access denied. You do not have permission to edit forms." };
  }

  const parsed = updateFormTemplateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message: "Validation failed. Please review the form fields.",
      errors: parsed.error.flatten().fieldErrors,
    };
  }

  const { id, ...data } = parsed.data;

  try {
    const template = await formTemplateService.update(id, data);
    revalidatePath("/settings");
    return { success: true, data: template, message: "Form template updated successfully." };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to update form template." };
  }
}

export async function toggleFormTemplateActiveAction(
  id: string
): Promise<ActionResponse<FormTemplateDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session. Please log in again." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.FORMS_MANAGE);
  if (!allowed) {
    return { success: false, message: "Access denied. You do not have permission to manage forms." };
  }

  try {
    const updated = await formTemplateService.toggleActive(id);
    revalidatePath("/settings");
    return {
      success: true,
      data: updated,
      message: `Form template ${updated.isActive ? "activated" : "deactivated"} successfully.`,
    };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to toggle form template status." };
  }
}

export async function deleteFormTemplateAction(
  id: string
): Promise<ActionResponse<void>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session. Please log in again." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.FORMS_MANAGE);
  if (!allowed) {
    return { success: false, message: "Access denied. You do not have permission to delete forms." };
  }

  try {
    await formTemplateService.delete(id);
    revalidatePath("/settings");
    return { success: true, message: "Form template deleted successfully." };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to delete form template." };
  }
}

