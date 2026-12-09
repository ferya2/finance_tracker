import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AUTH_RATE_LIMIT, WRITE_RATE_LIMIT } from "@/lib/finance/rate-limit";
import {
  checkAuthRateLimit,
  checkWriteRateLimit,
  rateLimitMessage,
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
      expect(checkAuthRateLimit("signin:a@b.com").allowed).toBe(true);
    }
    const blocked = checkAuthRateLimit("signin:a@b.com");
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBeGreaterThan(0);
  });

  it("tracks auth actions per key so one account cannot lock another", () => {
    for (let i = 0; i < AUTH_RATE_LIMIT.limit; i += 1) {
      checkAuthRateLimit("signin:a@b.com");
    }
    expect(checkAuthRateLimit("signin:a@b.com").allowed).toBe(false);
    expect(checkAuthRateLimit("signin:c@d.com").allowed).toBe(true);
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
