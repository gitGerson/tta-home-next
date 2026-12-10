import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import type { DailyScheduleItem } from "@/modules/office-hours/types";

export class AgentRepository {
  /**
   * Finds all users designated as active agents (specialization is not null).
   */
  async findAgents(options: { activeOnly?: boolean } = {}) {
    return prisma.user.findMany({
      where: {
        specialization: { not: null },
        ...(options.activeOnly ? { isActive: true } : {}),
      },
      include: {
        _count: {
          select: {
            assignedSessions: {
              where: { status: "ACTIVE" },
            },
          },
        },
      },
      orderBy: { name: "asc" },
    });
  }

  /**
   * Finds all users to serve as candidates in the Add Agent dropdown.
   */
  async findCandidateUsers() {
    return prisma.user.findMany({
      select: {
        id: true,
        name: true,
        displayName: true,
        email: true,
        username: true,
        specialization: true,
      },
      orderBy: { name: "asc" },
    });
  }

  /**
   * Finds a specific user by ID.
   */
  async findById(userId: number) {
    return prisma.user.findUnique({
      where: { id: userId },
      include: {
        _count: {
          select: {
            assignedSessions: {
              where: { status: "ACTIVE" },
            },
          },
        },
      },
    });
  }

  /**
   * Updates an agent's specialization and working hours schedule.
   */
  async saveAgent(
    userId: number,
    specialization: string,
    workingHours?: DailyScheduleItem[] | null
  ) {
    return prisma.user.update({
      where: { id: userId },
      data: {
        specialization,
        workingHours: workingHours ? (workingHours as unknown as Prisma.InputJsonValue) : Prisma.JsonNull,
      },
      include: {
        _count: {
          select: {
            assignedSessions: {
              where: { status: "ACTIVE" },
            },
          },
        },
      },
    });
  }

  /**
   * Removes agent status by clearing specialization and custom working hours.
   */
  async removeAgent(userId: number) {
    return prisma.user.update({
      where: { id: userId },
      data: {
        specialization: null,
        workingHours: Prisma.JsonNull,
      },
    });
  }

  /**
   * Lock the eligible (active, matching specialization) agent rows inside a
   * transaction, then load their schedule, tie-break timestamp and live load.
   * Rows are locked in id order so concurrent assignments never deadlock.
   */
  async lockEligibleAgentsForAssignment(
    tx: Prisma.TransactionClient,
    specialization: "PRODUK" | "KULINER"
  ) {
    const locked = await tx.$queryRaw<{ id: number }[]>`
      SELECT id FROM users
      WHERE is_active = TRUE AND specialization IN (${specialization}, 'ALL')
      ORDER BY id
      FOR UPDATE
    `;
    if (locked.length === 0) return [];

    const rows = await tx.user.findMany({
      where: { id: { in: locked.map((r) => Number(r.id)) } },
      select: {
        id: true,
        name: true,
        displayName: true,
        workingHours: true,
        timezone: true,
        lastAssignedAt: true,
        _count: { select: { assignedSessions: { where: { status: "ACTIVE" } } } },
      },
    });

    return rows.map((r) => ({
      id: r.id,
      name: r.displayName?.trim() || r.name,
      workingHours: r.workingHours,
      timezone: r.timezone,
      lastAssignedAt: r.lastAssignedAt,
      activeCount: r._count.assignedSessions,
    }));
  }
}

export const agentRepository = new AgentRepository();
