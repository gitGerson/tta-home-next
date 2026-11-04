"use server";

import { turnstileService } from "./services/turnstile.service";

export async function getTurnstileConfigAction(): Promise<{
  enabled: boolean;
  siteKey: string;
}> {
  const siteKey = turnstileService.getSiteKey();
  return {
    enabled: Boolean(siteKey),
    siteKey: siteKey || "1x00000000000000000000AA", // fallback to Cloudflare testing always-pass sitekey
  };
}

export async function verifyTurnstileTokenAction(token: string): Promise<{
  success: boolean;
  message?: string;
}> {
  const result = await turnstileService.verifyToken(token);
  return {
    success: result.success,
    message: result.message,
  };
}

