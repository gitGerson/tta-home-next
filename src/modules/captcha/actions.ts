"use server";

import { turnstileService } from "./services/turnstile.service";

export async function getTurnstileConfigAction(): Promise<{
  enabled: boolean;
  siteKey: string;
}> {
  const siteKey = turnstileService.getSiteKey();
  return {
    enabled: Boolean(siteKey),
    siteKey: siteKey || "",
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
