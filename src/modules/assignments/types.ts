import type { DailyScheduleItem } from "../office-hours/types";

export type AgentSpecialization = "PRODUK" | "KULINER" | "ALL";

export interface AgentDTO {
  id: number; // User.id
  userId: number;
  name: string;
  displayName?: string | null;
  email: string;
  username: string;
  phone: string | null;
  profilePicture: string | null;
  specialization: AgentSpecialization;
  workingHours: DailyScheduleItem[] | null;
  useCustomHours: boolean;
  activeSessionsCount: number;
  createdAt: string;
}

export interface SaveAgentInput {
  userId: number;
  specialization: AgentSpecialization;
  useCustomHours: boolean;
  workingHours?: DailyScheduleItem[] | null;
}

export interface CandidateUserDTO {
  id: number;
  name: string;
  displayName?: string | null;
  email: string;
  username: string;
  isAlreadyAgent: boolean;
  currentSpecialization: string | null;
}

