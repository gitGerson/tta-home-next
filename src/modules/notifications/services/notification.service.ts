import { sendFcmMulticast } from "@/integrations/firebase/adapter";
import { isFirebaseServerConfigured } from "@/integrations/firebase/client";
import { publishRealtimeEvent } from "@/realtime/publisher";
import { notificationRepository } from "../repositories/notification.repository";
import {
  dispatchNotificationPayloadSchema,
  registerDeviceTokenSchema,
  unregisterDeviceTokenSchema,
  type DispatchNotificationPayload,
  type RegisterDeviceTokenInput,
  type UnregisterDeviceTokenInput,
} from "../schemas/notification.schema";

export interface NotificationServiceDeps {
  repo?: typeof notificationRepository;
  sendFcm?: typeof sendFcmMulticast;
  publishRealtime?: typeof publishRealtimeEvent;
  isFirebaseConfigured?: () => boolean;
}

export interface DispatchNotificationResult {
  recipientUserId: number;
  title: string;
  activeTokenCount: number;
  fcmSentCount: number;
  deactivatedTokenCount: number;
  realtimePublished: boolean;
}

export const notificationService = {
  async registerDeviceToken(
    userId: number,
    rawInput: RegisterDeviceTokenInput,
    deps: NotificationServiceDeps = {}
  ) {
    const repo = deps.repo ?? notificationRepository;
    const input = registerDeviceTokenSchema.parse(rawInput);

    const record = await repo.upsertDeviceToken({
      userId,
      token: input.token,
      platform: input.platform,
      userAgent: input.userAgent,
    });

    const activeCount = await repo.countActiveTokensForUser(userId);
    return {
      id: record.id,
      token: record.token,
      platform: record.platform,
      isActive: record.isActive,
      activeDeviceCount: activeCount,
    };
  },

  async unregisterDeviceToken(
    userId: number,
    rawInput: UnregisterDeviceTokenInput,
    deps: NotificationServiceDeps = {}
  ) {
    const repo = deps.repo ?? notificationRepository;
    const input = unregisterDeviceTokenSchema.parse(rawInput);
    const res = await repo.deactivateTokenForUser(userId, input.token);
    const activeCount = await repo.countActiveTokensForUser(userId);
    return {
      deactivated: res.count > 0,
      activeDeviceCount: activeCount,
    };
  },

  async getUserNotificationStatus(
    userId: number,
    deps: NotificationServiceDeps = {}
  ) {
    const repo = deps.repo ?? notificationRepository;
    const checkFcm = deps.isFirebaseConfigured ?? isFirebaseServerConfigured;
    const activeTokens = await repo.findActiveTokensByUserId(userId);

    return {
      userId,
      fcmServerConfigured: checkFcm(),
      activeDeviceCount: activeTokens.length,
      devices: activeTokens.map((d) => ({
        id: d.id,
        platform: d.platform,
        userAgent: d.userAgent,
        lastSeenAt: d.lastSeenAt.toISOString(),
      })),
    };
  },

  /**
   * Dispatches a push notification to all active DeviceTokens of a recipient user
   * via Firebase Cloud Messaging HTTP v1 AND publishes a real-time WebSocket
   * notification event on `user:${recipientUserId}` so the Agent PWA Service Worker
   * can surface OS notifications immediately even in local/dev environments.
   */
  async dispatchPushToUser(
    rawPayload: DispatchNotificationPayload,
    deps: NotificationServiceDeps = {}
  ): Promise<DispatchNotificationResult> {
    const repo = deps.repo ?? notificationRepository;
    const sendFcm = deps.sendFcm ?? sendFcmMulticast;
    const publishRealtime = deps.publishRealtime ?? publishRealtimeEvent;

    const payload = dispatchNotificationPayloadSchema.parse(rawPayload);
    const activeDevices = await repo.findActiveTokensByUserId(
      payload.recipientUserId
    );
    const tokenStrings = activeDevices.map((d) => d.token);

    const stringMetadata: Record<string, string> = {};
    if (payload.metadata) {
      for (const [k, v] of Object.entries(payload.metadata)) {
        if (v !== undefined && v !== null) {
          stringMetadata[k] = String(v);
        }
      }
    }

    const fcmResult = await sendFcm(tokenStrings, {
      title: payload.title,
      body: payload.body,
      deepLink: payload.deepLink ?? "/live-chat",
      metadata: stringMetadata,
    });

    let deactivatedTokenCount = 0;
    if (fcmResult.unregisteredTokens.length > 0) {
      const deactivated = await repo.deactivateTokensBatch(
        fcmResult.unregisteredTokens
      );
      deactivatedTokenCount = deactivated.count;
    }

    // Publish real-time notification event to `user:{recipientUserId}` scope
    // so open/backgrounded Agent PWA windows trigger Service Worker notifications
    let realtimePublished = false;
    try {
      await publishRealtime({
        type: "notification.created",
        scope: `user:${payload.recipientUserId}`,
        entityId: String(payload.recipientUserId),
        payload: {
          title: payload.title,
          body: payload.body,
          deepLink: payload.deepLink ?? "/live-chat",
          metadata: payload.metadata ?? {},
          sentAt: new Date().toISOString(),
        },
      });
      realtimePublished = true;
    } catch (err) {
      console.warn(
        "[NotificationService] Failed to publish realtime notification event:",
        err
      );
    }

    return {
      recipientUserId: payload.recipientUserId,
      title: payload.title,
      activeTokenCount: tokenStrings.length,
      fcmSentCount: fcmResult.sentCount,
      deactivatedTokenCount,
      realtimePublished,
    };
  },
};

