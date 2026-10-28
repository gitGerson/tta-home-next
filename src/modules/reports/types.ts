export type ReportTimeRange = "today" | "7d" | "30d" | "this_month" | "all";

export interface DashboardKpiDTO {
  totalTickets: number;
  newTickets: number;
  inProgressTickets: number;
  escalatedTickets: number;
  resolvedTickets: number;
  closedTickets: number;
  resolutionRate: number; // e.g. 75.5 (%)
  avgFirstResponseMinutes: number | null; // FRT in minutes
  avgResolutionHours: number | null; // ART in hours
  totalConversations: number;
  activeConversations: number;
}

export interface CategoryDistributionDTO {
  produk: number;
  kuliner: number;
  other: number;
}

export interface DailyTrendItem {
  date: string; // YYYY-MM-DD
  created: number;
  resolved: number;
}

export interface AgentWorkloadDTO {
  agentId: number;
  name: string;
  username: string;
  specialization: string;
  assignedTickets: number;
  resolvedTickets: number;
  activeChats: number;
}

export interface DashboardMetricsResult {
  kpi: DashboardKpiDTO;
  categoryDistribution: CategoryDistributionDTO;
  dailyTrend: DailyTrendItem[];
  agentWorkloads: AgentWorkloadDTO[];
  timeRange: ReportTimeRange;
  dateFrom: string;
  dateTo: string;
}

export interface ExportTicketItem {
  ticketNumber: string;
  createdAt: string;
  customerName: string;
  customerPhone: string;
  category: string;
  title: string;
  priority: string;
  status: string;
  assignedAgent: string;
  homeWoId: string;
  homeDepartment: string;
  homePic: string;
  resolvedAt: string;
  resolutionNotes: string;
}

