import { NextRequest, NextResponse } from "next/server";
import { homeStatusWebhookSchema } from "@/integrations/home/schemas";
import { verifyHomeWebhookSignature } from "@/integrations/home/adapter";
import { isHomeIntegrationEnabled } from "@/integrations/home/client";
import { workOrderService } from "@/modules/work-orders/services/work-order.service";

export async function POST(req: NextRequest) {
  // HOME integration is out of the current MVP: the endpoint does not exist until enabled
  if (!isHomeIntegrationEnabled()) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-home-signature") || req.headers.get("x-signature");

    // Enforce HMAC SHA-256 signature verification
    const webhookSecret = process.env.HOME_WEBHOOK_SECRET;
    if (process.env.NODE_ENV === "production" || webhookSecret) {
      if (!webhookSecret) {
        console.error("[HOME Webhook] HOME_WEBHOOK_SECRET is not configured on server");
        return NextResponse.json(
          { error: "Webhook authentication configuration error on server" },
          { status: 500 }
        );
      }
      if (!signature || !verifyHomeWebhookSignature(rawBody, signature, webhookSecret)) {
        return NextResponse.json(
          { error: "Unauthorized: Invalid or missing webhook signature" },
          { status: 401 }
        );
      }
    }

    let jsonPayload: unknown;
    try {
      jsonPayload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON body" },
        { status: 400 }
      );
    }

    const parsed = homeStatusWebhookSchema.safeParse(jsonPayload);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 422 }
      );
    }

    const result = await workOrderService.handleHomeStatusWebhook(parsed.data);

    return NextResponse.json({
      success: result.updated,
      message: result.message,
    });
  } catch (err) {
    console.error("[HOME Webhook] Error processing inbound webhook:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
