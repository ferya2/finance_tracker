import {
  AUTH_RATE_LIMIT,
  createRateLimiter,
  signInLockoutRule,
  SIGN_IN_RATE_LIMIT,
  WRITE_RATE_LIMIT,
  type RateLimitResult,
} from "@/lib/finance/rate-limit";

// One process-wide limiter. Each action key gets its own bucket, so a burst of
// writes never blocks sign-in and vice versa.
const limiter = createRateLimiter(() => Date.now());
const failedSignIns = new Map<string, number>();

/** Throttle an auth action (sign up / sign in / password reset). */
export function checkAuthRateLimit(scope: string): RateLimitResult {
  return limiter.check(`auth:${scope}`, AUTH_RATE_LIMIT);
}

/**
 * Throttle a sign-in attempt with progressive lockout. Failed attempts are
 * tracked per key so repeated bad passwords trigger a growing backoff window;
 * a successful sign-in clears that history.
 */
export function checkSignInRateLimit(scope: string): RateLimitResult {
  const failures = failedSignIns.get(scope) ?? 0;
  return limiter.check(
    `auth:signin:${scope}`,
    signInLockoutRule(failures),
  );
}

/** Record a failed sign-in so the next attempt backs off harder. */
export function recordFailedSignIn(scope: string): void {
  failedSignIns.set(scope, (failedSignIns.get(scope) ?? 0) + 1);
}

/** Clear failed sign-in history after a successful sign-in. */
export function clearFailedSignIns(scope: string): void {
  failedSignIns.delete(scope);
}

/** Throttle a database/storage write action. */
export function checkWriteRateLimit(scope: string): RateLimitResult {
  return limiter.check(`write:${scope}`, WRITE_RATE_LIMIT);
}

/** Clear all buckets — used between tests to keep them isolated. */
export function resetRateLimits(): void {
  limiter.reset();
  failedSignIns.clear();
}

export { SIGN_IN_RATE_LIMIT };

/** Human-readable retry hint, e.g. "try again in 12s". */
export function rateLimitMessage(result: RateLimitResult): string {
  const seconds = Math.max(1, Math.ceil(result.retryAfterMs / 1000));
  return `Too many attempts. Please try again in ${seconds}s.`;
}
