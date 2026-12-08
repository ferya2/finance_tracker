import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PostgrestError } from "@supabase/supabase-js";
import {
  createTransaction,
  createTransactions,
  deleteTransaction,
  listTransactions,
  reassignTransactions,
  updateTransaction,
} from "./transactions";
import type { Transaction } from "@/types/transaction";

const { mockCreateClient, mockFrom } = vi.hoisted(() => ({
  mockCreateClient: vi.fn(),
  mockFrom: vi.fn(),
}));

vi.mock("@supabase/ssr", () => ({
  createBrowserClient: mockCreateClient,
}));

const ROWS = [
  {
    id: "txn-1",
    amount: 115000,
    type: "expense",
    category_id: "cat-housing",
    note: "Rent",
    occurred_on: "2026-09-04",
  },
  {
    id: "txn-2",
    amount: 240000,
    type: "income",
    category_id: "cat-salary",
    note: null,
    occurred_on: "2026-09-01",
  },
];

const MAPPED: Transaction[] = [
  {
    id: "txn-1",
    amount: 115000,
    type: "expense",
    categoryId: "cat-housing",
    note: "Rent",
    occurredOn: "2026-09-04",
  },
  {
    id: "txn-2",
    amount: 240000,
    type: "income",
    categoryId: "cat-salary",
    occurredOn: "2026-09-01",
  },
];

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
  mockCreateClient.mockReset();
  mockFrom.mockReset();
  mockCreateClient.mockReturnValue({ from: mockFrom });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function error(message: string): PostgrestError {
  return { message } as unknown as PostgrestError;
}

describe("listTransactions", () => {
  it("returns the user's transactions mapped to the app type, newest first", async () => {
    const order = vi.fn().mockResolvedValue({ data: ROWS, error: null });
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      order,
    });

    const result = await listTransactions();

    expect(mockFrom).toHaveBeenCalledWith("transactions");
    expect(order).toHaveBeenCalledWith("occurred_on", { ascending: false });
    expect(result.error).toBeNull();
    expect(result.data).toEqual(MAPPED);
  });

  it("returns null data and the error when the query fails", async () => {
    const dbError = error("Failed to fetch transactions");
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({ data: null, error: dbError }),
    });

    const result = await listTransactions();

    expect(result.data).toBeNull();
    expect(result.error).toBe(dbError);
  });
});

describe("createTransaction", () => {
  it("rejects invalid input before touching the database", async () => {
    const result = await createTransaction({
      amount: -50,
      type: "expense",
      categoryId: "cat-food",
      occurredOn: "2026-09-04",
    });

    expect(result.data).toBeNull();
    expect(result.error?.message).toMatch(/positive/);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("normalizes fields before inserting", async () => {
    const single = vi.fn().mockResolvedValue({ data: ROWS[0], error: null });
    const insert = vi.fn().mockReturnThis();
    mockFrom.mockReturnValue({ insert, select: vi.fn().mockReturnThis(), single });

    await createTransaction({
      amount: 115000,
      type: "expense",
      categoryId: "  cat-housing  ",
      note: "  Rent  ",
      occurredOn: " 2026-09-04 ",
    });

    expect(insert).toHaveBeenCalledWith([
      {
        amount: 115000,
        type: "expense",
        category_id: "cat-housing",
        note: "Rent",
        occurred_on: "2026-09-04",
      },
    ]);
  });

  it("inserts a snake_case row and returns the saved transaction", async () => {
    const single = vi
      .fn()
      .mockResolvedValue({ data: ROWS[0], error: null });
    mockFrom.mockReturnValue({
      insert: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      single,
    });

    const result = await createTransaction({
      amount: 115000,
      type: "expense",
      categoryId: "cat-housing",
      note: "Rent",
      occurredOn: "2026-09-04",
    });

    expect(mockFrom).toHaveBeenCalledWith("transactions");
    expect(mockFrom().insert).toHaveBeenCalledWith([
      {
        amount: 115000,
        type: "expense",
        category_id: "cat-housing",
        note: "Rent",
        occurred_on: "2026-09-04",
      },
    ]);
    expect(result.error).toBeNull();
    expect(result.data).toEqual(MAPPED[0]);
  });

  it("omits the note when none is provided", async () => {
    const single = vi
      .fn()
      .mockResolvedValue({ data: ROWS[1], error: null });
    mockFrom.mockReturnValue({
      insert: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      single,
    });

    const result = await createTransaction({
      amount: 240000,
      type: "income",
      categoryId: "cat-salary",
      occurredOn: "2026-09-01",
    });

    expect(mockFrom().insert).toHaveBeenCalledWith([
      {
        amount: 240000,
        type: "income",
        category_id: "cat-salary",
        occurred_on: "2026-09-01",
      },
    ]);
    expect(result.data?.note).toBeUndefined();
    expect(result.data).toEqual(MAPPED[1]);
  });

  it("returns null data and the error when the insert fails", async () => {
    const dbError = error("Failed to insert transaction");
    mockFrom.mockReturnValue({
      insert: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: null, error: dbError }),
    });

    const result = await createTransaction({
      amount: 1000,
      type: "expense",
      categoryId: "cat-food",
      occurredOn: "2026-09-18",
    });

    expect(result.data).toBeNull();
    expect(result.error).toBe(dbError);
  });
});

describe("createTransactions", () => {
  it("inserts every row in one batch and returns the saved transactions", async () => {
    const insert = vi.fn().mockReturnThis();
    const select = vi.fn().mockResolvedValue({ data: ROWS, error: null });
    mockFrom.mockReturnValue({ insert, select });

    const result = await createTransactions([
      {
        amount: 115000,
        type: "expense",
        categoryId: "cat-housing",
        note: "Rent",
        occurredOn: "2026-09-04",
      },
      {
        amount: 240000,
        type: "income",
        categoryId: "cat-salary",
        occurredOn: "2026-09-01",
      },
    ]);

    expect(mockFrom).toHaveBeenCalledWith("transactions");
    expect(insert).toHaveBeenCalledWith([
      {
        amount: 115000,
        type: "expense",
        category_id: "cat-housing",
        note: "Rent",
        occurred_on: "2026-09-04",
      },
      {
        amount: 240000,
        type: "income",
        category_id: "cat-salary",
        occurred_on: "2026-09-01",
      },
    ]);
    expect(result.error).toBeNull();
    expect(result.data).toEqual(MAPPED);
  });

  it("does not touch the database for an empty batch", async () => {
    const result = await createTransactions([]);

    expect(mockFrom).not.toHaveBeenCalled();
    expect(result).toEqual({ data: [], error: null });
  });

  it("returns null data and the error when the insert fails", async () => {
    const dbError = error("Failed to insert transactions");
    mockFrom.mockReturnValue({
      insert: vi.fn().mockReturnThis(),
      select: vi.fn().mockResolvedValue({ data: null, error: dbError }),
    });

    const result = await createTransactions([
      {
        amount: 1000,
        type: "expense",
        categoryId: "cat-food",
        occurredOn: "2026-09-18",
      },
    ]);

    expect(result.data).toBeNull();
    expect(result.error).toBe(dbError);
  });
});

describe("updateTransaction", () => {
  it("rejects invalid updates before touching the database", async () => {
    const result = await updateTransaction("txn-1", { amount: 0 });
    expect(result.data).toBeNull();
    expect(result.error?.message).toMatch(/positive/);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("rejects an empty update", async () => {
    const result = await updateTransaction("txn-1", {});
    expect(result.data).toBeNull();
    expect(result.error?.message).toMatch(/No valid/);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("updates only the provided fields and returns the saved transaction", async () => {
    const single = vi.fn().mockResolvedValue({
      data: { ...ROWS[0], amount: 125000, note: "Updated rent" },
      error: null,
    });
    const update = vi.fn().mockReturnThis();
    const eq = vi.fn().mockReturnThis();
    const select = vi.fn().mockReturnThis();
    mockFrom.mockReturnValue({ update, eq, select, single });

    const result = await updateTransaction("txn-1", {
      amount: 125000,
      note: "Updated rent",
    });

    expect(mockFrom).toHaveBeenCalledWith("transactions");
    expect(update).toHaveBeenCalledWith({ amount: 125000, note: "Updated rent" });
    expect(eq).toHaveBeenCalledWith("id", "txn-1");
    expect(result.error).toBeNull();
    expect(result.data).toEqual({
      ...MAPPED[0],
      amount: 125000,
      note: "Updated rent",
    });
  });

  it("maps camelCase fields to snake_case row keys", async () => {
    const single = vi
      .fn()
      .mockResolvedValue({ data: ROWS[1], error: null });
    const update = vi.fn().mockReturnThis();
    const eq = vi.fn().mockReturnThis();
    const select = vi.fn().mockReturnThis();
    mockFrom.mockReturnValue({ update, eq, select, single });

    await updateTransaction("txn-2", {
      categoryId: "cat-other",
      occurredOn: "2026-09-15",
    });

    expect(update).toHaveBeenCalledWith({
      category_id: "cat-other",
      occurred_on: "2026-09-15",
    });
  });

  it("returns null data and the error when the update fails", async () => {
    const dbError = error("Failed to update transaction");
    mockFrom.mockReturnValue({
      update: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: null, error: dbError }),
    });

    const result = await updateTransaction("txn-1", { amount: 1000 });

    expect(result.data).toBeNull();
    expect(result.error).toBe(dbError);
  });
});

describe("deleteTransaction", () => {
  it("deletes the transaction by id", async () => {
    const eq = vi.fn().mockResolvedValue({ data: null, error: null });
    mockFrom.mockReturnValue({ delete: vi.fn().mockReturnThis(), eq });

    const result = await deleteTransaction("txn-1");

    expect(mockFrom).toHaveBeenCalledWith("transactions");
    expect(mockFrom().delete).toHaveBeenCalled();
    expect(eq).toHaveBeenCalledWith("id", "txn-1");
    expect(result.error).toBeNull();
  });

  it("returns the error when the delete fails", async () => {
    const dbError = error("Failed to delete transaction");
    mockFrom.mockReturnValue({
      delete: vi.fn().mockReturnThis(),
      eq: vi.fn().mockResolvedValue({ data: null, error: dbError }),
    });

    const result = await deleteTransaction("txn-1");

    expect(result.error).toBe(dbError);
  });
});

describe("reassignTransactions", () => {
  it("moves every transaction from one category to another", async () => {
    const update = vi.fn().mockReturnThis();
    const eq = vi.fn().mockResolvedValue({ data: null, error: null });
    mockFrom.mockReturnValue({ update, eq });

    const result = await reassignTransactions("cat-food", "cat-housing");

    expect(mockFrom).toHaveBeenCalledWith("transactions");
    expect(update).toHaveBeenCalledWith({ category_id: "cat-housing" });
    expect(eq).toHaveBeenCalledWith("category_id", "cat-food");
    expect(result.error).toBeNull();
  });

  it("returns the error when the reassignment fails", async () => {
    const dbError = error("Failed to reassign transactions");
    mockFrom.mockReturnValue({
      update: vi.fn().mockReturnThis(),
      eq: vi.fn().mockResolvedValue({ data: null, error: dbError }),
    });

    const result = await reassignTransactions("cat-food", "cat-housing");

    expect(result.error).toBe(dbError);
  });
});