import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/access";
import { PERMISSIONS } from "@/modules/rbac/constants";
import { sendMessageFieldsSchema } from "@/modules/chat/schemas/chat.schema";
import {
  MAX_CHAT_FILES_PER_MESSAGE,
  deleteChatFileQuietly,
  validateAndSaveChatFile,
  type StoredChatFile,
} from "@/modules/chat/services/chat-storage";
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

  let savedFiles: StoredChatFile[] = [];
  try {
    const formData = await req.formData();
    const parsed = sendMessageFieldsSchema.safeParse({
      conversationId: formData.get("conversationId"),
      content: formData.get("content") ?? "",
      replyToId: formData.get("replyToId") ?? undefined,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid message payload." },
        { status: 400 }
      );
    }

    const rawFiles = formData
      .getAll("files")
      .filter((entry): entry is File => entry instanceof File && entry.size > 0);

    if (rawFiles.length > MAX_CHAT_FILES_PER_MESSAGE) {
      return NextResponse.json(
        { error: `Maximum ${MAX_CHAT_FILES_PER_MESSAGE} files per message.` },
        { status: 400 }
      );
    }

    if (!parsed.data.content && rawFiles.length === 0) {
      return NextResponse.json(
        { error: "Please enter a message or attach a file." },
        { status: 400 }
      );
    }

    savedFiles = [];
    for (const file of rawFiles) {
      savedFiles.push(await validateAndSaveChatFile(file));
    }

    const message = await chatService.sendMessage(
      session.userId,
      parsed.data.conversationId,
      parsed.data.content,
      savedFiles,
      parsed.data.replyToId
    );

    return NextResponse.json({ message }, { status: 201 });
  } catch (err) {
    if (savedFiles.length > 0) {
      await Promise.all(savedFiles.map((f) => deleteChatFileQuietly(f.storageKey)));
    }
    const message = err instanceof Error ? err.message : "Failed to send message.";
    const status = message.includes("Forbidden")
      ? 403
      : message.includes("not found")
        ? 404
        : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
