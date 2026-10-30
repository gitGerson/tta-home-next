import { importPKCS8, SignJWT } from "jose";
import ky from "ky";
import { env } from "@/lib/env";
import { googleOAuthTokenResponseSchema } from "./schemas";

const GOOGLE_OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token";
const FCM_MESSAGING_SCOPE = "https://www.googleapis.com/auth/firebase.messaging";

let cachedAccessToken: { token: string; expiresAtMs: number } | null = null;

export function isFirebaseServerConfigured(): boolean {
  return Boolean(
    env.FIREBASE_PROJECT_ID?.trim() &&
      env.FIREBASE_CLIENT_EMAIL?.trim() &&
      env.FIREBASE_PRIVATE_KEY?.trim()
  );
}

export function normalizeFirebasePrivateKey(raw: string): string {
  return raw
    .trim()
    .replace(/,+$/, "")
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/\\n/g, "\n")
    .trim();
}

/**
 * Generates and caches a short-lived Google OAuth2 access token for FCM HTTP v1
 * using the configured Service Account credentials.
 */
export async function getFirebaseAccessToken(): Promise<string> {
  const nowMs = Date.now();
  if (cachedAccessToken && cachedAccessToken.expiresAtMs - 60_000 > nowMs) {
    return cachedAccessToken.token;
  }

  const clientEmail = env.FIREBASE_CLIENT_EMAIL
    .trim()
    .replace(/,+$/, "")
    .replace(/^["']|["']$/g, "")
    .trim();
  const privateKeyPem = normalizeFirebasePrivateKey(env.FIREBASE_PRIVATE_KEY);

  const privateKey = await importPKCS8(privateKeyPem, "RS256");
  const nowSec = Math.floor(nowMs / 1000);

  const assertion = await new SignJWT({
    scope: FCM_MESSAGING_SCOPE,
  })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(clientEmail)
    .setSubject(clientEmail)
    .setAudience(GOOGLE_OAUTH_TOKEN_URL)
    .setIssuedAt(nowSec)
    .setExpirationTime(nowSec + 3600)
    .sign(privateKey);

  const formBody = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion,
  });

  const raw = await ky
    .post(GOOGLE_OAUTH_TOKEN_URL, {
      body: formBody,
      timeout: 8000,
      retry: { limit: 1, methods: ["post"] },
    })
    .json();

  const parsed = googleOAuthTokenResponseSchema.parse(raw);
  cachedAccessToken = {
    token: parsed.access_token,
    expiresAtMs: nowMs + parsed.expires_in * 1000,
  };

  return parsed.access_token;
}

export function clearFirebaseTokenCache(): void {
  cachedAccessToken = null;
}

