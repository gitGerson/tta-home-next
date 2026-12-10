import { prisma } from "@/lib/prisma";
import { agentRepository } from "../repositories/agent.repository";
import { officeHoursService } from "@/modules/office-hours/services/office-hours.service";
import type { AgentDTO, CandidateUserDTO, SaveAgentInput, AgentSpecialization } from "../types";
import type { DailyScheduleItem } from "@/modules/office-hours/types";

export interface RoundRobinCandidate {
  id: number;
  name: string;
  activeCount: number;
  lastAssignedAt: Date | null;
}

/**
 * Pure selection rule: fewest active chats, then least recently assigned
 * (never-assigned first), then lowest id for determinism.
 */
export function pickRoundRobinAgent<T extends RoundRobinCandidate>(candidates: T[]): T | null {
  if (candidates.length === 0) return null;
  return [...candidates].sort((a, b) => {
    if (a.activeCount !== b.activeCount) return a.activeCount - b.activeCount;
    const aTime = a.lastAssignedAt ? a.lastAssignedAt.getTime() : -Infinity;
    const bTime = b.lastAssignedAt ? b.lastAssignedAt.getTime() : -Infinity;
    if (aTime !== bTime) return aTime < bTime ? -1 : 1;
    return a.id - b.id;
  })[0];
}

export class AssignmentService {
  /**
   * Retrieves list of all configured agents.
   */
  async listAgents(options: { activeOnly?: boolean } = {}): Promise<AgentDTO[]> {
    const rows = await agentRepository.findAgents(options);
    return rows.map((r) => {
      const schedule = (r.workingHours as unknown as DailyScheduleItem[] | null) || null;
      return {
        id: r.id,
        userId: r.id,
        name: r.name,
        displayName: r.displayName,
        email: r.email,
        username: r.username,
        phone: r.phone,
        profilePicture: r.profilePicture,
        specialization: (r.specialization as AgentSpecialization) || "ALL",
        workingHours: schedule,
        useCustomHours: Array.isArray(schedule) && schedule.length > 0,
        activeSessionsCount: r._count.assignedSessions,
        createdAt: r.createdAt.toISOString(),
      };
    });
  }

  /**
   * Retrieves candidate users for the Add Agent modal.
   */
  async listCandidateUsers(): Promise<CandidateUserDTO[]> {
    const rows = await agentRepository.findCandidateUsers();
    return rows.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      username: u.username,
      isAlreadyAgent: Boolean(u.specialization),
      currentSpecialization: u.specialization,
    }));
  }

  /**
   * Saves or updates an agent's specialization and schedule.
   */
  async saveAgent(input: SaveAgentInput): Promise<AgentDTO> {
    const updated = await agentRepository.saveAgent(
      input.userId,
      input.specialization,
      input.useCustomHours ? input.workingHours : null
    );

    const schedule = (updated.workingHours as unknown as DailyScheduleItem[] | null) || null;
    return {
      id: updated.id,
      userId: updated.id,
      name: updated.name,
      displayName: updated.displayName,
      email: updated.email,
      username: updated.username,
      phone: updated.phone,
      profilePicture: updated.profilePicture,
      specialization: (updated.specialization as AgentSpecialization) || "ALL",
      workingHours: schedule,
      useCustomHours: Array.isArray(schedule) && schedule.length > 0,
      activeSessionsCount: updated._count.assignedSessions,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  /**
   * Removes agent status from a user.
   */
  async removeAgent(userId: number): Promise<void> {
    await agentRepository.removeAgent(userId);
  }

  /**
   * Atomic in-hours round-robin: pick an agent and assign the session in one
   * transaction while holding row locks on the candidate agents, so two
   * concurrent handovers can never both see the same "least busy" agent.
   *
   * Order: fewest ACTIVE sessions -> least recently assigned -> lowest id.
   * Returns null when no eligible on-shift agent exists (session stays QUEUED).
   * If the session was already claimed meanwhile, returns its current agent.
   */
  async assignNextAgentToSession(
    sessionId: string,
    specialization: "PRODUK" | "KULINER"
  ): Promise<{ id: number; name: string } | null> {
    return prisma.$transaction(
      async (tx) => {
        const candidates = await agentRepository.lockEligibleAgentsForAssignment(tx, specialization);

        const onShift: RoundRobinCandidate[] = [];
        for (const agent of candidates) {
          const schedule = (agent.workingHours as unknown as DailyScheduleItem[] | null) || null;
          if (await officeHoursService.isCurrentTimeWithinOfficeHours(schedule, agent.timezone || "Asia/Jakarta")) {
            onShift.push(agent);
          }
        }

        const selected = pickRoundRobinAgent(onShift);
        if (!selected) return null;

        // Conditional claim: only an unassigned BOT/QUEUED session can be taken
        const claimed = await tx.conversationSession.updateMany({
          where: { id: sessionId, assignedAgentId: null, status: { in: ["BOT", "QUEUED"] } },
          data: { assignedAgentId: selected.id, status: "ACTIVE" },
        });

        if (claimed.count === 0) {
          const current = await tx.conversationSession.findUnique({
            where: { id: sessionId },
            select: { assignedAgent: { select: { id: true, name: true, displayName: true } } },
          });
          return current?.assignedAgent
            ? { id: current.assignedAgent.id, name: current.assignedAgent.displayName?.trim() || current.assignedAgent.name }
            : null;
        }

        await tx.user.update({
          where: { id: selected.id },
          data: { lastAssignedAt: new Date() },
        });

        return { id: selected.id, name: selected.name };
      },
      { timeout: 15_000 }
    );
  }
}

export const assignmentService = new AssignmentService();

