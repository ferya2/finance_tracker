import { describe, expect, it } from "vitest";
import {
  auditRlsPolicies,
  DATA_LAYER_TABLES,
  OWNER_COLUMN,
  OWNER_MATCH,
  RLS_POLICIES,
  STORAGE_POLICIES,
  TABLE_POLICIES,
} from "./rls";

describe("RLS policy manifest", () => {
  it("covers every table the data layer queries", () => {
    const tableNames = TABLE_POLICIES.map((p) => p.name).sort();
    expect(tableNames).toEqual([...DATA_LAYER_TABLES].sort());
  });

  it("declares owner-only CRUD policies for each user table", () => {
    for (const policy of TABLE_POLICIES) {
      expect(policy.kind).toBe("table");
      expect(policy.ownerColumn).toBe(OWNER_COLUMN);
      expect(policy.ownerMatch).toBe(OWNER_MATCH);
      expect(policy.anonymousAccess).toBe(false);
      expect([...policy.operations].sort()).toEqual([
        "delete",
        "insert",
        "select",
        "update",
      ]);
    }
  });

  it("scopes the receipts bucket to the owner's folder with no anonymous access", () => {
    expect(STORAGE_POLICIES).toHaveLength(1);
    const [receipts] = STORAGE_POLICIES;
    expect(receipts.bucket).toBe("receipts");
    expect(receipts.ownerPathSegment).toContain("userId");
    expect(receipts.anonymousAccess).toBe(false);
    expect([...receipts.operations].sort()).toEqual(["delete", "insert", "select"]);
  });

  it("has no duplicate resources and passes the audit cleanly", () => {
    expect(auditRlsPolicies(RLS_POLICIES)).toEqual([]);
  });

  it("includes every table and the receipts bucket", () => {
    const names = RLS_POLICIES.map((p) => (p.kind === "table" ? p.name : p.bucket)).sort();
    expect(names).toEqual(["accounts", "budgets", "categories", "receipts", "tags", "transactions"]);
  });
});

describe("auditRlsPolicies", () => {
  it("flags a missing operation", () => {
    const issues = auditRlsPolicies([
      {
        kind: "table",
        name: "transactions",
        ownerColumn: OWNER_COLUMN,
        ownerMatch: OWNER_MATCH,
        operations: ["select", "insert", "update"],
        anonymousAccess: false,
      },
    ]);
    expect(issues).toContainEqual({
      resource: "table:transactions",
      message: "missing delete policy",
    });
  });

  it("flags anonymous access", () => {
    const issues = auditRlsPolicies([
      {
        kind: "table",
        name: "transactions",
        ownerColumn: OWNER_COLUMN,
        ownerMatch: OWNER_MATCH,
        operations: ["select", "insert", "update", "delete"],
        anonymousAccess: true as unknown as false,
      },
    ]);
    expect(issues).toContainEqual({
      resource: "table:transactions",
      message: "anonymous access must be disabled",
    });
  });

  it("flags a wrong owner column or match", () => {
    const issues = auditRlsPolicies([
      {
        kind: "table",
        name: "transactions",
        ownerColumn: "owner" as typeof OWNER_COLUMN,
        ownerMatch: "current_user()" as typeof OWNER_MATCH,
        operations: ["select", "insert", "update", "delete"],
        anonymousAccess: false,
      },
    ]);
    expect(issues).toEqual(
      expect.arrayContaining([
        { resource: "table:transactions", message: "owner column must be user_id" },
        { resource: "table:transactions", message: "owner match must be auth.uid()" },
      ]),
    );
  });

  it("flags duplicate resources", () => {
    const policy = {
      kind: "table",
      name: "transactions",
      ownerColumn: OWNER_COLUMN,
      ownerMatch: OWNER_MATCH,
      operations: ["select", "insert", "update", "delete"],
      anonymousAccess: false,
    } as const;
    const issues = auditRlsPolicies([policy, policy]);
    expect(issues).toContainEqual({
      resource: "table:transactions",
      message: "duplicate policy entry",
    });
  });

  it("flags storage that is not scoped to a user id path", () => {
    const issues = auditRlsPolicies([
      {
        kind: "storage",
        bucket: "receipts",
        ownerPathSegment: "public (first folder segment)" as "userId (first folder segment)",
        operations: ["select", "insert", "delete"],
        anonymousAccess: false,
      },
    ]);
    expect(issues).toContainEqual({
      resource: "bucket:receipts",
      message: "storage path must be scoped to the user id",
    });
  });
});
