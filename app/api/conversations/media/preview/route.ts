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

    // If key not given directly, attempt to extract it from the URL
    if (!targetKey && urlParam) {
      const match = urlParam.match(/(conversations\/(?:files|images)\/[^?#]+)/);
      if (match) {
        targetKey = decodeURIComponent(match[1]);
      }
    }

    const headers = new Headers();
    const fallbackMime = getMimeType(nameParam);
    headers.set("Content-Disposition", `${isDownload ? "attachment" : "inline"}; filename="${encodeURIComponent(nameParam)}"`);
    headers.set("Cache-Control", "public, max-age=86400, immutable");

    if (targetKey) {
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
        if (typeof (bodyObj as { transformToWebStream?: () => ReadableStream }).transformToWebStream === "function") {
          webStream = (bodyObj as { transformToWebStream: () => ReadableStream }).transformToWebStream();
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
        console.warn(`[MediaPreview] S3 getObject failed for key: ${targetKey}, falling back to fetch if url provided`, err);
      }
    }

    // Fallback: If S3 direct key failed or external URL provided, fetch and pipe
    if (urlParam) {
      const upstream = await fetch(urlParam);
      if (!upstream.ok) {
        return new NextResponse("Failed to load file", { status: upstream.status });
      }

      headers.set("Content-Type", upstream.headers.get("content-type") || fallbackMime);
      const contentLength = upstream.headers.get("content-length");
      if (contentLength) {
        headers.set("Content-Length", contentLength);
      }

      return new Response(upstream.body, {
        status: 200,
        headers,
      });
    }

    return new NextResponse("File not specified", { status: 400 });
  } catch (error: unknown) {
    if ((error as { digest?: string })?.digest === "NEXT_PRERENDER_INTERRUPTED") {
      throw error;
    }
    console.error("[MediaPreview Error]", error);
    const msg = error instanceof Error ? error.message : "Error streaming file";
    return new NextResponse(msg, { status: 500 });
  }
}

