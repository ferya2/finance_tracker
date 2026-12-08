import type { NewAccount } from "@/types/account";
import type { NewBudget } from "@/types/budget";
import type { NewCategory } from "@/types/category";
import type { NewTag } from "@/types/tag";
import type { NewTransaction } from "@/types/transaction";
import { validateAccountForm } from "./account-form";
import { validateBudgetForm } from "./budget-form";
import { isValidCategoryColor, validateCategoryForm } from "./category-form";
import { formatAmountInput } from "./format";
import { normalizeTagName } from "./tags";
import { validateTransaction } from "./transaction";

export interface ValidationResult<T> {
  data: T | null;
  error: string | null;
}

function ok<T>(data: T): ValidationResult<T> {
  return { data, error: null };
}

function fail<T>(error: string): ValidationResult<T> {
  return { data: null, error };
}

function firstError(errors: object): string | null {
  for (const value of Object.values(errors as Record<string, unknown>)) {
    if (typeof value === "string" && value) return value;
  }
  return null;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeOptionalNote(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/** Normalize and validate a transaction before it is written. */
export function validateNewTransactionWrite(
  input: unknown,
): ValidationResult<NewTransaction> {
  if (!isPlainObject(input)) return fail("Transaction is invalid.");

  const normalized: NewTransaction = {
    amount: typeof input.amount === "number" ? input.amount : NaN,
    type: input.type === "income" || input.type === "expense" ? input.type : ("" as NewTransaction["type"]),
    categoryId: normalizeString(input.categoryId),
    occurredOn: normalizeString(input.occurredOn),
  };
  const note = normalizeOptionalNote(input.note);
  if (note !== undefined) normalized.note = note;

  const error = firstError(validateTransaction(normalized));
  if (error) return fail(error);
  return ok(normalized);
}

/** Validate a partial transaction update and reject empty/invalid patches. */
export function validateTransactionUpdateWrite(
  input: unknown,
): ValidationResult<Partial<NewTransaction>> {
  if (!isPlainObject(input)) return fail("Transaction update is invalid.");

  const patch: Partial<NewTransaction> = {};
  if ("amount" in input) {
    if (typeof input.amount !== "number" || !Number.isInteger(input.amount) || input.amount <= 0) {
      return fail("Amount must be a positive whole number of cents.");
    }
    patch.amount = input.amount;
  }
  if ("type" in input) {
    if (input.type !== "income" && input.type !== "expense") {
      return fail('Type must be "income" or "expense".');
    }
    patch.type = input.type;
  }
  if ("categoryId" in input) {
    const categoryId = normalizeString(input.categoryId);
    if (categoryId.length === 0) return fail("Category is required.");
    patch.categoryId = categoryId;
  }
  if ("occurredOn" in input) {
    const occurredOn = normalizeString(input.occurredOn);
    // Reuse full validator by checking through a dummy? easier inline pattern.
    if (!/^\d{4}-\d{2}-\d{2}$/.test(occurredOn)) {
      return fail("Occurred on must be a valid YYYY-MM-DD date.");
    }
    const [y, m, d] = occurredOn.split("-").map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    const real = date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
    if (!real) return fail("Occurred on must be a valid YYYY-MM-DD date.");
    patch.occurredOn = occurredOn;
  }
  if ("note" in input) {
    if (input.note === undefined || input.note === null) {
      // no-op: omit
    } else if (typeof input.note === "string") {
      const note = input.note.trim();
      if (note.length > 200) return fail("Note must be at most 200 characters.");
      // Empty string clears the note on update; keep it explicit.
      patch.note = note;
    } else {
      return fail("Note must be a string.");
    }
  }

  if (Object.keys(patch).length === 0) return fail("No valid fields to update.");
  return ok(patch);
}

/** Normalize and validate a category before it is written. */
export function validateNewCategoryWrite(
  input: unknown,
): ValidationResult<NewCategory> {
  if (!isPlainObject(input)) return fail("Category is invalid.");
  const normalized: NewCategory = {
    name: normalizeString(input.name),
    color: normalizeString(input.color),
    kind: input.kind === "income" || input.kind === "expense" ? input.kind : ("" as NewCategory["kind"]),
  };
  const error = firstError(validateCategoryForm(normalized));
  if (error) return fail(error);
  return ok(normalized);
}

export function validateCategoryUpdateWrite(
  input: unknown,
): ValidationResult<Partial<NewCategory>> {
  if (!isPlainObject(input)) return fail("Category update is invalid.");
  const patch: Partial<NewCategory> = {};
  if ("name" in input) {
    const name = normalizeString(input.name);
    if (name.length === 0) return fail("Name is required.");
    if (name.length > 40) return fail("Name must be at most 40 characters.");
    patch.name = name;
  }
  if ("kind" in input) {
    if (input.kind !== "income" && input.kind !== "expense") return fail('Kind must be "income" or "expense".');
    patch.kind = input.kind;
  }
  if ("color" in input) {
    const color = normalizeString(input.color);
    if (!isValidCategoryColor(color)) return fail("Choose a valid colour.");
    patch.color = color;
  }
  if (Object.keys(patch).length === 0) return fail("No valid fields to update.");
  return ok(patch);
}

/** Normalize and validate a budget before it is written. */
export function validateNewBudgetWrite(
  input: unknown,
): ValidationResult<NewBudget> {
  if (!isPlainObject(input)) return fail("Budget is invalid.");
  const normalized: NewBudget = {
    categoryId: normalizeString(input.categoryId),
    month: normalizeString(input.month),
    limitAmount: typeof input.limitAmount === "number" ? input.limitAmount : NaN,
  };
  const error = firstError(
    validateBudgetForm({
      categoryId: normalized.categoryId,
      month: normalized.month,
      limitAmount: Number.isFinite(normalized.limitAmount)
        ? formatAmountInput(normalized.limitAmount)
        : "",
    }),
  );
  // validateBudgetForm parses amount string; for direct domain input validate precisely.
  if (error) return fail(error);
  if (!Number.isInteger(normalized.limitAmount) || normalized.limitAmount <= 0) {
    return fail("Amount must be a positive whole number of cents.");
  }
  if (!/^\d{4}-\d{2}$/.test(normalized.month)) return fail("Month must be in YYYY-MM format.");
  const m = Number(normalized.month.split("-")[1]);
  if (m < 1 || m > 12) return fail("Month must be a valid calendar month.");
  return ok(normalized);
}

export function validateBudgetUpdateWrite(
  input: unknown,
): ValidationResult<Partial<NewBudget>> {
  if (!isPlainObject(input)) return fail("Budget update is invalid.");
  const patch: Partial<NewBudget> = {};
  if ("categoryId" in input) {
    const categoryId = normalizeString(input.categoryId);
    if (!categoryId) return fail("Category is required.");
    patch.categoryId = categoryId;
  }
  if ("month" in input) {
    const month = normalizeString(input.month);
    if (!/^\d{4}-\d{2}$/.test(month)) return fail("Month must be in YYYY-MM format.");
    const mm = Number(month.split("-")[1]);
    if (mm < 1 || mm > 12) return fail("Month must be a valid calendar month.");
    patch.month = month;
  }
  if ("limitAmount" in input) {
    if (typeof input.limitAmount !== "number" || !Number.isInteger(input.limitAmount) || input.limitAmount <= 0) {
      return fail("Amount must be a positive whole number of cents.");
    }
    patch.limitAmount = input.limitAmount;
  }
  if (Object.keys(patch).length === 0) return fail("No valid fields to update.");
  return ok(patch);
}

/** Normalize and validate an account before it is written. */
export function validateNewAccountWrite(
  input: unknown,
): ValidationResult<NewAccount> {
  if (!isPlainObject(input)) return fail("Account is invalid.");
  const normalized: NewAccount = {
    name: normalizeString(input.name),
    kind: (typeof input.kind === "string" ? input.kind : "") as NewAccount["kind"],
    openingBalance: typeof input.openingBalance === "number" ? input.openingBalance : NaN,
    color: normalizeString(input.color),
  };
  const error = firstError(
    validateAccountForm({
      name: normalized.name,
      kind: normalized.kind,
      openingBalance: Number.isFinite(normalized.openingBalance)
        ? formatAmountInput(normalized.openingBalance)
        : "",
      color: normalized.color,
    }),
  );
  if (error) return fail(error);
  if (!Number.isInteger(normalized.openingBalance)) return fail("Opening balance must be a whole number of cents.");
  return ok(normalized);
}

export function validateAccountUpdateWrite(
  input: unknown,
): ValidationResult<Partial<NewAccount>> {
  if (!isPlainObject(input)) return fail("Account update is invalid.");
  const patch: Partial<NewAccount> = {};
  if ("name" in input) {
    const name = normalizeString(input.name);
    if (!name) return fail("Name is required.");
    if (name.length > 40) return fail("Name must be at most 40 characters.");
    patch.name = name;
  }
  if ("kind" in input) {
    const kind = input.kind;
    if (kind !== "checking" && kind !== "savings" && kind !== "cash" && kind !== "credit") {
      return fail("Choose a valid account type.");
    }
    patch.kind = kind;
  }
  if ("openingBalance" in input) {
    if (typeof input.openingBalance !== "number" || !Number.isInteger(input.openingBalance)) {
      return fail("Opening balance must be a whole number of cents.");
    }
    patch.openingBalance = input.openingBalance;
  }
  if ("color" in input) {
    const color = normalizeString(input.color);
    if (!isValidCategoryColor(color)) return fail("Choose a valid colour.");
    patch.color = color;
  }
  if (Object.keys(patch).length === 0) return fail("No valid fields to update.");
  return ok(patch);
}

/** Normalize and validate a tag before it is written. */
export function validateNewTagWrite(input: unknown): ValidationResult<NewTag> {
  if (!isPlainObject(input)) return fail("Tag is invalid.");
  const normalized: NewTag = {
    name: normalizeTagName(typeof input.name === "string" ? input.name : ""),
    color: normalizeString(input.color),
  };
  if (normalized.name.length === 0) return fail("Name is required.");
  if (normalized.name.length > 32) return fail("Name must be at most 32 characters.");
  if (!isValidCategoryColor(normalized.color)) return fail("Choose a valid colour.");
  return ok(normalized);
}

export function validateTagUpdateWrite(
  input: unknown,
): ValidationResult<Partial<NewTag>> {
  if (!isPlainObject(input)) return fail("Tag update is invalid.");
  const patch: Partial<NewTag> = {};
  if ("name" in input) {
    const name = normalizeTagName(typeof input.name === "string" ? input.name : "");
    if (!name) return fail("Name is required.");
    if (name.length > 32) return fail("Name must be at most 32 characters.");
    patch.name = name;
  }
  if ("color" in input) {
    const color = normalizeString(input.color);
    if (!isValidCategoryColor(color)) return fail("Choose a valid colour.");
    patch.color = color;
  }
  if (Object.keys(patch).length === 0) return fail("No valid fields to update.");
  return ok(patch);
}
