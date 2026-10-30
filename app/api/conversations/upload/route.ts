import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getSession } from "@/lib/auth";
import { storageAdapter } from "@/infrastructure/storage/adapter";
import { conversationRepository } from "@/modules/conversations/repositories/conversation.repository";
import { env } from "@/lib/env";
import { checkRateLimit, getClientIp } from "@/infrastructure/redis/rate-limiter";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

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
    const session = await getSession();
    const tokenHeader = request.headers.get("x-session-token");
    let isAuthorized = Boolean(session);
    let uploaderFolder = session?.userId ? `agent_${session.userId}` : "customer";

    if (!isAuthorized && tokenHeader) {
      const room = await conversationRepository.findRoomByToken(tokenHeader);
      if (room) {
        isAuthorized = true;
        uploaderFolder = `customer_${room.customerIdentityId}`;
      }
    }

    const formData = await request.formData();
    if (!isAuthorized) {
      const formToken = formData.get("token") as string | null;
      if (formToken) {
        const room = await conversationRepository.findRoomByToken(formToken);
        if (room) {
          isAuthorized = true;
          uploaderFolder = `customer_${room.customerIdentityId}`;
        }
      }
    }

    if (!isAuthorized) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Please sign in or provide a valid session token." },
        { status: 401 }
      );
    }

    const file = formData.get("file") as File | null;

    if (!file) {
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

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const isImage =
      file.type.startsWith("image/") ||
      /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i.test(file.name);

    const folder = isImage
      ? `conversations/images/${uploaderFolder}`
      : `conversations/files/${uploaderFolder}`;
    const sanitizedName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const key = `${folder}/${Date.now()}_${randomUUID().slice(0, 8)}_${sanitizedName}`;

    await storageAdapter.upload({
      key,
      body: buffer,
      contentType: file.type || "application/octet-stream",
    });

    let url: string;
    if (env.NEXT_PUBLIC_CDN_URL && env.NEXT_PUBLIC_CDN_URL.trim().length > 0) {
      url = `${env.NEXT_PUBLIC_CDN_URL.replace(/\/$/, "")}/${key}`;
    } else {
      url = await storageAdapter.getSignedDownloadUrl(key, 604800); // 7 days
    }

    return NextResponse.json({
      success: true,
      data: {
        url,
        key,
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type || "application/octet-stream",
        isImage,
      },
    });
  } catch (error: unknown) {
    console.error("[Conversation Upload Error]", error);
    const message = error instanceof Error ? error.message : "Failed to upload file";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}

