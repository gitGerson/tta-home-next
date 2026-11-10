import type { HomeDepartment, HomePicItem } from "@/integrations/home/types";

export type WorkOrderStatus =
  | "PENDING" // escalation claimed, HOME call in flight
  | "SUBMITTED"
  | "IN_PROGRESS"
  | "RESOLVED"
  | "REJECTED"
  | "FAILED";

export interface WorkOrderDTO {
  id: string;
  ticketId: string;
  ticketNumber: string;
  homeWoId: string | null;
  department: HomeDepartment;
  picId: string;
  picName: string;
  picEmail: string | null;
  status: WorkOrderStatus;
  notes: string | null;
  resolutionNotes: string | null;
  escalatedById: number;
  escalatedByName: string;
  retryCount: number;
  lastError: string | null;
  escalatedAt: string;
  syncedAt: string | null;
}

export interface EscalateTicketInput {
  ticketId: string;
  department: HomeDepartment;
  picId: string;
  picName: string;
  picEmail?: string;
  notes?: string;
}

export interface EscalateTicketResult {
  success: boolean;
  message?: string;
  workOrder?: WorkOrderDTO;
  homeWoId?: string;
}

