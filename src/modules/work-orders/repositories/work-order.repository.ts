import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import type { HomeDepartment } from "@/integrations/home/types";

export class WorkOrderRepository {
  async createWorkOrderRecord(data: {
    ticketId: string;
    department: HomeDepartment;
    picId: string;
    picName: string;
    picEmail?: string | null;
    homeWoId?: string | null;
    status: string;
    notes?: string | null;
    escalatedById: number;
    payload?: Prisma.InputJsonValue;
    homeResponse?: Prisma.InputJsonValue;
    lastError?: string | null;
  }) {
    return prisma.workOrder.upsert({
      where: { ticketId: data.ticketId },
      create: {
        ticketId: data.ticketId,
        department: data.department,
        picId: data.picId,
        picName: data.picName,
        picEmail: data.picEmail ?? null,
        homeWoId: data.homeWoId ?? null,
        status: data.status,
        notes: data.notes ?? null,
        escalatedById: data.escalatedById,
        payload: data.payload ?? Prisma.JsonNull,
        homeResponse: data.homeResponse ?? Prisma.JsonNull,
        lastError: data.lastError ?? null,
      },
      update: {
        department: data.department,
        picId: data.picId,
        picName: data.picName,
        picEmail: data.picEmail ?? null,
        homeWoId: data.homeWoId ?? null,
        status: data.status,
        notes: data.notes ?? null,
        escalatedById: data.escalatedById,
        payload: data.payload ?? Prisma.JsonNull,
        homeResponse: data.homeResponse ?? Prisma.JsonNull,
        lastError: data.lastError ?? null,
        escalatedAt: new Date(),
      },
      include: {
        ticket: {
          select: {
            ticketNumber: true,
          },
        },
        escalatedBy: {
          select: {
            name: true,
          },
        },
      },
    });
  }

  async findByTicketId(ticketId: string) {
    return prisma.workOrder.findUnique({
      where: { ticketId },
      include: {
        ticket: {
          select: {
            ticketNumber: true,
          },
        },
        escalatedBy: {
          select: {
            name: true,
          },
        },
      },
    });
  }

  async findByHomeWoId(homeWoId: string) {
    return prisma.workOrder.findFirst({
      where: { homeWoId },
      include: {
        ticket: {
          select: {
            id: true,
            ticketNumber: true,
            status: true,
          },
        },
        escalatedBy: {
          select: {
            name: true,
          },
        },
      },
    });
  }

  async updateInvestigationStatus(
    id: string,
    data: {
      status: string;
      resolutionNotes?: string | null;
      syncedAt?: Date;
    }
  ) {
    return prisma.workOrder.update({
      where: { id },
      data: {
        status: data.status,
        resolutionNotes: data.resolutionNotes ?? undefined,
        syncedAt: data.syncedAt ?? new Date(),
      },
    });
  }

  async recordFailure(id: string, error: string) {
    return prisma.workOrder.update({
      where: { id },
      data: {
        status: "FAILED",
        lastError: error,
        retryCount: { increment: 1 },
      },
    });
  }
}

export const workOrderRepository = new WorkOrderRepository();
