import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";

const { mockGetUser } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
}));

const { mockCreateServerClient } = vi.hoisted(() => ({
  mockCreateServerClient: vi.fn(),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: mockCreateServerClient,
}));

describe("proxy", () => {
  beforeEach(() => {
    mockGetUser.mockReset();
    mockCreateServerClient.mockReset();
    mockCreateServerClient.mockImplementation(() => ({
      auth: { getUser: mockGetUser },
    }));
  });

  async function run(
    pathname: string,
    user: { id: string } | null,
    init?: { method?: string; origin?: string; referer?: string },
  ) {
    mockGetUser.mockResolvedValue({ data: { user } });
    const headers = new Headers();
    if (init?.origin !== undefined) headers.set("origin", init.origin);
    if (init?.referer !== undefined) headers.set("referer", init.referer);
    const request = new NextRequest(new URL(pathname, "https://example.com"), {
      method: init?.method,
      headers,
    });
    return proxy(request);
  }

  it("redirects unauthenticated users from /dashboard to /login", async () => {
    const response = await run("/dashboard", null);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://example.com/login");
  });

  it("redirects unauthenticated users from nested /dashboard routes to /login", async () => {
    const response = await run("/dashboard/settings", null);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://example.com/login");
  });

  it("redirects authenticated users away from /login to /dashboard", async () => {
    const response = await run("/login", { id: "user-1" });

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://example.com/dashboard");
  });

  it("redirects authenticated users away from /sign-up to /dashboard", async () => {
    const response = await run("/sign-up", { id: "user-1" });

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://example.com/dashboard");
  });

  it("passes through for authenticated users on /dashboard", async () => {
    const response = await run("/dashboard", { id: "user-1" });

    expect(response.status).toBe(200);
  });

  it("passes through for the public landing page when signed out", async () => {
    const response = await run("/", null);

    expect(response.status).toBe(200);
  });

  it("passes through for the login page when signed out", async () => {
    const response = await run("/login", null);

    expect(response.status).toBe(200);
  });

  it("configures the server client with secure session cookie options", async () => {
    await run("/dashboard", { id: "user-1" });

    expect(mockCreateServerClient).toHaveBeenCalledWith(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      expect.objectContaining({
        cookieOptions: { path: "/", sameSite: "lax", secure: false },
      }),
    );
  });

  it("rejects a cross-site POST before touching auth", async () => {
    const response = await run("/login", null, {
      method: "POST",
      origin: "https://evil.example.com",
    });

    expect(response.status).toBe(403);
    expect(mockCreateServerClient).not.toHaveBeenCalled();
  });

  it("rejects a mutating request with no origin", async () => {
    const response = await run("/dashboard", { id: "user-1" }, {
      method: "POST",
    });

    expect(response.status).toBe(403);
    expect(mockGetUser).not.toHaveBeenCalled();
  });

  it("allows same-origin POST requests", async () => {
    const response = await run("/dashboard", { id: "user-1" }, {
      method: "POST",
      origin: "https://example.com",
    });

    expect(response.status).toBe(200);
  });

  it("allows same-origin mutating requests via Referer fallback", async () => {
    const response = await run("/dashboard", { id: "user-1" }, {
      method: "DELETE",
      referer: "https://example.com/dashboard/settings",
    });

    expect(response.status).toBe(200);
  });
});
