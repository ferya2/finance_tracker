/**
 * Pure sliding-window rate limiting. Time is always passed in by the caller so
 * the logic stays deterministic and unit-testable — no clock or I/O in here.
 */

/** How many attempts are allowed inside a rolling window. */
export interface RateLimitRule {
  /** Maximum number of attempts allowed within the window. */
  limit: number;
  /** Window length in milliseconds. */
  windowMs: number;
}

/** The outcome of checking one keyed bucket against a rule. */
export interface RateLimitResult {
  /** Whether the caller may proceed with the attempt. */
  allowed: boolean;
  /** How many attempts are still available in the current window. */
  remaining: number;
  /** Milliseconds until the caller may retry; `0` when allowed. */
  retryAfterMs: number;
  /** Timestamp (ms) when the current window rolls over. */
  resetAt: number;
  /** Attempt timestamps to persist and pass back on the next check. */
  attempts: number[];
}

/** A tiny per-key bucket store, with an injectable clock for tests. */
export interface RateLimiter {
  /** Record an attempt for `key` and report whether it is allowed. */
  check(key: string, rule: RateLimitRule): RateLimitResult;
  /** Clear one bucket, or every bucket when no key is given. */
  reset(key?: string): void;
}

/** Conservative client-side throttles used across the app. */
export const AUTH_RATE_LIMIT: RateLimitRule = { limit: 8, windowMs: 60_000 };
export const SIGN_IN_RATE_LIMIT: RateLimitRule = { limit: 5, windowMs: 60_000 };
export const WRITE_RATE_LIMIT: RateLimitRule = { limit: 40, windowMs: 60_000 };

/**
 * Login-specific rule that backs off harder after repeated failed attempts.
 * Each failed attempt within the window adds another full window of lockout on
 * top of the base retry delay, so brute-force guessing gets progressively
 * slower without blocking successful sign-ins.
 */
export function signInLockoutRule(failedAttempts: number): RateLimitRule {
  const base = SIGN_IN_RATE_LIMIT;
  const extra = Math.max(0, Math.floor(failedAttempts) - base.limit + 1);
  return { limit: base.limit, windowMs: base.windowMs * (1 + extra) };
}

function withinWindow(attempts: readonly number[], windowStart: number, now: number): number[] {
  return attempts
    .filter((at) => Number.isFinite(at) && at > windowStart && at <= now)
    .sort((a, b) => a - b);
}

/**
 * Evaluate one sliding window. Returns the decision plus the pruned list of
 * attempts to keep, appending `now` when the attempt is allowed. Attempts at or
 * before `now - windowMs` have aged out and are discarded.
 */
export function evaluateRateLimit(
  attempts: readonly number[],
  rule: RateLimitRule,
  now: number,
): RateLimitResult {
  const windowStart = now - rule.windowMs;
  const active = withinWindow(attempts, windowStart, now);

  const canTry = rule.limit > 0 && rule.windowMs > 0 && active.length < rule.limit;
  if (!canTry) {
    const oldest = active[0];
    const resetAt = oldest !== undefined ? oldest + rule.windowMs : now + rule.windowMs;
    const retryAfterMs = Math.max(0, resetAt - now);
    return {
      allowed: false,
      remaining: 0,
      retryAfterMs,
      resetAt,
      attempts: active,
    };
  }

  const next = [...active, now].sort((a, b) => a - b);
  const resetAt = next[0] + rule.windowMs;
  return {
    allowed: true,
    remaining: rule.limit - next.length,
    retryAfterMs: 0,
    resetAt,
    attempts: next,
  };
}

/**
 * Create a stateful limiter. `clock` supplies the current time in ms (e.g.
 * `Date.now` in the browser, a mutable counter in tests).
 */
export function createRateLimiter(clock: () => number): RateLimiter {
  const buckets = new Map<string, number[]>();

  return {
    check(key, rule) {
      const now = clock();
      const result = evaluateRateLimit(buckets.get(key) ?? [], rule, now);
      buckets.set(key, result.attempts);
      return result;
    },
    reset(key) {
      if (key === undefined) {
        buckets.clear();
      } else {
        buckets.delete(key);
      }
    },
  };
}
