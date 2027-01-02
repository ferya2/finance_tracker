import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AUTH_RATE_LIMIT, SIGN_IN_RATE_LIMIT } from "@/lib/finance/rate-limit";
import { setAuditSink } from "./audit-log";
import { buildCorsHeaders, evaluateCorsRequest } from "./cors";
import { checkCsrf } from "./csrf";
import { buildSecurityHeaders, securityHeadersRecord } from "./headers";
import { auditInjection } from "./injection";
import { resetRateLimits } from "./rate-limit";
import { safeAuthErrorMessage, safeDbErrorMessage, safeUnknownMessage } from "./safe-error";
import { auditEnvironment } from "./secrets";
import {
  resetPassword,
  signInWithPassword,
  signUp,
} from "@/lib/supabase/client";

const { mockAuth, mockCreateClient } = vi.hoisted(() => ({
  mockAuth: {
    signUp: vi.fn(),
    signInWithPassword: vi.fn(),
    signOut: vi.fn(),
    getSession: vi.fn(),
    onAuthStateChange: vi.fn(),
    resetPasswordForEmail: vi.fn(),
    updateUser: vi.fn(),
  },
  mockCreateClient: vi.fn(),
}));

vi.mock("@supabase/ssr", () => ({
  createBrowserClient: mockCreateClient,
}));

const auditSink = vi.fn();

beforeEach(() => {
  resetRateLimits();
  setAuditSink(auditSink);
  auditSink.mockReset();
  for (const fn of Object.values(mockAuth)) {
    fn.mockReset();
  }
  mockCreateClient.mockReturnValue({ auth: mockAuth });
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
});

afterEach(() => {
  setAuditSink(null);
  vi.unstubAllEnvs();
});

describe("security regression: auth input normalization and guard rails", () => {
  it("normalizes sign-in email before auth and rate-limit checks", async () => {
    mockAuth.signInWithPassword.mockResolvedValue({
      data: { user: { id: "u1" }, session: null },
      error: null,
    });

    await signInWithPassword({ email: "  Owner@Example.COM ", password: "correct-horse-battery" });

    expect(mockAuth.signInWithPassword).toHaveBeenCalledWith({
      email: "owner@example.com",
      password: "correct-horse-battery",
    });
  });

  it("rejects malformed sign-in before calling Supabase", async () => {
    const result = await signInWithPassword({ email: "not-an-email", password: "x" });

    expect(result.error?.status).toBe(400);
    expect(mockAuth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("normalizes and validates sign-up/reset before calling Supabase", async () => {
    mockAuth.signUp.mockResolvedValue({ data: { user: { id: "u1" }, session: null }, error: null });
    mockAuth.resetPasswordForEmail.mockResolvedValue({ error: null });

    await signUp({ email: "  New@Example.com ", password: "StrongPass1!" });
    await resetPassword("  Reset@Example.com ");

    expect(mockAuth.signUp).toHaveBeenCalledWith({
      email: "new@example.com",
      password: "StrongPass1!",
    });
    expect(mockAuth.resetPasswordForEmail).toHaveBeenCalledWith("reset@example.com");

    const badReset = await resetPassword("bad-email");
    expect(badReset.error?.status).toBe(400);
  });

  it("locks sign-in after repeated failures and does not leak provider internals", async () => {
    mockAuth.signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { name: "AuthApiError", message: "Invalid login credentials", status: 400 },
    });

    for (let i = 0; i < SIGN_IN_RATE_LIMIT.limit; i += 1) {
      await signInWithPassword({ email: "victim@example.com", password: "wrong" });
    }
    const blocked = await signInWithPassword({ email: "victim@example.com", password: "wrong" });

    expect(blocked.error?.status).toBe(429);
    expect(blocked.error?.message).toMatch(/Too many attempts/);
    expect(mockAuth.signInWithPassword).toHaveBeenCalledTimes(SIGN_IN_RATE_LIMIT.limit);
  });

  it("rate-limits sign-up floods per normalized email", async () => {
    mockAuth.signUp.mockResolvedValue({ data: { user: { id: "u1" }, session: null }, error: null });

    for (let i = 0; i < AUTH_RATE_LIMIT.limit; i += 1) {
      await signUp({ email: "Flood@Example.com", password: "StrongPass1!" });
    }
    const blocked = await signUp({ email: " flood@example.com ", password: "StrongPass1!" });

    expect(blocked.error?.status).toBe(429);
    expect(mockAuth.signUp).toHaveBeenCalledTimes(AUTH_RATE_LIMIT.limit);
  });
});

describe("security regression: safe errors and secret redaction boundaries", () => {
  it("never surfaces internal DB details to clients", () => {
    const message = safeDbErrorMessage({
      message: 'select * from users; relation "transactions" leaked token=abc',
      code: "42P01",
      details: "",
      hint: "",
      name: "PostgrestError",
    } as never);

    expect(message).toBe("Something went wrong. Please try again.");
    expect(message).not.toMatch(/select|relation|token|transactions/i);
  });

  it("keeps explicitly safe app/auth messages but hides unsafe ones", () => {
    expect(safeAuthErrorMessage({ message: "Invalid login credentials" })).toBe("Invalid login credentials");
    expect(safeAuthErrorMessage({ message: "service_role leaked" })).toBe(
      "Something went wrong. Please try again.",
    );
    expect(safeUnknownMessage(new Error("stack/secret leak"))).toBe(
      "Something went wrong. Please try again.",
    );
  });

  it("flags privileged env secrets, especially public-prefixed ones", () => {
    const findings = auditEnvironment({
      NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY: "leak",
      SUPABASE_SERVICE_ROLE_KEY: "leak",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "ok-public-anon",
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
    });

    expect(findings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY", reason: "public-secret" }),
        expect.objectContaining({ name: "SUPABASE_SERVICE_ROLE_KEY", reason: "forbidden-secret" }),
      ]),
    );
  });
});

describe("security regression: browser/request hardening", () => {
  it("ships baseline security headers and HSTS only in production", () => {
    const prod = securityHeadersRecord({ isDev: false, supabaseOrigin: "https://example.supabase.co" });
    const dev = securityHeadersRecord({ isDev: true });

    expect(prod["X-Frame-Options"]).toBe("DENY");
    expect(prod["X-Content-Type-Options"]).toBe("nosniff");
    expect(prod["Content-Security-Policy"]).toContain("default-src 'self'");
    expect(prod["Content-Security-Policy"]).toContain("https://example.supabase.co");
    expect(prod["Strict-Transport-Security"]).toContain("max-age=");
    expect(dev["Strict-Transport-Security"]).toBeUndefined();
  });

  it("rejects cross-site mutating requests and missing origins", () => {
    const allowedOrigins = ["https://app.example.com"];

    expect(checkCsrf({ method: "POST", origin: "https://evil.example.com", allowedOrigins }).allowed).toBe(false);
    expect(checkCsrf({ method: "POST", origin: null, referer: null, allowedOrigins }).allowed).toBe(false);
    expect(checkCsrf({ method: "POST", origin: "https://app.example.com", allowedOrigins }).allowed).toBe(true);
    expect(checkCsrf({ method: "GET", origin: "https://evil.example.com", allowedOrigins }).allowed).toBe(true);
  });

  it("never emits wildcard CORS and only allows explicit origins", () => {
    const allowedOrigins = ["https://app.example.com"];

    expect(evaluateCorsRequest({ origin: "https://evil.example.com", allowedOrigins })).toEqual({
      allowed: false,
      reason: "origin-not-allowed",
      allowOrigin: null,
    });
    expect(buildCorsHeaders({ requestOrigin: "https://evil.example.com", allowedOrigins })).toEqual({});
    expect(buildCorsHeaders({ requestOrigin: "https://app.example.com", allowedOrigins })).toEqual({
      "Access-Control-Allow-Origin": "https://app.example.com",
      Vary: "Origin",
    });

    const all = buildSecurityHeaders({ isDev: false }).map((h) => h.value).join("\n");
    expect(all).not.toContain("Access-Control-Allow-Origin: *");
  });
});

describe("security regression: query-construction guard rails", () => {
  it("flags raw SQL / dynamic table interpolation and allows parameterized builder usage", () => {
    expect(auditInjection("supabase.from('transactions').select('*').eq('id', userInput)")).toEqual([]);

    const rawSql = auditInjection("db.query(`select * from users where id=${id}`)");
    expect(rawSql.some((f) => f.reason === "raw-sql-executor")).toBe(true);

    const dynamicTable = auditInjection("supabase.from(`transactions_${tenant}`)");
    expect(dynamicTable).toEqual(
      expect.arrayContaining([expect.objectContaining({ reason: "dynamic-table-name" })]),
    );
  });
});
