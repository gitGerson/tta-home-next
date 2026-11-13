const HTML_TAG_REGEX = /<\/?[a-z][\s\S]*>/i;

/**
 * Returns true if the string contains HTML markup (e.g. TipTap output).
 */
export function isHtmlContent(value: string | null | undefined): boolean {
  if (!value) return false;
  return HTML_TAG_REGEX.test(value);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Converts legacy plain-text (with \n newlines) into TipTap-compatible HTML paragraphs
 * so line breaks are preserved when loading existing flows into the rich text editor.
 */
export function plainTextToHtml(value: string | null | undefined): string {
  if (!value) return "";
  if (isHtmlContent(value)) return value;

  const lines = value.split(/\r?\n/);
  return lines
    .map((line) => (line.length > 0 ? `<p>${escapeHtml(line)}</p>` : "<p></p>"))
    .join("");
}

/**
 * Strips HTML tags and decodes common entities into clean plain text
 * for compact previews (canvas nodes, reuse dropdown snippets, etc.).
 */
export function stripHtmlToText(value: string | null | undefined): string {
  if (!value) return "";
  if (!isHtmlContent(value)) return value.trim();

  return value
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/(p|div|li|h[1-6]|blockquote)>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}
