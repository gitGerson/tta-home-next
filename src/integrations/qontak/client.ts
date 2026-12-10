import crypto from "node:crypto";
import ky from "ky";
import { env } from "@/lib/env";

export class QontakAdapterError extends Error {
  readonly status: number;
  constructor(message: string, status: number = 500) {
    super(message);
    this.name = "QontakAdapterError";
    this.status = status;
  }
}

export type QontakAuthConfig =
  | { mode: "hmac"; clientId: string; clientSecret: string }
  | { mode: "bearer"; token: string };

function readHmacCredentials(): { clientId: string; clientSecret: string } {
  const clientId = (process.env.QONTAK_CLIENT_ID ?? env.QONTAK_CLIENT_ID ?? "").trim();
  const clientSecret = (process.env.QONTAK_CLIENT_SECRET ?? env.QONTAK_CLIENT_SECRET ?? "").trim();
  return { clientId, clientSecret };
}

function readLegacyBearerToken(): string {
  return (
    process.env.QONTAK_ACCESS_TOKEN ??
    process.env.QONTAK_API_TOKEN ??
    env.QONTAK_ACCESS_TOKEN ??
    env.QONTAK_API_TOKEN ??
    ""
  ).trim();
}

export function isQontakConfigured(): boolean {
  const { clientId, clientSecret } = readHmacCredentials();
  if (clientId && clientSecret) return true;
  return Boolean(readLegacyBearerToken());
}

export function getQontakAuthConfig(): QontakAuthConfig {
  const { clientId, clientSecret } = readHmacCredentials();
  if (clientId && clientSecret) {
    return { mode: "hmac", clientId, clientSecret };
  }

  const token = readLegacyBearerToken();
  if (token) {
    return { mode: "bearer", token };
  }

  throw new QontakAdapterError(
    "Qontak API credentials (QONTAK_CLIENT_ID / QONTAK_CLIENT_SECRET or QONTAK_ACCESS_TOKEN) are not configured in the server environment.",
    503
  );
}

export function getQontakSecretValues(): string[] {
  const { clientId, clientSecret } = readHmacCredentials();
  const token = readLegacyBearerToken();
  return [clientSecret, clientId, token].filter((v) => v.length > 0);
}

export function getQontakBaseUrl(): string {
  const raw = (
    process.env.QONTAK_API_BASE_URL ||
    env.QONTAK_API_BASE_URL ||
    "https://api.mekari.com/qontak/chat"
  ).trim();
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new QontakAdapterError("Invalid QONTAK_API_BASE_URL configuration.", 500);
  }

  const isLocalMock =
    parsed.protocol === "http:" &&
    ["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname);

  if (
    (!isLocalMock && parsed.protocol !== "https:") ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash
  ) {
    throw new QontakAdapterError(
      "QONTAK_API_BASE_URL must be HTTPS (or localhost for local mocking) without credentials or query params.",
      500
    );
  }

  return parsed.toString().replace(/\/+$/, "");
}

/**
 * Build authentication headers for a Qontak API request.
 * Uses Mekari API Gateway HMAC-SHA256 when QONTAK_CLIENT_ID/QONTAK_CLIENT_SECRET
 * are set, falling back to legacy Bearer token auth.
 */
export function buildQontakAuthHeaders(
  method: string,
  fullUrl: string,
  now: Date = new Date()
): Record<string, string> {
  const auth = getQontakAuthConfig();
  if (auth.mode === "bearer") {
    return { Authorization: `Bearer ${auth.token}` };
  }

  const dateHeader = now.toUTCString();
  const parsed = new URL(fullUrl);
  const requestTarget = `${parsed.pathname}${parsed.search}`;
  const requestLine = `${method.toUpperCase()} ${requestTarget} HTTP/1.1`;
  const signingString = `date: ${dateHeader}\n${requestLine}`;
  const signature = crypto
    .createHmac("sha256", auth.clientSecret)
    .update(signingString)
    .digest("base64");

  return {
    Date: dateHeader,
    Authorization: `hmac username="${auth.clientId}", algorithm="hmac-sha256", headers="date request-line", signature="${signature}"`,
  };
}

export function createQontakClient(timeoutMs = 10000) {
  getQontakAuthConfig();
  const prefix = getQontakBaseUrl();

  return ky.create({
    prefix,
    timeout: timeoutMs,
    retry: {
      limit: 0, // Never auto-retry mutating requests
    },
    headers: {
      Accept: "application/json",
    },
    hooks: {
      beforeRequest: [
        ({ request }) => {
          const authHeaders = buildQontakAuthHeaders(request.method, request.url);
          for (const [k, v] of Object.entries(authHeaders)) {
            request.headers.set(k, v);
          }
        },
      ],
    },
    throwHttpErrors: false,
  });
}

export function redactSensitiveData(
  data: Record<string, unknown>,
  secrets: (string | undefined)[]
): Record<string, unknown> {
  let serialized = JSON.stringify(data);
  for (const secret of secrets) {
    if (secret && secret.trim().length > 0) {
      serialized = serialized.replaceAll(secret.trim(), "[redacted]");
    }
  }
  return JSON.parse(serialized) as Record<string, unknown>;
}
