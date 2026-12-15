import { describe, expect, it } from "vitest";
import {
  MIN_PASSWORD_LENGTH,
  PASSWORD_HINT,
  passwordPolicyError,
  passwordRequirements,
} from "./password-policy";

const STRONG_PASSWORD = "StrongPass1!";

describe("passwordRequirements", () => {
  it("marks every requirement as met for a strong password", () => {
    expect(passwordRequirements(STRONG_PASSWORD).every((rule) => rule.met)).toBe(true);
  });

  it("uses the configured minimum length", () => {
    expect(MIN_PASSWORD_LENGTH).toBe(12);
    expect(PASSWORD_HINT).toContain("12+");
    const requirements = passwordRequirements("short");
    expect(requirements).toHaveLength(5);
    expect(requirements[0]).toMatchObject({
      label: "12+ characters",
      met: false,
    });
  });

  it("accepts a password of exactly the minimum length", () => {
    expect(STRONG_PASSWORD).toHaveLength(MIN_PASSWORD_LENGTH);
    expect(passwordPolicyError(STRONG_PASSWORD)).toBeUndefined();
  });
});

describe("passwordPolicyError", () => {
  it("reports the first unmet requirement", () => {
    expect(passwordPolicyError("StrongP1!")).toBe(
      "Password must be at least 12 characters.",
    );
    expect(passwordPolicyError("strongpass1!")).toBe(
      "Password must include an uppercase letter.",
    );
    expect(passwordPolicyError("STRONGPASS1!")).toBe(
      "Password must include a lowercase letter.",
    );
    expect(passwordPolicyError("StrongPass!!")).toBe(
      "Password must include a number.",
    );
    expect(passwordPolicyError("StrongPass12")).toBe(
      "Password must include a symbol.",
    );
  });

  it("handles an empty password", () => {
    expect(passwordPolicyError("")).toBe("Password must be at least 12 characters.");
  });
});
