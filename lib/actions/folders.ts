"use server";

import { auth } from "@clerk/nextjs/server";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/drizzle";
import { folders, snippets } from "@/db/schema";
import {
  MAX_FOLDER_DEPTH,
  byName,
  getDepth,
  getDescendantIds,
  groupIdsDeepestFirst,
  type FolderNode,
} from "@/lib/folders";

// Every export of a "use server" module is a public endpoint. Each action below
// (1) calls auth() itself, (2) validates its input at runtime, and (3) keeps the
// user id out of the client's hands and inside the WHERE clause.

type ActionError = { success: false; error: string };
type ActionOk<T> = { success: true; data: T };
type ActionResult<T> = ActionOk<T> | ActionError;

export interface FolderWithCounts extends FolderNode {
  createdAt: Date;
  /** Snippets filed directly in this folder (not in its subfolders). */
  snippetCount: number;
  /** Direct subfolders. */
  folderCount: number;
}

const MAX_NAME_LENGTH = 100;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const NOT_EMPTY = "This folder is not empty — move or delete what is inside it first.";

/** A folder may not take a name a sibling snippet already uses (case-insensitive). */
async function snippetNameClash(
  userId: string,
  parentId: string | null,
  name: string
): Promise<boolean> {
  const key = name.trim().toLowerCase();
  const inFolder =
    parentId === null ? isNull(snippets.folder_id) : eq(snippets.folder_id, parentId);

  const [clash] = await db
    .select({ id: snippets.id })
    .from(snippets)
    .where(
      and(
        eq(snippets.user_id, userId),
        inFolder,
        sql`lower(btrim(${snippets.title})) = ${key}`
      )
    )
    .limit(1);

  return Boolean(clash);
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

async function currentUserId(): Promise<string | null> {
  const { userId } = await auth();
  return userId ?? null;
}

/**
 * Postgres SQLSTATE from a driver error, without trusting its shape.
 * Drizzle wraps driver failures in a DrizzleQueryError whose own `code` is
 * undefined — the SQLSTATE lives on `cause` — so the chain is walked.
 */
function errorCode(error: unknown): string | null {
  let current: unknown = error;

  for (let depth = 0; depth < 5 && current; depth += 1) {
    if (typeof current === "object" && current !== null) {
      const code = (current as { code?: unknown }).code;
      if (typeof code === "string") return code;

      current = (current as { cause?: unknown }).cause;
      continue;
    }

    return null;
  }

  return null;
}

type ParseNameResult = { ok: true; name: string } | { ok: false; error: string };

function parseFolderName(raw: unknown): ParseNameResult {
  if (typeof raw !== "string") {
    return { ok: false, error: "Folder name is required." };
  }

  const name = raw.trim();

  if (!name) {
    return { ok: false, error: "Folder name is required." };
  }
  if (name.length > MAX_NAME_LENGTH) {
    return {
      ok: false,
      error: `Folder name must be ${MAX_NAME_LENGTH} characters or fewer.`,
    };
  }
  if (name.includes("/")) {
    // "/" is the separator used by breadcrumbs and picker labels.
    return { ok: false, error: 'Folder names cannot contain "/".' };
  }

  return { ok: true, name };
}

/** All of the user's folders as plain tree nodes. Never takes a user id. */
async function loadFolders(userId: string): Promise<FolderNode[]> {
  return db
    .select({
      id: folders.id,
      name: folders.name,
      parent_id: folders.parent_id,
    })
    .from(folders)
    .where(eq(folders.user_id, userId));
}

// `/` renders both tabs, so it covers the tree; `/new` reads the folder list.
// The old /snippets and /folders/<id> pages are redirects now — nothing to do.
function revalidateFolderViews() {
  revalidatePath("/");
  revalidatePath("/new");
}

export async function listFolders(): Promise<ActionResult<FolderWithCounts[]>> {
  const userId = await currentUserId();
  if (!userId) {
    return { success: false, error: "Not authenticated" };
  }

  try {
    const rows = await db
      .select({
        id: folders.id,
        name: folders.name,
        parent_id: folders.parent_id,
        createdAt: folders.createdAt,
      })
      .from(folders)
      .where(eq(folders.user_id, userId));

    const counts = await db
      .select({
        folder_id: snippets.folder_id,
        count: sql<number>`count(*)::int`,
      })
      .from(snippets)
      .where(eq(snippets.user_id, userId))
      .groupBy(snippets.folder_id);

    const snippetCounts = new Map<string, number>();
    for (const row of counts) {
      if (row.folder_id) snippetCounts.set(row.folder_id, row.count);
    }

    const folderCounts = new Map<string, number>();
    for (const row of rows) {
      if (!row.parent_id) continue;
      folderCounts.set(row.parent_id, (folderCounts.get(row.parent_id) ?? 0) + 1);
    }

    const data = rows
      .map((row) => ({
        ...row,
        snippetCount: snippetCounts.get(row.id) ?? 0,
        folderCount: folderCounts.get(row.id) ?? 0,
      }))
      .sort((a, b) => byName(a.name, b.name));

    return { success: true, data };
  } catch (error) {
    console.error("Error fetching folders:", error);
    return { success: false, error: "Failed to fetch folders" };
  }
}

/** One folder, scoped to the session user. Null when it is not theirs. */
export async function getFolderById(id: string): Promise<ActionResult<FolderNode>> {
  const userId = await currentUserId();
  if (!userId) {
    return { success: false, error: "Not authenticated" };
  }

  if (!isUuid(id)) {
    return { success: false, error: "Folder not found" };
  }

  try {
    const [folder] = await db
      .select({
        id: folders.id,
        name: folders.name,
        parent_id: folders.parent_id,
      })
      .from(folders)
      .where(and(eq(folders.id, id), eq(folders.user_id, userId)))
      .limit(1);

    if (!folder) {
      return { success: false, error: "Folder not found" };
    }

    return { success: true, data: folder };
  } catch (error) {
    console.error("Error fetching folder:", error);
    return { success: false, error: "Failed to fetch folder" };
  }
}

/**
 * Ancestors of a folder, root first. A recursive query rather than an in-memory
 * walk, and bounded so hand-written bad data cannot loop in the database.
 */
export async function getFolderBreadcrumb(
  id: string
): Promise<ActionResult<FolderNode[]>> {
  const userId = await currentUserId();
  if (!userId) {
    return { success: false, error: "Not authenticated" };
  }

  if (!isUuid(id)) {
    return { success: false, error: "Folder not found" };
  }

  try {
    const result = await db.execute(sql`
      with recursive chain as (
        select id, parent_id, name, 0 as depth
        from folders
        where id = ${id} and user_id = ${userId}
        union all
        select f.id, f.parent_id, f.name, c.depth + 1
        from folders f
        join chain c on f.id = c.parent_id
        where f.user_id = ${userId} and c.depth < ${MAX_FOLDER_DEPTH}
      )
      select id, parent_id, name from chain order by depth desc
    `);

    const rows = result.rows as unknown as FolderNode[];

    if (rows.length === 0) {
      return { success: false, error: "Folder not found" };
    }

    return { success: true, data: rows };
  } catch (error) {
    console.error("Error fetching folder breadcrumb:", error);
    return { success: false, error: "Failed to fetch folder" };
  }
}

export async function createFolder(input: unknown): Promise<ActionResult<FolderNode>> {
  const userId = await currentUserId();
  if (!userId) {
    return { success: false, error: "Not authenticated" };
  }

  try {
    if (typeof input !== "object" || input === null || Array.isArray(input)) {
      return { success: false, error: "Invalid input" };
    }

    const record = input as Record<string, unknown>;
    const unknownKeys = Object.keys(record).filter(
      (key) => key !== "name" && key !== "parentId"
    );
    if (unknownKeys.length > 0) {
      return {
        success: false,
        error: `Unexpected field(s): ${unknownKeys.join(", ")}`,
      };
    }

    const parsedName = parseFolderName(record.name);
    if (!parsedName.ok) {
      return { success: false, error: parsedName.error };
    }

    const parentId = record.parentId ?? null;
    if (parentId !== null && !isUuid(parentId)) {
      return { success: false, error: "That parent folder no longer exists." };
    }

    const allFolders = await loadFolders(userId);

    if (parentId !== null) {
      const parentExists = allFolders.some((folder) => folder.id === parentId);
      if (!parentExists) {
        return { success: false, error: "That parent folder no longer exists." };
      }
      if (getDepth(allFolders, parentId) + 1 >= MAX_FOLDER_DEPTH) {
        return {
          success: false,
          error: `Folders can be nested ${MAX_FOLDER_DEPTH} levels deep at most.`,
        };
      }
    }

    // Case-insensitive: "dsa" must not be created beside "DSA".
    const wanted = parsedName.name.toLowerCase();
    const duplicate = allFolders.some(
      (folder) =>
        folder.parent_id === parentId && folder.name.toLowerCase() === wanted
    );
    if (duplicate) {
      return {
        success: false,
        error: `A folder named "${parsedName.name}" already exists here.`,
      };
    }

    // The inverse of the snippet-side check: a folder may not take a name a
    // sibling file already uses, so the namespace stays unique both ways.
    if (await snippetNameClash(userId, parentId, parsedName.name)) {
      return {
        success: false,
        error: `A file named "${parsedName.name}" already exists here.`,
      };
    }

    const [created] = await db
      .insert(folders)
      .values({
        user_id: userId,
        parent_id: parentId,
        name: parsedName.name,
      })
      .returning({
        id: folders.id,
        name: folders.name,
        parent_id: folders.parent_id,
      });

    revalidateFolderViews();

    return { success: true, data: created };
  } catch (error) {
    if (errorCode(error) === "23505") {
      return { success: false, error: "A folder with that name already exists here." };
    }
    console.error("Error creating folder:", error);
    return { success: false, error: "Failed to create folder" };
  }
}

export async function renameFolder(
  id: string,
  name: unknown
): Promise<ActionResult<FolderNode>> {
  const userId = await currentUserId();
  if (!userId) {
    return { success: false, error: "Not authenticated" };
  }

  try {
    if (!isUuid(id)) {
      return { success: false, error: "Folder not found" };
    }

    const parsedName = parseFolderName(name);
    if (!parsedName.ok) {
      return { success: false, error: parsedName.error };
    }

    const [folder] = await db
      .select({ id: folders.id, parent_id: folders.parent_id, name: folders.name })
      .from(folders)
      .where(and(eq(folders.id, id), eq(folders.user_id, userId)))
      .limit(1);

    if (!folder) {
      return { success: false, error: "Folder not found" };
    }

    if (
      folder.name.toLowerCase() !== parsedName.name.toLowerCase() &&
      (await snippetNameClash(userId, folder.parent_id, parsedName.name))
    ) {
      return {
        success: false,
        error: `A file named "${parsedName.name}" already exists here.`,
      };
    }

    const [updated] = await db
      .update(folders)
      .set({ name: parsedName.name })
      .where(and(eq(folders.id, id), eq(folders.user_id, userId)))
      .returning({
        id: folders.id,
        name: folders.name,
        parent_id: folders.parent_id,
      });

    if (!updated) {
      return { success: false, error: "Folder not found" };
    }

    revalidateFolderViews();

    return { success: true, data: updated };
  } catch (error) {
    if (errorCode(error) === "23505") {
      return { success: false, error: "A folder with that name already exists here." };
    }
    console.error("Error renaming folder:", error);
    return { success: false, error: "Failed to rename folder" };
  }
}

/**
 * Deletes a folder. `restrict` means the database will refuse to remove a
 * non-empty folder, so the subtree is removed explicitly: snippets are unfiled
 * first, then folders level by level, deepest first. All of it happens in one
 * db.batch() — neon-http has no interactive transactions, and a batch is atomic.
 */
export async function deleteFolder(
  id: string,
  options?: { recursive?: boolean }
): Promise<ActionResult<{ folders: number; snippets: number }>> {
  const userId = await currentUserId();
  if (!userId) {
    return { success: false, error: "Not authenticated" };
  }

  try {
    if (!isUuid(id)) {
      return { success: false, error: "Folder not found" };
    }

    const allFolders = await loadFolders(userId);
    const exists = allFolders.some((folder) => folder.id === id);
    if (!exists) {
      return { success: false, error: "Folder not found" };
    }

    const subtreeIds = [id, ...getDescendantIds(allFolders, id)];

    const [counts] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(snippets)
      .where(
        and(eq(snippets.user_id, userId), inArray(snippets.folder_id, subtreeIds))
      );

    const snippetCount = counts?.count ?? 0;
    const recursive = options?.recursive === true;

    if (!recursive && (subtreeIds.length > 1 || snippetCount > 0)) {
      return { success: false, error: NOT_EMPTY };
    }

    const levels = groupIdsDeepestFirst(allFolders, subtreeIds);

    const unfileSnippets = db
      .update(snippets)
      .set({ folder_id: null })
      .where(
        and(eq(snippets.user_id, userId), inArray(snippets.folder_id, subtreeIds))
      );

    const deleteStatements = levels.map((level) =>
      db
        .delete(folders)
        .where(and(eq(folders.user_id, userId), inArray(folders.id, level)))
    );

    const statements = [unfileSnippets, ...deleteStatements];

    // db.batch() runs the whole array in one transaction and rolls back on any
    // failure, which is exactly the guarantee neon-http cannot give otherwise.
    await db.batch(
      statements as unknown as [typeof unfileSnippets, ...typeof unfileSnippets[]]
    );

    revalidateFolderViews();

    return {
      success: true,
      data: { folders: subtreeIds.length, snippets: snippetCount },
    };
  } catch (error) {
    if (errorCode(error) === "23503") {
      return { success: false, error: NOT_EMPTY };
    }
    console.error("Error deleting folder:", error);
    return { success: false, error: "Failed to delete folder" };
  }
}

/**
 * Deletes a folder and everything below it: every file filed anywhere in the
 * subtree, then the folders deepest level first (the parent FK is `restrict`).
 * Nothing is unfiled — that is what `deleteFolder` does, for the pages that
 * still offer it. Returns the totals the confirmation dialog promised.
 */
export async function deleteFolderWithFiles(
  id: string
): Promise<ActionResult<{ folders: number; snippets: number }>> {
  const userId = await currentUserId();
  if (!userId) {
    return { success: false, error: "Not authenticated" };
  }

  try {
    if (!isUuid(id)) {
      return { success: false, error: "Folder not found" };
    }

    const allFolders = await loadFolders(userId);
    if (!allFolders.some((folder) => folder.id === id)) {
      return { success: false, error: "Folder not found" };
    }

    const subtreeIds = [id, ...getDescendantIds(allFolders, id)];

    const [counts] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(snippets)
      .where(
        and(eq(snippets.user_id, userId), inArray(snippets.folder_id, subtreeIds))
      );

    const snippetCount = counts?.count ?? 0;
    const levels = groupIdsDeepestFirst(allFolders, subtreeIds);

    const deleteSnippets = db
      .delete(snippets)
      .where(
        and(eq(snippets.user_id, userId), inArray(snippets.folder_id, subtreeIds))
      );

    const deleteStatements = levels.map((level) =>
      db
        .delete(folders)
        .where(and(eq(folders.user_id, userId), inArray(folders.id, level)))
    );

    const statements = [deleteSnippets, ...deleteStatements];

    // One transaction: a half-deleted subtree would leave rows no UI can reach.
    await db.batch(
      statements as unknown as [
        typeof deleteSnippets,
        ...typeof deleteSnippets[],
      ]
    );

    revalidateFolderViews();

    return {
      success: true,
      data: { folders: subtreeIds.length, snippets: snippetCount },
    };
  } catch (error) {
    if (errorCode(error) === "23503") {
      return { success: false, error: NOT_EMPTY };
    }
    console.error("Error deleting folder with files:", error);
    return { success: false, error: "Failed to delete folder" };
  }
}

/** Files a snippet into a folder, or unfiles it when folderId is null. */
export async function moveSnippet(
  snippetId: string,
  folderId: string | null
): Promise<ActionResult<null>> {
  const userId = await currentUserId();
  if (!userId) {
    return { success: false, error: "Not authenticated" };
  }

  try {
    if (!isUuid(snippetId)) {
      return { success: false, error: "Snippet not found" };
    }
    if (folderId !== null && !isUuid(folderId)) {
      return { success: false, error: "That folder no longer exists." };
    }

    if (folderId !== null) {
      const [folder] = await db
        .select({ id: folders.id })
        .from(folders)
        .where(and(eq(folders.id, folderId), eq(folders.user_id, userId)))
        .limit(1);

      if (!folder) {
        return { success: false, error: "That folder no longer exists." };
      }
    }

    const [updated] = await db
      .update(snippets)
      .set({ folder_id: folderId })
      .where(and(eq(snippets.id, snippetId), eq(snippets.user_id, userId)))
      .returning({ slug: snippets.slug, folder_id: snippets.folder_id });

    if (!updated) {
      return { success: false, error: "Snippet not found" };
    }

    revalidateFolderViews();
    revalidatePath(`/snippets/${updated.slug}`);

    return { success: true, data: null };
  } catch (error) {
    if (errorCode(error) === "23503") {
      return { success: false, error: "That folder no longer exists." };
    }
    console.error("Error moving snippet:", error);
    return { success: false, error: "Failed to move snippet" };
  }
}

// --- Sharing -----------------------------------------------------------------
//
// A folder share is a bearer capability: 128 random bits in hex, stored on the
// folder, clearing it revokes the link. The public read lives in
// lib/sharedFolder.ts — this module only writes the token, owner-scoped.

const SHARING_UNAVAILABLE = "Sharing is not available yet — the database update is pending.";

/** 32 lowercase hex chars (a UUID without its dashes). */
function newShareToken(): string {
  return crypto.randomUUID().replace(/-/g, "");
}

/** Returns the folder's share token, creating one on first use. */
export async function createFolderShare(
  id: string
): Promise<ActionResult<{ token: string }>> {
  const userId = await currentUserId();
  if (!userId) {
    return { success: false, error: "Not authenticated" };
  }

  try {
    if (!isUuid(id)) {
      return { success: false, error: "Folder not found" };
    }

    const [folder] = await db
      .select({ share_token: folders.share_token })
      .from(folders)
      .where(and(eq(folders.id, id), eq(folders.user_id, userId)))
      .limit(1);

    if (!folder) {
      return { success: false, error: "Folder not found" };
    }
    if (folder.share_token) {
      return { success: true, data: { token: folder.share_token } };
    }

    // Write only when no token is stored: two concurrent Share requests then
    // converge on one URL instead of the second replacing the first.
    const [updated] = await db
      .update(folders)
      .set({ share_token: newShareToken() })
      .where(
        and(
          eq(folders.id, id),
          eq(folders.user_id, userId),
          isNull(folders.share_token)
        )
      )
      .returning({ share_token: folders.share_token });

    if (updated?.share_token) {
      revalidateFolderViews();
      return { success: true, data: { token: updated.share_token } };
    }

    // No row updated: another request stored a token first, or the folder is
    // gone. Return the stored token so both callers get the same link.
    const [again] = await db
      .select({ share_token: folders.share_token })
      .from(folders)
      .where(and(eq(folders.id, id), eq(folders.user_id, userId)))
      .limit(1);

    if (!again) {
      return { success: false, error: "Folder not found" };
    }
    if (!again.share_token) {
      return { success: false, error: "Failed to create the share link" };
    }

    return { success: true, data: { token: again.share_token } };
  } catch (error) {
    if (errorCode(error) === "42703") {
      return { success: false, error: SHARING_UNAVAILABLE };
    }
    console.error("Error creating folder share:", error);
    return { success: false, error: "Failed to create the share link" };
  }
}

/** The current token, or null when the folder is not shared. */
export async function getFolderShare(
  id: string
): Promise<ActionResult<{ token: string | null }>> {
  const userId = await currentUserId();
  if (!userId) {
    return { success: false, error: "Not authenticated" };
  }

  try {
    if (!isUuid(id)) {
      return { success: false, error: "Folder not found" };
    }

    const [folder] = await db
      .select({ share_token: folders.share_token })
      .from(folders)
      .where(and(eq(folders.id, id), eq(folders.user_id, userId)))
      .limit(1);

    if (!folder) {
      return { success: false, error: "Folder not found" };
    }

    return { success: true, data: { token: folder.share_token ?? null } };
  } catch (error) {
    if (errorCode(error) === "42703") {
      return { success: false, error: SHARING_UNAVAILABLE };
    }
    console.error("Error reading folder share:", error);
    return { success: false, error: "Failed to read the share link" };
  }
}

/** Kills the link: the token is cleared, the old URL becomes a 404. */
export async function revokeFolderShare(id: string): Promise<ActionResult<null>> {
  const userId = await currentUserId();
  if (!userId) {
    return { success: false, error: "Not authenticated" };
  }

  try {
    if (!isUuid(id)) {
      return { success: false, error: "Folder not found" };
    }

    const [updated] = await db
      .update(folders)
      .set({ share_token: null })
      .where(and(eq(folders.id, id), eq(folders.user_id, userId)))
      .returning({ id: folders.id });

    if (!updated) {
      return { success: false, error: "Folder not found" };
    }

    revalidateFolderViews();
    return { success: true, data: null };
  } catch (error) {
    if (errorCode(error) === "42703") {
      return { success: false, error: SHARING_UNAVAILABLE };
    }
    console.error("Error revoking folder share:", error);
    return { success: false, error: "Failed to revoke the share link" };
  }
}
