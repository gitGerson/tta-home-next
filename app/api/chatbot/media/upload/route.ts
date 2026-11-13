import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/access";
import { PERMISSIONS } from "@/modules/rbac/constants";
import { storageAdapter } from "@/infrastructure/storage/adapter";

const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);

function sanitizeFilename(name: string): string {
  return name
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 80);
}

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { success: false, error: "Unauthorized." },
        { status: 401 }
      );
    }

    const canManage = await hasPermission(
      session.userId,
      PERMISSIONS.CHATBOT_MANAGE
    );
    if (!canManage) {
      return NextResponse.json(
        { success: false, error: "Forbidden." },
        { status: 403 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { success: false, error: "No image file provided." },
        { status: 400 }
      );
    }

    const mimeType = (file.type || "").toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      return NextResponse.json(
        {
          success: false,
          error: "Format gambar harus PNG, JPG, WEBP, atau GIF.",
        },
        { status: 400 }
      );
    }

    if (file.size > MAX_IMAGE_SIZE) {
      return NextResponse.json(
        {
          success: false,
          error: "Ukuran gambar maksimal 5 MB.",
        },
        { status: 400 }
      );
    }

    const safeName = sanitizeFilename(file.name || "image.png");
    const key = `chatbot/images/${randomUUID()}_${safeName}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    await storageAdapter.upload({
      key,
      body: buffer,
      contentType: mimeType,
    });

    const url = `/api/chatbot/media?key=${encodeURIComponent(key)}`;
    return NextResponse.json({
      success: true,
      url,
      key,
      fileName: file.name,
    });
  } catch (error) {
    console.error("[ChatbotMediaUpload] Error:", error);
    return NextResponse.json(
      { success: false, error: "Gagal mengunggah gambar." },
      { status: 500 }
    );
  }
}
