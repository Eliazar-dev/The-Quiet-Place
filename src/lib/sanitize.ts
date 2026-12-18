import DOMPurify from "dompurify";

// Strict allowlist matching what the TipTap editor can produce.
// No attributes are allowed, which blocks event handlers, styles and URLs.
const ALLOWED_TAGS = [
  "p",
  "br",
  "h1",
  "h2",
  "h3",
  "h4",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "ul",
  "ol",
  "li",
  "blockquote",
  "pre",
  "code",
  "hr",
];

const ALLOWED_ATTR: string[] = [];

/**
 * Sanitizes stored journal HTML before it is rendered or handed to the editor.
 * On the server (no DOM) it returns an empty string; callers should only render
 * sanitized output after mount so stored XSS never reaches the page.
 */
export function sanitizeHtml(html: string): string {
  if (typeof window === "undefined" || !html) return "";
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    FORBID_TAGS: ["style", "script", "iframe", "object", "embed", "form", "input", "button", "select", "textarea", "svg", "math", "link", "meta"],
  });
}
