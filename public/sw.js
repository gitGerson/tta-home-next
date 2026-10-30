/* eslint-disable no-restricted-globals */
/**
 * Tong Tji CRM — Unified Agent PWA & FCM Push Notification Service Worker
 */

const SW_VERSION = "ttacrm-sw-v1";
const DEFAULT_ICON = "/favicon/android-chrome-192x192.png";
const DEFAULT_BADGE = "/favicon/favicon-32x32.png";
const DEFAULT_DEEPLINK = "/live-chat";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

/**
 * Normalize push payload from either FCM HTTP v1 / WebPush or direct Service Worker message
 */
function parsePushPayload(raw) {
  const fallback = {
    title: "Tong Tji CRM",
    body: "Ada pembaruan percakapan pelanggan baru.",
    deepLink: DEFAULT_DEEPLINK,
    tag: `ttacrm-${Date.now()}`,
  };

  if (!raw || typeof raw !== "object") {
    return fallback;
  }

  const notification = raw.notification || {};
  const data = raw.data || {};
  const fcmOptions = (raw.fcmOptions || raw.fcm_options) || {};

  const title =
    notification.title ||
    data.title ||
    raw.title ||
    fallback.title;
  const body =
    notification.body ||
    data.body ||
    raw.body ||
    fallback.body;
  const deepLink =
    data.deepLink ||
    fcmOptions.link ||
    raw.deepLink ||
    DEFAULT_DEEPLINK;
  const sessionId = data.sessionId || raw.sessionId || "";
  const messageId = data.messageId || raw.messageId || "";
  const tag =
    raw.tag ||
    (sessionId && messageId
      ? `ttacrm-${sessionId}-${messageId}`
      : sessionId
      ? `ttacrm-session-${sessionId}`
      : fallback.tag);

  return {
    title,
    body,
    deepLink,
    tag,
    data: {
      ...data,
      deepLink,
    },
  };
}

self.addEventListener("push", (event) => {
  let payload = null;
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = {
        title: "Tong Tji CRM",
        body: event.data.text(),
      };
    }
  }

  const normalized = parsePushPayload(payload);
  event.waitUntil(
    self.registration.showNotification(normalized.title, {
      body: normalized.body,
      icon: DEFAULT_ICON,
      badge: DEFAULT_BADGE,
      tag: normalized.tag,
      renotify: true,
      data: normalized.data,
    })
  );
});

/**
 * Also allow the foreground/background WebSocket client to ask the Service Worker
 * to display a native OS notification with deep-link support.
 */
self.addEventListener("message", (event) => {
  const msg = event.data;
  if (!msg || msg.type !== "SHOW_NOTIFICATION") return;

  const normalized = parsePushPayload(msg.payload);
  event.waitUntil(
    self.registration.showNotification(normalized.title, {
      body: normalized.body,
      icon: DEFAULT_ICON,
      badge: DEFAULT_BADGE,
      tag: normalized.tag,
      renotify: true,
      data: normalized.data,
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetPath =
    (event.notification.data && event.notification.data.deepLink) ||
    DEFAULT_DEEPLINK;
  const targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url.startsWith(self.location.origin) && "focus" in client) {
            client.postMessage({
              type: "NOTIFICATION_DEEP_LINK",
              deepLink: targetPath,
            });
            if ("navigate" in client) {
              return client.navigate(targetUrl).then((c) => (c ? c.focus() : null));
            }
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return null;
      })
  );
});

