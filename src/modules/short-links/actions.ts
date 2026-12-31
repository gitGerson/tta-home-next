"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { hasAnyPermission, hasPermission } from "@/lib/access";
import { PERMISSIONS } from "@/modules/rbac/constants";
import { shortLinkService } from "./services/short-link.service";
import {
  checkSlugSchema,
  createShortLinkSchema,
  listShortLinksSchema,
  shortLinkIdSchema,
  toggleShortLinkSchema,
  updateShortLinkSchema,
} from "./schemas/short-link.schema";
import type { ShortLinkDTO, ShortLinkListResult } from "./types";

type ActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string };

async function getAuthContext() {
  const session = await getSession();
  if (!session) throw new Error("Unauthorized");
  const canReadAll = await hasPermission(
    session.userId,
    PERMISSIONS.SHORT_LINKS_READ_ALL
  );
  return { userId: session.userId, canReadAll };
}

export async function listShortLinksAction(input?: {
  search?: string;
  status?: "all" | "active" | "inactive";
  trash?: boolean;
}): Promise<ActionResult<ShortLinkListResult>> {
  try {
    const ctx = await getAuthContext();
    const allowed = await hasAnyPermission(ctx.userId, [
      PERMISSIONS.SHORT_LINKS_READ,
      PERMISSIONS.SHORT_LINKS_READ_ALL,
      PERMISSIONS.SHORT_LINKS_MANAGE,
      PERMISSIONS.SHORT_LINKS_DELETE,
    ]);
    if (!allowed) return { success: false, error: "Forbidden" };

    const parsed = listShortLinksSchema.parse(input ?? {});
    const data = await shortLinkService.list({
      userId: ctx.userId,
      canReadAll: ctx.canReadAll,
      ...parsed,
    });
    return { success: true, data };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to load short links.",
    };
  }
}

export async function checkSlugAvailabilityAction(
  slug: string,
  excludeId?: number
): Promise<ActionResult<{ available: boolean; message: string }>> {
  try {
    await getAuthContext();
    const parsed = checkSlugSchema.safeParse({ slug, excludeId });
    if (!parsed.success) {
      return {
        success: true,
        data: {
          available: false,
          message: parsed.error.issues[0]?.message ?? "Invalid slug.",
        },
      };
    }

    const available = await shortLinkService.isSlugAvailable(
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

export async function createShortLinkAction(input: {
  name: string;
  slug: string;
  redirectLink: string;
  isActive: boolean;
}): Promise<ActionResult<ShortLinkDTO>> {
  try {
    const ctx = await getAuthContext();
    const canManage = await hasPermission(
      ctx.userId,
      PERMISSIONS.SHORT_LINKS_MANAGE
    );
    if (!canManage) return { success: false, error: "Forbidden" };

    const parsed = createShortLinkSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Invalid short link data.",
      };
    }

    const created = await shortLinkService.create(parsed.data, ctx.userId);
    revalidatePath("/short-links");
    return { success: true, data: created };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to create short link.",
    };
  }
}

export async function updateShortLinkAction(input: {
  id: number;
  name: string;
  slug: string;
  redirectLink: string;
  isActive: boolean;
}): Promise<ActionResult<ShortLinkDTO>> {
  try {
    const ctx = await getAuthContext();
    const canManage = await hasPermission(
      ctx.userId,
      PERMISSIONS.SHORT_LINKS_MANAGE
    );
    if (!canManage) return { success: false, error: "Forbidden" };

    const parsed = updateShortLinkSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Invalid short link data.",
      };
    }

    const updated = await shortLinkService.update(
      parsed.data.id,
      {
        name: parsed.data.name,
        slug: parsed.data.slug,
        redirectLink: parsed.data.redirectLink,
        isActive: parsed.data.isActive,
      },
      ctx.userId,
      ctx.canReadAll
    );
    revalidatePath("/short-links");
    return { success: true, data: updated };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to update short link.",
    };
  }
}

export async function toggleShortLinkActiveAction(
  id: number,
  isActive: boolean
): Promise<ActionResult<ShortLinkDTO>> {
  try {
    const ctx = await getAuthContext();
    const canManage = await hasPermission(
      ctx.userId,
      PERMISSIONS.SHORT_LINKS_MANAGE
    );
    if (!canManage) return { success: false, error: "Forbidden" };

    const parsed = toggleShortLinkSchema.parse({ id, isActive });
    const updated = await shortLinkService.setActive(
      parsed.id,
      parsed.isActive,
      ctx.userId,
      ctx.canReadAll
    );
    revalidatePath("/short-links");
    return { success: true, data: updated };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to toggle status.",
    };
  }
}

export async function deleteShortLinkAction(
  id: number
): Promise<ActionResult<{ id: number }>> {
  try {
    const ctx = await getAuthContext();
    const canDelete = await hasPermission(
      ctx.userId,
      PERMISSIONS.SHORT_LINKS_DELETE
    );
    if (!canDelete) return { success: false, error: "Forbidden" };

    const parsed = shortLinkIdSchema.parse({ id });
    await shortLinkService.softDelete(parsed.id, ctx.userId, ctx.canReadAll);
    revalidatePath("/short-links");
    return { success: true, data: { id: parsed.id } };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to delete short link.",
    };
  }
}

export async function restoreShortLinkAction(
  id: number
): Promise<ActionResult<ShortLinkDTO>> {
  try {
    const ctx = await getAuthContext();
    const canDelete = await hasPermission(
      ctx.userId,
      PERMISSIONS.SHORT_LINKS_DELETE
    );
    if (!canDelete) return { success: false, error: "Forbidden" };

    const parsed = shortLinkIdSchema.parse({ id });
    const restored = await shortLinkService.restore(
      parsed.id,
      ctx.userId,
      ctx.canReadAll
    );
    revalidatePath("/short-links");
    return { success: true, data: restored };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to restore short link.",
    };
  }
}

export async function forceDeleteShortLinkAction(
  id: number
): Promise<ActionResult<{ id: number }>> {
  try {
    const ctx = await getAuthContext();
    const canDelete = await hasPermission(
      ctx.userId,
      PERMISSIONS.SHORT_LINKS_DELETE
    );
    if (!canDelete) return { success: false, error: "Forbidden" };

    const parsed = shortLinkIdSchema.parse({ id });
    await shortLinkService.forceDelete(parsed.id, ctx.userId, ctx.canReadAll);
    revalidatePath("/short-links");
    return { success: true, data: { id: parsed.id } };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to permanently delete short link.",
    };
  }
}
