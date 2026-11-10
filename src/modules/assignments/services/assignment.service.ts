import { agentRepository } from "../repositories/agent.repository";
import { officeHoursService } from "@/modules/office-hours/services/office-hours.service";
import type { AgentDTO, CandidateUserDTO, SaveAgentInput, AgentSpecialization } from "../types";
import type { DailyScheduleItem } from "@/modules/office-hours/types";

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
   * Core In-Hours Atomic Round-Robin Agent Selector.
   * Finds the next eligible agent for the specified specialization who is currently on-shift.
   */
  async findNextRoundRobinAgent(
    specialization: "PRODUK" | "KULINER"
  ): Promise<{ id: number; name: string } | null> {
    const candidates = await agentRepository.findEligibleAgentsForSpecialization(specialization);

    if (candidates.length === 0) {
      return null;
    }

    // Filter agents currently within their working hours
    const onShiftAgents: typeof candidates = [];

    for (const agent of candidates) {
      const schedule = (agent.workingHours as unknown as DailyScheduleItem[] | null) || null;
      const isOnShift = await officeHoursService.isCurrentTimeWithinOfficeHours(
        schedule,
        agent.timezone || "Asia/Jakarta"
      );

      if (isOnShift) {
        onShiftAgents.push(agent);
      }
    }

    if (onShiftAgents.length === 0) {
      return null;
    }

    // Select agent with lowest active session count (load-balanced round-robin)
    // The query already sorted by activeSessionsCount ASC, id ASC
    const selected = onShiftAgents[0];
    return {
      id: selected.id,
      name: selected.name,
    };
  }
}

export const assignmentService = new AssignmentService();

