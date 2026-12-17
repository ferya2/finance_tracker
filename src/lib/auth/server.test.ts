import { beforeEach, describe, expect, it, vi } from "vitest";

const { redirectMock, getUserMock } = vi.hoisted(() => ({
  redirectMock: vi.fn((path: string) => {
    throw new Error(`redirect:${path}`);
  }),
  getUserMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: getUserMock },
  }),
}));

import { getServerUser, requireServerUser } from "@/lib/auth/server";

describe("server auth guard", () => {
  beforeEach(() => {
    redirectMock.mockClear();
    getUserMock.mockReset();
  });

  it("returns null when there is no authenticated user", async () => {
    getUserMock.mockResolvedValue({ data: { user: null }, error: null });

    await expect(getServerUser()).resolves.toBeNull();
  });

  it("returns the user when the server session is valid", async () => {
    getUserMock.mockResolvedValue({
      data: { user: { id: "user-1", email: "a@example.com" } },
      error: null,
    });

    await expect(getServerUser()).resolves.toEqual({
      id: "user-1",
      email: "a@example.com",
    });
  });

  it("redirects to login when a protected server route has no user", async () => {
    getUserMock.mockResolvedValue({ data: { user: null }, error: null });

    await expect(requireServerUser()).rejects.toThrow("redirect:/login");
    expect(redirectMock).toHaveBeenCalledWith("/login");
  });

  it("returns the user instead of redirecting when authenticated", async () => {
    getUserMock.mockResolvedValue({
      data: { user: { id: "user-2" } },
      error: null,
    });

    await expect(requireServerUser()).resolves.toEqual({ id: "user-2" });
    expect(redirectMock).not.toHaveBeenCalled();
  });
});
