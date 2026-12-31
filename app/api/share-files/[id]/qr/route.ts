import QRCode from "qrcode";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { hasAnyPermission, hasPermission } from "@/lib/access";
import { PERMISSIONS } from "@/modules/rbac/constants";
import { shareFileService } from "@/modules/share-files/services/share-file.service";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return new Response("Unauthorized", { status: 401 });
  }

  const allowed = await hasAnyPermission(session.userId, [
    PERMISSIONS.SHARE_FILES_READ,
    PERMISSIONS.SHARE_FILES_READ_ALL,
    PERMISSIONS.SHARE_FILES_MANAGE,
    PERMISSIONS.SHARE_FILES_DELETE,
  ]);
  if (!allowed) {
    return new Response("Forbidden", { status: 403 });
  }

  const { id } = await context.params;
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  }

  const canReadAll = await hasPermission(
    session.userId,
    PERMISSIONS.SHARE_FILES_READ_ALL
  );
  const item = await shareFileService.getVisibleById(
    numericId,
    session.userId,
    canReadAll
  );
  if (!item) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const png = await QRCode.toBuffer(item.shareUrl, {
    type: "png",
    width: 512,
    margin: 2,
    color: {
      dark: "#0f172a",
      light: "#ffffff",
    },
  });

  return new Response(new Uint8Array(png), {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Content-Length": String(png.byteLength),
      "Content-Disposition": `attachment; filename="share-file-${item.slug}-qr.png"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
