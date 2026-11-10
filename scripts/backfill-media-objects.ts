/**
 * One-off backfill: create `media_objects` rows for files uploaded before the
 * MediaObject table existed, so the authorized preview route can serve them.
 *
 * Sources:
 *  - messages.media_url and messages.metadata.attachments[*].url|key
 *  - ticket_attachments.s3_key
 *
 * Idempotent (unique key + skipDuplicates), so it is safe to run on every
 * build. Runs automatically in `pnpm run build*` (with --soft); manual run:
 *   pnpm run db:backfill
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const KEY_PATTERN = /(conversations\/(?:files|images)\/[a-zA-Z0-9_\-./]+)/;
const BATCH = 500;

type Row = {
  key: string;
  roomId: string;
  uploaderType: "CUSTOMER" | "AGENT";
  uploaderId: string;
  fileName: string;
  mimeType: string;
  size: number;
};

function extractKey(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  let v = value;
  try {
    v = decodeURIComponent(value);
  } catch {
    // keep raw
  }
  const m = v.match(KEY_PATTERN);
  if (!m || m[1].includes("..") || m[1].includes("//")) return null;
  return m[1];
}

function uploaderFromKey(key: string, fallbackCustomerId: string): Pick<Row, "uploaderType" | "uploaderId"> {
  const folder = key.split("/")[2] || "";
  if (folder.startsWith("agent_")) return { uploaderType: "AGENT", uploaderId: folder.slice(6) };
  if (folder.startsWith("customer_")) return { uploaderType: "CUSTOMER", uploaderId: folder.slice(9) };
  return { uploaderType: "CUSTOMER", uploaderId: fallbackCustomerId };
}

function guessMime(key: string): string {
  const ext = key.split(".").pop()?.toLowerCase();
  switch (ext) {
    case "png": return "image/png";
    case "jpg":
    case "jpeg": return "image/jpeg";
    case "gif": return "image/gif";
    case "webp": return "image/webp";
    case "pdf": return "application/pdf";
    default: return "application/octet-stream"; // served as download only
  }
}

function fileNameFromKey(key: string): string {
  const base = key.split("/").pop() || "file";
  return base.replace(/^\d+_[a-f0-9-]+_/i, "").slice(0, 255) || "file";
}

async function flush(rows: Row[]): Promise<number> {
  if (rows.length === 0) return 0;
  const res = await prisma.mediaObject.createMany({ data: rows, skipDuplicates: true });
  return res.count;
}

async function backfillMessages(): Promise<number> {
  let created = 0;
  let cursor: string | undefined;
  for (;;) {
    const messages = await prisma.message.findMany({
      take: BATCH,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      orderBy: { id: "asc" },
      where: { OR: [{ mediaUrl: { not: null } }, { metadata: { not: undefined } }] },
      select: {
        id: true,
        mediaUrl: true,
        metadata: true,
        session: { select: { roomId: true, room: { select: { customerIdentityId: true } } } },
      },
    });
    if (messages.length === 0) break;
    cursor = messages[messages.length - 1].id;

    const rows: Row[] = [];
    for (const msg of messages) {
      const candidates: { key: string | null; fileName?: unknown; size?: unknown; mime?: unknown }[] = [
        { key: extractKey(msg.mediaUrl) },
      ];
      const meta = msg.metadata as Record<string, unknown> | null;
      if (meta && Array.isArray(meta.attachments)) {
        for (const att of meta.attachments as Record<string, unknown>[]) {
          candidates.push({
            key: extractKey(att?.key) || extractKey(att?.url),
            fileName: att?.fileName,
            size: att?.fileSize,
            mime: att?.mimeType,
          });
        }
      }
      for (const c of candidates) {
        if (!c.key) continue;
        const customerId = msg.session.room.customerIdentityId;
        rows.push({
          key: c.key,
          roomId: msg.session.roomId,
          ...uploaderFromKey(c.key, customerId),
          fileName: typeof c.fileName === "string" ? c.fileName.slice(0, 255) : fileNameFromKey(c.key),
          mimeType: guessMime(c.key),
          size: typeof c.size === "number" ? Math.trunc(c.size) : 0,
        });
      }
    }
    created += await flush(rows);
  }
  return created;
}

async function backfillTicketAttachments(): Promise<number> {
  const attachments = await prisma.ticketAttachment.findMany({
    select: {
      s3Key: true,
      fileName: true,
      fileSize: true,
      ticket: {
        select: {
          customerId: true,
          session: { select: { roomId: true } },
          customer: { select: { room: { select: { id: true } } } },
        },
      },
    },
  });

  const rows: Row[] = [];
  for (const att of attachments) {
    const key = extractKey(att.s3Key);
    const roomId = att.ticket.session?.roomId || att.ticket.customer.room?.id;
    if (!key || !roomId) continue;
    rows.push({
      key,
      roomId,
      ...uploaderFromKey(key, att.ticket.customerId),
      fileName: att.fileName.slice(0, 255),
      mimeType: guessMime(key),
      size: att.fileSize,
    });
  }
  let created = 0;
  for (let i = 0; i < rows.length; i += BATCH) {
    created += await flush(rows.slice(i, i + BATCH));
  }
  return created;
}

// Completion marker: after one successful run, builds skip the full scan.
// New uploads register themselves, so re-running is only needed with --force.
const MARKER_KEY = "backfill.media_objects.v1";

async function main() {
  const force = process.argv.includes("--force");
  if (!force) {
    const marker = await prisma.systemSetting.findUnique({ where: { key: MARKER_KEY } });
    if (marker) {
      console.log(`[backfill-media-objects] already completed at ${marker.value}; skipping (use --force to rerun).`);
      return;
    }
  }

  const fromMessages = await backfillMessages();
  const fromTickets = await backfillTicketAttachments();
  console.log(`[backfill-media-objects] created ${fromMessages} rows from messages, ${fromTickets} from ticket attachments.`);

  const completedAt = new Date().toISOString();
  await prisma.systemSetting.upsert({
    where: { key: MARKER_KEY },
    update: { value: completedAt },
    create: {
      key: MARKER_KEY,
      value: completedAt,
      description: "One-off backfill of media_objects for pre-existing uploads",
    },
  });
}

// --soft: used by the build pipeline. A backfill problem only affects viewing
// legacy attachments, so it must not abort a deploy; it is logged loudly instead.
const soft = process.argv.includes("--soft");

main()
  .catch((err) => {
    if (soft) {
      console.warn(
        "[backfill-media-objects] WARNING: backfill failed (continuing because of --soft). " +
          "Legacy attachments may return 404 until `pnpm run db:backfill` succeeds.",
        err
      );
      return;
    }
    console.error("[backfill-media-objects] failed:", err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
