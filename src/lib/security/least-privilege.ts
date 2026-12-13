/**
 * Least-privilege policy audit.
 *
 * Row Level Security ties every row to its owner, but that alone lets a client
 * write any column it likes — including `user_id`, `id` or timestamp columns the
 * database is meant to own. This module records the *narrowest* contract the app
 * relies on (the columns a client may ever send and the exact limits of the
 * receipts bucket) and audits a policy manifest against it. It is pure, so the
 * tests can prove the contract stays tight without a live database.
 */

import {
  ACCEPTED_RECEIPT_TYPES,
  MAX_RECEIPT_BYTES,
} from "@/lib/finance/receipt";
import {
  DATA_LAYER_TABLES,
  STORAGE_POLICIES,
  TABLE_POLICIES,
  type StorageRlsPolicy,
  type TableRlsPolicy,
} from "@/lib/supabase/rls";

export type DataLayerTable = (typeof DATA_LAYER_TABLES)[number];

/**
 * Columns the database owns and a client must never write. `user_id` in
 * particular must be assigned server-side; if it were writable a user could
 * reassign a row to someone else.
 */
export const SERVER_MANAGED_COLUMNS = [
  "id",
  "user_id",
  "created_at",
  "updated_at",
] as const;

/**
 * The only row columns each table's client code is allowed to send on insert or
 * update. Keep in sync with the row mappers in `lib/supabase/*`.
 */
export const TABLE_WRITE_ALLOWLIST: Record<DataLayerTable, readonly string[]> = {
  accounts: ["name", "kind", "opening_balance", "color"],
  budgets: ["category_id", "month", "limit_amount"],
  categories: ["name", "color", "kind"],
  tags: ["name", "color"],
  transactions: ["amount", "type", "category_id", "note", "occurred_on"],
};

/** Operations that keep the receipts bucket immutable (no in-place updates). */
export const STORAGE_OPERATIONS = ["select", "insert", "delete"] as const;

export interface StorageLeastPrivilege {
  bucket: string;
  ownerPathSegment: string;
  operations: readonly string[];
  anonymousAccess: boolean;
  allowedContentTypes: readonly string[];
  maxObjectBytes: number;
  allowUpsert: boolean;
}

/**
 * The receipts bucket contract: owner-scoped, image-only uploads capped at the
 * same size the client validation enforces, and no overwrite/update path.
 */
export const STORAGE_LEAST_PRIVILEGE: readonly StorageLeastPrivilege[] = [
  {
    bucket: "receipts",
    ownerPathSegment: "userId (first folder segment)",
    operations: [...STORAGE_OPERATIONS],
    anonymousAccess: false,
    allowedContentTypes: [...ACCEPTED_RECEIPT_TYPES],
    maxObjectBytes: MAX_RECEIPT_BYTES,
    allowUpsert: false,
  },
];

export interface LeastPrivilegeManifest {
  tables: readonly TableRlsPolicy[];
  storage: readonly StorageLeastPrivilege[];
}

/** The contract the app relies on, combining the RLS tables with Storage limits. */
export const LEAST_PRIVILEGE_MANIFEST: LeastPrivilegeManifest = {
  tables: TABLE_POLICIES,
  storage: STORAGE_LEAST_PRIVILEGE,
};

export type LeastPrivilegeReason =
  | "unknown-table"
  | "empty-write-allowlist"
  | "server-managed-writable"
  | "storage-missing-owner-scope"
  | "storage-anonymous"
  | "storage-update-allowed"
  | "storage-upsert-allowed"
  | "storage-no-content-types"
  | "storage-non-image-type"
  | "storage-unbounded-size"
  | "storage-oversized-limit";

export interface LeastPrivilegeIssue {
  resource: string;
  reason: LeastPrivilegeReason;
  message: string;
}

const MESSAGES: Record<LeastPrivilegeReason, string> = {
  "unknown-table": "table has no least-privilege write allowlist",
  "empty-write-allowlist": "write allowlist is empty",
  "server-managed-writable":
    "server-managed columns must never be client-writable",
  "storage-missing-owner-scope": "storage path must be scoped to the user id",
  "storage-anonymous": "anonymous storage access must be disabled",
  "storage-update-allowed": "stored objects are immutable; updates are not allowed",
  "storage-upsert-allowed": "overwriting stored objects must not be allowed",
  "storage-no-content-types": "storage content types must be limited",
  "storage-non-image-type": "only image content types may be stored",
  "storage-unbounded-size": "storage object size must be bounded",
  "storage-oversized-limit": "storage object limit exceeds the hard cap",
};

/** True for columns the database owns and clients must never send. */
export function isServerManagedColumn(column: string): boolean {
  return (SERVER_MANAGED_COLUMNS as readonly string[]).includes(column);
}

/** The columns a client may write for a table (empty for unknown tables). */
export function writableColumnsFor(table: string): readonly string[] {
  return (TABLE_WRITE_ALLOWLIST as Record<string, readonly string[]>)[table] ?? [];
}

/** True only when `column` is in the table's allowlist and not server-managed. */
export function canClientWriteColumn(table: string, column: string): boolean {
  return writableColumnsFor(table).includes(column) && !isServerManagedColumn(column);
}

/**
 * Audit one table's write allowlist: it must not be empty and must never
 * include a server-managed column.
 */
export function auditWriteAllowlist(
  table: string,
  columns: readonly string[],
): LeastPrivilegeIssue[] {
  const resource = `table:${table}`;
  const issues: LeastPrivilegeIssue[] = [];

  if (columns.length === 0) {
    issues.push({
      resource,
      reason: "empty-write-allowlist",
      message: MESSAGES["empty-write-allowlist"],
    });
  }

  for (const column of columns) {
    if (isServerManagedColumn(column)) {
      issues.push({
        resource,
        reason: "server-managed-writable",
        message: `${MESSAGES["server-managed-writable"]} (${column})`,
      });
    }
  }

  return issues;
}

function auditTable(policy: TableRlsPolicy): LeastPrivilegeIssue[] {
  const allowlist = (TABLE_WRITE_ALLOWLIST as Record<string, readonly string[]>)[
    policy.name
  ];

  if (allowlist === undefined) {
    return [
      {
        resource: `table:${policy.name}`,
        reason: "unknown-table",
        message: MESSAGES["unknown-table"],
      },
    ];
  }

  return auditWriteAllowlist(policy.name, allowlist);
}

function auditStorage(policy: StorageLeastPrivilege): LeastPrivilegeIssue[] {
  const resource = `bucket:${policy.bucket}`;
  const issues: LeastPrivilegeIssue[] = [];

  const push = (reason: LeastPrivilegeReason) => {
    issues.push({ resource, reason, message: MESSAGES[reason] });
  };

  if (!policy.ownerPathSegment.includes("userId")) push("storage-missing-owner-scope");
  if (policy.anonymousAccess !== false) push("storage-anonymous");
  if (policy.operations.includes("update")) push("storage-update-allowed");
  if (policy.allowUpsert !== false) push("storage-upsert-allowed");

  if (policy.allowedContentTypes.length === 0) {
    push("storage-no-content-types");
  } else if (
    policy.allowedContentTypes.some(
      (type) => !type.trim().toLowerCase().startsWith("image/"),
    )
  ) {
    push("storage-non-image-type");
  }

  if (!Number.isFinite(policy.maxObjectBytes) || policy.maxObjectBytes <= 0) {
    push("storage-unbounded-size");
  } else if (policy.maxObjectBytes > MAX_RECEIPT_BYTES) {
    push("storage-oversized-limit");
  }

  return issues;
}

/**
 * Audit a manifest for the narrowest table-write and Storage guarantees. The
 * result is empty when the contract is tight.
 */
export function auditLeastPrivilege(
  manifest: LeastPrivilegeManifest = LEAST_PRIVILEGE_MANIFEST,
): LeastPrivilegeIssue[] {
  return [
    ...manifest.tables.flatMap((policy) => auditTable(policy)),
    ...manifest.storage.flatMap((policy) => auditStorage(policy)),
  ];
}

/** Cross-check that Storage least-privilege limits match the RLS bucket manifest. */
export function auditStoragePolicySync(
  rlsPolicies: readonly StorageRlsPolicy[] = STORAGE_POLICIES,
  leastPrivilege: readonly StorageLeastPrivilege[] = STORAGE_LEAST_PRIVILEGE,
): LeastPrivilegeIssue[] {
  const issues: LeastPrivilegeIssue[] = [];

  for (const contract of leastPrivilege) {
    const rls = rlsPolicies.find((policy) => policy.bucket === contract.bucket);
    const resource = `bucket:${contract.bucket}`;

    if (!rls) {
      issues.push({
        resource,
        reason: "unknown-table",
        message: "storage bucket is not present in the RLS manifest",
      });
      continue;
    }

    for (const operation of rls.operations) {
      if (!contract.operations.includes(operation)) {
        issues.push({
          resource,
          reason: "storage-update-allowed",
          message: `RLS grants "${operation}" which the least-privilege contract does not`,
        });
      }
    }
  }

  return issues;
}
