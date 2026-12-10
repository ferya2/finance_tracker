import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  auditEnvFile,
  findForbiddenEnvReferences,
  findPrivateEnvReferences,
  findServiceRoleJwts,
  isPublicEnvName,
  parseEnvFile,
} from "./secrets";

const ROOT = process.cwd();
const SRC = resolve(ROOT, "src");
// The audit module itself lists forbidden names as data, so skip it.
const AUDIT_MODULE = resolve(SRC, "lib", "security", "secrets.ts");

function collectSourceFiles(dir: string): string[] {
  const files: string[] = [];

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(full));
    } else if (
      /\.(ts|tsx)$/.test(entry.name) &&
      !/\.test\.(ts|tsx)$/.test(entry.name)
    ) {
      files.push(full);
    }
  }

  return files;
}

const SOURCE_FILES = collectSourceFiles(SRC).filter(
  (file) => resolve(file) !== AUDIT_MODULE,
);

function auditSources(
  check: (contents: string) => string[],
): string[] {
  const leaks: string[] = [];
  for (const file of SOURCE_FILES) {
    const matches = check(readFileSync(file, "utf8"));
    for (const match of matches) {
      leaks.push(`${file}: ${match}`);
    }
  }
  return leaks;
}

describe("source tree secret audit", () => {
  it("never references a forbidden secret env var", () => {
    expect(auditSources(findForbiddenEnvReferences)).toEqual([]);
  });

  it("only reads public env vars (plus NODE_ENV)", () => {
    expect(auditSources(findPrivateEnvReferences)).toEqual([]);
  });

  it("contains no embedded service-role tokens", () => {
    expect(
      auditSources((contents) => findServiceRoleJwts(contents)),
    ).toEqual([]);
  });
});

describe(".env.example audit", () => {
  it("exposes only public variables and no secrets", () => {
    const contents = readFileSync(resolve(ROOT, ".env.example"), "utf8");

    expect(auditEnvFile(contents)).toEqual([]);
    expect(
      parseEnvFile(contents)
        .map((entry) => entry.name)
        .filter((name) => !isPublicEnvName(name)),
    ).toEqual([]);
  });
});
