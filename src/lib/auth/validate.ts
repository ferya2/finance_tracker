import { passwordPolicyError } from "@/lib/auth/password-policy";

export { MIN_PASSWORD_LENGTH } from "@/lib/auth/password-policy";

export interface SignUpInput {
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface ValidationErrors {
  email?: string;
  password?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateEmail(email: string): string | undefined {
  const trimmedEmail = email.trim();
  if (!trimmedEmail) {
    return "Email is required.";
  }
  if (!EMAIL_PATTERN.test(trimmedEmail)) {
    return "Enter a valid email address.";
  }
  return undefined;
}

export function validateSignUp({ email, password }: SignUpInput): ValidationErrors {
  const errors: ValidationErrors = {};

  const emailError = validateEmail(email);
  if (emailError) {
    errors.email = emailError;
  }

  if (!password) {
    errors.password = "Password is required.";
  } else {
    const policyError = passwordPolicyError(password);
    if (policyError) {
      errors.password = policyError;
    }
  }

  return errors;
}

export function validateLogin({ email, password }: LoginInput): ValidationErrors {
  const errors: ValidationErrors = {};

  const emailError = validateEmail(email);
  if (emailError) {
    errors.email = emailError;
  }

  if (!password) {
    errors.password = "Password is required.";
  }

  return errors;
}

export function validateResetPassword({ email }: { email: string }): ValidationErrors {
  const errors: ValidationErrors = {};
  const emailError = validateEmail(email);
  if (emailError) {
    errors.email = emailError;
  }
  return errors;
}

export function hasErrors(errors: ValidationErrors): boolean {
  return Object.keys(errors).length > 0;
}