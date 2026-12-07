/**
 * Expected Row Level Security contract for every user-owned table.
 *
 * The actual policies live in Supabase (schema is human-owned; this repo never
 * runs DDL). This manifest is the auditable source of truth the app relies on:
 * every row is scoped to its owner via `user_id = auth.uid()`, and there is no
 * anonymous access. The accompanying tests assert this contract stays complete
 * and that data access surfaces permission-denied errors instead of leaking or
 * silently accepting cross-user data.
 */
export const OWNER_COLUMN = "user_id";
export const OWNER_MATCH = "auth.uid()";

export type CrudOperation = "select" | "insert" | "update" | "delete";

export interface TableRlsPolicy {
  kind: "table";
  name: string;
  /** Column that ties a row to its owner. */
  ownerColumn: typeof OWNER_COLUMN;
  /** The authenticated user identity rows must belong to. */
  ownerMatch: typeof OWNER_MATCH;
  /** Operations that MUST be guarded by an owner-only policy. */
  operations: readonly CrudOperation[];
  /** Whether anonymous (unauthenticated) access is allowed. */
  anonymousAccess: false;
}

export interface StorageRlsPolicy {
  kind: "storage";
  /** Storage bucket name. */
  bucket: string;
  /** The path segment that must equal the authenticated user's id. */
  ownerPathSegment: "userId (first folder segment)";
  /** Operations that MUST be guarded by an owner-only policy. */
  operations: readonly ("select" | "insert" | "delete")[];
  anonymousAccess: false;
}

export type RlsPolicy = TableRlsPolicy | StorageRlsPolicy;

const OWNER_ONLY_OPS: readonly CrudOperation[] = [
  "select",
  "insert",
  "update",
  "delete",
];

function ownerTable(name: string): TableRlsPolicy {
  return {
    kind: "table",
    name,
    ownerColumn: OWNER_COLUMN,
    ownerMatch: OWNER_MATCH,
    operations: OWNER_ONLY_OPS,
    anonymousAccess: false,
  };
}

/**
 * Tables the app reads/writes. Each MUST have RLS enabled with owner-only
 * policies (user_id = auth.uid()) for all CRUD operations. Keep this in sync
 * with the supabase data modules.
 */
export const TABLE_POLICIES: readonly TableRlsPolicy[] = [
  ownerTable("accounts"),
  ownerTable("budgets"),
  ownerTable("categories"),
  ownerTable("tags"),
  ownerTable("transactions"),
];

/** Storage buckets the app uses. Objects are scoped under the owner's user id. */
export const STORAGE_POLICIES: readonly StorageRlsPolicy[] = [
  {
    kind: "storage",
    bucket: "receipts",
    ownerPathSegment: "userId (first folder segment)",
    operations: ["select", "insert", "delete"],
    anonymousAccess: false,
  },
];

/** Every RLS-protected resource the app depends on. */
export const RLS_POLICIES: readonly RlsPolicy[] = [
  ...TABLE_POLICIES,
  ...STORAGE_POLICIES,
];

export interface RlsAuditIssue {
  resource: string;
  message: string;
}

/**
 * Audits a policy manifest for the minimum owner-scoping guarantees. Returns a
 * list of issues (empty means the manifest satisfies the contract). Pure, so it
 * can be unit-tested without a database.
 */
export function auditRlsPolicies(
  policies: readonly RlsPolicy[],
): RlsAuditIssue[] {
  const issues: RlsAuditIssue[] = [];
  const seen = new Set<string>();

  for (const policy of policies) {
    const key = policy.kind === "table" ? `table:${policy.name}` : `storage:${policy.bucket}`;
    const label = policy.kind === "table" ? `table:${policy.name}` : `bucket:${policy.bucket}`;

    if (seen.has(key)) {
      issues.push({ resource: label, message: "duplicate policy entry" });
      continue;
    }
    seen.add(key);

    if (policy.anonymousAccess !== false) {
      issues.push({ resource: label, message: "anonymous access must be disabled" });
    }

    if (policy.operations.length === 0) {
      issues.push({ resource: label, message: "no operations are protected" });
    }

    if (policy.kind === "table") {
      if (policy.ownerColumn !== OWNER_COLUMN) {
        issues.push({ resource: label, message: `owner column must be ${OWNER_COLUMN}` });
      }
      if (policy.ownerMatch !== OWNER_MATCH) {
        issues.push({ resource: label, message: `owner match must be ${OWNER_MATCH}` });
      }
      for (const op of OWNER_ONLY_OPS) {
        if (!policy.operations.includes(op)) {
          issues.push({ resource: label, message: `missing ${op} policy` });
        }
      }
    } else {
      if (!policy.ownerPathSegment.includes("userId")) {
        issues.push({ resource: label, message: "storage path must be scoped to the user id" });
      }
      for (const op of ["select", "insert", "delete"] as const) {
        if (!policy.operations.includes(op)) {
          issues.push({ resource: label, message: `missing ${op} policy` });
        }
      }
    }
  }

  return issues;
}

/** Tables the supabase data layer actually queries (kept in one place for audit tests). */
export const DATA_LAYER_TABLES = [
  "accounts",
  "budgets",
  "categories",
  "tags",
  "transactions",
] as const;
