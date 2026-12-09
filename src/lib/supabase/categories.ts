import type { PostgrestError } from "@supabase/supabase-js";
import { DEFAULT_CATEGORIES } from "@/lib/finance/default-categories";
import {
  validateCategoryUpdateWrite,
  validateNewCategoryWrite,
} from "@/lib/finance/validate-write";
import {
  checkWriteRateLimit,
  rateLimitMessage,
} from "@/lib/security/rate-limit";
import type { Category, NewCategory } from "@/types/category";
import { getSupabaseClient } from "./client";

function validationError(message: string): PostgrestError {
  return { message, details: "", hint: "", code: "P0001" } as PostgrestError;
}

function rateLimitError(message: string): PostgrestError {
  return { message, details: "", hint: "rate_limited", code: "429" } as PostgrestError;
}

/** Shape accepted when updating a category — any subset of its fields. */
export type CategoryUpdate = Partial<NewCategory>;

export interface CategoriesResult {
  data: Category[] | null;
  error: PostgrestError | null;
}

export interface CreateCategoryResult {
  data: Category | null;
  error: PostgrestError | null;
}

export interface UpdateCategoryResult {
  data: Category | null;
  error: PostgrestError | null;
}

export interface DeleteCategoryResult {
  error: PostgrestError | null;
}

export interface SeedCategoriesResult {
  data: Category[] | null;
  error: PostgrestError | null;
  /** How many rows were created; 0 when the user already had categories. */
  seeded: number;
}

/** Read all of the current user's categories, in alphabetical name order. */
export async function listCategories(): Promise<CategoriesResult> {
  const { data, error } = await getSupabaseClient()
    .from("categories")
    .select("*")
    .order("name", { ascending: true });

  return {
    data: data ? (data as Category[]) : null,
    error,
  };
}

/** Create a category for the current user and return the saved row. */
export async function createCategory(
  input: NewCategory,
): Promise<CreateCategoryResult> {
  const limit = checkWriteRateLimit("categories:create");
  if (!limit.allowed) {
    return { data: null, error: rateLimitError(rateLimitMessage(limit)) };
  }

  const validated = validateNewCategoryWrite(input);
  if (!validated.data) {
    return { data: null, error: validationError(validated.error ?? "Invalid category.") };
  }

  const { data, error } = await getSupabaseClient()
    .from("categories")
    .insert([validated.data])
    .select()
    .single();

  return {
    data: data ? (data as Category) : null,
    error,
  };
}

/** Update fields of a single category by id and return the saved row. */
export async function updateCategory(
  id: string,
  input: CategoryUpdate,
): Promise<UpdateCategoryResult> {
  const limit = checkWriteRateLimit("categories:update");
  if (!limit.allowed) {
    return { data: null, error: rateLimitError(rateLimitMessage(limit)) };
  }

  const validated = validateCategoryUpdateWrite(input);
  if (!validated.data) {
    return { data: null, error: validationError(validated.error ?? "Invalid category update.") };
  }

  const { data, error } = await getSupabaseClient()
    .from("categories")
    .update(validated.data)
    .eq("id", id)
    .select()
    .single();

  return {
    data: data ? (data as Category) : null,
    error,
  };
}

/** Delete a single category by id. */
export async function deleteCategory(
  id: string,
): Promise<DeleteCategoryResult> {
  const limit = checkWriteRateLimit("categories:delete");
  if (!limit.allowed) {
    return { error: rateLimitError(rateLimitMessage(limit)) };
  }

  const { error } = await getSupabaseClient()
    .from("categories")
    .delete()
    .eq("id", id);

  return { error };
}

/**
 * Make sure a new user has starter categories. Reads the user's categories
 * first and inserts the defaults only when none exist yet, so it is safe to
 * call repeatedly (e.g. on every load).
 */
export async function seedDefaultCategories(): Promise<SeedCategoriesResult> {
  const limit = checkWriteRateLimit("categories:seed");
  if (!limit.allowed) {
    return { data: null, error: rateLimitError(rateLimitMessage(limit)), seeded: 0 };
  }

  const existing = await listCategories();
  if (existing.error) {
    return { data: null, error: existing.error, seeded: 0 };
  }
  if ((existing.data?.length ?? 0) > 0) {
    return { data: existing.data ?? [], error: null, seeded: 0 };
  }

  const { data, error } = await getSupabaseClient()
    .from("categories")
    .insert(DEFAULT_CATEGORIES)
    .select();

  return {
    data: data ? (data as Category[]) : null,
    error,
    seeded: data?.length ?? 0,
  };
}