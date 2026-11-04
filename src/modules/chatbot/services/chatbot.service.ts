import type { Prisma } from "@prisma/client";
import { chatbotRepository } from "../repositories/chatbot.repository";
import { validateChatbotGraph } from "./graph-validator";
import type {
  ChatbotFlowDTO,
  ChatbotFlowSnapshotDTO,
  FlowGraphData,
  GraphValidationResult,
  ChannelWithBindingItem,
} from "../types";
import { publishRealtimeEvent } from "@/realtime/publisher";
import { webhookService } from "@/modules/webhook/services/webhook.service";
import type { WhitelistedChannelItem } from "@/modules/webhook/types";

type ChatbotFlowWithCreator = Prisma.ChatbotFlowGetPayload<{
  include: {
    createdBy: {
      select: { id: true; name: true; username: true };
    };
  };
}>;

type ChatbotSnapshotWithCreator = Prisma.ChatbotFlowSnapshotGetPayload<{
  include: {
    releasedBy: {
      select: { id: true; name: true; username: true };
    };
  };
}>;

function mapFlowDTO(flow: ChatbotFlowWithCreator): ChatbotFlowDTO {
  return {
    id: flow.id,
    name: flow.name,
    description: flow.description,
    status: flow.status,
    version: flow.version,
    isActive: flow.isActive,
    channelIds: Array.isArray(flow.channelIds) ? (flow.channelIds as string[]) : [],
    graphData: flow.graphData as unknown as FlowGraphData,
    publishedAt: flow.publishedAt ? flow.publishedAt.toISOString() : null,
    createdById: flow.createdById,
    createdByName: flow.createdBy?.name || flow.createdBy?.username || null,
    createdAt: flow.createdAt.toISOString(),
    updatedAt: flow.updatedAt.toISOString(),
  };
}

function mapSnapshotDTO(snapshot: ChatbotSnapshotWithCreator): ChatbotFlowSnapshotDTO {
  return {
    id: snapshot.id,
    flowId: snapshot.flowId,
    version: snapshot.version,
    name: snapshot.name,
    channelIds: Array.isArray(snapshot.channelIds) ? (snapshot.channelIds as string[]) : [],
    graphData: snapshot.graphData as unknown as FlowGraphData,
    notes: snapshot.notes,
    releasedById: snapshot.releasedById,
    releasedByName: snapshot.releasedBy?.name || snapshot.releasedBy?.username || null,
    createdAt: snapshot.createdAt.toISOString(),
  };
}

export const chatbotService = {
  async list(): Promise<ChatbotFlowDTO[]> {
    const flows = await chatbotRepository.findMany();
    // If no flows exist, create a default published flow to get started immediately
    if (flows.length === 0) {
      const defaultFlow = await chatbotRepository.create({
        name: "Tong Tji Main Customer Journey",
        description: "Official welcome, category routing, and customer care handover flow",
      });
      const published = await chatbotRepository.publish(defaultFlow.id);
      return [mapFlowDTO(published)];
    }
    return flows.map(mapFlowDTO);
  },

  async getById(id: string): Promise<ChatbotFlowDTO | null> {
    const flow = await chatbotRepository.findById(id);
    if (!flow) return null;
    return mapFlowDTO(flow);
  },

  async getActivePublished(): Promise<ChatbotFlowDTO | null> {
    const flow = await chatbotRepository.findActivePublished();
    if (!flow) return null;
    return mapFlowDTO(flow);
  },

  async create(data: {
    name: string;
    description?: string | null;
    createdById?: number | null;
  }): Promise<ChatbotFlowDTO> {
    const created = await chatbotRepository.create(data);
    const dto = mapFlowDTO(created);

    void publishRealtimeEvent({
      type: "chatbot.flow.created",
      scope: "chatbot:list",
      entityId: dto.id,
      payload: dto,
    });

    return dto;
  },

  async updateChannels(id: string, channelIds: string[]): Promise<ChatbotFlowDTO> {
    const { updatedTarget, affectedOtherFlows } = await chatbotRepository.updateChannels(id, channelIds);
    const dto = mapFlowDTO(updatedTarget);

    void publishRealtimeEvent({
      type: "chatbot.flow.updated",
      scope: "chatbot:list",
      entityId: dto.id,
      payload: dto,
    });

    void publishRealtimeEvent({
      type: "chatbot.flow.updated",
      scope: `chatbot:flow:${id}`,
      entityId: dto.id,
      payload: dto,
    });

    // Notify any flows that had channels reassigned away
    for (const affected of affectedOtherFlows) {
      void publishRealtimeEvent({
        type: "chatbot.flow.updated",
        scope: "chatbot:list",
        entityId: affected.id,
        payload: { id: affected.id, channelIds: affected.channelIds },
      });
      void publishRealtimeEvent({
        type: "chatbot.flow.updated",
        scope: `chatbot:flow:${affected.id}`,
        entityId: affected.id,
        payload: { id: affected.id, channelIds: affected.channelIds },
      });
    }

    return dto;
  },

  async getWhitelistedChannels(): Promise<ChannelWithBindingItem[]> {
    const [settings, bindingsMap] = await Promise.all([
      webhookService.getWebhookSettings(),
      chatbotRepository.getAllFlowChannelBindings(),
    ]);

    const rawChannels = settings.whitelistedChannels || [];
    const channels = rawChannels.some((c) => c.channelId === "WEB_INBOUND")
      ? rawChannels
      : [{ channelId: "WEB_INBOUND", alias: "Website Inbound Link (/inbound)" }, ...rawChannels];
    return channels.map((c) => ({
      channelId: c.channelId,
      alias: c.alias,
      boundToFlow: bindingsMap[c.channelId] || null,
    }));
  },

  async updateGraph(
    id: string,
    data: {
      graphData: FlowGraphData;
      name?: string;
      description?: string | null;
    },
    operationId?: string
  ): Promise<ChatbotFlowDTO> {
    const updated = await chatbotRepository.updateGraph(id, data);
    const dto = mapFlowDTO(updated);

    if (data.name !== undefined || data.description !== undefined) {
      void publishRealtimeEvent({
        type: "chatbot.flow.updated",
        scope: "chatbot:list",
        entityId: dto.id,
        operationId,
        payload: dto,
      });
    }

    void publishRealtimeEvent({
      type: "chatbot.flow.updated",
      scope: `chatbot:flow:${id}`,
      entityId: dto.id,
      operationId,
      payload: dto,
    });

    return dto;
  },

  async publish(
    id: string,
    notes?: string,
    releasedById?: number
  ): Promise<{ flow: ChatbotFlowDTO; validation: GraphValidationResult }> {
    const target = await chatbotRepository.findById(id);
    if (!target) throw new Error("Flow not found");

    const graphData = target.graphData as unknown as FlowGraphData;
    const validation = validateChatbotGraph(graphData);

    if (!validation.isValid) {
      const firstError = validation.errors[0]?.message || "Graph validation failed.";
      throw new Error(`Cannot release invalid flow: ${firstError}`);
    }

    const published = await chatbotRepository.publish(id, notes, releasedById);
    const dto = mapFlowDTO(published);

    void publishRealtimeEvent({
      type: "chatbot.flow.published",
      scope: "chatbot:list",
      entityId: dto.id,
      payload: dto,
    });

    void publishRealtimeEvent({
      type: "chatbot.flow.published",
      scope: `chatbot:flow:${id}`,
      entityId: dto.id,
      payload: dto,
    });

    return { flow: dto, validation };
  },

  async listSnapshots(flowId: string): Promise<ChatbotFlowSnapshotDTO[]> {
    const snapshots = await chatbotRepository.findSnapshotsByFlowId(flowId);
    return snapshots.map(mapSnapshotDTO);
  },

  async rollback(flowId: string, snapshotId: string): Promise<ChatbotFlowDTO> {
    const updated = await chatbotRepository.rollbackToSnapshot(flowId, snapshotId);
    const dto = mapFlowDTO(updated);

    void publishRealtimeEvent({
      type: "chatbot.flow.updated",
      scope: "chatbot:list",
      entityId: dto.id,
      payload: dto,
    });

    void publishRealtimeEvent({
      type: "chatbot.flow.updated",
      scope: `chatbot:flow:${flowId}`,
      entityId: dto.id,
      payload: dto,
    });

    return dto;
  },

  async activate(id: string): Promise<ChatbotFlowDTO> {
    const target = await chatbotRepository.findById(id);
    if (!target) throw new Error("Conversation not found");

    const graphData = target.graphData as unknown as FlowGraphData;
    const validation = validateChatbotGraph(graphData);
    if (!validation.isValid) {
      const firstError = validation.errors[0]?.message || "Graph validation failed.";
      throw new Error(`Cannot activate invalid conversation: ${firstError}`);
    }

    const updated = await chatbotRepository.activate(id);
    const dto = mapFlowDTO(updated);

    void publishRealtimeEvent({
      type: "chatbot.flow.updated",
      scope: "chatbot:list",
      entityId: dto.id,
      payload: dto,
    });

    void publishRealtimeEvent({
      type: "chatbot.flow.updated",
      scope: `chatbot:flow:${id}`,
      entityId: dto.id,
      payload: dto,
    });

    return dto;
  },

  async deactivate(id: string): Promise<ChatbotFlowDTO> {
    const updated = await chatbotRepository.deactivate(id);
    const dto = mapFlowDTO(updated);

    void publishRealtimeEvent({
      type: "chatbot.flow.updated",
      scope: "chatbot:list",
      entityId: dto.id,
      payload: dto,
    });

    void publishRealtimeEvent({
      type: "chatbot.flow.updated",
      scope: `chatbot:flow:${id}`,
      entityId: dto.id,
      payload: dto,
    });

    return dto;
  },

  async delete(id: string): Promise<{ id: string }> {
    const deleted = await chatbotRepository.delete(id);

    void publishRealtimeEvent({
      type: "chatbot.flow.deleted",
      scope: "chatbot:list",
      entityId: id,
      payload: { id },
    });

    void publishRealtimeEvent({
      type: "chatbot.flow.deleted",
      scope: `chatbot:flow:${id}`,
      entityId: id,
      payload: { id },
    });

    return { id: deleted.id };
  },

  validate(graphData: FlowGraphData): GraphValidationResult {
    return validateChatbotGraph(graphData);
  },
};
