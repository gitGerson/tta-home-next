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
   * Finds qualified agents for a target specialization ("PRODUK" or "KULINER")
   * Matches agents with matching specialization OR "ALL".
   */
  async findEligibleAgentsForSpecialization(specialization: "PRODUK" | "KULINER") {
    return prisma.user.findMany({
      where: {
        specialization: {
          in: [specialization, "ALL"],
        },
        isActive: true, // disabled accounts never receive round-robin work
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
      orderBy: [
        { assignedSessions: { _count: "asc" } }, // Least busy first (load balanced)
        { id: "asc" },
      ],
    });
  }
}

export const agentRepository = new AgentRepository();
