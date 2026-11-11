import { prisma } from "@/lib/prisma";
import { publishConversationListChanged, publishRealtimeEvent } from "@/realtime/publisher";
import type { MessageDTO } from "@/modules/conversations/types";
import type { ChatbotFlow, Prisma } from "@prisma/client";
import type { FlowGraphData, CustomFlowNode } from "../types";
import type { Edge } from "@xyflow/react";
import { officeHoursService } from "@/modules/office-hours/services/office-hours.service";
import { assignmentService } from "@/modules/assignments/services/assignment.service";
import { conversationRepository } from "@/modules/conversations/repositories/conversation.repository";
import { webhookRepository } from "@/modules/webhook/repositories/webhook.repository";
import { resolveQontakRoom } from "@/integrations/qontak/adapter";
import { enqueueNotification, enqueueQontakResolveRetry } from "@/jobs/producers";
import {
  canCustomerChangeChoice,
  CHOICE_LOCKED_MESSAGE,
  CustomerChoiceError,
} from "../choice-rules";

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

function resolveTargetNode(node: CustomFlowNode, allNodes?: CustomFlowNode[]): CustomFlowNode {
  if (!allNodes) return node;
  let current = node;
  const visited = new Set<string>([node.id]);

  while (current.type === "reuse" && current.data.reuseTargetNodeId) {
    const next = allNodes.find((n) => n.id === current.data.reuseTargetNodeId);
    if (!next || visited.has(next.id)) {
      break;
    }
    visited.add(next.id);
    current = next;
  }

  return current;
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
        isActive: true,
      },
      orderBy: [{ version: "desc" }],
    });

    if (flows.length === 0) {
      return null;
    }

    if (channelId) {
      const boundFlow = flows.find((f: ChatbotFlow) => {
        const ids = f.channelIds as string[] | null;
        return Array.isArray(ids) && ids.includes(channelId);
      });
      if (boundFlow) return boundFlow;
    }

    // Default to the first active live flow
    return flows[0] || null;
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

    return this.executeNode(sessionId, flow.id, firstNode, nodes, edges);
  },

  /**
   * Execute a specific flow node and post its response message to the session.
   */
  async executeNode(
    sessionId: string,
    flowId: string,
    node: CustomFlowNode,
    allNodes?: CustomFlowNode[],
    allEdges?: Edge[],
    hopCount: number = 0
  ): Promise<MessageDTO> {
    // If the node is a "reuse" node, seamlessly jump to the referenced bot response
    const targetNode = resolveTargetNode(node, allNodes);

    const nodeData = targetNode.data;
    const isFormNode = targetNode.type === "form";
    const isAssign = !isFormNode && nodeData.action === "ASSIGN";
    const isResolve = !isFormNode && nodeData.action === "RESOLVE";

    let messageContent = nodeData.text?.trim() || "";
    if (!messageContent) {
      if (targetNode.type === "button") {
        messageContent = "Silakan pilih salah satu opsi di bawah ini:";
      } else if (targetNode.type === "list") {
        messageContent = "Silakan pilih dari menu berikut:";
      } else if (targetNode.type === "form") {
        messageContent = "Silakan lengkapi formulir berikut:";
      } else {
        messageContent = "Halo! Selamat datang di Tong Tji Customer Care. Ada yang bisa kami bantu?";
      }
    }

    const metadata: Record<string, unknown> = {
      flowId,
      nodeId: targetNode.id,
      nodeType: targetNode.type,
      action: nodeData.action,
      specialization: nodeData.specialization,
      senderName: "Tong Tji Bot",
    };

    if (targetNode.type === "button" && nodeData.buttons && nodeData.buttons.length > 0) {
      metadata.buttons = nodeData.buttons;
    }

    if (targetNode.type === "list" && nodeData.listItems && nodeData.listItems.length > 0) {
      metadata.listItems = nodeData.listItems;
    }

    if (targetNode.type === "form" && nodeData.formTemplateId) {
      metadata.formTemplateId = nodeData.formTemplateId;
      metadata.formTitle = nodeData.formTemplateTitle || "Formulir Pengaduan";
    }

    let assignedAgent: { id: number; name: string } | null = null;
    let shouldRoundRobin = false;

    if (isAssign) {
      const isWithinHours = await officeHoursService.isCurrentTimeWithinOfficeHours();
      if (!isWithinHours) {
        const generalConfig = await officeHoursService.getGeneralOfficeHours();
        messageContent = generalConfig.outsideHoursMessage;
        if (generalConfig.outsideHoursFormTemplateId) {
          metadata.formTemplateId = generalConfig.outsideHoursFormTemplateId;
          metadata.formTitle = generalConfig.outsideHoursFormTitle || "Formulir Pengaduan";
        }
      } else {
        shouldRoundRobin = true;
      }
    }

    // 1. Update session state (an ASSIGN node starts as QUEUED until an agent is claimed)
    await prisma.conversationSession.update({
      where: { id: sessionId },
      data: {
        flowId,
        currentFlowNodeId: targetNode.id,
        status: isResolve ? "RESOLVED" : isAssign ? "QUEUED" : "BOT",
        serviceCategory: isAssign && nodeData.specialization ? nodeData.specialization : undefined,
        resolvedAt: isResolve ? new Date() : undefined,
      },
    });

    // 1b. Atomic round-robin: pick + assign under a row lock (no double assignment)
    if (shouldRoundRobin) {
      const spec = (nodeData.specialization as "PRODUK" | "KULINER") || "PRODUK";
      assignedAgent = await assignmentService.assignNextAgentToSession(sessionId, spec);
    }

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

    // 3. Publish real-time events for bot message
    void publishRealtimeEvent({
      type: "conversation.message.created",
      scope: `session:${sessionId}`,
      entityId: dto.id,
      payload: dto,
    });

    // 3a. If assigned to an agent, create a separate SYSTEM notice message (pill)
    if (isAssign && assignedAgent) {
      const handoverSysMsg = await prisma.message.create({
        data: {
          sessionId,
          senderType: "SYSTEM",
          senderId: "system_handover",
          content: `Pesan Anda telah tersambung dengan staf Customer Care kami, ${assignedAgent.name}.`,
        },
      });

      const handoverDto = mapMessageDTO(handoverSysMsg);

      void publishRealtimeEvent({
        type: "conversation.message.created",
        scope: `session:${sessionId}`,
        entityId: handoverDto.id,
        payload: handoverDto,
      });
    }

    // 3b. If assign was triggered but no agent is available (status is QUEUED), create queue notice pill
    if (isAssign && !assignedAgent) {
      const queuedSysMsg = await prisma.message.create({
        data: {
          sessionId,
          senderType: "SYSTEM",
          senderId: "system_queue",
          content: "⏳ Pesan Anda telah masuk dalam antrean Customer Care. Mohon menunggu sebentar, staf kami akan segera melayani Anda.",
        },
      });

      const queuedDto = mapMessageDTO(queuedSysMsg);

      void publishRealtimeEvent({
        type: "conversation.message.created",
        scope: `session:${sessionId}`,
        entityId: queuedDto.id,
        payload: queuedDto,
      });
    }

    // 3c. If node action is RESOLVE, create session resolved notice pill
    if (isResolve) {
      const resolveSysMsg = await prisma.message.create({
        data: {
          sessionId,
          senderType: "SYSTEM",
          senderId: "system_resolve",
          content: "🔒 Sesi percakapan telah diselesaikan oleh sistem.",
        },
      });

      const resolveDto = mapMessageDTO(resolveSysMsg);

      void publishRealtimeEvent({
        type: "conversation.message.created",
        scope: `session:${sessionId}`,
        entityId: resolveDto.id,
        payload: resolveDto,
      });
    }

    void publishConversationListChanged(sessionId);

    // 3b. If a live agent was assigned via Round-Robin, enqueue FCM/PWA push notification
    if (isAssign && assignedAgent) {
      const categoryLabel = nodeData.specialization || "General";
      void enqueueNotification({
        recipientUserId: assignedAgent.id,
        title: `Chat Baru Ditugaskan (${categoryLabel})`,
        body: `Pelanggan menunggu bantuan Anda di ruang Live Chat.`,
        deepLink: `/live-chat?sessionId=${encodeURIComponent(sessionId)}`,
        metadata: {
          kind: "session_assigned",
          sessionId,
          serviceCategory: categoryLabel,
        },
      });
    }

    // 4. If this node is terminal RESOLVE, hit Qontak Resolve Room API asynchronously
    if (isResolve) {
      void (async () => {
        try {
          const sessionWithRoom = await prisma.conversationSession.findUnique({
            where: { id: sessionId },
            select: {
              qontakRoomId: true,
              roomId: true,
              room: {
                select: {
                  customerIdentity: {
                    select: {
                      channelIntegrationId: true,
                      accountUniqId: true,
                      name: true,
                    },
                  },
                },
              },
            },
          });

          const targetQontakRoomId =
            sessionWithRoom?.qontakRoomId ||
            (sessionWithRoom?.roomId
              ? await conversationRepository.findLatestQontakRoomId(sessionWithRoom.roomId)
              : null);

          if (targetQontakRoomId) {
            const res = await resolveQontakRoom(targetQontakRoomId);
            if (res.success) {
              console.info(`[Qontak] Chatbot auto-resolved room ${targetQontakRoomId} successfully.`);
            } else {
              console.warn(
                `[Qontak] Chatbot auto-resolve room ${targetQontakRoomId} returned HTTP ${res.httpCode}: ${res.message}. Enqueueing retry job.`
              );
              void enqueueQontakResolveRetry({
                qontakRoomId: targetQontakRoomId,
                sessionId,
                channelId: sessionWithRoom?.room?.customerIdentity?.channelIntegrationId || "unknown",
                senderNumber: sessionWithRoom?.room?.customerIdentity?.accountUniqId,
                senderName: sessionWithRoom?.room?.customerIdentity?.name,
                triggeredBy: "Chatbot Flow (Auto-Resolve)",
              });
            }

            try {
              await webhookRepository.createWebhookEvent({
                event: "crm_resolve_qontak_room",
                roomId: targetQontakRoomId,
                channelId: sessionWithRoom?.room?.customerIdentity?.channelIntegrationId || "unknown",
                senderNumber: sessionWithRoom?.room?.customerIdentity?.accountUniqId,
                senderName: sessionWithRoom?.room?.customerIdentity?.name,
                status: res.success ? "accepted" : "failed",
                detail: `Triggered by Chatbot Flow (Auto-Resolve): ${res.message || (res.success ? "Resolved in Qontak" : "Failed")}`,
              });
            } catch {
              // Ignore audit log error
            }
          }
        } catch (err) {
          console.error(`[Qontak] Error in chatbot auto-resolve room for session ${sessionId}:`, err);
        }
      })();
    }

    // 5. Auto-advance if this is a non-interactive node (e.g. text) connected to a subsequent node
    const isInteractive =
      (targetNode.type === "button" && Array.isArray(nodeData.buttons) && nodeData.buttons.length > 0) ||
      (targetNode.type === "list" && Array.isArray(nodeData.listItems) && nodeData.listItems.length > 0) ||
      targetNode.type === "form";

    if (!isAssign && !isResolve && !isInteractive && allEdges && allNodes && hopCount < 10) {
      const nextEdge = allEdges.find((e) => e.source === targetNode.id);
      if (nextEdge) {
        const nextNode = allNodes.find((n) => n.id === nextEdge.target);
        if (nextNode) {
          return this.executeNode(sessionId, flowId, nextNode, allNodes, allEdges, hopCount + 1);
        }
      }
    }

    return dto;
  },

  /**
   * Customer picked again from an earlier menu: move the session back to that menu
   * and out of queue/assignment, under a row lock (re-checks the agent-reply rule,
   * so a reply landing at the same moment wins). Returns the agent that was removed.
   */
  async rewindSessionForChoice(sessionId: string, sourceNodeId: string) {
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM conversation_sessions WHERE id = ${sessionId} FOR UPDATE`;
      const current = await tx.conversationSession.findUnique({
        where: { id: sessionId },
        select: { status: true, assignedAgentId: true },
      });
      const agentMessageCount = await tx.message.count({
        where: { sessionId, senderType: "AGENT" },
      });
      if (!current || !canCustomerChangeChoice({ status: current.status, agentMessageCount })) {
        throw new CustomerChoiceError("CHOICE_LOCKED", CHOICE_LOCKED_MESSAGE);
      }
      await tx.conversationSession.update({
        where: { id: sessionId },
        data: {
          status: "BOT",
          assignedAgentId: null,
          serviceCategory: null,
          currentFlowNodeId: sourceNodeId,
        },
      });
      return { previousAgentId: current.assignedAgentId };
    });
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

    return this.executeNode(sessionId, flow.id, nextNode, nodes, edges);
  },

  /**
   * Called when a customer completes and submits a form.
   * Executes the post-form action (RESOLVE, ASSIGN, or next node in graph).
   */
  async handleFormSubmission(sessionId: string, templateId: string) {
    const session = await prisma.conversationSession.findUnique({
      where: { id: sessionId },
    });
    if (!session || session.status === "RESOLVED" || session.status === "CLOSED") {
      return null;
    }

    if (!session.flowId || !session.currentFlowNodeId) {
      return null;
    }

    const flow = await prisma.chatbotFlow.findUnique({
      where: { id: session.flowId },
    });
    if (!flow) return null;

    const graphData = flow.graphData as unknown as FlowGraphData;
    const nodes = (graphData?.nodes || []) as CustomFlowNode[];
    const edges = (graphData?.edges || []) as Edge[];

    const currentNode = nodes.find((n) => n.id === session.currentFlowNodeId);
    if (!currentNode) return null;

    const nodeData = currentNode.data;
    const isAssign = nodeData.action === "ASSIGN";
    const isResolve = nodeData.action === "RESOLVE";

    if (isResolve) {
      await prisma.conversationSession.update({
        where: { id: sessionId },
        data: {
          status: "RESOLVED",
          resolvedAt: new Date(),
        },
      });

      const resolveSysMsg = await prisma.message.create({
        data: {
          sessionId,
          senderType: "SYSTEM",
          senderId: "system_resolve",
          content: "🔒 Sesi percakapan telah diselesaikan oleh sistem.",
        },
      });

      const resolveDto = mapMessageDTO(resolveSysMsg);

      void publishRealtimeEvent({
        type: "conversation.message.created",
        scope: `session:${sessionId}`,
        entityId: resolveDto.id,
        payload: resolveDto,
      });

      void publishConversationListChanged(sessionId);

      // Outbound Qontak Resolve Room
      void (async () => {
        try {
          const sessionWithRoom = await prisma.conversationSession.findUnique({
            where: { id: sessionId },
            select: {
              qontakRoomId: true,
              roomId: true,
              room: {
                select: {
                  customerIdentity: {
                    select: {
                      channelIntegrationId: true,
                      accountUniqId: true,
                      name: true,
                    },
                  },
                },
              },
            },
          });

          const targetQontakRoomId =
            sessionWithRoom?.qontakRoomId ||
            (sessionWithRoom?.roomId
              ? await conversationRepository.findLatestQontakRoomId(sessionWithRoom.roomId)
              : null);

          if (targetQontakRoomId) {
            const res = await resolveQontakRoom(targetQontakRoomId);
            if (!res.success) {
              void enqueueQontakResolveRetry({
                qontakRoomId: targetQontakRoomId,
                sessionId,
                channelId: sessionWithRoom?.room?.customerIdentity?.channelIntegrationId || "unknown",
                senderNumber: sessionWithRoom?.room?.customerIdentity?.accountUniqId,
                senderName: sessionWithRoom?.room?.customerIdentity?.name,
                triggeredBy: "Chatbot Flow (Form Auto-Resolve)",
              });
            }
          }
        } catch (err) {
          console.error(`[Qontak] Error in form auto-resolve for session ${sessionId}:`, err);
        }
      })();

      return resolveDto;
    }

    if (isAssign) {
      const isWithinHours = await officeHoursService.isCurrentTimeWithinOfficeHours();
      let assignedAgent: { id: number; name: string } | null = null;

      // Queue first, then claim an agent atomically (pick + assign under a row lock)
      await prisma.conversationSession.updateMany({
        where: { id: sessionId, assignedAgentId: null },
        data: {
          status: "QUEUED",
          serviceCategory: nodeData.specialization ? nodeData.specialization : undefined,
        },
      });

      if (isWithinHours) {
        const spec = (nodeData.specialization as "PRODUK" | "KULINER") || "PRODUK";
        assignedAgent = await assignmentService.assignNextAgentToSession(sessionId, spec);
      }

      let latestDto: MessageDTO | null = null;

      if (assignedAgent) {
        const handoverSysMsg = await prisma.message.create({
          data: {
            sessionId,
            senderType: "SYSTEM",
            senderId: "system_handover",
            content: `Pesan Anda telah tersambung dengan staf Customer Care kami, ${assignedAgent.name}.`,
          },
        });
        latestDto = mapMessageDTO(handoverSysMsg);

        void publishRealtimeEvent({
          type: "conversation.message.created",
          scope: `session:${sessionId}`,
          entityId: latestDto.id,
          payload: latestDto,
        });

        const categoryLabel = nodeData.specialization || "General";
        void enqueueNotification({
          recipientUserId: assignedAgent.id,
          title: `Chat Baru Ditugaskan (${categoryLabel})`,
          body: `Pelanggan telah mengisi formulir dan menunggu bantuan Anda.`,
          deepLink: `/live-chat?sessionId=${encodeURIComponent(sessionId)}`,
          metadata: {
            kind: "session_assigned",
            sessionId,
            serviceCategory: categoryLabel,
          },
        });
      } else {
        const queuedSysMsg = await prisma.message.create({
          data: {
            sessionId,
            senderType: "SYSTEM",
            senderId: "system_queue",
            content: "⏳ Formulir Anda telah kami terima. Anda telah masuk dalam antrean Customer Care, staf kami akan segera melayani Anda.",
          },
        });
        latestDto = mapMessageDTO(queuedSysMsg);

        void publishRealtimeEvent({
          type: "conversation.message.created",
          scope: `session:${sessionId}`,
          entityId: latestDto.id,
          payload: latestDto,
        });
      }

      void publishConversationListChanged(sessionId);

      return latestDto;
    }

    // Advance along next edge if exists
    const nextEdge = edges.find((e) => e.source === currentNode.id);
    if (nextEdge) {
      const nextNode = nodes.find((n) => n.id === nextEdge.target);
      if (nextNode) {
        return this.executeNode(sessionId, flow.id, nextNode, nodes, edges);
      }
    }

    return null;
  },
};
