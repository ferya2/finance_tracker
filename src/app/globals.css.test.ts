import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(
  resolve(process.cwd(), "src/app/globals.css"),
  "utf8",
);

describe("global interaction motion", () => {
  it("uses one duration and easing for every Tailwind transition", () => {
    expect(css).toContain("--default-transition-duration: 200ms;");
    expect(css).toContain(
      "--default-transition-timing-function: cubic-bezier(0.25, 0.1, 0.25, 1);",
    );
  });

  it("gives every control the same press feedback, disabled for reduced motion", () => {
    expect(css).toContain(':where(a, button, [role="button"]):active {');
    expect(css).toContain("translate: 0 1px;");

    const reducedMotion = css.slice(
      css.indexOf("@media (prefers-reduced-motion: reduce)"),
    );
    expect(reducedMotion).toContain(':where(a, button, [role="button"]):active {');
    expect(reducedMotion).toContain("translate: none;");
  });
});
