import { createBrowserClient } from "@supabase/ssr";
import type {
  AuthChangeEvent,
  AuthError,
  Session,
  SupabaseClient,
} from "@supabase/supabase-js";
import {
  settingsToMetadata,
  type UserSettingsUpdate,
} from "@/lib/auth/settings";
import {
  normalizeSignOutScope,
  sessionCookieOptions,
  type SignOutScope,
} from "@/lib/auth/session-security";
import {
  validateLogin,
  validatePasswordChange,
  validateResetPassword,
  validateSignUp,
} from "@/lib/auth/validate";
import {
  checkAuthRateLimit,
  checkSignInRateLimit,
  clearFailedSignIns,
  rateLimitMessage,
  recordFailedSignIn,
} from "@/lib/security/rate-limit";
import { recordSecurityEvent } from "@/lib/security/audit-log";

export type { SupabaseClient };
export type { SignOutScope };

export interface Credentials {
  email: string;
  password: string;
}

// Cookie-based browser client (from @supabase/ssr) so the auth session is stored
// in cookies the Next.js proxy (middleware) can read. With the plain
// supabase-js client the session lives only in localStorage, the proxy sees no
// user, and a signed-in visitor gets bounced from /dashboard back to /login.
export function createSupabaseClient(
  supabaseUrl: string,
  supabaseAnonKey: string,
): SupabaseClient {
  return createBrowserClient(supabaseUrl, supabaseAnonKey, {
    cookieOptions: sessionCookieOptions(process.env.NODE_ENV === "production"),
  });
}

let browserClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
      "Missing Supabase environment variables: NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be set (see .env.example).",
    );
  }

  if (!browserClient) {
    browserClient = createSupabaseClient(supabaseUrl, supabaseAnonKey);
  }
  return browserClient;
}

function authError(name: string, message: string, status: number): AuthError {
  return { name, message, status } as unknown as AuthError;
}

export async function signUp({ email, password }: Credentials) {
  const normalizedEmail = email.trim().toLowerCase();
  const limit = checkAuthRateLimit(`signup:${normalizedEmail}`);
  if (!limit.allowed) {
    recordSecurityEvent({
      type: "security.rate_limited",
      outcome: "denied",
      target: "auth.sign_up",
      details: { email: normalizedEmail, retryAfterMs: limit.retryAfterMs },
    });
    return {
      data: { user: null, session: null },
      error: authError("AuthRateLimitError", rateLimitMessage(limit), 429),
    };
  }

  const errors = validateSignUp({ email, password });
  const message = errors.email ?? errors.password;
  if (message) {
    return {
      data: { user: null, session: null },
      error: authError("AuthValidationError", message, 400),
    };
  }

  const result = await getSupabaseClient().auth.signUp({
    email: normalizedEmail,
    password,
  });
  recordSecurityEvent({
    type: "auth.sign_up",
    outcome: result.error ? "failure" : "success",
    actorId: result.data.user?.id ?? null,
    details: { email: normalizedEmail },
  });
  return result;
}

export async function signInWithPassword({ email, password }: Credentials) {
  const normalizedEmail = email.trim().toLowerCase();
  const limit = checkSignInRateLimit(normalizedEmail);
  if (!limit.allowed) {
    recordSecurityEvent({
      type: "security.rate_limited",
      outcome: "denied",
      target: "auth.sign_in",
      details: { email: normalizedEmail, retryAfterMs: limit.retryAfterMs },
    });
    return {
      data: { user: null, session: null },
      error: authError("AuthRateLimitError", rateLimitMessage(limit), 429),
    };
  }

  const errors = validateLogin({ email, password });
  const message = errors.email ?? errors.password;
  if (message) {
    return {
      data: { user: null, session: null },
      error: authError("AuthValidationError", message, 400),
    };
  }

  const result = await getSupabaseClient().auth.signInWithPassword({
    email: normalizedEmail,
    password,
  });

  if (result.error) {
    recordFailedSignIn(normalizedEmail);
    recordSecurityEvent({
      type: "auth.sign_in",
      outcome: "failure",
      details: { email: normalizedEmail },
    });
  } else {
    clearFailedSignIns(normalizedEmail);
    recordSecurityEvent({
      type: "auth.sign_in",
      outcome: "success",
      actorId: result.data.user?.id ?? null,
      details: { email: normalizedEmail },
    });
  }

  return result;
}

export async function resetPassword(email: string) {
  const normalizedEmail = email.trim().toLowerCase();
  const limit = checkAuthRateLimit(`reset:${normalizedEmail}`);
  if (!limit.allowed) {
    recordSecurityEvent({
      type: "security.rate_limited",
      outcome: "denied",
      target: "auth.password_reset_request",
      details: { email: normalizedEmail, retryAfterMs: limit.retryAfterMs },
    });
    return {
      data: {},
      error: authError("AuthRateLimitError", rateLimitMessage(limit), 429),
    };
  }

  const errors = validateResetPassword({ email });
  if (errors.email) {
    return {
      data: {},
      error: authError("AuthValidationError", errors.email, 400),
    };
  }

  const result = await getSupabaseClient().auth.resetPasswordForEmail(normalizedEmail);
  recordSecurityEvent({
    type: "auth.password_reset_request",
    outcome: result.error ? "failure" : "success",
    details: { email: normalizedEmail },
  });
  return result;
}

export async function changePassword({
  email,
  currentPassword,
  newPassword,
  confirmPassword,
}: {
  email: string;
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}) {
  const normalizedEmail = email.trim().toLowerCase();
  const limit = checkAuthRateLimit(`password:${normalizedEmail}`);
  if (!limit.allowed) {
    recordSecurityEvent({
      type: "security.rate_limited",
      outcome: "denied",
      target: "auth.password_change",
      details: { email: normalizedEmail, retryAfterMs: limit.retryAfterMs },
    });
    return {
      data: { user: null },
      error: authError("AuthRateLimitError", rateLimitMessage(limit), 429),
    };
  }

  const errors = validatePasswordChange({
    currentPassword,
    newPassword,
    confirmPassword,
  });
  const message =
    errors.currentPassword ?? errors.newPassword ?? errors.confirmPassword;
  if (message) {
    return {
      data: { user: null },
      error: authError("AuthValidationError", message, 400),
    };
  }

  const client = getSupabaseClient();
  const reauth = await client.auth.signInWithPassword({
    email: normalizedEmail,
    password: currentPassword,
  });
  if (reauth.error) {
    recordSecurityEvent({
      type: "auth.password_change",
      outcome: "denied",
      details: { email: normalizedEmail, reason: "reauth_failed" },
    });
    return {
      data: { user: null },
      error: authError(
        "AuthReauthenticationError",
        "Current password is incorrect.",
        401,
      ),
    };
  }

  const result = await client.auth.updateUser({ password: newPassword });
  recordSecurityEvent({
    type: "auth.password_change",
    outcome: result.error ? "failure" : "success",
    actorId: result.data.user?.id ?? reauth.data.user?.id ?? null,
    details: { email: normalizedEmail },
  });
  return { data: { user: result.data.user }, error: result.error };
}

export async function signOut(scope?: SignOutScope) {
  const normalizedScope = normalizeSignOutScope(scope);
  const result = await getSupabaseClient().auth.signOut({
    scope: normalizedScope,
  });
  recordSecurityEvent({
    type: "auth.sign_out",
    outcome: result.error ? "failure" : "success",
    details: { scope: normalizedScope },
  });
  return result;
}

export async function signOutEverywhere() {
  return signOut("global");
}

export async function getSession() {
  return getSupabaseClient().auth.getSession();
}

export function onAuthStateChange(
  callback: (event: AuthChangeEvent, session: Session | null) => void,
) {
  return getSupabaseClient().auth.onAuthStateChange(callback);
}

export async function updateUserSettings(settings: UserSettingsUpdate) {
  return getSupabaseClient().auth.updateUser({
    data: settingsToMetadata(settings),
  });
}
