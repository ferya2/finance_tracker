import { describe, expect, it } from "vitest";
import { AUTH_REQUIRED_ERROR, isAuthRequiredError } from "@/lib/auth/guard";

describe("auth guard helpers", () => {
  it("matches the canonical auth-required error", () => {
    expect(isAuthRequiredError(new Error(AUTH_REQUIRED_ERROR))).toBe(true);
  });

  it("does not match other errors", () => {
    expect(isAuthRequiredError(new Error("nope"))).toBe(false);
    expect(isAuthRequiredError("auth:required")).toBe(false);
    expect(isAuthRequiredError(null)).toBe(false);
  });
});
