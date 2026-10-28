import type { Node, Edge, Viewport } from "@xyflow/react";
import type { WhitelistedChannelItem } from "@/modules/webhook/types";

export interface ChannelWithBindingItem extends WhitelistedChannelItem {
  boundToFlow?: {
    flowId: string;
    flowName: string;
  } | null;
}

export type FlowNodeType =
  | "start"
  | "text"
  | "button"
  | "list"
  | "form"
  | "branch"
  | "reuse";

export type FlowNodeAction = "NONE" | "RESOLVE" | "ASSIGN";
export type FlowSpecialization = "PRODUK" | "KULINER";

export interface FlowButtonOption {
  id: string;
  label: string;
}

export interface FlowListOption {
  id: string;
  label: string;
  description?: string;
}

export interface FlowNodeData extends Record<string, unknown> {
  title: string;
  description?: string;
  text?: string;
  mediaUrl?: string | null;
  buttons?: FlowButtonOption[];
  listItems?: FlowListOption[];
  formTemplateId?: string | null;
  formTemplateTitle?: string | null;
  action?: FlowNodeAction;
  specialization?: FlowSpecialization;
  reuseTargetNodeId?: string | null;
  reuseTargetTitle?: string | null;
}

export type CustomFlowNode = Node<FlowNodeData, FlowNodeType>;

export interface FlowGraphData {
  nodes: CustomFlowNode[];
  edges: Edge[];
  viewport?: Viewport;
}

export type FlowStatusType = "DRAFT" | "PUBLISHED" | "ARCHIVED";

export interface ChatbotFlowDTO {
  id: string;
  name: string;
  description: string | null;
  status: FlowStatusType;
  version: number;
  isActive: boolean;
  channelIds: string[];
  graphData: FlowGraphData;
  publishedAt: string | null;
  createdById: number | null;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ValidationError {
  nodeId?: string;
  type: "error" | "warning";
  message: string;
}

export interface ChatbotFlowSnapshotDTO {
  id: string;
  flowId: string;
  version: number;
  name: string;
  channelIds: string[];
  graphData: FlowGraphData;
  notes?: string | null;
  releasedById?: number | null;
  releasedByName?: string | null;
  createdAt: string;
}

export interface GraphValidationResult {
  isValid: boolean;
  errors: ValidationError[];
  warnings: ValidationError[];
}

