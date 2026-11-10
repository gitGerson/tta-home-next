import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import type { HomeDepartment } from "@/integrations/home/types";

/** A PENDING claim older than this is treated as abandoned (process crashed mid-call). */
const STALE_PENDING_MS = 10 * 60 * 1000;

const workOrderInclude = {
  ticket: { select: { ticketNumber: true } },
  escalatedBy: { select: { name: true } },
} as const;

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

  /**
   * Claim the right to escalate a ticket (status PENDING) before calling HOME.
   * - No row yet  -> create PENDING (unique ticketId makes concurrent creates fail).
   * - FAILED row  -> flip to PENDING (manual resend / queued retry).
   * - PENDING row older than the stale window (crashed request) -> reclaim.
   * Anything else (PENDING in flight, SUBMITTED, resolved...) -> null.
   */
  async claimForEscalation(data: {
    ticketId: string;
    department: HomeDepartment;
    picId: string;
    picName: string;
    picEmail?: string | null;
    notes?: string | null;
    escalatedById: number;
  }) {
    const assignment = {
      department: data.department,
      picId: data.picId,
      picName: data.picName,
      picEmail: data.picEmail ?? null,
      notes: data.notes ?? null,
      escalatedById: data.escalatedById,
    };

    try {
      return await prisma.workOrder.create({
        data: { ticketId: data.ticketId, status: "PENDING", ...assignment },
        include: workOrderInclude,
      });
    } catch (err) {
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")) {
        throw err;
      }
    }

    const staleBefore = new Date(Date.now() - STALE_PENDING_MS);
    const reclaimed = await prisma.workOrder.updateMany({
      where: {
        ticketId: data.ticketId,
        OR: [{ status: "FAILED" }, { status: "PENDING", updatedAt: { lt: staleBefore } }],
      },
      data: {
        status: "PENDING",
        ...assignment,
        lastError: null,
        retryCount: { increment: 1 },
      },
    });
    if (reclaimed.count === 0) return null;

    return prisma.workOrder.findUnique({
      where: { ticketId: data.ticketId },
      include: workOrderInclude,
    });
  }

  /**
   * Release a PENDING claim as FAILED after HOME rejected or was unreachable.
   */
  async markClaimFailed(ticketId: string, error: string, payload?: Prisma.InputJsonValue) {
    return prisma.workOrder.update({
      where: { ticketId },
      data: {
        status: "FAILED",
        lastError: error,
        payload: payload ?? undefined,
      },
      include: workOrderInclude,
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
