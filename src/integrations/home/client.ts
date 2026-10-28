import ky, { type KyInstance } from "ky";
import { env } from "@/lib/env";

export function getHomeBaseUrl(): string {
  const url = process.env.HOME_API_BASE_URL || (env as Record<string, unknown>).HOME_API_BASE_URL;
  return typeof url === "string" && url.trim().length > 0
    ? url.trim().replace(/\/+$/, "")
    : "https://api-home.tongtji.internal";
}

export function getHomeApiKey(): string {
  const key = process.env.HOME_API_KEY || (env as Record<string, unknown>).HOME_API_KEY;
  return typeof key === "string" ? key.trim() : "";
}

export function createHomeClient(timeoutMs = 12000): KyInstance {
  const prefix = getHomeBaseUrl();
  const apiKey = getHomeApiKey();

  return ky.create({
    prefix,
    timeout: timeoutMs,
    retry: {
      limit: 1,
      methods: ["get"],
      statusCodes: [408, 502, 503, 504],
    },
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
    },
  });
}
