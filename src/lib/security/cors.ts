/**
 * CORS and public API-surface policy.
 *
 * This app has no public cross-origin data API. Browser access to Supabase uses
 * Supabase's own CORS settings; our Next.js routes serve same-origin app assets
 * only. These pure helpers make that contract explicit and testable so a future
 * route cannot accidentally expose data cross-origin.
 */

export const SAFE_CORS_METHODS = ["GET", "HEAD", "OPTIONS"] as const;

export type CorsReason =
  | "same-origin"
  | "trusted-origin"
  | "no-origin"
  | "origin-not-allowed"
  | "null-origin";

export interface CorsDecision {
  allowed: boolean;
  reason: CorsReason;
  allowOrigin: string | null;
}

export interface CorsOptions {
  requestOrigin: string | null | undefined;
  allowedOrigins: readonly string[];
  allowCredentials?: boolean;
  allowMethods?: readonly string[];
  allowHeaders?: readonly string[];
  maxAgeSeconds?: number;
}

type NormalizedOrigin =
  | { kind: "missing" }
  | { kind: "null" }
  | { kind: "invalid" }
  | { kind: "origin"; origin: string };

function parseOrigin(value: string | null | undefined): NormalizedOrigin {
  if (!value) return { kind: "missing" };
  const trimmed = value.trim();
  if (!trimmed) return { kind: "missing" };
  if (trimmed.toLowerCase() === "null") return { kind: "null" };
  try {
    return { kind: "origin", origin: new URL(trimmed).origin };
  } catch {
    return { kind: "invalid" };
  }
}

function normalizeOrigin(value: string | null | undefined): string | null {
  const parsed = parseOrigin(value);
  if (parsed.kind === "origin") return parsed.origin;
  if (parsed.kind === "null") return "null";
  return null;
}

export function normalizeOrigins(values: readonly (string | null | undefined)[]): string[] {
  const origins = new Set<string>();
  for (const value of values) {
    const origin = normalizeOrigin(value);
    if (origin && origin !== "null") origins.add(origin);
  }
  return [...origins];
}

/**
 * Decide whether a browser Origin may read a response. No origin (same-origin
 * or non-browser request) is allowed. Cross-origin is allowed only for an
 * explicit allowlist entry; "null" and unknown origins are denied.
 */
export function evaluateCorsRequest(options: {
  origin: string | null | undefined;
  allowedOrigins: readonly string[];
}): CorsDecision {
  const parsed = parseOrigin(options.origin);
  if (parsed.kind === "missing") {
    return { allowed: true, reason: "no-origin", allowOrigin: null };
  }
  if (parsed.kind === "null" || parsed.kind === "invalid") {
    return {
      allowed: false,
      reason: parsed.kind === "null" ? "null-origin" : "origin-not-allowed",
      allowOrigin: null,
    };
  }

  const origin = parsed.origin;
  const allowed = new Set(normalizeOrigins(options.allowedOrigins));
  if (allowed.has(origin)) {
    const [primary] = normalizeOrigins(options.allowedOrigins);
    return {
      allowed: true,
      reason: origin === primary ? "same-origin" : "trusted-origin",
      allowOrigin: origin,
    };
  }

  return { allowed: false, reason: "origin-not-allowed", allowOrigin: null };
}

/**
 * Build CORS response headers for an allowed cross-origin request. Returns an
 * empty record when CORS headers must not be emitted (no Origin, or disallowed
 * Origin) so callers never fall back to a wildcard.
 */
export function buildCorsHeaders(options: CorsOptions): Record<string, string> {
  const decision = evaluateCorsRequest({
    origin: options.requestOrigin,
    allowedOrigins: options.allowedOrigins,
  });

  if (!decision.allowed || !decision.allowOrigin) {
    return {};
  }

  const headers: Record<string, string> = {
    "Access-Control-Allow-Origin": decision.allowOrigin,
    Vary: "Origin",
  };

  // Credentials are only safe with an explicit origin (never "*").
  if (options.allowCredentials) {
    headers["Access-Control-Allow-Credentials"] = "true";
  }

  const methods = (options.allowMethods ?? []).map((method) => method.toUpperCase());
  if (methods.length > 0) {
    headers["Access-Control-Allow-Methods"] = [...new Set(methods)].join(", ");
  }

  const allowHeaders = (options.allowHeaders ?? []).map((header) => header.trim()).filter(Boolean);
  if (allowHeaders.length > 0) {
    headers["Access-Control-Allow-Headers"] = [...new Set(allowHeaders)].join(", ");
  }

  if (typeof options.maxAgeSeconds === "number" && Number.isFinite(options.maxAgeSeconds)) {
    headers["Access-Control-Max-Age"] = String(Math.max(0, Math.floor(options.maxAgeSeconds)));
  }

  return headers;
}

/**
 * Known Next.js route handlers owned by this app. Any new route handler must be
 * added here intentionally so the API surface stays reviewed.
 */
export const ALLOWED_ROUTE_HANDLERS = ["/sw"] as const;

export type AllowedRouteHandler = (typeof ALLOWED_ROUTE_HANDLERS)[number];

export function isAllowedRouteHandler(pathname: string): pathname is AllowedRouteHandler {
  return (ALLOWED_ROUTE_HANDLERS as readonly string[]).includes(pathname);
}
