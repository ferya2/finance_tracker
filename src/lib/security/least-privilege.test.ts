import { describe, expect, it } from "vitest";
import {
  ACCEPTED_RECEIPT_TYPES,
  MAX_RECEIPT_BYTES,
} from "@/lib/finance/receipt";
import {
  DATA_LAYER_TABLES,
  OWNER_COLUMN,
  OWNER_MATCH,
  STORAGE_POLICIES,
  type StorageRlsPolicy,
  type TableRlsPolicy,
} from "@/lib/supabase/rls";
import {
  auditLeastPrivilege,
  auditStoragePolicySync,
  auditWriteAllowlist,
  canClientWriteColumn,
  isServerManagedColumn,
  SERVER_MANAGED_COLUMNS,
  STORAGE_LEAST_PRIVILEGE,
  STORAGE_OPERATIONS,
  TABLE_WRITE_ALLOWLIST,
  writableColumnsFor,
  type LeastPrivilegeManifest,
  type StorageLeastPrivilege,
} from "./least-privilege";

function tablePolicy(name: string): TableRlsPolicy {
  return {
    kind: "table",
    name,
    ownerColumn: OWNER_COLUMN,
    ownerMatch: OWNER_MATCH,
    operations: ["select", "insert", "update", "delete"],
    anonymousAccess: false,
  };
}

function storageContract(
  overrides: Partial<StorageLeastPrivilege> = {},
): StorageLeastPrivilege {
  return {
    bucket: "receipts",
    ownerPathSegment: "userId (first folder segment)",
    operations: [...STORAGE_OPERATIONS],
    anonymousAccess: false,
    allowedContentTypes: ["image/png"],
    maxObjectBytes: 1024,
    allowUpsert: false,
    ...overrides,
  };
}

function manifest(
  overrides: Partial<LeastPrivilegeManifest> = {},
): LeastPrivilegeManifest {
  return { tables: [], storage: [], ...overrides };
}

describe("least-privilege contract", () => {
  it("passes the audit cleanly for the shipped manifest", () => {
    expect(auditLeastPrivilege()).toEqual([]);
  });

  it("declares a write allowlist for every data-layer table", () => {
    expect(Object.keys(TABLE_WRITE_ALLOWLIST).sort()).toEqual(
      [...DATA_LAYER_TABLES].sort(),
    );
  });

  it("never allows a server-managed column to be written", () => {
    for (const table of DATA_LAYER_TABLES) {
      for (const column of SERVER_MANAGED_COLUMNS) {
        expect(canClientWriteColumn(table, column)).toBe(false);
      }
    }
  });

  it("keeps the receipts bucket immutable and owner-scoped", () => {
    const [receipts] = STORAGE_LEAST_PRIVILEGE;
    expect(receipts.bucket).toBe("receipts");
    expect(receipts.operations).toEqual(["select", "insert", "delete"]);
    expect(receipts.operations).not.toContain("update");
    expect(receipts.allowUpsert).toBe(false);
    expect(receipts.anonymousAccess).toBe(false);
    expect(receipts.ownerPathSegment).toContain("userId");
  });

  it("caps receipts at the client-validated type and size limits", () => {
    const [receipts] = STORAGE_LEAST_PRIVILEGE;
    expect(receipts.allowedContentTypes).toEqual([...ACCEPTED_RECEIPT_TYPES]);
    expect(receipts.maxObjectBytes).toBe(MAX_RECEIPT_BYTES);
  });

  it("stays in sync with the RLS storage manifest", () => {
    expect(auditStoragePolicySync()).toEqual([]);
  });
});

describe("column helpers", () => {
  it("identifies server-managed columns", () => {
    expect(isServerManagedColumn("user_id")).toBe(true);
    expect(isServerManagedColumn("id")).toBe(true);
    expect(isServerManagedColumn("amount")).toBe(false);
  });

  it("only allows columns in the table's allowlist", () => {
    expect(canClientWriteColumn("transactions", "amount")).toBe(true);
    expect(canClientWriteColumn("transactions", "user_id")).toBe(false);
    expect(canClientWriteColumn("transactions", "created_at")).toBe(false);
    expect(canClientWriteColumn("transactions", "bogus")).toBe(false);
    expect(canClientWriteColumn("unknown-table", "amount")).toBe(false);
  });

  it("returns an empty allowlist for unknown tables", () => {
    expect(writableColumnsFor("nope")).toEqual([]);
  });

  it("flags an empty allowlist", () => {
    expect(auditWriteAllowlist("transactions", [])).toContainEqual({
      resource: "table:transactions",
      reason: "empty-write-allowlist",
      message: "write allowlist is empty",
    });
  });

  it("flags a server-managed column inside an allowlist", () => {
    expect(
      auditWriteAllowlist("transactions", ["amount", "user_id"]),
    ).toContainEqual({
      resource: "table:transactions",
      reason: "server-managed-writable",
      message: "server-managed columns must never be client-writable (user_id)",
    });
  });
});

describe("table policy audit", () => {
  it("flags a table missing from the allowlist contract", () => {
    const issues = auditLeastPrivilege(
      manifest({ tables: [tablePolicy("secrets")] }),
    );
    expect(issues).toContainEqual({
      resource: "table:secrets",
      reason: "unknown-table",
      message: "table has no least-privilege write allowlist",
    });
  });
});

describe("storage policy audit", () => {
  it("flags updates to stored objects", () => {
    const issues = auditLeastPrivilege(
      manifest({
        storage: [storageContract({ operations: ["select", "insert", "update"] })],
      }),
    );
    expect(issues).toContainEqual({
      resource: "bucket:receipts",
      reason: "storage-update-allowed",
      message: "stored objects are immutable; updates are not allowed",
    });
  });

  it("flags overwriting via upsert", () => {
    const issues = auditLeastPrivilege(
      manifest({ storage: [storageContract({ allowUpsert: true })] }),
    );
    expect(issues).toContainEqual({
      resource: "bucket:receipts",
      reason: "storage-upsert-allowed",
      message: "overwriting stored objects must not be allowed",
    });
  });

  it("flags anonymous storage access", () => {
    const issues = auditLeastPrivilege(
      manifest({ storage: [storageContract({ anonymousAccess: true })] }),
    );
    expect(issues).toContainEqual({
      resource: "bucket:receipts",
      reason: "storage-anonymous",
      message: "anonymous storage access must be disabled",
    });
  });

  it("flags a path that is not scoped to the user", () => {
    const issues = auditLeastPrivilege(
      manifest({
        storage: [storageContract({ ownerPathSegment: "shared folder" })],
      }),
    );
    expect(issues).toContainEqual({
      resource: "bucket:receipts",
      reason: "storage-missing-owner-scope",
      message: "storage path must be scoped to the user id",
    });
  });

  it("requires at least one content type", () => {
    const issues = auditLeastPrivilege(
      manifest({ storage: [storageContract({ allowedContentTypes: [] })] }),
    );
    expect(issues).toContainEqual({
      resource: "bucket:receipts",
      reason: "storage-no-content-types",
      message: "storage content types must be limited",
    });
  });

  it("rejects non-image content types", () => {
    const issues = auditLeastPrivilege(
      manifest({
        storage: [storageContract({ allowedContentTypes: ["image/png", "application/pdf"] })],
      }),
    );
    expect(issues).toContainEqual({
      resource: "bucket:receipts",
      reason: "storage-non-image-type",
      message: "only image content types may be stored",
    });
  });

  it("requires a bounded object size", () => {
    for (const maxObjectBytes of [0, -1, Number.NaN]) {
      const issues = auditLeastPrivilege(
        manifest({ storage: [storageContract({ maxObjectBytes })] }),
      );
      expect(issues).toContainEqual({
        resource: "bucket:receipts",
        reason: "storage-unbounded-size",
        message: "storage object size must be bounded",
      });
    }
  });

  it("rejects a size cap above the hard limit", () => {
    const issues = auditLeastPrivilege(
      manifest({
        storage: [storageContract({ maxObjectBytes: MAX_RECEIPT_BYTES + 1 })],
      }),
    );
    expect(issues).toContainEqual({
      resource: "bucket:receipts",
      reason: "storage-oversized-limit",
      message: "storage object limit exceeds the hard cap",
    });
  });
});

describe("auditStoragePolicySync", () => {
  it("flags an RLS operation the contract does not grant", () => {
    const rls: StorageRlsPolicy[] = [
      {
        kind: "storage",
        bucket: "receipts",
        ownerPathSegment: "userId (first folder segment)",
        operations: ["select", "insert", "delete"],
        anonymousAccess: false,
      },
    ];
    const issues = auditStoragePolicySync(rls, [
      storageContract({ operations: ["insert", "delete"] }),
    ]);
    expect(issues).toContainEqual({
      resource: "bucket:receipts",
      reason: "storage-update-allowed",
      message: 'RLS grants "select" which the least-privilege contract does not',
    });
  });

  it("flags a contract bucket missing from the RLS manifest", () => {
    const issues = auditStoragePolicySync([], STORAGE_LEAST_PRIVILEGE);
    expect(issues).toContainEqual({
      resource: "bucket:receipts",
      reason: "unknown-table",
      message: "storage bucket is not present in the RLS manifest",
    });
  });

  it("matches the shipped RLS manifest", () => {
    expect(auditStoragePolicySync(STORAGE_POLICIES, STORAGE_LEAST_PRIVILEGE)).toEqual(
      [],
    );
  });
});
