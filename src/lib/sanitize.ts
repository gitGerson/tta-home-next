import DOMPurify from "isomorphic-dompurify";

/**
 * Permitted HTML formatting tags produced by Tiptap and standard rich text editors.
 */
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
  "pre",
  "ul",
  "ol",
  "li",
  "a",
  "span",
  "blockquote",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "#text",
];

/**
 * Permitted attributes for permitted tags.
 */
const ALLOWED_ATTR = ["href", "target", "rel", "class", "title"];

/**
 * Sanitize untrusted or user-supplied rich text HTML.
 * Neutralizes scripts, javascript: protocol URIs, iframes, SVG event vectors, and on* attributes.
 *
 * @param dirtyHtml - Raw HTML string to sanitize
 * @returns Clean, safe HTML string
 */
export function sanitizeHtml(dirtyHtml: string | null | undefined): string {
  if (!dirtyHtml || typeof dirtyHtml !== "string") {
    return "";
  }

  return DOMPurify.sanitize(dirtyHtml, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_ARIA_ATTR: false,
    ALLOW_DATA_ATTR: false,
    KEEP_CONTENT: false,
    FORBID_TAGS: [
      "script",
      "iframe",
      "object",
      "embed",
      "svg",
      "style",
      "form",
      "input",
      "button",
      "link",
      "meta",
      "textarea",
      "select",
      "option",
    ],
    FORBID_ATTR: [
      "style",
      "onerror",
      "onload",
      "onclick",
      "onmouseover",
      "onfocus",
      "onblur",
      "formaction",
    ],
  });
}

