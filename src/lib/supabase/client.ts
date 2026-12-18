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
import { validatePasswordChange, validateSignUp } from "@/lib/auth/validate";
import {
  checkAuthRateLimit,
  checkSignInRateLimit,
  clearFailedSignIns,
  rateLimitMessage,
  recordFailedSignIn,
} from "@/lib/security/rate-limit";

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
  const limit = checkAuthRateLimit(`signup:${email.trim().toLowerCase()}`);
  if (!limit.allowed) {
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

  return getSupabaseClient().auth.signUp({ email, password });
}

export async function signInWithPassword({ email, password }: Credentials) {
  const key = email.trim().toLowerCase();
  const limit = checkSignInRateLimit(key);
  if (!limit.allowed) {
    return {
      data: { user: null, session: null },
      error: authError("AuthRateLimitError", rateLimitMessage(limit), 429),
    };
  }

  const result = await getSupabaseClient().auth.signInWithPassword({
    email,
    password,
  });

  if (result.error) {
    recordFailedSignIn(key);
  } else {
    clearFailedSignIns(key);
  }

  return result;
}

export async function resetPassword(email: string) {
  const limit = checkAuthRateLimit(`reset:${email.trim().toLowerCase()}`);
  if (!limit.allowed) {
    return {
      data: {},
      error: authError("AuthRateLimitError", rateLimitMessage(limit), 429),
    };
  }
  return getSupabaseClient().auth.resetPasswordForEmail(email);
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
  const limit = checkAuthRateLimit(`password:${email.trim().toLowerCase()}`);
  if (!limit.allowed) {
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
    email,
    password: currentPassword,
  });
  if (reauth.error) {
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
  return { data: { user: result.data.user }, error: result.error };
}

export async function signOut(scope?: SignOutScope) {
  return getSupabaseClient().auth.signOut({
    scope: normalizeSignOutScope(scope),
  });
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
