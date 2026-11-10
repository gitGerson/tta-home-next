"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/access";
import { PERMISSIONS } from "@/modules/rbac/constants";
import { chatbotService } from "./services/chatbot.service";
import type {
  ChatbotFlowDTO,
  ChatbotFlowSnapshotDTO,
  FlowGraphData,
  GraphValidationResult,
  ChannelWithBindingItem,
} from "./types";
import type { WhitelistedChannelItem } from "@/modules/webhook/types";

export interface ChatbotActionResponse<T = unknown> {
  success: boolean;
  data?: T;
  message?: string;
}

export async function listChatbotFlowsAction(): Promise<ChatbotActionResponse<ChatbotFlowDTO[]>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session. Please log in." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.CHATBOT_READ);
  if (!allowed) {
    return { success: false, message: "Access denied. Missing permission: chatbot.read" };
  }

  try {
    const list = await chatbotService.list();
    return { success: true, data: list };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to load flows." };
  }
}

export async function getChatbotFlowByIdAction(
  id: string
): Promise<ChatbotActionResponse<ChatbotFlowDTO | null>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session. Please log in." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.CHATBOT_READ);
  if (!allowed) {
    return { success: false, message: "Access denied. Missing permission: chatbot.read" };
  }

  try {
    const flow = await chatbotService.getById(id);
    return { success: true, data: flow };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to load flow." };
  }
}

export async function createChatbotFlowAction(input: {
  name: string;
  description?: string;
}): Promise<ChatbotActionResponse<ChatbotFlowDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session. Please log in." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.CHATBOT_MANAGE);
  if (!allowed) {
    return { success: false, message: "Access denied. Missing permission: chatbot.manage" };
  }

  if (!input.name || input.name.trim().length === 0) {
    return { success: false, message: "Flow name is required." };
  }

  try {
    const created = await chatbotService.create({
      name: input.name.trim(),
      description: input.description?.trim(),
      createdById: session.userId,
    });
    revalidatePath("/chatbot");
    return { success: true, data: created, message: "Flow created successfully." };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to create flow." };
  }
}

export async function updateChatbotFlowChannelsAction(input: {
  flowId: string;
  channelIds: string[];
}): Promise<ChatbotActionResponse<ChatbotFlowDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session. Please log in." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.CHATBOT_MANAGE);
  if (!allowed) {
    return { success: false, message: "Access denied. Missing permission: chatbot.manage" };
  }

  try {
    const updated = await chatbotService.updateChannels(input.flowId, input.channelIds);
    revalidatePath("/chatbot");
    return { success: true, data: updated, message: "Flow channel binding updated." };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to update flow channels." };
  }
}

export async function getChatbotWhitelistedChannelsAction(): Promise<
  ChatbotActionResponse<ChannelWithBindingItem[]>
> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session. Please log in." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.CHATBOT_READ);
  if (!allowed) {
    return { success: false, message: "Access denied. Missing permission: chatbot.read" };
  }

  try {
    const channels = await chatbotService.getWhitelistedChannels();
    return { success: true, data: channels };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to load channels." };
  }
}

export async function updateChatbotFlowGraphAction(input: {
  id: string;
  graphData: FlowGraphData;
  name?: string;
  description?: string | null;
  operationId?: string;
}): Promise<ChatbotActionResponse<ChatbotFlowDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session. Please log in." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.CHATBOT_MANAGE);
  if (!allowed) {
    return { success: false, message: "Access denied. Missing permission: chatbot.manage" };
  }

  try {
    const updated = await chatbotService.updateGraph(
      input.id,
      {
        graphData: input.graphData,
        name: input.name,
        description: input.description,
      },
      input.operationId
    );
    return { success: true, data: updated, message: "Draft saved." };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to save draft." };
  }
}

export async function publishChatbotFlowAction(
  id: string,
  notes?: string
): Promise<ChatbotActionResponse<{ flow: ChatbotFlowDTO; validation: GraphValidationResult }>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session. Please log in." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.CHATBOT_PUBLISH);
  if (!allowed) {
    return { success: false, message: "Access denied. Missing permission: chatbot.publish" };
  }

  try {
    const result = await chatbotService.publish(id, notes, session.userId);
    revalidatePath("/chatbot");
    return {
      success: true,
      data: result,
      message: `Flow released successfully as Version ${result.flow.version - 1}.`,
    };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to release flow." };
  }
}

export async function activateChatbotFlowAction(
  id: string
): Promise<ChatbotActionResponse<ChatbotFlowDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session. Please log in." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.CHATBOT_PUBLISH);
  if (!allowed) {
    return { success: false, message: "Access denied. Missing permission: chatbot.publish" };
  }

  try {
    const activated = await chatbotService.activate(id);
    revalidatePath("/chatbot");
    return {
      success: true,
      data: activated,
      message: "Conversation activated successfully as live chatbot.",
    };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to activate conversation." };
  }
}

export async function deactivateChatbotFlowAction(
  id: string
): Promise<ChatbotActionResponse<ChatbotFlowDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session. Please log in." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.CHATBOT_PUBLISH);
  if (!allowed) {
    return { success: false, message: "Access denied. Missing permission: chatbot.publish" };
  }

  try {
    const deactivated = await chatbotService.deactivate(id);
    revalidatePath("/chatbot");
    return {
      success: true,
      data: deactivated,
      message: "Conversation deactivated successfully.",
    };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to deactivate conversation." };
  }
}

export async function listChatbotFlowSnapshotsAction(
  flowId: string
): Promise<ChatbotActionResponse<ChatbotFlowSnapshotDTO[]>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session. Please log in." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.CHATBOT_READ);
  if (!allowed) {
    return { success: false, message: "Access denied. Missing permission: chatbot.read" };
  }

  try {
    const snapshots = await chatbotService.listSnapshots(flowId);
    return { success: true, data: snapshots };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to load flow snapshots." };
  }
}

export async function rollbackChatbotFlowAction(input: {
  flowId: string;
  snapshotId: string;
}): Promise<ChatbotActionResponse<ChatbotFlowDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session. Please log in." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.CHATBOT_MANAGE);
  if (!allowed) {
    return { success: false, message: "Access denied. Missing permission: chatbot.manage" };
  }

  try {
    const restored = await chatbotService.rollback(input.flowId, input.snapshotId);
    revalidatePath("/chatbot");
    return {
      success: true,
      data: restored,
      message: "Successfully rolled back flow to selected snapshot.",
    };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to rollback flow." };
  }
}

export async function deleteChatbotFlowAction(id: string): Promise<ChatbotActionResponse<{ id: string }>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Invalid session. Please log in." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.CHATBOT_MANAGE);
  if (!allowed) {
    return { success: false, message: "Access denied. Missing permission: chatbot.manage" };
  }

  try {
    const res = await chatbotService.delete(id);
    revalidatePath("/chatbot");
    return { success: true, data: res, message: "Flow deleted." };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to delete flow." };
  }
}

export async function validateChatbotFlowAction(
  graphData: FlowGraphData
): Promise<ChatbotActionResponse<GraphValidationResult>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Please sign in." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.CHATBOT_READ);
  if (!allowed) {
    return { success: false, message: "Forbidden. You do not have permission to view chatbot flows." };
  }

  try {
    const validation = chatbotService.validate(graphData);
    return { success: true, data: validation };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Validation failed." };
  }
}

