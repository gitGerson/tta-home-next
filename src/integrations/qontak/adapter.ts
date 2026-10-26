import { env } from "@/lib/env";
import {
  createQontakClient,
  getQontakAccessToken,
  QontakAdapterError,
  redactSensitiveData,
} from "./client";
import { sendMessagePayloadSchema, whatsappChannelSchema } from "./schemas";
import type {
  SendMessagePayload,
  SendMessageResult,
  WebhookRegistrationResult,
} from "./types";

export function buildWebhookCallbackUrls(overrideBaseUrl?: string): {
  signedUrl: string;
  redactedUrl: string;
  isHttps: boolean;
} {
  const rawBase = (overrideBaseUrl || env.APP_URL || "http://localhost:3000")
    .trim()
    .replace(/\/+$/, "");

  let parsed: URL;
  try {
    parsed = new URL(`${rawBase}/api/webhooks/qontak`);
  } catch {
    throw new QontakAdapterError("Invalid APP_URL configuration for webhook callback.", 400);
  }

  const isHttps = parsed.protocol === "https:";
  const redactedUrl = parsed.toString();

  const webhookToken = env.QONTAK_WEBHOOK_TOKEN?.trim();
  if (webhookToken) {
    parsed.searchParams.set("token", webhookToken);
  }

  return {
    signedUrl: parsed.toString(),
    redactedUrl,
    isHttps,
  };
}

export async function checkAndRegisterQontakWebhook(
  overrideBaseUrl?: string,
  timeoutMs = 10000
): Promise<WebhookRegistrationResult> {
  const accessToken = getQontakAccessToken();
  const webhookToken = env.QONTAK_WEBHOOK_TOKEN?.trim();
  const { signedUrl, redactedUrl, isHttps } = buildWebhookCallbackUrls(overrideBaseUrl);

  if (!isHttps) {
    return {
      registered: false,
      messageInteractionDisabled: false,
      roomInteractionRegistered: false,
      httpCode: 400,
      callbackUrl: redactedUrl,
      error: `Public HTTPS APP_URL is required by Mekari Qontak to register a webhook (current: ${redactedUrl}). Set APP_URL to your HTTPS domain or tunnel URL.`,
    };
  }

  const client = createQontakClient(timeoutMs);

  // Step 1: Disable individual message interactions so only room_created triggers
  let msgResponse: Response;
  try {
    msgResponse = await client.put("v1/message_interactions", {
      json: {
        url: signedUrl,
        receive_message_from_customer: false,
        receive_message_from_agent: false,
        broadcast_log_status: false,
        status_message: false,
      },
    });
  } catch (err) {
    const isTimeout = err instanceof Error && ["TimeoutError", "AbortError"].includes(err.name);
    throw new QontakAdapterError(
      isTimeout
        ? "Qontak API request timed out while configuring message_interactions."
        : "Unable to reach Mekari Qontak API.",
      isTimeout ? 504 : 502
    );
  }

  const msgBodyRaw = await msgResponse.json().catch(() => null);
  const msgData =
    msgBodyRaw && typeof msgBodyRaw === "object" && !Array.isArray(msgBodyRaw)
      ? redactSensitiveData(msgBodyRaw as Record<string, unknown>, [accessToken, webhookToken])
      : { raw: "Invalid JSON response" };

  const msgSuccess = msgResponse.ok && msgData.status === "success";
  if (!msgSuccess) {
    return {
      registered: false,
      messageInteractionDisabled: false,
      roomInteractionRegistered: false,
      httpCode: msgResponse.status,
      callbackUrl: redactedUrl,
      error:
        typeof msgData.message === "string"
          ? msgData.message
          : `Qontak rejected message_interactions update (HTTP ${msgResponse.status}).`,
      responseBody: msgData,
    };
  }

  // Step 2: Enable room_interactions (room_created & room_resolved)
  let roomResponse: Response;
  try {
    roomResponse = await client.put("v1/room_interactions", {
      json: {
        url: signedUrl,
        room_created: true,
        room_resolved: true,
      },
    });
  } catch (err) {
    const isTimeout = err instanceof Error && ["TimeoutError", "AbortError"].includes(err.name);
    return {
      registered: false,
      messageInteractionDisabled: true,
      roomInteractionRegistered: false,
      httpCode: isTimeout ? 504 : 502,
      callbackUrl: redactedUrl,
      error:
        "Message events were disabled, but room_interactions registration timed out or failed to connect.",
    };
  }

  const roomBodyRaw = await roomResponse.json().catch(() => null);
  const roomData =
    roomBodyRaw && typeof roomBodyRaw === "object" && !Array.isArray(roomBodyRaw)
      ? redactSensitiveData(roomBodyRaw as Record<string, unknown>, [accessToken, webhookToken])
      : { raw: "Invalid JSON response" };

  const roomSuccess = roomResponse.ok && roomData.status === "success";

  return {
    registered: roomSuccess,
    messageInteractionDisabled: true,
    roomInteractionRegistered: roomSuccess,
    httpCode: roomResponse.status,
    callbackUrl: redactedUrl,
    error: roomSuccess
      ? undefined
      : typeof roomData.message === "string"
        ? roomData.message
        : `Room interaction webhook failed (HTTP ${roomResponse.status}).`,
    responseBody: roomData,
  };
}

export async function sendWhatsAppOpeningMessage(
  payload: SendMessagePayload,
  channel: string,
  timeoutMs = 10000
): Promise<SendMessageResult> {
  const parsedChannel = whatsappChannelSchema.safeParse(channel);
  if (!parsedChannel.success) {
    return {
      status: "failed",
      httpCode: 400,
      detail: `Unsupported WhatsApp channel type: ${channel}`,
    };
  }

  const endpoint = parsedChannel.data === "wa_cloud" ? "wa_cloud" : "whatsapp";

  const parsedPayload = sendMessagePayloadSchema.safeParse(payload);
  if (!parsedPayload.success) {
    return {
      status: "failed",
      httpCode: 400,
      detail: "Invalid outgoing WhatsApp message payload.",
    };
  }

  let client: ReturnType<typeof createQontakClient>;
  try {
    client = createQontakClient(timeoutMs);
  } catch (err) {
    return {
      status: "failed",
      httpCode: 503,
      detail: err instanceof Error ? err.message : "Missing Qontak access token.",
    };
  }

  const form = new FormData();
  form.set("room_id", parsedPayload.data.room_id);
  form.set("type", parsedPayload.data.type);
  form.set("text", parsedPayload.data.text);

  try {
    const response = await client.post(`v1/messages/${endpoint}`, {
      body: form,
    });

    const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    const isObject = Boolean(data && typeof data === "object" && !Array.isArray(data));
    const innerData =
      isObject && data?.data && typeof data.data === "object"
        ? (data.data as Record<string, unknown>)
        : null;
    const messageId =
      typeof innerData?.id === "string" && innerData.id.trim().length > 0
        ? innerData.id.trim()
        : undefined;

    const accepted = response.ok && data?.status === "success" && Boolean(messageId);

    const status = accepted
      ? ("accepted" as const)
      : !isObject || response.ok || response.status >= 500
        ? ("unknown" as const)
        : ("failed" as const);

    return {
      status,
      httpCode: response.status,
      messageId,
      detail: accepted
        ? `Message accepted by Qontak (HTTP ${response.status}).`
        : `Send message returned ${status} (HTTP ${response.status}).`,
    };
  } catch {
    return {
      status: "unknown",
      httpCode: 0,
      detail: "Network or timeout error while calling Qontak Send Message API.",
    };
  }
}

