import { NextResponse } from "next/server";
import { Readable } from "node:stream";
import { storageAdapter } from "@/infrastructure/storage/adapter";

function inferContentType(key: string, fallback?: string): string {
  if (fallback && fallback.startsWith("image/")) return fallback;
  const lower = key.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  return "application/octet-stream";
}

export async function GET(request: Request) {
  // Keep outside try/catch: during build, Next.js throws here to stop prerendering,
  // and that signal must not be caught.
  const { searchParams } = new URL(request.url);

  try {
    const key = searchParams.get("key")?.trim() || "";

    if (
      !key ||
      !key.startsWith("chatbot/images/") ||
      key.includes("..") ||
      key.includes("\\")
    ) {
      return new NextResponse("Invalid media key.", { status: 400 });
    }

    const obj = await storageAdapter.getObject(key);
    if (!obj.body) {
      return new NextResponse("Image not found.", { status: 404 });
    }

    const headers = new Headers();
    headers.set("Content-Type", inferContentType(key, obj.contentType));
    headers.set("Cache-Control", "public, max-age=86400, immutable");
    headers.set("X-Content-Type-Options", "nosniff");
    if (obj.contentLength) {
      headers.set("Content-Length", String(obj.contentLength));
    }

    const bodyObj = obj.body;
    let webStream: ReadableStream;
    if (
      typeof (bodyObj as { transformToWebStream?: () => ReadableStream })
        .transformToWebStream === "function"
    ) {
      webStream = (
        bodyObj as { transformToWebStream: () => ReadableStream }
      ).transformToWebStream();
    } else if (bodyObj instanceof Readable) {
      webStream = Readable.toWeb(bodyObj) as ReadableStream;
    } else {
      webStream = bodyObj as ReadableStream;
    }

    return new Response(webStream, { status: 200, headers });
  } catch (error) {
    console.warn("[ChatbotMediaGet] Failed to load media:", error);
    return new NextResponse("Image not found.", { status: 404 });
  }
}
