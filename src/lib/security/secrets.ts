/**
 * Secrets & environment audit.
 *
 * The Supabase anon key is public by design; the service-role key is not and
 * MUST never reach the browser. Next.js inlines every `NEXT_PUBLIC_*` variable
 * into the client bundle, so a privileged secret carrying that prefix is a leak
 * even if it is only read "on the server". These pure helpers let the app's
 * tests enforce the contract without touching a real project or build output.
 */

export const PUBLIC_ENV_PREFIX = "NEXT_PUBLIC_";

/** Env vars that carry privileged secrets and must never be configured here. */
export const FORBIDDEN_SECRET_ENV_NAMES = [
  "SUPABASE_SERVICE_ROLE_KEY",
  "SUPABASE_SERVICE_KEY",
  "SUPABASE_JWT_SECRET",
  "SUPABASE_DB_PASSWORD",
  "DATABASE_URL",
  "POSTGRES_URL",
  "POSTGRES_PASSWORD",
] as const;

/** Substrings that mark an env var as privileged, whatever its exact name. */
const SECRET_MARKERS = [
  "SERVICE_ROLE",
  "SERVICE_KEY",
  "JWT_SECRET",
  "DB_PASSWORD",
  "DATABASE_URL",
  "POSTGRES",
  "PRIVATE_KEY",
  "SECRET_KEY",
] as const;

export type SecretReason = "public-secret" | "forbidden-secret";

export interface SecretEnvFinding {
  name: string;
  reason: SecretReason;
  message: string;
}

export type BundleReason =
  | "forbidden-env-reference"
  | "service-role-key";

export interface BundleFinding {
  path: string;
  reason: BundleReason;
  match: string;
}

export interface BundleFile {
  path: string;
  contents: string;
}

export function normalizeEnvName(name: string): string {
  return name.trim().toUpperCase();
}

export function isPublicEnvName(name: string): boolean {
  return normalizeEnvName(name).startsWith(PUBLIC_ENV_PREFIX);
}

export function isSecretEnvName(name: string): boolean {
  const normalized = normalizeEnvName(name);
  return (
    (FORBIDDEN_SECRET_ENV_NAMES as readonly string[]).includes(normalized) ||
    SECRET_MARKERS.some((marker) => normalized.includes(marker))
  );
}

/**
 * Flags any privileged secret present in an environment map. Publicly prefixed
 * secrets get a dedicated reason because they are also inlined into the client
 * bundle, which is the most dangerous case.
 */
export function auditEnvironment(
  env: Record<string, string | undefined>,
): SecretEnvFinding[] {
  const findings: SecretEnvFinding[] = [];

  for (const [rawName, value] of Object.entries(env)) {
    if (value === undefined || value.trim() === "") continue;
    if (!isSecretEnvName(rawName)) continue;

    const name = normalizeEnvName(rawName);
    if (isPublicEnvName(name)) {
      findings.push({
        name,
        reason: "public-secret",
        message: `${name} is inlined into the client bundle; secrets must not use the ${PUBLIC_ENV_PREFIX} prefix.`,
      });
    } else {
      findings.push({
        name,
        reason: "forbidden-secret",
        message: `${name} is a privileged secret and must never be configured for this app.`,
      });
    }
  }

  return findings;
}

export interface EnvFileEntry {
  name: string;
  value: string;
}

/** Parse simple dotenv content (comments and blank lines ignored). */
export function parseEnvFile(contents: string): EnvFileEntry[] {
  const entries: EnvFileEntry[] = [];

  for (const rawLine of contents.split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const separator = line.indexOf("=");
    if (separator <= 0) continue;

    entries.push({
      name: line.slice(0, separator).trim(),
      value: line.slice(separator + 1).trim(),
    });
  }

  return entries;
}

export function auditEnvFile(contents: string): SecretEnvFinding[] {
  const env: Record<string, string> = {};
  for (const { name, value } of parseEnvFile(contents)) {
    env[name] = value;
  }
  return auditEnvironment(env);
}

function base64UrlDecode(input: string): string | null {
  try {
    const padded = input + "=".repeat((4 - (input.length % 4)) % 4);
    const binary = globalThis.atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

/** Decode a JWT payload without verifying its signature (audit only). */
export function decodeJwtPayload(
  token: string,
): Record<string, unknown> | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const json = base64UrlDecode(parts[1]);
  if (!json) return null;

  try {
    const payload: unknown = JSON.parse(json);
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return null;
    }
    return payload as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** True when a JWT carries Supabase's privileged `service_role` claim. */
export function isServiceRoleJwt(token: string): boolean {
  const payload = decodeJwtPayload(token);
  return payload?.role === "service_role";
}

const JWT_PATTERN = /eyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/g;

/** Extract any service-role JWTs embedded in arbitrary text. */
export function findServiceRoleJwts(text: string): string[] {
  const matches = text.match(JWT_PATTERN) ?? [];
  return matches.filter(isServiceRoleJwt);
}

/** Names of forbidden secrets referenced in arbitrary text. */
export function findForbiddenEnvReferences(text: string): string[] {
  return FORBIDDEN_SECRET_ENV_NAMES.filter((name) => text.includes(name));
}

const STATIC_ENV_PATTERN =
  /process\.env(?:\.([A-Za-z_][A-Za-z0-9_]*)|\[\s*["']([A-Za-z_][A-Za-z0-9_]*)["']\s*\])/g;

/**
 * Finds `process.env` reads that are not public (and not `NODE_ENV`). This app
 * talks to Supabase with the public anon key only, so any other read is a
 * likely secret leak once bundled.
 */
export function findPrivateEnvReferences(source: string): string[] {
  const names = new Set<string>();

  for (const match of source.matchAll(STATIC_ENV_PATTERN)) {
    const name = match[1] ?? match[2];
    if (!name || name === "NODE_ENV") continue;
    if (isPublicEnvName(name)) continue;
    names.add(name);
  }

  return [...names];
}

/** Audit candidate client-bundle files for leaked secrets. */
export function auditBundleFiles(
  files: readonly BundleFile[],
): BundleFinding[] {
  const findings: BundleFinding[] = [];

  for (const file of files) {
    for (const jwt of findServiceRoleJwts(file.contents)) {
      findings.push({
        path: file.path,
        reason: "service-role-key",
        match: `${jwt.slice(0, 12)}…`,
      });
    }

    for (const name of findForbiddenEnvReferences(file.contents)) {
      findings.push({
        path: file.path,
        reason: "forbidden-env-reference",
        match: name,
      });
    }
  }

  return findings;
}
