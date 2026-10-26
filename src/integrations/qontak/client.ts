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

export function getQontakAccessToken(): string {
  const token = (
    process.env.QONTAK_ACCESS_TOKEN ??
    process.env.QONTAK_API_TOKEN ??
    env.QONTAK_ACCESS_TOKEN ??
    env.QONTAK_API_TOKEN ??
    ""
  ).trim();
  if (!token) {
    throw new QontakAdapterError(
      "QONTAK_ACCESS_TOKEN is not configured in the server environment.",
      503
    );
  }
  return token;
}

export function getQontakBaseUrl(): string {
  const raw = (
    process.env.QONTAK_API_BASE_URL ||
    env.QONTAK_API_BASE_URL ||
    "https://service-chat.qontak.com/api/open"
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

export function createQontakClient(timeoutMs = 10000) {
  const token = getQontakAccessToken();
  const prefix = getQontakBaseUrl();

  return ky.create({
    prefix,
    timeout: timeoutMs,
    retry: {
      limit: 0, // Never auto-retry mutating requests
    },
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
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
