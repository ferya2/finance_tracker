import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getRouteAction } from "@/lib/auth/routes";
import { sessionCookieOptions } from "@/lib/auth/session-security";
import { recordSecurityEvent } from "@/lib/security/audit-log";
import { buildAllowedOrigins, checkCsrf } from "@/lib/security/csrf";

export async function proxy(request: NextRequest) {
  const csrf = checkCsrf({
    method: request.method,
    origin: request.headers.get("origin"),
    referer: request.headers.get("referer"),
    allowedOrigins: buildAllowedOrigins({
      requestOrigin: request.nextUrl.origin,
      siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
    }),
  });

  if (!csrf.allowed) {
    recordSecurityEvent({
      type: "security.csrf_blocked",
      outcome: "denied",
      details: {
        reason: csrf.reason,
        method: request.method.toUpperCase(),
        path: request.nextUrl.pathname,
        origin: request.headers.get("origin"),
      },
    });
    return new NextResponse("Forbidden", { status: 403 });
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: sessionCookieOptions(process.env.NODE_ENV === "production"),
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          supabaseResponse = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            supabaseResponse.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const action = getRouteAction(request.nextUrl.pathname, !!user);

  if (action.type === "redirect") {
    const url = request.nextUrl.clone();
    url.pathname = action.destination;
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|offline.html|manifest.webmanifest|sw|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
