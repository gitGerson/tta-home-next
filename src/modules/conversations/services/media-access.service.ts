import { getUserPermissions } from "@/lib/access";
import { PERMISSIONS } from "@/modules/rbac/constants";
import { conversationRepository } from "../repositories/conversation.repository";
import { mediaRepository, type MediaUploaderType } from "../repositories/media.repository";

export const MEDIA_KEY_PATTERN = /(conversations\/(?:files|images)\/[a-zA-Z0-9_\-./]+)/;
export const MAX_ATTACHMENTS_PER_MESSAGE = 5;

/**
 * Extract the internal storage key from a raw key, a masked preview URL, or a
 * legacy signed/CDN URL. Returns null for anything outside the media prefix.
 */
export function extractMediaKey(value: string | null | undefined): string | null {
  if (!value || typeof value !== "string") return null;
  let candidate = value.trim();
  try {
    candidate = decodeURIComponent(candidate);
  } catch {
    // keep raw value
  }
  const match = candidate.match(MEDIA_KEY_PATTERN);
  if (!match) return null;
  const key = match[1];
  if (key.includes("..") || key.includes("//")) return null;
  return key;
}

/** Path served to browsers; the key is never a bearer credential on its own. */
export function buildMediaPreviewPath(key: string): string {
  return `/api/conversations/media/preview?key=${key}`;
}

// -----------------------------------------------------------------------------
// Upload content validation
// -----------------------------------------------------------------------------

const DOCUMENT_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain",
  csv: "text/csv",
};

function sniffImage(buffer: Buffer): string | null {
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return "image/png";
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  if (buffer.length >= 6) {
    const head = buffer.subarray(0, 6).toString("ascii");
    if (head === "GIF87a" || head === "GIF89a") return "image/gif";
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

function isPdf(buffer: Buffer): boolean {
  return buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-";
}

/**
 * Decide the stored content type from file bytes + extension.
 * Images and PDFs are verified by magic bytes; other documents are accepted by
 * an extension allow-list. SVG, HTML, scripts and executables are rejected.
 */
export function classifyUpload(
  buffer: Buffer,
  fileName: string
): { mimeType: string; isImage: boolean } | null {
  const image = sniffImage(buffer);
  if (image) return { mimeType: image, isImage: true };

  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  if (ext === "pdf") {
    return isPdf(buffer) ? { mimeType: DOCUMENT_TYPES.pdf, isImage: false } : null;
  }
  const docType = DOCUMENT_TYPES[ext];
  if (docType) return { mimeType: docType, isImage: false };

  return null;
}

// -----------------------------------------------------------------------------
// Ownership & authorization
// -----------------------------------------------------------------------------

export type AttachmentInput = {
  key?: string | null;
  url?: string | null;
  fileName?: string | null;
};

export type VerifiedAttachment = {
  key: string;
  url: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  isImage: boolean;
};

function toVerified(row: {
  key: string;
  fileName: string;
  size: number;
  mimeType: string;
}): VerifiedAttachment {
  return {
    key: row.key,
    url: buildMediaPreviewPath(row.key),
    fileName: row.fileName,
    fileSize: row.size,
    mimeType: row.mimeType,
    isImage: row.mimeType.startsWith("image/"),
  };
}

function collectKeys(attachments: AttachmentInput[]): string[] {
  const keys: string[] = [];
  for (const att of attachments) {
    const key = extractMediaKey(att.key) || extractMediaKey(att.url);
    if (!key) {
      throw new Error("Lampiran tidak valid.");
    }
    keys.push(key);
  }
  return Array.from(new Set(keys));
}

export const mediaAccessService = {
  async registerUpload(data: {
    key: string;
    roomId: string | null;
    uploaderType: MediaUploaderType;
    uploaderId: string;
    fileName: string;
    mimeType: string;
    size: number;
  }) {
    return mediaRepository.create(data);
  },

  /**
   * Customer attachments: every key must have been uploaded by a customer into
   * this exact room. Returns server-trusted attachment metadata.
   */
  async verifyCustomerAttachments(
    roomId: string,
    attachments: AttachmentInput[]
  ): Promise<VerifiedAttachment[]> {
    if (attachments.length === 0) return [];
    if (attachments.length > MAX_ATTACHMENTS_PER_MESSAGE) {
      throw new Error(`Maksimal ${MAX_ATTACHMENTS_PER_MESSAGE} lampiran per pesan.`);
    }
    const keys = collectKeys(attachments);
    const rows = await mediaRepository.findManyByKeys(keys);
    if (rows.length !== keys.length) {
      throw new Error("Lampiran tidak ditemukan.");
    }
    for (const row of rows) {
      if (row.roomId !== roomId || row.uploaderType !== "CUSTOMER") {
        throw new Error("Lampiran tidak valid untuk percakapan ini.");
      }
    }
    return rows.map(toVerified);
  },

  /**
   * Agent attachments: key must be this agent's own upload (unbound) or already
   * belong to the target room. Unbound uploads are bound to the room.
   */
  async verifyAndBindAgentAttachments(
    agentId: number,
    roomId: string,
    attachments: AttachmentInput[]
  ): Promise<VerifiedAttachment[]> {
    if (attachments.length === 0) return [];
    if (attachments.length > MAX_ATTACHMENTS_PER_MESSAGE) {
      throw new Error(`A message can contain at most ${MAX_ATTACHMENTS_PER_MESSAGE} attachments.`);
    }
    const keys = collectKeys(attachments);
    const rows = await mediaRepository.findManyByKeys(keys);
    if (rows.length !== keys.length) {
      throw new Error("Attachment not found.");
    }
    const toBind: string[] = [];
    for (const row of rows) {
      if (row.roomId === roomId) continue;
      if (row.roomId === null && row.uploaderType === "AGENT" && row.uploaderId === String(agentId)) {
        toBind.push(row.key);
        continue;
      }
      throw new Error("Attachment does not belong to this conversation.");
    }
    await mediaRepository.bindToRoom(toBind, roomId);
    return rows.map(toVerified);
  },

  /**
   * Read authorization for a stored object.
   * - Agent: conversations.read_all or tickets.read; own upload; or
   *   conversations.read + assigned to a session in the object's room.
   * - Customer: room token must match the object's room.
   */
  async authorizeRead(params: {
    key: string;
    agentUserId?: number | null;
    customerToken?: string | null;
  }) {
    const media = await mediaRepository.findByKey(params.key);
    if (!media) return null;

    if (params.agentUserId) {
      const permissions = new Set(await getUserPermissions(params.agentUserId));
      if (
        permissions.has(PERMISSIONS.CONVERSATIONS_READ_ALL) ||
        permissions.has(PERMISSIONS.TICKETS_READ) ||
        permissions.has(PERMISSIONS.TICKETS_MANAGE)
      ) {
        return media;
      }
      if (media.uploaderType === "AGENT" && media.uploaderId === String(params.agentUserId)) {
        return media;
      }
      if (
        media.roomId &&
        permissions.has(PERMISSIONS.CONVERSATIONS_READ) &&
        (await mediaRepository.isAgentAssignedInRoom(media.roomId, params.agentUserId))
      ) {
        return media;
      }
    }

    if (params.customerToken && media.roomId) {
      const room = await conversationRepository.findRoomRefByToken(params.customerToken);
      if (room && room.id === media.roomId) {
        return media;
      }
    }

    return null;
  },
};
