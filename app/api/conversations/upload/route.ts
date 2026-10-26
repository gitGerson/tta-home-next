import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getSession } from "@/lib/auth";
import { storageAdapter } from "@/infrastructure/storage/adapter";
import { env } from "@/lib/env";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Please sign in." },
        { status: 401 }
      );
    }

    const formData = await request.formData();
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
      ? `conversations/images/${session.userId}`
      : `conversations/files/${session.userId}`;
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

