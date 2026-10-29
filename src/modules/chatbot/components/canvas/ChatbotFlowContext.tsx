"use client";

import { createContext, useContext } from "react";
import type { FlowNodeType } from "../../types";

export interface BotResponseOption {
  id: string;
  title: string;
  type: string;
  snippet?: string;
}

export interface ChatbotFlowContextType {
  addConnectedChildNode: (
    sourceNodeId: string,
    sourceHandle: string | undefined,
    type: FlowNodeType,
    placement?: "bottom" | "right",
    indexOffset?: number,
    initialData?: Record<string, unknown>
  ) => void;
  isHandleConnected: (sourceNodeId: string, sourceHandle?: string) => boolean;
  deleteEdge?: (edgeId: string) => void;
  isEditing?: boolean;
  availableBotResponses?: BotResponseOption[];
}

export const ChatbotFlowContext = createContext<ChatbotFlowContextType | null>(null);

export function useChatbotFlow(): ChatbotFlowContextType {
  const ctx = useContext(ChatbotFlowContext);
  if (!ctx) {
    throw new Error("useChatbotFlow must be used within ChatbotFlowContext.Provider");
  }
  return ctx;
}

