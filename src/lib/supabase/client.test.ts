import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AUTH_RATE_LIMIT, SIGN_IN_RATE_LIMIT } from "@/lib/finance/rate-limit";
import { resetRateLimits } from "@/lib/security/rate-limit";
import { setAuditSink } from "@/lib/security/audit-log";
import {
  createSupabaseClient,
  getSession,
  getSupabaseClient,
  onAuthStateChange,
  resetPassword,
  changePassword,
  signInWithPassword,
  signOut,
  signOutEverywhere,
  signUp,
  updateUserSettings,
} from "./client";

const { mockAuth, mockCreateClient } = vi.hoisted(() => ({
  mockAuth: {
    signUp: vi.fn(),
    signInWithPassword: vi.fn(),
    signOut: vi.fn(),
    signOutEverywhere: vi.fn(),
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
  mockAuth.signUp.mockReset();
  mockAuth.signInWithPassword.mockReset();
  mockAuth.signOut.mockReset();
  mockAuth.getSession.mockReset();
  mockAuth.onAuthStateChange.mockReset();
  mockAuth.resetPasswordForEmail.mockReset();
  mockAuth.updateUser.mockReset();
  mockCreateClient.mockReturnValue({ auth: mockAuth });
});

describe("createSupabaseClient", () => {
  it("creates a client with secure cookie options", () => {
    const client = createSupabaseClient(
      "https://example.supabase.co",
      "anon-key",
    );

    expect(client).toBeDefined();
    expect(mockCreateClient).toHaveBeenCalledWith(
      "https://example.supabase.co",
      "anon-key",
      {
        cookieOptions: {
          path: "/",
          sameSite: "lax",
          secure: false,
        },
      },
    );
  });
});

describe("getSupabaseClient", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("throws when the env vars are not configured", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", undefined);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", undefined);

    expect(() => getSupabaseClient()).toThrow(
      /NEXT_PUBLIC_SUPABASE_URL.*NEXT_PUBLIC_SUPABASE_ANON_KEY/,
    );
  });

  it("creates a client from the configured env vars", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");

    const client = getSupabaseClient();

    expect(client).toBeDefined();
    expect(mockCreateClient).toHaveBeenCalledWith(
      "https://example.supabase.co",
      "anon-key",
      {
        cookieOptions: {
          path: "/",
          sameSite: "lax",
          secure: false,
        },
      },
    );
  });
});

describe("auth helpers", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("signs a user up with email and a strong password", async () => {
    mockAuth.signUp.mockResolvedValue({
      data: { user: { id: "user-1" } },
      error: null,
    });

    const result = await signUp({
      email: "  A@B.com  ",
      password: "StrongPass1!",
    });

    expect(mockAuth.signUp).toHaveBeenCalledWith({
      email: "a@b.com",
      password: "StrongPass1!",
    });
    expect(result).toEqual({ data: { user: { id: "user-1" } }, error: null });
  });

  it("refuses a weak password before calling Supabase Auth", async () => {
    const result = await signUp({ email: "a@b.com", password: "secret" });

    expect(mockAuth.signUp).not.toHaveBeenCalled();
    expect(result.error?.message).toMatch(/at least 12 characters/);
  });

  it("signs a user in with email and password", async () => {
    mockAuth.signInWithPassword.mockResolvedValue({
      data: { user: { id: "user-1" } },
      error: null,
    });

    const result = await signInWithPassword({
      email: "  A@B.com  ",
      password: "secret",
    });

    expect(mockAuth.signInWithPassword).toHaveBeenCalledWith({
      email: "a@b.com",
      password: "secret",
    });
    expect(result).toEqual({ data: { user: { id: "user-1" } }, error: null });
  });

  it("rejects an invalid sign-in email before calling Supabase", async () => {
    const result = await signInWithPassword({
      email: "not-an-email",
      password: "secret",
    });

    expect(result.error?.message).toBe("Enter a valid email address.");
    expect(result.error?.status).toBe(400);
    expect(mockAuth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("throttles repeated sign-in attempts for the same email", async () => {
    mockAuth.signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: null,
    });

    for (let i = 0; i < SIGN_IN_RATE_LIMIT.limit; i += 1) {
      const result = await signInWithPassword({
        email: "a@b.com",
        password: "secret",
      });
      expect(result.error).toBeNull();
    }

    const blocked = await signInWithPassword({
      email: "a@b.com",
      password: "secret",
    });

    expect(blocked.error?.message).toMatch(/Too many attempts/);
    expect(mockAuth.signInWithPassword).toHaveBeenCalledTimes(SIGN_IN_RATE_LIMIT.limit);
  });

  it("applies sign-in throttling case-insensitively for the same account", async () => {
    mockAuth.signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: null,
    });

    for (let i = 0; i < SIGN_IN_RATE_LIMIT.limit; i += 1) {
      const result = await signInWithPassword({
        email: i % 2 === 0 ? "A@B.COM" : "  a@b.com  ",
        password: "secret",
      });
      expect(result.error).toBeNull();
    }

    const blocked = await signInWithPassword({
      email: "a@b.com",
      password: "secret",
    });
    expect(blocked.error?.message).toMatch(/Too many attempts/);
    expect(mockAuth.signInWithPassword).toHaveBeenCalledTimes(SIGN_IN_RATE_LIMIT.limit);
  });

  it("locks out after repeated failed sign-ins and resets on success", async () => {
    mockAuth.signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { name: "AuthApiError", message: "Invalid login credentials", status: 400 },
    });

    for (let i = 0; i < SIGN_IN_RATE_LIMIT.limit; i += 1) {
      const result = await signInWithPassword({
        email: "a@b.com",
        password: "wrong",
      });
      expect(result.error?.message).toBe("Invalid login credentials");
    }

    // The next attempt is blocked before calling Supabase (backoff/lockout).
    const blocked = await signInWithPassword({
      email: "a@b.com",
      password: "wrong",
    });
    expect(blocked.error?.message).toMatch(/Too many attempts/);
    expect(mockAuth.signInWithPassword).toHaveBeenCalledTimes(SIGN_IN_RATE_LIMIT.limit);

    // A different account is unaffected.
    mockAuth.signInWithPassword.mockResolvedValueOnce({
      data: { user: { id: "user-2" }, session: null },
      error: null,
    });
    const other = await signInWithPassword({
      email: "other@b.com",
      password: "secret",
    });
    expect(other.error).toBeNull();
  });

  it("clears failed sign-in backoff after a successful login", async () => {
    mockAuth.signInWithPassword
      .mockResolvedValueOnce({
        data: { user: null, session: null },
        error: { name: "AuthApiError", message: "Invalid login credentials", status: 400 },
      })
      .mockResolvedValueOnce({
        data: { user: { id: "user-1" }, session: null },
        error: null,
      })
      .mockResolvedValue({
        data: { user: { id: "user-1" }, session: null },
        error: null,
      });

    const failed = await signInWithPassword({ email: "a@b.com", password: "wrong" });
    expect(failed.error?.message).toBe("Invalid login credentials");

    const ok = await signInWithPassword({ email: "a@b.com", password: "right" });
    expect(ok.error).toBeNull();

    // Failure history is cleared so backoff does not escalate, while the
    // normal per-window throttle still applies.
    for (let i = 0; i < SIGN_IN_RATE_LIMIT.limit - 2; i += 1) {
      const result = await signInWithPassword({ email: "a@b.com", password: "right" });
      expect(result.error).toBeNull();
    }
    const blocked = await signInWithPassword({
      email: "a@b.com",
      password: "right",
    });
    expect(blocked.error?.message).toMatch(/Too many attempts/);
  });

  it("sends a password reset email", async () => {
    mockAuth.resetPasswordForEmail.mockResolvedValue({ error: null });

    const result = await resetPassword("  A@B.com  ");

    expect(mockAuth.resetPasswordForEmail).toHaveBeenCalledWith("a@b.com");
    expect(result).toEqual({ error: null });
  });

  it("rejects an invalid password reset email before calling Supabase", async () => {
    const result = await resetPassword("not-an-email");

    expect(result.error?.message).toBe("Enter a valid email address.");
    expect(result.error?.status).toBe(400);
    expect(mockAuth.resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it("records security audit events for auth flows without secrets", async () => {
    mockAuth.signUp.mockResolvedValue({
      data: { user: { id: "u-1" }, session: null },
      error: null,
    });
    mockAuth.signInWithPassword.mockResolvedValue({
      data: { user: { id: "u-1" }, session: null },
      error: null,
    });
    mockAuth.resetPasswordForEmail.mockResolvedValue({ error: null });
    mockAuth.signOut.mockResolvedValue({ error: null });
    mockAuth.updateUser.mockResolvedValue({ data: { user: { id: "u-1" } }, error: null });

    await signUp({ email: "Alice@Example.com", password: "StrongPass1!" });
    await signInWithPassword({ email: "Alice@Example.com", password: "StrongPass1!" });
    await resetPassword("Alice@Example.com");
    await changePassword({
      email: "Alice@Example.com",
      currentPassword: "OldPass123!xx",
      newPassword: "StrongPass1!2",
      confirmPassword: "StrongPass1!2",
    });
    await signOut();

    const types = auditSink.mock.calls.map((call) => (call[0] as { type: string }).type);
    expect(types).toEqual([
      "auth.sign_up",
      "auth.sign_in",
      "auth.password_reset_request",
      "auth.password_change",
      "auth.sign_out",
    ]);

    const serialized = JSON.stringify(auditSink.mock.calls);
    expect(serialized).toContain("al***@example.com");
    expect(serialized).not.toContain("StrongPass1!");
    expect(serialized).not.toContain("OldPass123!xx");
  });

  it("records a denied audit event when sign-in is rate limited", async () => {
    mockAuth.signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: null,
    });

    for (let i = 0; i < SIGN_IN_RATE_LIMIT.limit; i += 1) {
      await signInWithPassword({ email: "a@b.com", password: "secret" });
    }
    await signInWithPassword({ email: "a@b.com", password: "secret" });

    const denied = auditSink.mock.calls
      .map((call) => call[0] as { type: string; outcome: string; target?: string })
      .find((event) => event.type === "security.rate_limited");
    expect(denied).toMatchObject({
      type: "security.rate_limited",
      outcome: "denied",
      target: "auth.sign_in",
    });
  });

  it("throttles repeated sign-up attempts for the same email", async () => {
    mockAuth.signUp.mockResolvedValue({
      data: { user: { id: "user-1" }, session: null },
      error: null,
    });

    for (let i = 0; i < AUTH_RATE_LIMIT.limit; i += 1) {
      const result = await signUp({ email: "a@b.com", password: "StrongPass1!" });
      expect(result.error).toBeNull();
    }

    const blocked = await signUp({ email: "a@b.com", password: "StrongPass1!" });
    expect(blocked.error?.message).toMatch(/Too many attempts/);
    expect(mockAuth.signUp).toHaveBeenCalledTimes(AUTH_RATE_LIMIT.limit);
  });

  it("throttles repeated password reset requests for the same email", async () => {
    mockAuth.resetPasswordForEmail.mockResolvedValue({ error: null });

    for (let i = 0; i < AUTH_RATE_LIMIT.limit; i += 1) {
      const result = await resetPassword("a@b.com");
      expect(result.error).toBeNull();
    }

    const blocked = await resetPassword("a@b.com");
    expect(blocked.error?.message).toMatch(/Too many attempts/);
    expect(mockAuth.resetPasswordForEmail).toHaveBeenCalledTimes(
      AUTH_RATE_LIMIT.limit,
    );
  });

  it("does not count a rejected sign-up attempt against the sign-in limit", async () => {
    const weak = await signUp({ email: "a@b.com", password: "weak" });
    expect(weak.error?.message).toMatch(/at least 12 characters/);

    mockAuth.signInWithPassword.mockResolvedValue({
      data: { user: { id: "user-1" }, session: null },
      error: null,
    });

    for (let i = 0; i < SIGN_IN_RATE_LIMIT.limit; i += 1) {
      const result = await signInWithPassword({ email: "a@b.com", password: "ok" });
      expect(result.error).toBeNull();
    }

    const blocked = await signInWithPassword({ email: "a@b.com", password: "ok" });
    expect(blocked.error?.message).toMatch(/Too many attempts/);
  });

  it("throttles repeated password change attempts for the same account", async () => {
    mockAuth.signInWithPassword.mockResolvedValue({ error: null });
    mockAuth.updateUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });

    for (let i = 0; i < AUTH_RATE_LIMIT.limit; i += 1) {
      const result = await changePassword({
        email: "a@b.com",
        currentPassword: "OldPass123!xx",
        newPassword: "StrongPass1!2",
        confirmPassword: "StrongPass1!2",
      });
      expect(result.error).toBeNull();
    }

    const blocked = await changePassword({
      email: "a@b.com",
      currentPassword: "OldPass123!xx",
      newPassword: "StrongPass1!2",
      confirmPassword: "StrongPass1!2",
    });
    expect(blocked.error?.message).toMatch(/Too many attempts/);
    expect(mockAuth.signInWithPassword).toHaveBeenCalledTimes(AUTH_RATE_LIMIT.limit);
  });

  it("signs the current user out of the local session by default", async () => {
    mockAuth.signOut.mockResolvedValue({ error: null });

    const result = await signOut();

    expect(mockAuth.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(result).toEqual({ error: null });
  });

  it("can revoke sessions on every device", async () => {
    mockAuth.signOut.mockResolvedValue({ error: null });

    const result = await signOut("global");

    expect(mockAuth.signOut).toHaveBeenCalledWith({ scope: "global" });
    expect(result).toEqual({ error: null });
  });

  it("exposes a logout-everywhere helper", async () => {
    mockAuth.signOut.mockResolvedValue({ error: null });

    const result = await signOutEverywhere();

    expect(mockAuth.signOut).toHaveBeenCalledWith({ scope: "global" });
    expect(result).toEqual({ error: null });
  });

  it("fetches the current session", async () => {
    mockAuth.getSession.mockResolvedValue({
      data: { session: { user: { id: "user-1" } } },
      error: null,
    });

    const result = await getSession();

    expect(mockAuth.getSession).toHaveBeenCalledOnce();
    expect(result).toEqual({
      data: { session: { user: { id: "user-1" } } },
      error: null,
    });
  });

  it("subscribes to auth state changes and returns a subscription", () => {
    const callback = vi.fn();
    const unsubscribe = vi.fn();
    mockAuth.onAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe } },
    });

    const result = onAuthStateChange(callback);

    expect(mockAuth.onAuthStateChange).toHaveBeenCalledWith(callback);
    result.data.subscription.unsubscribe();
    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it("persists profile and preferences in auth user metadata", async () => {
    mockAuth.updateUser.mockResolvedValue({ error: null });

    const result = await updateUserSettings({
      displayName: "Ada Lovelace",
      currency: "EUR",
      theme: "dark",
      accentColor: "blue",
    });

    expect(mockAuth.updateUser).toHaveBeenCalledWith({
      data: {
        display_name: "Ada Lovelace",
        currency: "EUR",
        theme: "dark",
        accent_color: "blue",
      },
    });
    expect(result).toEqual({ error: null });
  });
  it("changes a password after re-authenticating the current password", async () => {
    mockAuth.signInWithPassword.mockResolvedValue({ error: null });
    mockAuth.updateUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });

    const result = await changePassword({
      email: "a@b.com",
      currentPassword: "OldPass123!xx",
      newPassword: "StrongPass1!2",
      confirmPassword: "StrongPass1!2",
    });

    expect(mockAuth.signInWithPassword).toHaveBeenCalledWith({
      email: "a@b.com",
      password: "OldPass123!xx",
    });
    expect(mockAuth.updateUser).toHaveBeenCalledWith({ password: "StrongPass1!2" });
    expect(result.error).toBeNull();
  });

  it("rejects password change when re-authentication fails", async () => {
    mockAuth.signInWithPassword.mockResolvedValue({ error: { message: "bad" } });

    const result = await changePassword({
      email: "a@b.com",
      currentPassword: "wrong",
      newPassword: "StrongPass1!2",
      confirmPassword: "StrongPass1!2",
    });

    expect(mockAuth.updateUser).not.toHaveBeenCalled();
    expect(result.error?.message).toMatch(/Current password is incorrect/);
  });

  it("rejects password change when the new password is weak", async () => {
    const result = await changePassword({
      email: "a@b.com",
      currentPassword: "OldPass123!xx",
      newPassword: "weak",
      confirmPassword: "weak",
    });

    expect(mockAuth.signInWithPassword).not.toHaveBeenCalled();
    expect(result.error?.message).toMatch(/at least 12 characters/);
  });
});
