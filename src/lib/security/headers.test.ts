import { describe, expect, it } from "vitest";
import {
  buildContentSecurityPolicy,
  buildSecurityHeaders,
  securityHeadersRecord,
} from "./headers";

describe("buildContentSecurityPolicy", () => {
  it("includes the core hardening directives", () => {
    const csp = buildContentSecurityPolicy();
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("upgrade-insecure-requests");
  });

  it("allows the Supabase project for network and images", () => {
    const csp = buildContentSecurityPolicy({
      supabaseOrigin: "https://abcd.supabase.co",
    });
    expect(csp).toContain("https://abcd.supabase.co");
    expect(csp).toContain("wss://abcd.supabase.co");
    expect(csp).toContain("img-src 'self' data: blob: https://*.supabase.co https://abcd.supabase.co");
  });

  it("keeps dev-only relaxations out of production policy", () => {
    const prod = buildContentSecurityPolicy({ isDev: false });
    const dev = buildContentSecurityPolicy({ isDev: true });
    expect(prod).not.toContain("'unsafe-eval'");
    expect(prod).not.toContain("ws://localhost:*");
    expect(dev).toContain("'unsafe-eval'");
    expect(dev).toContain("ws://localhost:*");
  });

  it("ignores an invalid supabase origin", () => {
    const csp = buildContentSecurityPolicy({ supabaseOrigin: "not-a-url" });
    expect(csp).not.toContain("not-a-url");
    expect(csp).toContain("https://*.supabase.co");
  });
});

describe("buildSecurityHeaders", () => {
  it("returns the expected baseline headers", () => {
    const headers = securityHeadersRecord({ isDev: false });
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["X-Frame-Options"]).toBe("DENY");
    expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["Cross-Origin-Opener-Policy"]).toBe("same-origin");
    expect(headers["Cross-Origin-Resource-Policy"]).toBe("same-site");
    expect(headers["X-DNS-Prefetch-Control"]).toBe("off");
    expect(headers["Origin-Agent-Cluster"]).toBe("?1");
    expect(headers["Permissions-Policy"]).toContain("camera=()");
    expect(headers["Content-Security-Policy"]).toContain("default-src 'self'");
  });

  it("adds HSTS only outside development", () => {
    expect(buildSecurityHeaders({ isDev: false }).map((h) => h.key)).toContain(
      "Strict-Transport-Security",
    );
    expect(buildSecurityHeaders({ isDev: true }).map((h) => h.key)).not.toContain(
      "Strict-Transport-Security",
    );
  });

  it("sets a long HSTS max-age with includeSubDomains and preload", () => {
    const headers = securityHeadersRecord({ isDev: false });
    expect(headers["Strict-Transport-Security"]).toBe(
      "max-age=63072000; includeSubDomains; preload",
    );
  });
});
