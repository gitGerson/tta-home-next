import { prisma } from "@/lib/prisma";
import { publishRealtimeEvent } from "@/realtime/publisher";
import type { MessageDTO } from "@/modules/conversations/types";
import type { ChatbotFlow, Prisma } from "@prisma/client";
import type { FlowGraphData, CustomFlowNode } from "../types";
import type { Edge } from "@xyflow/react";

function mapMessageDTO(raw: {
  id: string;
  sessionId: string;
  senderType: string;
  senderId: string | null;
  content: string;
  mediaUrl: string | null;
  metadata: unknown;
  readAt: Date | null;
  createdAt: Date;
}): MessageDTO {
  return {
    id: raw.id,
    sessionId: raw.sessionId,
    senderType: raw.senderType as MessageDTO["senderType"],
    senderId: raw.senderId,
    content: raw.content,
    mediaUrl: raw.mediaUrl,
    metadata: (raw.metadata as Record<string, unknown>) || null,
    readAt: raw.readAt ? raw.readAt.toISOString() : null,
    createdAt: raw.createdAt.toISOString(),
  };
}

export const chatbotRuntimeService = {
  /**
   * Find the published/active chatbot flow associated with a given WhatsApp channelIntegrationId.
   * If a flow explicitly lists this channelId in channelIds, it takes priority.
   * Otherwise, falls back to the active published flow.
   */
  async findFlowForChannel(channelId?: string | null): Promise<ChatbotFlow | null> {
    const flows: ChatbotFlow[] = await prisma.chatbotFlow.findMany({
      where: {
        status: "PUBLISHED",
      },
      orderBy: [{ isActive: "desc" }, { version: "desc" }],
    });

    if (flows.length === 0) {
      // Fallback for development if no flow is marked PUBLISHED yet
      const draftFlow = await prisma.chatbotFlow.findFirst({
        orderBy: [{ isActive: "desc" }, { updatedAt: "desc" }],
      });
      return draftFlow;
    }

    if (channelId) {
      const boundFlow = flows.find((f: ChatbotFlow) => {
        const ids = f.channelIds as string[] | null;
        return Array.isArray(ids) && ids.includes(channelId);
      });
      if (boundFlow) return boundFlow;
    }

    // Default to the active live flow or first published flow
    return flows.find((f: ChatbotFlow) => f.isActive) || flows[0];
  },

  /**
   * Start chatbot interaction for a session by identifying the channel,
   * querying the associated flow, and posting the initial node response.
   */
  async startSessionChatbot(sessionId: string, channelId?: string | null) {
    const session = await prisma.conversationSession.findUnique({
      where: { id: sessionId },
      include: {
        messages: {
          where: { senderType: { not: "SYSTEM" } },
          take: 1,
        },
      },
    });

    if (!session) return null;

    // Idempotency: if session already has non-system messages, do not re-send welcome bot message
    if (session.messages.length > 0) {
      return null;
    }

    const flow = await this.findFlowForChannel(channelId);
    if (!flow) return null;

    const graphData = flow.graphData as unknown as FlowGraphData;
    const nodes = (graphData?.nodes || []) as CustomFlowNode[];
    const edges = (graphData?.edges || []) as Edge[];

    const startNode = nodes.find((n) => n.type === "start");
    if (!startNode) return null;

    const initialEdge = edges.find((e) => e.source === startNode.id);
    if (!initialEdge) return null;

    const firstNode = nodes.find((n) => n.id === initialEdge.target);
    if (!firstNode) return null;

    return this.executeNode(sessionId, flow.id, firstNode, nodes);
  },

  /**
   * Execute a specific flow node and post its response message to the session.
   */
  async executeNode(
    sessionId: string,
    flowId: string,
    node: CustomFlowNode,
    allNodes?: CustomFlowNode[]
  ) {
    // If the node is a "reuse" node, seamlessly jump to the referenced bot response
    let targetNode = node;
    if (targetNode.type === "reuse" && targetNode.data.reuseTargetNodeId && allNodes) {
      const resolved = allNodes.find((n) => n.id === targetNode.data.reuseTargetNodeId);
      if (resolved && resolved.id !== targetNode.id) {
        targetNode = resolved;
      }
    }

    const nodeData = targetNode.data;
    const isAssign = nodeData.action === "ASSIGN";
    const isResolve = nodeData.action === "RESOLVE";

    let messageContent = nodeData.text?.trim() || "";
    if (!messageContent) {
      if (node.type === "button") {
        messageContent = "Silakan pilih salah satu opsi di bawah ini:";
      } else if (node.type === "list") {
        messageContent = "Silakan pilih dari menu berikut:";
      } else if (node.type === "form") {
        messageContent = "Silakan lengkapi formulir berikut:";
      } else {
        messageContent = "Halo! Selamat datang di Tong Tji Customer Care. Ada yang bisa kami bantu?";
      }
    }

    const metadata: Record<string, unknown> = {
      flowId,
      nodeId: node.id,
      nodeType: node.type,
      action: nodeData.action,
      specialization: nodeData.specialization,
      senderName: "Tong Tji Bot",
    };

    if (node.type === "button" && nodeData.buttons && nodeData.buttons.length > 0) {
      metadata.buttons = nodeData.buttons;
    }

    if (node.type === "list" && nodeData.listItems && nodeData.listItems.length > 0) {
      metadata.listItems = nodeData.listItems;
    }

    if (node.type === "form" && nodeData.formTemplateId) {
      metadata.formTemplateId = nodeData.formTemplateId;
      metadata.formTitle = nodeData.formTemplateTitle || "Formulir Pengaduan";
    }

    // 1. Update session state
    await prisma.conversationSession.update({
      where: { id: sessionId },
      data: {
        flowId,
        currentFlowNodeId: node.id,
        status: isAssign ? "QUEUED" : isResolve ? "RESOLVED" : "BOT",
        serviceCategory: isAssign && nodeData.specialization ? nodeData.specialization : undefined,
        resolvedAt: isResolve ? new Date() : undefined,
      },
    });

    // 2. Persist bot message
    const createdMsg = await prisma.message.create({
      data: {
        sessionId,
        senderType: "BOT",
        senderId: "system_chatbot",
        content: messageContent,
        mediaUrl: nodeData.mediaUrl || null,
        metadata: metadata as unknown as Prisma.InputJsonValue,
      },
    });

    const dto = mapMessageDTO(createdMsg);

    // 3. Publish real-time events
    void publishRealtimeEvent({
      type: "conversation.message.created",
      scope: `session:${sessionId}`,
      entityId: dto.id,
      payload: dto,
    });

    void publishRealtimeEvent({
      type: "conversation.session.updated",
      scope: "conversations:list",
      entityId: sessionId,
      payload: {
        sessionId,
        status: isAssign ? "QUEUED" : isResolve ? "RESOLVED" : "BOT",
        serviceCategory: isAssign ? nodeData.specialization : undefined,
        latestMessage: dto,
      },
    });

    return dto;
  },

  /**
   * Progress chatbot when a customer selects a button, list item, or sends an input.
   */
  async handleCustomerChoice(
    sessionId: string,
    choice: {
      flowId?: string;
      sourceNodeId?: string;
      handleId?: string;
    }
  ) {
    const session = await prisma.conversationSession.findUnique({
      where: { id: sessionId },
    });
    if (!session || session.status === "RESOLVED" || session.status === "CLOSED") {
      return null;
    }

    const flowId = choice.flowId || session.flowId;
    const sourceNodeId = choice.sourceNodeId || session.currentFlowNodeId;
    if (!flowId || !sourceNodeId) return null;

    const flow = await prisma.chatbotFlow.findUnique({
      where: { id: flowId },
    });
    if (!flow) return null;

    const graphData = flow.graphData as unknown as FlowGraphData;
    const nodes = (graphData?.nodes || []) as CustomFlowNode[];
    const edges = (graphData?.edges || []) as Edge[];

    // Find outgoing edge matching source node and handle
    const nextEdge = edges.find((e) => {
      if (e.source !== sourceNodeId) return false;
      if (choice.handleId) {
        return e.sourceHandle === choice.handleId;
      }
      return true;
    });

    if (!nextEdge) return null;

    const nextNode = nodes.find((n) => n.id === nextEdge.target);
    if (!nextNode) return null;

    return this.executeNode(sessionId, flow.id, nextNode, nodes);
  },
};
