import { describe, expect, it } from "vitest";
import {
  AUTH_RATE_LIMIT,
  createRateLimiter,
  evaluateRateLimit,
  SIGN_IN_RATE_LIMIT,
  signInLockoutRule,
  WRITE_RATE_LIMIT,
  type RateLimitRule,
} from "./rate-limit";

const RULE: RateLimitRule = { limit: 3, windowMs: 1000 };

describe("evaluateRateLimit", () => {
  it("allows attempts up to the limit and reports the remaining count", () => {
    let attempts: number[] = [];
    let result = evaluateRateLimit(attempts, RULE, 0);
    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(2);
    expect(result.attempts).toEqual([0]);

    attempts = result.attempts;
    result = evaluateRateLimit(attempts, RULE, 100);
    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(1);

    attempts = result.attempts;
    result = evaluateRateLimit(attempts, RULE, 200);
    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(0);
    expect(result.attempts).toEqual([0, 100, 200]);
  });

  it("denies the attempt once the limit is reached and reports the retry delay", () => {
    const result = evaluateRateLimit([0, 100, 200], RULE, 300);
    expect(result.allowed).toBe(false);
    expect(result.remaining).toBe(0);
    // The oldest attempt (0) ages out of the window at 1000ms.
    expect(result.resetAt).toBe(1000);
    expect(result.retryAfterMs).toBe(700);
    // A denied attempt is not recorded.
    expect(result.attempts).toEqual([0, 100, 200]);
  });

  it("rolls the window forward as old attempts expire", () => {
    const result = evaluateRateLimit([0, 100, 200], RULE, 1000);
    // Attempt at exactly `now - windowMs` is expired.
    expect(result.allowed).toBe(true);
    expect(result.attempts).toEqual([100, 200, 1000]);
    expect(result.remaining).toBe(0);
  });

  it("prunes attempts that are outside the window", () => {
    const result = evaluateRateLimit([-5000, 0, 10], RULE, 50);
    expect(result.allowed).toBe(true);
    expect(result.attempts).toEqual([0, 10, 50]);
  });

  it("sorts unsorted attempts and ignores non-finite values", () => {
    const result = evaluateRateLimit([300, 100, Number.NaN, 200], RULE, 400);
    expect(result.allowed).toBe(false);
    expect(result.attempts).toEqual([100, 200, 300]);
    expect(result.retryAfterMs).toBe(700);
  });

  it("ignores attempts recorded in the future", () => {
    const result = evaluateRateLimit([900], RULE, 100);
    expect(result.allowed).toBe(true);
    expect(result.attempts).toEqual([100]);
  });

  it("denies everything when the rule is non-positive", () => {
    const zero = evaluateRateLimit([], { limit: 0, windowMs: 1000 }, 0);
    expect(zero.allowed).toBe(false);
    expect(zero.retryAfterMs).toBe(1000);

    const noWindow = evaluateRateLimit([], { limit: 5, windowMs: 0 }, 0);
    expect(noWindow.allowed).toBe(false);
  });

  it("computes resetAt from the earliest active attempt", () => {
    const result = evaluateRateLimit([100], RULE, 200);
    expect(result.resetAt).toBe(1100);
  });
});

describe("createRateLimiter", () => {
  it("keeps a separate bucket per key", () => {
    const now = 0;
    const limiter = createRateLimiter(() => now);

    expect(limiter.check("a", RULE).allowed).toBe(true);
    expect(limiter.check("a", RULE).allowed).toBe(true);
    expect(limiter.check("a", RULE).allowed).toBe(true);
    expect(limiter.check("a", RULE).allowed).toBe(false);

    // Another key has its own allowance.
    expect(limiter.check("b", RULE).allowed).toBe(true);
  });

  it("uses the injected clock so the window advances deterministically", () => {
    let now = 0;
    const limiter = createRateLimiter(() => now);

    limiter.check("k", RULE);
    limiter.check("k", RULE);
    limiter.check("k", RULE);
    expect(limiter.check("k", RULE).allowed).toBe(false);

    now = 1000;
    expect(limiter.check("k", RULE).allowed).toBe(true);
  });

  it("resets a single bucket or all buckets", () => {
    const limiter = createRateLimiter(() => 0);

    for (let i = 0; i < RULE.limit; i += 1) {
      limiter.check("a", RULE);
      limiter.check("b", RULE);
    }
    expect(limiter.check("a", RULE).allowed).toBe(false);

    limiter.reset("a");
    expect(limiter.check("a", RULE).allowed).toBe(true);
    expect(limiter.check("b", RULE).allowed).toBe(false);

    limiter.reset();
    expect(limiter.check("b", RULE).allowed).toBe(true);
  });
});

describe("signInLockoutRule", () => {
  it("uses the base rule before the threshold is exceeded", () => {
    expect(signInLockoutRule(0)).toEqual(SIGN_IN_RATE_LIMIT);
    expect(signInLockoutRule(SIGN_IN_RATE_LIMIT.limit - 1)).toEqual(
      SIGN_IN_RATE_LIMIT,
    );
  });

  it("extends the lockout window as failures grow", () => {
    const atLimit = signInLockoutRule(SIGN_IN_RATE_LIMIT.limit);
    const overLimit = signInLockoutRule(SIGN_IN_RATE_LIMIT.limit + 2);
    expect(atLimit.windowMs).toBe(SIGN_IN_RATE_LIMIT.windowMs * 2);
    expect(overLimit.windowMs).toBe(SIGN_IN_RATE_LIMIT.windowMs * 4);
    expect(overLimit.limit).toBe(SIGN_IN_RATE_LIMIT.limit);
  });

  it("clamps negative or fractional attempts", () => {
    expect(signInLockoutRule(-3)).toEqual(SIGN_IN_RATE_LIMIT);
    expect(signInLockoutRule(SIGN_IN_RATE_LIMIT.limit + 0.9)).toEqual(
      signInLockoutRule(SIGN_IN_RATE_LIMIT.limit),
    );
  });
});

describe("default rules", () => {
  it("are positive and bounded", () => {
    for (const rule of [AUTH_RATE_LIMIT, SIGN_IN_RATE_LIMIT, WRITE_RATE_LIMIT]) {
      expect(rule.limit).toBeGreaterThan(0);
      expect(rule.windowMs).toBeGreaterThan(0);
    }
    expect(SIGN_IN_RATE_LIMIT.limit).toBeLessThanOrEqual(AUTH_RATE_LIMIT.limit);
    expect(AUTH_RATE_LIMIT.limit).toBeLessThan(WRITE_RATE_LIMIT.limit);
  });
});
