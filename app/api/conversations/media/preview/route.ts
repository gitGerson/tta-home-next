import { NextResponse } from "next/server";
import { Readable } from "node:stream";
import { storageAdapter } from "@/infrastructure/storage/adapter";
import { getSession } from "@/lib/auth";
import {
  extractMediaKey,
  mediaAccessService,
} from "@/modules/conversations/services/media-access.service";

function contentDispositionName(name: string): string {
  // RFC 5987 encoding; strip quotes / control chars from the ASCII fallback
  const fallback = name.replace(/[^\x20-\x7e]|["\\]/g, "_");
  return `filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const isDownload = searchParams.get("download") === "true";

    // Only internal storage keys; arbitrary external URLs are never fetched (SSRF)
    const targetKey =
      extractMediaKey(searchParams.get("key")) || extractMediaKey(searchParams.get("url"));
    if (!targetKey) {
      return new NextResponse(
        "Access denied: only internal storage objects may be previewed.",
        { status: 400 }
      );
    }

    // Authenticate: agent session cookie or customer room token (?t=)
    const session = await getSession();
    const customerToken = searchParams.get("t");
    if (!session && !customerToken) {
      return new NextResponse("Unauthorized.", { status: 401 });
    }

    const media = await mediaAccessService.authorizeRead({
      key: targetKey,
      agentUserId: session?.userId ?? null,
      customerToken,
    });
    if (!media) {
      // Same response for "missing" and "forbidden" to avoid key enumeration
      return new NextResponse("File not found.", { status: 404 });
    }

    const displayName = searchParams.get("name") || media.fileName;
    const isImage = media.mimeType.startsWith("image/");
    const forceAttachment = isDownload || (!isImage && media.mimeType !== "application/pdf");

    const headers = new Headers();
    headers.set(
      "Content-Disposition",
      `${forceAttachment ? "attachment" : "inline"}; ${contentDispositionName(displayName)}`
    );
    headers.set("Cache-Control", "private, max-age=300");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set(
      "Content-Security-Policy",
      "default-src 'none'; style-src 'unsafe-inline'; sandbox"
    );
    headers.set("X-Frame-Options", "DENY");
    headers.set("Content-Type", media.mimeType);

    try {
      const obj = await storageAdapter.getObject(targetKey);
      if (obj.contentLength) {
        headers.set("Content-Length", String(obj.contentLength));
      }

      const bodyObj = obj.body;
      if (!bodyObj) {
        return new NextResponse("File not found.", { status: 404 });
      }

      // Handle AWS SDK stream to Web stream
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

      return new Response(webStream, {
        status: 200,
        headers,
      });
    } catch (err: unknown) {
      console.warn(`[MediaPreview] S3 getObject failed for key: ${targetKey}`, err);
      return new NextResponse("File not found.", { status: 404 });
    }
  } catch (error: unknown) {
    if ((error as { digest?: string })?.digest === "NEXT_PRERENDER_INTERRUPTED") {
      throw error;
    }
    console.error("[MediaPreview Error]", error);
    return new NextResponse("Error streaming file", { status: 500 });
  }
}
