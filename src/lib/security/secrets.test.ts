import { Buffer } from "node:buffer";
import { describe, expect, it } from "vitest";
import {
  auditBundleFiles,
  auditEnvFile,
  auditEnvironment,
  decodeJwtPayload,
  findForbiddenEnvReferences,
  findPrivateEnvReferences,
  findServiceRoleJwts,
  isPublicEnvName,
  isSecretEnvName,
  isServiceRoleJwt,
  parseEnvFile,
} from "./secrets";

function encodePart(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function makeJwt(payload: Record<string, unknown>): string {
  return `${encodePart({ alg: "HS256", typ: "JWT" })}.${encodePart(payload)}.signature`;
}

const SERVICE_ROLE_JWT = makeJwt({ sub: "root", role: "service_role" });
const ANON_JWT = makeJwt({ sub: "anon", role: "anon" });

describe("env name classification", () => {
  it("recognizes public env names", () => {
    expect(isPublicEnvName("NEXT_PUBLIC_SUPABASE_ANON_KEY")).toBe(true);
    expect(isPublicEnvName("next_public_site_url")).toBe(true);
    expect(isPublicEnvName("SUPABASE_URL")).toBe(false);
  });

  it("marks privileged secrets while allowing the anon key", () => {
    expect(isSecretEnvName("SUPABASE_SERVICE_ROLE_KEY")).toBe(true);
    expect(isSecretEnvName("NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY")).toBe(true);
    expect(isSecretEnvName("SUPABASE_JWT_SECRET")).toBe(true);
    expect(isSecretEnvName("DATABASE_URL")).toBe(true);
    expect(isSecretEnvName("NEXT_PUBLIC_SUPABASE_ANON_KEY")).toBe(false);
    expect(isSecretEnvName("NEXT_PUBLIC_SUPABASE_URL")).toBe(false);
  });
});

describe("auditEnvironment", () => {
  it("passes a clean public-only environment", () => {
    expect(
      auditEnvironment({
        NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
      }),
    ).toEqual([]);
  });

  it("flags a secret hidden behind the public prefix as the worst case", () => {
    const findings = auditEnvironment({
      NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY: "leaked",
    });
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      name: "NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY",
      reason: "public-secret",
    });
  });

  it("flags configured privileged secrets and ignores empty values", () => {
    const findings = auditEnvironment({
      SUPABASE_SERVICE_ROLE_KEY: "server-only",
      SUPABASE_JWT_SECRET: "",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
    });
    expect(findings.map((f) => f.name)).toEqual(["SUPABASE_SERVICE_ROLE_KEY"]);
    expect(findings[0].reason).toBe("forbidden-secret");
  });
});

describe("dotenv parsing", () => {
  it("parses assignments, skips comments and blanks", () => {
    const entries = parseEnvFile(
      [
        "# comment",
        "",
        "NEXT_PUBLIC_SUPABASE_URL=https://example.supabase.co",
        "  NEXT_PUBLIC_SUPABASE_ANON_KEY = anon-key  ",
      ].join("\n"),
    );
    expect(entries).toEqual([
      {
        name: "NEXT_PUBLIC_SUPABASE_URL",
        value: "https://example.supabase.co",
      },
      { name: "NEXT_PUBLIC_SUPABASE_ANON_KEY", value: "anon-key" },
    ]);
  });

  it("audits a dotenv file for leaked secrets", () => {
    expect(auditEnvFile("NEXT_PUBLIC_SUPABASE_ANON_KEY=anon\n")).toEqual([]);
    expect(auditEnvFile("SUPABASE_SERVICE_ROLE_KEY=secret\n")).toHaveLength(1);
  });
});

describe("JWT inspection", () => {
  it("decodes a payload", () => {
    expect(decodeJwtPayload(SERVICE_ROLE_JWT)).toMatchObject({
      role: "service_role",
    });
  });

  it("returns null for malformed tokens", () => {
    expect(decodeJwtPayload("not-a-jwt")).toBeNull();
    expect(decodeJwtPayload("a.b.c")).toBeNull();
  });

  it("detects service-role tokens but not anon tokens", () => {
    expect(isServiceRoleJwt(SERVICE_ROLE_JWT)).toBe(true);
    expect(isServiceRoleJwt(ANON_JWT)).toBe(false);
  });
});

describe("bundle scanning", () => {
  it("finds embedded service-role JWTs", () => {
    const text = `window.__cfg={"key":"${SERVICE_ROLE_JWT}"};`;
    expect(findServiceRoleJwts(text)).toEqual([SERVICE_ROLE_JWT]);
  });

  it("ignores anon JWTs", () => {
    expect(findServiceRoleJwts(`key=${ANON_JWT}`)).toEqual([]);
  });

  it("finds forbidden env references", () => {
    expect(findForbiddenEnvReferences("x SUPABASE_SERVICE_ROLE_KEY y")).toEqual([
      "SUPABASE_SERVICE_ROLE_KEY",
    ]);
    expect(findForbiddenEnvReferences("NEXT_PUBLIC_SUPABASE_ANON_KEY")).toEqual(
      [],
    );
  });

  it("reports leaked files and leaves clean ones alone", () => {
    const findings = auditBundleFiles([
      {
        path: ".next/static/chunks/app.js",
        contents: `const k="${SERVICE_ROLE_JWT}"; const n="${"SUPABASE_SERVICE_ROLE_KEY"}";`,
      },
      { path: ".next/static/chunks/clean.js", contents: "const x = 1;" },
    ]);
    expect(findings.map((f) => f.reason).sort()).toEqual([
      "forbidden-env-reference",
      "service-role-key",
    ]);
    expect(findings.every((f) => f.path.endsWith("app.js"))).toBe(true);
  });
});

describe("findPrivateEnvReferences", () => {
  it("finds non-public process.env reads in both notations", () => {
    const source = [
      "process.env.SUPABASE_SERVICE_ROLE_KEY",
      'process.env["DATABASE_URL"]',
      "process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY",
      "process.env.NODE_ENV",
    ].join("\n");
    expect(findPrivateEnvReferences(source).sort()).toEqual([
      "DATABASE_URL",
      "SUPABASE_SERVICE_ROLE_KEY",
    ]);
  });
});
