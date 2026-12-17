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

export interface PasswordChangeInput {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export interface ValidationErrors {
  email?: string;
  password?: string;
}

export interface PasswordChangeErrors {
  currentPassword?: string;
  newPassword?: string;
  confirmPassword?: string;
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

export function validatePasswordChange({
  currentPassword,
  newPassword,
  confirmPassword,
}: PasswordChangeInput): PasswordChangeErrors {
  const errors: PasswordChangeErrors = {};

  if (!currentPassword) {
    errors.currentPassword = "Current password is required.";
  }

  if (!newPassword) {
    errors.newPassword = "New password is required.";
  } else {
    const policyError = passwordPolicyError(newPassword);
    if (policyError) {
      errors.newPassword = policyError;
    } else if (currentPassword && newPassword === currentPassword) {
      errors.newPassword = "New password must be different from current password.";
    }
  }

  if (!confirmPassword) {
    errors.confirmPassword = "Confirm your new password.";
  } else if (newPassword && confirmPassword !== newPassword) {
    errors.confirmPassword = "Passwords do not match.";
  }

  return errors;
}

export function hasErrors(
  errors: ValidationErrors | PasswordChangeErrors,
): boolean {
  return Object.keys(errors).length > 0;
}