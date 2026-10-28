import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import type { FormTemplateFilterInput, PaginatedResult } from "../types";

export const formTemplateRepository = {
  async findMany(
    filter: FormTemplateFilterInput = {}
  ): Promise<PaginatedResult<Prisma.FormTemplateGetPayload<{ include: { _count: { select: { tickets: true } } } }>>> {
    const page = Math.max(1, filter.page || 1);
    const limit = Math.min(50, Math.max(1, filter.limit || 15));
    const skip = (page - 1) * limit;

    const where: Prisma.FormTemplateWhereInput = {};

    if (filter.search && filter.search.trim().length > 0) {
      const q = filter.search.trim();
      where.OR = [
        { code: { contains: q } },
        { title: { contains: q } },
        { description: { contains: q } },
      ];
    }

    if (filter.category && filter.category !== "ALL") {
      where.category = filter.category;
    }

    if (filter.isActive !== undefined) {
      where.isActive = filter.isActive;
    }

    const [total, data] = await Promise.all([
      prisma.formTemplate.count({ where }),
      prisma.formTemplate.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          _count: {
            select: { tickets: true },
          },
        },
      }),
    ]);

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  },

  async findActiveAll() {
    return prisma.formTemplate.findMany({
      where: { isActive: true },
      orderBy: { title: "asc" },
      include: {
        _count: {
          select: { tickets: true },
        },
      },
    });
  },

  async findById(id: string) {
    return prisma.formTemplate.findUnique({
      where: { id },
      include: {
        _count: {
          select: { tickets: true },
        },
      },
    });
  },

  async findByCode(code: string) {
    return prisma.formTemplate.findUnique({
      where: { code },
      include: {
        _count: {
          select: { tickets: true },
        },
      },
    });
  },

  async create(data: {
    code: string;
    title: string;
    description?: string | null;
    category?: string;
    fields: Prisma.InputJsonValue;
    isActive?: boolean;
  }) {
    return prisma.formTemplate.create({
      data: {
        code: data.code,
        title: data.title,
        description: data.description,
        category: data.category || "GENERAL",
        fields: data.fields,
        isActive: data.isActive ?? true,
      },
      include: {
        _count: {
          select: { tickets: true },
        },
      },
    });
  },

  async update(
    id: string,
    data: {
      code?: string;
      title?: string;
      description?: string | null;
      category?: string;
      fields?: Prisma.InputJsonValue;
      isActive?: boolean;
    }
  ) {
    return prisma.formTemplate.update({
      where: { id },
      data,
      include: {
        _count: {
          select: { tickets: true },
        },
      },
    });
  },

  async delete(id: string) {
    return prisma.formTemplate.delete({
      where: { id },
    });
  },
};

