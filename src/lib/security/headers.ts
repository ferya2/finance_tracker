export interface SecurityHeader {
  key: string;
  value: string;
}

export interface SecurityHeadersOptions {
  isDev?: boolean;
  supabaseOrigin?: string | null;
}

function normalizeOrigin(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed).origin;
  } catch {
    return null;
  }
}

export function buildContentSecurityPolicy(
  options: SecurityHeadersOptions = {},
): string {
  const supabaseOrigin = normalizeOrigin(options.supabaseOrigin);
  const connectSrc = ["'self'", "https://*.supabase.co", "wss://*.supabase.co"];
  const imgSrc = ["'self'", "data:", "blob:", "https://*.supabase.co"];
  const scriptSrc = ["'self'", "'unsafe-inline'"];
  if (options.isDev) {
    scriptSrc.push("'unsafe-eval'");
    connectSrc.push("ws://localhost:*", "ws://127.0.0.1:*");
  }
  // If a concrete project origin is provided, include it explicitly too.
  if (supabaseOrigin) {
    connectSrc.push(supabaseOrigin, supabaseOrigin.replace(/^http/, "ws"));
    imgSrc.push(supabaseOrigin);
  }

  const directives = [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    `script-src ${[...new Set(scriptSrc)].join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src ${[...new Set(imgSrc)].join(" ")}`,
    "font-src 'self' data:",
    `connect-src ${[...new Set(connectSrc)].join(" ")}`,
    "worker-src 'self' blob:",
    "media-src 'self' blob:",
    "manifest-src 'self'",
    "upgrade-insecure-requests",
  ];

  return directives.join("; ");
}

export function buildSecurityHeaders(
  options: SecurityHeadersOptions = {},
): SecurityHeader[] {
  const headers: SecurityHeader[] = [
    { key: "Content-Security-Policy", value: buildContentSecurityPolicy(options) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value:
        "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
    },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    { key: "Cross-Origin-Resource-Policy", value: "same-site" },
    { key: "X-DNS-Prefetch-Control", value: "off" },
    { key: "Origin-Agent-Cluster", value: "?1" },
  ];

  if (!options.isDev) {
    headers.push({
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains; preload",
    });
  }

  return headers;
}

export function securityHeadersRecord(
  options: SecurityHeadersOptions = {},
): Record<string, string> {
  return Object.fromEntries(
    buildSecurityHeaders(options).map((header) => [header.key, header.value]),
  );
}
