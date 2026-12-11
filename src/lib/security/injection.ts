/**
 * Injection audit.
 *
 * Every database access in this app goes through the supabase-js query builder,
 * which sends values as parameters instead of interpolating them into SQL. These
 * pure helpers let the tests enforce that contract: no raw SQL strings, no SQL
 * execution escape hatches and no table names built from dynamic input.
 */

export type InjectionReason =
  | "raw-sql-executor"
  | "sql-tagged-template"
  | "raw-sql-statement"
  | "dynamic-table-name";

export interface InjectionFinding {
  reason: InjectionReason;
  match: string;
  message: string;
}

interface PatternRule {
  pattern: RegExp;
  message: string;
}

const RAW_SQL_EXECUTORS: readonly PatternRule[] = [
  {
    pattern: /\.raw\s*\(/g,
    message: "Raw SQL executors bypass supabase-js parameterization.",
  },
  {
    pattern: /\.unsafe\s*\(/g,
    message: "Unsafe SQL executors bypass supabase-js parameterization.",
  },
  {
    pattern: /\.query\s*\(/g,
    message: "Direct SQL query execution is not allowed; use supabase-js.",
  },
  {
    pattern: /\.execute\s*\(/g,
    message: "Direct SQL execution is not allowed; use supabase-js.",
  },
  {
    pattern: /\$(?:queryRaw|executeRaw)(?:Unsafe)?/g,
    message: "Raw ORM escape hatches are not allowed; use supabase-js.",
  },
];

const SQL_TAGGED_TEMPLATE: PatternRule = {
  pattern: /\b(?:sql|SQL)\s*`/g,
  message:
    "SQL tagged templates interpolate values into SQL; use the supabase-js query builder instead.",
};

const RAW_SQL_STATEMENTS: readonly RegExp[] = [
  /\bSELECT\b[\s\S]{0,200}?\bFROM\s+[A-Za-z_][\w.]*/g,
  /\bINSERT\s+INTO\s+[A-Za-z_][\w.]*/g,
  /\bUPDATE\s+[A-Za-z_][\w.]*\s+SET\b/g,
  /\bDELETE\s+FROM\s+[A-Za-z_][\w.]*/g,
  /\b(?:DROP|ALTER|CREATE|TRUNCATE)\s+(?:TABLE|VIEW|POLICY|INDEX)\s+[A-Za-z_][\w.]*/g,
];

const DYNAMIC_TABLE_NAME: PatternRule = {
  pattern: /\.from\(\s*`[^`]*\$\{[^`]*`\s*\)/g,
  message:
    "Table names must be static literals, never interpolated from dynamic input.",
};

const STATIC_TABLE_NAME =
  /\.from\(\s*["']([A-Za-z_][A-Za-z0-9_]*)["']\s*\)/g;

const MESSAGES: Record<InjectionReason, string> = {
  "raw-sql-executor": "Raw SQL execution is not allowed; use supabase-js.",
  "sql-tagged-template":
    "SQL tagged templates are not allowed; use the supabase-js query builder.",
  "raw-sql-statement":
    "Raw SQL statements are not allowed; use supabase-js query methods.",
  "dynamic-table-name":
    "Table names must be static literals, never interpolated from dynamic input.",
};

function matches(source: string, pattern: RegExp): string[] {
  return [...source.matchAll(pattern)].map((match) => match[0].trim());
}

/** Raw SQL execution escape hatches found in arbitrary source text. */
export function findRawSqlExecutors(source: string): string[] {
  return RAW_SQL_EXECUTORS.flatMap(({ pattern }) => matches(source, pattern));
}

/** SQL tagged templates such as ``sql`SELECT ...` ``. */
export function findSqlTaggedTemplates(source: string): string[] {
  return matches(source, SQL_TAGGED_TEMPLATE.pattern);
}

/** Raw SQL statement literals (SELECT, INSERT, UPDATE, DELETE, DDL). */
export function findRawSqlStatements(source: string): string[] {
  const found = new Set<string>();
  for (const pattern of RAW_SQL_STATEMENTS) {
    for (const match of matches(source, pattern)) {
      found.add(match.replace(/\s+/g, " ").trim());
    }
  }
  return [...found];
}

/** `.from(...)` calls whose table name is built with template interpolation. */
export function findDynamicTableNames(source: string): string[] {
  return matches(source, DYNAMIC_TABLE_NAME.pattern);
}

/** Static table names passed to the supabase-js query builder. */
export function findStaticTableNames(source: string): string[] {
  return [...source.matchAll(STATIC_TABLE_NAME)].map((match) => match[1]);
}

/** Aggregate every injection risk found in a chunk of source text. */
export function auditInjection(source: string): InjectionFinding[] {
  const findings = new Map<string, InjectionFinding>();

  const push = (reason: InjectionReason, match: string) => {
    const key = `${reason}:${match}`;
    if (!findings.has(key)) {
      findings.set(key, { reason, match, message: MESSAGES[reason] });
    }
  };

  for (const match of findRawSqlExecutors(source)) {
    push("raw-sql-executor", match);
  }
  for (const match of findSqlTaggedTemplates(source)) {
    push("sql-tagged-template", match);
  }
  for (const match of findRawSqlStatements(source)) {
    push("raw-sql-statement", match);
  }
  for (const match of findDynamicTableNames(source)) {
    push("dynamic-table-name", match);
  }

  return [...findings.values()];
}
