import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getSession } from "@/lib/auth";
import { hasPermission } from "@/lib/access";
import { PERMISSIONS } from "@/modules/rbac/constants";
import { storageAdapter } from "@/infrastructure/storage/adapter";
import { conversationRepository } from "@/modules/conversations/repositories/conversation.repository";
import { conversationService } from "@/modules/conversations/services/conversation.service";
import {
  buildMediaPreviewPath,
  classifyUpload,
  mediaAccessService,
} from "@/modules/conversations/services/media-access.service";
import { checkRateLimit, getClientIp } from "@/infrastructure/redis/rate-limiter";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

type Uploader =
  | { type: "AGENT"; id: string; roomId: null; folder: string }
  | { type: "CUSTOMER"; id: string; roomId: string; folder: string };

async function resolveUploader(
  request: Request,
  formToken: string | null
): Promise<Uploader | "CONSENT_REQUIRED" | null> {
  const session = await getSession();
  if (session) {
    const canReply = await hasPermission(session.userId, PERMISSIONS.CONVERSATIONS_REPLY);
    if (!canReply) return null;
    return { type: "AGENT", id: String(session.userId), roomId: null, folder: `agent_${session.userId}` };
  }

  const token = request.headers.get("x-session-token") || formToken;
  if (!token) return null;
  const room = await conversationRepository.findRoomRefByToken(token);
  if (!room) return null;
  // Customers may upload only after agreeing to the T&C for the current session
  const hasConsent = await conversationService.hasCustomerSessionConsent(token);
  if (!hasConsent) return "CONSENT_REQUIRED";
  return {
    type: "CUSTOMER",
    id: room.customerIdentityId,
    roomId: room.id,
    folder: `customer_${room.customerIdentityId}`,
  };
}

export async function POST(request: Request) {
  try {
    const clientIp = getClientIp(request);

    // Rate limit: 20 uploads per minute per IP
    const rateLimit = await checkRateLimit({
      key: `upload:${clientIp}`,
      limit: 20,
      windowSeconds: 60,
    });

    if (!rateLimit.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Terlalu banyak permintaan unggah file. Silakan tunggu beberapa saat.",
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(rateLimit.resetSeconds),
          },
        }
      );
    }

    const contentLength = Number(request.headers.get("content-length") || 0);
    if (contentLength > MAX_FILE_SIZE + 64 * 1024) {
      return NextResponse.json(
        { success: false, error: "File size exceeds the 10 MB limit." },
        { status: 413 }
      );
    }

    const formData = await request.formData();
    const formToken = formData.get("token");
    const uploader = await resolveUploader(
      request,
      typeof formToken === "string" ? formToken : null
    );

    if (!uploader) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Please sign in or provide a valid session token." },
        { status: 401 }
      );
    }
    if (uploader === "CONSENT_REQUIRED") {
      return NextResponse.json(
        {
          success: false,
          code: "CONSENT_REQUIRED",
          error: "Silakan setujui Syarat & Ketentuan terlebih dahulu.",
        },
        { status: 403 }
      );
    }

    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { success: false, error: "No file provided." },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        {
          success: false,
          error: `File size exceeds the 10 MB limit (${(file.size / (1024 * 1024)).toFixed(1)} MB).`,
        },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const classification = classifyUpload(buffer, file.name);
    if (!classification) {
      return NextResponse.json(
        {
          success: false,
          error: "Jenis file tidak didukung. Gunakan gambar (PNG/JPG/GIF/WEBP), PDF, atau dokumen Office.",
        },
        { status: 415 }
      );
    }

    const folder = classification.isImage
      ? `conversations/images/${uploader.folder}`
      : `conversations/files/${uploader.folder}`;
    const sanitizedName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120) || "file";
    const key = `${folder}/${Date.now()}_${randomUUID()}_${sanitizedName}`;

    await storageAdapter.upload({
      key,
      body: buffer,
      contentType: classification.mimeType,
    });

    await mediaAccessService.registerUpload({
      key,
      roomId: uploader.roomId,
      uploaderType: uploader.type,
      uploaderId: uploader.id,
      fileName: file.name.slice(0, 255),
      mimeType: classification.mimeType,
      size: file.size,
    });

    return NextResponse.json({
      success: true,
      data: {
        url: buildMediaPreviewPath(key),
        key,
        fileName: file.name,
        fileSize: file.size,
        mimeType: classification.mimeType,
        isImage: classification.isImage,
      },
    });
  } catch (error: unknown) {
    console.error("[Conversation Upload Error]", error);
    return NextResponse.json(
      { success: false, error: "Failed to upload file" },
      { status: 500 }
    );
  }
}
