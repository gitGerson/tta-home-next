import { env } from "@/lib/env";
import {
  buildQontakAuthHeaders,
  createQontakClient,
  getQontakAuthConfig,
  getQontakBaseUrl,
  getQontakSecretValues,
  QontakAdapterError,
  redactSensitiveData,
} from "./client";
import {
  sendMessagePayloadSchema,
  sendTemplateMessagePayloadSchema,
  whatsappChannelSchema,
} from "./schemas";
import type {
  SendMessagePayload,
  SendMessageResult,
  SendTemplateMessagePayload,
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
  getQontakAuthConfig();
  const webhookToken = env.QONTAK_WEBHOOK_TOKEN?.trim();
  const secretsToRedact = [...getQontakSecretValues(), webhookToken];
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
      ? redactSensitiveData(msgBodyRaw as Record<string, unknown>, secretsToRedact)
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
      ? redactSensitiveData(roomBodyRaw as Record<string, unknown>, secretsToRedact)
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

export async function sendWhatsAppMessage(
  body: SendMessagePayload,
  channel: string,
  timeoutMs = 10000
): Promise<{
  status: "accepted" | "failed" | "unknown";
  httpCode: number;
  messageId?: string;
}> {
  getQontakAuthConfig();
  const parsedChannel = whatsappChannelSchema.safeParse(channel);
  if (!parsedChannel.success) {
    throw new QontakAdapterError("Unsupported WhatsApp channel type.", 400);
  }

  const endpoint = parsedChannel.data === "wa_cloud" ? "wa_cloud/bot" : "whatsapp";

  const parsedBody = sendMessagePayloadSchema.safeParse(body);
  if (!parsedBody.success) {
    throw new QontakAdapterError("Invalid WhatsApp message payload.", 400);
  }

  const base = getQontakBaseUrl();
  const targetUrl = `${base}/v1/messages/${endpoint}`;
  const form = new FormData();
  form.set("room_id", parsedBody.data.room_id);
  form.set("type", parsedBody.data.type);
  form.set("text", parsedBody.data.text);

  const response = await fetch(targetUrl, {
    method: "POST",
    headers: {
      ...buildQontakAuthHeaders("POST", targetUrl),
      Accept: "application/json",
    },
    body: form,
    signal: AbortSignal.timeout(timeoutMs),
    redirect: "error",
  });

  const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  const validJson = Boolean(data && typeof data === "object" && !Array.isArray(data));
  const innerData =
    validJson && data?.data && typeof data.data === "object"
      ? (data.data as Record<string, unknown>)
      : null;

  const success =
    response.ok &&
    data?.status === "success" &&
    typeof innerData?.id === "string" &&
    innerData.id.trim().length > 0;

  return {
    status: success
      ? ("accepted" as const)
      : !validJson || response.ok || response.status >= 500
        ? ("unknown" as const)
        : ("failed" as const),
    httpCode: response.status,
    messageId: success ? (innerData!.id as string) : undefined,
  };
}

export async function sendWhatsAppOpeningMessage(
  payload: SendMessagePayload,
  channel: string,
  timeoutMs = 10000
): Promise<SendMessageResult> {
  try {
    const result = await sendWhatsAppMessage(payload, channel, timeoutMs);
    return {
      ...result,
      detail:
        result.status === "accepted"
          ? `Message accepted by Qontak (HTTP ${result.httpCode}).`
          : `Send message returned ${result.status} (HTTP ${result.httpCode}).`,
    };
  } catch (err) {
    if (err instanceof QontakAdapterError) {
      return {
        status: "failed",
        httpCode: err.status,
        detail: err.message,
      };
    }
    return {
      status: "unknown",
      httpCode: 0,
      detail: "Network or timeout error while calling Qontak Send Message API.",
    };
  }
}




export async function sendWhatsAppTemplateMessage(
  payload: SendTemplateMessagePayload,
  timeoutMs = 10000
): Promise<SendMessageResult> {
  try {
    getQontakAuthConfig();
    const parsed = sendTemplateMessagePayloadSchema.safeParse(payload);
    if (!parsed.success) {
      throw new QontakAdapterError("Invalid WhatsApp template message payload.", 400);
    }

    const base = getQontakBaseUrl();
    const targetUrl = `${base}/v1/broadcasts/whatsapp/direct`;
    const response = await fetch(targetUrl, {
      method: "POST",
      headers: {
        ...buildQontakAuthHeaders("POST", targetUrl),
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        to_number: parsed.data.toNumber,
        to_name: parsed.data.toName,
        message_template_id: parsed.data.messageTemplateId,
        channel_integration_id: parsed.data.channelIntegrationId,
        language: { code: parsed.data.languageCode },
        parameters: {
          body: parsed.data.bodyParams.map((p) => ({
            key: p.key,
            value: p.value,
            value_text: p.valueText,
          })),
        },
      }),
      signal: AbortSignal.timeout(timeoutMs),
      redirect: "error",
    });

    const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    const validJson = Boolean(data && typeof data === "object" && !Array.isArray(data));
    const innerData =
      validJson && data?.data && typeof data.data === "object"
        ? (data.data as Record<string, unknown>)
        : null;

    const success = response.ok && data?.status === "success";
    const status = success
      ? ("accepted" as const)
      : !validJson || response.ok || response.status >= 500
        ? ("unknown" as const)
        : ("failed" as const);

    return {
      status,
      httpCode: response.status,
      messageId: typeof innerData?.id === "string" ? innerData.id : undefined,
      detail: success
        ? `Template message accepted by Qontak (HTTP ${response.status}).`
        : typeof data?.message === "string"
          ? data.message
          : `Template broadcast returned ${status} (HTTP ${response.status}).`,
    };
  } catch (err) {
    if (err instanceof QontakAdapterError) {
      return {
        status: "failed",
        httpCode: err.status,
        detail: err.message,
      };
    }
    return {
      status: "unknown",
      httpCode: 0,
      detail: "Network or timeout error while calling Qontak Outbound Direct API.",
    };
  }
}

export async function resolveQontakRoom(
  roomId: string,
  timeoutMs = 10000
): Promise<{
  success: boolean;
  httpCode: number;
  message?: string;
}> {
  getQontakAuthConfig();
  const base = getQontakBaseUrl();
  const targetUrl = `${base}/v1/rooms/${encodeURIComponent(roomId)}/resolve`;

  try {
    let response = await fetch(targetUrl, {
      method: "PUT",
      headers: {
        ...buildQontakAuthHeaders("PUT", targetUrl),
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(timeoutMs),
      redirect: "error",
    });

    // Fallback to POST if legacy endpoint returns 405 Method Not Allowed
    if (response.status === 405) {
      response = await fetch(targetUrl, {
        method: "POST",
        headers: {
          ...buildQontakAuthHeaders("POST", targetUrl),
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        signal: AbortSignal.timeout(timeoutMs),
        redirect: "error",
      });
    }

    const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    const success =
      response.ok && (data?.status === "success" || response.status === 200 || response.status === 204);

    return {
      success,
      httpCode: response.status,
      message:
        typeof data?.message === "string"
          ? data.message
          : success
            ? "Room resolved successfully in Qontak."
            : `Qontak returned HTTP ${response.status}`,
    };
  } catch (err) {
    const isTimeout = err instanceof Error && ["TimeoutError", "AbortError"].includes(err.name);
    return {
      success: false,
      httpCode: isTimeout ? 504 : 500,
      message: isTimeout
        ? "Timed out while contacting Qontak Resolve Room API."
        : err instanceof Error
          ? err.message
          : "Failed to connect to Qontak API.",
    };
  }
}
