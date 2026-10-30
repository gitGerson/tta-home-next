import ky, { HTTPError } from "ky";
import { env } from "@/lib/env";
import { getFirebaseAccessToken, isFirebaseServerConfigured } from "./client";
import { fcmErrorResponseSchema, fcmSendSuccessSchema } from "./schemas";
import type {
  FcmMulticastResult,
  FcmPushNotificationInput,
  FcmSingleSendResult,
} from "./types";

export const LOCAL_PWA_TOKEN_PREFIX = "ttacrm-pwa:";

export interface FirebaseSendDependencies {
  isConfigured?: () => boolean;
  getProjectId?: () => string;
  getAccessToken?: () => Promise<string>;
  sendHttp?: (
    url: string,
    accessToken: string,
    payload: unknown
  ) => Promise<{ ok: boolean; status: number; body: unknown }>;
}

const defaultDeps: Required<FirebaseSendDependencies> = {
  isConfigured: isFirebaseServerConfigured,
  getProjectId: () => env.FIREBASE_PROJECT_ID.trim(),
  getAccessToken: getFirebaseAccessToken,
  sendHttp: async (url, accessToken, payload) => {
    try {
      const json = await ky
        .post(url, {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
          json: payload,
          timeout: 8000,
          retry: { limit: 0 },
        })
        .json();
      return { ok: true, status: 200, body: json };
    } catch (err) {
      if (err instanceof HTTPError) {
        let errorBody: unknown = null;
        try {
          errorBody = await err.response.json();
        } catch {
          errorBody = null;
        }
        return {
          ok: false,
          status: err.response.status,
          body: errorBody,
        };
      }
      throw err;
    }
  },
};

function isUnregisteredFcmError(status: number, body: unknown): {
  unregistered: boolean;
  errorCode: string;
  errorMessage: string;
} {
  const parsed = fcmErrorResponseSchema.safeParse(body);
  if (!parsed.success) {
    return {
      unregistered: status === 404 || status === 410,
      errorCode: `HTTP_${status}`,
      errorMessage: `FCM returned HTTP ${status}`,
    };
  }

  const errObj = parsed.data.error;
  const detailCode = errObj.details?.find((d) => d.errorCode)?.errorCode;
  const code = detailCode || errObj.status || `HTTP_${status}`;
  const message = errObj.message || `FCM error (${code})`;

  const unregistered =
    code === "UNREGISTERED" ||
    code === "NOT_FOUND" ||
    (code === "INVALID_ARGUMENT" &&
      message.toLowerCase().includes("registration token"));

  return { unregistered, errorCode: code, errorMessage: message };
}

/**
 * Sends a web push notification to a single FCM registration token.
 */
export async function sendFcmToToken(
  token: string,
  notification: FcmPushNotificationInput,
  deps: FirebaseSendDependencies = {}
): Promise<FcmSingleSendResult> {
  const merged = { ...defaultDeps, ...deps };

  // Synthetic local PWA tokens rely on the Service Worker + WebSocket bridge
  if (token.startsWith(LOCAL_PWA_TOKEN_PREFIX) || !merged.isConfigured()) {
    return {
      token,
      status: "SKIPPED_UNCONFIGURED",
    };
  }

  try {
    const projectId = merged.getProjectId();
    const accessToken = await merged.getAccessToken();
    const endpoint = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/messages:send`;

    const dataPayload: Record<string, string> = {
      ...(notification.metadata ?? {}),
      title: notification.title,
      body: notification.body,
      deepLink: notification.deepLink ?? "/live-chat",
    };

    const requestBody = {
      message: {
        token,
        notification: {
          title: notification.title,
          body: notification.body,
        },
        data: dataPayload,
        webpush: {
          notification: {
            title: notification.title,
            body: notification.body,
            icon: "/favicon/android-chrome-192x192.png",
            badge: "/favicon/favicon-32x32.png",
          },
          fcm_options: {
            link: notification.deepLink ?? "/live-chat",
          },
        },
      },
    };

    const res = await merged.sendHttp(endpoint, accessToken, requestBody);
    if (res.ok) {
      const parsed = fcmSendSuccessSchema.safeParse(res.body);
      return {
        token,
        status: "SENT",
        messageId: parsed.success ? parsed.data.name : undefined,
      };
    }

    const { unregistered, errorCode, errorMessage } = isUnregisteredFcmError(
      res.status,
      res.body
    );

    return {
      token,
      status: unregistered ? "UNREGISTERED" : "FAILED",
      errorCode,
      errorMessage,
    };
  } catch (err) {
    return {
      token,
      status: "FAILED",
      errorCode: "TRANSPORT_ERROR",
      errorMessage: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Sends a multicast FCM push notification across all active device tokens for a user.
 */
export async function sendFcmMulticast(
  tokens: string[],
  notification: FcmPushNotificationInput,
  deps: FirebaseSendDependencies = {}
): Promise<FcmMulticastResult> {
  const merged = { ...defaultDeps, ...deps };
  const configured = merged.isConfigured();
  const uniqueTokens = Array.from(new Set(tokens.filter(Boolean)));

  if (uniqueTokens.length === 0) {
    return {
      configured,
      totalTokens: 0,
      sentCount: 0,
      unregisteredTokens: [],
      failedCount: 0,
      results: [],
    };
  }

  const results = await Promise.all(
    uniqueTokens.map((token) => sendFcmToToken(token, notification, merged))
  );

  const sentCount = results.filter((r) => r.status === "SENT").length;
  const unregisteredTokens = results
    .filter((r) => r.status === "UNREGISTERED")
    .map((r) => r.token);
  const failedCount = results.filter((r) => r.status === "FAILED").length;

  return {
    configured,
    totalTokens: uniqueTokens.length,
    sentCount,
    unregisteredTokens,
    failedCount,
    results,
  };
}

