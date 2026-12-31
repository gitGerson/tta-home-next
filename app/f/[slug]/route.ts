import { shareFileService } from "@/modules/share-files/services/share-file.service";
import {
  isInlineShareMime,
  readShareFile,
} from "@/modules/share-files/services/share-file-storage";

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const item = await shareFileService.resolveForDownload(slug);

  if (!item) {
    return new Response(
      `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>File Not Found</title>
    <style>
      body{font-family:system-ui,-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#f8fafc;color:#0f172a}
      .card{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:32px;max-width:380px;text-align:center;box-shadow:0 4px 20px rgba(0,0,0,.04)}
      h1{font-size:20px;margin:0 0 8px}
      p{font-size:14px;color:#64748b;margin:0}
    </style>
  </head>
  <body>
    <div class="card">
      <h1>File Not Found</h1>
      <p>This shared file does not exist or is no longer active.</p>
    </div>
  </body>
</html>`,
      {
        status: 404,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
        },
      }
    );
  }

  let buffer: Buffer;
  try {
    buffer = await readShareFile(item.storageKey);
  } catch {
    return new Response("File missing on storage", { status: 404 });
  }

  await shareFileService.recordDownload(item.id);
  const disposition = isInlineShareMime(item.mimeType) ? "inline" : "attachment";
  const encodedName = encodeURIComponent(item.fileName);

  return new Response(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": item.mimeType,
      "Content-Length": String(buffer.byteLength),
      "Content-Disposition": `${disposition}; filename*=UTF-8''${encodedName}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}
