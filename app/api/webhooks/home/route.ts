import { NextRequest, NextResponse } from "next/server";
import { homeStatusWebhookSchema } from "@/integrations/home/schemas";
import { verifyHomeWebhookSignature } from "@/integrations/home/adapter";
import { workOrderService } from "@/modules/work-orders/services/work-order.service";

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-home-signature") || req.headers.get("x-signature");

    // Verify signature if configured
    const webhookSecret = process.env.HOME_WEBHOOK_SECRET;
    if (webhookSecret && signature) {
      const isValid = verifyHomeWebhookSignature(rawBody, signature, webhookSecret);
      if (!isValid) {
        return NextResponse.json(
          { error: "Invalid webhook signature" },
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
      {
        error: "Internal server error",
        message: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}

