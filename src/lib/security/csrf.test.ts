import { describe, expect, it } from "vitest";
import {
  buildAllowedOrigins,
  checkCsrf,
  isSafeMethod,
  SAFE_METHODS,
} from "./csrf";

describe("isSafeMethod", () => {
  it("treats GET, HEAD and OPTIONS as safe regardless of case", () => {
    for (const method of SAFE_METHODS) {
      expect(isSafeMethod(method)).toBe(true);
      expect(isSafeMethod(method.toLowerCase())).toBe(true);
    }
  });

  it("treats mutating methods as unsafe", () => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      expect(isSafeMethod(method)).toBe(false);
    }
  });
});

describe("buildAllowedOrigins", () => {
  it("always includes the request origin", () => {
    expect(
      buildAllowedOrigins({ requestOrigin: "https://app.example.com" }),
    ).toEqual(["https://app.example.com"]);
  });

  it("includes a configured site URL when it is a valid origin", () => {
    expect(
      buildAllowedOrigins({
        requestOrigin: "https://preview.example.com",
        siteUrl: "https://app.example.com",
      }),
    ).toEqual(["https://preview.example.com", "https://app.example.com"]);
  });

  it("dedupes when site URL matches the request origin", () => {
    expect(
      buildAllowedOrigins({
        requestOrigin: "https://app.example.com",
        siteUrl: "https://app.example.com/path",
      }),
    ).toEqual(["https://app.example.com"]);
  });

  it("ignores invalid site URLs", () => {
    expect(
      buildAllowedOrigins({
        requestOrigin: "https://app.example.com",
        siteUrl: "not-a-url",
      }),
    ).toEqual(["https://app.example.com"]);
  });
});

describe("checkCsrf", () => {
  const allowed = ["https://app.example.com", "https://preview.example.com"];

  it("allows safe methods without an origin", () => {
    expect(checkCsrf({ method: "GET", allowedOrigins: allowed })).toEqual({
      allowed: true,
      reason: "safe-method",
    });
    expect(checkCsrf({ method: "HEAD", allowedOrigins: allowed })).toEqual({
      allowed: true,
      reason: "safe-method",
    });
    expect(checkCsrf({ method: "OPTIONS", allowedOrigins: allowed })).toEqual({
      allowed: true,
      reason: "safe-method",
    });
  });

  it("allows a mutating request from the same origin", () => {
    expect(
      checkCsrf({
        method: "POST",
        origin: "https://app.example.com",
        allowedOrigins: allowed,
      }),
    ).toEqual({ allowed: true, reason: "same-origin" });
  });

  it("allows a mutating request from another trusted origin", () => {
    expect(
      checkCsrf({
        method: "POST",
        origin: "https://preview.example.com",
        allowedOrigins: allowed,
      }),
    ).toEqual({ allowed: true, reason: "trusted-origin" });
  });

  it("falls back to Referer when Origin is missing", () => {
    expect(
      checkCsrf({
        method: "DELETE",
        referer: "https://app.example.com/dashboard/settings",
        allowedOrigins: allowed,
      }),
    ).toEqual({ allowed: true, reason: "same-origin" });
  });

  it("rejects a mutating request with a missing origin and referer", () => {
    expect(checkCsrf({ method: "POST", allowedOrigins: allowed })).toEqual({
      allowed: false,
      reason: "missing-origin",
    });
  });

  it("rejects a mutating request from a cross-site origin", () => {
    expect(
      checkCsrf({
        method: "POST",
        origin: "https://evil.example.com",
        allowedOrigins: allowed,
      }),
    ).toEqual({ allowed: false, reason: "origin-mismatch" });
  });

  it("rejects a mutating request with a cross-site referer", () => {
    expect(
      checkCsrf({
        method: "PATCH",
        referer: "https://evil.example.com/attack",
        allowedOrigins: allowed,
      }),
    ).toEqual({ allowed: false, reason: "origin-mismatch" });
  });

  it("rejects malformed origin values", () => {
    expect(
      checkCsrf({
        method: "POST",
        origin: "not-a-url",
        allowedOrigins: allowed,
      }),
    ).toEqual({ allowed: false, reason: "missing-origin" });
  });

  it("rejects when there are no allowed origins", () => {
    expect(
      checkCsrf({
        method: "POST",
        origin: "https://app.example.com",
        allowedOrigins: [],
      }),
    ).toEqual({ allowed: false, reason: "origin-mismatch" });
  });
});
