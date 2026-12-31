import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { MAX_SHARE_FILE_SIZE } from "../constants";

const STORAGE_ROOT = path.resolve(process.cwd(), "storage", "share-files");

const EXT_TO_MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".zip": "application/zip",
};

const INLINE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "application/pdf",
]);

function matchesMagicBytes(buf: Buffer, ext: string): boolean {
  if (ext === ".png") {
    return buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (ext === ".jpg" || ext === ".jpeg") {
    return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (ext === ".gif") {
    return (
      buf.length >= 6 &&
      (buf.subarray(0, 6).toString("ascii") === "GIF87a" ||
        buf.subarray(0, 6).toString("ascii") === "GIF89a")
    );
  }
  if (ext === ".webp") {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  if (ext === ".pdf") {
    return buf.length >= 5 && buf.subarray(0, 5).toString("ascii") === "%PDF-";
  }
  if (ext === ".zip" || ext === ".docx" || ext === ".xlsx" || ext === ".pptx") {
    return buf.length >= 2 && buf[0] === 0x50 && buf[1] === 0x4b;
  }
  return true;
}

export function isInlineShareMime(mimeType: string): boolean {
  return INLINE_MIMES.has(mimeType);
}

export function formatShareFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function sanitizeShareFileName(raw: string): string {
  const base = path.basename(raw || "file").replace(/[^\w.\-() ]+/g, "_").trim();
  return (base || "file").slice(0, 180);
}

export interface StoredShareFile {
  fileName: string;
  mimeType: string;
  size: number;
  storageKey: string;
}

export function resolveShareFilePath(storageKey: string): string {
  const safeKey = path.basename(storageKey);
  const fullPath = path.resolve(STORAGE_ROOT, safeKey);
  if (!fullPath.startsWith(STORAGE_ROOT + path.sep)) {
    throw new Error("Invalid storage path.");
  }
  return fullPath;
}

export async function validateAndSaveShareFile(file: File): Promise<StoredShareFile> {
  if (!file || file.size <= 0) {
    throw new Error("Empty file is not allowed.");
  }
  if (file.size > MAX_SHARE_FILE_SIZE) {
    throw new Error(`File "${file.name}" exceeds the 25 MB limit.`);
  }

  const safeName = sanitizeShareFileName(file.name);
  const ext = path.extname(safeName).toLowerCase();
  const mimeType = EXT_TO_MIME[ext];
  if (!mimeType) {
    throw new Error(
      `Unsupported file type (${ext || "unknown"}). Allowed: images, PDF, TXT, CSV, Office docs, ZIP.`
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (!matchesMagicBytes(buffer, ext)) {
    throw new Error(`File "${safeName}" content does not match its extension.`);
  }

  await fs.mkdir(STORAGE_ROOT, { recursive: true });
  const storageKey = `${Date.now()}-${crypto.randomUUID()}${ext}`;
  await fs.writeFile(resolveShareFilePath(storageKey), buffer);

  return {
    fileName: safeName,
    mimeType,
    size: buffer.byteLength,
    storageKey,
  };
}

export async function readShareFile(storageKey: string): Promise<Buffer> {
  return fs.readFile(resolveShareFilePath(storageKey));
}

export async function deleteShareFileQuietly(storageKey: string): Promise<void> {
  try {
    await fs.unlink(resolveShareFilePath(storageKey));
  } catch {
    // Ignore missing file cleanup errors
  }
}
