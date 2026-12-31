import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { hasAnyPermission } from "@/lib/access";
import { PERMISSIONS } from "@/modules/rbac/constants";
import { chatService } from "@/modules/chat/services/chat.service";
import { isImageMime, readChatFile } from "@/modules/chat/services/chat-storage";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return new Response("Unauthorized", { status: 401 });
  }

  const allowed = await hasAnyPermission(session.userId, [
    PERMISSIONS.CHAT_READ,
    PERMISSIONS.CHAT_SEND,
  ]);
  if (!allowed) {
    return new Response("Forbidden", { status: 403 });
  }

  const { id } = await context.params;
  try {
    const attachment = await chatService.getAttachmentForUser(session.userId, id);
    if (!attachment) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const buffer = await readChatFile(attachment.storageKey);
    const disposition = isImageMime(attachment.mimeType) ? "inline" : "attachment";
    const encodedName = encodeURIComponent(attachment.fileName);

    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": attachment.mimeType,
        "Content-Length": String(buffer.byteLength),
        "Content-Disposition": `${disposition}; filename*=UTF-8''${encodedName}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error";
    return NextResponse.json(
      { error: message },
      { status: message.includes("Forbidden") ? 403 : 404 }
    );
  }
}
