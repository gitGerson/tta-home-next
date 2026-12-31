"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { hasAnyPermission, hasPermission } from "@/lib/access";
import { PERMISSIONS } from "@/modules/rbac/constants";
import { shareFileService } from "./services/share-file.service";
import {
  checkFileSlugSchema,
  listShareFilesSchema,
  shareFileIdSchema,
  toggleShareFileSchema,
} from "./schemas/share-file.schema";
import type { ShareFileDTO, ShareFileListResult } from "./types";

type ActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string };

async function getAuthContext() {
  const session = await getSession();
  if (!session) throw new Error("Unauthorized");
  const canReadAll = await hasPermission(
    session.userId,
    PERMISSIONS.SHARE_FILES_READ_ALL
  );
  return { userId: session.userId, canReadAll };
}

export async function listShareFilesAction(input?: {
  search?: string;
  status?: "all" | "active" | "inactive";
  trash?: boolean;
}): Promise<ActionResult<ShareFileListResult>> {
  try {
    const ctx = await getAuthContext();
    const allowed = await hasAnyPermission(ctx.userId, [
      PERMISSIONS.SHARE_FILES_READ,
      PERMISSIONS.SHARE_FILES_READ_ALL,
      PERMISSIONS.SHARE_FILES_MANAGE,
      PERMISSIONS.SHARE_FILES_DELETE,
    ]);
    if (!allowed) return { success: false, error: "Forbidden" };

    const parsed = listShareFilesSchema.parse(input ?? {});
    const data = await shareFileService.list({
      userId: ctx.userId,
      canReadAll: ctx.canReadAll,
      ...parsed,
    });
    return { success: true, data };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to load shared files.",
    };
  }
}

export async function checkShareFileSlugAction(
  slug: string,
  excludeId?: number
): Promise<ActionResult<{ available: boolean; message: string }>> {
  try {
    await getAuthContext();
    const parsed = checkFileSlugSchema.safeParse({ slug, excludeId });
    if (!parsed.success) {
      return {
        success: true,
        data: {
          available: false,
          message: parsed.error.issues[0]?.message ?? "Invalid slug.",
        },
      };
    }

    const available = await shareFileService.isSlugAvailable(
      parsed.data.slug,
      parsed.data.excludeId
    );
    return {
      success: true,
      data: {
        available,
        message: available ? "Slug is available." : "Slug is already in use.",
      },
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to check slug.",
    };
  }
}

export async function toggleShareFileActiveAction(
  id: number,
  isActive: boolean
): Promise<ActionResult<ShareFileDTO>> {
  try {
    const ctx = await getAuthContext();
    const canManage = await hasPermission(
      ctx.userId,
      PERMISSIONS.SHARE_FILES_MANAGE
    );
    if (!canManage) return { success: false, error: "Forbidden" };

    const parsed = toggleShareFileSchema.parse({ id, isActive });
    const updated = await shareFileService.setActive(
      parsed.id,
      parsed.isActive,
      ctx.userId,
      ctx.canReadAll
    );
    revalidatePath("/share-files");
    return { success: true, data: updated };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to toggle status.",
    };
  }
}

export async function deleteShareFileAction(
  id: number
): Promise<ActionResult<{ id: number }>> {
  try {
    const ctx = await getAuthContext();
    const canDelete = await hasPermission(
      ctx.userId,
      PERMISSIONS.SHARE_FILES_DELETE
    );
    if (!canDelete) return { success: false, error: "Forbidden" };

    const parsed = shareFileIdSchema.parse({ id });
    await shareFileService.softDelete(parsed.id, ctx.userId, ctx.canReadAll);
    revalidatePath("/share-files");
    return { success: true, data: { id: parsed.id } };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to delete shared file.",
    };
  }
}

export async function restoreShareFileAction(
  id: number
): Promise<ActionResult<ShareFileDTO>> {
  try {
    const ctx = await getAuthContext();
    const canDelete = await hasPermission(
      ctx.userId,
      PERMISSIONS.SHARE_FILES_DELETE
    );
    if (!canDelete) return { success: false, error: "Forbidden" };

    const parsed = shareFileIdSchema.parse({ id });
    const restored = await shareFileService.restore(
      parsed.id,
      ctx.userId,
      ctx.canReadAll
    );
    revalidatePath("/share-files");
    return { success: true, data: restored };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to restore shared file.",
    };
  }
}

export async function forceDeleteShareFileAction(
  id: number
): Promise<ActionResult<{ id: number }>> {
  try {
    const ctx = await getAuthContext();
    const canDelete = await hasPermission(
      ctx.userId,
      PERMISSIONS.SHARE_FILES_DELETE
    );
    if (!canDelete) return { success: false, error: "Forbidden" };

    const parsed = shareFileIdSchema.parse({ id });
    await shareFileService.forceDelete(parsed.id, ctx.userId, ctx.canReadAll);
    revalidatePath("/share-files");
    return { success: true, data: { id: parsed.id } };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to permanently delete shared file.",
    };
  }
}
