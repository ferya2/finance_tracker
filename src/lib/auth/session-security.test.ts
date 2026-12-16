import { describe, expect, it } from "vitest";
import {
  normalizeSignOutScope,
  sessionCookieOptions,
} from "./session-security";

describe("sessionCookieOptions", () => {
  it("uses secure, lax, site-wide cookies in production", () => {
    expect(sessionCookieOptions(true)).toEqual({
      path: "/",
      sameSite: "lax",
      secure: true,
    });
  });

  it("allows non-secure cookies for local http development", () => {
    expect(sessionCookieOptions(false)).toEqual({
      path: "/",
      sameSite: "lax",
      secure: false,
    });
  });
});

describe("normalizeSignOutScope", () => {
  it("defaults to local scope for safety", () => {
    expect(normalizeSignOutScope(undefined)).toBe("local");
    expect(normalizeSignOutScope(null)).toBe("local");
    expect(normalizeSignOutScope("bogus")).toBe("local");
  });

  it("preserves explicit global and other-device scopes", () => {
    expect(normalizeSignOutScope("global")).toBe("global");
    expect(normalizeSignOutScope("others")).toBe("others");
    expect(normalizeSignOutScope("local")).toBe("local");
  });
});
