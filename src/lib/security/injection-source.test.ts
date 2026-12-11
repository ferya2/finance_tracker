import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  auditInjection,
  findDynamicTableNames,
  findStaticTableNames,
} from "./injection";

const ROOT = process.cwd();
const SRC = resolve(ROOT, "src");
// The audit module lists SQL keywords as patterns, so skip it.
const AUDIT_MODULE = resolve(SRC, "lib", "security", "injection.ts");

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

function auditSources(check: (contents: string) => string[]): string[] {
  const findings: string[] = [];
  for (const file of SOURCE_FILES) {
    for (const match of check(readFileSync(file, "utf8"))) {
      findings.push(`${file}: ${match}`);
    }
  }
  return findings;
}

const KNOWN_TABLES = [
  "accounts",
  "budgets",
  "categories",
  "tags",
  "transactions",
] as const;

describe("source tree injection audit", () => {
  it("has no raw SQL or SQL execution escape hatches", () => {
    const findings = auditSources((source) =>
      auditInjection(source).map(
        (finding) => `${finding.reason}: ${finding.match}`,
      ),
    );

    expect(findings).toEqual([]);
  });

  it("never builds table names from dynamic input", () => {
    expect(auditSources(findDynamicTableNames)).toEqual([]);
  });

  it("only queries the known tables with static names", () => {
    const tables = SOURCE_FILES.flatMap((file) =>
      findStaticTableNames(readFileSync(file, "utf8")),
    );

    expect([...new Set(tables)].sort()).toEqual([...KNOWN_TABLES]);
  });
});
