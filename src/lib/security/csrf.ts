/**
 * CSRF protection for mutating requests.
 *
 * The app authenticates with cookie-backed Supabase sessions, so a browser
 * could be tricked into sending a state-changing request that carries those
 * cookies. Mutations in this app go to Supabase directly from the browser with
 * a bearer token, but we still reject cross-site mutating requests at the edge
 * as defense in depth for any cookie-authenticated route handler.
 *
 * Pure helpers only — no I/O — so the policy is unit-testable.
 */

export const SAFE_METHODS = ["GET", "HEAD", "OPTIONS"] as const;

export type SafeMethod = (typeof SAFE_METHODS)[number];

export type CsrfReason =
  | "safe-method"
  | "same-origin"
  | "trusted-origin"
  | "missing-origin"
  | "origin-mismatch";

export interface CsrfCheckResult {
  allowed: boolean;
  reason: CsrfReason;
}

export function isSafeMethod(method: string): boolean {
  return (SAFE_METHODS as readonly string[]).includes(method.toUpperCase());
}

function normalizeOrigin(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed).origin;
  } catch {
    return null;
  }
}

function originFromReferer(referer: string | null | undefined): string | null {
  return normalizeOrigin(referer);
}

/**
 * Build the set of origins that are allowed to make mutating requests.
 * Always includes the request's own origin; optionally includes a configured
 * public site URL (e.g. the canonical production domain).
 */
export function buildAllowedOrigins(options: {
  requestOrigin: string;
  siteUrl?: string | null;
}): string[] {
  const origins = new Set<string>();
  const requestOrigin = normalizeOrigin(options.requestOrigin);
  if (requestOrigin) {
    origins.add(requestOrigin);
  }
  const siteOrigin = normalizeOrigin(options.siteUrl);
  if (siteOrigin) {
    origins.add(siteOrigin);
  }
  return [...origins];
}

/**
 * Decide whether a request may proceed based on its method and source origin.
 *
 * - Safe methods are always allowed.
 * - Mutating methods require an Origin (or Referer) that matches an allowed
 *   origin. Missing or mismatched origin is rejected.
 */
export function checkCsrf(options: {
  method: string;
  origin?: string | null;
  referer?: string | null;
  allowedOrigins: readonly string[];
}): CsrfCheckResult {
  if (isSafeMethod(options.method)) {
    return { allowed: true, reason: "safe-method" };
  }

  const source = normalizeOrigin(options.origin) ?? originFromReferer(options.referer);
  if (!source) {
    return { allowed: false, reason: "missing-origin" };
  }

  const allowed = new Set(
    options.allowedOrigins
      .map((origin) => normalizeOrigin(origin))
      .filter((origin): origin is string => origin !== null),
  );

  // The request's own origin is always considered when provided by caller via
  // allowedOrigins; this check is an explicit same-origin signal.
  if (allowed.has(source)) {
    // Distinguish exact same-origin (first entry) for clearer diagnostics.
    const [primary] = options.allowedOrigins;
    if (normalizeOrigin(primary) === source) {
      return { allowed: true, reason: "same-origin" };
    }
    return { allowed: true, reason: "trusted-origin" };
  }

  return { allowed: false, reason: "origin-mismatch" };
}
