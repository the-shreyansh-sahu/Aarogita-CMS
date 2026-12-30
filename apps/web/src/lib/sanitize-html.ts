/**
 * Strict lightweight HTML sanitizer for TipTap rich-text content.
 * Works identically on Node.js server routes and browser client previews.
 * Strips script/style/iframe/object/embed tags, inline event handlers, and javascript: URIs.
 */
export function sanitizeRichHtml(rawHtml: string): string {
  if (!rawHtml) return "";
  return rawHtml
    .replace(/<(script|style|iframe|object|embed|svg|math|form|input|button|textarea|select)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<(script|style|iframe|object|embed|svg|math|form|input|button|textarea|select|meta|link|base)\b[^>]*\/?>/gi, "")
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\s+(href|src|xlink:href)\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*'|javascript:[^\s>]+)/gi, "")
    .replace(/\s+(href|src)\s*=\s*(?:"\s*data:(?!image\/(?:png|jpeg|jpg|webp|gif))[^"]*"|'\s*data:(?!image\/(?:png|jpeg|jpg|webp|gif))[^']*')/gi, "");
}
