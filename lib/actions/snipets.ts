"use server";

import { auth } from "@clerk/nextjs/server";
import { and, desc, eq, ilike, isNull, ne, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/drizzle";
import { SavedSnippets, folders, snippets, type Snippet } from "@/db/schema";
import type { PublicSnippet } from "@/app/types";
import type { CodebaseFile } from "@/lib/codebase";
import type { FolderNode } from "@/lib/folders";
import {
  SUPPORTED_LANGUAGES,
  isSupportedLanguage,
  type SupportedLanguage,
} from "@/constant/languages";
import { generateSlug } from "../utils";
import { getUserDetails } from "./user";

// Every export of a "use server" module is a public endpoint. Each one below
// therefore (1) calls auth() itself, (2) validates its input at runtime, and
// (3) scopes the query to the session user.

type ActionError = { success: false; error: string };
type ActionOk<T> = { success: true; data: T };
type ActionResult<T> = ActionOk<T> | ActionError;

const MAX_TITLE_LENGTH = 500;
const MAX_CODE_LENGTH = 100_000;
const SLUG_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SNIPPET_FIELDS = ["title", "language", "code", "folder_id"] as const;

interface SnippetInput {
  title: string;
  language: SupportedLanguage;
  code: string;
  folder_id: string | null;
}

// Explicit list for the public read path. `folder_id` and `user_id` are private
// metadata and must never reach a shared snippet page or its RSC payload.
const PUBLIC_COLUMNS = {
  id: snippets.id,
  slug: snippets.slug,
  title: snippets.title,
  language: snippets.language,
  code: snippets.code,
  author_name: snippets.author_name,
  createdAt: snippets.createdAt,
} as const;

type ParseResult =
  | { ok: true; patch: Partial<SnippetInput> }
  | { ok: false; error: string };

/**
 * Runtime validation shared by createSnippet and updateSnippet.
 * Rejects unknown keys, so a client object can never reach `.set()`/`.values()`.
 */
function parseSnippetInput(raw: unknown): ParseResult {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { ok: false, error: "Invalid input" };
  }

  const record = raw as Record<string, unknown>;
  const unknownKeys = Object.keys(record).filter(
    (key) => !(SNIPPET_FIELDS as readonly string[]).includes(key)
  );

  if (unknownKeys.length > 0) {
    return {
      ok: false,
      error: `Unexpected field(s): ${unknownKeys.join(", ")}`,
    };
  }

  const patch: Partial<SnippetInput> = {};

  if ("title" in record) {
    if (typeof record.title !== "string") {
      return { ok: false, error: "Title must be a string" };
    }
    const title = record.title.trim();
    if (!title) {
      return { ok: false, error: "Title is required" };
    }
    if (title.length > MAX_TITLE_LENGTH) {
      return {
        ok: false,
        error: `Title must be ${MAX_TITLE_LENGTH} characters or fewer`,
      };
    }
    patch.title = title;
  }

  if ("language" in record) {
    if (!isSupportedLanguage(record.language)) {
      return {
        ok: false,
        error: `Unsupported language. Allowed: ${SUPPORTED_LANGUAGES.join(", ")}`,
      };
    }
    patch.language = record.language;
  }

  if ("code" in record) {
    if (typeof record.code !== "string" || !record.code.trim()) {
      return { ok: false, error: "Code is required" };
    }
    if (record.code.length > MAX_CODE_LENGTH) {
      return {
        ok: false,
        error: `Code must be ${MAX_CODE_LENGTH} characters or fewer`,
      };
    }
    patch.code = record.code;
  }

  if ("folder_id" in record) {
    if (record.folder_id !== null && !isUuid(record.folder_id)) {
      return { ok: false, error: "That folder no longer exists." };
    }
    patch.folder_id = record.folder_id;
  }

  return { ok: true, patch };
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

/**
 * Names are unique per folder, ignoring case — and a file may not shadow a
 * sibling folder either, the way a VS Code directory refuses both at once.
 * `ignoreSnippetId` is the row being renamed, which must not clash with itself.
 */
async function nameTaken(
  userId: string,
  folderId: string | null,
  name: string,
  ignoreSnippetId?: string
): Promise<boolean> {
  const key = name.trim().toLowerCase();
  const inFolder = folderId === null ? isNull(snippets.folder_id) : eq(snippets.folder_id, folderId);

  const [clash] = await db
    .select({ id: snippets.id })
    .from(snippets)
    .where(
      and(
        eq(snippets.user_id, userId),
        inFolder,
        sql`lower(btrim(${snippets.title})) = ${key}`,
        ignoreSnippetId ? ne(snippets.id, ignoreSnippetId) : undefined
      )
    )
    .limit(1);

  if (clash) {
    return true;
  }

  const folderIn = folderId === null ? isNull(folders.parent_id) : eq(folders.parent_id, folderId);
  const [folderClash] = await db
    .select({ id: folders.id })
    .from(folders)
    .where(
      and(
        eq(folders.user_id, userId),
        folderIn,
        sql`lower(btrim(${folders.name})) = ${key}`
      )
    )
    .limit(1);

  return Boolean(folderClash);
}

const NAME_TAKEN = "A file or folder with that name already exists here.";

/** A folder id from the client is only usable if the caller owns it. */
async function folderBelongsToUser(
  folderId: string,
  userId: string
): Promise<boolean> {
  const [folder] = await db
    .select({ id: folders.id })
    .from(folders)
    .where(and(eq(folders.id, folderId), eq(folders.user_id, userId)))
    .limit(1);

  return Boolean(folder);
}

/** Returns the session user id, or null when the request is not authenticated. */
async function currentUserId(): Promise<string | null> {
  const { userId } = await auth();
  return userId ?? null;
}

export async function createSnippet(formData: unknown): Promise<ActionResult<Snippet>> {
  // auth() runs outside try/catch: Next maps its dynamic-usage signal to a
  // dynamic render, and swallowing it here would hide that.
  const userId = await currentUserId();
  if (!userId) {
    return { success: false, error: "Not authenticated" };
  }

  try {
    const parsed = parseSnippetInput(formData);
    if (!parsed.ok) {
      return { success: false, error: parsed.error };
    }

    const { title, language, code } = parsed.patch;
    if (!title || !language || !code) {
      return { success: false, error: "All fields are required" };
    }

    const folderId = parsed.patch.folder_id ?? null;
    if (folderId !== null) {
      const ownsFolder = await folderBelongsToUser(folderId, userId);
      if (!ownsFolder) {
        return { success: false, error: "That folder no longer exists." };
      }
    }

    if (await nameTaken(userId, folderId, title)) {
      return { success: false, error: NAME_TAKEN };
    }

    const details = await getUserDetails();
    if (!details.success) {
      return { success: false, error: details.error };
    }
    if (details.user.id !== userId) {
      return { success: false, error: "Not authenticated" };
    }

    const [newSnippet] = await db
      .insert(snippets)
      .values({
        slug: generateSlug(),
        user_id: userId,
        author_name: details.user.fullName,
        title,
        language,
        code,
        folder_id: folderId,
      })
      .returning();

    // "/" is the only page that lists a tree now; the old /snippets and
    // /folders/<id> routes redirect, so there is nothing else to refresh.
    revalidatePath("/");

    return { success: true, data: newSnippet };
  } catch (error) {
    console.error("Error creating snippet:", error);
    return { success: false, error: "Failed to create snippet" };
  }
}

/**
 * Public read: shared snippet view. No ownership involved, and an explicit
 * column list — never `select()`, which would ship folder_id and user_id to a
 * page anyone can open.
 */
export async function getSnippetBySlug(
  slug: string
): Promise<ActionResult<PublicSnippet>> {
  try {
    if (typeof slug !== "string" || !SLUG_PATTERN.test(slug)) {
      return { success: false, error: "Snippet not found" };
    }

    const [snippet] = await db
      .select(PUBLIC_COLUMNS)
      .from(snippets)
      .where(eq(snippets.slug, slug))
      .limit(1);

    if (!snippet) {
      return { success: false, error: "Snippet not found" };
    }

    return { success: true, data: snippet };
  } catch (error) {
    console.error("Error fetching snippet:", error);
    return { success: false, error: "Failed to fetch snippet" };
  }
}

/**
 * Whether the session user owns the snippet behind `slug`. Used by the public
 * page, which cannot read `user_id` from the narrowed projection.
 */
export async function isSnippetOwnedByViewer(slug: string): Promise<boolean> {
  const userId = await currentUserId();
  if (!userId) return false;
  if (typeof slug !== "string" || !SLUG_PATTERN.test(slug)) return false;

  const [owned] = await db
    .select({ id: snippets.id })
    .from(snippets)
    .where(and(eq(snippets.slug, slug), eq(snippets.user_id, userId)))
    .limit(1);

  return Boolean(owned);
}

/**
 * The Codebase tab's tree: names and metadata only. `code` is deliberately
 * absent — opening a file is a separate, owner-scoped read.
 */
export async function listSnippetTree(): Promise<ActionResult<CodebaseFile[]>> {
  const userId = await currentUserId();
  if (!userId) {
    return { success: false, error: "Not authenticated" };
  }

  try {
    const rows = await db
      .select({
        id: snippets.id,
        slug: snippets.slug,
        title: snippets.title,
        folder_id: snippets.folder_id,
        language: snippets.language,
      })
      .from(snippets)
      .where(eq(snippets.user_id, userId));

    return { success: true, data: rows };
  } catch (error) {
    console.error("Error listing snippet tree:", error);
    return { success: false, error: "Failed to load your files" };
  }
}

/**
 * Owner-only read for the edit screen. Ownership is in the WHERE clause, so a
 * non-owner gets nothing at all rather than a row they may not see.
 */
export async function getSnippetForEdit(
  slug: string
): Promise<ActionResult<Snippet>> {
  const userId = await currentUserId();
  if (!userId) {
    return { success: false, error: "Not authenticated" };
  }

  if (typeof slug !== "string" || !SLUG_PATTERN.test(slug)) {
    return { success: false, error: "Snippet not found" };
  }

  try {
    const [snippet] = await db
      .select()
      .from(snippets)
      .where(and(eq(snippets.slug, slug), eq(snippets.user_id, userId)))
      .limit(1);

    if (!snippet) {
      return { success: false, error: "Snippet not found" };
    }

    return { success: true, data: snippet };
  } catch (error) {
    console.error("Error fetching snippet for edit:", error);
    return { success: false, error: "Failed to fetch snippet" };
  }
}

/**
 * The signed-in user's own snippets, newest first. Never takes a user id.
 * `folderId` narrows the list: a uuid for one folder, `null` for unfiled only,
 * omitted for everything.
 */
export async function getAllSnippets(
  folderId?: string | null
): Promise<ActionResult<Snippet[]>> {
  const userId = await currentUserId();
  if (!userId) {
    return { success: false, error: "Not authenticated" };
  }

  try {
    const scope =
      folderId === undefined
        ? eq(snippets.user_id, userId)
        : folderId === null
          ? and(eq(snippets.user_id, userId), isNull(snippets.folder_id))
          : and(eq(snippets.user_id, userId), eq(snippets.folder_id, folderId));

    const allSnippets = await db
      .select()
      .from(snippets)
      .where(scope)
      .orderBy(desc(snippets.createdAt));

    return { success: true, data: allSnippets };
  } catch (error) {
    console.error("Error fetching snippets:", error);
    return { success: false, error: "Failed to fetch snippets" };
  }
}

export async function deleteSnippet(id: string): Promise<ActionResult<null>> {
  const userId = await currentUserId();
  if (!userId) {
    return { success: false, error: "Not authenticated" };
  }

  try {
    if (!isUuid(id)) {
      return { success: false, error: "Snippet not found" };
    }

    const [deleted] = await db
      .delete(snippets)
      .where(and(eq(snippets.id, id), eq(snippets.user_id, userId)))
      .returning({ slug: snippets.slug });

    if (!deleted) {
      return { success: false, error: "Snippet not found" };
    }

    revalidatePath("/");
    revalidatePath("/saved");
    revalidatePath(`/snippets/${deleted.slug}`);

    return { success: true, data: null };
  } catch (error) {
    console.error("Error deleting snippet:", error);
    return { success: false, error: "Failed to delete snippet" };
  }
}

export async function updateSnippet(
  id: string,
  data: unknown
): Promise<ActionResult<Snippet>> {
  const userId = await currentUserId();
  if (!userId) {
    return { success: false, error: "Not authenticated" };
  }

  try {
    if (!isUuid(id)) {
      return { success: false, error: "Snippet not found" };
    }

    const parsed = parseSnippetInput(data);
    if (!parsed.ok) {
      return { success: false, error: parsed.error };
    }

    // Only these four can be set, and only field by field.
    const patch: {
      title?: string;
      language?: SupportedLanguage;
      code?: string;
      folder_id?: string | null;
    } = {};
    if (parsed.patch.title !== undefined) patch.title = parsed.patch.title;
    if (parsed.patch.language !== undefined) patch.language = parsed.patch.language;
    if (parsed.patch.code !== undefined) patch.code = parsed.patch.code;

    if (parsed.patch.folder_id !== undefined) {
      const folderId = parsed.patch.folder_id;
      if (folderId !== null && !(await folderBelongsToUser(folderId, userId))) {
        return { success: false, error: "That folder no longer exists." };
      }
      patch.folder_id = folderId;
    }

    if (Object.keys(patch).length === 0) {
      return { success: false, error: "Nothing to update" };
    }

    // A rename, or a move into another folder, can collide with a sibling; both
    // are checked against the destination folder, ignoring this row.
    if (patch.title !== undefined || patch.folder_id !== undefined) {
      const [current] = await db
        .select({ title: snippets.title, folder_id: snippets.folder_id })
        .from(snippets)
        .where(and(eq(snippets.id, id), eq(snippets.user_id, userId)))
        .limit(1);

      if (!current) {
        return { success: false, error: "Snippet not found" };
      }

      const nextTitle = patch.title ?? current.title;
      const nextFolder =
        patch.folder_id !== undefined ? patch.folder_id : current.folder_id;

      // Only a real rename or move can collide. Editing code on a row that
      // already shares its name with a legacy duplicate must still save.
      const titleChanged =
        nextTitle.trim().toLowerCase() !== current.title.trim().toLowerCase();
      const folderChanged = nextFolder !== current.folder_id;

      if (
        (titleChanged || folderChanged) &&
        (await nameTaken(userId, nextFolder, nextTitle, id))
      ) {
        return { success: false, error: NAME_TAKEN };
      }
    }

    const [updatedSnippet] = await db
      .update(snippets)
      .set(patch)
      .where(and(eq(snippets.id, id), eq(snippets.user_id, userId)))
      .returning();

    if (!updatedSnippet) {
      return { success: false, error: "Snippet not found" };
    }

    revalidatePath("/");
    revalidatePath("/saved");
    revalidatePath(`/snippets/${updatedSnippet.slug}`);

    return { success: true, data: updatedSnippet };
  } catch (error) {
    console.error("Error updating snippet:", error);
    return { success: false, error: "Failed to update snippet" };
  }
}

export async function saved_snippet(id: string): Promise<ActionResult<null>> {
  const userId = await currentUserId();
  if (!userId) {
    return { success: false, error: "Not authenticated" };
  }

  try {
    if (!isUuid(id)) {
      return { success: false, error: "Snippet not found" };
    }

    const [snippet] = await db
      .select({ id: snippets.id, user_id: snippets.user_id })
      .from(snippets)
      .where(eq(snippets.id, id))
      .limit(1);

    if (!snippet) {
      return { success: false, error: "Snippet not found" };
    }
    if (snippet.user_id === userId) {
      return { success: false, error: "You cannot save your own snippet" };
    }

    const [existing] = await db
      .select({ id: SavedSnippets.id })
      .from(SavedSnippets)
      .where(
        and(
          eq(SavedSnippets.snippet_id, id),
          eq(SavedSnippets.user_id, userId)
        )
      )
      .limit(1);

    if (existing) {
      // Already saved: stay idempotent instead of writing a duplicate row.
      return { success: true, data: null };
    }

    await db
      .insert(SavedSnippets)
      .values({ user_id: userId, snippet_id: id })
      .onConflictDoNothing();

    revalidatePath("/");
    revalidatePath("/saved");

    return { success: true, data: null };
  } catch (error) {
    console.error("Error saving snippet:", error);
    return { success: false, error: "Failed to save snippet" };
  }
}

export async function remove_saved_snippet(
  snippet_id: string
): Promise<ActionResult<null>> {
  const userId = await currentUserId();
  if (!userId) {
    return { success: false, error: "Not authenticated" };
  }

  try {
    if (!isUuid(snippet_id)) {
      return { success: false, error: "Snippet not found" };
    }

    await db
      .delete(SavedSnippets)
      .where(
        and(
          eq(SavedSnippets.snippet_id, snippet_id),
          eq(SavedSnippets.user_id, userId)
        )
      );

    revalidatePath("/");
    revalidatePath("/saved");

    return { success: true, data: null };
  } catch (error) {
    console.error("Error removing saved snippet:", error);
    return { success: false, error: "Failed to remove saved snippet" };
  }
}

export async function checkIfSnippetSaved(id: string): Promise<{ isSaved: boolean }> {
  const userId = await currentUserId();
  if (!userId || !isUuid(id)) {
    return { isSaved: false };
  }

  try {
    const [savedSnippet] = await db
      .select({ id: SavedSnippets.id })
      .from(SavedSnippets)
      .where(
        and(
          eq(SavedSnippets.snippet_id, id),
          eq(SavedSnippets.user_id, userId)
        )
      )
      .limit(1);

    return { isSaved: Boolean(savedSnippet) };
  } catch (error) {
    console.error("Error checking if snippet is saved:", error);
    return { isSaved: false };
  }
}

export async function getSavedSnippetsWithDetails(): Promise<ActionResult<Snippet[]>> {
  const userId = await currentUserId();
  if (!userId) {
    return { success: false, error: "Not authenticated" };
  }

  try {
    const savedSnippets = await db
      .select({ snippet: snippets })
      .from(SavedSnippets)
      .innerJoin(snippets, eq(SavedSnippets.snippet_id, snippets.id))
      .where(eq(SavedSnippets.user_id, userId))
      .orderBy(desc(SavedSnippets.savedAt));

    return { success: true, data: savedSnippets.map((item) => item.snippet) };
  } catch (error) {
    console.error("Error fetching saved snippets:", error);
    return { success: false, error: "Failed to fetch saved snippets" };
  }
}

/**
 * LIKE pattern for a literal substring: backslash, `%` and `_` are escaped
 * first (the replacement string is a real backslash followed by `$&`, i.e. the
 * matched character; "\$&" alone would be a no-op).
 */
function likePattern(term: string): string {
  return `%${term.replace(/[\\%_]/g, "\\$&")}%`;
}

/**
 * Universal search, part one: the user's snippets whose title or code contains
 * `q`. Wildcards in the query are escaped so "%" and "_" match literally.
 */
export async function searchSnippets(q: string): Promise<ActionResult<Snippet[]>> {
  const userId = await currentUserId();
  if (!userId) {
    return { success: false, error: "Not authenticated" };
  }

  const term = typeof q === "string" ? q.trim() : "";
  if (term.length < 2) {
    return { success: true, data: [] };
  }

  const pattern = likePattern(term);

  try {
    const rows = await db
      .select()
      .from(snippets)
      .where(
        and(
          eq(snippets.user_id, userId),
          or(ilike(snippets.title, pattern), ilike(snippets.code, pattern))
        )
      )
      .orderBy(desc(snippets.createdAt))
      .limit(50);

    return { success: true, data: rows };
  } catch (error) {
    console.error("Error searching snippets:", error);
    return { success: false, error: "Search failed" };
  }
}

/** Universal search, part two: folders (projects included) whose name matches. */
export async function searchFolders(q: string): Promise<ActionResult<FolderNode[]>> {
  const userId = await currentUserId();
  if (!userId) {
    return { success: false, error: "Not authenticated" };
  }

  const term = typeof q === "string" ? q.trim() : "";
  if (term.length < 2) {
    return { success: true, data: [] };
  }

  const pattern = likePattern(term);

  try {
    const rows = await db
      .select({ id: folders.id, name: folders.name, parent_id: folders.parent_id })
      .from(folders)
      .where(and(eq(folders.user_id, userId), ilike(folders.name, pattern)))
      .limit(50);

    return { success: true, data: rows };
  } catch (error) {
    console.error("Error searching folders:", error);
    return { success: false, error: "Search failed" };
  }
}
