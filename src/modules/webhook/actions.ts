"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/access";
import { env } from "@/lib/env";
import { PERMISSIONS } from "@/modules/rbac/constants";
import { webhookService } from "./services/webhook.service";
import {
  updateWebhookSettingsSchema,
  type UpdateWebhookSettingsInput,
} from "./schemas/webhook.schema";
import type { WebhookHistoryDTO, WebhookSettingsDTO } from "./types";
import type { WebhookRegistrationResult } from "@/integrations/qontak/types";

export interface WebhookActionResponse<T = undefined> {
  success: boolean;
  message?: string;
  data?: T;
}

async function resolvePublicBaseUrl(): Promise<string> {
  const configured = (env.APP_URL || "http://localhost:3000").trim().replace(/\/+$/, "");
  if (configured.startsWith("https://")) {
    return configured;
  }

  try {
    const reqHeaders = await headers();
    const proto = reqHeaders.get("x-forwarded-proto")?.split(",")[0]?.trim();
    const host =
      reqHeaders.get("x-forwarded-host")?.split(",")[0]?.trim() ||
      reqHeaders.get("host")?.trim();
    if (proto === "https" && host) {
      return `https://${host}`;
    }
  } catch {
    // Fallback to configured APP_URL
  }

  return configured;
}

export async function getWebhookHistoryAction(): Promise<
  WebhookActionResponse<WebhookHistoryDTO>
> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Please sign in." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.WEBHOOK_MANAGE);
  if (!allowed) {
    return {
      success: false,
      message: "Forbidden. You do not have permission to manage webhook settings.",
    };
  }

  try {
    const baseUrl = await resolvePublicBaseUrl();
    const data = await webhookService.getWebhookHistory(baseUrl);
    return { success: true, data };
  } catch (error) {
    const err = error as Error;
    return {
      success: false,
      message: err.message || "Failed to load webhook settings and history.",
    };
  }
}

export async function updateWebhookSettingsAction(
  input: UpdateWebhookSettingsInput
): Promise<WebhookActionResponse<WebhookSettingsDTO>> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Please sign in." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.WEBHOOK_MANAGE);
  if (!allowed) {
    return {
      success: false,
      message: "Forbidden. You do not have permission to update webhook settings.",
    };
  }

  const parsed = updateWebhookSettingsSchema.safeParse(input);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return {
      success: false,
      message: firstIssue?.message || "Invalid webhook configuration input.",
    };
  }

  try {
    const settings = await webhookService.updateWebhookSettings(parsed.data);
    revalidatePath("/settings");
    return {
      success: true,
      message: "Webhook configuration saved successfully.",
      data: settings,
    };
  } catch (error) {
    const err = error as Error;
    return {
      success: false,
      message: err.message || "Failed to save webhook settings.",
    };
  }
}

export async function checkAndRegisterWebhookAction(): Promise<
  WebhookActionResponse<WebhookRegistrationResult>
> {
  const session = await getSession();
  if (!session) {
    return { success: false, message: "Unauthorized. Please sign in." };
  }

  const allowed = await hasPermission(session.userId, PERMISSIONS.WEBHOOK_MANAGE);
  if (!allowed) {
    return {
      success: false,
      message: "Forbidden. You do not have permission to register webhooks.",
    };
  }

  try {
    const baseUrl = await resolvePublicBaseUrl();
    const result = await webhookService.checkAndRegisterWebhook(baseUrl);
    revalidatePath("/settings");

    return {
      success: result.registered,
      message: result.registered
        ? "Webhook health verified and registered with Mekari Qontak."
        : result.error || "Webhook check/registration did not succeed.",
      data: result,
    };
  } catch (error) {
    const err = error as Error;
    return {
      success: false,
      message: err.message || "Failed to check or register Qontak webhook.",
    };
  }
}

