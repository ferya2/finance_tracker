/**
 * URL sanitization for user- or API-sourced values rendered into href/src.
 *
 * React escapes text nodes, but it does not block dangerous URL schemes in
 * `href`/`src` attributes (e.g. `javascript:`). These helpers return a safe
 * URL string or null so callers can refuse to render an unsafe value.
 */

const SAFE_PROTOCOLS = new Set(["https:", "http:"]);

function hasControlChars(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

/**
 * Allow only absolute HTTP(S) URLs. Use for values that must never be a
 * relative path or a non-web scheme (e.g. signed storage URLs rendered as
 * image sources or external links).
 */
export function sanitizeHttpUrl(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || hasControlChars(trimmed)) return null;

  try {
    const url = new URL(trimmed);
    return SAFE_PROTOCOLS.has(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * Allow safe navigation targets: same-origin relative paths (`/...`, but not
 * protocol-relative `//...`), in-page hashes (`#...`), or absolute HTTP(S)
 * URLs. Everything else (including `javascript:`, `data:`, and blank values)
 * is rejected.
 */
export function sanitizeHref(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || hasControlChars(trimmed)) return null;

  if (trimmed.startsWith("#")) {
    return trimmed.length > 1 ? trimmed : null;
  }

  if (trimmed.startsWith("/")) {
    // Reject protocol-relative URLs like //evil.example.
    return trimmed.startsWith("//") ? null : trimmed;
  }

  return sanitizeHttpUrl(trimmed);
}
