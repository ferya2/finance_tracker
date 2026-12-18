import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AUTH_RATE_LIMIT, SIGN_IN_RATE_LIMIT, WRITE_RATE_LIMIT } from "@/lib/finance/rate-limit";
import {
  checkAuthRateLimit,
  checkSignInRateLimit,
  checkWriteRateLimit,
  clearFailedSignIns,
  rateLimitMessage,
  recordFailedSignIn,
  resetRateLimits,
} from "./rate-limit";

beforeEach(() => {
  resetRateLimits();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-09T00:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("security rate limiter", () => {
  it("allows auth attempts up to the configured limit, then blocks", () => {
    for (let i = 0; i < AUTH_RATE_LIMIT.limit; i += 1) {
      expect(checkAuthRateLimit("signup:a@b.com").allowed).toBe(true);
    }
    const blocked = checkAuthRateLimit("signup:a@b.com");
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBeGreaterThan(0);
  });

  it("tracks auth actions per key so one account cannot lock another", () => {
    for (let i = 0; i < AUTH_RATE_LIMIT.limit; i += 1) {
      checkAuthRateLimit("signup:a@b.com");
    }
    expect(checkAuthRateLimit("signup:a@b.com").allowed).toBe(false);
    expect(checkAuthRateLimit("signup:c@d.com").allowed).toBe(true);
  });

  it("throttles writes independently of auth", () => {
    for (let i = 0; i < WRITE_RATE_LIMIT.limit; i += 1) {
      checkWriteRateLimit("transactions:create");
    }
    expect(checkWriteRateLimit("transactions:create").allowed).toBe(false);
    expect(checkAuthRateLimit("signup:a@b.com").allowed).toBe(true);
  });

  it("frees up after the window passes", () => {
    for (let i = 0; i < WRITE_RATE_LIMIT.limit; i += 1) {
      checkWriteRateLimit("transactions:create");
    }
    expect(checkWriteRateLimit("transactions:create").allowed).toBe(false);

    vi.advanceTimersByTime(WRITE_RATE_LIMIT.windowMs);
    expect(checkWriteRateLimit("transactions:create").allowed).toBe(true);
  });

  it("builds a friendly retry message", () => {
    const message = rateLimitMessage({
      allowed: false,
      remaining: 0,
      retryAfterMs: 12_400,
      resetAt: 0,
      attempts: [],
    });
    expect(message).toContain("13s");
  });
});

describe("sign-in lockout", () => {
  it("allows sign-in attempts up to the sign-in limit, then blocks", () => {
    for (let i = 0; i < SIGN_IN_RATE_LIMIT.limit; i += 1) {
      expect(checkSignInRateLimit("a@b.com").allowed).toBe(true);
    }
    const blocked = checkSignInRateLimit("a@b.com");
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBeGreaterThan(0);
  });

  it("applies progressive backoff after repeated failed sign-ins", () => {
    for (let i = 0; i < SIGN_IN_RATE_LIMIT.limit; i += 1) {
      recordFailedSignIn("a@b.com");
    }

    // Fill the (now stricter) window so the next attempt is denied.
    for (let i = 0; i < SIGN_IN_RATE_LIMIT.limit; i += 1) {
      expect(checkSignInRateLimit("a@b.com").allowed).toBe(true);
    }
    const blocked = checkSignInRateLimit("a@b.com");
    expect(blocked.allowed).toBe(false);
    // With one extra failure over the limit the window doubles.
    expect(blocked.retryAfterMs).toBeGreaterThan(SIGN_IN_RATE_LIMIT.windowMs);
  });

  it("clears failure history on a successful sign-in", () => {
    for (let i = 0; i < SIGN_IN_RATE_LIMIT.limit + 2; i += 1) {
      recordFailedSignIn("a@b.com");
    }

    clearFailedSignIns("a@b.com");

    for (let i = 0; i < SIGN_IN_RATE_LIMIT.limit; i += 1) {
      expect(checkSignInRateLimit("a@b.com").allowed).toBe(true);
    }
    expect(checkSignInRateLimit("a@b.com").allowed).toBe(false);
  });

  it("keeps lockout state per account", () => {
    for (let i = 0; i < SIGN_IN_RATE_LIMIT.limit; i += 1) {
      recordFailedSignIn("a@b.com");
      checkSignInRateLimit("a@b.com");
    }
    expect(checkSignInRateLimit("a@b.com").allowed).toBe(false);
    expect(checkSignInRateLimit("other@b.com").allowed).toBe(true);
  });

  it("resets lockout state with resetRateLimits", () => {
    for (let i = 0; i < SIGN_IN_RATE_LIMIT.limit; i += 1) {
      recordFailedSignIn("a@b.com");
      checkSignInRateLimit("a@b.com");
    }
    expect(checkSignInRateLimit("a@b.com").allowed).toBe(false);

    resetRateLimits();
    expect(checkSignInRateLimit("a@b.com").allowed).toBe(true);
  });
});
