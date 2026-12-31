import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/access";
import { PERMISSIONS } from "@/modules/rbac/constants";
import { typingSchema } from "@/modules/chat/schemas/chat.schema";
import { chatService } from "@/modules/chat/services/chat.service";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const canSend = await hasPermission(session.userId, PERMISSIONS.CHAT_SEND);
  if (!canSend) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = typingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    await chatService.emitTyping(
      session.userId,
      parsed.data.conversationId,
      parsed.data.isTyping
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error";
    return NextResponse.json(
      { error: message },
      { status: message.includes("Forbidden") ? 403 : 400 }
    );
  }
}
