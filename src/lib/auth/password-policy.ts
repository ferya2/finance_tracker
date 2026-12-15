export const MIN_PASSWORD_LENGTH = 12;

export const PASSWORD_HINT =
  "Use 12+ characters with uppercase, lowercase, a number and a symbol.";

export interface PasswordRequirement {
  label: string;
  message: string;
  met: boolean;
}

export function passwordRequirements(password: string): readonly PasswordRequirement[] {
  return [
    {
      label: "12+ characters",
      message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
      met: password.length >= MIN_PASSWORD_LENGTH,
    },
    {
      label: "Uppercase",
      message: "Password must include an uppercase letter.",
      met: /[A-Z]/.test(password),
    },
    {
      label: "Lowercase",
      message: "Password must include a lowercase letter.",
      met: /[a-z]/.test(password),
    },
    {
      label: "Number",
      message: "Password must include a number.",
      met: /\d/.test(password),
    },
    {
      label: "Symbol",
      message: "Password must include a symbol.",
      met: /[^A-Za-z0-9]/.test(password),
    },
  ];
}

export function passwordPolicyError(password: string): string | undefined {
  return passwordRequirements(password).find((requirement) => !requirement.met)?.message;
}
