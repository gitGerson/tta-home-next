import { prisma } from "@/lib/prisma";
import { env } from "@/lib/env";
import type { ShortLinkDTO, ShortLinkListResult } from "../types";

function buildShortUrl(slug: string): string {
  const base = env.APP_URL.replace(/\/+$/, "");
  return `${base}/s/${slug}`;
}

function formatActor(
  user: { displayName: string | null; name: string; username: string } | null
): string | null {
  if (!user) return null;
  return user.displayName?.trim() || user.name || user.username;
}

function toDTO(row: {
  id: number;
  name: string;
  slug: string;
  redirectLink: string;
  clicks: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  creator: { displayName: string | null; name: string; username: string } | null;
  deleter: { displayName: string | null; name: string; username: string } | null;
}): ShortLinkDTO {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    redirectLink: row.redirectLink,
    shortUrl: buildShortUrl(row.slug),
    clicks: row.clicks,
    isActive: row.isActive,
    createdByName: formatActor(row.creator),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt?.toISOString() ?? null,
    deletedByName: formatActor(row.deleter),
  };
}

const RELATION_SELECT = {
  creator: { select: { displayName: true, name: true, username: true } },
  deleter: { select: { displayName: true, name: true, username: true } },
} as const;

export const shortLinkService = {
  async list(params: {
    userId: number;
    canReadAll: boolean;
    search?: string;
    status: "all" | "active" | "inactive";
    trash: boolean;
  }): Promise<ShortLinkListResult> {
    const scopeWhere = params.canReadAll ? {} : { createdById: params.userId };
    const trimmed = params.search?.trim();

    const searchWhere = trimmed
      ? {
          OR: [
            { name: { contains: trimmed } },
            { slug: { contains: trimmed } },
            { redirectLink: { contains: trimmed } },
          ],
        }
      : {};

    const statusWhere =
      !params.trash && params.status !== "all"
        ? { isActive: params.status === "active" }
        : {};

    const deletedWhere = params.trash
      ? { deletedAt: { not: null } }
      : { deletedAt: null };

    const [rows, trashCount] = await Promise.all([
      prisma.shortLink.findMany({
        where: {
          ...scopeWhere,
          ...deletedWhere,
          ...statusWhere,
          ...searchWhere,
        },
        include: RELATION_SELECT,
        orderBy: params.trash
          ? [{ deletedAt: "desc" }]
          : [{ updatedAt: "desc" }, { id: "desc" }],
      }),
      prisma.shortLink.count({
        where: { ...scopeWhere, deletedAt: { not: null } },
      }),
    ]);

    return {
      items: rows.map(toDTO),
      total: rows.length,
      trashCount,
    };
  },

  async getVisibleById(
    id: number,
    userId: number,
    canReadAll: boolean
  ): Promise<ShortLinkDTO | null> {
    const row = await prisma.shortLink.findFirst({
      where: {
        id,
        deletedAt: null,
        ...(canReadAll ? {} : { createdById: userId }),
      },
      include: RELATION_SELECT,
    });
    return row ? toDTO(row) : null;
  },

  async isSlugAvailable(slug: string, excludeId?: number): Promise<boolean> {
    const existing = await prisma.shortLink.findFirst({
      where: {
        slug,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
    return !existing;
  },

  async create(
    data: { name: string; slug: string; redirectLink: string; isActive: boolean },
    userId: number
  ): Promise<ShortLinkDTO> {
    const available = await this.isSlugAvailable(data.slug);
    if (!available) {
      throw new Error("Slug is already in use.");
    }

    const created = await prisma.shortLink.create({
      data: {
        name: data.name,
        slug: data.slug,
        redirectLink: data.redirectLink,
        isActive: data.isActive,
        createdById: userId,
        updatedById: userId,
      },
      include: RELATION_SELECT,
    });
    return toDTO(created);
  },

  async update(
    id: number,
    data: { name: string; slug: string; redirectLink: string; isActive: boolean },
    userId: number,
    canReadAll: boolean
  ): Promise<ShortLinkDTO> {
    const existing = await prisma.shortLink.findFirst({
      where: {
        id,
        deletedAt: null,
        ...(canReadAll ? {} : { createdById: userId }),
      },
      select: { id: true },
    });
    if (!existing) {
      throw new Error("Short link not found.");
    }

    const available = await this.isSlugAvailable(data.slug, id);
    if (!available) {
      throw new Error("Slug is already in use.");
    }

    const updated = await prisma.shortLink.update({
      where: { id },
      data: {
        name: data.name,
        slug: data.slug,
        redirectLink: data.redirectLink,
        isActive: data.isActive,
        updatedById: userId,
      },
      include: RELATION_SELECT,
    });
    return toDTO(updated);
  },

  async setActive(
    id: number,
    isActive: boolean,
    userId: number,
    canReadAll: boolean
  ): Promise<ShortLinkDTO> {
    const existing = await prisma.shortLink.findFirst({
      where: {
        id,
        deletedAt: null,
        ...(canReadAll ? {} : { createdById: userId }),
      },
      select: { id: true },
    });
    if (!existing) {
      throw new Error("Short link not found.");
    }

    const updated = await prisma.shortLink.update({
      where: { id },
      data: { isActive, updatedById: userId },
      include: RELATION_SELECT,
    });
    return toDTO(updated);
  },

  async softDelete(
    id: number,
    userId: number,
    canReadAll: boolean
  ): Promise<void> {
    const existing = await prisma.shortLink.findFirst({
      where: {
        id,
        deletedAt: null,
        ...(canReadAll ? {} : { createdById: userId }),
      },
      select: { id: true },
    });
    if (!existing) {
      throw new Error("Short link not found.");
    }

    await prisma.shortLink.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        deletedById: userId,
        isActive: false,
      },
    });
  },

  async restore(
    id: number,
    userId: number,
    canReadAll: boolean
  ): Promise<ShortLinkDTO> {
    const existing = await prisma.shortLink.findFirst({
      where: {
        id,
        deletedAt: { not: null },
        ...(canReadAll ? {} : { createdById: userId }),
      },
      select: { id: true },
    });
    if (!existing) {
      throw new Error("Short link not found in trash.");
    }

    const restored = await prisma.shortLink.update({
      where: { id },
      data: {
        deletedAt: null,
        deletedById: null,
        updatedById: userId,
      },
      include: RELATION_SELECT,
    });
    return toDTO(restored);
  },

  async forceDelete(
    id: number,
    userId: number,
    canReadAll: boolean
  ): Promise<void> {
    const existing = await prisma.shortLink.findFirst({
      where: {
        id,
        deletedAt: { not: null },
        ...(canReadAll ? {} : { createdById: userId }),
      },
      select: { id: true },
    });
    if (!existing) {
      throw new Error("Short link not found in trash.");
    }

    await prisma.shortLink.delete({ where: { id } });
  },

  /**
   * Public redirect lookup. Returns null for unknown, inactive, or deleted slugs
   * so all non-redirectable cases respond identically with 404.
   */
  async resolveForRedirect(
    slug: string
  ): Promise<{ id: number; redirectLink: string } | null> {
    const row = await prisma.shortLink.findFirst({
      where: {
        slug: slug.toLowerCase(),
        isActive: true,
        deletedAt: null,
      },
      select: { id: true, redirectLink: true },
    });
    return row ?? null;
  },

  /**
   * Increment click count WITHOUT touching updated_at so it still reflects
   * the last time the link was actually edited.
   */
  async recordClick(id: number): Promise<void> {
    await prisma.$executeRaw`
      UPDATE short_links
      SET clicks = clicks + 1, updated_at = updated_at
      WHERE id = ${id}
    `;
  },
};
