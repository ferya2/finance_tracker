export const AUTH_REQUIRED_ERROR = "auth:required";

export function isAuthRequiredError(error: unknown): boolean {
  return error instanceof Error && error.message === AUTH_REQUIRED_ERROR;
}
