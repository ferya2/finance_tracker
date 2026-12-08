import { describe, expect, it } from "vitest";
import {
  validateAccountUpdateWrite,
  validateBudgetUpdateWrite,
  validateCategoryUpdateWrite,
  validateNewAccountWrite,
  validateNewBudgetWrite,
  validateNewCategoryWrite,
  validateNewTagWrite,
  validateNewTransactionWrite,
  validateTagUpdateWrite,
  validateTransactionUpdateWrite,
} from "./validate-write";

describe("validateNewTransactionWrite", () => {
  it("normalizes and accepts a valid transaction", () => {
    const result = validateNewTransactionWrite({
      amount: 1234,
      type: "expense",
      categoryId: " cat-1 ",
      note: "  lunch  ",
      occurredOn: " 2026-09-01 ",
    });
    expect(result.error).toBeNull();
    expect(result.data).toEqual({
      amount: 1234,
      type: "expense",
      categoryId: "cat-1",
      note: "lunch",
      occurredOn: "2026-09-01",
    });
  });

  it("drops an empty note", () => {
    const result = validateNewTransactionWrite({
      amount: 100,
      type: "income",
      categoryId: "c1",
      note: "   ",
      occurredOn: "2026-09-01",
    });
    expect(result.data?.note).toBeUndefined();
  });

  it("rejects invalid amounts", () => {
    expect(validateNewTransactionWrite({ amount: 12.5, type: "expense", categoryId: "c", occurredOn: "2026-09-01" }).error).toMatch(/whole number/);
    expect(validateNewTransactionWrite({ amount: -1, type: "expense", categoryId: "c", occurredOn: "2026-09-01" }).error).toMatch(/positive/);
    expect(validateNewTransactionWrite({ amount: 0, type: "expense", categoryId: "c", occurredOn: "2026-09-01" }).error).toMatch(/positive/);
  });

  it("rejects invalid type, category, date, and note", () => {
    expect(validateNewTransactionWrite({ amount: 1, type: "x", categoryId: "c", occurredOn: "2026-09-01" }).error).toMatch(/Type/);
    expect(validateNewTransactionWrite({ amount: 1, type: "expense", categoryId: " ", occurredOn: "2026-09-01" }).error).toMatch(/Category/);
    expect(validateNewTransactionWrite({ amount: 1, type: "expense", categoryId: "c", occurredOn: "2026-02-30" }).error).toMatch(/date/);
    expect(validateNewTransactionWrite({ amount: 1, type: "expense", categoryId: "c", occurredOn: "2026-09-01", note: "a".repeat(201) }).error).toMatch(/200/);
  });

  it("rejects non-object input", () => {
    expect(validateNewTransactionWrite(null).error).toMatch(/invalid/);
    expect(validateNewTransactionWrite("x").error).toMatch(/invalid/);
  });
});

describe("validateTransactionUpdateWrite", () => {
  it("accepts a partial valid update", () => {
    const result = validateTransactionUpdateWrite({ amount: 500, categoryId: " c2 " });
    expect(result).toEqual({ data: { amount: 500, categoryId: "c2" }, error: null });
  });

  it("allows clearing note with empty string", () => {
    const result = validateTransactionUpdateWrite({ note: "  " });
    expect(result).toEqual({ data: { note: "" }, error: null });
  });

  it("rejects invalid patch fields and empty patch", () => {
    expect(validateTransactionUpdateWrite({}).error).toMatch(/No valid/);
    expect(validateTransactionUpdateWrite({ amount: -1 }).error).toMatch(/positive/);
    expect(validateTransactionUpdateWrite({ occurredOn: "bad" }).error).toMatch(/date/);
    expect(validateTransactionUpdateWrite({ type: "nope" }).error).toMatch(/Type/);
  });
});

describe("validateNewCategoryWrite", () => {
  it("normalizes and accepts a valid category", () => {
    const result = validateNewCategoryWrite({ name: " Food ", color: "#e11d48", kind: "expense" });
    expect(result).toEqual({ data: { name: "Food", color: "#e11d48", kind: "expense" }, error: null });
  });

  it("rejects invalid category input", () => {
    expect(validateNewCategoryWrite({ name: "", color: "#e11d48", kind: "expense" }).error).toMatch(/required/);
    expect(validateNewCategoryWrite({ name: "X", color: "red", kind: "expense" }).error).toMatch(/colour/);
    expect(validateNewCategoryWrite({ name: "X", color: "#e11d48", kind: "bad" }).error).toMatch(/Kind/);
  });
});

describe("validateCategoryUpdateWrite", () => {
  it("accepts valid partial update", () => {
    expect(validateCategoryUpdateWrite({ name: "  Rent " })).toEqual({ data: { name: "Rent" }, error: null });
  });
  it("rejects empty/invalid update", () => {
    expect(validateCategoryUpdateWrite({}).error).toMatch(/No valid/);
    expect(validateCategoryUpdateWrite({ color: "blue" }).error).toMatch(/colour/);
  });
});

describe("validateNewBudgetWrite", () => {
  it("accepts a valid budget", () => {
    const result = validateNewBudgetWrite({ categoryId: "cat-1", month: "2026-09", limitAmount: 50000 });
    expect(result).toEqual({ data: { categoryId: "cat-1", month: "2026-09", limitAmount: 50000 }, error: null });
  });
  it("rejects invalid budget input", () => {
    expect(validateNewBudgetWrite({ categoryId: "", month: "2026-09", limitAmount: 50000 }).error).toMatch(/Category/);
    expect(validateNewBudgetWrite({ categoryId: "c", month: "2026-13", limitAmount: 50000 }).error).toMatch(/calendar month/);
    expect(validateNewBudgetWrite({ categoryId: "c", month: "2026-09", limitAmount: 0 }).error).toMatch(/greater than zero|positive/);
    expect(validateNewBudgetWrite({ categoryId: "c", month: "2026-09", limitAmount: 1.2 }).error).toMatch(/whole number/);
  });
});

describe("validateBudgetUpdateWrite", () => {
  it("accepts valid partial update and rejects invalid", () => {
    expect(validateBudgetUpdateWrite({ limitAmount: 1000 })).toEqual({ data: { limitAmount: 1000 }, error: null });
    expect(validateBudgetUpdateWrite({ month: "2026-00" }).error).toMatch(/calendar month/);
    expect(validateBudgetUpdateWrite({}).error).toMatch(/No valid/);
  });
});

describe("validateNewAccountWrite", () => {
  it("normalizes and accepts a valid account", () => {
    const result = validateNewAccountWrite({ name: " Cash ", kind: "cash", openingBalance: 0, color: "#059669" });
    expect(result).toEqual({ data: { name: "Cash", kind: "cash", openingBalance: 0, color: "#059669" }, error: null });
  });
  it("rejects invalid account input", () => {
    expect(validateNewAccountWrite({ name: "", kind: "cash", openingBalance: 0, color: "#059669" }).error).toMatch(/required/);
    expect(validateNewAccountWrite({ name: "X", kind: "nope", openingBalance: 0, color: "#059669" }).error).toMatch(/account type/);
    expect(validateNewAccountWrite({ name: "X", kind: "cash", openingBalance: 1.5, color: "#059669" }).error).toMatch(/whole number/);
    expect(validateNewAccountWrite({ name: "X", kind: "cash", openingBalance: 0, color: "red" }).error).toMatch(/colour/);
  });
});

describe("validateAccountUpdateWrite", () => {
  it("accepts valid partial update and rejects invalid", () => {
    expect(validateAccountUpdateWrite({ name: "  Wallet " })).toEqual({ data: { name: "Wallet" }, error: null });
    expect(validateAccountUpdateWrite({ openingBalance: 10.2 }).error).toMatch(/whole number/);
    expect(validateAccountUpdateWrite({}).error).toMatch(/No valid/);
  });
});

describe("validateNewTagWrite", () => {
  it("normalizes and accepts a valid tag", () => {
    const result = validateNewTagWrite({ name: "  Work trip  ", color: "#0ea5e9" });
    expect(result).toEqual({ data: { name: "Work trip", color: "#0ea5e9" }, error: null });
  });
  it("rejects invalid tag input", () => {
    expect(validateNewTagWrite({ name: " ", color: "#0ea5e9" }).error).toMatch(/required/);
    expect(validateNewTagWrite({ name: "x".repeat(33), color: "#0ea5e9" }).error).toMatch(/32/);
    expect(validateNewTagWrite({ name: "Ok", color: "blue" }).error).toMatch(/colour/);
  });
});

describe("validateTagUpdateWrite", () => {
  it("accepts and rejects updates", () => {
    expect(validateTagUpdateWrite({ color: "#0ea5e9" })).toEqual({ data: { color: "#0ea5e9" }, error: null });
    expect(validateTagUpdateWrite({ name: "" }).error).toMatch(/required/);
    expect(validateTagUpdateWrite({}).error).toMatch(/No valid/);
  });
});
