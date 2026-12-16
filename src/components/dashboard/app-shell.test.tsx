import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SessionProvider } from "@/components/auth/session-provider";
import { AppShell } from "./app-shell";

const {
  mockUsePathname,
  mockPush,
  mockGetSession,
  mockOnAuthStateChange,
  mockSignOut,
} = vi.hoisted(() => ({
  mockUsePathname: vi.fn(),
  mockPush: vi.fn(),
  mockGetSession: vi.fn(),
  mockOnAuthStateChange: vi.fn(),
  mockSignOut: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => mockUsePathname(),
  useRouter: () => ({ push: mockPush }),
}));

vi.mock("@/lib/supabase/client", () => ({
  getSession: mockGetSession,
  onAuthStateChange: mockOnAuthStateChange,
  signOut: mockSignOut,
  signOutEverywhere: vi.fn(),
}));

vi.mock("@/components/use-user-data", () => ({
  USER_DATA_CHANGED_EVENT: "finance:user-data-changed",
  useUserData: () => ({
    status: "ready",
    data: { transactions: [], categories: [], budgets: [] },
    error: null,
    reload: vi.fn(),
  }),
}));

vi.mock("@/components/use-recurring-entries", () => ({
  useRecurringEntries: () => [],
}));

vi.mock("@/components/dashboard/onboarding-wizard", () => ({
  OnboardingWizard: ({ userId }: { userId: string }) => (
    <div data-testid="onboarding-wizard">{userId}</div>
  ),
}));

function stubMatchMedia(matches: boolean) {
  const mediaQueryList = {
    matches,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
  vi.stubGlobal("matchMedia", vi.fn(() => mediaQueryList));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const navItems: Array<[string, string]> = [
  ["Dashboard", "/dashboard"],
  ["Transactions", "/dashboard/transactions"],
  ["Accounts", "/dashboard/accounts"],
  ["Recurring", "/dashboard/recurring"],
  ["Categories", "/dashboard/categories"],
  ["Tags", "/dashboard/tags"],
  ["Budgets", "/dashboard/budgets"],
  ["Goals", "/dashboard/goals"],
  ["Reports", "/dashboard/reports"],
  ["Insights", "/dashboard/insights"],
  ["Settings", "/dashboard/settings"],
  ["Account", "/dashboard/account"],
];

function renderShell(pathname = "/dashboard") {
  mockUsePathname.mockReturnValue(pathname);
  return render(
    <SessionProvider>
      <AppShell>Shell content</AppShell>
    </SessionProvider>,
  );
}

beforeEach(() => {
  mockUsePathname.mockReset();
  mockGetSession.mockReset();
  mockOnAuthStateChange.mockReset();
  mockSignOut.mockReset();
  mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
  mockOnAuthStateChange.mockImplementation(() => ({
    data: { subscription: { unsubscribe: vi.fn() } },
  }));
  stubMatchMedia(true);
});

describe("AppShell", () => {
  it("provides a skip link to the main content", () => {
    renderShell();

    const skipLink = screen.getByRole("link", { name: "Skip to content" });
    expect(skipLink).toHaveAttribute("href", "#main-content");

    const main = screen.getByRole("main");
    expect(main).toHaveAttribute("id", "main-content");
    expect(main).toHaveAttribute("tabindex", "-1");
  });

  it("links every planned area from the sidebar", () => {
    mockGetSession.mockResolvedValue({
      data: {
        session: { user: { id: "user-1", email: "ada@example.com" } },
      },
      error: null,
    });
    renderShell();

    for (const [label, href] of navItems) {
      expect(screen.getByRole("link", { name: label })).toHaveAttribute(
        "href",
        href,
      );
    }
    expect(screen.getByText("Shell content")).toBeInTheDocument();
  });

  it("marks the current page as active", () => {
    mockGetSession.mockResolvedValue({
      data: {
        session: { user: { id: "user-1", email: "ada@example.com" } },
      },
      error: null,
    });
    renderShell("/dashboard/transactions");

    expect(
      screen.getByRole("link", { name: "Transactions" }),
    ).toHaveAttribute("aria-current", "page");
    expect(
      screen.getByRole("link", { name: "Dashboard" }),
    ).not.toHaveAttribute("aria-current");
  });

  it("flags Dashboard as active on the root dashboard route", async () => {
    mockGetSession.mockResolvedValue({
      data: {
        session: { user: { id: "user-1", email: "ada@example.com" } },
      },
      error: null,
    });
    renderShell("/dashboard");

    expect(
      await screen.findByRole("link", { name: "Dashboard" }),
    ).toHaveAttribute("aria-current", "page");
  });

  it("shows a log out control for signed-in users", async () => {
    mockGetSession.mockResolvedValue({
      data: {
        session: { user: { id: "user-1", email: "ada@example.com" } },
      },
      error: null,
    });
    renderShell();

    expect(
      await screen.findByRole("button", { name: "Log out" }),
    ).toBeInTheDocument();
  });

  it("shows the notification center for signed-in users", async () => {
    mockGetSession.mockResolvedValue({
      data: {
        session: { user: { id: "user-1", email: "ada@example.com" } },
      },
      error: null,
    });
    renderShell();

    expect(
      await screen.findByRole("button", { name: "Notifications" }),
    ).toBeInTheDocument();
  });

  it("offers the command palette for signed-in users", async () => {
    mockGetSession.mockResolvedValue({
      data: {
        session: { user: { id: "user-1", email: "ada@example.com" } },
      },
      error: null,
    });
    renderShell();

    expect(
      await screen.findByRole("button", { name: "Open command palette" }),
    ).toBeInTheDocument();
  });

  it("keeps the mobile header compact and defers keyboard tools to larger screens", async () => {
    mockGetSession.mockResolvedValue({
      data: {
        session: { user: { id: "user-1", email: "ada@example.com" } },
      },
      error: null,
    });
    renderShell();

    const paletteButton = await screen.findByRole("button", {
      name: "Open command palette",
    });
    expect(paletteButton.closest("div.hidden")).toHaveClass("sm:flex");
    expect(
      screen
        .getByRole("button", { name: "Notifications" })
        .closest("div.hidden"),
    ).toBeNull();

    expect(
      within(screen.getByRole("banner")).getByText("Finance Tracker"),
    ).toHaveClass("hidden", "sm:inline");
  });

  it("mounts the onboarding guide for the signed-in user", async () => {
    mockGetSession.mockResolvedValue({
      data: {
        session: { user: { id: "user-1", email: "ada@example.com" } },
      },
      error: null,
    });
    renderShell();

    expect(await screen.findByTestId("onboarding-wizard")).toHaveTextContent(
      "user-1",
    );
  });

  it("opens the mobile menu drawer with navigation", async () => {
    mockGetSession.mockResolvedValue({
      data: {
        session: { user: { id: "user-1", email: "ada@example.com" } },
      },
      error: null,
    });
    mockSignOut.mockResolvedValue({ error: null });
    const user = userEvent.setup();
    renderShell();

    await user.click(screen.getByRole("button", { name: "Open menu" }));

    expect(
      await screen.findByRole("dialog", { name: "Menu" }),
    ).toBeInTheDocument();
  });
});