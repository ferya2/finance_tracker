import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { PageHeader } from "./page-header";

function stubMatchMedia(matches: boolean) {
  const mediaQueryList = {
    matches,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
  vi.stubGlobal("matchMedia", vi.fn(() => mediaQueryList));
}

describe("PageHeader", () => {
  beforeEach(() => {
    stubMatchMedia(false);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("gives actions a full row on mobile and auto width from sm up", () => {
    render(
      <PageHeader
        title="Reports"
        action={<button type="button">Export</button>}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Export" }).parentElement,
    ).toHaveClass("w-full", "min-w-0", "sm:w-auto");
    expect(screen.getByRole("heading").parentElement).toHaveClass("min-w-0");
  });

  it("renders its copy without an action", () => {
    render(
      <PageHeader
        eyebrow="Overview"
        title="Dashboard"
        description="Your money at a glance"
      />,
    );

    expect(screen.getByText("Overview")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Dashboard" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Your money at a glance")).toBeInTheDocument();
  });
});
