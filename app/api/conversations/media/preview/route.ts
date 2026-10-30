import { NextResponse } from "next/server";
import { Readable } from "node:stream";
import { storageAdapter } from "@/infrastructure/storage/adapter";

function getMimeType(filename: string): string {
  const ext = filename.split(".").pop()?.toLowerCase();
  switch (ext) {
    case "pdf":
      return "application/pdf";
    case "png":
      return "image/png";
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "webp":
      return "image/webp";
    case "gif":
      return "image/gif";
    case "svg":
      return "image/svg+xml";
    case "txt":
      return "text/plain";
    case "json":
      return "application/json";
    default:
      return "application/octet-stream";
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const keyParam = searchParams.get("key");
    const urlParam = searchParams.get("url");
    const nameParam = searchParams.get("name") || "document.pdf";
    const isDownload = searchParams.get("download") === "true";

    let targetKey = keyParam ? keyParam.trim() : null;

    // If key not given directly, extract strictly from allowed internal URL path
    if (!targetKey && urlParam) {
      const match = urlParam.match(/(conversations\/(?:files|images)\/[a-zA-Z0-9_\-\.\/]+)/);
      if (match) {
        targetKey = decodeURIComponent(match[1]);
      }
    }

    // SSRF Prevention: Reject missing keys or arbitrary external URLs
    if (!targetKey) {
      return new NextResponse(
        "Access denied: only internal storage objects may be previewed.",
        { status: 400 }
      );
    }

    // Path traversal and prefix validation
    if (
      targetKey.includes("..") ||
      targetKey.includes("//") ||
      !targetKey.startsWith("conversations/")
    ) {
      return new NextResponse("Invalid object key.", { status: 400 });
    }

    const fallbackMime = getMimeType(nameParam);
    const isSvg =
      targetKey.toLowerCase().endsWith(".svg") ||
      nameParam.toLowerCase().endsWith(".svg") ||
      fallbackMime === "image/svg+xml";

    // Enforce attachment disposition for SVGs to prevent SVG-based script execution in browser
    const forceAttachment = isDownload || isSvg;

    const headers = new Headers();
    headers.set(
      "Content-Disposition",
      `${forceAttachment ? "attachment" : "inline"}; filename="${encodeURIComponent(nameParam)}"`
    );
    headers.set("Cache-Control", "public, max-age=86400, immutable");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set(
      "Content-Security-Policy",
      "default-src 'none'; style-src 'unsafe-inline'; sandbox"
    );
    headers.set("X-Frame-Options", "DENY");

    try {
      const obj = await storageAdapter.getObject(targetKey);
      headers.set("Content-Type", obj.contentType || fallbackMime);
      if (obj.contentLength) {
        headers.set("Content-Length", String(obj.contentLength));
      }

      const bodyObj = obj.body;
      if (!bodyObj) {
        return new NextResponse("Object body empty", { status: 404 });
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
      console.warn(`[MediaPreview] S3 getObject not found or failed for key: ${targetKey}`, err);
      return new NextResponse("File not found in storage.", { status: 404 });
    }
  } catch (error: unknown) {
    if ((error as { digest?: string })?.digest === "NEXT_PRERENDER_INTERRUPTED") {
      throw error;
    }
    console.error("[MediaPreview Error]", error);
    const msg = error instanceof Error ? error.message : "Error streaming file";
    return new NextResponse(msg, { status: 500 });
  }
}
