import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AUTH_RATE_LIMIT, SIGN_IN_RATE_LIMIT } from "@/lib/finance/rate-limit";
import { resetRateLimits } from "@/lib/security/rate-limit";
import { setAuditSink } from "@/lib/security/audit-log";
import {
  changePassword,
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
  mockCreateClient.mockReset();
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

describe("auth abuse: credential stuffing and brute force", () => {
  it("locks an account after repeated bad passwords and reports a generic retry message", async () => {
    mockAuth.signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { name: "AuthApiError", message: "Invalid login credentials", status: 400 },
    });

    for (let i = 0; i < SIGN_IN_RATE_LIMIT.limit; i += 1) {
      const result = await signInWithPassword({
        email: "victim@example.com",
        password: `wrong-password-${i}!`,
      });
      expect(result.error?.message).toBe("Invalid login credentials");
    }

    const blocked = await signInWithPassword({
      email: "victim@example.com",
      password: "another-guess!",
    });

    expect(blocked.error?.message).toMatch(/Too many attempts/);
    expect(blocked.error?.status).toBe(429);
    expect(mockAuth.signInWithPassword).toHaveBeenCalledTimes(SIGN_IN_RATE_LIMIT.limit);
  });

  it("applies lockout across case/whitespace email variants used by attackers", async () => {
    mockAuth.signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { name: "AuthApiError", message: "Invalid login credentials", status: 400 },
    });

    const variants = ["Victim@Example.com", "  victim@example.com  ", "VICTIM@EXAMPLE.COM"];
    for (let i = 0; i < SIGN_IN_RATE_LIMIT.limit; i += 1) {
      await signInWithPassword({
        email: variants[i % variants.length],
        password: "wrong-password!",
      });
    }

    const blocked = await signInWithPassword({
      email: "victim@example.com",
      password: "wrong-password!",
    });
    expect(blocked.error?.message).toMatch(/Too many attempts/);
    expect(mockAuth.signInWithPassword).toHaveBeenCalledTimes(SIGN_IN_RATE_LIMIT.limit);
  });

  it("does not let one account's abuse lock out a different account", async () => {
    mockAuth.signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { name: "AuthApiError", message: "Invalid login credentials", status: 400 },
    });

    for (let i = 0; i < SIGN_IN_RATE_LIMIT.limit; i += 1) {
      await signInWithPassword({ email: "target@example.com", password: "bad" });
    }
    expect((await signInWithPassword({ email: "target@example.com", password: "bad" })).error?.status).toBe(429);

    mockAuth.signInWithPassword.mockResolvedValueOnce({
      data: { user: { id: "other" }, session: null },
      error: null,
    });
    const other = await signInWithPassword({ email: "bystander@example.com", password: "correct" });
    expect(other.error).toBeNull();
  });
});

describe("auth abuse: sign-up and reset flooding", () => {
  it("rate-limits sign-up attempts per normalized email", async () => {
    mockAuth.signUp.mockResolvedValue({
      data: { user: { id: "u1" }, session: null },
      error: null,
    });

    for (let i = 0; i < AUTH_RATE_LIMIT.limit; i += 1) {
      const result = await signUp({ email: "  Flood@Example.com ", password: "StrongPass1!" });
      expect(result.error).toBeNull();
    }

    const blocked = await signUp({ email: "flood@example.com", password: "StrongPass1!" });
    expect(blocked.error?.message).toMatch(/Too many attempts/);
    expect(blocked.error?.status).toBe(429);
    expect(mockAuth.signUp).toHaveBeenCalledTimes(AUTH_RATE_LIMIT.limit);
  });

  it("rate-limits password reset requests per normalized email", async () => {
    mockAuth.resetPasswordForEmail.mockResolvedValue({ error: null });

    for (let i = 0; i < AUTH_RATE_LIMIT.limit; i += 1) {
      const result = await resetPassword("  Reset@Example.com ");
      expect(result.error).toBeNull();
    }

    const blocked = await resetPassword("reset@example.com");
    expect(blocked.error?.message).toMatch(/Too many attempts/);
    expect(blocked.error?.status).toBe(429);
    expect(mockAuth.resetPasswordForEmail).toHaveBeenCalledTimes(AUTH_RATE_LIMIT.limit);
  });

  it("rejects malformed sign-up payloads before calling Supabase", async () => {
    const badEmail = await signUp({ email: "not-an-email", password: "StrongPass1!" });
    expect(badEmail.error?.status).toBe(400);
    expect(mockAuth.signUp).not.toHaveBeenCalled();

    const weakPassword = await signUp({ email: "ok@example.com", password: "password" });
    expect(weakPassword.error?.message).toMatch(/at least 12 characters/);
    expect(mockAuth.signUp).not.toHaveBeenCalled();
  });

  it("rejects malformed reset emails before calling Supabase", async () => {
    const badEmail = await resetPassword("not-an-email");
    expect(badEmail.error?.status).toBe(400);
    expect(mockAuth.resetPasswordForEmail).not.toHaveBeenCalled();
  });
});

describe("auth abuse: password change", () => {
  it("requires current-password re-authentication and blocks wrong current password", async () => {
    mockAuth.signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { name: "AuthApiError", message: "Invalid login credentials", status: 400 },
    });

    const result = await changePassword({
      email: "owner@example.com",
      currentPassword: "wrong-current-pass",
      newPassword: "StrongPass1!2",
      confirmPassword: "StrongPass1!2",
    });

    expect(result.error?.message).toMatch(/Current password is incorrect/);
    expect(result.error?.status).toBe(401);
    expect(mockAuth.updateUser).not.toHaveBeenCalled();
  });

  it("rejects weak or mismatched password changes before re-auth", async () => {
    const weak = await changePassword({
      email: "owner@example.com",
      currentPassword: "OldPass123!xx",
      newPassword: "short",
      confirmPassword: "short",
    });
    expect(weak.error?.status).toBe(400);
    expect(mockAuth.signInWithPassword).not.toHaveBeenCalled();

    const mismatch = await changePassword({
      email: "owner@example.com",
      currentPassword: "OldPass123!xx",
      newPassword: "StrongPass1!2",
      confirmPassword: "StrongPass1!3",
    });
    expect(mismatch.error?.message).toMatch(/do not match/);
    expect(mockAuth.signInWithPassword).not.toHaveBeenCalled();
    expect(mockAuth.updateUser).not.toHaveBeenCalled();
  });

  it("rate-limits repeated password-change attempts per account", async () => {
    mockAuth.signInWithPassword.mockResolvedValue({
      data: { user: { id: "u1" }, session: null },
      error: null,
    });
    mockAuth.updateUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });

    for (let i = 0; i < AUTH_RATE_LIMIT.limit; i += 1) {
      const result = await changePassword({
        email: "owner@example.com",
        currentPassword: "OldPass123!xx",
        newPassword: "StrongPass1!2",
        confirmPassword: "StrongPass1!2",
      });
      expect(result.error).toBeNull();
    }

    const blocked = await changePassword({
      email: "owner@example.com",
      currentPassword: "OldPass123!xx",
      newPassword: "StrongPass1!2",
      confirmPassword: "StrongPass1!2",
    });
    expect(blocked.error?.message).toMatch(/Too many attempts/);
    expect(blocked.error?.status).toBe(429);
    expect(mockAuth.signInWithPassword).toHaveBeenCalledTimes(AUTH_RATE_LIMIT.limit);
  });

  it("records denied rate-limit audit events without leaking secrets", async () => {
    mockAuth.signInWithPassword.mockResolvedValue({
      data: { user: { id: "u1" }, session: null },
      error: null,
    });
    mockAuth.updateUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });

    for (let i = 0; i < AUTH_RATE_LIMIT.limit; i += 1) {
      await changePassword({
        email: "owner@example.com",
        currentPassword: "OldPass123!xx",
        newPassword: "StrongPass1!2",
        confirmPassword: "StrongPass1!2",
      });
    }
    await changePassword({
      email: "owner@example.com",
      currentPassword: "OldPass123!xx",
      newPassword: "StrongPass1!2",
      confirmPassword: "StrongPass1!2",
    });

    const denied = auditSink.mock.calls
      .map((call) => call[0] as { type: string; outcome: string; target?: string })
      .find((e) => e.type === "security.rate_limited" && e.target === "auth.password_change");
    expect(denied).toMatchObject({
      type: "security.rate_limited",
      outcome: "denied",
      target: "auth.password_change",
    });

    const serialized = JSON.stringify(auditSink.mock.calls);
    expect(serialized).not.toContain("OldPass123!xx");
    expect(serialized).not.toContain("StrongPass1!2");
  });
});
