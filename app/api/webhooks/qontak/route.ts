import { after } from "next/server";
import { qontakWebhookPayloadSchema } from "@/integrations/qontak/schemas";
import { webhookService } from "@/modules/webhook/services/webhook.service";

export async function POST(request: Request) {
  if (!webhookService.verifyCallbackToken(request)) {
    return Response.json(
      { error: "Invalid callback verification token." },
      { status: 403 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return Response.json(
      { error: "Request body must be a valid JSON object." },
      { status: 400 }
    );
  }

  const parsed = qontakWebhookPayloadSchema.safeParse(rawBody);
  if (!parsed.success || Array.isArray(rawBody)) {
    return Response.json(
      { error: "Request body must be a valid JSON object." },
      { status: 400 }
    );
  }

  const input = parsed.data;

  // Handle Qontak webhook registration verification ping
  if (typeof input.verify_info === "string") {
    return Response.json({ status: "verified" });
  }

  try {
    const result = await webhookService.processIncomingWebhook(input);
    if (result.dispatchReply && result.status === "accepted") {
      after(async () => {
        try {
          await result.dispatchReply!();
        } catch (err) {
          console.error("Failed to dispatch Qontak opening reply:", err);
        }
      });
    }

    return Response.json({
      status: result.status,
      reason: result.reason,
    });
  } catch (error) {
    console.error("Qontak webhook processing error:", error);
    return Response.json(
      { error: "Failed to process webhook event." },
      { status: 503 }
    );
  }
}
