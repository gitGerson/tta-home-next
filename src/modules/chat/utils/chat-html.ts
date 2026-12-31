import DOMPurify from "isomorphic-dompurify";

const ALLOWED_TAGS = [
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "strike",
  "code",
  "a",
  "span",
];

const ALLOWED_ATTR = [
  "href",
  "target",
  "rel",
  "class",
  "data-type",
  "data-id",
  "data-label",
  "data-username",
];

/**
 * Sanitize TipTap HTML output before rendering in the browser.
 * Safe against XSS; restricts links to http/https/mailto.
 */
export function sanitizeChatHtml(raw: string): string {
  if (!raw) return "";
  const clean = DOMPurify.sanitize(raw, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOWED_URI_REGEXP: /^(?:https?|mailto):/i,
  });
  return clean;
}

/**
 * Convert HTML or plain text into a compact single-line preview snippet
 * (for conversation list previews and quoted reply banners).
 */
export function stripChatHtml(raw: string, maxLength = 120): string {
  if (!raw) return "";
  const text = raw
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/p>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();

  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength - 1).trimEnd()}…`;
}

export function formatChatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
