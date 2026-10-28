export type HomeDepartment = "PRODUKSI" | "MARKETING" | "AUDIT";

export interface HomePicItem {
  id: string;
  name: string;
  email?: string;
  department: HomeDepartment;
  active: boolean;
  position?: string;
}

export interface CreateHomeWorkOrderInput {
  ticketId: string;
  ticketNumber: string;
  category: string;
  title: string;
  description?: string;
  department: HomeDepartment;
  picId: string;
  picName: string;
  customer: {
    id: string;
    name: string;
    phone?: string;
  };
  formResponses?: Record<string, unknown> | null;
  evidenceUrls?: Array<{ fileName: string; url: string; mimeType?: string }>;
  originatingAgent: {
    id: number;
    name: string;
    email: string;
  };
  notes?: string;
}

export interface CreateHomeWorkOrderResult {
  success: boolean;
  woId?: string;
  httpCode: number;
  message?: string;
  assignedPic?: {
    id: string;
    name: string;
  };
  rawResponse?: Record<string, unknown>;
}

export interface HomeWorkOrderStatusUpdate {
  event: "wo_status_updated";
  woId: string;
  status: "IN_PROGRESS" | "RESOLVED" | "REJECTED";
  resolutionNotes?: string;
  resolvedAt?: string;
  investigatorName?: string;
}
