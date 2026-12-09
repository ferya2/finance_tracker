import {
  AUTH_RATE_LIMIT,
  createRateLimiter,
  WRITE_RATE_LIMIT,
  type RateLimitResult,
} from "@/lib/finance/rate-limit";

// One process-wide limiter. Each action key gets its own bucket, so a burst of
// writes never blocks sign-in and vice versa.
const limiter = createRateLimiter(() => Date.now());

/** Throttle an auth action (sign up / sign in / password reset). */
export function checkAuthRateLimit(scope: string): RateLimitResult {
  return limiter.check(`auth:${scope}`, AUTH_RATE_LIMIT);
}

/** Throttle a database/storage write action. */
export function checkWriteRateLimit(scope: string): RateLimitResult {
  return limiter.check(`write:${scope}`, WRITE_RATE_LIMIT);
}

/** Clear all buckets — used between tests to keep them isolated. */
export function resetRateLimits(): void {
  limiter.reset();
}

/** Human-readable retry hint, e.g. "try again in 12s". */
export function rateLimitMessage(result: RateLimitResult): string {
  const seconds = Math.max(1, Math.ceil(result.retryAfterMs / 1000));
  return `Too many attempts. Please try again in ${seconds}s.`;
}
