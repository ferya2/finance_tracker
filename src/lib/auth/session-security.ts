export type SignOutScope = "global" | "local" | "others";

export interface SessionCookieOptions {
  path: string;
  sameSite: "lax";
  secure: boolean;
}

export function sessionCookieOptions(isProduction: boolean): SessionCookieOptions {
  return {
    path: "/",
    sameSite: "lax",
    secure: isProduction,
  };
}

export function normalizeSignOutScope(scope: unknown): SignOutScope {
  return scope === "global" || scope === "others" ? scope : "local";
}
