import { describe, expect, it } from "vitest";
import {
  buildCorsHeaders,
  evaluateCorsRequest,
  isAllowedRouteHandler,
  normalizeOrigins,
} from "./cors";

describe("normalizeOrigins", () => {
  it("keeps valid origins and drops invalid/null values", () => {
    expect(
      normalizeOrigins([
        "https://app.example.com/path",
        "https://app.example.com/other",
        "http://localhost:3000",
        "null",
        "not-a-url",
        undefined,
      ]),
    ).toEqual(["https://app.example.com", "http://localhost:3000"]);
  });
});

describe("evaluateCorsRequest", () => {
  const allowed = ["https://app.example.com", "https://preview.example.com"];

  it("allows requests with no Origin header", () => {
    expect(evaluateCorsRequest({ origin: null, allowedOrigins: allowed })).toEqual({
      allowed: true,
      reason: "no-origin",
      allowOrigin: null,
    });
  });

  it("allows same-origin requests", () => {
    expect(
      evaluateCorsRequest({ origin: "https://app.example.com", allowedOrigins: allowed }),
    ).toEqual({
      allowed: true,
      reason: "same-origin",
      allowOrigin: "https://app.example.com",
    });
  });

  it("allows an explicit trusted origin", () => {
    expect(
      evaluateCorsRequest({ origin: "https://preview.example.com", allowedOrigins: allowed }),
    ).toEqual({
      allowed: true,
      reason: "trusted-origin",
      allowOrigin: "https://preview.example.com",
    });
  });

  it("rejects a cross-site origin", () => {
    expect(
      evaluateCorsRequest({ origin: "https://evil.example.com", allowedOrigins: allowed }),
    ).toEqual({ allowed: false, reason: "origin-not-allowed", allowOrigin: null });
  });

  it("rejects the literal null origin", () => {
    expect(evaluateCorsRequest({ origin: "null", allowedOrigins: allowed })).toEqual({
      allowed: false,
      reason: "null-origin",
      allowOrigin: null,
    });
  });

  it("rejects malformed origins", () => {
    expect(evaluateCorsRequest({ origin: "not-a-url", allowedOrigins: allowed })).toEqual({
      allowed: false,
      reason: "origin-not-allowed",
      allowOrigin: null,
    });
  });
});

describe("buildCorsHeaders", () => {
  const allowed = ["https://app.example.com"];

  it("returns no headers when there is no Origin", () => {
    expect(buildCorsHeaders({ requestOrigin: null, allowedOrigins: allowed })).toEqual({});
  });

  it("returns no headers for a disallowed Origin (never wildcard)", () => {
    expect(
      buildCorsHeaders({ requestOrigin: "https://evil.example.com", allowedOrigins: allowed }),
    ).toEqual({});
  });

  it("returns explicit origin headers for an allowed Origin", () => {
    expect(
      buildCorsHeaders({
        requestOrigin: "https://app.example.com",
        allowedOrigins: allowed,
        allowCredentials: true,
        allowMethods: ["GET", "head", "OPTIONS"],
        allowHeaders: ["Content-Type", "Authorization"],
        maxAgeSeconds: 600,
      }),
    ).toEqual({
      "Access-Control-Allow-Origin": "https://app.example.com",
      Vary: "Origin",
      "Access-Control-Allow-Credentials": "true",
      "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Max-Age": "600",
    });
  });

  it("never emits wildcard allow-origin", () => {
    const headers = buildCorsHeaders({
      requestOrigin: "https://app.example.com",
      allowedOrigins: allowed,
      allowMethods: ["GET"],
    });
    expect(headers["Access-Control-Allow-Origin"]).not.toBe("*");
  });
});

describe("isAllowedRouteHandler", () => {
  it("allows the known app-owned route handlers", () => {
    expect(isAllowedRouteHandler("/sw")).toBe(true);
  });

  it("rejects unknown API-style paths", () => {
    expect(isAllowedRouteHandler("/api")).toBe(false);
    expect(isAllowedRouteHandler("/api/users")).toBe(false);
    expect(isAllowedRouteHandler("/dashboard")).toBe(false);
  });
});
