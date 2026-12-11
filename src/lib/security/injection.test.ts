import { describe, expect, it } from "vitest";
import {
  auditInjection,
  findDynamicTableNames,
  findRawSqlExecutors,
  findRawSqlStatements,
  findSqlTaggedTemplates,
  findStaticTableNames,
} from "./injection";

describe("raw SQL executors", () => {
  it("flags ORM and driver escape hatches", () => {
    expect(findRawSqlExecutors("db.raw('SELECT 1')")).toEqual([".raw("]);
    expect(findRawSqlExecutors("db.unsafe('SELECT 1')")).toEqual([".unsafe("]);
    expect(findRawSqlExecutors("db.query('SELECT 1')")).toEqual([".query("]);
    expect(findRawSqlExecutors("db.execute('SELECT 1')")).toEqual([".execute("]);
    expect(findRawSqlExecutors("prisma.$queryRaw`SELECT 1`")).toEqual([
      "$queryRaw",
    ]);
    expect(findRawSqlExecutors("prisma.$executeRawUnsafe(input)")).toEqual([
      "$executeRawUnsafe",
    ]);
  });

  it("ignores the parameterized supabase-js query builder", () => {
    const source =
      'await supabase.from("transactions").select("*").eq("id", id);';

    expect(findRawSqlExecutors(source)).toEqual([]);
  });
});

describe("SQL tagged templates", () => {
  it("flags sql tagged templates", () => {
    expect(findSqlTaggedTemplates("sql`SELECT * FROM users`")).toEqual([
      "sql`",
    ]);
    expect(findSqlTaggedTemplates("SQL`DELETE FROM users`")).toEqual(["SQL`"]);
  });

  it("ignores ordinary words that merely contain sql", () => {
    expect(findSqlTaggedTemplates('const mysql = "mysql";')).toEqual([]);
  });
});

describe("raw SQL statements", () => {
  it("flags DML and DDL literals", () => {
    expect(findRawSqlStatements('const q = "SELECT * FROM users";')).toEqual([
      "SELECT * FROM users",
    ]);
    expect(findRawSqlStatements('"INSERT INTO users (id) VALUES ($1)"')).toEqual([
      "INSERT INTO users",
    ]);
    expect(findRawSqlStatements('"UPDATE users SET name = $1"')).toEqual([
      "UPDATE users SET",
    ]);
    expect(findRawSqlStatements('"DELETE FROM users"')).toEqual([
      "DELETE FROM users",
    ]);
    expect(findRawSqlStatements('"DROP TABLE users"')).toEqual([
      "DROP TABLE users",
    ]);
    expect(findRawSqlStatements('"ALTER TABLE users"')).toEqual([
      "ALTER TABLE users",
    ]);
  });

  it("ignores lowercase prose and UI copy", () => {
    expect(
      findRawSqlStatements(
        "Select a category from the list, then update it in settings.",
      ),
    ).toEqual([]);
  });
});

describe("dynamic table names", () => {
  it("flags interpolated table names", () => {
    expect(
      findDynamicTableNames(".from(`transactions_${tenant}`)"),
    ).toEqual([".from(`transactions_${tenant}`)"]);
  });

  it("allows static literals and constant bucket names", () => {
    expect(
      findDynamicTableNames(
        '.from("transactions"); storage.from(RECEIPT_BUCKET);',
      ),
    ).toEqual([]);
  });
});

describe("static table names", () => {
  it("extracts literal table names only", () => {
    expect(
      findStaticTableNames(
        '.from("transactions").select("*"); storage.from(RECEIPT_BUCKET);',
      ),
    ).toEqual(["transactions"]);
  });
});

describe("auditInjection", () => {
  it("reports each risk once with a reason and message", () => {
    const source = [
      "db.raw('SELECT * FROM users')",
      "db.raw('SELECT * FROM users')",
      "sql`DELETE FROM users`",
      ".from(`transactions_${tenant}`)",
    ].join("\n");

    const findings = auditInjection(source);

    expect(new Set(findings.map((finding) => finding.reason))).toEqual(
      new Set([
        "dynamic-table-name",
        "raw-sql-executor",
        "raw-sql-statement",
        "sql-tagged-template",
      ]),
    );
    for (const finding of findings) {
      expect(finding.match.length).toBeGreaterThan(0);
      expect(finding.message.length).toBeGreaterThan(0);
    }
  });

  it("returns nothing for a safe supabase-js data layer", () => {
    const source = [
      "const client = getSupabaseClient();",
      'await client.from("transactions").insert({ amount, occurred_on });',
      'await client.from("categories").select("id, name");',
    ].join("\n");

    expect(auditInjection(source)).toEqual([]);
  });
});
