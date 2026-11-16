import type { FormFieldDefinition } from "@/modules/forms/types";

export type TicketStatusType =
  | "NEW"
  | "IN_PROGRESS"
  | "ESCALATED"
  | "RESOLVED"
  | "CLOSED";

export type TicketPriorityType = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

export interface TicketAttachmentDTO {
  id: string;
  ticketId: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  s3Key: string;
  downloadUrl?: string; // Signed S3 URL generated on demand
  createdAt: string;
}

export interface TicketActivityDTO {
  id: string;
  ticketId: string;
  actorType: "AGENT" | "CUSTOMER" | "SYSTEM";
  actorId?: string | null;
  actorName: string;
  action: string;
  fromStatus?: TicketStatusType | null;
  toStatus?: TicketStatusType | null;
  notes?: string | null;
  createdAt: string;
}

export interface TicketDTO {
  id: string;
  ticketNumber: string;
  customerId: string;
  customerName: string;
  customerPhone?: string | null;
  sessionId?: string | null;
  formTemplateId?: string | null;
  formTemplateTitle?: string | null;
  /** Current template field definitions, used to label `formData` answers. */
  formFields?: FormFieldDefinition[] | null;
  category: string;
  title: string;
  status: TicketStatusType;
  priority: TicketPriorityType;
  formData: Record<string, unknown>;
  assignedAgentId?: number | null;
  assignedAgentName?: string | null;
  resolvedAt?: string | null;
  closedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  attachments?: TicketAttachmentDTO[];
  activities?: TicketActivityDTO[];
}

export interface TicketFilterInput {
  search?: string;
  status?: TicketStatusType | "ALL";
  priority?: TicketPriorityType | "ALL";
  category?: string;
  assignedAgentId?: number;
  customerId?: string;
  page?: number;
  limit?: number;
}

export interface TicketMetricsDTO {
  total: number;
  newCount: number;
  inProgressCount: number;
  escalatedCount: number;
  resolvedCount: number;
  closedCount: number;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ActionResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  errors?: Record<string, string[]>;
}

