"use server";

import { getSession } from "@/lib/auth";
import { notificationService } from "./services/notification.service";

export async function getMyNotificationStatusAction() {
  try {
    const session = await getSession();
    if (!session) {
      return { success: false, error: "Unauthorized" };
    }
    const status = await notificationService.getUserNotificationStatus(
      session.userId
    );
    return {
      success: true,
      data: status,
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to load notification status",
    };
  }
}

export async function registerDeviceTokenAction(input: {
  token: string;
  platform?: "web" | "pwa";
  userAgent?: string;
}) {
  try {
    const session = await getSession();
    if (!session) {
      return { success: false, error: "Unauthorized" };
    }

    const result = await notificationService.registerDeviceToken(session.userId, {
      token: input.token,
      platform: input.platform ?? "web",
      userAgent: input.userAgent,
    });

    return {
      success: true,
      data: result,
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to register device token",
    };
  }
}

export async function unregisterDeviceTokenAction(input: { token: string }) {
  try {
    const session = await getSession();
    if (!session) {
      return { success: false, error: "Unauthorized" };
    }

    const result = await notificationService.unregisterDeviceToken(
      session.userId,
      input
    );

    return {
      success: true,
      data: result,
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to unregister device token",
    };
  }
}

export async function sendTestPushNotificationAction() {
  try {
    const session = await getSession();
    if (!session) {
      return { success: false, error: "Unauthorized" };
    }

    const result = await notificationService.dispatchPushToUser({
      recipientUserId: session.userId,
      title: "Tong Tji CRM — Notifikasi Aktif",
      body: `Halo ${session.name || session.username}, perangkat Anda siap menerima notifikasi chat pelanggan.`,
      deepLink: "/live-chat",
      metadata: {
        kind: "test_notification",
      },
    });

    return {
      success: true,
      data: result,
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to dispatch test notification",
    };
  }
}