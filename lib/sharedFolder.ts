// Server-only read for the public share page. Deliberately NOT a "use server"
// module: nothing here should be callable as an action from the browser — the
// page renders it, and the token is the only thing the visitor supplies.
import { and, eq, inArray } from "drizzle-orm";

import { db } from "@/db/drizzle";
import { folders, snippets } from "@/db/schema";
import { getDescendantIds } from "@/lib/folders";

export interface SharedFile {
  title: string;
  slug: string;
  language: string;
}

export interface SharedFolder {
  name: string;
  folders: SharedFolder[];
  files: SharedFile[];
}

/** 32 lowercase hex chars, the shape `createFolderShare` writes. */
export const SHARE_TOKEN_PATTERN = /^[0-9a-f]{32}$/;

export interface SharedTarget {
  /** The sharing owner — used only to scope the next query, never returned. */
  userId: string;
  folderId: string;
  name: string;
  /** The shared folder and every folder below it. */
  subtreeIds: string[];
}

/**
 * Token → the folder it points at, plus the subtree ids that bound what the
 * link may read. Null for an unknown/revoked token, a bad token shape, or a
 * database without the share_token column (SQLSTATE 42703).
 */
export async function resolveShareToken(token: string): Promise<SharedTarget | null> {
  if (typeof token !== "string" || !SHARE_TOKEN_PATTERN.test(token)) {
    return null;
  }

  try {
    const [folder] = await db
      .select({ id: folders.id, user_id: folders.user_id, name: folders.name })
      .from(folders)
      .where(eq(folders.share_token, token))
      .limit(1);

    if (!folder) {
      return null;
    }

    const owned = await db
      .select({ id: folders.id, name: folders.name, parent_id: folders.parent_id })
      .from(folders)
      .where(eq(folders.user_id, folder.user_id));

    return {
      userId: folder.user_id,
      folderId: folder.id,
      name: folder.name,
      subtreeIds: [folder.id, ...getDescendantIds(owned, folder.id)],
    };
  } catch (error) {
    if (errorCode(error) === "42703") {
      return null;
    }
    // A real failure is not "unknown link": let the caller's error boundary
    // handle it instead of serving a misleading 404.
    console.error("Error resolving share token:", error);
    throw error;
  }
}

/** The code of one file, only when the token's folder contains it. */
export async function readSharedFile(
  token: string,
  slug: string
): Promise<{ title: string; language: string; code: string } | null> {
  if (typeof slug !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(slug)) {
    return null;
  }

  const target = await resolveShareToken(token);
  if (!target) {
    return null;
  }

  try {
    const [row] = await db
      .select({ title: snippets.title, language: snippets.language, code: snippets.code })
      .from(snippets)
      .where(
        and(
          eq(snippets.slug, slug),
          eq(snippets.user_id, target.userId),
          inArray(snippets.folder_id, target.subtreeIds)
        )
      )
      .limit(1);

    return row ?? null;
  } catch (error) {
    console.error("Error reading shared file:", error);
    throw error;
  }
}

/** Postgres SQLSTATE from a driver error, walking the wrapped `cause`. */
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

/**
 * Everything a shared link exposes: the folder's name, its subfolder names and
 * each file's name + public slug. No ids, no owner, no code — a file's content
 * is only reachable through its own public page.
 *
 * Returns null for an unknown or revoked token, and also when `share_token`
 * does not exist yet (migration 0005 pending: SQLSTATE 42703).
 */
export async function getSharedFolder(token: string): Promise<SharedFolder | null> {
  const target = await resolveShareToken(token);
  if (!target) {
    return null;
  }

  try {
    const folder = { id: target.folderId, user_id: target.userId, name: target.name };
    const owned = await db
      .select({ id: folders.id, name: folders.name, parent_id: folders.parent_id })
      .from(folders)
      .where(eq(folders.user_id, folder.user_id));

    const subtreeIds = target.subtreeIds;

    const files = await db
      .select({
        title: snippets.title,
        slug: snippets.slug,
        language: snippets.language,
        folder_id: snippets.folder_id,
      })
      .from(snippets)
      .where(
        and(eq(snippets.user_id, folder.user_id), inArray(snippets.folder_id, subtreeIds))
      );

    const nodes = new Map<string, SharedFolder>(
      subtreeIds.map((id) => [
        id,
        {
          name: owned.find((row) => row.id === id)?.name ?? folder.name,
          folders: [],
          files: [],
        },
      ])
    );

    for (const row of owned) {
      if (row.id === folder.id || !row.parent_id) {
        continue;
      }
      const parent = nodes.get(row.parent_id);
      const node = nodes.get(row.id);
      if (parent && node && subtreeIds.includes(row.id)) {
        parent.folders.push(node);
      }
    }

    for (const file of files) {
      if (file.folder_id) {
        nodes.get(file.folder_id)?.files.push({
          title: file.title,
          slug: file.slug,
          language: file.language,
        });
      }
    }

    const sortNode = (node: SharedFolder) => {
      node.folders.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
      node.files.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base" }));
      node.folders.forEach(sortNode);
    };

    const root = nodes.get(folder.id);
    if (!root) {
      return null;
    }
    sortNode(root);
    return root;
  } catch (error) {
    if (errorCode(error) === "42703") {
      return null;
    }
    console.error("Error reading shared folder:", error);
    throw error;
  }
}
