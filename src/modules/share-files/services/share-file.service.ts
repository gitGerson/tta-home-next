import { prisma } from "@/lib/prisma";
import { env } from "@/lib/env";
import type { ShareFileDTO, ShareFileListResult } from "../types";
import {
  deleteShareFileQuietly,
  type StoredShareFile,
} from "./share-file-storage";

function buildShareUrl(slug: string): string {
  const base = env.APP_URL.replace(/\/+$/, "");
  return `${base}/f/${slug}`;
}

function formatActor(
  user: { displayName: string | null; name: string; username: string } | null
): string | null {
  if (!user) return null;
  return user.displayName?.trim() || user.name || user.username;
}

const RELATION_SELECT = {
  creator: { select: { displayName: true, name: true, username: true } },
  deleter: { select: { displayName: true, name: true, username: true } },
} as const;

function toDTO(row: {
  id: number;
  name: string;
  slug: string;
  fileName: string;
  mimeType: string;
  size: number;
  downloads: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  creator: { displayName: string | null; name: string; username: string } | null;
  deleter: { displayName: string | null; name: string; username: string } | null;
}): ShareFileDTO {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    fileName: row.fileName,
    mimeType: row.mimeType,
    size: row.size,
    shareUrl: buildShareUrl(row.slug),
    downloads: row.downloads,
    isActive: row.isActive,
    createdByName: formatActor(row.creator),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deletedAt: row.deletedAt?.toISOString() ?? null,
    deletedByName: formatActor(row.deleter),
  };
}

export const shareFileService = {
  async list(params: {
    userId: number;
    canReadAll: boolean;
    search?: string;
    status: "all" | "active" | "inactive";
    trash: boolean;
  }): Promise<ShareFileListResult> {
    const scopeWhere = params.canReadAll ? {} : { createdById: params.userId };
    const trimmed = params.search?.trim();

    const searchWhere = trimmed
      ? {
          OR: [
            { name: { contains: trimmed } },
            { slug: { contains: trimmed } },
            { fileName: { contains: trimmed } },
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
      prisma.shareFile.findMany({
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
      prisma.shareFile.count({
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
  ): Promise<ShareFileDTO | null> {
    const row = await prisma.shareFile.findFirst({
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
    const existing = await prisma.shareFile.findFirst({
      where: {
        slug,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
    return !existing;
  },

  async create(
    data: { name: string; slug: string; isActive: boolean },
    file: StoredShareFile,
    userId: number
  ): Promise<ShareFileDTO> {
    const available = await this.isSlugAvailable(data.slug);
    if (!available) {
      await deleteShareFileQuietly(file.storageKey);
      throw new Error("Slug is already in use.");
    }

    const created = await prisma.shareFile.create({
      data: {
        name: data.name,
        slug: data.slug,
        fileName: file.fileName,
        mimeType: file.mimeType,
        size: file.size,
        storageKey: file.storageKey,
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
    data: { name: string; slug: string; isActive: boolean },
    newFile: StoredShareFile | null,
    userId: number,
    canReadAll: boolean
  ): Promise<ShareFileDTO> {
    const existing = await prisma.shareFile.findFirst({
      where: {
        id,
        deletedAt: null,
        ...(canReadAll ? {} : { createdById: userId }),
      },
      select: { id: true, storageKey: true },
    });
    if (!existing) {
      if (newFile) await deleteShareFileQuietly(newFile.storageKey);
      throw new Error("Shared file not found.");
    }

    const available = await this.isSlugAvailable(data.slug, id);
    if (!available) {
      if (newFile) await deleteShareFileQuietly(newFile.storageKey);
      throw new Error("Slug is already in use.");
    }

    const updated = await prisma.shareFile.update({
      where: { id },
      data: {
        name: data.name,
        slug: data.slug,
        isActive: data.isActive,
        updatedById: userId,
        ...(newFile
          ? {
              fileName: newFile.fileName,
              mimeType: newFile.mimeType,
              size: newFile.size,
              storageKey: newFile.storageKey,
            }
          : {}),
      },
      include: RELATION_SELECT,
    });

    if (newFile) {
      await deleteShareFileQuietly(existing.storageKey);
    }

    return toDTO(updated);
  },

  async setActive(
    id: number,
    isActive: boolean,
    userId: number,
    canReadAll: boolean
  ): Promise<ShareFileDTO> {
    const existing = await prisma.shareFile.findFirst({
      where: {
        id,
        deletedAt: null,
        ...(canReadAll ? {} : { createdById: userId }),
      },
      select: { id: true },
    });
    if (!existing) {
      throw new Error("Shared file not found.");
    }

    const updated = await prisma.shareFile.update({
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
    const existing = await prisma.shareFile.findFirst({
      where: {
        id,
        deletedAt: null,
        ...(canReadAll ? {} : { createdById: userId }),
      },
      select: { id: true },
    });
    if (!existing) {
      throw new Error("Shared file not found.");
    }

    await prisma.shareFile.update({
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
  ): Promise<ShareFileDTO> {
    const existing = await prisma.shareFile.findFirst({
      where: {
        id,
        deletedAt: { not: null },
        ...(canReadAll ? {} : { createdById: userId }),
      },
      select: { id: true },
    });
    if (!existing) {
      throw new Error("Shared file not found in trash.");
    }

    const restored = await prisma.shareFile.update({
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
    const existing = await prisma.shareFile.findFirst({
      where: {
        id,
        deletedAt: { not: null },
        ...(canReadAll ? {} : { createdById: userId }),
      },
      select: { id: true, storageKey: true },
    });
    if (!existing) {
      throw new Error("Shared file not found in trash.");
    }

    await prisma.shareFile.delete({ where: { id } });
    await deleteShareFileQuietly(existing.storageKey);
  },

  async resolveForDownload(slug: string) {
    return prisma.shareFile.findFirst({
      where: {
        slug: slug.toLowerCase(),
        isActive: true,
        deletedAt: null,
      },
      select: {
        id: true,
        fileName: true,
        mimeType: true,
        storageKey: true,
      },
    });
  },

  async recordDownload(id: number): Promise<void> {
    await prisma.$executeRaw`
      UPDATE share_files
      SET downloads = downloads + 1, updated_at = updated_at
      WHERE id = ${id}
    `;
  },
};
