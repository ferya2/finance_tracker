import type { PostgrestError } from "@supabase/supabase-js";
import type { NewTransaction, Transaction } from "@/types/transaction";
import {
  validateNewTransactionWrite,
  validateTransactionUpdateWrite,
} from "@/lib/finance/validate-write";
import { getSupabaseClient } from "./client";

function validationError(message: string): PostgrestError {
  return { message, details: "", hint: "", code: "P0001" } as PostgrestError;
}

/** A `transactions` row exactly as the database returns it (snake_case). */
interface TransactionRow {
  id: string;
  amount: number;
  type: Transaction["type"];
  category_id: string;
  note: string | null;
  occurred_on: string;
}

/** Row shape accepted when inserting a transaction (`id` is assigned by the DB). */
interface NewTransactionRow {
  amount: number;
  type: Transaction["type"];
  category_id: string;
  note?: string;
  occurred_on: string;
}

/** Shape accepted when updating a transaction — any subset of its fields. */
export type TransactionUpdate = Partial<NewTransaction>;

export interface TransactionsResult {
  data: Transaction[] | null;
  error: PostgrestError | null;
}

export interface CreateTransactionResult {
  data: Transaction | null;
  error: PostgrestError | null;
}

export interface CreateTransactionsResult {
  data: Transaction[] | null;
  error: PostgrestError | null;
}

export interface UpdateTransactionResult {
  data: Transaction | null;
  error: PostgrestError | null;
}

export interface DeleteTransactionResult {
  error: PostgrestError | null;
}

export interface ReassignTransactionsResult {
  error: PostgrestError | null;
}

function rowToTransaction(row: TransactionRow): Transaction {
  return {
    id: row.id,
    amount: row.amount,
    type: row.type,
    categoryId: row.category_id,
    note: row.note ?? undefined,
    occurredOn: row.occurred_on,
  };
}

function transactionToRow(input: NewTransaction): NewTransactionRow {
  const row: NewTransactionRow = {
    amount: input.amount,
    type: input.type,
    category_id: input.categoryId,
    occurred_on: input.occurredOn,
  };
  if (input.note !== undefined) {
    row.note = input.note;
  }
  return row;
}

/** Read all of the current user's transactions, newest first. */
export async function listTransactions(): Promise<TransactionsResult> {
  const { data, error } = await getSupabaseClient()
    .from("transactions")
    .select("*")
    .order("occurred_on", { ascending: false });

  return {
    data: data ? data.map(rowToTransaction) : null,
    error,
  };
}

/** Create a transaction for the current user and return the saved row. */
export async function createTransaction(
  input: NewTransaction,
): Promise<CreateTransactionResult> {
  const validated = validateNewTransactionWrite(input);
  if (!validated.data) {
    return { data: null, error: validationError(validated.error ?? "Invalid transaction.") };
  }

  const { data, error } = await getSupabaseClient()
    .from("transactions")
    .insert([transactionToRow(validated.data)])
    .select()
    .single();

  return {
    data: data ? rowToTransaction(data as TransactionRow) : null,
    error,
  };
}

/**
 * Create many transactions for the current user in one insert and return the
 * saved rows. An empty batch never reaches the database. Used by CSV import so
 * a whole file is written in a single round trip.
 */
export async function createTransactions(
  inputs: readonly NewTransaction[],
): Promise<CreateTransactionsResult> {
  if (inputs.length === 0) {
    return { data: [], error: null };
  }

  const rows: NewTransaction[] = [];
  for (const input of inputs) {
    const validated = validateNewTransactionWrite(input);
    if (!validated.data) {
      return { data: null, error: validationError(validated.error ?? "Invalid transaction.") };
    }
    rows.push(validated.data);
  }

  const { data, error } = await getSupabaseClient()
    .from("transactions")
    .insert(rows.map(transactionToRow))
    .select();

  return {
    data: data
      ? (data as TransactionRow[]).map((row) => rowToTransaction(row))
      : null,
    error,
  };
}

/** Map a partial app-level update to the snake_case row fields being changed. */
function transactionUpdateToRow(input: TransactionUpdate): Partial<TransactionRow> {
  const row: Partial<TransactionRow> = {};
  if (input.amount !== undefined) {
    row.amount = input.amount;
  }
  if (input.type !== undefined) {
    row.type = input.type;
  }
  if (input.categoryId !== undefined) {
    row.category_id = input.categoryId;
  }
  if (input.note !== undefined) {
    row.note = input.note === "" ? null : input.note;
  }
  if (input.occurredOn !== undefined) {
    row.occurred_on = input.occurredOn;
  }
  return row;
}

/** Update fields of a single transaction by id and return the saved row. */
export async function updateTransaction(
  id: string,
  input: TransactionUpdate,
): Promise<UpdateTransactionResult> {
  const validated = validateTransactionUpdateWrite(input);
  if (!validated.data) {
    return { data: null, error: validationError(validated.error ?? "Invalid transaction update.") };
  }

  const { data, error } = await getSupabaseClient()
    .from("transactions")
    .update(transactionUpdateToRow(validated.data))
    .eq("id", id)
    .select()
    .single();

  return {
    data: data ? rowToTransaction(data as TransactionRow) : null,
    error,
  };
}

/** Delete a single transaction by id. */
export async function deleteTransaction(
  id: string,
): Promise<DeleteTransactionResult> {
  const { error } = await getSupabaseClient()
    .from("transactions")
    .delete()
    .eq("id", id);

  return { error };
}

/**
 * Move every transaction pointing at one category onto another in a single
 * update. Used before a category is deleted, so no transaction is left
 * referring to a row that no longer exists.
 */
export async function reassignTransactions(
  fromCategoryId: string,
  toCategoryId: string,
): Promise<ReassignTransactionsResult> {
  const { error } = await getSupabaseClient()
    .from("transactions")
    .update({ category_id: toCategoryId })
    .eq("category_id", fromCategoryId);

  return { error };
}