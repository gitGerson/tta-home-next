"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/infrastructure/redis/rate-limiter";
import { ForbiddenError, hasAnyPermission, hasPermission } from "@/lib/access";
import { getSessionActorContext } from "./services/session-access";
import { PERMISSIONS } from "@/modules/rbac/constants";
import {
  conversationService,
  CustomerConsentRequiredError,
  INBOUND_VISITOR_COOKIE,
  INBOUND_VISITOR_COOKIE_MAX_AGE,
} from "./services/conversation.service";
import { tncService } from "./services/tnc.service";
import { turnstileService } from "@/modules/captcha/services/turnstile.service";
import { CustomerChoiceError } from "@/modules/chatbot/choice-rules";
import {
  assignConversationGroupSchema,
  sendAgentMessageSchema,
  sendCustomerMessageSchema,
  sessionFilterSchema,
  transferSessionSchema,
} from "./schemas/conversation.schema";
import { conversationGroupService } from "./services/conversation-group.service";
import { updateTncConfigSchema } from "./schemas/tnc.schema";
import type {
  ConversationActionResponse,
  ConversationGroupStateDTO,
  ConversationSessionDTO,
  MessageDTO,
  SessionFilterInput,
  TncConfigDTO,
} from "./types";

export async function listConversationsAction(
  filter: SessionFilterInput = {}
): Promise<ConversationActionResponse<ConversationSessionDTO[]>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Please sign in." };
  }

  const [canRead, canReadAll] = await Promise.all([
    hasPermission(session.userId, PERMISSIONS.CONVERSATIONS_READ),
    hasPermission(session.userId, PERMISSIONS.CONVERSATIONS_READ_ALL),
  ]);

  if (!canRead && !canReadAll) {
    return {
      success: false,
      message: "Forbidden. You do not have permission to view conversations.",
    };
  }

  const parsed = sessionFilterSchema.safeParse(filter);
  if (!parsed.success) {
    return { success: false, message: "Invalid conversation filter." };
  }

  const queryFilter: SessionFilterInput = { ...parsed.data };
  // If the user cannot view all conversations, scope strictly to their assigned sessions
  if (!canReadAll) {
    queryFilter.assignedAgentId = session.userId;
  }

  try {
    const data = await conversationService.listSessions(queryFilter);
    return { success: true, data };
  } catch (error) {
    const err = error as Error;
    return {
      success: false,
      message: err.message || "Failed to load conversations.",
    };
  }
}

export async function getConversationDetailAction(
  sessionId: string
): Promise<ConversationActionResponse<ConversationSessionDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Please sign in." };
  }

  const [canRead, canReadAll] = await Promise.all([
    hasPermission(session.userId, PERMISSIONS.CONVERSATIONS_READ),
    hasPermission(session.userId, PERMISSIONS.CONVERSATIONS_READ_ALL),
  ]);

  if (!canRead && !canReadAll) {
    return {
      success: false,
      message: "Forbidden. You do not have permission to view conversations.",
    };
  }

  if (!sessionId || !sessionId.trim()) {
    return { success: false, message: "Session ID is required." };
  }

  try {
    const detail = await conversationService.getSessionDetail(sessionId.trim());
    if (!detail) {
      return { success: false, message: "Conversation session not found." };
    }

    // If agent cannot view all conversations, ensure this session is assigned to them
    if (!canReadAll && detail.assignedAgentId !== session.userId) {
      return {
        success: false,
        message: "Forbidden. You can only view conversations assigned to you.",
      };
    }

    return { success: true, data: detail };
  } catch (error) {
    const err = error as Error;
    return {
      success: false,
      message: err.message || "Failed to load conversation messages.",
    };
  }
}

export async function sendAgentMessageAction(input: {
  sessionId: string;
  content: string;
  mediaUrl?: string | null;
  metadata?: Record<string, unknown> | null;
  tempId?: string;
}): Promise<ConversationActionResponse<MessageDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Please sign in." };
  }

  const ctx = await getSessionActorContext(session.userId);
  if (!ctx.canReply) {
    return {
      success: false,
      message: "Forbidden. You do not have permission to reply to conversations.",
    };
  }

  const parsed = sendAgentMessageSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message || "Invalid message input.",
    };
  }

  try {
    const message = await conversationService.sendAgentMessage({
      sessionId: parsed.data.sessionId,
      agentId: session.userId,
      agentName: session.displayName || session.username || "Agent",
      content: parsed.data.content,
      mediaUrl: parsed.data.mediaUrl,
      metadata: parsed.data.metadata,
      tempId: parsed.data.tempId,
      ctx,
    });
    return { success: true, data: message };
  } catch (error) {
    const err = error as Error;
    return {
      success: false,
      message: err.message || "Failed to send message.",
    };
  }
}

export async function markConversationReadAction(
  sessionId: string
): Promise<ConversationActionResponse> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Please sign in." };
  }

  const ctx = await getSessionActorContext(session.userId);
  if (!ctx.canRead && !ctx.canReadAll) {
    return { success: false, message: "Forbidden." };
  }

  try {
    await conversationService.markSessionRead(sessionId, ctx);
    return { success: true };
  } catch (error) {
    if (error instanceof ForbiddenError) {
      return { success: false, message: error.message };
    }
    return { success: false, message: "Failed to mark conversation as read." };
  }
}

export async function resolveConversationAction(
  sessionId: string
): Promise<ConversationActionResponse<ConversationSessionDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Please sign in." };
  }

  const ctx = await getSessionActorContext(session.userId);
  if (!ctx.canResolve) {
    return {
      success: false,
      message: "Forbidden. You do not have permission to resolve conversations.",
    };
  }

  try {
    const updated = await conversationService.resolveSession(
      sessionId,
      session.displayName || session.username || "Agent",
      ctx
    );
    if (!updated) {
      return { success: false, message: "Conversation session not found." };
    }
    revalidatePath("/live-chat");
    return {
      success: true,
      message: "Conversation resolved.",
      data: updated,
    };
  } catch (error) {
    const err = error as Error;
    return {
      success: false,
      message: err.message || "Failed to resolve conversation.",
    };
  }
}

export async function getCustomerChatDataAction(token: string) {
  if (!token || typeof token !== "string" || token.trim().length === 0) {
    return { success: false, message: "Invalid session token." };
  }

  try {
    const data = await conversationService.getCustomerChatData(token.trim());
    if (!data) {
      return { success: false, message: "Conversation session not found or expired." };
    }
    return { success: true, data };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to load conversation." };
  }
}

export async function startNewCustomerSessionAction(token: string): Promise<{
  success: boolean;
  message?: string;
  data?: {
    sessionId?: string;
    messages?: MessageDTO[];
  };
}> {
  if (!token || typeof token !== "string" || token.trim().length === 0) {
    return { success: false, message: "Invalid session token." };
  }

  try {
    const res = await conversationService.startNewCustomerSession(token.trim());
    return {
      success: true,
      data: {
        sessionId: res.sessionId,
        messages: res.messages,
      },
    };
  } catch (error) {
    const err = error as Error;
    return { success: false, message: err.message || "Failed to start new conversation session." };
  }
}

export async function loadOlderCustomerSessionAction(
  token: string,
  beforeSessionId: string
): Promise<{
  success: boolean;
  message?: string;
  data?: {
    sessionId: string | null;
    messages: MessageDTO[];
    hasMore: boolean;
  };
}> {
  if (!token || typeof token !== "string" || token.trim().length === 0) {
    return { success: false, message: "Invalid session token." };
  }
  if (!beforeSessionId || typeof beforeSessionId !== "string" || beforeSessionId.trim().length === 0) {
    return { success: false, message: "Invalid session reference." };
  }

  try {
    const res = await conversationService.loadOlderCustomerSession(
      token.trim(),
      beforeSessionId.trim()
    );
    return {
      success: true,
      data: res,
    };
  } catch (error) {
    const err = error as Error;
    return {
      success: false,
      message: err.message || "Failed to load older conversation session.",
    };
  }
}

export async function getTncConfigAction(): Promise<ConversationActionResponse<TncConfigDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Please sign in." };
  }

  try {
    const data = await tncService.getTncConfig();
    return { success: true, data };
  } catch (error) {
    const err = error as Error;
    return {
      success: false,
      message: err.message || "Failed to load T&C configuration.",
    };
  }
}

export async function updateTncConfigAction(
  rawInput: unknown
): Promise<ConversationActionResponse<TncConfigDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Please sign in." };
  }

  const canManageTnc = await hasPermission(session.userId, PERMISSIONS.TNC_MANAGE);
  if (!canManageTnc) {
    return {
      success: false,
      message: "Forbidden. You do not have permission to manage Terms & Conditions.",
    };
  }

  const parsed = updateTncConfigSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message || "Invalid T&C configuration.",
    };
  }

  try {
    const updated = await tncService.updateTncConfig(parsed.data);
    revalidatePath("/settings");
    return {
      success: true,
      data: updated,
      message: "Terms & Conditions updated successfully.",
    };
  } catch (error) {
    const err = error as Error;
    return {
      success: false,
      message: err.message || "Failed to update T&C configuration.",
    };
  }
}

export async function sendCustomerMessageAction(input: {
  token: string;
  content: string;
  mediaUrl?: string | null;
  metadata?: Record<string, unknown> | null;
  tempId?: string;
  /** First tap/send of the session next to the T&C notice. */
  acceptConsent?: boolean;
  turnstileToken?: string;
}): Promise<{
  success: boolean;
  message?: string;
  code?: "CONSENT_REQUIRED" | "CAPTCHA_FAILED" | "CHOICE_LOCKED" | "CHOICE_INVALID";
  data?: MessageDTO;
}> {
  // mediaUrl from the client is ignored; media is derived from verified attachments.
  const parsed = sendCustomerMessageSchema.safeParse({
    token: input?.token,
    content: input?.content ?? "",
    tempId: input?.tempId,
    metadata: input?.metadata ?? null,
  });
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message || "Pesan tidak valid.",
    };
  }

  const content = parsed.data.content.trim();
  const attachments = parsed.data.metadata?.attachments ?? [];
  if (!content && attachments.length === 0) {
    return { success: false, message: "Message content or media is required." };
  }

  const acceptConsent = input?.acceptConsent === true;
  // Bot check rides along with the consenting tap/send (Turnstile, when configured)
  if (acceptConsent && turnstileService.isConfigured()) {
    const turnstileToken = typeof input?.turnstileToken === "string" ? input.turnstileToken : "";
    const cfResult = await turnstileService.verifyToken(turnstileToken);
    if (!cfResult.success) {
      return {
        success: false,
        code: "CAPTCHA_FAILED",
        message: cfResult.message || "Verifikasi keamanan gagal. Silakan coba lagi.",
      };
    }
  }

  try {
    const message = await conversationService.sendCustomerMessage({
      token: parsed.data.token,
      content,
      metadata: parsed.data.metadata ?? null,
      tempId: parsed.data.tempId,
      acceptConsent,
    });
    return { success: true, data: message };
  } catch (error) {
    if (error instanceof CustomerConsentRequiredError) {
      return { success: false, code: "CONSENT_REQUIRED", message: error.message };
    }
    if (error instanceof CustomerChoiceError) {
      return { success: false, code: error.code, message: error.message };
    }
    const err = error as Error;
    return { success: false, message: err.message || "Failed to send message." };
  }
}

/**
 * Start a web-chat conversation from the /inbound/start page.
 * The only path that creates a WEB_INBOUND room: requires a human click,
 * Turnstile (when configured) and a per-IP rate limit.
 */
export async function startInboundChatAction(input: {
  turnstileToken?: string;
  ref?: string | null;
}): Promise<{ success: false; message: string }> {
  const headerList = await headers();
  const cookieStore = await cookies();

  // Returning visitor: reuse the existing room, never create another
  const existingToken = cookieStore.get(INBOUND_VISITOR_COOKIE)?.value || null;
  const existingRoom = await conversationService.findInboundVisitorRoom(existingToken);
  if (existingRoom) {
    redirect(`/c/${existingRoom}`);
  }

  const clientIp = getClientIp(headerList);
  const rateLimit = await checkRateLimit({
    key: `inbound:${clientIp}`,
    limit: 10,
    windowSeconds: 3600,
  });
  if (!rateLimit.success) {
    return {
      success: false,
      message: `Terlalu banyak percobaan. Silakan coba lagi dalam ${Math.ceil(rateLimit.resetSeconds / 60)} menit.`,
    };
  }

  // Captcha: required whenever a site key is configured (always in production)
  if (turnstileService.getSiteKey() || process.env.NODE_ENV === "production") {
    const result = await turnstileService.verifyToken(input?.turnstileToken || "", clientIp);
    if (!result.success) {
      return {
        success: false,
        message: result.message || "Verifikasi Captcha tidak valid. Silakan coba lagi.",
      };
    }
  }

  const ref = typeof input?.ref === "string" ? input.ref.slice(0, 120) : null;
  const { sessionToken, visitorToken } = await conversationService.resolveOrCreateInboundVisitorRoom({
    visitorToken: null,
    referrer: headerList.get("referer"),
    source: ref,
  });

  cookieStore.set({
    name: INBOUND_VISITOR_COOKIE,
    value: visitorToken,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: INBOUND_VISITOR_COOKIE_MAX_AGE,
  });

  redirect(`/c/${sessionToken}`);
}

export async function transferConversationAction(
  rawInput: unknown
): Promise<ConversationActionResponse<ConversationSessionDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Please sign in." };
  }

  const ctx = await getSessionActorContext(session.userId);
  if (!ctx.canReply && !ctx.canResolve) {
    return {
      success: false,
      message: "Forbidden. You do not have permission to transfer conversations.",
    };
  }

  const parsed = transferSessionSchema.safeParse(rawInput);
  if (!parsed.success) {
    const issue = parsed.error.issues[0]?.message || "Input transfer tidak valid.";
    return { success: false, message: issue };
  }

  try {
    const updated = await conversationService.transferSession({
      sessionId: parsed.data.sessionId,
      targetAgentId: parsed.data.targetAgentId,
      serviceCategory: parsed.data.serviceCategory,
      reason: parsed.data.reason,
      actorId: session.userId,
      actorName: session.displayName || session.username,
      ctx,
    });

    if (!updated) {
      return { success: false, message: "Conversation session not found." };
    }

    revalidatePath("/live-chat");
    return {
      success: true,
      data: updated,
      message: "Conversation transferred successfully.",
    };
  } catch (error) {
    const err = error as Error;
    return {
      success: false,
      message: err.message || "Failed to transfer conversation.",
    };
  }
}

export async function sendFollowUpAction(
  sessionId: string
): Promise<ConversationActionResponse<MessageDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Please sign in." };
  }

  const ctx = await getSessionActorContext(session.userId);
  if (!ctx.canReply && !ctx.canResolve) {
    return {
      success: false,
      message: "Forbidden. You do not have permission to send follow-up messages.",
    };
  }

  try {
    const sysMsg = await conversationService.sendFollowUp({
      sessionId,
      agentId: session.userId,
      agentName: session.displayName || session.username || "Agent",
      ctx,
    });
    return {
      success: true,
      message: "Follow-up WhatsApp message sent.",
      data: sysMsg,
    };
  } catch (error) {
    const err = error as Error;
    return {
      success: false,
      message: err.message || "Failed to send follow-up message.",
    };
  }
}

export async function listMyConversationGroupsAction(): Promise<
  ConversationActionResponse<ConversationGroupStateDTO>
> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Please sign in." };
  }

  const ctx = await getSessionActorContext(session.userId);
  if (!ctx.canRead && !ctx.canReadAll) {
    return { success: false, message: "Forbidden." };
  }

  try {
    const state = await conversationGroupService.listUserGroups(session.userId);
    return { success: true, data: state };
  } catch (error) {
    const err = error as Error;
    return {
      success: false,
      message: err.message || "Failed to load conversation groups.",
    };
  }
}

export async function assignConversationGroupAction(
  rawInput: unknown
): Promise<ConversationActionResponse<ConversationGroupStateDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Please sign in." };
  }

  const ctx = await getSessionActorContext(session.userId);
  if (!ctx.canRead && !ctx.canReadAll) {
    return { success: false, message: "Forbidden." };
  }

  const parsed = assignConversationGroupSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message || "Invalid group input.",
    };
  }

  try {
    const state = await conversationGroupService.assignSessionToGroup(
      parsed.data,
      ctx
    );
    return {
      success: true,
      message:
        parsed.data.mode === "remove"
          ? "Removed from group."
          : "Conversation added to group.",
      data: state,
    };
  } catch (error) {
    const err = error as Error;
    return {
      success: false,
      message: err.message || "Failed to update conversation group.",
    };
  }
}

export async function listAgentsForTransferAction(): Promise<
  ConversationActionResponse<
    { id: number; name: string; displayName?: string | null; username: string; specialization: string | null }[]
  >
> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Please sign in." };
  }

  const allowed = await hasAnyPermission(session.userId, [
    PERMISSIONS.CONVERSATIONS_REPLY,
    PERMISSIONS.CONVERSATIONS_RESOLVE,
  ]);
  if (!allowed) {
    return { success: false, message: "Forbidden." };
  }

  try {
    const users = await conversationService.listTransferableAgents();
    return { success: true, data: users };
  } catch (error) {
    const err = error as Error;
    return {
      success: false,
      message: err.message || "Failed to load agents list.",
    };
  }
}
