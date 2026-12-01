import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { OverviewAccent } from "./overview-accent";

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

describe("OverviewAccent", () => {
  it("shows a static accent and skips the 3D scene with reduced motion", () => {
    stubMatchMedia(true);
    const { container } = render(<OverviewAccent className="h-24 w-28" />);

    expect(container.querySelector("canvas")).toBeNull();
    expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull();
  });
});
