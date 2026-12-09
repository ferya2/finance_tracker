import type { PostgrestError } from "@supabase/supabase-js";
import type { NewTag, Tag } from "@/types/tag";
import {
  validateNewTagWrite,
  validateTagUpdateWrite,
} from "@/lib/finance/validate-write";
import {
  checkWriteRateLimit,
  rateLimitMessage,
} from "@/lib/security/rate-limit";
import { getSupabaseClient } from "./client";

function validationError(message: string): PostgrestError {
  return { message, details: "", hint: "", code: "P0001" } as PostgrestError;
}

function rateLimitError(message: string): PostgrestError {
  return { message, details: "", hint: "rate_limited", code: "429" } as PostgrestError;
}

/** The fields of a `tags` row as the database stores them (snake_case). */
interface TagRow {
  id: string;
  name: string;
  color: string;
}

/** Row shape accepted when inserting a tag (`id` is assigned by the DB). */
interface NewTagRow {
  name: string;
  color: string;
}

/** Shape accepted when updating a tag — any subset of its fields. */
export type TagUpdate = Partial<NewTag>;

export interface TagsResult {
  data: Tag[] | null;
  error: PostgrestError | null;
}

export interface CreateTagResult {
  data: Tag | null;
  error: PostgrestError | null;
}

export interface UpdateTagResult {
  data: Tag | null;
  error: PostgrestError | null;
}

export interface DeleteTagResult {
  error: PostgrestError | null;
}

function rowToTag(row: TagRow): Tag {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
  };
}

function tagToRow(input: NewTag): NewTagRow {
  return {
    name: input.name,
    color: input.color,
  };
}

/** Read all of the current user's tags, in alphabetical name order. */
export async function listTags(): Promise<TagsResult> {
  const { data, error } = await getSupabaseClient()
    .from("tags")
    .select("*")
    .order("name", { ascending: true });

  return {
    data: data ? data.map(rowToTag) : null,
    error,
  };
}

/** Create a tag for the current user and return the saved row. */
export async function createTag(input: NewTag): Promise<CreateTagResult> {
  const limit = checkWriteRateLimit("tags:create");
  if (!limit.allowed) {
    return { data: null, error: rateLimitError(rateLimitMessage(limit)) };
  }

  const validated = validateNewTagWrite(input);
  if (!validated.data) {
    return { data: null, error: validationError(validated.error ?? "Invalid tag.") };
  }

  const { data, error } = await getSupabaseClient()
    .from("tags")
    .insert([tagToRow(validated.data)])
    .select()
    .single();

  return {
    data: data ? rowToTag(data as TagRow) : null,
    error,
  };
}

/** Map a partial app-level update to the snake_case row fields being changed. */
function tagUpdateToRow(input: TagUpdate): Partial<TagRow> {
  const row: Partial<TagRow> = {};
  if (input.name !== undefined) {
    row.name = input.name;
  }
  if (input.color !== undefined) {
    row.color = input.color;
  }
  return row;
}

/** Update fields of a single tag by id and return the saved row. */
export async function updateTag(
  id: string,
  input: TagUpdate,
): Promise<UpdateTagResult> {
  const limit = checkWriteRateLimit("tags:update");
  if (!limit.allowed) {
    return { data: null, error: rateLimitError(rateLimitMessage(limit)) };
  }

  const validated = validateTagUpdateWrite(input);
  if (!validated.data) {
    return { data: null, error: validationError(validated.error ?? "Invalid tag update.") };
  }

  const { data, error } = await getSupabaseClient()
    .from("tags")
    .update(tagUpdateToRow(validated.data))
    .eq("id", id)
    .select()
    .single();

  return {
    data: data ? rowToTag(data as TagRow) : null,
    error,
  };
}

/** Delete a single tag by id. */
export async function deleteTag(id: string): Promise<DeleteTagResult> {
  const limit = checkWriteRateLimit("tags:delete");
  if (!limit.allowed) {
    return { error: rateLimitError(rateLimitMessage(limit)) };
  }

  const { error } = await getSupabaseClient().from("tags").delete().eq("id", id);

  return { error };
}
