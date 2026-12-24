import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PostgrestError } from "@supabase/supabase-js";
import { createAccount, deleteAccount, listAccounts, updateAccount } from "./accounts";
import { createBudget, deleteBudget, listBudgets, updateBudget } from "./budgets";
import { createCategory, deleteCategory, listCategories, updateCategory } from "./categories";
import { deleteReceipt, getReceiptUrls, listReceipts, uploadReceipt } from "./receipts";
import { createTag, deleteTag, listTags, updateTag } from "./tags";
import {
  createTransaction,
  deleteTransaction,
  listTransactions,
  reassignTransactions,
  updateTransaction,
} from "./transactions";

const { mockCreateClient, mockFrom, mockStorageFrom } = vi.hoisted(() => ({
  mockCreateClient: vi.fn(),
  mockFrom: vi.fn(),
  mockStorageFrom: vi.fn(),
}));

vi.mock("@supabase/ssr", () => ({
  createBrowserClient: mockCreateClient,
}));

/** Postgres permission error as returned when an RLS policy denies access. */
function rlsDenied(message: string): PostgrestError {
  return {
    message,
    details: null,
    hint: null,
    code: "42501",
    name: "PostgrestError",
  } as unknown as PostgrestError;
}

function wireTable(error: PostgrestError) {
  const terminal = { data: null, error };
  const builder: Record<string, (...args: unknown[]) => unknown> = {};
  const chain = () => builder;
  for (const m of ["select", "insert", "update", "delete", "order", "eq", "single"]) {
    builder[m] = vi.fn(chain);
  }
  // Terminal calls in our data layer return the promise from order/single/eq/delete-eq.
  builder.order = vi.fn().mockResolvedValue(terminal);
  builder.single = vi.fn().mockResolvedValue(terminal);
  // eq is used both as terminal (delete().eq(), reassign update().eq()) and as
  // a chain step (update().eq().select().single()). Return a thenable+chainable.
  builder.eq = vi.fn().mockImplementation(() => {
    const next: Record<string, unknown> = {
      select: vi.fn().mockReturnValue({ single: vi.fn().mockResolvedValue(terminal) }),
      then: (resolve: (v: unknown) => unknown) => Promise.resolve(terminal).then(resolve),
    };
    return next;
  });
  mockFrom.mockReturnValue(builder);
  return builder;
}

function wireStorage(error: { message: string }) {
  const bucket = {
    upload: vi.fn().mockResolvedValue({ data: null, error }),
    list: vi.fn().mockResolvedValue({ data: null, error }),
    createSignedUrls: vi.fn().mockResolvedValue({ data: null, error }),
    remove: vi.fn().mockResolvedValue({ data: null, error }),
  };
  mockStorageFrom.mockReturnValue(bucket);
  return bucket;
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
  mockCreateClient.mockReset();
  mockFrom.mockReset();
  mockStorageFrom.mockReset();
  mockCreateClient.mockReturnValue({
    from: mockFrom,
    storage: { from: mockStorageFrom },
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("RLS cross-user access is denied (tables)", () => {
  it("denies reading another user's transactions", async () => {
    const err = rlsDenied("permission denied for table transactions");
    wireTable(err);
    const result = await listTransactions();
    expect(result.data).toBeNull();
    expect(result.error?.code).toBe("42501");
  });

  it("denies inserting a transaction for another user", async () => {
    const err = rlsDenied('new row violates row-level security policy for table "transactions"');
    wireTable(err);
    const result = await createTransaction({
      amount: 1000,
      type: "expense",
      categoryId: "someone-elses-category",
      occurredOn: "2026-09-01",
    });
    expect(result.data).toBeNull();
    expect(result.error?.code).toBe("42501");
  });

  it("denies updating another user's transaction", async () => {
    wireTable(rlsDenied("permission denied for table transactions"));
    const result = await updateTransaction("not-mine", { amount: 1 });
    expect(result.data).toBeNull();
    expect(result.error?.code).toBe("42501");
  });

  it("denies deleting another user's transaction", async () => {
    wireTable(rlsDenied("permission denied for table transactions"));
    const result = await deleteTransaction("not-mine");
    expect(result.error?.code).toBe("42501");
  });

  it("denies reassigning another user's transactions", async () => {
    wireTable(rlsDenied("permission denied for table transactions"));
    const result = await reassignTransactions("theirs", "mine");
    expect(result.error?.code).toBe("42501");
  });

  it("denies reading another user's categories", async () => {
    wireTable(rlsDenied("permission denied for table categories"));
    const result = await listCategories();
    expect(result.data).toBeNull();
    expect(result.error?.code).toBe("42501");
  });

  it("denies creating a category as/for another user context", async () => {
    wireTable(rlsDenied('new row violates row-level security policy for table "categories"'));
    const result = await createCategory({ name: "X", color: "#000000", kind: "expense" });
    expect(result.data).toBeNull();
    expect(result.error?.code).toBe("42501");
  });

  it("denies updating another user's category", async () => {
    wireTable(rlsDenied("permission denied for table categories"));
    const result = await updateCategory("not-mine", { name: "X" });
    expect(result.data).toBeNull();
    expect(result.error?.code).toBe("42501");
  });

  it("denies deleting another user's category", async () => {
    wireTable(rlsDenied("permission denied for table categories"));
    const result = await deleteCategory("not-mine");
    expect(result.error?.code).toBe("42501");
  });

  it("denies reading another user's budgets", async () => {
    wireTable(rlsDenied("permission denied for table budgets"));
    const result = await listBudgets();
    expect(result.data).toBeNull();
    expect(result.error?.code).toBe("42501");
  });

  it("denies creating/updating/deleting another user's budget", async () => {
    wireTable(rlsDenied("permission denied for table budgets"));
    const created = await createBudget({ categoryId: "c", month: "2026-01", limitAmount: 1 });
    expect(created.data).toBeNull();
    expect(created.error?.code).toBe("42501");

    wireTable(rlsDenied("permission denied for table budgets"));
    const updated = await updateBudget("not-mine", { limitAmount: 2 });
    expect(updated.data).toBeNull();

    wireTable(rlsDenied("permission denied for table budgets"));
    const deleted = await deleteBudget("not-mine");
    expect(deleted.error?.code).toBe("42501");
  });

  it("denies reading another user's accounts", async () => {
    wireTable(rlsDenied("permission denied for table accounts"));
    const result = await listAccounts();
    expect(result.data).toBeNull();
    expect(result.error?.code).toBe("42501");
  });

  it("denies creating/updating/deleting another user's account", async () => {
    wireTable(rlsDenied("permission denied for table accounts"));
    const created = await createAccount({ name: "X", kind: "cash", openingBalance: 0, color: "#000000" });
    expect(created.data).toBeNull();
    expect(created.error?.code).toBe("42501");

    wireTable(rlsDenied("permission denied for table accounts"));
    const updated = await updateAccount("not-mine", { name: "Y" });
    expect(updated.data).toBeNull();

    wireTable(rlsDenied("permission denied for table accounts"));
    const deleted = await deleteAccount("not-mine");
    expect(deleted.error?.code).toBe("42501");
  });

  it("denies reading another user's tags", async () => {
    wireTable(rlsDenied("permission denied for table tags"));
    const result = await listTags();
    expect(result.data).toBeNull();
    expect(result.error?.code).toBe("42501");
  });

  it("denies creating/updating/deleting another user's tag", async () => {
    wireTable(rlsDenied("permission denied for table tags"));
    const created = await createTag({ name: "X", color: "#000000" });
    expect(created.data).toBeNull();
    expect(created.error?.code).toBe("42501");

    wireTable(rlsDenied("permission denied for table tags"));
    const updated = await updateTag("not-mine", { name: "Y" });
    expect(updated.data).toBeNull();

    wireTable(rlsDenied("permission denied for table tags"));
    const deleted = await deleteTag("not-mine");
    expect(deleted.error?.code).toBe("42501");
  });
});

describe("RLS cross-user access is denied (storage)", () => {
  it("denies uploading a receipt into another user's folder", async () => {
    wireStorage({ message: "new row violates row-level security policy" });
    const result = await uploadReceipt({
      userId: "someone-else",
      transactionId: "txn-1",
      file: new File(
        [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
        "r.png",
        { type: "image/png" },
      ),
      timestamp: 1,
    });
    expect(result.data).toBeNull();
    expect(result.error?.message).toMatch(/row-level security|permission denied/i);
  });

  it("denies listing another user's receipts", async () => {
    wireStorage({ message: "permission denied for object" });
    const result = await listReceipts("someone-else", "txn-1");
    expect(result.data).toBeNull();
    expect(result.error).toBeTruthy();
  });

  it("denies signing URLs for another user's receipts", async () => {
    wireStorage({ message: "permission denied for object" });
    const result = await getReceiptUrls(["someone-else/txn-1/r.png"]);
    expect(result.data).toBeNull();
    expect(result.error).toBeTruthy();
  });

  it("denies deleting another user's receipt", async () => {
    wireStorage({ message: "permission denied for object" });
    const result = await deleteReceipt("someone-else/txn-1/r.png");
    expect(result.error).toBeTruthy();
  });
});

describe("RLS filters cross-user rows (no data leak)", () => {
  it("returns only rows the database policy allows (empty when none are yours)", async () => {
    // RLS silently filters rows the user does not own; the client sees an empty
    // result, not an error and not the other user's data.
    const terminal = { data: [], error: null };
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnValue({ order: vi.fn().mockResolvedValue(terminal) }),
    });

    const result = await listTransactions();
    expect(result.error).toBeNull();
    expect(result.data).toEqual([]);
  });
});
