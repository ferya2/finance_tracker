import { describe, expect, it } from "vitest";
import {
  MIN_PASSWORD_LENGTH,
  hasErrors,
  validateLogin,
  validatePasswordChange,
  validateResetPassword,
  validateSignUp,
} from "./validate";

const VALID_PASSWORD = "StrongPass1!";

describe("validateSignUp", () => {
  it("returns no errors for a valid email and strong password", () => {
    expect(
      validateSignUp({ email: "ada@example.com", password: VALID_PASSWORD }),
    ).toEqual({});
  });

  it("validates an email with surrounding whitespace", () => {
    expect(
      validateSignUp({ email: "  ada@example.com  ", password: VALID_PASSWORD }),
    ).toEqual({});
  });

  it("requires an email", () => {
    expect(validateSignUp({ email: "", password: VALID_PASSWORD }).email).toBe(
      "Email is required.",
    );
  });

  it("rejects a malformed email", () => {
    expect(
      validateSignUp({ email: "not-an-email", password: VALID_PASSWORD }).email,
    ).toBe("Enter a valid email address.");
  });

  it("requires a password", () => {
    expect(validateSignUp({ email: "ada@example.com", password: "" }).password).toBe(
      "Password is required.",
    );
  });

  it("enforces the minimum password length", () => {
    expect(
      validateSignUp({ email: "ada@example.com", password: "StrongP1!" }).password,
    ).toBe(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  });

  it("accepts a password of exactly the minimum length", () => {
    expect(VALID_PASSWORD).toHaveLength(MIN_PASSWORD_LENGTH);
    expect(
      validateSignUp({ email: "ada@example.com", password: VALID_PASSWORD }),
    ).toEqual({});
  });

  it("requires an uppercase letter", () => {
    expect(
      validateSignUp({ email: "ada@example.com", password: "strongpass1!" })
        .password,
    ).toBe("Password must include an uppercase letter.");
  });

  it("requires a lowercase letter", () => {
    expect(
      validateSignUp({ email: "ada@example.com", password: "STRONGPASS1!" })
        .password,
    ).toBe("Password must include a lowercase letter.");
  });

  it("requires a number", () => {
    expect(
      validateSignUp({ email: "ada@example.com", password: "StrongPass!!" })
        .password,
    ).toBe("Password must include a number.");
  });

  it("requires a symbol", () => {
    expect(
      validateSignUp({ email: "ada@example.com", password: "StrongPass12" })
        .password,
    ).toBe("Password must include a symbol.");
  });

  it("collects multiple field errors at once", () => {
    expect(validateSignUp({ email: "", password: "" })).toEqual({
      email: "Email is required.",
      password: "Password is required.",
    });
  });
});

describe("validateLogin", () => {
  it("returns no errors for a valid email and password", () => {
    expect(
      validateLogin({ email: "ada@example.com", password: "secret123" }),
    ).toEqual({});
  });

  it("validates an email with surrounding whitespace", () => {
    expect(
      validateLogin({ email: "  ada@example.com  ", password: "secret123" }),
    ).toEqual({});
  });

  it("requires an email", () => {
    expect(validateLogin({ email: "", password: "secret123" }).email).toBe(
      "Email is required.",
    );
  });

  it("rejects a malformed email", () => {
    expect(validateLogin({ email: "not-an-email", password: "secret123" }).email).toBe(
      "Enter a valid email address.",
    );
  });

  it("requires a password", () => {
    expect(validateLogin({ email: "ada@example.com", password: "" }).password).toBe(
      "Password is required.",
    );
  });

  it("does not enforce a minimum password length for existing accounts", () => {
    expect(
      validateLogin({ email: "ada@example.com", password: "abc" }),
    ).toEqual({});
  });

  it("collects multiple field errors at once", () => {
    expect(validateLogin({ email: "", password: "" })).toEqual({
      email: "Email is required.",
      password: "Password is required.",
    });
  });
});

describe("validateResetPassword", () => {
  it("returns no errors for a valid email", () => {
    expect(validateResetPassword({ email: "ada@example.com" })).toEqual({});
  });

  it("requires an email", () => {
    expect(validateResetPassword({ email: "" }).email).toBe("Email is required.");
  });

  it("rejects a malformed email", () => {
    expect(validateResetPassword({ email: "not-an-email" }).email).toBe(
      "Enter a valid email address.",
    );
  });
});

describe("hasErrors", () => {
  it("is false when there are no errors", () => {
    expect(hasErrors({})).toBe(false);
  });

  it("is true when any field has an error", () => {
    expect(hasErrors({ email: "Email is required." })).toBe(true);
  });
});

describe("validatePasswordChange", () => {
  it("returns no errors for a valid password change", () => {
    expect(
      validatePasswordChange({
        currentPassword: "OldPass123!xx",
        newPassword: "StrongPass1!2",
        confirmPassword: "StrongPass1!2",
      }),
    ).toEqual({});
  });

  it("requires the current password", () => {
    expect(
      validatePasswordChange({
        currentPassword: "",
        newPassword: "StrongPass1!2",
        confirmPassword: "StrongPass1!2",
      }).currentPassword,
    ).toBe("Current password is required.");
  });

  it("requires a new password", () => {
    expect(
      validatePasswordChange({
        currentPassword: "OldPass123!xx",
        newPassword: "",
        confirmPassword: "",
      }).newPassword,
    ).toBe("New password is required.");
  });

  it("enforces the password policy on the new password", () => {
    expect(
      validatePasswordChange({
        currentPassword: "OldPass123!xx",
        newPassword: "weak",
        confirmPassword: "weak",
      }).newPassword,
    ).toBe(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  });

  it("rejects reusing the current password", () => {
    expect(
      validatePasswordChange({
        currentPassword: "StrongPass1!2",
        newPassword: "StrongPass1!2",
        confirmPassword: "StrongPass1!2",
      }).newPassword,
    ).toBe("New password must be different from current password.");
  });

  it("requires confirmation", () => {
    expect(
      validatePasswordChange({
        currentPassword: "OldPass123!xx",
        newPassword: "StrongPass1!2",
        confirmPassword: "",
      }).confirmPassword,
    ).toBe("Confirm your new password.");
  });

  it("rejects a mismatched confirmation", () => {
    expect(
      validatePasswordChange({
        currentPassword: "OldPass123!xx",
        newPassword: "StrongPass1!2",
        confirmPassword: "StrongPass1!3",
      }).confirmPassword,
    ).toBe("Passwords do not match.");
  });
});
