"use client";

import { createContext, useContext } from "react";
import type { FlowNodeType } from "../../types";

export interface ChatbotFlowContextType {
  addConnectedChildNode: (
    sourceNodeId: string,
    sourceHandle: string | undefined,
    type: FlowNodeType,
    placement?: "bottom" | "right",
    indexOffset?: number
  ) => void;
  isHandleConnected: (sourceNodeId: string, sourceHandle?: string) => boolean;
  isEditing?: boolean;
}

export const ChatbotFlowContext = createContext<ChatbotFlowContextType | null>(null);

export function useChatbotFlow(): ChatbotFlowContextType {
  const ctx = useContext(ChatbotFlowContext);
  if (!ctx) {
    throw new Error("useChatbotFlow must be used within ChatbotFlowContext.Provider");
  }
  return ctx;
}

