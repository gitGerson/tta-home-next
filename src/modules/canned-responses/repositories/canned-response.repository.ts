import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import type { CannedResponseFilterInput } from "../types";

export const cannedResponseRepository = {
  async findMany(filter: CannedResponseFilterInput = {}) {
    const { search, category, isActive, page = 1, limit = 20 } = filter;
    const skip = (page - 1) * limit;

    const where: Prisma.CannedResponseWhereInput = {};

    if (search && search.trim() !== "") {
      const q = search.trim();
      where.OR = [
        { shortcut: { contains: q } },
        { title: { contains: q } },
        { content: { contains: q } },
      ];
    }

    if (category && category !== "ALL") {
      where.category = category;
    }

    if (typeof isActive === "boolean") {
      where.isActive = isActive;
    }

    const [data, total] = await Promise.all([
      prisma.cannedResponse.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ category: "asc" }, { shortcut: "asc" }],
      }),
      prisma.cannedResponse.count({ where }),
    ]);

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  },

  async findActiveAll() {
    return prisma.cannedResponse.findMany({
      where: { isActive: true },
      orderBy: [{ category: "asc" }, { shortcut: "asc" }],
    });
  },

  async findById(id: string) {
    return prisma.cannedResponse.findUnique({
      where: { id },
    });
  },

  async findByShortcut(shortcut: string) {
    return prisma.cannedResponse.findUnique({
      where: { shortcut },
    });
  },

  async create(data: {
    shortcut: string;
    title: string;
    content: string;
    category?: string;
    isActive?: boolean;
  }) {
    return prisma.cannedResponse.create({
      data: {
        shortcut: data.shortcut,
        title: data.title,
        content: data.content,
        category: data.category ?? "GENERAL",
        isActive: data.isActive ?? true,
      },
    });
  },

  async update(
    id: string,
    data: {
      shortcut?: string;
      title?: string;
      content?: string;
      category?: string;
      isActive?: boolean;
    }
  ) {
    return prisma.cannedResponse.update({
      where: { id },
      data,
    });
  },

  async delete(id: string) {
    return prisma.cannedResponse.delete({
      where: { id },
    });
  },
};

