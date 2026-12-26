import type { PostgrestError } from "@supabase/supabase-js";

const DEFAULT_MESSAGE = "Something went wrong. Please try again.";

/**
 * Messages we intentionally create (validation / rate limiting) are safe to
 * surface as-is because they contain no schema, stack, or secret details.
 */
function isAppError(error: Pick<PostgrestError, "code" | "hint">): boolean {
  return error.code === "P0001" || error.code === "429" || error.hint === "rate_limited";
}

function hasMessage(value: unknown): value is { message: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    "message" in value &&
    typeof (value as { message?: unknown }).message === "string"
  );
}

/** Detects messages that may leak schema, SQL, secrets, or stack traces. */
function looksUnsafe(message: string): boolean {
  if (message.length > 200) return true;
  if (message.includes("\n")) return true;
  // SQL / schema / internals / secrets
  if (/(select\s.+\sfrom|insert\s+into|update\s.+\sset|delete\s+from|relation\s+"|column\s+"|table\s+"|permission denied|violates\s+\w+\s+constraint|duplicate key|syntax error|postgres|pg_catalog|information_schema|stack|service_role|supabase_key|apikey|secret|bearer\s+[a-z0-9]|jwt|token=)/i.test(message)) {
    return true;
  }
  // common key-like blobs
  if (/[A-Za-z0-9_\-]{32,}\.[A-Za-z0-9_\-]{20,}/.test(message)) return true;
  return false;
}

/**
 * Returns a client-safe message for a database error. App-authored errors
 * (validation and rate limits) keep their message; obviously unsafe messages are
 * replaced with a generic fallback so internal details (table names, SQL, stack
 * traces, keys) never reach the UI.
 */
export function safeDbErrorMessage(
  error: PostgrestError | { message?: string; code?: string; hint?: string } | null | undefined,
  fallback = DEFAULT_MESSAGE,
): string {
  if (!error) return fallback;

  const code = "code" in error ? error.code : undefined;
  const hint = "hint" in error ? error.hint : undefined;
  if (isAppError({ code: code ?? "", hint: hint ?? "" })) {
    return hasMessage(error) && error.message ? error.message : fallback;
  }

  const message = hasMessage(error) ? error.message : "";
  if (!message) return fallback;
  if (looksUnsafe(message)) return fallback;
  return message;
}

/**
 * Strips internal details from an unknown thrown value, returning only a safe
 * message. Never forwards stack traces or raw error objects to callers.
 */
export function safeUnknownMessage(
  error: unknown,
  fallback = DEFAULT_MESSAGE,
): string {
  if (error instanceof Error) {
    // Never expose stack traces. Only surface the message when it was explicitly
    // marked safe by our own code; otherwise fall back.
    const safe = (error as Error & { safeMessage?: boolean }).safeMessage === true;
    if (safe && error.message && !looksUnsafe(error.message)) return error.message;
    return fallback;
  }
  return fallback;
}

/**
 * Auth errors come from Supabase Auth. Their messages are generally user-safe
 * (e.g. "Invalid login credentials") but we still guard against leaking stack
 * traces or internal details.
 */
export function safeAuthErrorMessage(
  error: { message?: string } | null | undefined,
  fallback = DEFAULT_MESSAGE,
): string {
  const message = error?.message;
  if (!message) return fallback;
  if (looksUnsafe(message)) return fallback;
  return message;
}
