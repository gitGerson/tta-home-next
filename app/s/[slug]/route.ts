import { NextResponse } from "next/server";
import { shortLinkService } from "@/modules/short-links/services/short-link.service";

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const link = await shortLinkService.resolveForRedirect(slug);

  if (!link) {
    // Unknown, inactive, and soft-deleted slugs all return identical 404
    return new Response(
      `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>Link Not Found</title>
    <style>
      body{font-family:system-ui,-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#f8fafc;color:#0f172a}
      .card{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:32px;max-width:380px;text-align:center;box-shadow:0 4px 20px rgba(0,0,0,.04)}
      h1{font-size:20px;margin:0 0 8px}
      p{font-size:14px;color:#64748b;margin:0}
    </style>
  </head>
  <body>
    <div class="card">
      <h1>Link Not Found</h1>
      <p>This short link does not exist or is no longer active.</p>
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

  await shortLinkService.recordClick(link.id);
  return NextResponse.redirect(link.redirectLink, { status: 302 });
}
