"use client";

import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getMessaging, getToken, isSupported } from "firebase/messaging";

export interface FirebaseClientConfig {
  apiKey: string;
  projectId: string;
  messagingSenderId: string;
  appId: string;
  vapidKey: string;
}

export function getFirebaseClientConfig(): FirebaseClientConfig | null {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() || "";
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() || "";
  const messagingSenderId =
    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim() || "";
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim() || "";
  const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY?.trim() || "";

  if (!apiKey || !projectId || !messagingSenderId || !appId || !vapidKey) {
    return null;
  }

  return {
    apiKey,
    projectId,
    messagingSenderId,
    appId,
    vapidKey,
  };
}

export function isFirebaseClientConfigured(): boolean {
  return getFirebaseClientConfig() !== null;
}

function getOrInitFirebaseApp(config: FirebaseClientConfig): FirebaseApp {
  const existing = getApps();
  if (existing.length > 0) {
    return existing[0];
  }
  return initializeApp({
    apiKey: config.apiKey,
    projectId: config.projectId,
    messagingSenderId: config.messagingSenderId,
    appId: config.appId,
  });
}

/**
 * Acquires a real Firebase Cloud Messaging (FCM) registration token for Web Push
 * using the registered `/sw.js` Service Worker when `NEXT_PUBLIC_FIREBASE_*`
 * environment variables are configured. Returns `null` if not configured or unsupported.
 */
export async function requestFcmBrowserToken(
  swRegistration: ServiceWorkerRegistration | null
): Promise<string | null> {
  const config = getFirebaseClientConfig();
  if (!config) return null;

  try {
    const supported = await isSupported();
    if (!supported) return null;

    const app = getOrInitFirebaseApp(config);
    const messaging = getMessaging(app);

    const reg =
      swRegistration ||
      ("serviceWorker" in navigator
        ? await navigator.serviceWorker.register("/sw.js", { scope: "/" })
        : undefined);

    const fcmToken = await getToken(messaging, {
      vapidKey: config.vapidKey,
      serviceWorkerRegistration: reg,
    });

    return fcmToken && fcmToken.trim().length > 0 ? fcmToken.trim() : null;
  } catch (err) {
    console.warn("[FCM Browser] Failed to obtain FCM registration token:", err);
    return null;
  }
}

