// Live Chat & Conversations Domain Module
export interface ConversationDTO {
  id: string;
  roomUniqId: string;
  customerName: string;
  customerPhone?: string | null;
  status: "ACTIVE" | "PENDING" | "RESOLVED";
  specialization?: string | null;
  assignedAgentId?: number | null;
  createdAt: Date;
  updatedAt: Date;
}

