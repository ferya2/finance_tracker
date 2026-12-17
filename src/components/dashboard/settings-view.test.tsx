import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CurrencyProvider } from "@/components/currency-provider";
import { setAccentColor, setTheme } from "@/components/dark-mode-toggle";
import { SettingsView } from "./settings-view";

const { mockUseSession, mockUpdateUserSettings, mockChangePassword } = vi.hoisted(() => ({
  mockUseSession: vi.fn(),
  mockUpdateUserSettings: vi.fn(),
  mockChangePassword: vi.fn(),
}));

vi.mock("@/components/auth/session-provider", () => ({
  useSession: () => mockUseSession(),
}));

vi.mock("@/lib/supabase/client", () => ({
  updateUserSettings: mockUpdateUserSettings,
  changePassword: mockChangePassword,
}));

function stubMatchMedia(matches: boolean) {
  const mediaQueryList = {
    matches,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
  vi.stubGlobal("matchMedia", vi.fn(() => mediaQueryList));
}

function renderSettings() {
  return render(
    <CurrencyProvider userId="user-1">
      <SettingsView />
    </CurrencyProvider>,
  );
}

beforeEach(() => {
  stubMatchMedia(true);
  window.localStorage.clear();
  setTheme("light");
  setAccentColor("emerald");
  mockUseSession.mockReset();
  mockUseSession.mockReturnValue({
    status: "signedIn",
    user: {
      id: "user-1",
      email: "ada@example.com",
      settings: {
        displayName: "Ada Lovelace",
        currency: "USD",
        theme: "light",
        accentColor: "emerald",
      },
    },
    signOut: vi.fn(),
    signOutEverywhere: vi.fn(),
  });
  mockUpdateUserSettings.mockReset();
  mockUpdateUserSettings.mockResolvedValue({ error: null });
  mockChangePassword.mockReset();
  mockChangePassword.mockResolvedValue({ error: null });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("SettingsView", () => {
  it("renders the signed-in profile and current preferences", () => {
    renderSettings();

    expect(screen.getByRole("heading", { name: "Settings" })).toBeInTheDocument();
    expect(screen.getByText("Your account")).toBeInTheDocument();
    expect(screen.queryByText("September 2026")).not.toBeInTheDocument();
    expect(screen.getByText("Profile")).toBeInTheDocument();
    expect(screen.getByText("Preferences")).toBeInTheDocument();
    expect(screen.getByText("Notifications")).toBeInTheDocument();
    expect(screen.getByText("Security")).toBeInTheDocument();
    expect(screen.getByText("Your data")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Ada Lovelace")).toBeInTheDocument();
    expect(screen.getByDisplayValue("ada@example.com")).toBeInTheDocument();
    expect(screen.getByDisplayValue("US Dollar (USD)")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Accent colour" })).toBeInTheDocument();
  });

  it("persists the profile, currency, theme and accent", async () => {
    const user = userEvent.setup();
    renderSettings();

    const name = screen.getByDisplayValue("Ada Lovelace");
    await user.clear(name);
    await user.type(name, "Grace");
    await user.selectOptions(screen.getByRole("combobox"), "EUR");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(mockUpdateUserSettings).toHaveBeenCalledWith({
      displayName: "Grace",
      currency: "EUR",
      theme: "light",
      accentColor: "emerald",
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Settings saved.",
    );
  });

  it("applies a new accent and saves it with the settings", async () => {
    const user = userEvent.setup();
    renderSettings();

    const rose = screen.getByRole("button", { name: "Use Rose accent" });
    await user.click(rose);

    expect(rose).toHaveAttribute("aria-pressed", "true");
    expect(
      document.documentElement.style.getPropertyValue("--accent-light"),
    ).toBe("#e11d48");

    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(mockUpdateUserSettings).toHaveBeenCalledWith({
      displayName: "Ada Lovelace",
      currency: "USD",
      theme: "light",
      accentColor: "rose",
    });
  });

  it("shows an error returned by the save request", async () => {
    const user = userEvent.setup();
    mockUpdateUserSettings.mockResolvedValue({
      error: new Error("Could not update profile."),
    });
    renderSettings();

    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not update profile.",
    );
  });

  it("requires a display name before saving", async () => {
    const user = userEvent.setup();
    renderSettings();

    await user.clear(screen.getByDisplayValue("Ada Lovelace"));
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Enter a display name.",
    );
    expect(mockUpdateUserSettings).not.toHaveBeenCalled();
  });

  it("toggles the notification switches", async () => {
    const user = userEvent.setup();
    renderSettings();

    const switchEl = screen.getByRole("switch", { name: "Budget alerts" });
    expect(switchEl).toHaveAttribute("aria-checked", "true");

    await user.click(switchEl);
    expect(switchEl).toHaveAttribute("aria-checked", "false");
  });

  it("validates password change before calling the client", async () => {
    const user = userEvent.setup();
    renderSettings();

    await user.click(screen.getByRole("button", { name: "Update password" }));

    expect(await screen.findByText("Current password is required.")).toBeInTheDocument();
    expect(screen.getByText("New password is required.")).toBeInTheDocument();
    expect(screen.getByText("Confirm your new password.")).toBeInTheDocument();
    expect(mockChangePassword).not.toHaveBeenCalled();
  });

  it("submits a password change after re-auth fields are valid", async () => {
    const user = userEvent.setup();
    renderSettings();

    await user.type(screen.getByLabelText("Current password"), "OldPass123!xx");
    await user.type(screen.getByLabelText("New password"), "StrongPass1!2");
    await user.type(screen.getByLabelText("Confirm new password"), "StrongPass1!2");
    await user.click(screen.getByRole("button", { name: "Update password" }));

    expect(mockChangePassword).toHaveBeenCalledWith({
      email: "ada@example.com",
      currentPassword: "OldPass123!xx",
      newPassword: "StrongPass1!2",
      confirmPassword: "StrongPass1!2",
    });
    expect(await screen.findByText(/Password updated/i)).toBeInTheDocument();
  });

  it("shows a server error when password change fails", async () => {
    const user = userEvent.setup();
    mockChangePassword.mockResolvedValue({
      error: new Error("Current password is incorrect."),
    });
    renderSettings();

    await user.type(screen.getByLabelText("Current password"), "OldPass123!xx");
    await user.type(screen.getByLabelText("New password"), "StrongPass1!2");
    await user.type(screen.getByLabelText("Confirm new password"), "StrongPass1!2");
    await user.click(screen.getByRole("button", { name: "Update password" }));

    expect(await screen.findByText("Current password is incorrect.")).toBeInTheDocument();
  });
});
