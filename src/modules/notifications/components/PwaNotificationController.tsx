"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Bell, BellOff, Download, Loader2 } from "lucide-react";
import { Flex, Text, Tooltip } from "@radix-ui/themes";
import { realtimeClient } from "@/realtime/client";
import {
  registerDeviceTokenAction,
  unregisterDeviceTokenAction,
  sendTestPushNotificationAction,
} from "../actions";

const STORAGE_TOKEN_KEY = "ttacrm_pwa_device_token_v1";
const STORAGE_ENABLED_KEY = "ttacrm_pwa_notifications_enabled_v1";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface RealtimeNotificationPayload {
  title?: string;
  body?: string;
  deepLink?: string;
  metadata?: Record<string, unknown>;
}

function getOrCreateLocalDeviceToken(): string {
  if (typeof window === "undefined") return "";
  const existing = window.localStorage.getItem(STORAGE_TOKEN_KEY);
  if (existing && existing.length >= 12) {
    return existing;
  }
  const randomPart =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  const token = `ttacrm-pwa:${randomPart}`;
  window.localStorage.setItem(STORAGE_TOKEN_KEY, token);
  return token;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function resolvePushToken(
  swReg: ServiceWorkerRegistration | null
): Promise<string> {
  const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY?.trim();
  if (swReg && "pushManager" in swReg && vapidKey) {
    try {
      const existingSub = await swReg.pushManager.getSubscription();
      if (existingSub) {
        return JSON.stringify(existingSub.toJSON());
      }
      const sub = await swReg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey) as BufferSource,
      });
      return JSON.stringify(sub.toJSON());
    } catch {
      // Fallback to local device token if VAPID subscription fails
    }
  }
  return getOrCreateLocalDeviceToken();
}

export function PwaNotificationController({
  collapsed,
  userId,
}: {
  collapsed: boolean;
  userId?: number | null;
}) {
  const router = useRouter();
  const [swRegistration, setSwRegistration] =
    useState<ServiceWorkerRegistration | null>(null);
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [isEnabled, setIsEnabled] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);

  const easeCurve = "cubic-bezier(0.4, 0, 0.2, 1)";
  const transitionDuration = "0.2s";

  // 1. Register Service Worker & check initial Notification state
  useEffect(() => {
    if (typeof window === "undefined") return;

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((window.navigator as unknown as { standalone?: boolean }).standalone);
    setIsStandalone(standalone);

    if ("Notification" in window) {
      setPermission(Notification.permission);
      const savedEnabled =
        window.localStorage.getItem(STORAGE_ENABLED_KEY) === "true";
      if (Notification.permission === "granted" && savedEnabled) {
        setIsEnabled(true);
      }
    }

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .then((reg) => {
          setSwRegistration(reg);
          // Re-sync active token silently if already enabled
          if (
            "Notification" in window &&
            Notification.permission === "granted" &&
            window.localStorage.getItem(STORAGE_ENABLED_KEY) === "true"
          ) {
            void resolvePushToken(reg).then((token) => {
              if (!token) return;
              window.localStorage.setItem(STORAGE_TOKEN_KEY, token);
              void registerDeviceTokenAction({
                token,
                platform: standalone ? "pwa" : "web",
                userAgent: navigator.userAgent.slice(0, 480),
              });
            });
          }
        })
        .catch((err) => {
          console.warn("[PWA] Service worker registration failed:", err);
        });

      const handleSwMessage = (event: MessageEvent) => {
        const data = event.data;
        if (data && data.type === "NOTIFICATION_DEEP_LINK" && data.deepLink) {
          router.push(String(data.deepLink));
        }
      };

      navigator.serviceWorker.addEventListener("message", handleSwMessage);
      return () => {
        navigator.serviceWorker.removeEventListener("message", handleSwMessage);
      };
    }
  }, [router]);

  // 2. Capture `beforeinstallprompt` for 1-click Agent PWA installation
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setInstallPrompt(null);
      setIsStandalone(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  // 3. Display OS Notification via Service Worker when a real-time `notification.created` arrives
  const triggerBrowserNotification = useCallback(
    async (payload: RealtimeNotificationPayload) => {
      if (typeof window === "undefined" || !("Notification" in window)) return;
      if (Notification.permission !== "granted") return;

      const title = payload.title || "Tong Tji CRM";
      const body = payload.body || "Ada pembaruan percakapan baru.";
      const deepLink = payload.deepLink || "/live-chat";
      const meta = payload.metadata || {};
      const tag =
        meta.sessionId && meta.messageId
          ? `ttacrm-${String(meta.sessionId)}-${String(meta.messageId)}`
          : meta.sessionId
          ? `ttacrm-session-${String(meta.sessionId)}`
          : `ttacrm-${Date.now()}`;

      try {
        const reg =
          swRegistration ||
          ("serviceWorker" in navigator
            ? await navigator.serviceWorker.getRegistration()
            : undefined);

        if (reg && "showNotification" in reg) {
          await reg.showNotification(title, {
            body,
            icon: "/favicon/android-chrome-192x192.png",
            badge: "/favicon/favicon-32x32.png",
            tag,
            data: {
              ...meta,
              deepLink,
            },
          });
          return;
        }
      } catch {
        // Fallback to standard Notification API below
      }

      try {
        const notif = new Notification(title, {
          body,
          icon: "/favicon/android-chrome-192x192.png",
          tag,
        });
        notif.onclick = () => {
          window.focus();
          router.push(deepLink);
          notif.close();
        };
      } catch {
        // Ignore fallback error
      }
    },
    [router, swRegistration]
  );

  useEffect(() => {
    if (!userId || !isEnabled) return;

    const scope = `user:${userId}`;
    const unsubscribe = realtimeClient.subscribe<RealtimeNotificationPayload>(
      scope,
      (event) => {
        if (event.type === "notification.created" && event.payload) {
          void triggerBrowserNotification(event.payload);
        }
      }
    );

    return () => {
      unsubscribe();
    };
  }, [userId, isEnabled, triggerBrowserNotification]);

  const handleToggleNotifications = async () => {
    if (isBusy || typeof window === "undefined") return;
    if (!("Notification" in window)) {
      return;
    }

    setIsBusy(true);
    try {
      if (isEnabled) {
        const token = window.localStorage.getItem(STORAGE_TOKEN_KEY);
        if (token) {
          await unregisterDeviceTokenAction({ token });
        }
        window.localStorage.setItem(STORAGE_ENABLED_KEY, "false");
        setIsEnabled(false);
        return;
      }

      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== "granted") {
        return;
      }

      const token = await resolvePushToken(swRegistration);
      window.localStorage.setItem(STORAGE_TOKEN_KEY, token);
      window.localStorage.setItem(STORAGE_ENABLED_KEY, "true");

      const regRes = await registerDeviceTokenAction({
        token,
        platform: isStandalone ? "pwa" : "web",
        userAgent: navigator.userAgent.slice(0, 480),
      });

      if (regRes.success) {
        setIsEnabled(true);
        await triggerBrowserNotification({
          title: "Tong Tji CRM — Notifikasi Aktif",
          body: "Perangkat Anda siap menerima notifikasi chat pelanggan di Windows.",
          deepLink: "/live-chat",
          metadata: { kind: "test_notification" },
        });
        void sendTestPushNotificationAction();
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setInstallPrompt(null);
    }
  };

  const notifLabel =
    permission === "denied"
      ? "Notifikasi Diblokir"
      : isEnabled
      ? "Notifikasi Aktif"
      : "Aktifkan Notifikasi";

  return (
    <Flex direction="column" gap="1" style={{ width: "100%" }}>
      {installPrompt && !isStandalone && (
        <Tooltip
          content="Install Tong Tji CRM App (PWA)"
          side="right"
          sideOffset={10}
        >
          <button
            type="button"
            onClick={() => void handleInstallPwa()}
            aria-label="Install Tong Tji CRM App"
            style={{
              width: "100%",
              height: "36px",
              display: "flex",
              alignItems: "center",
              borderRadius: "var(--radius-3)",
              border: "1px solid var(--green-a5)",
              backgroundColor: "var(--green-a2)",
              color: "var(--green-11)",
              cursor: "pointer",
              transition: "background-color 0.15s ease, color 0.15s ease",
              overflow: "hidden",
              whiteSpace: "nowrap",
              padding: 0,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: "40px",
                height: "36px",
                flexShrink: 0,
              }}
            >
              <Download size={16} style={{ flexShrink: 0 }} />
            </div>
            <span
              style={{
                opacity: collapsed ? 0 : 1,
                maxWidth: collapsed ? 0 : "160px",
                transform: collapsed ? "translateX(-6px)" : "translateX(0)",
                transition: `opacity 0.2s ease, transform ${transitionDuration} ${easeCurve}`,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                pointerEvents: collapsed ? "none" : "auto",
              }}
            >
              <Text size="2" weight="medium">
                Install App
              </Text>
            </span>
          </button>
        </Tooltip>
      )}

      <Tooltip
        content={
          permission === "denied"
            ? "Izin notifikasi diblokir di pengaturan browser"
            : isEnabled
            ? "Push Notifications Aktif (Klik untuk menonaktifkan)"
            : "Aktifkan Push Notifications untuk chat baru"
        }
        side="right"
        sideOffset={10}
      >
        <button
          type="button"
          onClick={() => void handleToggleNotifications()}
          disabled={isBusy || permission === "denied"}
          aria-label={notifLabel}
          style={{
            width: "100%",
            height: "38px",
            display: "flex",
            alignItems: "center",
            borderRadius: "var(--radius-3)",
            border: "none",
            backgroundColor: isEnabled ? "var(--green-a2)" : "transparent",
            color:
              permission === "denied"
                ? "var(--gray-8)"
                : isEnabled
                ? "var(--green-11)"
                : "var(--gray-11)",
            cursor:
              isBusy || permission === "denied" ? "not-allowed" : "pointer",
            transition: "background-color 0.15s ease, color 0.15s ease",
            overflow: "hidden",
            whiteSpace: "nowrap",
            padding: 0,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: "40px",
              height: "38px",
              flexShrink: 0,
              position: "relative",
            }}
          >
            {isBusy ? (
              <Loader2 size={17} className="animate-spin" />
            ) : isEnabled ? (
              <Bell size={17} style={{ flexShrink: 0 }} />
            ) : (
              <BellOff size={17} style={{ flexShrink: 0 }} />
            )}
            {isEnabled && (
              <span
                style={{
                  position: "absolute",
                  top: "8px",
                  right: "9px",
                  width: "7px",
                  height: "7px",
                  borderRadius: "50%",
                  backgroundColor: "#15803d",
                  border: "1.5px solid var(--color-surface)",
                }}
              />
            )}
          </div>

          <span
            style={{
              opacity: collapsed ? 0 : 1,
              maxWidth: collapsed ? 0 : "160px",
              transform: collapsed ? "translateX(-6px)" : "translateX(0)",
              transition: `opacity 0.2s ease, transform ${transitionDuration} ${easeCurve}`,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              pointerEvents: collapsed ? "none" : "auto",
            }}
          >
            <Text size="2" weight="medium">
              {notifLabel}
            </Text>
          </span>
        </button>
      </Tooltip>
    </Flex>
  );
}
